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
const MIN_CHARS = 500, MAX_CHARS = 12000;

// side "a" = Democratic offices, side "c" = Republican offices and the current (Republican) White House.
// When the White House changes party, move it to the other side.
const SOURCES = [
  { name: "The White House", side: "c", url: "https://www.whitehouse.gov/news/feed/" },
  { name: "Speaker of the House", side: "c", url: "https://www.speaker.gov/feed/" },
  { name: "House Republicans", side: "c", url: "https://www.gop.gov/feed/" },
  { name: "Senate Democrats", side: "a", url: "https://www.democrats.senate.gov/feed" },
  { name: "Sen. Bernie Sanders (I-Vt.)", side: "a", url: "https://www.sanders.senate.gov/feed/" },
];

// Extra feeds to try with --probe. Ones that work get moved into SOURCES.
const CANDIDATES = [
  ...SOURCES,
  { name: "The White House (actions)", side: "c", url: "https://www.whitehouse.gov/presidential-actions/feed/" },
  { name: "House Majority Leader", side: "c", url: "https://www.majorityleader.gov/feed/" },
  { name: "House Majority Leader", side: "c", url: "https://www.majorityleader.gov/rss.xml" },
  { name: "Sen. John Thune (R-S.D.)", side: "c", url: "https://www.thune.senate.gov/rss/feeds/?type=press" },
  { name: "Sen. Ted Cruz (R-Texas)", side: "c", url: "https://www.cruz.senate.gov/feed/" },
  { name: "Sen. Ted Cruz (R-Texas)", side: "c", url: "https://www.cruz.senate.gov/rss/feeds/?type=press" },
  { name: "Sen. Tom Cotton (R-Ark.)", side: "c", url: "https://www.cotton.senate.gov/feed/" },
  { name: "Sen. Josh Hawley (R-Mo.)", side: "c", url: "https://www.hawley.senate.gov/feed/" },
  { name: "Sen. Rick Scott (R-Fla.)", side: "c", url: "https://www.rickscott.senate.gov/feed/" },
  { name: "Sen. Tommy Tuberville (R-Ala.)", side: "c", url: "https://www.tuberville.senate.gov/feed/" },
  { name: "Sen. Mike Lee (R-Utah)", side: "c", url: "https://www.lee.senate.gov/rss/feeds/?type=press" },
  { name: "Sen. Marsha Blackburn (R-Tenn.)", side: "c", url: "https://www.blackburn.senate.gov/rss/feeds/?type=press" },
  { name: "Sen. Roger Marshall (R-Kan.)", side: "c", url: "https://www.marshall.senate.gov/feed/" },
  { name: "Sen. John Kennedy (R-La.)", side: "c", url: "https://www.kennedy.senate.gov/rss/feeds/?type=press" },
  { name: "House Judiciary Republicans", side: "c", url: "https://judiciary.house.gov/rss.xml" },
  { name: "House Ways and Means Republicans", side: "c", url: "https://waysandmeans.house.gov/feed/" },
  { name: "House Energy and Commerce Republicans", side: "c", url: "https://energycommerce.house.gov/rss.xml" },
  { name: "House Homeland Security Republicans", side: "c", url: "https://homeland.house.gov/feed/" },
  { name: "House Budget Republicans", side: "c", url: "https://budget.house.gov/rss.xml" },
  { name: "Senate Democrats", side: "a", url: "https://www.democrats.senate.gov/newsroom/press-releases/feed" },
  { name: "Senate Democrats", side: "a", url: "https://www.democrats.senate.gov/category/press-releases/feed" },
  { name: "House Democrats", side: "a", url: "https://www.dems.gov/feed" },
  { name: "House Democrats", side: "a", url: "https://www.dems.gov/rss.xml" },
  { name: "House Democratic Whip", side: "a", url: "https://democraticwhip.house.gov/rss.xml" },
  { name: "House Democratic Whip", side: "a", url: "https://democraticwhip.house.gov/feed" },
  { name: "House Judiciary Democrats", side: "a", url: "https://democrats-judiciary.house.gov/rss.xml" },
  { name: "House Energy and Commerce Democrats", side: "a", url: "https://democrats-energycommerce.house.gov/rss.xml" },
  { name: "House Oversight Democrats", side: "a", url: "https://oversightdemocrats.house.gov/rss.xml" },
  { name: "House Budget Democrats", side: "a", url: "https://democrats-budget.house.gov/rss.xml" },
  { name: "Sen. Chuck Schumer (D-N.Y.)", side: "a", url: "https://www.schumer.senate.gov/rss/feeds/?type=press" },
  { name: "Sen. Elizabeth Warren (D-Mass.)", side: "a", url: "https://www.warren.senate.gov/rss/feeds/?type=press" },
  { name: "Sen. Chris Murphy (D-Conn.)", side: "a", url: "https://www.murphy.senate.gov/rss/feeds/?type=press" },
  { name: "Sen. Cory Booker (D-N.J.)", side: "a", url: "https://www.booker.senate.gov/rss/feeds/?type=press" },
  { name: "Sen. Ron Wyden (D-Ore.)", side: "a", url: "https://www.wyden.senate.gov/rss/feeds/?type=press" },
  { name: "Sen. Dick Durbin (D-Ill.)", side: "a", url: "https://www.durbin.senate.gov/rss/feeds/?type=press" },
  { name: "Sen. Chris Van Hollen (D-Md.)", side: "a", url: "https://www.vanhollen.senate.gov/rss/feeds/?type=press" },
  { name: "Sen. Alex Padilla (D-Calif.)", side: "a", url: "https://www.padilla.senate.gov/feed/" },
  { name: "Sen. Adam Schiff (D-Calif.)", side: "a", url: "https://www.schiff.senate.gov/feed/" },
  { name: "Sen. Jeff Merkley (D-Ore.)", side: "a", url: "https://www.merkley.senate.gov/feed/" },
  { name: "Sen. Ed Markey (D-Mass.)", side: "a", url: "https://www.markey.senate.gov/rss/feeds/?type=press" },
  { name: "Rep. Alexandria Ocasio-Cortez (D-N.Y.)", side: "a", url: "https://ocasio-cortez.house.gov/rss.xml" },
];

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
// The free Gemini tier allows 5 requests a minute, so space every call out.
let n = 0, last = 0;
const GAP = Number(process.env.UNSPUN_GAP ?? 13000);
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
  const cutoff = Date.now() - MAX_AGE_DAYS * 86400000;
  for (const src of CANDIDATES) {
    let items;
    try { items = parseFeed(await fetchText(src.url), src); }
    catch (e) { console.log("PROBE FAIL |", src.side, "|", src.name, "|", src.url, "|", e.message); continue; }
    const recent = items.filter((x) => x.when && x.when > cutoff);
    const good = recent.filter(usable);
    const newest = items.reduce((m, x) => Math.max(m, x.when || 0), 0);
    const lens = good.map((x) => x.body.length).sort((a, b) => a - b);
    let page = "";
    if (good[0] && good[0].body.length < MIN_CHARS) { const t = await fullText(good[0]); page = " | page text " + t.length; }
    console.log("PROBE OK |", src.side, "|", src.name, "|", src.url, "| items", items.length, "| recent", recent.length, "| usable", good.length,
      "| newest", newest ? new Date(newest).toISOString().slice(0, 10) : "none", "| median body", lens.length ? lens[lens.length >> 1] : 0, page,
      "|", good[0] ? good[0].title.slice(0, 70) : "");
  }
}

export async function main() {
  const prev = previous();
  const reuseCutoff = Date.now() - REUSE_AFTER_DAYS * 86400000;
  const used = (prev.used || []).filter((u) => Date.parse(u.date) > reuseCutoff);
  const usedUrls = new Set(used.map((u) => u.url));

  const items = (await candidates(SOURCES)).filter((x) => !usedUrls.has(x.url)).slice(0, 150);
  console.log("candidates", items.length, "| a:", items.filter((x) => x.side === "a").length, "| c:", items.filter((x) => x.side === "c").length);
  if (items.length < 4) throw new Error("Not enough new statements today; keeping yesterday's stories.");

  const picks = balance(await pickStories(items), items);
  const stories = [], perSide = {};
  for (const p of picks) {
    if (stories.length >= HOW_MANY) break;
    const it = items[p.index];
    if ((perSide[it.side] || 0) >= PER_SIDE) continue;
    const body = await fullText(it);
    if (body.length < MIN_CHARS || body.length > MAX_CHARS) { console.log("skipping (length " + body.length + "):", it.title); continue; }
    const article = it.title + "\n\n" + body;
    try {
      const analysis = await callApi(analyzeHandler, { article });
      if (!analysis.flags.length) { console.log("no spin found, skipping:", it.title); continue; }
      const rewrite = await callApi(rewriteHandler, { article, flags: analysis.flags });
      const revised = (rewrite.headline ? rewrite.headline + "\n\n" : "") + rewrite.body;
      const check = await callApi(checkHandler, { article, revised });
      stories.push({
        id: "s" + stories.length + "-" + (it.when || Date.now()),
        topic: p.topic || "Politics", outlet: it.source, url: it.url,
        when: DAY[new Date(it.when || Date.now()).getDay()],
        article, analysis, rewrite, check,
      });
      perSide[it.side] = (perSide[it.side] || 0) + 1;
      console.log("done:", it.side, "|", it.source, "|", it.title, "|", body.length, "chars |", analysis.flags.length, "flags");
    } catch (e) { console.log("story failed:", it.title, e.message); if (/used up/i.test(e.message)) break; }
  }
  if (stories.length < 3) throw new Error("Only " + stories.length + " stories worked today; keeping yesterday's stories.");
  const today = new Date().toISOString().slice(0, 10);
  const nextUsed = [...used, ...stories.map((s) => ({ url: s.url, date: today }))].slice(-200);
  fs.writeFileSync(OUT, JSON.stringify({ updated: new Date().toISOString(), kind: "statements", stories, used: nextUsed }, null, 1));
  console.log("wrote", OUT, stories.length, "stories");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  (process.argv.includes("--probe") ? probe() : main()).catch((e) => { console.error(e.message); process.exit(1); });
}
