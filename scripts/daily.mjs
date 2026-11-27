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
const HOW_MANY = 6;
const PER_SIDE = 3;            // never more than half the page from one side
const MAX_AGE_DAYS = 5;        // government offices post less often than newsrooms
const REUSE_AFTER_DAYS = 14;   // don't show the same statement again for two weeks
const MIN_CHARS = 500, MAX_CHARS = 8000;
const TIME_BUDGET_MS = 34 * 60 * 1000; // stop starting new statements after this, so the job always saves before the workflow's 45-minute limit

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
const N = (outlet, rating, url) => ({ outlet, rating, lean: /Left/.test(rating) ? "L" : /Right/.test(rating) ? "R" : "C", url });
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
  N("The Washington Times", "Lean Right", "https://www.washingtontimes.com/rss/headlines/news/politics/"),
  N("The Washington Times", "Lean Right", "https://www.washingtontimes.com/rss/headlines/news/world/"),
  N("The Washington Times", "Lean Right", "https://www.washingtontimes.com/rss/headlines/news/business-economy/"),
  N("Newsmax", "Right", "https://www.newsmax.com/rss/Newsfront/16/"),
  N("Newsmax", "Right", "https://www.newsmax.com/rss/Politics/1/"),
  N("Newsmax", "Right", "https://www.newsmax.com/rss/US/18/"),
  N("The Daily Caller", "Lean Right", "https://dailycaller.com/feed/"),
  N("National Review", "Right", "https://www.nationalreview.com/news/feed/"),
  N("The Daily Wire", "Right", "https://www.dailywire.com/feeds/rss.xml"),
  N("The Federalist", "Right", "https://thefederalist.com/feed/"),
  N("Washington Free Beacon", "Right", "https://freebeacon.com/feed/"),
  N("Reason", "Lean Right", "https://reason.com/feed/"),
];
const TOP_MAX = 45;     // stories per day
const PER_BATCH = 8;    // stories analyzed per AI call (the free tier allows about 20 calls a day per model)
const KEEP_DAYS = 4;    // earlier days' stories stay on topic pages this long
const TOPICS = ["Politics", "World", "Economy", "Business", "Tech", "Health", "Science", "Climate", "Courts", "Crime", "Immigration", "Military", "Education", "Sports", "Entertainment", "Weather"];

const clusterSchema = {
  type: "object",
  properties: {
    stories: {
      type: "array",
      items: {
        type: "object",
        properties: {
          topic: { type: "string", enum: TOPICS },
          members: { type: "array", items: { type: "integer" }, description: "Numbers of the headlines about this same event, one per outlet, up to 10." },
          headline: { type: "string", description: "A neutral headline in your own words: facts only, no loaded words." },
          summary: { type: "string", description: "Two short neutral sentences in your own words saying what happened. Do not copy outlet wording." },
        },
        required: ["topic", "members", "headline", "summary"],
      },
    },
  },
  required: ["stories"],
};
const sideSchema = {
  type: "object",
  properties: {
    slant: { type: "string", enum: ["clear", "some", "none", "no coverage"], description: "How much this side's coverage of THIS story pushes a view: clear, some, none (straight news), or no coverage." },
    angle: { type: "string", description: "One or two sentences naming the specific angle this side takes: which fact, person or claim it puts first and treats as the story, and how that differs from the other sides. Name outlets. Never generic." },
    evidence: { type: "array", description: "2 to 4 concrete pieces of evidence from these outlets' headlines and texts.", items: { type: "object", properties: {
      kind: { type: "string", enum: ["word_choice", "what_leads", "sources_quoted", "left_out", "added_context", "tone"] },
      outlet: { type: "string", description: "The outlet this evidence comes from, exactly as labeled." },
      quote: { type: "string", description: "Exact words copied from that outlet's headline or text, or an empty string." },
      detail: { type: "string", description: "One or two sentences: what this outlet did and how it compares with outlets on the other sides." },
    }, required: ["kind", "outlet", "quote", "detail"] } },
    missing: { type: "string", description: "The most important fact other sides report that this side leaves out, or an empty string." },
  },
  required: ["slant", "angle", "evidence", "missing"],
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
          flags: { type: "array", items: { type: "object", properties: {
            quote: { type: "string", description: "Exact words copied from that headline." },
            type: { type: "string", enum: ["emotional_language", "loaded_term", "subjective_claim", "political_framing", "sensationalism", "selective_emphasis", "unequal_attribution", "headline"] },
            explanation: { type: "string", description: "One short sentence: why this wording pushes the reader." },
          }, required: ["quote", "type", "explanation"] } },
        },
        required: ["id", "flags"],
      },
    },
    stories: {
      type: "array",
      items: { type: "object", properties: {
        k: { type: "integer" },
        compare: { type: "string", description: "Two or three sentences on the biggest difference in how the left, center and right covered this, naming outlets and specific choices." },
        story: { type: "array", items: { type: "string" }, description: "The full story in 5 to 8 short paragraphs, in your own neutral words, using only facts found in the reports given. Say who reported each claim (e.g. 'NPR reported'). Include who, what, when, where, numbers, quotes' substance and official responses that appear in the reports. Never add facts that are not in the reports, and never copy a sentence from them." },
        left: sideSchema, center: sideSchema, right: sideSchema,
      }, required: ["k", "compare", "story", "left", "center", "right"] },
    },
  },
  required: ["headlines", "stories"],
};

const SIDE_RULES = `How to explain each side (left = outlets rated Left or Lean Left by AllSides, center = Center, right = Lean Right or Right):
- Compare the outlets on each side with the other sides, using only the headlines and texts given. Each point must rest on something you can see in them: words used, what comes first, who is quoted, what is left out, what background is added.
- angle: the specific angle, in one or two sentences, naming outlets and the specific fact, person or claim they lead with.
  Too vague (never write like this): "Left-leaning outlets focused on the official statement and remembrance quotes." / "Right-leaning outlets focused on updating the public about the manner of death."
  Specific enough: "Fox News and Breitbart lead with the sheriff's ruling that the death was a suicide and quote the police report, while NPR and CBS lead with the senator's tribute and mention the cause in the fourth paragraph."
- evidence: 2 to 4 pieces. word_choice = charged or loaded words, quoted exactly, and the plainer word other outlets used. what_leads = what the headline and first paragraph put first, compared with the other sides. sources_quoted = whose voices appear (officials, a party, critics, experts, victims) and whose don't. left_out = a relevant fact other sides report that this side doesn't. added_context = background this side adds that others don't, and what it suggests. tone = how the story is told (alarm, celebration, mockery, sympathy). Name the outlet in every detail.
- quote must be copied exactly from that outlet's headline or text; leave it empty if you are not quoting.
- slant: be honest. If this side's coverage is plain and close to the others, use "none" and say so in angle ("Straight coverage: ..."), with evidence showing the plain wording. Never invent a difference.
- If a side has no outlets for the event, use slant "no coverage" and empty strings and an empty evidence list.
- When an outlet's text is only a short feed summary, base points on its headline and summary only and don't guess about the rest of its article.`;

async function newsItems() {
  const all = (await Promise.all(NEWS.map(async (n) => {
    try {
      const items = parseFeed(await fetchText(n.url), { name: n.outlet, side: n.lean });
      console.log("news ok", n.outlet, items.length);
      return items.map((x) => ({ ...x, outlet: n.outlet, rating: n.rating, lean: n.lean }));
    } catch (e) { console.log("news failed", n.outlet, n.url, e.message); return []; }
  }))).flat();
  const cutoff = Date.now() - 30 * 3600000, seen = new Set();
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
  try { const t = pageParagraphs(await fetchText(x.url)); if (t.length > (x.body || "").length + 200) return { text: t.slice(0, 3500), full: true }; } catch {}
  return { text: (x.body || "").slice(0, 900), full: false };
}
async function mapLimit(list, limit, fn) {
  const out = new Array(list.length); let i = 0;
  await Promise.all(Array.from({ length: limit }, async () => { while (i < list.length) { const k = i++; out[k] = await fn(list[k], k); } }));
  return out;
}
const norm = (t) => (t || "").toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ");
function cleanSide(sd, outletsOnSide, textOf) {
  if (!outletsOnSide.length || !sd) return null;
  const ev = (sd.evidence || []).filter((e) => e && e.detail).slice(0, 4).map((e) => {
    const outlet = outletsOnSide.find((o) => norm(o) === norm(e.outlet)) || e.outlet || "";
    const src = norm(textOf[outlet] || "");
    const quote = e.quote && src.includes(norm(e.quote)) ? e.quote : ""; // keep only quotes that really appear
    return { kind: e.kind, outlet, quote, detail: String(e.detail).trim() };
  });
  return { slant: sd.slant === "no coverage" ? "none" : (sd.slant || "none"), angle: String(sd.angle || "").trim(), evidence: ev, missing: String(sd.missing || "").trim(), outlets: outletsOnSide };
}

export async function topStories() {
  let items = await newsItems();
  // Keep the list a manageable size while giving every outlet a fair share.
  const byOutlet = {};
  items.forEach((x) => (byOutlet[x.outlet] = byOutlet[x.outlet] || []).push(x));
  items = Object.values(byOutlet).flatMap((list) => list.slice(0, 40)).slice(0, 1100);
  console.log("news candidates", items.length, "from", Object.keys(byOutlet).length, "outlets");
  if (items.length < 30) throw new Error("Not enough news headlines today.");

  const list = items.map((x, i) => i + ". [" + x.outlet + "] " + x.title + (x.body ? " | " + x.body.slice(0, 80).replace(/\s+/g, " ") : "")).join("\n");
  let c;
  try {
  await pace();
  c = await callModel({
    system: PRINCIPLES, schema: clusterSchema, maxTokens: 32000,
    user: "These are today's headlines from news outlets across the political spectrum. Find up to " + TOP_MAX + " separate news events that at least 3 different outlets covered. " +
      "Cover every topic that has such events (" + TOPICS.join(", ") + "), with several events per topic where they exist, not just the biggest political stories. Prefer events covered by outlets on different sides. Never list the same event twice. " +
      "For each event list the headlines about that exact event (one per outlet, up to 10), pick its topic, then write a neutral headline and a two-sentence neutral summary in your own words.\n\nHeadlines:\n" + list,
  });
  } catch (e) { throw new Error("AI grouping failed, keeping the earlier stories: " + e.message); } // stories without the AI's analysis aren't worth showing
  let stories = (c.stories || []).map((st) => {
    const seenOutlet = new Set();
    const valid = (st.members || []).filter((i) => Number.isInteger(i) && items[i] && !seenOutlet.has(items[i].outlet) && seenOutlet.add(items[i].outlet));
    // Up to 9 outlets per story, taking turns between left, center and right so no side crowds the others out.
    const byLean = { L: [], C: [], R: [] }; valid.forEach((i) => byLean[items[i].lean].push(i));
    const members = [];
    while (members.length < 9 && (byLean.L.length || byLean.C.length || byLean.R.length)) for (const l of ["L", "C", "R"]) if (byLean[l].length && members.length < 9) members.push(byLean[l].shift());
    return { ...st, topic: TOPICS.includes(st.topic) ? st.topic : guessTopic(st.headline || ""), members };
  }).filter((st) => st.members.length >= 3 && st.headline).slice(0, TOP_MAX);
  if (stories.length < 3) throw new Error("Couldn't group enough stories today.");
  const noAI = !!c.noAI;
  console.log("events:", stories.length, "| by topic:", JSON.stringify(stories.reduce((m, st) => (m[st.topic] = (m[st.topic] || 0) + 1, m), {})));

  // Read each article's own page so the comparison can rest on more than a headline.
  const need = [...new Set(stories.flatMap((st) => st.members))];
  const texts = {};
  await mapLimit(need, 10, async (i) => { texts[i] = await articleText(items[i]); });
  console.log("article pages read:", Object.values(texts).filter((t) => t.full).length, "of", need.length);

  const flagsById = {}, extraByK = {};
  let quotaOut = false;
  if (!noAI) for (let b = 0; b < stories.length && !quotaOut; b += PER_BATCH) {
    const batch = stories.slice(b, b + PER_BATCH);
    try {
      await pace();
      const f = await callModel({
        system: PRINCIPLES, schema: framingSchema, maxTokens: 48000,
        user: "Below are news events, each with the headlines and article texts from several outlets, labeled with the outlet and its AllSides lean. " +
          "For every headline, list the words that push the reader (loaded, emotional, sensational, or opinion stated as fact), copied exactly; many headlines are plain, so give those an empty list. " +
          "Then for each event: write the full story in 5 to 8 short neutral paragraphs (facts only, credited to the outlet that reported them, nothing the texts don't say); write a short comparison; and explain the left, center and right coverage.\n\n" + SIDE_RULES + "\n\n" +
          batch.map((st, j) => { const k = b + j; return "Event " + k + ": " + st.headline + "\n" + st.members.map((i, m) => "  id " + k + "-" + m + " [" + items[i].outlet + ", " + items[i].rating + "] " + items[i].title +
            "\n     " + (texts[i].full ? "Article text: " : "Feed summary only: ") + texts[i].text.replace(/\s+/g, " ")).join("\n"); }).join("\n\n"),
      });
      (f.headlines || []).forEach((h) => flagsById[h.id] = h.flags || []);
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
  return done.map((k) => { const st = stories[k];
    const its = st.members.map((i, j) => {
      const x = items[i];
      const flags = (flagsById[k + "-" + j] || []).filter((fl) => fl.quote && x.title.includes(fl.quote)).slice(0, 4);
      return { outlet: x.outlet, rating: x.rating, lean: x.lean, title: x.title, url: x.url, when: x.when, flags, desc: excerpt(x.body, x.title) };
    });
    const cov = { L: 0, C: 0, R: 0 }; its.forEach((x) => cov[x.lean]++);
    const blindspot = cov.L === 0 && cov.R >= 2 ? "L" : cov.R === 0 && cov.L >= 2 ? "R" : null; // which side barely covered it
    const ex = extraByK[k] || {};
    const textOf = {}; st.members.forEach((i) => { textOf[items[i].outlet] = items[i].title + " " + texts[i].text; });
    const on = (l) => its.filter((x) => x.lean === l).map((x) => x.outlet);
    const story = (ex.story || []).map((p) => String(p).trim()).filter(Boolean).slice(0, 10);
    const sides = { L: cleanSide(ex.left, on("L"), textOf), C: cleanSide(ex.center, on("C"), textOf), R: cleanSide(ex.right, on("R"), textOf) };
    return { id: "n" + k + "-" + stamp, day, topic: st.topic || "News", headline: st.headline, headlineFrom: st.fromOutlet || null, summary: st.summary || "", story, sides, compare: ex.compare || "", coverage: cov, blindspot, items: its };
  });
}

// Earlier days' stories stay on topic pages for a few days, minus any that today's stories repeat.
function keepEarlier(prev, top) {
  const cutoff = Date.now() - KEEP_DAYS * 86400000;
  const prevDay = (prev.topUpdated || "").slice(0, 10);
  const older = [...(prev.top || []).map((n) => ({ ...n, day: n.day || prevDay })), ...(prev.archive || [])];
  const todayWords = top.map((n) => words(n.headline));
  const same = (n) => { const w = words(n.headline); return todayWords.some((t) => { const both = [...w].filter((x) => t.has(x)).length; return both >= 3 && both / Math.min(w.size, t.size) >= 0.5; }); };
  const seen = new Set();
  return older.filter((n) => n && n.day && Date.parse(n.day) >= cutoff && !same(n) && !seen.has(n.id) && seen.add(n.id)).slice(0, 160);
}

export async function main() {
  const started = Date.now();
  const prev = previous();
  const reuseCutoff = Date.now() - REUSE_AFTER_DAYS * 86400000;
  const used = (prev.used || []).filter((u) => Date.parse(u.date) > reuseCutoff);
  const usedUrls = new Set(used.map((u) => u.url));

  let top = null;
  try { top = await topStories(); console.log("top stories:", top.length, "|", top.map((t) => t.topic + ": " + t.headline + " (" + t.items.length + " outlets, " + t.story.length + " paragraphs, sides " + ["L","C","R"].map((l) => t.sides[l] ? t.sides[l].slant + "/" + t.sides[l].evidence.length : "-").join(",") + ")").join(" | ")); }
  catch (e) { console.log("top stories failed, keeping yesterday's:", e.message); }
  if (process.argv.includes("--top-only")) {
    // Refresh only the top stories and keep today's statements as they are.
    if (!top) throw new Error("Top stories failed; nothing changed.");
    fs.writeFileSync(OUT, JSON.stringify({ ...prev, updated: new Date().toISOString(), top, archive: keepEarlier(prev, top), topUpdated: new Date().toISOString() }));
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
  if (!okStories) console.log("Only " + stories.length + " statements worked today; keeping yesterday's statements.");
  if (!okStories && !top) throw new Error("Nothing new worked today; keeping yesterday's page.");
  const nextUsed = okStories ? [...used, ...stories.map((s) => ({ url: s.url, date: today }))].slice(-200) : (prev.used || []);
  fs.writeFileSync(OUT, JSON.stringify({
    updated: new Date().toISOString(), kind: "statements",
    top: top || prev.top || [], archive: top ? keepEarlier(prev, top) : (prev.archive || []), topUpdated: top ? new Date().toISOString() : (prev.topUpdated || null),
    stories: okStories ? stories : (prev.stories || []), used: nextUsed,
  }));
  console.log("wrote", OUT, (top || []).length, "top stories,", stories.length, "statements");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  (process.argv.includes("--probe") ? probe() : main()).catch((e) => { console.error(e.message); process.exit(1); });
}
