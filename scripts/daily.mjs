// Daily story feed for Unspun.
// Runs once a day (GitHub Actions). Pulls the latest official statements from the White House
// and from offices of both parties in Congress, asks Gemini to pick the ones where wording does
// the most persuading, runs each through the same 3 steps as the website, and writes public/stories.json.
//
// Why government statements: works written by federal officials as part of their jobs have no
// copyright in the US (17 U.S.C. 105), so the site can show the full text. News articles are
// copyrighted, so the site never republishes them.
//
// Run locally:   GEMINI_API_KEY=... node scripts/daily.mjs
// Test feeds:    node scripts/daily.mjs --probe     (no Gemini calls, changes nothing)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { callModel, PRINCIPLES } from "../lib/ai.js";
import analyzeHandler from "../api/analyze.js";
import rewriteHandler from "../api/rewrite.js";
import checkHandler from "../api/check.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "public", "stories.json");
const ARCHIVE = path.join(ROOT, "public", "archive.json"); // earlier days' stories, loaded by topic pages
const HOW_MANY = 6;
const PER_SIDE = 3;            // never more than half the page from one side
const MAX_AGE_DAYS = 5;        // government offices post less often than newsrooms
const REUSE_AFTER_DAYS = 14;   // don't show the same statement again for two weeks
const MIN_CHARS = 500, MAX_CHARS = 8000;
const TIME_BUDGET_MS = 50 * 60 * 1000; // stop starting new statements after this, so the job always saves before the workflow's 60-minute limit

// side "a" = Democratic offices, side "c" = Republican offices and the current (Republican) White House.
// When the White House changes party, move it to the other side. Feeds that stop posting are simply skipped.
const S = (name, side, url) => ({ name, side, url });
const SOURCES = [
  // Republican offices and the White House
  S("The White House", "c", "https://www.whitehouse.gov/news/feed/"),
  S("Speaker Mike Johnson (R-La.)", "c", "https://www.speaker.gov/feed/"),
  S("House Republican Conference", "c", "https://www.gop.gov/feed/"),
  S("House Ways and Means Republicans", "c", "https://waysandmeans.house.gov/feed/"),
  S("House Homeland Security Republicans", "c", "https://homeland.house.gov/feed/"),
  S("Sen. Josh Hawley (R-Mo.)", "c", "https://www.hawley.senate.gov/feed/"),
  S("Sen. John Barrasso (R-Wyo.)", "c", "https://www.barrasso.senate.gov/feed/"),
  S("Sen. John Kennedy (R-La.)", "c", "https://www.kennedy.senate.gov/feed/"),
  S("Sen. Ted Budd (R-N.C.)", "c", "https://www.budd.senate.gov/feed/"),
  S("Sen. Steve Daines (R-Mont.)", "c", "https://www.daines.senate.gov/feed/"),
  S("Sen. Ron Johnson (R-Wis.)", "c", "https://www.ronjohnson.senate.gov/feed/"),
  S("Sen. Bill Hagerty (R-Tenn.)", "c", "https://www.hagerty.senate.gov/press-releases/feed/"),
  S("Sen. Roger Wicker (R-Miss.)", "c", "https://www.wicker.senate.gov/feed/"),
  S("Sen. Rand Paul (R-Ky.)", "c", "https://www.paul.senate.gov/feed/"),
  S("Sen. Cynthia Lummis (R-Wyo.)", "c", "https://www.lummis.senate.gov/press-releases/feed/"),
  S("Sen. Ashley Moody (R-Fla.)", "c", "https://www.moody.senate.gov/press-releases/feed/"),
  // Democratic offices
  S("Senate Democrats", "a", "https://www.democrats.senate.gov/feed"),
  S("Rep. Nancy Pelosi (D-Calif.)", "a", "https://pelosi.house.gov/rss.xml"),
  S("Sen. Dick Durbin (D-Ill.)", "a", "https://www.durbin.senate.gov/rss/feeds/?type=press"),
  S("Sen. Tammy Duckworth (D-Ill.)", "a", "https://www.duckworth.senate.gov/rss/feeds/?type=press"),
  S("Sen. Elissa Slotkin (D-Mich.)", "a", "https://www.slotkin.senate.gov/feed/"),
  S("Sen. Peter Welch (D-Vt.)", "a", "https://www.welch.senate.gov/feed/"),
  S("Sen. Bernie Sanders (I-Vt.)", "a", "https://www.sanders.senate.gov/feed/"),
  S("Sen. Tina Smith (D-Minn.)", "a", "https://www.smith.senate.gov/feed/"),
  S("Sen. John Fetterman (D-Pa.)", "a", "https://www.fetterman.senate.gov/feed/"),
  S("Sen. Jacky Rosen (D-Nev.)", "a", "https://www.rosen.senate.gov/feed/"),
  S("Sen. Maria Cantwell (D-Wash.)", "a", "https://www.cantwell.senate.gov/rss/feeds/?type=press"),
  S("Sen. Patty Murray (D-Wash.)", "a", "https://www.murray.senate.gov/feed/"),
  S("Sen. Kirsten Gillibrand (D-N.Y.)", "a", "https://www.gillibrand.senate.gov/feed/"),
  S("Sen. Jon Ossoff (D-Ga.)", "a", "https://www.ossoff.senate.gov/press-releases/feed/"),
  S("Sen. Michael Bennet (D-Colo.)", "a", "https://www.bennet.senate.gov/feed/"),
  S("Sen. Jeff Merkley (D-Ore.)", "a", "https://www.merkley.senate.gov/feed/"),
  S("Sen. Ron Wyden (D-Ore.)", "a", "https://www.wyden.senate.gov/rss/feeds/?type=press"),
];

// To try new feeds, add them here and run the workflow with "Only test the feeds" ticked.
const CANDIDATES = [...SOURCES];
const newsCandidates = () => NEWS.map((n) => ({ name: n.outlet, side: n.lean, url: n.url }));

// Skip things that aren't real statements, and things that usually reprint copyrighted news
// articles or op-eds published in newspapers.
const SKIP = /^(schedule for|wrap ?up|advisory|media advisory|watch|live|photos?|video|tune in)\b|icymi|in case you missed|op-?ed|in the news|column|writes in|reprint|opinion:/i;

const ENTITIES = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", mdash: "—", ndash: "–", hellip: "…" };
const entities = (s) => s
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
const cdata = (s) => String(s || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
const oneLine = (s) => entities(cdata(s).replace(/<[^>]+>/g, " ")).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

// HTML to plain text, keeping paragraphs (blank line between them).
export function htmlToText(html) {
  let s = cdata(html);
  if (/&lt;\s*(p|div|br)\b/i.test(s)) s = entities(s); // feeds that escape their HTML twice
  s = s.replace(/<(script|style|figure|figcaption|noscript|iframe|form|nav|aside|footer)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|h[1-6]|li|blockquote|div|tr)>/gi, "\n\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, " ");
  s = entities(s).replace(/<[^>]+>/g, " ");
  return s.split(/\n\s*\n/)
    .map((p) => p.replace(/[ \t\r\f\v ]+/g, " ").replace(/\s*\n\s*/g, " ").trim())
    .filter((p) => p && !/^(the post .* appeared first on|###|•?\s*$)/i.test(p) && !/^(share|print|email|tweet)$/i.test(p))
    .join("\n\n");
}

const tag = (block, name) => { const m = block.match(new RegExp("<" + name + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + name + ">", "i")); return m ? m[1] : ""; };

export function parseFeed(xml, src) {
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  return blocks.map((b) => {
    let link = oneLine(tag(b, "link"));
    if (!link) { const m = b.match(/<link[^>]*href="([^"]+)"/i); link = m ? m[1] : ""; }
    const when = Date.parse(oneLine(tag(b, "pubDate") || tag(b, "updated") || tag(b, "published") || tag(b, "dc:date")));
    return {
      source: src.name, side: src.side,
      title: oneLine(tag(b, "title")),
      body: htmlToText(tag(b, "content:encoded") || tag(b, "content") || tag(b, "description") || tag(b, "summary")),
      url: link, when: Number.isFinite(when) ? when : null,
    };
  }).filter((x) => x.title && x.url);
}

const UA = { "user-agent": "Mozilla/5.0 (compatible; UnspunBot/1.0; +https://readunspun.vercel.app)", accept: "application/rss+xml, application/xml, text/xml, text/html;q=0.8, */*;q=0.5" };

async function fetchText(url) {
  const r = await fetch(url, { headers: UA, redirect: "follow", signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.text();
}

async function fetchFeed(src) {
  try {
    const items = parseFeed(await fetchText(src.url), src);
    console.log("feed ok", src.name, src.url, items.length);
    return items;
  } catch (e) { console.log("feed failed", src.name, src.url, e.message); return []; }
}

// When a feed only has a teaser, read the paragraphs from the statement's own page.
export function pageParagraphs(html) {
  const scope = (html.match(/<article[\s\S]*?<\/article>/i) || html.match(/<main[\s\S]*?<\/main>/i) || [html])[0];
  return (scope.match(/<p[\s>][\s\S]*?<\/p>/gi) || [])
    .map((p) => htmlToText(p))
    .filter((p) => p.length >= 40 && !/cookie|javascript|subscribe|sign up|privacy policy|all rights reserved/i.test(p))
    .join("\n\n");
}

async function fullText(it) {
  if (it.body.length >= MIN_CHARS) return it.body;
  try { const t = pageParagraphs(await fetchText(it.url)); return t.length > it.body.length ? t : it.body; }
  catch (e) { return it.body; }
}

const usable = (it) => !SKIP.test(it.title) && !/(^|\/)(video|watch|live)(\/|$)/i.test(it.url);

// Call one of the website's API handlers directly, as if the browser had.
// The free Gemini tier allows about 5 requests a minute, so space every call out generously.
let n = 0, last = 0;
const GAP = Number(process.env.UNSPUN_GAP ?? 20000);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function pace() { const wait = last + GAP - Date.now(); if (wait > 0) await sleep(wait); last = Date.now(); }
async function callApi(fn, body) {
  await pace();
  return new Promise((resolve, reject) => {
    const req = { method: "POST", headers: { "x-forwarded-for": "daily-" + (n++) }, body };
    const res = { code: 200, status(c) { this.code = c; return this; }, json(o) { this.code < 300 ? resolve(o) : reject(new Error(o.error || "HTTP " + this.code)); } };
    fn(req, res).catch(reject);
  });
}

const pickSchema = {
  type: "object",
  properties: {
    picks: {
      type: "array",
      items: {
        type: "object",
        properties: {
          index: { type: "integer", description: "The number of the statement in the list." },
          topic: { type: "string", description: "One or two words, e.g. Economy, Immigration, Health Care, Courts, Elections, Energy, Defense, Education, Taxes, World." },
        },
        required: ["index", "topic"],
      },
    },
  },
  required: ["picks"],
};

async function pickStories(items) {
  const list = items.map((x, i) => i + ". [" + x.source + "] " + x.title + " — " + x.body.slice(0, 200).replace(/\s+/g, " ")).join("\n");
  await pace();
  const r = await callModel({
    system: PRINCIPLES,
    schema: pickSchema,
    user: "These are recent official statements and press releases from the White House and from Democratic and Republican offices in Congress. " +
      "Choose the " + (HOW_MANY + 6) + " best ones for a media-literacy site that shows readers how wording can shape their opinion.\n\n" +
      "Prefer:\n- Statements about real policy or political issues people care about (the economy, immigration, health care, courts, elections, taxes, energy, foreign policy).\n" +
      "- Statements with loaded, emotional, one-sided or exaggerated wording, where a neutral version would read noticeably differently.\n\n" +
      "Rules:\n- Each pick must be about a different issue or event.\n- Include both Democratic and Republican sources, as evenly as you can.\n- No more than two from one source.\n" +
      "- Skip schedules, event notices, short announcements with no argument, holiday greetings, and anything that is mostly a reprinted news article or op-ed.\n\n" +
      "Statements:\n" + list,
  });
  return (r.picks || []).filter((p) => Number.isInteger(p.index) && items[p.index]);
}

// Used when the AI is unavailable: a simple keyword guess at the topic.
const TOPIC_WORDS = [
  ["Economy", /econom|inflation|price|jobs?\b|wage|tariff|trade|market|budget|deficit|debt|spending|tax/i],
  ["Immigration", /immigra|border|migrant|deport|asylum|ice\b/i],
  ["Health", /health|medicaid|medicare|drug|hospital|vaccine|obamacare|aca\b|insurance/i],
  ["Courts", /court|judge|justice|ruling|lawsuit|supreme|indict|trial|doj\b/i],
  ["Elections", /elect|vote|voter|ballot|campaign|midterm|redistrict/i],
  ["Energy", /energy|oil|gas\b|climate|electric|power grid|emission|drilling/i],
  ["World", /ukrain|russia|china|israel|gaza|iran|nato|foreign|war\b|venezuela|mexico|canada/i],
  ["Defense", /defense|military|troops|pentagon|veteran|army|navy/i],
  ["Education", /school|student|education|college|universit/i],
  ["Safety", /crime|police|shooting|gun|fentanyl|drug traffick/i],
  ["Holidays", /thanksgiving|christmas|holiday|black friday/i],
  ["Weather", /storm|snow|hurricane|weather|flood|wildfire|tornado/i],
];
const guessTopic = (t) => (TOPIC_WORDS.find(([, re]) => re.test(t)) || ["Politics"])[0];

function pickWithoutAI(items) {
  // Newest first, preferring statements whose feed text is already long (likely real arguments, not notices).
  return items.map((x, index) => ({ index, x }))
    .sort((a, b) => (b.x.body.length >= 400) - (a.x.body.length >= 400) || (b.x.when || 0) - (a.x.when || 0))
    .slice(0, HOW_MANY + 10).map(({ index, x }) => ({ index, topic: guessTopic(x.title + " " + x.body.slice(0, 300)) }));
}

function balance(picks, items) {
  // Sides take turns (a, c, a, c...), no more than 2 per source. Extra picks stay at the end as backups.
  const sides = { a: [], c: [] }, perSource = {}, seen = new Set();
  for (const p of picks) {
    const it = items[p.index];
    if (seen.has(p.index) || (perSource[it.source] || 0) >= 2) continue;
    seen.add(p.index); perSource[it.source] = (perSource[it.source] || 0) + 1;
    (sides[it.side] || sides.c).push(p);
  }
  const out = [];
  while (sides.a.length || sides.c.length) for (const s of ["a", "c"]) if (sides[s].length) out.push(sides[s].shift());
  return out;
}

const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function previous() {
  try { return JSON.parse(fs.readFileSync(OUT, "utf8")); } catch { return {}; }
}

async function candidates(sources) {
  const all = (await Promise.all(sources.map(fetchFeed))).flat();
  const cutoff = Date.now() - MAX_AGE_DAYS * 86400000;
  const seen = new Set();
  return all
    .filter((x) => !x.when || x.when > cutoff)
    .filter((x) => { const k = x.title.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })
    .filter(usable);
}

async function probe() {
  const cutoff = Date.now() - MAX_AGE_DAYS * 86400000, fresh = Date.now() - 21 * 86400000;
  const queue = [...CANDIDATES, ...newsCandidates()], tally = { ok: 0, fail: 0 };
  async function one(src) {
    let items;
    try { items = parseFeed(await fetchText(src.url), src); }
    catch (e) { tally.fail++; return; }
    if (!items.length) { tally.fail++; return; }
    tally.ok++;
    const recent = items.filter((x) => x.when && x.when > cutoff);
    const good = recent.filter(usable);
    const newest = items.reduce((m, x) => Math.max(m, x.when || 0), 0);
    if (newest < fresh) { console.log("PROBE STALE |", src.side, "|", src.url, "| newest", newest ? new Date(newest).toISOString().slice(0, 10) : "none"); return; }
    const sample = good[0] || items.filter(usable)[0];
    let len = sample ? sample.body.length : 0, how = "feed";
    if (sample && len < MIN_CHARS) { len = (await fullText(sample)).length; how = "page"; }
    console.log("PROBE OK |", src.side, "|", src.name, "|", src.url, "| items", items.length, "| recent", recent.length, "| usable", good.length,
      "| newest", new Date(newest).toISOString().slice(0, 10), "| sample text", len, how, "|", sample ? sample.title.slice(0, 60) : "");
  }
  await Promise.all(Array.from({ length: 8 }, async () => { while (queue.length) await one(queue.shift()); }));
  console.log("PROBE DONE", tally);
  // News feeds for the top stories.
  const nt = { ok: 0, stale: 0, failed: 0 };
  await Promise.all(NEWS.map(async (n) => {
    try {
      const items = parseFeed(await fetchText(n.url), { name: n.outlet, side: n.lean });
      const newest = Math.max(0, ...items.map((x) => x.when || 0));
      const fresh = items.filter((x) => x.when && x.when > Date.now() - 36 * 3600000).length;
      if (!items.length || (newest && newest < Date.now() - 4 * 86400000)) { nt.stale++; console.log("NEWS STALE |", n.outlet, "|", n.url, "|", items.length, "items"); return; }
      nt.ok++; console.log("NEWS OK |", n.outlet, "|", n.url, "|", items.length, "items,", fresh, "in 36h");
    } catch (e) { nt.failed++; console.log("NEWS FAILED |", n.outlet, "|", n.url, "|", e.message); }
  }));
  console.log("NEWS PROBE DONE", nt);
}


/* ---------- Today's top stories: how outlets across the spectrum headlined the same events ---------- */
// Leans are AllSides Media Bias Ratings (allsides.com/media-bias): L = Left or Lean Left, C = Center, R = Right or Lean Right.
// Only headlines and links are shown on the site; summaries are written by Gemini in its own words.
// How each outlet gets its side: the average of three independent bias ratings (AllSides, Ad Fontes Media, Media Bias/Fact Check),
// the same method Ground News uses. The side comes from the outlet, never from the words in one article.
// Ratings as listed on ground.news/interest/<outlet> in Nov 2026; where only AllSides was available, null marks the others.
const RATINGS = {
  "NPR": ["Lean Left", "Center", "Lean Left"], "Axios": ["Lean Left", "Center", "Lean Left"], "NBC News": ["Lean Left", "Center", "Lean Left"],
  "Politico": ["Lean Left", "Lean Left", "Lean Left"], "The Washington Post": ["Lean Left", "Lean Left", "Lean Left"], "Time": ["Lean Left", "Lean Left", "Lean Left"],
  "Vox": ["Left", "Lean Left", "Left"], "The New York Times": ["Lean Left", null, null], "ABC News": ["Lean Left", null, null], "The Guardian": ["Left", null, null], "The Atlantic": ["Left", null, null],
  "CBS News": ["Lean Left", "Center", "Lean Right"], "Bloomberg": ["Center", "Center", "Lean Left"], "Newsweek": ["Center", "Center", "Lean Right"], "Reason": ["Center", "Center", "Lean Right"],
  "The Hill": ["Center", "Center", "Center"], "Christian Science Monitor": ["Center", "Center", "Center"], "BBC News": ["Center", null, null], "NewsNation": ["Center", null, null],
  "Washington Examiner": ["Lean Right", "Lean Right", "Lean Right"], "The Washington Times": ["Lean Right", "Lean Right", "Lean Right"], "New York Post": ["Right", "Lean Right", "Lean Right"],
  "The Daily Caller": ["Lean Right", "Lean Right", "Right"], "Newsmax": ["Lean Right", "Right", "Right"], "National Review": ["Right", "Lean Right", "Right"], "Breitbart": ["Right", "Right", "Far Right"],
  "The Daily Wire": ["Right", "Right", "Right"], "The Federalist": ["Right", "Right", "Right"], "Washington Free Beacon": ["Right", "Right", "Right"], "Fox News": ["Right", null, null],
  "USA Today": ["Lean Left", "Center", "Lean Left"], "Los Angeles Times": ["Lean Left", "Lean Left", "Center"], "PBS NewsHour": ["Lean Left", "Center", "Lean Left"], "Business Insider": ["Lean Left", "Center", "Lean Left"],
  "CBC News": ["Lean Left", "Lean Left", "Lean Left"], "Chicago Sun-Times": ["Lean Left", "Center", "Lean Left"], "The Seattle Times": ["Center", "Lean Left", "Lean Left"], "ProPublica": ["Lean Left", "Lean Left", "Lean Left"],
  "Washington Monthly": ["Lean Left", "Lean Left", "Lean Left"], "The Free Press": [null, "Center", "Lean Left"], "HuffPost": ["Left", "Lean Left", "Left"], "MSNBC": ["Left", "Left", "Left"],
  "Slate": ["Left", "Lean Left", "Left"], "Salon": ["Left", "Left", "Left"], "Mother Jones": ["Left", "Left", "Lean Left"], "The Daily Beast": ["Left", "Lean Left", "Left"], "The New Republic": ["Left", "Left", "Left"],
  "The Intercept": ["Left", "Left", "Left"], "Raw Story": ["Left", "Left", "Left"], "Common Dreams": ["Left", "Left", "Left"], "Daily Kos": ["Left", "Left", "Left"], "Democracy Now!": ["Left", "Left", "Left"],
  "CNBC": ["Lean Left", "Center", "Center"], "Deseret News": ["Center", "Center", "Lean Right"], "Deutsche Welle": ["Center", "Center", "Lean Left"], "Euronews": ["Center", "Center", "Lean Left"],
  "Forbes": ["Center", "Center", "Center"], "France 24": [null, "Center", "Center"], "MarketWatch": ["Center", "Center", "Lean Right"], "Sky News": ["Lean Left", "Center", "Center"],
  "Straight Arrow News": ["Center", null, "Center"], "The Conversation": ["Lean Left", "Center", "Center"], "The Economist": ["Lean Left", "Center", "Center"],
  "Fox Business": ["Lean Right", "Lean Right", "Lean Right"], "The Epoch Times": ["Lean Right", "Lean Right", "Lean Right"], "The Dispatch": [null, "Center", "Lean Right"], "The Telegraph": ["Center", "Center", "Right"],
  "Hot Air": ["Lean Right", "Right", "Right"], "PJ Media": ["Right", "Far Right", "Far Right"], "RedState": ["Right", "Far Right", "Right"], "The American Spectator": ["Right", "Far Right", "Right"],
  "The Blaze": ["Right", "Right", "Right"], "The Daily Signal": ["Right", "Right", "Right"], "The Western Journal": ["Right", "Right", "Right"], "Townhall": ["Right", "Right", "Right"],
  "The Post Millennial": ["Right", "Lean Right", "Right"], "The New York Sun": ["Right", "Lean Right", "Right"],
  // Big outlets that show up in search results. AP, Reuters and the WSJ: AllSides ratings (Nov 2026); CNN: all three raters, from Ground News.
  "Associated Press": ["Lean Left", null, null], "Reuters": ["Center", null, null], "The Wall Street Journal": ["Center", null, null], "CNN": ["Lean Left", "Lean Left", "Lean Left"],
};
const SCALE = ["Far Left", "Left", "Lean Left", "Center", "Lean Right", "Right", "Far Right"];
function averageRating(list) {
  const v = list.filter(Boolean).map((r) => SCALE.indexOf(r) - 3);
  const avg = v.reduce((a, b) => a + b, 0) / v.length;
  return SCALE[Math.sign(avg) * Math.round(Math.abs(avg)) + 3]; // halves round away from Center, as Ground News does
}
const N = (outlet, _rating, url) => { const raters = RATINGS[outlet] || [_rating, null, null], rating = averageRating(raters);
  return { outlet, rating, raters, lean: /Left/.test(rating) ? "L" : /Right/.test(rating) ? "R" : "C", url }; };
const NEWS = [
  // Left / Lean Left
  N("NPR", "Lean Left", "https://feeds.npr.org/1001/rss.xml"),
  N("NPR", "Lean Left", "https://feeds.npr.org/1014/rss.xml"),
  N("NPR", "Lean Left", "https://feeds.npr.org/1004/rss.xml"),
  N("NPR", "Lean Left", "https://feeds.npr.org/1006/rss.xml"),
  N("NPR", "Lean Left", "https://feeds.npr.org/1019/rss.xml"),
  N("NPR", "Lean Left", "https://feeds.npr.org/1128/rss.xml"),
  N("NPR", "Lean Left", "https://feeds.npr.org/1007/rss.xml"),
  N("NPR", "Lean Left", "https://feeds.npr.org/1055/rss.xml"),
  N("The Guardian", "Left", "https://www.theguardian.com/us-news/rss"),
  N("The Guardian", "Left", "https://www.theguardian.com/us-news/us-politics/rss"),
  N("The Guardian", "Left", "https://www.theguardian.com/world/rss"),
  N("The Guardian", "Left", "https://www.theguardian.com/us/business/rss"),
  N("The Guardian", "Left", "https://www.theguardian.com/us/technology/rss"),
  N("The Guardian", "Left", "https://www.theguardian.com/us/environment/rss"),
  N("The Guardian", "Left", "https://www.theguardian.com/us/sport/rss"),
  N("CBS News", "Lean Left", "https://www.cbsnews.com/latest/rss/main"),
  N("CBS News", "Lean Left", "https://www.cbsnews.com/latest/rss/politics"),
  N("CBS News", "Lean Left", "https://www.cbsnews.com/latest/rss/world"),
  N("CBS News", "Lean Left", "https://www.cbsnews.com/latest/rss/moneywatch"),
  N("CBS News", "Lean Left", "https://www.cbsnews.com/latest/rss/health"),
  N("CBS News", "Lean Left", "https://www.cbsnews.com/latest/rss/technology"),
  N("CBS News", "Lean Left", "https://www.cbsnews.com/latest/rss/science"),
  N("NBC News", "Lean Left", "https://feeds.nbcnews.com/nbcnews/public/news"),
  N("NBC News", "Lean Left", "https://feeds.nbcnews.com/nbcnews/public/politics"),
  N("NBC News", "Lean Left", "https://feeds.nbcnews.com/nbcnews/public/world"),
  N("NBC News", "Lean Left", "https://feeds.nbcnews.com/nbcnews/public/business"),
  N("NBC News", "Lean Left", "https://feeds.nbcnews.com/nbcnews/public/health"),
  N("NBC News", "Lean Left", "https://feeds.nbcnews.com/nbcnews/public/tech"),
  N("ABC News", "Lean Left", "https://abcnews.go.com/abcnews/topstories"),
  N("ABC News", "Lean Left", "https://abcnews.go.com/abcnews/politicsheadlines"),
  N("ABC News", "Lean Left", "https://abcnews.go.com/abcnews/internationalheadlines"),
  N("ABC News", "Lean Left", "https://abcnews.go.com/abcnews/moneyheadlines"),
  N("ABC News", "Lean Left", "https://abcnews.go.com/abcnews/healthheadlines"),
  N("ABC News", "Lean Left", "https://abcnews.go.com/abcnews/technologyheadlines"),
  N("ABC News", "Lean Left", "https://abcnews.go.com/abcnews/sportsheadlines"),
  N("The New York Times", "Lean Left", "https://rss.nytimes.com/services/xml/rss/nyt/US.xml"),
  N("The New York Times", "Lean Left", "https://rss.nytimes.com/services/xml/rss/nyt/Politics.xml"),
  N("The New York Times", "Lean Left", "https://rss.nytimes.com/services/xml/rss/nyt/World.xml"),
  N("The New York Times", "Lean Left", "https://rss.nytimes.com/services/xml/rss/nyt/Business.xml"),
  N("The New York Times", "Lean Left", "https://rss.nytimes.com/services/xml/rss/nyt/Technology.xml"),
  N("The New York Times", "Lean Left", "https://rss.nytimes.com/services/xml/rss/nyt/Health.xml"),
  N("The New York Times", "Lean Left", "https://rss.nytimes.com/services/xml/rss/nyt/Climate.xml"),
  N("Politico", "Lean Left", "https://rss.politico.com/politics-news.xml"),
  N("Politico", "Lean Left", "https://rss.politico.com/congress.xml"),
  N("The Washington Post", "Lean Left", "https://feeds.washingtonpost.com/rss/national"),
  N("The Washington Post", "Lean Left", "https://feeds.washingtonpost.com/rss/politics"),
  N("The Washington Post", "Lean Left", "https://feeds.washingtonpost.com/rss/world"),
  N("The Washington Post", "Lean Left", "https://feeds.washingtonpost.com/rss/business"),
  N("Axios", "Lean Left", "https://api.axios.com/feed/"),
  N("Vox", "Left", "https://www.vox.com/rss/index.xml"),
  N("The Atlantic", "Left", "https://www.theatlantic.com/feed/all/"),
  N("Time", "Lean Left", "https://time.com/feed/"),
  // Center
  N("The Hill", "Center", "https://thehill.com/homenews/feed/"),
  N("The Hill", "Center", "https://thehill.com/policy/healthcare/feed/"),
  N("The Hill", "Center", "https://thehill.com/policy/technology/feed/"),
  N("The Hill", "Center", "https://thehill.com/policy/international/feed/"),
  N("The Hill", "Center", "https://thehill.com/policy/energy-environment/feed/"),
  N("The Hill", "Center", "https://thehill.com/business/feed/"),
  N("The Hill", "Center", "https://thehill.com/regulation/court-battles/feed/"),
  N("The Hill", "Center", "https://thehill.com/homenews/senate/feed/"),
  N("The Hill", "Center", "https://thehill.com/homenews/house/feed/"),
  N("BBC News", "Center", "https://feeds.bbci.co.uk/news/world/us_and_canada/rss.xml"),
  N("BBC News", "Center", "https://feeds.bbci.co.uk/news/world/rss.xml"),
  N("BBC News", "Center", "https://feeds.bbci.co.uk/news/business/rss.xml"),
  N("BBC News", "Center", "https://feeds.bbci.co.uk/news/technology/rss.xml"),
  N("BBC News", "Center", "https://feeds.bbci.co.uk/news/health/rss.xml"),
  N("BBC News", "Center", "https://feeds.bbci.co.uk/news/science_and_environment/rss.xml"),
  N("Newsweek", "Center", "https://www.newsweek.com/rss"),
  N("Bloomberg", "Center", "https://feeds.bloomberg.com/politics/news.rss"),
  N("Bloomberg", "Center", "https://feeds.bloomberg.com/markets/news.rss"),
  N("Bloomberg", "Center", "https://feeds.bloomberg.com/technology/news.rss"),
  N("NewsNation", "Center", "https://www.newsnationnow.com/feed/"),
  N("Christian Science Monitor", "Center", "https://rss.csmonitor.com/feeds/all"),
  // Right / Lean Right
  N("Fox News", "Right", "https://moxie.foxnews.com/google-publisher/latest.xml"),
  N("Fox News", "Right", "https://moxie.foxnews.com/google-publisher/politics.xml"),
  N("Fox News", "Right", "https://moxie.foxnews.com/google-publisher/us.xml"),
  N("Fox News", "Right", "https://moxie.foxnews.com/google-publisher/world.xml"),
  N("Fox News", "Right", "https://moxie.foxnews.com/google-publisher/health.xml"),
  N("Fox News", "Right", "https://moxie.foxnews.com/google-publisher/tech.xml"),
  N("Fox News", "Right", "https://moxie.foxnews.com/google-publisher/sports.xml"),
  N("New York Post", "Right", "https://nypost.com/news/feed/"),
  N("New York Post", "Right", "https://nypost.com/us-news/feed/"),
  N("New York Post", "Right", "https://nypost.com/world-news/feed/"),
  N("New York Post", "Right", "https://nypost.com/business/feed/"),
  N("New York Post", "Right", "https://nypost.com/tech/feed/"),
  N("New York Post", "Right", "https://nypost.com/sports/feed/"),
  N("Breitbart", "Right", "https://feeds.feedburner.com/breitbart"),
  N("Breitbart", "Right", "https://www.breitbart.com/politics/feed/"),
  N("Breitbart", "Right", "https://www.breitbart.com/economy/feed/"),
  N("Breitbart", "Right", "https://www.breitbart.com/world-news/feed/"),
  N("Washington Examiner", "Lean Right", "https://www.washingtonexaminer.com/feed"),
  N("The Washington Times", "Lean Right", "https://www.washingtontimes.com/rss/headlines/news/"),
  N("The Daily Caller", "Lean Right", "https://dailycaller.com/feed/"),
  N("National Review", "Right", "https://www.nationalreview.com/news/feed/"),
  N("The Daily Wire", "Right", "https://www.dailywire.com/feeds/rss.xml"),
  N("The Federalist", "Right", "https://thefederalist.com/feed/"),
  N("Washington Free Beacon", "Right", "https://freebeacon.com/feed/"),
  N("Reason", "Lean Right", "https://reason.com/feed/"),
  // More outlets, so big stories carry 20+ sources. Each one's side comes from RATINGS above.
  N("Los Angeles Times", "", "https://www.latimes.com/world-nation/rss2.0.xml"),
  N("Los Angeles Times", "", "https://www.latimes.com/politics/rss2.0.xml"),
  N("Los Angeles Times", "", "https://www.latimes.com/california/rss2.0.xml"),
  N("PBS NewsHour", "", "https://www.pbs.org/newshour/feeds/rss/headlines"),
  N("PBS NewsHour", "", "https://www.pbs.org/newshour/feeds/rss/politics"),
  N("Business Insider", "", "https://feeds.businessinsider.com/custom/all"),
  N("Chicago Sun-Times", "", "https://chicago.suntimes.com/rss/index.xml"),
  N("ProPublica", "", "https://www.propublica.org/feeds/propublica/main"),
  N("Washington Monthly", "", "https://washingtonmonthly.com/feed/"),
  N("The Free Press", "", "https://www.thefp.com/feed"),
  N("HuffPost", "", "https://www.huffpost.com/section/politics/feed"),
  N("HuffPost", "", "https://www.huffpost.com/section/world-news/feed"),
  N("Slate", "", "https://slate.com/feeds/all.rss"),
  N("Mother Jones", "", "https://www.motherjones.com/feed/"),
  N("The Daily Beast", "", "https://www.thedailybeast.com/arc/outboundfeeds/rss/articles/"),
  N("The New Republic", "", "https://newrepublic.com/rss.xml"),
  N("The Intercept", "", "https://theintercept.com/feed/?rss"),
  N("Raw Story", "", "https://www.rawstory.com/feed/"),
  N("Common Dreams", "", "https://www.commondreams.org/feeds/feed.rss"),
  N("Daily Kos", "", "https://www.dailykos.com/blogs/main.rss"),
  N("Democracy Now!", "", "https://www.democracynow.org/democracynow.rss"),
  N("CNBC", "", "https://www.cnbc.com/id/100003114/device/rss/rss.html"),
  N("CNBC", "", "https://www.cnbc.com/id/10000113/device/rss/rss.html"),
  N("CNBC", "", "https://www.cnbc.com/id/100727362/device/rss/rss.html"),
  N("Deseret News", "", "https://www.deseret.com/arc/outboundfeeds/rss/?outputType=xml"),
  N("Deutsche Welle", "", "https://rss.dw.com/rdf/rss-en-all"),
  N("Euronews", "", "https://www.euronews.com/rss"),
  N("France 24", "", "https://www.france24.com/en/rss"),
  N("MarketWatch", "", "https://feeds.content.dowjones.io/public/rss/mw_topstories"),
  N("Sky News", "", "https://feeds.skynews.com/feeds/rss/world.xml"),
  N("Sky News", "", "https://feeds.skynews.com/feeds/rss/us.xml"),
  N("The Conversation", "", "https://theconversation.com/us/articles.atom"),
  N("The Economist", "", "https://www.economist.com/united-states/rss.xml"),
  N("The Economist", "", "https://www.economist.com/international/rss.xml"),
  N("Fox Business", "", "https://feeds.foxbusiness.com/foxbusiness/latest"),
  N("The Dispatch", "", "https://thedispatch.com/feed/"),
  N("The Telegraph", "", "https://www.telegraph.co.uk/rss.xml"),
  N("Hot Air", "", "https://hotair.com/feed"),
  N("PJ Media", "", "https://pjmedia.com/feed"),
  N("RedState", "", "https://redstate.com/feed"),
  N("The American Spectator", "", "https://spectator.org/feed/"),
  N("The Blaze", "", "https://www.theblaze.com/feeds/feed.rss"),
  N("The Daily Signal", "", "https://www.dailysignal.com/feed/"),
  N("The Western Journal", "", "https://www.westernjournal.com/feed/"),
  N("Townhall", "", "https://townhall.com/feed"),
  N("The Post Millennial", "", "https://thepostmillennial.com/feed"),
];
const TOP_MAX = 140;    // stories per day, aiming for about 15 per main topic
const PER_BATCH = 10;   // stories analyzed per AI call (the free tier allows about 20 calls a day per model)
const MAX_SOURCES = 25; // outlets kept per story
const READ_PER_STORY = 8; // article pages read per story for the comparison (balanced across sides); the rest are compared by headline
const KEEP_DAYS = 4;    // earlier days' stories stay on topic pages this long
const MAIN_TOPICS = ["Politics", "World", "Economy", "Courts", "Defense", "Weather", "Holidays", "Elections"];
const TOPICS = [...MAIN_TOPICS, "Business", "Tech", "Health", "Science", "Climate", "Crime", "Immigration", "Education", "Sports", "Entertainment"];

const clusterSchema = {
  type: "object",
  properties: {
    stories: {
      type: "array",
      items: {
        type: "object",
        properties: {
          topic: { type: "string", enum: TOPICS },
          members: { type: "array", items: { type: "integer" }, description: "Numbers of EVERY headline about this same event, one per outlet, up to 25." },
          headline: { type: "string", description: "A neutral headline in your own words: facts only, no loaded words." },
          summary: { type: "string", description: "Two short neutral sentences in your own words saying what happened. Do not copy outlet wording." },
          query: { type: "string", description: "3 to 6 search keywords that would find news articles about exactly this event (names, places, the key noun), e.g. 'Deb Fischer husband death'." },
        },
        required: ["topic", "members", "headline", "summary", "query"],
      },
    },
  },
  required: ["stories"],
};
const framingSchema = {
  type: "object",
  properties: {
    headlines: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          about: { type: "boolean", description: "False if this headline is not actually about the event it is listed under." },
          flags: { type: "array", items: { type: "object", properties: {
            quote: { type: "string", description: "Exact words copied from that headline." },
            type: { type: "string", enum: ["emotional_language", "loaded_term", "subjective_claim", "political_framing", "sensationalism", "selective_emphasis", "unequal_attribution", "headline"] },
            explanation: { type: "string", description: "One short sentence: why this wording pushes the reader." },
          }, required: ["quote", "type", "explanation"] } },
        },
        required: ["id", "about", "flags"],
      },
    },
    stories: {
      type: "array",
      items: { type: "object", properties: {
        k: { type: "integer" },
        story: { type: "array", items: { type: "string" }, description: "The full story in 5 to 8 short paragraphs, in your own neutral words, using only facts found in the reports given. Say who reported each claim (e.g. 'NPR reported'). Include who, what, when, where, numbers, the substance of quotes and official responses that appear in the reports. Never add facts that are not in the reports, and never copy a sentence from them." },
        leftSummary: { type: "array", items: { type: "string" }, description: "3 or 4 short bullet points: what the LEFT-rated outlets reported, in your own neutral words. Empty if no left outlet covered it." },
        centerSummary: { type: "array", items: { type: "string" }, description: "3 or 4 bullets for the CENTER-rated outlets. Empty if none." },
        rightSummary: { type: "array", items: { type: "string" }, description: "3 or 4 bullets for the RIGHT-rated outlets. Empty if none." },
        agree: { type: "string", description: "One sentence: the facts that coverage on every side shares." },
        leftEmphasis: { type: "string", description: "One or two sentences that start by naming left-rated outlets (e.g. 'NPR and The Guardian lead with...') and say the specific fact or angle they put first, compared with the other sides. Empty if none." },
        centerEmphasis: { type: "string", description: "One sentence that starts by naming center-rated outlets and says what they put first. Empty if none." },
        rightEmphasis: { type: "string", description: "One or two sentences that start by naming right-rated outlets (e.g. 'Fox News and the New York Post lead with...') and say the specific fact or angle they put first, compared with the other sides. Empty if none." },
        divide: { type: "string", description: "One sentence naming the real question the sides answer differently (e.g. 'whether the ruling protects free speech or shields a biased network'). If coverage is essentially the same, say so plainly." },
        converge: { type: "boolean", description: "True when the sides report the story in essentially the same way." },
        phrases: { type: "array", description: "Up to 6 telling phrases that show each side's framing, copied exactly from an outlet's headline or text.", items: { type: "object", properties: {
          side: { type: "string", enum: ["L", "C", "R"] },
          outlet: { type: "string" },
          text: { type: "string", description: "Exact words from that outlet, 1 to 6 words." },
        }, required: ["side", "outlet", "text"] } },
      }, required: ["k", "story", "leftSummary", "centerSummary", "rightSummary", "agree", "leftEmphasis", "centerEmphasis", "rightEmphasis", "divide", "converge", "phrases"] },
    },
  },
  required: ["headlines", "stories"],
};

const SIDE_RULES = `How to compare the sides. Each outlet's side (left, center, right) is already set by its media bias rating, shown next to it; never judge an outlet's side from its words, and never say a word "makes" coverage left or right.
- Summaries: for each side, 3 or 4 neutral bullets of what that side's outlets reported. Facts, not adjectives.
- Then compare, the way a careful editor would:
  agree = the facts every side shares.
  each side's emphasis = what that side's coverage puts first, what it stresses or adds, whose voices it relies on, and the frame that results, compared with the other sides. Be specific: name outlets and facts.
  phrases = telling words copied exactly from the outlets (e.g. a left outlet calling a ruling a "major win" against a "censorship war", a right outlet calling the judge an "activist"), each tagged with its side and outlet. Only use words that really appear in that outlet's headline or text.
  divide = the real question the sides answer differently.
- Be honest. Many stories (weather, deaths, sports, disasters) are covered the same way on every side; then say so in divide, set converge to true, keep emphasis lines short and factual, and don't invent differences.
- Never write vague lines such as "Left-leaning outlets focused on the official statement" or "Right-leaning outlets focused on updating the public". Say what specifically was put first and how that changes what a reader takes away.
- When an outlet's text is only a short feed summary, rely on its headline and summary and don't guess about the rest.`;

async function newsItems() {
  const all = (await Promise.all(NEWS.map(async (n) => {
    try {
      const items = parseFeed(await fetchText(n.url), { name: n.outlet, side: n.lean });
      console.log("news ok", n.outlet, items.length);
      return items.map((x) => ({ ...x, outlet: n.outlet, rating: n.rating, raters: n.raters, lean: n.lean }));
    } catch (e) { console.log("news failed", n.outlet, n.url, e.message); return []; }
  }))).flat();
  const cutoff = Date.now() - 40 * 3600000, seen = new Set();
  return all.filter((x) => (!x.when || x.when > cutoff) && !/^(watch|live|video|opinion|podcast|quiz)\b/i.test(x.title))
    .filter((x) => { const k = x.title.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
}

// Used when the AI is unavailable: group headlines that share at least two uncommon words.
const STOP = new Set("about after again against amid among another around because before being between could during every first from have here into just last like more most much news over said says some still than that their them then there these they this those through under until very what when where which while will with would year years your report reports video watch live update updates first-ever".split(" "));
function words(t) {
  return new Set(t.toLowerCase().replace(/[’']s\b/g, "").match(/[a-z][a-z-]{3,}/g)?.filter((w) => !STOP.has(w)).map((w) => w.replace(/(ies)$/, "y").replace(/s$/, "")) || []);
}
function clusterWithoutAI(items) {
  const W = items.map((x) => words(x.title));
  const df = {}; W.forEach((ws) => ws.forEach((w) => (df[w] = (df[w] || 0) + 1)));
  const rare = (w) => df[w] <= Math.max(8, items.length * 0.2); // skip words that appear in a big share of all headlines
  const groups = [], used = new Set();
  const order = items.map((_, i) => i);
  for (const i of order) {
    if (used.has(i)) continue;
    const g = [i];
    for (const j of order) {
      if (j === i || used.has(j) || g.some((k) => items[k].outlet === items[j].outlet)) continue;
      const shared = [...W[i]].filter((w) => W[j].has(w) && rare(w));
      if (shared.length >= 2) g.push(j);
    }
    if (new Set(g.map((k) => items[k].outlet)).size >= 3) { g.forEach((k) => used.add(k)); groups.push(g); }
  }
  const leanCount = (g) => new Set(g.map((k) => items[k].lean)).size;
  groups.sort((a, b) => leanCount(b) - leanCount(a) || b.length - a.length);
  return groups.slice(0, TOP_MAX + 2).map((g) => {
    const center = g.find((k) => items[k].lean === "C") ?? g[0];
    return { topic: guessTopic(g.map((k) => items[k].title).join(" ")), members: g, headline: items[center].title, summary: "", fromOutlet: items[center].outlet };
  });
}

// The outlet's own short summary from its feed, cut at a sentence end: a brief excerpt shown with a link to the full article.
function excerpt(body, title) {
  let t = (body || "").replace(/\s+/g, " ").trim();
  if (!t || t.toLowerCase().startsWith(title.toLowerCase().slice(0, 40))) t = t.slice(title.length).trim();
  if (t.length <= 300) return t;
  const cut = t.slice(0, 300), end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("? "), cut.lastIndexOf("! "));
  return end > 120 ? cut.slice(0, end + 1) : cut.replace(/\s+\S*$/, "") + "…";
}

// The article's own page, for a much fuller picture than the feed's teaser. Paywalled pages fall back to the teaser.
async function articleText(x) {
  try { const t = pageParagraphs(await fetchText(x.url)); if (t.length > (x.body || "").length + 200) return { text: t.slice(0, 2200), full: true }; } catch {}
  return { text: (x.body || "").slice(0, 700), full: false };
}
async function mapLimit(list, limit, fn) {
  const out = new Array(list.length); let i = 0;
  await Promise.all(Array.from({ length: limit }, async () => { while (i < list.length) { const k = i++; out[k] = await fn(list[k], k); } }));
  return out;
}
const norm = (t) => (t || "").toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ");
function cleanPhrases(list, its, textOf) {
  const seen = new Set();
  return (list || []).filter((p) => p && p.text && p.outlet).map((p) => {
    const it = its.find((x) => norm(x.outlet) === norm(p.outlet)); if (!it) return null;
    if (!norm(textOf[it.outlet] || "").includes(norm(p.text))) return null; // keep only words that really appear
    return { side: it.lean, outlet: it.outlet, text: String(p.text).trim() };   // the side comes from the outlet's rating
  }).filter((p) => p && !seen.has(p.text.toLowerCase()) && seen.add(p.text.toLowerCase())).slice(0, 6);
}

// Google News search: how a story reaches 20+ sources. Its results come from thousands of outlets; Unspun keeps only
// the ones with a media bias rating in RATINGS, so every source still has a known side. Only headlines and links are kept.
const normName = (s) => (s || "").toLowerCase().replace(/^the\s+/, "").replace(/\.(com|org|net|co\.uk)$/, "").replace(/[^a-z0-9]+/g, " ").trim();
const SOURCE_ALIASES = { "nyt": "The New York Times", "new york times": "The New York Times", "bbc": "BBC News", "bbc com": "BBC News", "pbs": "PBS NewsHour", "pbs news": "PBS NewsHour",
  "dw": "Deutsche Welle", "dw com": "Deutsche Welle", "theblaze": "The Blaze", "blaze media": "The Blaze", "fox news digital": "Fox News", "foxnews": "Fox News", "cbc": "CBC News", "cbc ca": "CBC News",
  "ms now": "MSNBC", "epoch times": "The Epoch Times", "nationalreview": "National Review", "national review online": "National Review", "daily caller": "The Daily Caller", "daily wire": "The Daily Wire",
  "daily signal": "The Daily Signal", "western journal": "The Western Journal", "post millennial": "The Post Millennial", "new york sun": "The New York Sun", "american spectator": "The American Spectator",
  "free beacon": "Washington Free Beacon", "washington free beacon": "Washington Free Beacon", "the washington times": "The Washington Times", "washingtontimes": "The Washington Times",
  "csmonitor": "Christian Science Monitor", "christian science monitor": "Christian Science Monitor", "latimes": "Los Angeles Times", "la times": "Los Angeles Times", "chicago sun times": "Chicago Sun-Times",
  "seattle times": "The Seattle Times", "usa today": "USA Today", "huffington post": "HuffPost", "huffpost": "HuffPost", "abc news": "ABC News", "nbc news": "NBC News", "cbs news": "CBS News",
  "democracy now": "Democracy Now!", "redstate": "RedState", "red state": "RedState", "pjmedia": "PJ Media", "hotair": "Hot Air", "newsnation": "NewsNation", "newsnationnow": "NewsNation",
  "straight arrow news": "Straight Arrow News", "san": "Straight Arrow News", "fox business": "Fox Business", "foxbusiness": "Fox Business", "business insider": "Business Insider", "bloomberg": "Bloomberg",
  "associated press": "Associated Press", "ap": "Associated Press", "ap news": "Associated Press", "apnews": "Associated Press", "reuters": "Reuters", "wall street journal": "The Wall Street Journal",
  "wsj": "The Wall Street Journal", "cnn": "CNN", "cnn international": "CNN" };
const SOURCE_MAP = (() => { const m = {}; Object.keys(RATINGS).forEach((o) => { m[normName(o)] = o; }); for (const [k, v] of Object.entries(SOURCE_ALIASES)) if (RATINGS[v]) m[normName(k)] = v; return m; })();
const GN = { searches: 0, failed: 0, results: 0, rated: 0, unrated: {} };
async function googleNews(query) {
  const url = "https://news.google.com/rss/search?q=" + encodeURIComponent(query + " when:2d") + "&hl=en-US&gl=US&ceid=US:en";
  GN.searches++;
  let xml; try { xml = await fetchText(url); } catch (e) { GN.failed++; if (GN.failed <= 3) console.log("Google News search failed:", e.message); return []; }
  const found = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)];
  GN.results += found.length;
  const out = found.map((m) => {
    const b = m[1], get = (t) => (b.match(new RegExp("<" + t + "[^>]*>([\\s\\S]*?)</" + t + ">")) || [])[1] || "";
    const srcName = htmlToText(get("source")), outlet = SOURCE_MAP[normName(srcName)];
    if (!outlet) { GN.unrated[srcName] = (GN.unrated[srcName] || 0) + 1; return null; } // only outlets with a known rating
    const raters = RATINGS[outlet], rating = averageRating(raters);
    const title = htmlToText(get("title")).replace(/\s+-\s+[^-]{2,60}$/, "").trim();
    return title ? { title, url: htmlToText(get("link")), when: Date.parse(get("pubDate")) || null, body: "", outlet, rating, raters, lean: /Left/.test(rating) ? "L" : /Right/.test(rating) ? "R" : "C", via: "google" } : null;
  }).filter(Boolean);
  GN.rated += out.length;
  return out;
}
const TOPIC_QUERIES = { Politics: "Congress OR Senate OR \"White House\" OR governor", World: "international OR Ukraine OR Gaza OR China OR Europe", Economy: "economy OR inflation OR jobs OR \"stock market\" OR tariffs",
  Courts: "judge OR court OR ruling OR lawsuit OR \"Supreme Court\"", Defense: "Pentagon OR military OR troops OR defense OR Navy", Weather: "storm OR snow OR weather OR flooding OR hurricane OR wildfire",
  Holidays: "Thanksgiving OR Christmas OR holiday OR \"Black Friday\" OR Hanukkah", Elections: "election OR voters OR ballot OR campaign OR primary OR candidate" };

export async function topStories() {
  let items = await newsItems();
  // Widen the pool with Google News results for each main topic, so every topic has enough stories to choose from.
  const seenTitle = new Set(items.map((x) => normName(x.title)));
  let extra = 0;
  for (const q of Object.values(TOPIC_QUERIES)) for (const x of await googleNews(q)) { const k = normName(x.title); if (!seenTitle.has(k)) { seenTitle.add(k); items.push(x); extra++; } }
  console.log("Google News topic searches added", extra, "headlines from rated outlets");
  // Keep the list a manageable size while giving every outlet a fair share.
  const byOutlet = {};
  items.forEach((x) => (byOutlet[x.outlet] = byOutlet[x.outlet] || []).push(x));
  items = Object.values(byOutlet).flatMap((list) => list.slice(0, 45)).slice(0, 3600);
  console.log("news candidates", items.length, "from", Object.keys(byOutlet).length, "outlets");
  if (items.length < 30) throw new Error("Not enough news headlines today.");

  // Step 1: the AI names the day's events. Step 2: matching by shared words adds every other outlet's headline about each event,
  // because the AI reliably names events but lists only some of the headlines about each one. Step 3: a second AI pass over
  // the headlines left over finds more events, favoring topics that are still short of about 15.
  const askEvents = async (idx, want, note) => {
    const lines = idx.map((i, n) => n + ". [" + items[i].outlet + "] " + items[i].title).join("\n");
    await pace();
    const r = await callModel({
      system: PRINCIPLES, schema: clusterSchema, maxTokens: 65536,
      user: "These are headlines from about " + Object.keys(byOutlet).length + " news outlets across the political spectrum. Find up to " + want + " separate news events that at least 3 different outlets covered. " + note +
        " Prefer events covered by outlets on different sides. Never list the same event twice. " +
        "For each event list EVERY headline about that exact event, one per outlet, up to 25 (the more outlets the better), pick its topic, then write a neutral headline and a two-sentence neutral summary in your own words.\n\nHeadlines:\n" + lines,
    });
    return (r.stories || []).map((st) => ({ ...st, members: (st.members || []).filter((n) => Number.isInteger(n) && idx[n] !== undefined).map((n) => idx[n]) }));
  };
  const topicNote = "Aim for about 15 events in each of these topics where the headlines support it: " + MAIN_TOPICS.join(", ") + "; then add events from the other topics (" + TOPICS.slice(MAIN_TOPICS.length).join(", ") + ").";
  let groups;
  try { groups = await askEvents(items.map((_, i) => i), TOP_MAX, topicNote); }
  catch (e) { throw new Error("AI grouping failed, keeping the earlier stories: " + e.message); } // stories without the AI's analysis aren't worth showing

  // Word vectors (weighted so words that appear in many headlines count for little) for matching headlines to events.
  const bag = items.map((x) => [...words(x.title + " " + (x.body || "").slice(0, 220))]);
  const df = {}; bag.forEach((ws) => ws.forEach((w) => (df[w] = (df[w] || 0) + 1)));
  const unit = (v) => { const n = Math.sqrt(Object.values(v).reduce((a, b) => a + b * b, 0)) || 1; for (const k in v) v[k] /= n; return v; };
  const V = bag.map((ws) => unit(Object.fromEntries(ws.map((w) => [w, Math.log(items.length / df[w])]))));
  const cos = (a, b) => { let t = 0; for (const k in a) if (b[k]) t += a[k] * b[k]; return t; };
  const centroid = (m) => { const c = {}; m.forEach((i) => { for (const k in V[i]) c[k] = (c[k] || 0) + V[i][k]; }); return unit(c); };
  const matched = new Set(); // every headline that belongs to an event, including an outlet's second headline about it
  const expand = (gs) => {
    const taken = new Set(gs.flatMap((g) => g.members));
    taken.forEach((i) => matched.add(i));
    const cents = gs.map((g) => centroid(g.members));
    const add = gs.map(() => []);
    items.forEach((x, i) => {
      if (taken.has(i)) return;
      let bg = -1, bs = 0, s2 = 0;
      cents.forEach((c, g) => { const t = cos(V[i], c); if (t > bs) { s2 = bs; bs = t; bg = g; } else if (t > s2) s2 = t; });
      if (bg >= 0 && bs >= 0.34 && bs - s2 >= 0.06) { add[bg].push({ i, t: bs }); matched.add(i); } // clearly about one event, not two
    });
    let added = 0;
    gs.forEach((g, k) => {
      const have = new Set(g.members.map((i) => items[i].outlet));
      add[k].sort((a, b) => b.t - a.t).forEach(({ i }) => { if (!have.has(items[i].outlet)) { have.add(items[i].outlet); g.members.push(i); added++; } });
    });
    return added;
  };
  console.log("events from AI:", groups.length, "| headlines added by word matching:", expand(groups));

  const short = () => { const n = {}; groups.forEach((g) => (n[g.topic] = (n[g.topic] || 0) + 1)); return MAIN_TOPICS.filter((t) => (n[t] || 0) < 15).map((t) => t + " (" + (n[t] || 0) + " so far)"); };
  const rest = items.map((_, i) => i).filter((i) => !matched.has(i));
  if (groups.length < TOP_MAX && rest.length > 60) {
    try {
      let more = await askEvents(rest, TOP_MAX - groups.length, "These are the headlines left over after a first pass, so every event here is new. Focus first on these topics, which still need more events: " + (short().join(", ") || "any") + "; then any other topic (" + TOPICS.join(", ") + ").");
      // Drop any "new" event that is really one we already have.
      const firstCents = groups.map((g) => centroid(g.members));
      more = more.filter((g) => g.members.length && !firstCents.some((c) => cos(centroid(g.members), c) >= 0.5));
      console.log("second pass found", more.length, "more events | headlines added by word matching:", expand(more));
      groups = groups.concat(more);
    } catch (e) { console.log("second grouping pass failed, keeping the first:", e.message); }
  }

  // Search Google News for each event and add every rated outlet that covered it (one headline per outlet).
  let found = 0;
  await mapLimit(groups, 4, async (g) => {
    const q = (g.query || g.headline || "").trim(); if (!q) return;
    const have = new Set(g.members.map((i) => items[i].outlet));
    for (const x of await googleNews(q)) { if (have.has(x.outlet)) continue; have.add(x.outlet); items.push(x); g.members.push(items.length - 1); found++; }
  });
  console.log("Google News event searches added", found, "sources");
  console.log("Google News totals:", GN.searches, "searches,", GN.failed, "failed,", GN.results, "results,", GN.rated, "from rated outlets | most common unrated sources:",
    Object.entries(GN.unrated).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => k + " " + v).join(", "));

  let stories = groups.map((st) => {
    const seenOutlet = new Set();
    // Feed headlines first (they come with the outlet's own summary and a direct link), then search results.
    const ordered = (st.members || []).filter((i) => Number.isInteger(i) && items[i]).sort((a, b) => (items[a].via ? 1 : 0) - (items[b].via ? 1 : 0));
    const valid = ordered.filter((i) => !seenOutlet.has(items[i].outlet) && seenOutlet.add(items[i].outlet));
    // Up to MAX_SOURCES outlets per story, taking turns between left, center and right so no side crowds the others out.
    const byLean = { L: [], C: [], R: [] }; valid.forEach((i) => byLean[items[i].lean].push(i));
    const members = [];
    while (members.length < MAX_SOURCES && (byLean.L.length || byLean.C.length || byLean.R.length)) for (const l of ["L", "C", "R"]) if (byLean[l].length && members.length < MAX_SOURCES) members.push(byLean[l].shift());
    return { ...st, topic: TOPICS.includes(st.topic) ? st.topic : guessTopic(st.headline || ""), members };
  }).filter((st) => st.members.length >= 3 && st.headline).sort((a, b) => b.members.length - a.members.length).slice(0, TOP_MAX);
  if (stories.length < 3) throw new Error("Couldn't group enough stories today.");
  const noAI = false;
  const counts = stories.map((st) => st.members.length);
  console.log("sources per story: average", (counts.reduce((a, b) => a + b, 0) / counts.length).toFixed(1), "| 20 or more:", counts.filter((n) => n >= 20).length, "| 10 or more:", counts.filter((n) => n >= 10).length);
  console.log("events:", stories.length, "| by topic:", JSON.stringify(stories.reduce((m, st) => (m[st.topic] = (m[st.topic] || 0) + 1, m), {})));

  // Read each article's own page so the comparison can rest on more than a headline.
  // Members are already in left, center, right turns, so the first READ_PER_STORY are balanced across sides.
  const need = [...new Set(stories.flatMap((st) => st.members.filter((i) => !items[i].via).slice(0, READ_PER_STORY)))];
  const texts = {};
  await mapLimit(need, 12, async (i) => { texts[i] = await articleText(items[i]); });
  stories.flatMap((st) => st.members).forEach((i) => { if (!texts[i]) texts[i] = { text: "", full: false }; });
  console.log("article pages read:", Object.values(texts).filter((t) => t.full).length, "of", need.length);

  const flagsById = {}, extraByK = {}, offTopic = new Set();
  let quotaOut = false;
  if (!noAI) for (let b = 0; b < stories.length && !quotaOut; b += PER_BATCH) {
    const batch = stories.slice(b, b + PER_BATCH);
    try {
      await pace();
      const f = await callModel({
        system: PRINCIPLES, schema: framingSchema, maxTokens: 65536,
        user: "Below are news events, each with the headlines and article texts from several outlets, labeled with the outlet, its side and its media bias rating. " +
          "For every headline, list the words that push the reader (loaded, emotional, sensational, or opinion stated as fact), copied exactly; many headlines are plain, so give those an empty list. " +
          "Then for each event: write the full story in 5 to 8 short neutral paragraphs (facts only, credited to the outlet that reported them, nothing the texts don't say); summarize each side; and compare them.\n\n" + SIDE_RULES + "\n\n" +
          batch.map((st, j) => { const k = b + j; const side = (l) => [...new Set(st.members.filter((i) => items[i].lean === l).map((i) => items[i].outlet))].join(", ") || "none";
            return "Event " + k + ": " + st.headline + "\n  Left-rated outlets: " + side("L") + " | Center-rated: " + side("C") + " | Right-rated: " + side("R") + "\n" + st.members.map((i, m) => "  id " + k + "-" + m + " [" + items[i].outlet + ", " + ({ L: "LEFT", C: "CENTER", R: "RIGHT" })[items[i].lean] + " side, rated " + items[i].rating + "] " + items[i].title +
            (texts[i].text ? "\n     " + (texts[i].full ? "Article text: " : "Feed summary only: ") + texts[i].text.replace(/\s+/g, " ") : "")).join("\n"); }).join("\n\n"),
      });
      (f.headlines || []).forEach((h) => { flagsById[h.id] = h.flags || []; if (h.about === false) offTopic.add(h.id); });
      (f.stories || []).forEach((s2) => { if (Number.isInteger(s2.k)) extraByK[s2.k] = s2; });
      console.log("analyzed events", b, "to", b + batch.length - 1);
    } catch (e) {
      console.log("AI analysis failed for events", b, "to", b + batch.length - 1, ":", e.message);
      if (/used up/i.test(e.message)) quotaOut = true;
    }
  }

  const day = new Date().toISOString().slice(0, 10), stamp = Date.now().toString(36);
  const done = stories.map((_, k) => k).filter((k) => extraByK[k] && (extraByK[k].story || []).length);
  console.log("events with full analysis:", done.length, "of", stories.length);
  if (done.length < 3) throw new Error("Too few stories were analyzed today; keeping the earlier stories.");
  if (offTopic.size) console.log("headlines the AI said were not about their event (removed):", offTopic.size);
  return done.map((k) => { const st = stories[k];
    const its = st.members.map((i, j) => offTopic.has(k + "-" + j) ? null : (() => {
      const x = items[i];
      const flags = (flagsById[k + "-" + j] || []).filter((fl) => fl.quote && x.title.includes(fl.quote)).slice(0, 4);
      return { outlet: x.outlet, rating: x.rating, raters: x.raters, lean: x.lean, title: x.title, url: x.url, when: x.when, flags, desc: excerpt(x.body, x.title) };
    })()).filter(Boolean);
    const cov = { L: 0, C: 0, R: 0 }; its.forEach((x) => cov[x.lean]++);
    const blindspot = cov.L === 0 && cov.R >= 2 ? "L" : cov.R === 0 && cov.L >= 2 ? "R" : null; // which side barely covered it
    const ex = extraByK[k] || {};
    const textOf = {}; st.members.forEach((i) => { textOf[items[i].outlet] = items[i].title + " " + texts[i].text; });
    const story = (ex.story || []).map((p) => String(p).trim()).filter(Boolean).slice(0, 10);
    const list = (a) => (a || []).map((p) => String(p).trim()).filter(Boolean).slice(0, 5);
    const sides = { L: cov.L ? { summary: list(ex.leftSummary), emphasis: ex.leftEmphasis || "" } : null, C: cov.C ? { summary: list(ex.centerSummary), emphasis: ex.centerEmphasis || "" } : null, R: cov.R ? { summary: list(ex.rightSummary), emphasis: ex.rightEmphasis || "" } : null };
    const comparison = { agree: ex.agree || "", divide: ex.divide || "", converge: !!ex.converge, phrases: cleanPhrases(ex.phrases, its, textOf) };
    return { id: "n" + k + "-" + stamp, day, topic: st.topic || "News", headline: st.headline, headlineFrom: st.fromOutlet || null, summary: st.summary || "", story, sides, comparison, compare: ex.divide || "", coverage: cov, blindspot, items: its };
   }).filter((n) => n.items.length >= 3);
}

// Earlier days' stories stay on topic pages for a few days, minus any that today's stories repeat.
function keepEarlier(prev, top) {
  const cutoff = Date.now() - KEEP_DAYS * 86400000;
  const prevDay = (prev.topUpdated || "").slice(0, 10);
  let saved = []; try { saved = JSON.parse(fs.readFileSync(ARCHIVE, "utf8")).stories || []; } catch {}
  const older = [...(prev.top || []).map((n) => ({ ...n, day: n.day || prevDay })), ...(prev.archive || []), ...saved];
  const todayWords = top.map((n) => words(n.headline));
  const same = (n) => { const w = words(n.headline); return todayWords.some((t) => { const both = [...w].filter((x) => t.has(x)).length; return both >= 3 && both / Math.min(w.size, t.size) >= 0.5; }); };
  const seen = new Set();
  return older.filter((n) => n && n.day && Date.parse(n.day) >= cutoff && !same(n) && !seen.has(n.id) && seen.add(n.id)).slice(0, 450);
}
function writeArchive(list) { fs.writeFileSync(ARCHIVE, JSON.stringify({ updated: new Date().toISOString(), stories: list })); console.log("wrote", ARCHIVE, list.length, "earlier stories"); }

export async function main() {
  const started = Date.now();
  const prev = previous();
  // The schedule starts a run every hour, because GitHub often starts scheduled runs hours late or skips them.
  // The first run after midnight Pacific makes the day's stories; later runs that day see that and stop here,
  // so the free AI allowance is only spent once. If a run fails, the next hour's run tries again.
  const ptDay = (t) => new Date(t).toLocaleDateString("en-US", { timeZone: "America/Los_Angeles" });
  const automatic = process.env.GITHUB_EVENT_NAME === "schedule" || process.env.NIGHTLY === "true"; // GitHub's schedule or Vercel's nightly start
  if (automatic && prev.updated && ptDay(prev.updated) === ptDay(Date.now())) {
    console.log("Stories were already updated today (" + prev.updated + ") - nothing to do.");
    return;
  }
  const reuseCutoff = Date.now() - REUSE_AFTER_DAYS * 86400000;
  const used = (prev.used || []).filter((u) => Date.parse(u.date) > reuseCutoff);
  const usedUrls = new Set(used.map((u) => u.url));

  let top = null;
  try { top = await topStories(); console.log("top stories:", top.length, "|", top.map((t) => t.topic + ": " + t.headline + " (" + t.items.length + " outlets, " + t.story.length + " paragraphs, sides " + ["L","C","R"].map((l) => t.sides[l] ? t.sides[l].summary.length : "-").join(",") + ", " + t.comparison.phrases.length + " phrases" + (t.comparison.converge ? ", same on all sides" : "") + ")").join(" | ")); }
  catch (e) { console.log("top stories failed, keeping yesterday's:", e.message); }
  if (process.argv.includes("--top-only")) {
    // Refresh only the top stories and keep today's statements as they are.
    if (!top) throw new Error("Top stories failed; nothing changed.");
    writeArchive(keepEarlier(prev, top));
    const { archive: _old, ...rest } = prev;
    fs.writeFileSync(OUT, JSON.stringify({ ...rest, updated: new Date().toISOString(), top, topUpdated: new Date().toISOString() }));
    console.log("wrote", OUT, top.length, "top stories (statements unchanged)");
    return;
  }

  const items = (await candidates(SOURCES)).filter((x) => !usedUrls.has(x.url)).slice(0, 150);
  console.log("candidates", items.length, "| a:", items.filter((x) => x.side === "a").length, "| c:", items.filter((x) => x.side === "c").length);
  let aiDown = false;
  let picked = [];
  if (items.length >= 4) {
    try { picked = await pickStories(items); }
    catch (e) { console.log("AI pick failed, picking without AI:", e.message); aiDown = /used up/i.test(e.message); picked = pickWithoutAI(items); }
  }
  const picks = picked.length ? balance(picked, items) : [];
  const stories = [], perSide = {};
  for (const p of picks) {
    if (stories.length >= HOW_MANY) break;
    if (Date.now() - started > TIME_BUDGET_MS) { console.log("time budget reached, saving what we have"); break; }
    const it = items[p.index];
    if ((perSide[it.side] || 0) >= PER_SIDE) continue;
    const body = await fullText(it);
    if (body.length < MIN_CHARS || body.length > MAX_CHARS) { console.log("skipping (length " + body.length + "):", it.title); continue; }
    const article = it.title + "\n\n" + body;
    // The full statement is always saved. The AI analysis is added when the free quota allows;
    // if it doesn't, the site analyzes the statement when a reader opens it.
    let analysis = null, rewrite = null;
    if (!aiDown) {
      try {
        analysis = await callApi(analyzeHandler, { article });
        if (!analysis.flags.length) { console.log("no spin found, skipping:", it.title); continue; }
        rewrite = await callApi(rewriteHandler, { article, flags: analysis.flags });
      } catch (e) {
        console.log("analysis failed, saving the full text without it:", it.title, e.message);
        if (/used up/i.test(e.message)) aiDown = true;
      }
    }
    stories.push({
      id: "s" + stories.length + "-" + (it.when || Date.now()),
      topic: p.topic || guessTopic(it.title), outlet: it.source, side: it.side, url: it.url,
      when: DAY[new Date(it.when || Date.now()).getDay()], date: it.when || Date.now(),
      article, analysis, rewrite, check: null,
    });
    perSide[it.side] = (perSide[it.side] || 0) + 1;
    console.log("done:", it.side, "|", it.source, "|", it.title, "|", body.length, "chars |", analysis ? analysis.flags.length + " flags" : "no analysis yet");
  }
  const today = new Date().toISOString().slice(0, 10);
  const okStories = stories.length >= 3;
  if (top) writeArchive(keepEarlier(prev, top));
  if (!okStories) console.log("Only " + stories.length + " statements worked today; keeping yesterday's statements.");
  if (!okStories && !top) throw new Error("Nothing new worked today; keeping yesterday's page.");
  const nextUsed = okStories ? [...used, ...stories.map((s) => ({ url: s.url, date: today }))].slice(-200) : (prev.used || []);
  fs.writeFileSync(OUT, JSON.stringify({
    updated: new Date().toISOString(), kind: "statements",
    top: top || prev.top || [], topUpdated: top ? new Date().toISOString() : (prev.topUpdated || null),
    stories: okStories ? stories : (prev.stories || []), used: nextUsed,
  }));
  console.log("wrote", OUT, (top || []).length, "top stories,", stories.length, "statements");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  (process.argv.includes("--probe") ? probe() : main()).catch((e) => { console.error(e.message); process.exit(1); });
}
