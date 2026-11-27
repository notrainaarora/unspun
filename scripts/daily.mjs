// Daily headline feed for Unspun.
// Runs once a day (GitHub Actions). Pulls today's headlines from a mix of outlets,
// asks Gemini to pick the stories where wording matters most (politics first),
// runs each through the same 3 steps as the website, and writes public/stories.json.
//
// Only headlines, short feed summaries and links are used: never full articles.
//
// Run locally:  GEMINI_API_KEY=... node scripts/daily.mjs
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

// Outlets with a range of editorial perspectives, so no single viewpoint dominates the feed.
// "mix" is only used to balance sources; it is never shown on the site.
const FEEDS = [
  { outlet: "NPR", mix: "a", url: "https://feeds.npr.org/1014/rss.xml" },
  { outlet: "The Guardian", mix: "a", url: "https://www.theguardian.com/us-news/us-politics/rss" },
  { outlet: "HuffPost", mix: "a", url: "https://www.huffpost.com/section/politics/feed" },
  { outlet: "The Hill", mix: "b", url: "https://thehill.com/homenews/feed/" },
  { outlet: "Politico", mix: "b", url: "https://rss.politico.com/politics-news.xml" },
  { outlet: "BBC News", mix: "b", url: "https://feeds.bbci.co.uk/news/world/us_and_canada/rss.xml" },
  { outlet: "Fox News", mix: "c", url: "https://moxie.foxnews.com/google-publisher/politics.xml" },
  { outlet: "New York Post", mix: "c", url: "https://nypost.com/politics/feed/" },
  { outlet: "The Federalist", mix: "c", url: "https://thefederalist.com/feed/" },
  { outlet: "Fox News", mix: "c", url: "https://moxie.foxnews.com/google-publisher/us.xml" },
  { outlet: "NPR", mix: "a", url: "https://feeds.npr.org/1001/rss.xml" },
];

const decode = (s) => String(s || "")
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
  .replace(/<[^>]+>/g, " ")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&#039;|&apos;/g, "'")
  .replace(/<[^>]+>/g, " ")
  .replace(/\s+/g, " ").trim();
const tag = (block, name) => { const m = block.match(new RegExp("<" + name + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + name + ">", "i")); return m ? m[1] : ""; };

export function parseFeed(xml, feed) {
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  return blocks.map((b) => {
    let link = decode(tag(b, "link"));
    if (!link) { const m = b.match(/<link[^>]*href="([^"]+)"/i); link = m ? m[1] : ""; }
    const when = Date.parse(decode(tag(b, "pubDate") || tag(b, "updated") || tag(b, "published") || tag(b, "dc:date")));
    return {
      outlet: feed.outlet, mix: feed.mix,
      title: decode(tag(b, "title")),
      summary: decode(tag(b, "description") || tag(b, "summary") || tag(b, "content")).slice(0, 600),
      url: link, when: Number.isFinite(when) ? when : null,
    };
  }).filter((x) => x.title && x.url);
}

async function fetchFeed(feed) {
  try {
    const r = await fetch(feed.url, { headers: { "user-agent": "UnspunBot/1.0 (+https://readunspun.vercel.app)" }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const items = parseFeed(await r.text(), feed);
    console.log("feed ok", feed.outlet, feed.url, items.length);
    return items;
  } catch (e) { console.log("feed failed", feed.outlet, feed.url, e.message); return []; }
}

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
          index: { type: "integer", description: "The number of the headline in the list." },
          topic: { type: "string", description: "One or two words, e.g. Politics, Immigration, Economy, Courts, Elections, Health, Climate, Crime, World." },
        },
        required: ["index", "topic"],
      },
    },
  },
  required: ["picks"],
};

async function pickStories(items) {
  const list = items.map((x, i) => i + ". [" + x.outlet + "] " + x.title + (x.summary ? " — " + x.summary.slice(0, 220) : "")).join("\n");
  await pace();
  const r = await callModel({
    system: PRINCIPLES,
    schema: pickSchema,
    user: "These are today's headlines from several news outlets. Choose the " + (HOW_MANY + 6) + " best stories for a media-literacy site that shows readers where wording may shape their opinion.\n\n" +
      "Prefer:\n- Political and public-policy news (elections, Congress, the White House, courts, immigration, the economy, crime, health policy, climate, foreign policy). At least two thirds of your picks should be political or policy news.\n" +
      "- Headlines and summaries with loaded, emotional, sensational or one-sided wording, where a neutral version would read noticeably differently.\n" +
      "- Important stories readers are likely to care about.\n\n" +
      "Rules:\n- Each pick must be a different news event; never pick two headlines about the same event.\n- Spread picks across different outlets; no more than two from one outlet.\n- Pick stories whose wording leans in different directions, not all one way.\n- Skip opinion columns, live blogs, quizzes, newsletters, podcasts, and stories with no real substance.\n\n" +
      "Headlines:\n" + list,
  });
  return (r.picks || []).filter((p) => Number.isInteger(p.index) && items[p.index]);
}

function balance(picks, items) {
  // Order picks so perspective groups take turns (a, b, c, a, b, c...), with no more than 2 per outlet.
  // Extra picks stay at the end as backups in case a story has no spin or fails.
  const groups = { a: [], b: [], c: [] }, perOutlet = {}, seen = new Set();
  for (const p of picks) {
    const it = items[p.index];
    if (seen.has(p.index) || (perOutlet[it.outlet] || 0) >= 2) continue;
    seen.add(p.index); perOutlet[it.outlet] = (perOutlet[it.outlet] || 0) + 1;
    (groups[it.mix] || groups.b).push(p);
  }
  const out = [];
  while (groups.a.length || groups.b.length || groups.c.length) for (const g of ["a", "b", "c"]) if (groups[g].length) out.push(groups[g].shift());
  return out;
}

const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export async function main() {
  const all = (await Promise.all(FEEDS.map(fetchFeed))).flat();
  const cutoff = Date.now() - 36 * 3600 * 1000;
  const seen = new Set();
  const items = all
    .filter((x) => !x.when || x.when > cutoff)
    .filter((x) => { const k = x.title.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, 160);
  console.log("candidates", items.length);
  if (items.length < HOW_MANY) throw new Error("Not enough headlines today; keeping yesterday's stories.");

  const picks = balance(await pickStories(items), items);
  const stories = [];
  const perGroup = {};
  for (const p of picks) {
    if (stories.length >= HOW_MANY) break;
    const it = items[p.index];
    if ((perGroup[it.mix] || 0) >= 3) continue; // keep any one perspective group to half the page
    const article = it.title + "\n\n" + (it.summary || it.title);
    try {
      const analysis = await callApi(analyzeHandler, { article, feed: true });
      if (!analysis.flags.length) { console.log("no spin found, skipping:", it.title); continue; }
      const rewrite = await callApi(rewriteHandler, { article, feed: true, flags: analysis.flags });
      const revised = (rewrite.headline ? rewrite.headline + "\n\n" : "") + rewrite.body;
      const check = revised.length >= 50 ? await callApi(checkHandler, { article, feed: true, revised }) : { verdict: "preserved", summary: "Short headline and summary; nothing was dropped.", issues: [] };
      stories.push({
        id: "s" + stories.length + "-" + (it.when || Date.now()),
        topic: p.topic || "Politics", outlet: it.outlet, url: it.url,
        when: DAY[new Date(it.when || Date.now()).getDay()],
        article, analysis, rewrite, check,
      });
      perGroup[it.mix] = (perGroup[it.mix] || 0) + 1;
      console.log("done:", it.outlet, "|", it.title, "|", analysis.flags.length, "flags");
    } catch (e) { console.log("story failed:", it.title, e.message); if (/used up/i.test(e.message)) break; }
  }
  if (stories.length < 3) throw new Error("Only " + stories.length + " stories worked today; keeping yesterday's stories.");
  fs.writeFileSync(OUT, JSON.stringify({ updated: new Date().toISOString(), stories }, null, 1));
  console.log("wrote", OUT, stories.length, "stories");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}
