/* Unspun app: sidebar, pages and data. Shared by every version; each version's HTML sets <html data-v> and its own CSS.
   Version a = main (light, Ground-style sidebar). b = Night desk (dark). c = Broadsheet (newspaper). d = Spectrum (feed app). */
(() => {
const V = document.documentElement.dataset.v || "a";
const BASE = { a:"/", b:"/v1/", c:"/v2/", d:"/v3/", e:"/v4/", f:"/v5/", g:"/v6/", h:"/v7/", i:"/v8/", j:"/v9/" };
const DESIGNS = [["a","Main"],["b","Night"],["c","Paper"],["d","Spectrum"],["e","Highlighter"],["f","Face-off"],["g","Desk"],["h","Reader"],["i","Briefing"],["j","Slate"]];
const SKIN = window.UNSPUN_SKIN || {}; // a version can supply its own chrome, home page and story page
const FEED = { live:false, kind:"", top:[], archive:[], updated:null, topUpdated:null, stm:[] };
const ALLN = () => FEED.top.concat(FEED.archive); // today's stories, then the last few days'
const LEAN = { L:{ name:"Left", c:"var(--L)" }, C:{ name:"Center", c:"var(--C)" }, R:{ name:"Right", c:"var(--R)" } };
const PARTY = { a:{ name:"Democratic side", short:"Democrat", c:"var(--L)" }, c:{ name:"Republican side", short:"Republican", c:"var(--R)" } };
const pct = (n, t) => t ? Math.round(100 * n / t) : 0;
const enc = encodeURIComponent;
const ago = (t) => { if (!t) return ""; const m = Math.round((Date.now() - t) / 60000); return m < 60 ? Math.max(1, m) + "m ago" : m < 1440 ? Math.round(m / 60) + "h ago" : Math.round(m / 1440) + "d ago"; };
const toast = (msg) => { const t = $("#toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("on"), 2200); };
const initials = (s) => s.replace(/^The /, "").split(/\s+/).map((w) => w[0]).join("").slice(0, 3).toUpperCase();

/* Outlets we read, with AllSides Media Bias Ratings (allsides.com/media-bias). */
// Each outlet's side is the average of three independent bias ratings: [AllSides, Ad Fontes Media, Media Bias/Fact Check] (null = not listed).
const OUTLETS = [["Common Dreams","Left",["Left","Left","Left"]],["Daily Kos","Left",["Left","Left","Left"]],["Democracy Now!","Left",["Left","Left","Left"]],["HuffPost","Left",["Left","Lean Left","Left"]],["Mother Jones","Left",["Left","Left","Lean Left"]],["MSNBC","Left",["Left","Left","Left"]],["Raw Story","Left",["Left","Left","Left"]],["Salon","Left",["Left","Left","Left"]],["Slate","Left",["Left","Lean Left","Left"]],["The Atlantic","Left",["Left",null,null]],["The Daily Beast","Left",["Left","Lean Left","Left"]],["The Guardian","Left",["Left",null,null]],["The Intercept","Left",["Left","Left","Left"]],["The New Republic","Left",["Left","Left","Left"]],["Vox","Left",["Left","Lean Left","Left"]],["ABC News","Lean Left",["Lean Left",null,null]],["Associated Press","Lean Left",["Lean Left",null,null]],["Axios","Lean Left",["Lean Left","Center","Lean Left"]],["Business Insider","Lean Left",["Lean Left","Center","Lean Left"]],["CBC News","Lean Left",["Lean Left","Lean Left","Lean Left"]],["Chicago Sun-Times","Lean Left",["Lean Left","Center","Lean Left"]],["CNN","Lean Left",["Lean Left","Lean Left","Lean Left"]],["Los Angeles Times","Lean Left",["Lean Left","Lean Left","Center"]],["NBC News","Lean Left",["Lean Left","Center","Lean Left"]],["NPR","Lean Left",["Lean Left","Center","Lean Left"]],["PBS NewsHour","Lean Left",["Lean Left","Center","Lean Left"]],["Politico","Lean Left",["Lean Left","Lean Left","Lean Left"]],["ProPublica","Lean Left",["Lean Left","Lean Left","Lean Left"]],["The Free Press","Lean Left",[null,"Center","Lean Left"]],["The New York Times","Lean Left",["Lean Left",null,null]],["The Seattle Times","Lean Left",["Center","Lean Left","Lean Left"]],["The Washington Post","Lean Left",["Lean Left","Lean Left","Lean Left"]],["Time","Lean Left",["Lean Left","Lean Left","Lean Left"]],["USA Today","Lean Left",["Lean Left","Center","Lean Left"]],["Washington Monthly","Lean Left",["Lean Left","Lean Left","Lean Left"]],["BBC News","Center",["Center",null,null]],["Bloomberg","Center",["Center","Center","Lean Left"]],["CBS News","Center",["Lean Left","Center","Lean Right"]],["Christian Science Monitor","Center",["Center","Center","Center"]],["CNBC","Center",["Lean Left","Center","Center"]],["Deseret News","Center",["Center","Center","Lean Right"]],["Deutsche Welle","Center",["Center","Center","Lean Left"]],["Euronews","Center",["Center","Center","Lean Left"]],["Forbes","Center",["Center","Center","Center"]],["France 24","Center",[null,"Center","Center"]],["MarketWatch","Center",["Center","Center","Lean Right"]],["NewsNation","Center",["Center",null,null]],["Newsweek","Center",["Center","Center","Lean Right"]],["Reason","Center",["Center","Center","Lean Right"]],["Reuters","Center",["Center",null,null]],["Sky News","Center",["Lean Left","Center","Center"]],["Straight Arrow News","Center",["Center",null,"Center"]],["The Conversation","Center",["Lean Left","Center","Center"]],["The Economist","Center",["Lean Left","Center","Center"]],["The Hill","Center",["Center","Center","Center"]],["The Wall Street Journal","Center",["Center",null,null]],["Fox Business","Lean Right",["Lean Right","Lean Right","Lean Right"]],["New York Post","Lean Right",["Right","Lean Right","Lean Right"]],["The Daily Caller","Lean Right",["Lean Right","Lean Right","Right"]],["The Dispatch","Lean Right",[null,"Center","Lean Right"]],["The Epoch Times","Lean Right",["Lean Right","Lean Right","Lean Right"]],["The Telegraph","Lean Right",["Center","Center","Right"]],["The Washington Times","Lean Right",["Lean Right","Lean Right","Lean Right"]],["Washington Examiner","Lean Right",["Lean Right","Lean Right","Lean Right"]],["Breitbart","Right",["Right","Right","Far Right"]],["Fox News","Right",["Right",null,null]],["Hot Air","Right",["Lean Right","Right","Right"]],["National Review","Right",["Right","Lean Right","Right"]],["Newsmax","Right",["Lean Right","Right","Right"]],["RedState","Right",["Right","Far Right","Right"]],["The American Spectator","Right",["Right","Far Right","Right"]],["The Blaze","Right",["Right","Right","Right"]],["The Daily Signal","Right",["Right","Right","Right"]],["The Daily Wire","Right",["Right","Right","Right"]],["The Federalist","Right",["Right","Right","Right"]],["The New York Sun","Right",["Right","Lean Right","Right"]],["The Post Millennial","Right",["Right","Lean Right","Right"]],["The Western Journal","Right",["Right","Right","Right"]],["Townhall","Right",["Right","Right","Right"]],["Washington Free Beacon","Right",["Right","Right","Right"]],["PJ Media","Far Right",["Right","Far Right","Far Right"]]];
const RATERS = ["AllSides", "Ad Fontes Media", "Media Bias/Fact Check"];
const ratingOf = (x) => { const o = OUTLETS.find((r) => r[0] === x.outlet); return { avg: (o && o[1]) || x.rating, raters: x.raters || (o && o[2]) || [x.rating, null, null] }; };
const leanOf = (rating) => /Left/.test(rating) ? "L" : /Right/.test(rating) ? "R" : "C";

/* ---------- reading history (this browser only) for My news bias ---------- */
const READS_KEY = "unspun.reads";
const reads = () => { try { return JSON.parse(localStorage.getItem(READS_KEY) || "[]"); } catch { return []; } };
function logRead(r){ try { const all = reads().filter((x) => !(x.id === r.id && x.kind === r.kind)); all.push({ ...r, t:Date.now() }); localStorage.setItem(READS_KEY, JSON.stringify(all.slice(-300))); } catch {} }

/* ---------- icons ---------- */
const P = { home:"M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z", top:"M4 6h16M4 12h16M4 18h10", blind:"M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM3 3l18 18", full:"M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7", bias:"M12 3a9 9 0 1 0 9 9h-9z M14 3.3A9 9 0 0 1 20.7 10H14z", pen:"M4 20h4L19 9l-4-4L4 16zM14 6l4 4", game:"M7 9v6M4 12h6M15 11h.01M18 13h.01M3 7h18v10H3z", hash:"M9 4L7 20M17 4l-2 16M4 9h16M3 15h16", src:"M4 5h16v14H4zM8 9h8M8 13h8", info:"M12 8h.01M11 12h1v5h1M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z", search:"M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4", menu:"M4 7h16M4 12h16M4 17h16", x:"M6 6l12 12M18 6L6 18", ext:"M14 4h6v6M20 4l-9 9M18 14v6H4V6h6", share:"M12 3v12M7 8l5-5 5 5M5 14v6h14v-6", link:"M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1", sound:"M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6" };
const ico = (k) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[k]}"/></svg>`;

/* ---------- chrome ---------- */
const NAV = [["home","Briefing","home"],["top","Top stories","top"],["blind","Blindspots","blind"],["statements","Read in full","full"],["mybias","My news bias","bias"]];
const TOOLS = [["analyze","Unspin an article","pen"],["play","Spot the spin","game"]];
const MORE = [["sources","Sources & ratings","src"],["method","How it works","info"]];
const navLink = ([r, label, ic]) => `<a href="#${r}" data-nav="${r}">${ico(ic)}<span>${label}</span></a>`;
const dateLong = new Date().toLocaleDateString("en-US", { weekday:"long", month:"long", day:"numeric", year:"numeric" });
const DEFAULT_CHROME = () => `
<a class="skip" href="#main">Skip to content</a>
<div class="shell">
  <aside class="side" id="side" aria-label="Sections">
    <div class="side-top"><a class="logo" href="#home">UNSPUN</a><button class="iconbtn closer" id="closeSide" aria-label="Close menu">${ico("x")}</button></div>
    <form class="search" id="searchF" role="search">${ico("search")}<input id="q" type="search" placeholder="Search stories" aria-label="Search stories"></form>
    <nav class="nav">${NAV.map(navLink).join("")}</nav>
    <div class="navh">Tools</div><nav class="nav">${TOOLS.map(navLink).join("")}</nav>
    <div class="navh">Topics</div><nav class="nav topics" id="topics"></nav>
    <div class="navh">More</div><nav class="nav">${MORE.map(navLink).join("")}</nav>
    <div class="side-foot"><div class="navh">Try a design</div><div class="vers">${DESIGNS.map(([k, n]) => `<a href="${BASE[k]}" class="${k === V ? "on" : ""}">${n}</a>`).join("")}</div><div class="upd" id="upd"></div></div>
  </aside>
  <div class="scrim" id="scrim"></div>
  <div class="content">
    <header class="topbar"><button class="iconbtn" id="openSide" aria-label="Open menu">${ico("menu")}</button><a class="logo" href="#home">UNSPUN</a><a class="btn sm" href="#analyze">Unspin</a></header>
    <header class="masthead"><div class="mh-date">${dateLong}</div><a class="mh-name" href="#home">Unspun</a><div class="mh-tag">The news, without the spin · Left, center and right, side by side</div>
      <nav class="mh-nav">${[...NAV, ...TOOLS].map(([r, l]) => `<a href="#${r}" data-nav="${r}">${l}</a>`).join("")}</nav></header>
    <main id="main" tabindex="-1"></main>
    <footer class="foot"><span><b>Unspun</b> · a media-literacy project</span><span>Outlet leans are AllSides Media Bias Ratings. Highlights, summaries and rewrites are written by AI and can be wrong. Articles you paste are analyzed by Google's Gemini and not stored.</span></footer>
  </div>
</div>
<div class="toast" id="toast" role="status" aria-live="polite"></div>`;
document.body.innerHTML = SKIN.chrome ? SKIN.chrome({ NAV, TOOLS, MORE, DESIGNS, BASE, V, ico, navLink, dateLong }) : DEFAULT_CHROME();
const main = $("#main");
const openSide = (on) => document.body.classList.toggle("side-open", on);
if ($("#openSide")) $("#openSide").onclick = () => openSide(true);
if ($("#closeSide")) $("#closeSide").onclick = $("#scrim").onclick = () => openSide(false);
if ($("#searchF")) $("#searchF").onsubmit = (e) => { e.preventDefault(); const q = $("#q").value.trim(); if (q) location.hash = "search-" + enc(q); };

/* ---------- small building blocks ---------- */
function covBar(cov, opts = {}){
  const t = cov.L + cov.C + cov.R;
  const bar = `<div class="covbar" role="img" aria-label="${cov.L} left, ${cov.C} center, ${cov.R} right">${["L","C","R"].map((k) => cov[k] ? `<i class="${k}" style="width:${100 * cov[k] / t}%">${opts.labels && pct(cov[k], t) >= 18 ? `${k} ${pct(cov[k], t)}%` : ""}</i>` : "").join("")}</div>`;
  return opts.labels ? bar : bar + `<div class="covlbl"><span class="L"><b>${pct(cov.L, t)}%</b> Left</span><span><b>${pct(cov.C, t)}%</b> Center</span><span class="R"><b>${pct(cov.R, t)}%</b> Right</span></div>`;
}
function covLine(n){ // Ground News style: "50% Center coverage: 8 sources"
  const t = n.items.length, k = ["L","C","R"].sort((a, b) => n.coverage[b] - n.coverage[a])[0];
  return `<span class="covline"><span class="${k}">${pct(n.coverage[k], t)}% ${LEAN[k].name}</span> coverage: ${t} sources</span>`;
}
const blindTag = (n) => n.blindspot ? `<span class="tag blind">Blindspot · ${n.blindspot === "L" ? "few left" : "few right"}</span>` : "";
function markTitle(title, fl){
  const rs = markRanges(title, fl || []);
  let out = "", pos = 0;
  rs.forEach((r) => { out += esc(title.slice(pos, r.start)) + `<mark data-f="${r.i}">${esc(title.slice(r.start, r.end))}</mark>`; pos = r.end; });
  return out + esc(title.slice(pos));
}
const mostLoaded = (n) => n.items.slice().sort((a, b) => b.flags.length - a.flags.length)[0];
const flagCount = (n) => n.items.reduce((k, x) => k + x.flags.length, 0);
const pickSide = (n, k) => n.items.filter((x) => x.lean === k).sort((a, b) => b.flags.length - a.flags.length)[0];
const newsHref = (n) => "#news-" + enc(n.id), stmHref = (p) => "#story-" + enc(p.id);
const head = (p) => splitHead(p.article).head || p.article.slice(0, 120);
const stmTitle = (p) => (p.rewrite && p.rewrite.headline) || head(p);
const words = (p) => (p.article.match(/\S+/g) || []).length;
const mins = (p) => Math.max(1, Math.round(words(p) / 230));
const partyDot = (p) => { const s = PARTY[sideOf(p)]; return s ? `<i class="dot" style="background:${s.c}" title="${s.name}"></i>` : ""; };
const outletChip = (name, lean) => `<span class="ochip ${lean || ""}"><b>${esc(initials(name))}</b>${esc(name)}</span>`;

function storyRow(n, i){
  return `<a class="srow" href="${newsHref(n)}">${i != null ? `<span class="num">${i + 1}</span>` : ""}<span class="srow-b"><span class="kick">${esc(n.topic)} ${blindTag(n)}</span><b class="h">${esc(n.headline)}</b>${covBar(n.coverage, { labels:true })}${covLine(n)}</span></a>`;
}
function storyCard(n){
  const ml = mostLoaded(n);
  return `<a class="card scard" href="${newsHref(n)}"><span class="kick">${esc(n.topic)} · ${n.items.length} sources ${blindTag(n)}</span><h3>${esc(n.headline)}</h3>` +
    (ml && ml.flags.length ? `<div class="loaded"><small>Most loaded headline · ${esc(ml.outlet)}</small>${markTitle(ml.title, ml.flags)}</div>` : `<div class="loaded"><small>Headlines</small>Mostly plain wording across outlets</div>`) +
    `${covBar(n.coverage, { labels:true })}${covLine(n)}</a>`;
}
function blindCard(n){
  const side = n.blindspot === "L" ? "R" : "L";
  return `<a class="card bcard" href="${newsHref(n)}"><span class="big ${side}">${pct(n.coverage[side], n.items.length)}%</span><span><span class="kick">${n.blindspot === "L" ? "Blindspot for the left" : "Blindspot for the right"}</span><b class="h">${esc(n.headline)}</b>${covBar(n.coverage, { labels:true })}</span></a>`;
}
function stmCard(p){
  const s = PARTY[sideOf(p)], fl = p.analysis ? p.analysis.flags : [];
  return `<a class="card stm" href="${stmHref(p)}"><span class="kick">${partyDot(p)}<b>${esc(p.outlet)}</b> · ${esc(p.topic)}</span><h3>${esc(stmTitle(p))}</h3>` +
    (p.rewrite ? `<div class="was">Original: <s>${esc(head(p))}</s></div>` : "") +
    `<span class="meta"><span>Full statement · ${mins(p)} min read</span>${fl.length ? `<span>${fl.length} loaded phrases</span>` : ""}</span></a>`;
}
function leadStory(n){
  return `<article class="card lead" data-lead="${esc(n.id)}"><span class="kick">Top story · ${esc(n.topic)} · ${n.items.length} sources ${blindTag(n)}</span>
    <a href="${newsHref(n)}"><h1>${esc(n.headline)}</h1></a>${n.summary ? `<p class="sum">${esc(n.summary)}</p>` : ""}
    ${sideTabs(n)}
    ${covBar(n.coverage, { labels:true })}<a class="more" href="${newsHref(n)}">Compare all ${n.items.length} sources →</a></article>`;
}
/* Left / Center / Right tabs that swap which side's headline is shown (Ground's story tabs, Particle's Opposite Sides). */
function sideTabs(n){
  const first = ["L","C","R"].find((k) => pickSide(n, k)) || "C";
  return `<div class="sidetabs" data-n="${esc(n.id)}"><div class="seg" role="tablist">${["L","C","R"].map((k) => `<button role="tab" class="${k} ${k === first ? "on" : ""}" data-k="${k}" aria-selected="${k === first}">${LEAN[k].name}<span>${n.coverage[k]}</span></button>`).join("")}</div><div class="sidepane">${sidePane(n, first)}</div></div>`;
}
const SLANT = { clear:"Clear slant", some:"Some slant", none:"Straight coverage" };
const KIND = { word_choice:"Word choice", what_leads:"What comes first", sources_quoted:"Who gets quoted", left_out:"Left out", added_context:"Added context", tone:"Tone" };
// How one side covered the story: its angle, the evidence for it, what it left out, and why its outlets count as that side.
function sideBlock(n, k, opts = {}){
  const sd = n.sides && n.sides[k];
  if (!sd) return "";
  if (typeof sd === "string") return `<p class="sidesum">${esc(sd)}</p>`;
  if (sd.summary) { // what this side's outlets reported, plus the words they used
    const ph = ((n.comparison && n.comparison.phrases) || []).filter((p) => p.side === k);
    return `<div class="sidex ${k}">${sd.summary.length ? `<ul class="sx-sum">${sd.summary.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}
      ${ph.length && !opts.short ? `<p class="sx-ph"><b>Words ${LEAN[k].name.toLowerCase()}-rated outlets used</b>${ph.map((p) => `<span class="phr"><q>${esc(p.text)}</q> ${esc(p.outlet)}</span>`).join("")}</p>` : ""}</div>`;
  }
  const ev = (sd.evidence || []).slice(0, opts.max || 4);
  const rated = n.items.filter((x) => x.lean === k).map((x) => `${esc(x.outlet)} (${esc(x.rating)})`);
  return `<div class="sidex ${k}">${sd.angle ? `<p class="sx-angle"><span class="sx-slant ${esc(sd.slant)}">${SLANT[sd.slant] || "Slant"}</span>${esc(sd.angle)}</p>` : ""}
    ${ev.length ? `<ul class="sx-ev">${ev.map((e) => `<li><b>${KIND[e.kind] || "Evidence"}</b>${esc(e.detail)}${e.quote ? ` <q>${esc(e.quote)}</q>` : ""}</li>`).join("")}</ul>` : ""}
    ${sd.missing && !opts.short ? `<p class="sx-miss"><b>What it leaves out</b>${esc(sd.missing)}</p>` : ""}
    ${!opts.short && rated.length ? `<p class="sx-why">Why these count as ${LEAN[k].name.toLowerCase()}: AllSides rates ${[...new Set(rated)].join(", ")} from each outlet's overall coverage, not from this one article. The points above are what shows up in this story.</p>` : ""}</div>`;
}
// Ground News-style comparison: what every side agrees on, what each side stresses (with the words it used), and the real divide.
function comparisonBlock(n){
  const c = n.comparison;
  if (!c) return n.compare ? `<div class="cmp"><b>How each side framed it</b>${esc(n.compare)}</div>` : "";
  const ph = (k) => (c.phrases || []).filter((p) => p.side === k).map((p) => `<span class="phr"><q>${esc(p.text)}</q> ${esc(p.outlet)}</span>`).join("");
  const row = (k) => n.sides && n.sides[k] && n.sides[k].emphasis ? `<div class="bc-row ${k}"><b>${LEAN[k].name}-rated coverage</b><p>${esc(n.sides[k].emphasis)}</p>${ph(k) ? `<div class="bc-ph">${ph(k)}</div>` : ""}</div>` : "";
  return `<section class="bcomp"><h2>Bias comparison</h2>
    ${c.converge ? `<p class="bc-same">Every side covered this story in much the same way.</p>` : ""}
    ${c.agree ? `<div class="bc-row"><b>Where they agree</b><p>${esc(c.agree)}</p></div>` : ""}
    ${["L","C","R"].map(row).join("")}
    ${c.divide ? `<div class="bc-row bc-divide"><b>The real divide</b><p>${esc(c.divide)}</p></div>` : ""}
    <p class="fine">Written by Unspun's AI from the outlets' own articles. Quoted words appear in that outlet's headline or article. They show how each side told the story; they are not what puts an outlet on a side.</p></section>`;
}
// How each outlet was put on a side: its media bias rating, averaged across three independent raters.
function sortPanel(n){
  const outlets = [...new Map(n.items.map((x) => [x.outlet, x])).values()];
  return `<section class="card panel sortp"><h3>How these sources were sorted</h3>
    <p class="muted small">An outlet's side comes from its media bias rating, the average of three independent raters. It never comes from the words in one article.</p>
    ${["L","C","R"].map((k) => { const os = outlets.filter((x) => x.lean === k); return os.length ? `<div class="sp-grp ${k}"><span class="bf-lab">${LEAN[k].name}</span>${os.map((x) => { const r = ratingOf(x); return `<div class="sp-o"><b>${esc(x.outlet)}</b><span class="rate ${k}">${esc(r.avg)}</span><small>${r.raters.map((v, i) => v ? `${RATERS[i]}: ${esc(v)}` : "").filter(Boolean).join(" · ")}</small></div>`; }).join("")}</div>` : ""; }).join("")}
    <a class="more" href="#method">How the ratings work →</a></section>`;
}
function sidePane(n, k){
  const its = n.items.filter((x) => x.lean === k);
  if (!its.length) return `<p class="empty">No ${LEAN[k].name.toLowerCase()}-leaning outlet we read covered this.</p>`;
  return sideBlock(n, k) + `<p class="sx-hl">Headlines from ${LEAN[k].name.toLowerCase()}-rated outlets</p>` + its.slice(0, 3).map((x) => `<div class="sp-h"><small>${esc(x.outlet)} · ${esc(x.rating)}</small><p>${markTitle(x.title, x.flags)}</p></div>`).join("") + (its.length > 3 ? `<small class="muted">+${its.length - 3} more ${LEAN[k].name.toLowerCase()} headlines</small>` : "");
}
function wireSideTabs(root = main){
  $$(".sidetabs", root).forEach((box) => {
    const n = ALLN().find((x) => x.id === box.dataset.n); if (!n) return;
    $$(".seg button", box).forEach((b) => b.onclick = (e) => { e.preventDefault();
      $$(".seg button", box).forEach((o) => { o.classList.toggle("on", o === b); o.setAttribute("aria-selected", o === b); });
      $(".sidepane", box).innerHTML = sidePane(n, b.dataset.k); });
  });
}
function briefCard(){
  const top = FEED.top, st = FEED.stm;
  const fl = top.reduce((k, n) => k + flagCount(n), 0) + st.reduce((k, p) => k + (p.analysis ? p.analysis.flags.length : 0), 0);
  const m = Math.max(2, Math.round(st.reduce((k, p) => k + words(p), 0) / 230 / 2 + top.length * .6));
  const list = top.slice(0, 6).map((n) => [newsHref(n), n.headline]).concat(st.slice(0, top.length ? 2 : 6).map((p) => [stmHref(p), stmTitle(p)]));
  return `<section class="brief"><span class="kick">Daily briefing</span><h2>${new Date().toLocaleDateString("en-US", { weekday:"long", month:"short", day:"numeric" })}</h2>
    <div class="stats">${top.length ? `<span><b>${top.length}</b>stories</span><span><b>${top.reduce((k, n) => k + n.items.length, 0)}</b>headlines</span>` : ""}<span><b>${st.length}</b>${FEED.live ? "statements" : "examples"}</span>${fl ? `<span><b>${fl}</b>loaded phrases</span>` : ""}<span><b>${m}</b>min read</span></div>
    <ol>${list.map(([h, t]) => `<li><a href="${h}">${esc(t)}</a></li>`).join("")}</ol></section>`;
}
function myBiasMini(){
  const r = reads(), news = r.filter((x) => x.kind === "src"), cov = { L:0, C:0, R:0 }; news.forEach((x) => cov[x.lean] = (cov[x.lean] || 0) + 1);
  return `<section class="card mini"><span class="kick">My news bias</span>${news.length ? covBar(cov) + `<p class="muted">Based on the ${news.length} source${news.length === 1 ? "" : "s"} you opened on this device.</p>` : `<p class="muted">Open stories and read sources, and Unspun shows the left, center and right mix of what you read. Saved only in this browser.</p>`}<a class="more" href="#mybias">See your reading mix →</a></section>`;
}
function topicCounts(){
  const c = {};
  ALLN().forEach((n) => c[n.topic] = (c[n.topic] || 0) + 1);
  FEED.stm.forEach((p) => c[p.topic] = (c[p.topic] || 0) + 1);
  return Object.entries(c).filter(([t]) => t).sort((a, b) => b[1] - a[1]);
}
const sectionHead = (title, sub, link) => `<div class="sechead"><h2>${title}</h2>${link ? `<a class="more" href="${link[0]}">${link[1]} →</a>` : ""}${sub ? `<p>${sub}</p>` : ""}</div>`;
const emptyTop = () => `<div class="card notice"><b>Today's top stories are on their way.</b> Each morning Unspun groups headlines from about 20 outlets by event. Until the next update, read the full statements below.</div>`;

/* ---------- home: one layout per version ---------- */
const HOME = {
  a(){ // Main: lead + briefing, story grid, right rail
    const top = FEED.top, blind = top.filter((n) => n.blindspot);
    return `<div class="home-a">
      <div class="hero">${top.length ? leadStory(top[0]) : emptyTop()}${briefCard()}</div>
      <div class="cols">
        <div class="maincol">
          ${top.length > 1 ? sectionHead("Top stories", "The same events, headlined by outlets on the left, center and right.", ["#top", "All top stories"]) + `<div class="grid">${top.slice(1, 7).map(storyCard).join("")}</div>` : ""}
          ${sectionHead("Read in full", "Official statements from both parties, shown in full with the spin highlighted.", ["#statements", "All statements"])}<div class="grid">${FEED.stm.slice(0, 6).map(stmCard).join("")}</div>
        </div>
        <aside class="rail">
          <section class="card railbox"><span class="kick">Blindspot</span><p class="muted">Stories one side barely covered.</p>${blind.length ? blind.slice(0, 4).map(blindCard).join("") : `<p class="muted">No blindspots in today's top stories.</p>`}<a class="more" href="#blind">Blindspot feed →</a></section>
          ${myBiasMini()}
          <section class="card railbox"><span class="kick">Topics</span><div class="pills">${topicCounts().slice(0, 10).map(([t, k]) => `<a href="#topic-${enc(t)}">${esc(t)} <span>${k}</span></a>`).join("")}</div></section>
        </aside>
      </div></div>`;
  },
  b(){ // Night desk: Ground-style three columns
    const top = FEED.top, blind = top.filter((n) => n.blindspot);
    return `<div class="home-b">
      <div class="col1">${briefCard()}<section class="card"><span class="kick">Top news stories</span>${top.slice(0, 8).map((n, i) => storyRow(n, i)).join("") || `<p class="muted">On their way.</p>`}</section></div>
      <div class="col2">${top.length ? leadStory(top[0]) : emptyTop()}
        <div class="grid">${top.slice(1, 5).map(storyCard).join("")}</div>
        ${sectionHead("Read in full", "Statements from both parties, in full.", ["#statements", "All"])}<div class="list">${FEED.stm.slice(0, 6).map(stmCard).join("")}</div></div>
      <div class="col3"><section class="card blindbox"><div class="blogo">BLINDSPOT</div><p class="muted">Stories disproportionately covered by one side.</p>${blind.slice(0, 5).map(blindCard).join("") || `<p class="muted">None today.</p>`}<a class="more" href="#blind">View Blindspot feed →</a></section>${myBiasMini()}</div>
    </div>`;
  },
  c(){ // Broadsheet: newspaper front page
    const top = FEED.top, t0 = top[0], blind = top.filter((n) => n.blindspot);
    return `<div class="home-c">
      <div class="front">
        <div class="f-lead">${t0 ? `<span class="kick">${esc(t0.topic)} · ${t0.items.length} sources ${blindTag(t0)}</span><a href="${newsHref(t0)}"><h1>${esc(t0.headline)}</h1></a>${t0.summary ? `<p class="dek">${esc(t0.summary)}</p>` : ""}
          <div class="takes">${["L","C","R"].map((k) => { const x = pickSide(t0, k); return `<div class="take ${k}"><span class="kick">${LEAN[k].name}${x ? " · " + esc(x.outlet) : ""}</span>${x ? `<p>${markTitle(x.title, x.flags)}</p>` : `<p class="muted">Not covered by ${LEAN[k].name.toLowerCase()}-leaning outlets we read.</p>`}</div>`; }).join("")}</div>
          ${covBar(t0.coverage, { labels:true })}<a class="more" href="${newsHref(t0)}">Compare all ${t0.items.length} headlines →</a>` : emptyTop()}</div>
        <div class="f-side">${briefCard()}</div>
      </div>
      ${top.length > 1 ? `<div class="rule-h"><span>Top stories</span></div><div class="papercols">${top.slice(1, 7).map((n) => `<a class="pstory" href="${newsHref(n)}"><span class="kick">${esc(n.topic)} ${blindTag(n)}</span><h3>${esc(n.headline)}</h3>${n.summary ? `<p>${esc(n.summary)}</p>` : ""}${covBar(n.coverage, { labels:true })}${covLine(n)}</a>`).join("")}</div>` : ""}
      ${blind.length ? `<div class="rule-h"><span>Blindspots</span></div><div class="papercols three">${blind.map(blindCard).join("")}</div>` : ""}
      <div class="rule-h"><span>In their own words</span></div><p class="secnote">Statements from both parties in Washington, printed in full with the loaded wording marked.</p>
      <div class="papercols">${FEED.stm.slice(0, 6).map((p) => `<a class="pstory" href="${stmHref(p)}"><span class="kick">${partyDot(p)}${esc(p.outlet)} · ${esc(p.topic)}</span><h3>${esc(stmTitle(p))}</h3>${p.rewrite ? `<p class="was">Original: <s>${esc(head(p))}</s></p>` : `<p>${esc(splitHead(p.article).body.slice(0, 180))}…</p>`}<small class="muted">${mins(p)} min read</small></a>`).join("")}</div>
    </div>`;
  },
  d(){ // Spectrum: one calm feed of story cards
    const top = FEED.top, h = new Date().getHours(), hi = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
    const feed = []; let si = 0;
    top.forEach((n, i) => { feed.push(`<article class="card fcard"><span class="kick">${esc(n.topic)} · ${n.items.length} sources ${blindTag(n)}</span><a href="${newsHref(n)}"><h2>${esc(n.headline)}</h2></a>${n.summary ? `<p class="sum">${esc(n.summary)}</p>` : ""}${sideTabs(n)}${covBar(n.coverage, { labels:true })}<div class="frow">${covLine(n)}<a class="more" href="${newsHref(n)}">Full coverage →</a></div></article>`);
      if (i % 2 === 1 && FEED.stm[si]) feed.push(stmCard(FEED.stm[si++])); });
    while (si < Math.min(FEED.stm.length, top.length ? si + 2 : 6)) feed.push(stmCard(FEED.stm[si++]));
    const out = `<div class="home-d"><div class="hello"><span class="kick">${new Date().toLocaleDateString("en-US", { weekday:"long", month:"long", day:"numeric" })}</span><h1>${hi}.</h1><p>${top.length ? `${top.length} stories today, each shown from the left, center and right.` : "Here's today's reading."} Tap a side to see how it headlined the story.</p>
      <div class="pills">${topicCounts().slice(0, 8).map(([t]) => `<a href="#topic-${enc(t)}">${esc(t)}</a>`).join("")}</div></div>
      <div class="feed">${feed.join("")}</div><div class="feedend">You're all caught up. New stories every morning. <a href="#play">Play Spot the spin →</a></div></div>`;
    const blind = top.filter((n) => n.blindspot);
    return `<div class="d-wrap">${out}<aside class="d-rail">${briefCard()}${blind.length ? `<section class="card railbox"><span class="kick">Blindspots</span>${blind.slice(0, 3).map(blindCard).join("")}<a class="more" href="#blind">See all →</a></section>` : ""}${myBiasMini()}</aside></div>`;
  },
};

/* ---------- router ---------- */
const ROUTE = {};
function show(){
  let h = location.hash.slice(1) || "home", arg = ""; try { h = decodeURIComponent(h); } catch {}
  if (h.startsWith("paste=")) { try { window.__pasteText = h.slice(6); } catch {} history.replaceState(null, "", "#analyze"); h = "analyze"; }
  const m = h.match(/^(news|story|topic|search)-(.*)$/); if (m) { h = m[1]; arg = m[2]; }
  if (!ROUTE[h]) h = "home";
  openSide(false);
  $$("[data-nav]").forEach((a) => a.classList.toggle("on", a.dataset.nav === h || (h === "news" && a.dataset.nav === "top") || (h === "story" && a.dataset.nav === "statements")));
  $$("#topics a").forEach((a) => a.classList.toggle("on", h === "topic" && a.dataset.t === arg));
  if (window.speechSynthesis && speechSynthesis.speaking) speechSynthesis.cancel();
  document.body.dataset.page = h;
  ROUTE[h](arg);
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", show);

ROUTE.home = () => { main.innerHTML = SKIN.home ? SKIN.home(U) : HOME[V](); wireSideTabs(); if (SKIN.afterHome) SKIN.afterHome(U); };

ROUTE.top = () => {
  const ts = [...new Set(FEED.top.map((n) => n.topic))];
  main.innerHTML = `<div class="page">${sectionHead("Top stories", "Each story groups headlines about the same event from outlets across the spectrum. Bars show who covered it.")}
    ${FEED.top.length ? `<div class="pills filter" id="tf"><button class="on" data-t="">All</button>${ts.map((t) => `<button data-t="${esc(t)}">${esc(t)}</button>`).join("")}</div><div class="grid" id="tg"></div>` : emptyTop()}</div>`;
  const draw = (t) => { $("#tg").innerHTML = FEED.top.filter((n) => !t || n.topic === t).map(storyCard).join(""); };
  if (FEED.top.length) { draw(""); $$("#tf button").forEach((b) => b.onclick = () => { $$("#tf button").forEach((o) => o.classList.toggle("on", o === b)); draw(b.dataset.t); }); }
};
ROUTE.blind = () => {
  const b = FEED.top.filter((n) => n.blindspot);
  main.innerHTML = `<div class="page">${sectionHead("Blindspot feed", "Stories covered mostly by one side. If you only read outlets on one side, these are the stories you might miss.")}
    <div class="blindsplit"><div><h3 class="L">Blindspots for the left</h3><p class="muted">Covered mostly by right-leaning outlets.</p>${b.filter((n) => n.blindspot === "L").map(blindCard).join("") || `<p class="empty">None today.</p>`}</div>
    <div><h3 class="R">Blindspots for the right</h3><p class="muted">Covered mostly by left-leaning outlets.</p>${b.filter((n) => n.blindspot === "R").map(blindCard).join("") || `<p class="empty">None today.</p>`}</div></div>
    <p class="fine">A story counts as a blindspot when at least two outlets on one side covered it and none on the other side did, among the ${OUTLETS.length} outlets Unspun reads.</p></div>`;
};
ROUTE.statements = () => {
  main.innerHTML = `<div class="page">${sectionHead(FEED.live ? "Read in full" : "Examples", FEED.live ? "Recent press releases from Democratic and Republican offices in Congress and from the White House. Statements by federal officials are US government works, so we can show every word. Open one to see the loaded wording highlighted and a clean rewrite." : "Sample stories with fictional places and people. Real statements appear once the daily update has run.")}
    <div class="pills filter" id="pf"><button class="on" data-s="">All</button><button data-s="a"><i class="dot" style="background:var(--L)"></i>Democratic side</button><button data-s="c"><i class="dot" style="background:var(--R)"></i>Republican side</button></div><div class="grid" id="pg"></div></div>`;
  const draw = (s) => { $("#pg").innerHTML = FEED.stm.filter((p) => !s || sideOf(p) === s).map(stmCard).join("") || `<p class="empty">Nothing here yet.</p>`; };
  draw(""); $$("#pf button").forEach((b) => b.onclick = () => { $$("#pf button").forEach((o) => o.classList.toggle("on", o === b)); draw(b.dataset.s); });
};
ROUTE.topic = (t) => {
  const n = ALLN().filter((x) => x.topic === t), s = FEED.stm.filter((p) => p.topic === t);
  main.innerHTML = `<div class="page">${sectionHead(esc(t), `${n.length} top stor${n.length === 1 ? "y" : "ies"} and ${s.length} statement${s.length === 1 ? "" : "s"} about ${esc(t.toLowerCase())}.`)}
    ${n.length ? `<div class="grid">${n.map(storyCard).join("")}</div>` : ""}${s.length ? `<h3 class="subh">Read in full</h3><div class="grid">${s.map(stmCard).join("")}</div>` : ""}${!n.length && !s.length ? `<p class="empty">Nothing on this topic today.</p>` : ""}</div>`;
};
ROUTE.search = (q) => {
  const ql = q.toLowerCase(), hit = (s) => (s || "").toLowerCase().includes(ql);
  const n = ALLN().filter((x) => hit(x.headline) || hit(x.summary) || x.items.some((i) => hit(i.title) || hit(i.outlet)));
  const s = FEED.stm.filter((p) => hit(p.article) || hit(p.outlet) || hit(p.topic));
  if ($("#q")) $("#q").value = q;
  main.innerHTML = `<div class="page">${sectionHead(`Results for “${esc(q)}”`, `${n.length + s.length} found in today's stories and statements.`)}${n.length ? `<div class="grid">${n.map(storyCard).join("")}</div>` : ""}${s.length ? `<h3 class="subh">Read in full</h3><div class="grid">${s.map(stmCard).join("")}</div>` : ""}${!n.length && !s.length ? `<p class="empty">No matches. Try another word, or <a href="#analyze">paste an article to unspin it</a>.</p>` : ""}</div>`;
};

/* ---------- the full story: written by the AI from every outlet's report, each claim credited ---------- */
function fullStory(n){
  if (n.story && n.story.length) return `<section class="fullstory"><h2>The full story</h2>${n.story.map((p) => `<p>${esc(p)}</p>`).join("")}<p class="fs-note">Written by Unspun's AI in neutral words from the reports of all ${n.items.length} outlets below, with each claim credited. It can make mistakes, so check the original articles for details.</p></section>`;
  const d = n.items.filter((x) => x.desc);
  if (d.length) return `<section class="fullstory"><h2>What the outlets reported</h2>${d.map((x) => `<p><b class="${x.lean}">${esc(x.outlet)}:</b> ${esc(x.desc)}</p>`).join("")}</section>`;
  return "";
}

/* ---------- story page (top story compared across outlets) ---------- */
ROUTE.news = (id) => {
  const n = ALLN().find((x) => x.id === id);
  if (!n) { main.innerHTML = `<div class="page"><p class="empty">That story isn't in today's update. <a href="#top">See today's top stories →</a></p></div>`; return; }
  logRead({ id:n.id, kind:"story", topic:n.topic, blind:n.blindspot });
  const t = n.items.length, srcs = (k) => n.items.filter((x) => !k || x.lean === k);
  const related = ALLN().filter((x) => x !== n && x.topic === n.topic).slice(0, 3), relStm = FEED.stm.filter((p) => p.topic === n.topic).slice(0, 3);
  const newest = Math.max(...n.items.map((x) => x.when || 0)), oldest = Math.min(...n.items.map((x) => x.when || Infinity));
  const first = n.items.find((x) => x.when === oldest);
  main.innerHTML = `<div class="storyp">
    <div class="sp-main">
      <div class="crumb"><a href="#topic-${enc(n.topic)}">${esc(n.topic)}</a> · ${t} sources${newest ? " · updated " + ago(newest) : ""} ${blindTag(n)}</div>
      <h1>${esc(n.headline)}</h1>
      ${n.summary ? `<p class="sum">${esc(n.summary)}</p>` : n.headlineFrom ? `<p class="sum muted">Headline as written by ${esc(n.headlineFrom)}, a center-rated outlet.</p>` : ""}
      ${sideTabs(n)}
      ${comparisonBlock(n)}
      ${fullStory(n)}
      <div class="acts"><button class="btn ghost" id="nShare">${ico("share")}Share card</button><button class="btn ghost" id="nCopy">${ico("link")}Copy link</button></div>
      <div class="srchead"><h2>${t} Articles</h2><div class="pills filter" id="sf"><button class="on" data-k="">All <span>${t}</span></button>${["L","C","R"].map((k) => `<button data-k="${k}" class="${k}">${LEAN[k].name} <span>${n.coverage[k]}</span></button>`).join("")}</div></div>
      <div id="srcList" class="srclist"></div>
      <p class="fine">Why can't I read the whole article here? News articles belong to their publishers, so Unspun shows each outlet's headline and links to the full story on its site. Statements by government officials have no copyright, so <a href="#statements">those we show in full</a>.</p>
    </div>
    <aside class="sp-side">
      <section class="card panel"><h3>Coverage details</h3><dl><dt>Total news sources</dt><dd>${t}</dd><dt>Leaning left</dt><dd class="L">${n.coverage.L}</dd><dt>Leaning right</dt><dd class="R">${n.coverage.R}</dd><dt>Center</dt><dd>${n.coverage.C}</dd>${newest ? `<dt>Last updated</dt><dd>${ago(newest)}</dd>` : ""}<dt>Bias distribution</dt><dd>${(() => { const k = ["L","C","R"].sort((a, b) => n.coverage[b] - n.coverage[a])[0]; return pct(n.coverage[k], t) + "% " + LEAN[k].name; })()}</dd></dl></section>
      <section class="card panel"><h3>Bias distribution</h3>${covBar(n.coverage, { labels:true })}<div class="logos">${["L","C","R"].map((k) => `<div class="lcol ${k}">${srcs(k).map((x) => `<span class="lchip" title="${esc(x.outlet)} · ${esc(x.rating)}">${esc(initials(x.outlet))}</span>`).join("")}</div>`).join("")}</div>
        ${first && first.when ? `<p class="muted small"><b>${esc(first.outlet)}</b> had the earliest headline we saw, ${ago(first.when)}.</p>` : ""}</section>
      ${sortPanel(n)}
      ${n.blindspot ? `<section class="card panel blindp"><h3>Blindspot</h3><p>No ${n.blindspot === "L" ? "left" : "right"}-leaning outlet we read covered this story. Readers who stick to ${n.blindspot === "L" ? "left" : "right"}-leaning news may not have seen it.</p></section>` : ""}
      ${related.length ? `<section class="card panel"><h3>More stories like this</h3>${related.map((x) => storyRow(x)).join("")}</section>` : ""}
      ${relStm.length ? `<section class="card panel"><h3>Read in full: ${esc(n.topic)}</h3>${relStm.map((p) => `<a class="mini-stm" href="${stmHref(p)}">${partyDot(p)}<span><b>${esc(stmTitle(p))}</b><small>${esc(p.outlet)} · ${mins(p)} min read</small></span></a>`).join("")}</section>` : ""}
    </aside></div>`;
  wireSideTabs();
  const draw = (k) => {
    $("#srcList").innerHTML = srcs(k).map((x, j) => `<article class="card src" data-j="${n.items.indexOf(x)}"><div class="src-top">${outletChip(x.outlet, x.lean)}<span class="rate ${x.lean}">${esc(x.rating)}</span>${x.when ? `<small class="muted">${ago(x.when)}</small>` : ""}</div><h3>${markTitle(x.title, x.flags)}</h3>${x.desc ? `<p class="desc">${esc(x.desc)}</p>` : ""}<div class="whys"></div>${x.flags.length ? `<small class="muted">${x.flags.length} loaded word${x.flags.length === 1 ? "" : "s"} marked. Tap to see why.</small>` : `<small class="muted">No loaded wording flagged.</small>`}<a class="out" href="${esc(x.url)}" target="_blank" rel="noopener" data-lean="${x.lean}">Read full article at ${esc(x.outlet)} ${ico("ext")}</a></article>`).join("");
    $$("#srcList .src").forEach((c) => {
      const x = n.items[+c.dataset.j];
      $$("mark", c).forEach((mk) => mk.onclick = () => { const f = x.flags[+mk.dataset.f], on = mk.classList.toggle("on"); $$("mark", c).forEach((o) => o !== mk && o.classList.remove("on"));
        $(".whys", c).innerHTML = on ? `<div class="why"><b style="color:${TYPES[f.type] ? TYPES[f.type].c : "inherit"}">${TYPES[f.type] ? TYPES[f.type].label : "Loaded wording"}</b> ${esc(f.explanation)}</div>` : ""; });
      $(".out", c).onclick = () => logRead({ id:n.id + "|" + x.outlet, kind:"src", lean:x.lean, outlet:x.outlet, topic:n.topic });
    });
  };
  draw(""); $$("#sf button").forEach((b) => b.onclick = () => { $$("#sf button").forEach((o) => o.classList.toggle("on", o === b)); draw(b.dataset.k); });
  $("#nCopy").onclick = () => copyLink(newsHref(n));
  $("#nShare").onclick = () => { const ml = mostLoaded(n); shareCard({ beforeLabel:"HOW " + ml.outlet.toUpperCase() + " PUT IT", before:ml.title, after:n.headline, footer:`${t} outlets compared`, who:`Left ${pct(n.coverage.L, t)}% · Center ${pct(n.coverage.C, t)}% · Right ${pct(n.coverage.R, t)}%`, file:"unspun-story" }).catch(() => toast("Couldn't make the card")); };
};

/* ---------- full statement / pasted article report ---------- */
const AI_CACHE = "unspun.ai.";
function cachedAI(id){ try { return JSON.parse(sessionStorage.getItem(AI_CACHE + id) || "null"); } catch { return null; } }
ROUTE.story = (id) => {
  const p = FEED.stm.find((x) => x.id === id);
  if (!p) { main.innerHTML = `<div class="page"><p class="empty">That statement isn't in today's update. <a href="#statements">See today's statements →</a></p></div>`; return; }
  logRead({ id:p.id, kind:"stm", side:sideOf(p), topic:p.topic });
  if (!p.analysis) { const c = cachedAI(p.id); if (c) Object.assign(p, c); }
  Object.assign(store, { article:p.article, analysis:p.analysis, rewrite:p.rewrite, check:p.check, preset:p.id, step:p.analysis ? "done" : null, error:"" });
  renderReport(p);
  if (!p.analysis) {
    // The daily job saves the full text even when the free AI quota runs out; highlight it now.
    runAnalysis(p.article, () => { const st = $("#aiState"); if (st) st.textContent = { analyze:"Finding the loaded wording…", rewrite:"Writing the clean copy…", check:"Checking the facts…", done:"" }[store.step] || ""; })
      .then(() => { Object.assign(p, { analysis:store.analysis, rewrite:store.rewrite, check:store.check }); try { sessionStorage.setItem(AI_CACHE + p.id, JSON.stringify({ analysis:p.analysis, rewrite:p.rewrite, check:p.check })); } catch {} if (location.hash === stmHref(p)) renderReport(p); })
      .catch((e) => { const st = $("#aiState"); if (st) st.innerHTML = `<b>Highlights aren't available right now.</b> ${esc(e.message)} The full statement is below.`; });
  }
};
ROUTE.report = () => { if (!store.analysis) { location.hash = "analyze"; return; } renderReport(null); };
let view = "hl";
function renderReport(p){
  const fl = flags(), has = !!store.analysis, s = p && PARTY[sideOf(p)];
  const sp = has ? spinLevel(store.article, fl) : null;
  main.innerHTML = `<div class="report">
    <div class="crumb">${p ? `${partyDot(p)}<b>${esc(p.outlet)}</b> · <a href="#topic-${enc(p.topic)}">${esc(p.topic)}</a>${s ? ` · ${s.name}` : ""} · ${words(p).toLocaleString()} words${p.url ? ` · <a href="${esc(p.url)}" target="_blank" rel="noopener">Original ${ico("ext")}</a>` : ""}` : "Your article"}</div>
    ${has ? `<div class="spinbar card"><div><span class="kick">Spin level</span><div class="lvl">${sp.label}</div>${meterHTML(sp.level)}</div><p class="muted">${fl.length} flagged phrases in ${sp.words.toLocaleString()} words (${Math.round(sp.pct * 100)}% of the text)</p><div class="types">${counts().map(({ t, n }) => `<span class="chip"><i style="background:${TYPES[t].c}"></i>${TYPES[t].short} ${n}</span>`).join("")}</div></div>
      <div class="views seg" role="tablist"><button data-v="hl">Highlights</button>${store.rewrite ? `<button data-v="clean">Clean copy</button><button data-v="diff">What changed</button>` : ""}</div>` : `<div class="card aistate" id="aiState">Highlighting the loaded wording…</div>`}
    <div class="readwrap"><article class="read"><h1 id="sHead"></h1><div id="readBody"></div></article><aside class="margin" id="margin"></aside></div>
    <div id="checkBox"></div>
    <div class="acts">${p ? `<button class="btn ghost" id="share">${ico("share")}Share card</button><button class="btn ghost" id="copyLink">${ico("link")}Copy link</button>` : ""}${store.rewrite ? `<button class="btn ghost" id="listen">${ico("sound")}Listen to the clean copy</button>` : ""}</div>
    ${p ? `<p class="fine">This is the complete statement as published by ${esc(p.outlet)}. Statements by federal officials are US government works and free to republish.</p>` : ""}
  </div>`;
  if (!has) view = "hl";
  drawRead(p);
  $$("[data-v]").forEach((b) => b.onclick = () => { view = b.dataset.v; drawRead(p); });
  if (p) { $("#copyLink").onclick = () => copyLink(stmHref(p)); $("#share").onclick = () => { if (!store.rewrite) { toast("The share card is ready once highlighting finishes"); return; } shareCard({ beforeLabel:"THE HEADLINE THEY WROTE", before:head(p), after:store.rewrite.headline, footer:`${fl.length} loaded phrase${fl.length === 1 ? "" : "s"} removed`, who:p.outlet, file:"unspun-" + p.id }).catch(() => toast("Couldn't make the card")); }; }
  const L = $("#listen"); if (L) L.onclick = () => { const synth = window.speechSynthesis; if (!synth) return toast("Your browser can't read aloud"); if (synth.speaking) { synth.cancel(); return; } synth.speak(new SpeechSynthesisUtterance(neutralText())); };
}
function idle(){ $("#margin").innerHTML = flags().length ? `<div class="idle"><b>${flags().length}</b>loaded phrases highlighted. Tap any highlight to see why it's there.</div>` : ""; }
function showNote(mk){
  $$(".read mark.on").forEach((m) => m.classList.remove("on")); mk.classList.add("on");
  const f = flags()[mk.dataset.i], top = mk.getBoundingClientRect().top - $("#margin").getBoundingClientRect().top;
  $("#margin").innerHTML = `<div class="note" style="top:${Math.max(0, top - 14)}px"><div class="t" style="color:${TYPES[f.type].c}">${TYPES[f.type].label}</div><div class="q">“${esc(f.quote)}”</div>${esc(f.explanation)}${f.suggestion ? `<div class="alt">Clean copy: <b>${esc(f.suggestion)}</b></div>` : ""}</div>`;
}
function drawRead(p){
  $$("[data-v]").forEach((b) => b.classList.toggle("on", b.dataset.v === view));
  if (view === "hl") {
    const m = marked(store.article, flags());
    $("#sHead").innerHTML = m.head || (p ? esc(head(p)) : "Your article");
    $("#readBody").innerHTML = m.paras.map((x) => `<p>${x}</p>`).join("");
    idle(); $$(".read mark").forEach((mk) => mk.onclick = (e) => { e.stopPropagation(); showNote(mk); });
  } else {
    $("#margin").innerHTML = "";
    if (view === "clean") { $("#sHead").textContent = store.rewrite.headline; $("#readBody").innerHTML = plain(neutralText()).paras.map((x) => `<p>${x}</p>`).join(""); }
    else { $("#sHead").textContent = splitHead(store.article).head; $("#readBody").innerHTML = diffHTML(store.article, neutralText()); }
  }
  const c = store.check;
  $("#checkBox").innerHTML = c ? `<div class="card check"><b>Fact check: ${esc(CHECK_LABEL[c.verdict])}</b> ${esc(c.summary)}${c.issues.length ? `<ul>${c.issues.map((x) => `<li>${esc(ISSUE_LABEL[x.kind])}: ${esc(x.note)}</li>`).join("")}</ul>` : ""}</div>` : "";
}
document.addEventListener("click", (e) => { if (view === "hl" && $("#margin") && !e.target.closest("mark,.note")) { $$(".read mark.on").forEach((m) => m.classList.remove("on")); idle(); } });

/* ---------- my news bias ---------- */
ROUTE.mybias = () => {
  const r = reads(), src = r.filter((x) => x.kind === "src"), st = r.filter((x) => x.kind === "story"), sm = r.filter((x) => x.kind === "stm");
  const cov = { L:0, C:0, R:0 }; src.forEach((x) => cov[x.lean]++);
  const sides = { a:0, c:0 }; sm.forEach((x) => x.side && sides[x.side]++);
  const topics = {}; r.forEach((x) => x.topic && (topics[x.topic] = (topics[x.topic] || 0) + 1));
  const outlets = {}; src.forEach((x) => outlets[x.outlet] = (outlets[x.outlet] || 0) + 1);
  const blindRead = st.filter((x) => x.blind).length;
  const lean = src.length ? ["L","C","R"].sort((a, b) => cov[b] - cov[a])[0] : null;
  main.innerHTML = `<div class="page">${sectionHead("My news bias", "What you've read on Unspun, by lean. Saved only in this browser: nothing is sent anywhere.")}
    <div class="biasgrid">
      <section class="card panel"><h3>Sources you opened</h3>${src.length ? covBar(cov) + `<p>${src.length} article${src.length === 1 ? "" : "s"} opened. Most were <b class="${lean}">${LEAN[lean].name.toLowerCase()}</b>-leaning.${pct(cov[lean], src.length) > 60 ? ` Try a story's ${lean === "L" ? "right" : lean === "R" ? "left" : "left or right"} tab next.` : ""}</p>` : `<p class="muted">Open a top story and click “Read full article” on a few sources. Your left, center and right mix shows up here.</p>`}</section>
      <section class="card panel"><h3>Statements you read</h3>${sides.a + sides.c ? `<div class="covbar"><i class="L" style="width:${100 * sides.a / (sides.a + sides.c)}%"></i><i class="R" style="width:${100 * sides.c / (sides.a + sides.c)}%"></i></div><p><b class="L">${sides.a}</b> Democratic side · <b class="R">${sides.c}</b> Republican side</p>` : `<p class="muted">None yet. <a href="#statements">Read one in full →</a></p>`}</section>
      <section class="card panel"><h3>Stories and blindspots</h3><p class="statbig"><b>${st.length}</b> stories compared · <b>${blindRead}</b> blindspots read</p></section>
      <section class="card panel"><h3>Your topics</h3>${Object.keys(topics).length ? `<div class="pills">${Object.entries(topics).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([t, k]) => `<a href="#topic-${enc(t)}">${esc(t)} <span>${k}</span></a>`).join("")}</div>` : `<p class="muted">None yet.</p>`}</section>
      <section class="card panel"><h3>Your top sources</h3>${Object.keys(outlets).length ? `<ol class="toplist">${Object.entries(outlets).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([o, k]) => { const rt = (OUTLETS.find((x) => x[0] === o) || [o, "Center"])[1]; return `<li>${outletChip(o, leanOf(rt))}<span class="rate ${leanOf(rt)}">${rt}</span><b>${k}</b></li>`; }).join("")}</ol>` : `<p class="muted">None yet.</p>`}</section>
    </div>${r.length ? `<button class="btn ghost" id="resetR">Clear my reading history</button>` : ""}</div>`;
  const b = $("#resetR"); if (b) b.onclick = () => { try { localStorage.removeItem(READS_KEY); } catch {} show(); };
};

/* ---------- sources ---------- */
ROUTE.sources = () => {
  const cnt = {}; FEED.top.forEach((n) => n.items.forEach((x) => cnt[x.outlet] = (cnt[x.outlet] || 0) + 1));
  const stmSrc = {}; FEED.stm.forEach((p) => stmSrc[p.outlet] = sideOf(p));
  main.innerHTML = `<div class="page">${sectionHead("Sources & ratings", "Unspun doesn't rate outlets itself. Each outlet's side is the average of three independent media bias ratings (AllSides, Ad Fontes Media and Media Bias/Fact Check), the same method Ground News uses. The ratings judge each outlet's coverage as a whole, never one article.")}
    <div class="srcgrid">${["L","C","R"].map((k) => `<section class="card panel"><h3 class="${k}">${LEAN[k].name}</h3>${OUTLETS.filter((o) => leanOf(o[1]) === k).map(([o, rt, rs]) => `<div class="orow">${outletChip(o, k)}<span class="rate ${k}">${rt}</span><small class="muted">${cnt[o] ? cnt[o] + " today" : ""}</small><small class="raters">${(rs || []).map((v, i) => v ? `${RATERS[i]}: ${v}` : "").filter(Boolean).join(" · ")}</small></div>`).join("")}</section>`).join("")}</div>
    ${Object.keys(stmSrc).length ? `<h3 class="subh">Statement sources today</h3><div class="pills">${Object.entries(stmSrc).map(([o, s]) => `<span class="pill"><i class="dot" style="background:${s === "a" ? "var(--L)" : s === "c" ? "var(--R)" : "var(--C)"}"></i>${esc(o)}</span>`).join("")}</div>` : ""}
    <p class="fine">Statements come from press releases by Democratic and Republican offices in Congress and the White House, split evenly between the two sides each day.</p></div>`;
};

/* ---------- analyze ---------- */
ROUTE.analyze = () => {
  main.innerHTML = `<div class="page narrow"><h1>Unspin an article.</h1><p class="lede">Paste any news article, headline included. You'll get every loaded phrase highlighted and explained, a clean copy, and a fact check. Please don't paste anything private.</p>
    <textarea id="input" placeholder="Paste the article here…"></textarea>
    <div class="row"><button class="btn" id="run">Highlight the spin</button><button class="link" id="useSample">Use a sample</button><span class="muted" id="chars"></span></div>
    <div class="err" id="err"></div><div class="state" id="state"></div>
    <div class="card tip"><b>Unspin text on any website.</b> Drag this button to your bookmarks bar: <a class="bm" id="bm" href="#">Unspin selection</a>. Then select an article's text on any site and click the bookmark. The text opens here, ready to check.</div></div>`;
  const input = $("#input");
  input.oninput = () => $("#chars").textContent = input.value ? input.value.length.toLocaleString() + " characters" : "";
  if (window.__pasteText) { input.value = window.__pasteText; window.__pasteText = ""; input.oninput(); }
  $("#useSample").onclick = () => { input.value = SAMPLE; input.oninput(); };
  const LBL = { analyze:"Finding the spin…", rewrite:"Writing the clean copy…", check:"Checking the facts…", done:"Done." };
  $("#run").onclick = async () => { $("#err").textContent = ""; $("#run").disabled = true; store.preset = null;
    try { await runAnalysis(input.value, () => $("#state").textContent = LBL[store.step] || ""); location.hash = "report"; }
    catch (e) { $("#state").textContent = ""; $("#err").innerHTML = esc(e.message) + ' <a href="#home">See today\'s stories →</a>'; } finally { const r = $("#run"); if (r) r.disabled = false; } };
  $("#bm").href = "javascript:(()=>{const t=String(getSelection()).trim();if(t.length<200){alert('Select the article text first (a few paragraphs), then click Unspin selection.');return}window.open('" + location.origin + BASE[V] + "#paste='+encodeURIComponent(t.slice(0,30000)))})()";
  $("#bm").onclick = (e) => { e.preventDefault(); toast("Drag this button to your bookmarks bar"); };
};

/* ---------- Spot the spin ---------- */
const game = { order:[], i:0, found:0, total:0, cur:null };
function gameRounds(){
  const rounds = [];
  FEED.stm.filter((p) => p.analysis).forEach((p) => {
    const ranges = markRanges(p.article, p.analysis.flags), re = /[^\n]+(?:\n(?!\s*\n)[^\n]+)*/g; let m, first = true;
    while ((m = re.exec(p.article))) { const s = m.index, e = s + m[0].length, rs = ranges.filter((r) => r.start >= s && r.end <= e); const isHead = first && m[0].length < 200; first = false;
      if (rs.length && !isHead && m[0].length > 80 && m[0].length < 900) rounds.push({ src:p.outlet, side:sideOf(p), topic:p.topic, link:stmHref(p), text:m[0], rs:rs.map((r) => ({ start:r.start - s, end:r.end - s, f:p.analysis.flags[r.i] })) }); }
  });
  FEED.top.forEach((n) => n.items.forEach((it) => { const rs = markRanges(it.title, it.flags); if (rs.length) rounds.push({ src:it.outlet, lean:it.lean, topic:n.topic + " · headline", link:newsHref(n), text:it.title, rs:rs.map((r) => ({ start:r.start, end:r.end, f:it.flags[r.i] })) }); }));
  if (!rounds.length) PRESETS.forEach((p) => { if (!p.analysis) return; const ranges = markRanges(p.article, p.analysis.flags), re = /[^\n]+(?:\n(?!\s*\n)[^\n]+)*/g; let m, first = true;
    while ((m = re.exec(p.article))) { const s = m.index, e = s + m[0].length, rs = ranges.filter((r) => r.start >= s && r.end <= e); const isHead = first && m[0].length < 200; first = false;
      if (rs.length && !isHead && m[0].length > 80) rounds.push({ src:p.outlet, topic:p.topic + " · sample", link:"#play", text:m[0], rs:rs.map((r) => ({ start:r.start - s, end:r.end - s, f:p.analysis.flags[r.i] })) }); } });
  for (let k = rounds.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [rounds[k], rounds[j]] = [rounds[j], rounds[k]]; }
  return rounds;
}
ROUTE.play = () => {
  main.innerHTML = `<div class="page narrow"><h1>Spot the spin.</h1><p class="lede">Tap the words you think push the reader. Then check your answer.</p>
    <div class="card game"><div class="who" id="qWho"></div><p class="qp" id="qp"></p><div class="row"><button class="btn" id="qCheck">Check my answer</button><button class="link" id="qNext">Skip to another one</button><span class="muted" id="qTally"></span></div><div id="qOut"></div></div></div>`;
  $("#qNext").onclick = gameNew; $("#qCheck").onclick = gameCheck;
  if (game.total) $("#qTally").textContent = `Running score: ${game.found} of ${game.total} found`;
  gameNew();
};
function gameNew(){
  if (!game.order.length || game.i >= game.order.length) { game.order = gameRounds(); game.i = 0; }
  const r = game.cur = game.order[game.i++];
  $("#qOut").innerHTML = ""; $("#qCheck").hidden = false; $("#qNext").textContent = "Skip to another one";
  if (!r) { $("#qp").textContent = "No examples are available right now."; return; }
  const col = r.lean ? LEAN[r.lean].c : r.side && PARTY[r.side] ? PARTY[r.side].c : "";
  $("#qWho").innerHTML = (col ? `<i class="dot" style="background:${col}"></i>` : "") + `<b>${esc(r.src)}</b> <span class="muted">· ${esc(r.topic)}</span>`;
  const qp = $("#qp"); qp.classList.remove("done");
  let html = "", m, last = 0; const re = /\S+/g;
  while ((m = re.exec(r.text))) { html += esc(r.text.slice(last, m.index)) + `<span class="tok" data-s="${m.index}" data-e="${m.index + m[0].length}" role="button" tabindex="0">${esc(m[0])}</span>`; last = m.index + m[0].length; }
  qp.innerHTML = html + esc(r.text.slice(last));
  $$(".tok", qp).forEach((t) => { t.onclick = () => { if (!qp.classList.contains("done")) t.classList.toggle("sel"); }; t.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); t.onclick(); } }; });
}
function gameCheck(){
  const r = game.cur; if (!r) return;
  const qp = $("#qp"); qp.classList.add("done");
  const inR = (t) => r.rs.findIndex((x) => +t.dataset.s < x.end && +t.dataset.e > x.start);
  let extra = 0; const hit = new Set();
  $$(".tok", qp).forEach((t) => { const k = inR(t), sel = t.classList.contains("sel"); t.classList.remove("sel");
    if (k >= 0) { t.classList.add(sel ? "hit" : "miss"); if (sel) hit.add(k); } else if (sel) { t.classList.add("extra"); extra++; } });
  game.found += hit.size; game.total += r.rs.length;
  $("#qOut").innerHTML = `<div class="score">You found ${hit.size} of ${r.rs.length}${extra ? ` · ${extra} extra word${extra === 1 ? "" : "s"}` : ""}</div>` +
    `<ul class="ans">${r.rs.map((x, k) => `<li><span class="ty" style="color:${(TYPES[x.f.type] || {}).c || "inherit"}">${hit.has(k) ? "✓" : "○"} ${(TYPES[x.f.type] || { label:"Loaded wording" }).label}</span> <q>${esc(x.f.quote)}</q> ${esc(x.f.explanation)}</li>`).join("")}</ul><a class="more" href="${r.link}">See the full story →</a>`;
  $("#qTally").textContent = `Running score: ${game.found} of ${game.total} found`;
  $("#qCheck").hidden = true; $("#qNext").textContent = "Next one →";
}

/* ---------- how it works ---------- */
ROUTE.method = () => {
  main.innerHTML = `<div class="page narrow meth"><h1>How it works.</h1>
    <p>Spin rarely means false facts. It hides in verbs, adjectives and emphasis. Unspun highlights those choices, explains each one, then writes a clean copy that keeps every fact, number, name and quote. A second pass checks nothing was lost.</p>
    <div class="tgrid">${Object.values(TYPES).map((t) => `<div class="card"><b style="color:${t.c}">${t.label}</b> ${t.blurb}</div>`).join("")}</div>
    <p><b>Top stories.</b> Each morning Unspun reads headlines from ${OUTLETS.length} outlets across the spectrum and groups the ones about the same event. Each outlet's side comes from its media bias rating: the average of three independent raters (AllSides, Ad Fontes Media and Media Bias/Fact Check), the same method Ground News uses. The side never comes from the words in one article. Blue is left, grey is center, red is right. A Blindspot means one side barely covered the story.</p>
    <p><b>Read in full.</b> Press releases from the White House and both parties in Congress, split evenly between the two sides. Federal officials' statements are US government works with no copyright, so we can show them in full.</p>
    <p><b>My news bias.</b> Unspun counts the sources you open on this device and shows the left, center and right mix. It never leaves your browser.</p>
    <p>Strong words aren't always spin. When the facts are grim, plain words can be the accurate ones. Unspun flags wording that judges for you; it doesn't ask everything to sound mild. AI has biases too, so read both versions and decide for yourself.</p>
    <p><b>For teachers:</b> open a top story and ask students to guess which headline is most loaded before revealing the highlights, or use <a href="#play">Spot the spin</a>.</p></div>`;
};

/* ---------- share card: 1080×1350 portrait ---------- */
async function copyLink(hash){ const url = location.origin + BASE[V] + hash; try { await navigator.clipboard.writeText(url); toast("Link copied"); } catch { prompt("Copy this link:", url); } }
function wrapLines(ctx, text, width){ const ws = text.split(/\s+/), lines = []; let line = ""; for (const w of ws) { const t = line ? line + " " + w : w; if (ctx.measureText(t).width > width && line) { lines.push(line); line = w; } else line = t; } if (line) lines.push(line); return lines; }
function fitText(ctx, text, font, maxSize, minSize, width, maxLines){ for (let size = maxSize; size >= minSize; size -= 2) { ctx.font = font.replace("{s}", size); const l = wrapLines(ctx, text, width); if (l.length <= maxLines) return { size, lines:l }; } ctx.font = font.replace("{s}", minSize); return { size:minSize, lines:wrapLines(ctx, text, width).slice(0, maxLines) }; }
async function shareCard(o){
  await document.fonts.ready;
  const W = 1080, H = 1350, M = 84, c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d"), ink = "#0e1c30", muted = "#5a6b82", y1 = "#a3cbf3";
  x.fillStyle = "#d4e5f7"; x.fillRect(0, 0, W, H); x.textBaseline = "top";
  x.fillStyle = y1; x.fillRect(M - 6, M + 40, 300, 30); x.fillStyle = ink; x.font = "900 64px 'Big Shoulders Display', Impact, sans-serif"; x.fillText("UNSPUN", M, M); x.fillRect(M, M + 92, W - 2 * M, 5);
  const before = fitText(x, o.before, "400 {s}px 'Source Serif 4', Georgia, serif", 46, 30, W - 2 * M, 5);
  const after = fitText(x, o.after, "700 {s}px 'Source Serif 4', Georgia, serif", 76, 40, W - 2 * M - 20, 6);
  const blockH = 52 + before.lines.length * before.size * 1.28 + 60 + 52 + after.lines.length * after.size * 1.22;
  const top = M + 130, bottom = H - M - 150; let y = top + Math.max(0, (bottom - top - blockH) / 2);
  x.font = "600 26px Inter, sans-serif"; x.fillStyle = muted; x.fillText(o.beforeLabel, M, y); y += 52;
  x.font = `400 ${before.size}px 'Source Serif 4', Georgia, serif`;
  for (const l of before.lines) { x.fillStyle = muted; x.fillText(l, M, y); x.fillRect(M, y + before.size * .58, x.measureText(l).width, 3); y += before.size * 1.28; }
  y += 60; x.font = "600 26px Inter, sans-serif"; x.fillStyle = ink; x.fillText("WITHOUT THE SPIN", M, y); y += 52;
  x.font = `700 ${after.size}px 'Source Serif 4', Georgia, serif`;
  for (const l of after.lines) { const w = x.measureText(l).width; x.fillStyle = y1; x.fillRect(M - 8, y + after.size * .12, w + 16, after.size * .98); x.fillStyle = ink; x.fillText(l, M, y); y += after.size * 1.22; }
  x.fillStyle = ink; x.fillRect(M, H - M - 120, W - 2 * M, 3);
  x.font = "900 54px 'Big Shoulders Display', Impact, sans-serif"; x.fillText(o.footer.toUpperCase(), M, H - M - 96);
  x.font = "500 26px Inter, sans-serif"; x.fillStyle = muted; x.fillText((o.who || "").slice(0, 50) + "  ·  readunspun.vercel.app", M, H - M - 30);
  const blob = await new Promise((r) => c.toBlob(r, "image/png")), file = new File([blob], o.file + ".png", { type:"image/png" });
  if (navigator.canShare && navigator.canShare({ files:[file] })) { try { await navigator.share({ files:[file], title:"Unspun", text:o.after }); return; } catch (e) { if (e.name === "AbortError") return; } }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast("Share card downloaded");
}

/* ---------- what a version's own layout can use ---------- */
const U = { FEED, LEAN, PARTY, OUTLETS, BASE, DESIGNS, V, main, pct, enc, ago, esc, initials, leanOf, ico, toast, covBar, covLine, blindTag, markTitle, mostLoaded, flagCount, pickSide,
  newsHref, stmHref, head, stmTitle, words, mins, partyDot, outletChip, storyRow, storyCard, blindCard, stmCard, leadStory, sideTabs, sidePane, wireSideTabs, briefCard,
  myBiasMini, topicCounts, sectionHead, ALLN, sideBlock, SLANT, KIND, comparisonBlock, sortPanel, ratingOf, RATERS, emptyTop, reads, logRead, copyLink, shareCard, ROUTE, show, TYPES, sideOf, fullStory };
window.UNSPUN = U;
if (SKIN.news) { const base = ROUTE.news; ROUTE.news = (id) => SKIN.news(U, id, base); }

/* ---------- data ---------- */
function useFeed(d){
  FEED.updated = d.updated; FEED.topUpdated = d.topUpdated;
  if (Array.isArray(d.top)) FEED.top = d.top.filter((n) => n && n.items && n.items.length >= 3);
  if (Array.isArray(d.archive)) FEED.archive = d.archive.filter((n) => n && n.items && n.items.length >= 3);
  resort(FEED.top.concat(FEED.archive));
  if (Array.isArray(d.stories) && d.stories.length >= 3) {
    FEED.live = true; FEED.kind = d.kind || "";
    // Alternate sides, and switch which side goes first each day so neither party always leads.
    const day = Math.floor(Date.now() / 86400000), first = day % 2 ? "a" : "c";
    const by = { a:d.stories.filter((s) => sideOf(s) === "a"), c:d.stories.filter((s) => sideOf(s) === "c") };
    const rest = d.stories.filter((s) => !sideOf(s)), order = [];
    while (by.a.length || by.c.length) for (const k of [first, first === "a" ? "c" : "a"]) if (by[k].length) order.push(by[k].shift());
    FEED.stm = [...order, ...rest];
  }
}
// Re-sort every outlet by its current averaged rating, so older saved stories match the Sources page.
function resort(list){
  list.forEach((n) => {
    n.items.forEach((x) => { const o = OUTLETS.find((r) => r[0] === x.outlet); if (o) { x.rating = o[1]; x.raters = o[2]; x.lean = leanOf(o[1]); } });
    const cov = { L:0, C:0, R:0 }; n.items.forEach((x) => cov[x.lean]++); n.coverage = cov;
    n.blindspot = cov.L === 0 && cov.R >= 2 ? "L" : cov.R === 0 && cov.L >= 2 ? "R" : null;
  });
}
function ready(){
  if (!FEED.stm.length) FEED.stm = PRESETS.slice();
  if ($("#topics")) $("#topics").innerHTML = topicCounts().slice(0, 12).map(([t, k]) => `<a href="#topic-${enc(t)}" data-t="${esc(t)}">${ico("hash")}<span>${esc(t)}</span><em>${k}</em></a>`).join("") || `<span class="muted small">Topics appear after the daily update.</span>`;
  const u = FEED.updated ? new Date(FEED.updated) : null;
  if ($("#upd")) $("#upd").textContent = u ? "Updated " + u.toLocaleString("en-US", { weekday:"short", hour:"numeric", minute:"2-digit" }) + " · new every morning" : "";
  if (SKIN.ready) SKIN.ready(U);
  show();
}
main.innerHTML = `<div class="page"><p class="muted">Loading today's stories…</p></div>`;
fetch("/stories.json", { cache:"no-store" }).then((r) => r.ok ? r.json() : null).then((d) => { if (d) useFeed(d); }).catch(() => {}).finally(() => { ready(); loadArchive(); });
// Earlier days' stories live in their own file so the front page loads fast; topic pages pick them up when they arrive.
function loadArchive(){
  fetch("/archive.json", { cache:"no-store" }).then((r) => r.ok ? r.json() : null).then((d) => {
    if (!d || !Array.isArray(d.stories)) return;
    const have = new Set(FEED.top.map((n) => n.id));
    FEED.archive = FEED.archive.concat(d.stories.filter((n) => n && n.items && n.items.length >= 3 && !have.has(n.id)));
    resort(FEED.archive);
    if ($("#topics")) $("#topics").innerHTML = topicCounts().slice(0, 14).map(([t, k]) => `<a href="#topic-${enc(t)}" data-t="${esc(t)}">${ico("hash")}<span>${esc(t)}</span><em>${k}</em></a>`).join("");
    if (/^#(topic|news|search)/.test(location.hash)) show(); // leave the front page alone so it does not jump while being read
  }).catch(() => {});
}
})();
