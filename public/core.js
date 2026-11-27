/* Unspun core: analysis calls, highlighting, sample stories. Shared by every version of the site. */

/* Sample stories (fictional) used for the landing page until the daily headline feed is connected. */
// Canned results for the built-in sample article. Used only for local testing and the preview page.
const DEMO = {
  analyze: {
    headline: "Council Rams Through Reckless Bike Lane Scheme Over Furious Residents' Objections",
    summary: "Millbrook's city council voted 4-3 to replace 140 Main Street parking spaces with protected bike lanes. Some business owners oppose the plan; supporters cite a city traffic study.",
    overall: "The article reports the key facts (the vote, the cost, the study, quotes from both a supporter and an opponent) but the author's own word choices consistently cast the plan and its supporters negatively and its critics sympathetically. Most of the slant comes from verbs and adjectives rather than from false or missing facts.",
    flags: [
      { quote: "Rams Through Reckless Bike Lane Scheme", type: "headline", severity: "high", explanation: "\"Rams through,\" \"reckless\" and \"scheme\" judge the decision before the reader learns anything about it. The body describes an ordinary council vote.", suggestion: "Approves Bike Lane Plan" },
      { quote: "Furious Residents' Objections", type: "emotional_language", severity: "medium", explanation: "\"Furious\" tells readers how to feel about the opponents, and \"residents\" implies broad opposition the article doesn't measure.", suggestion: "Some Residents' Objections" },
      { quote: "In a stunning late-night vote", type: "sensationalism", severity: "medium", explanation: "\"Stunning\" adds drama; nothing in the article says the outcome was unexpected.", suggestion: "In a vote late" },
      { quote: "rammed through", type: "loaded_term", severity: "high", explanation: "Suggests the vote was forced or improper. The article describes a normal 4-3 vote after public comment.", suggestion: "approved" },
      { quote: "rip out", type: "loaded_term", severity: "low", explanation: "A violent-sounding verb for removing parking spaces.", suggestion: "remove" },
      { quote: "ignoring a flood of opposition from longtime business owners", type: "subjective_claim", severity: "medium", explanation: "\"Ignoring\" assumes the council didn't consider the objections, and \"a flood\" implies a size the article never reports.", suggestion: "despite opposition from some business owners" },
      { quote: "claimed", type: "unequal_attribution", severity: "medium", explanation: "\"Claimed\" signals doubt about the supporter's statement, while the opponent's quote gets the neutral \"said.\"", suggestion: "said" },
      { quote: "could be devastating", type: "emotional_language", severity: "low", explanation: "This is the author's paraphrase, not a quote, and it is stronger than what Hale actually says.", suggestion: "could hurt their sales" },
      { quote: "a figure that supporters predictably seized on", type: "subjective_claim", severity: "medium", explanation: "\"Predictably seized on\" mocks supporters for citing the city's own data.", suggestion: "a figure supporters cited" },
      { quote: "when foot traffic is typically higher", type: "subjective_claim", severity: "low", explanation: "An unsourced claim used to cast doubt on the study. The article doesn't say who says this or what data backs it.", suggestion: "" },
      { quote: "many of them young professionals who recently moved to the area, packed the chamber wearing matching green shirts", type: "selective_emphasis", severity: "medium", explanation: "Describes supporters as newcomers and as an organized group, while critics get no such description. It invites readers to see one side as outsiders.", suggestion: "" },
      { quote: "raised legitimate concerns", type: "unequal_attribution", severity: "medium", explanation: "\"Legitimate\" is the author endorsing one side's concerns, the mirror image of \"claimed\" for the other side.", suggestion: "raised concerns" },
      { quote: "a painful stretch for merchants already struggling to survive", type: "emotional_language", severity: "medium", explanation: "Adds emotional framing and asserts merchants are \"struggling to survive\" without any supporting facts.", suggestion: "" },
      { quote: "Whether residents will believe her remains to be seen.", type: "subjective_claim", severity: "medium", explanation: "Ends on the author's own doubt about Ortiz's promise, an opinion with no reporting behind it.", suggestion: "" }
    ]
  },
  rewrite: {
    headline: "Millbrook Council Approves Main Street Bike Lane Plan in 4-3 Vote",
    body: `MILLBROOK — In a vote late Tuesday, the Millbrook City Council approved a plan to remove 140 parking spaces along Main Street and replace them with protected bike lanes, despite opposition from some business owners.

The 4-3 vote came after more than three hours of public comment. Councilmember Dana Ortiz, who led the proposal, said the lanes would make the corridor "safer for everyone, including drivers."

Some small business owners say the change could hurt their sales. "We've been here 31 years," said Frank Hale, who owns Hale's Hardware. "If customers can't park, they'll just go to the big-box stores on the highway."

The city's traffic study found that 62 percent of Main Street shoppers arrive on foot, by bike, or by bus, a figure supporters cited. The study was conducted over two weeks in the spring, when foot traffic is typically higher.

Supporters of the plan, many wearing matching green shirts, filled the chamber. Critics raised concerns about deliveries and access for elderly residents.

The project is expected to cost $2.3 million, most of it covered by a state transportation grant. Construction is scheduled to begin in March and last roughly five months.

Ortiz said the city would work with businesses during construction.`
  },
  check: {
    verdict: "minor_issues",
    summary: "All numbers, names, quotes and the study details were kept. Two small changes are worth a look.",
    issues: [
      { kind: "omitted", original: "many of them young professionals who recently moved to the area", revised: "many wearing matching green shirts", note: "The original's description of who the supporters were was dropped. It was flagged as selective, but it is still a claim the original made." },
      { kind: "altered", original: "Small business owners say", revised: "Some small business owners say", note: "Adding \"some\" narrows the claim slightly; the original didn't specify how many." }
    ]
  }
};

const SAMPLE = "Council Rams Through Reckless Bike Lane Scheme Over Furious Residents' Objections\n\nMILLBROOK \u2014 In a stunning late-night vote Tuesday, the Millbrook City Council rammed through a controversial plan to rip out 140 parking spaces along Main Street and replace them with protected bike lanes, ignoring a flood of opposition from longtime business owners.\n\nThe 4-3 vote came after more than three hours of heated public comment. Councilmember Dana Ortiz, the plan's chief architect, claimed the lanes would make the corridor \"safer for everyone, including drivers.\"\n\nSmall business owners say the move could be devastating. \"We've been here 31 years,\" said Frank Hale, who owns Hale's Hardware. \"If customers can't park, they'll just go to the big-box stores on the highway.\"\n\nThe city's own traffic study found that 62 percent of Main Street shoppers arrive on foot, by bike, or by bus, a figure that supporters predictably seized on. But the study was conducted over just two weeks in the spring, when foot traffic is typically higher.\n\nSupporters of the plan, many of them young professionals who recently moved to the area, packed the chamber wearing matching green shirts. Critics, by contrast, raised legitimate concerns about deliveries and access for elderly residents.\n\nThe project is expected to cost $2.3 million, most of it covered by a state transportation grant. Construction is scheduled to begin in March and last roughly five months \u2014 a painful stretch for merchants already struggling to survive.\n\nOrtiz insisted the city would work with businesses during construction. Whether residents will believe her remains to be seen.";
/* Unspun shared core: data, analysis flow, highlighting, diff, hash router. */
const TYPES = {
  emotional_language:{label:"Emotional language", short:"Emotional", c:"#d9603f", blurb:"Words picked to make you feel fear, anger or pity."},
  loaded_term:{label:"Loaded term", short:"Loaded", c:"#c48a00", blurb:"A word with a strong charge where a plain one exists."},
  subjective_claim:{label:"Opinion as fact", short:"Opinion", c:"#7a5bd0", blurb:"The writer's judgment stated as if it were reporting."},
  political_framing:{label:"Political framing", short:"Framing", c:"#2f6fc4", blurb:"Wording that assumes one side's view of an issue."},
  sensationalism:{label:"Sensationalism", short:"Drama", c:"#c93636", blurb:"Exaggeration beyond what the facts show."},
  selective_emphasis:{label:"Selective emphasis", short:"Selective", c:"#13897f", blurb:"One side described in detail, the other left thin."},
  unequal_attribution:{label:"Unequal attribution", short:"Attribution", c:"#5b8a2b", blurb:"One side 'says', the other 'claims'."},
  headline:{label:"Headline framing", short:"Headline", c:"#4d5b6a", blurb:"A headline that judges before the story explains."}
};
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const DEMO_ONLY = !!window.UNSPUN_DEMO_ONLY;

const store = { article:"", analysis:null, rewrite:null, check:null, step:null, error:"" };
function loadSample(){ Object.assign(store, { preset:"millbrook", article:SAMPLE, analysis:DEMO.analyze, rewrite:DEMO.rewrite, check:DEMO.check, step:"done", error:"" }); }
if (DEMO_ONLY) loadSample();

async function post(path, body){
  if (DEMO_ONLY) { await new Promise((r) => setTimeout(r, 700)); return DEMO[path]; }
  const r = await fetch("/api/" + path, { method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify(body) });
  let data; try { data = await r.json(); } catch { throw new Error("The server returned an unexpected response."); }
  if (!r.ok) throw new Error(data.error || "Request failed.");
  return data;
}
/* Runs detect → rewrite → check. onUpdate is called after every change. */
async function runAnalysis(article, onUpdate){
  article = article.trim();
  if (article.length < 200) throw new Error("Paste a full article, at least a few paragraphs.");
  if (DEMO_ONLY && article !== SAMPLE.trim()) throw new Error("This preview runs on the sample article only. Choose “Use the sample”.");
  Object.assign(store, { article, analysis:null, rewrite:null, check:null, error:"" });
  try {
    store.step = "analyze"; onUpdate();
    store.analysis = await post("analyze", { article });
    store.step = "rewrite"; onUpdate();
    store.rewrite = await post("rewrite", { article, flags: store.analysis.flags });
    store.step = "check"; onUpdate();
    store.check = await post("check", { article, revised: neutralText() });
    store.step = "done"; onUpdate();
  } catch (e) { store.error = e.message; onUpdate(); throw e; }
}
const neutralText = () => store.rewrite ? (store.rewrite.headline ? store.rewrite.headline + "\n\n" : "") + store.rewrite.body : "";
const flags = () => (store.analysis && store.analysis.flags) || [];
function counts(){ const c = {}; flags().forEach((f) => c[f.type] = (c[f.type] || 0) + 1); return Object.keys(TYPES).filter((t) => c[t]).sort((a, b) => c[b] - c[a]).map((t) => ({ t, n:c[t] })); }

function splitHead(text){
  const nl = text.indexOf("\n");
  if (nl > 0 && nl < 200) return { head:text.slice(0, nl).trim(), body:text.slice(nl).replace(/^\s+/, "") };
  return { head:"", body:text };
}
function markRanges(text, fl){
  const taken = [];
  fl.forEach((f, i) => { let from = 0, at;
    while ((at = text.indexOf(f.quote, from)) !== -1) { const end = at + f.quote.length;
      if (!taken.some((r) => at < r.end && end > r.start)) { taken.push({ start:at, end, i }); return; } from = at + 1; } });
  return taken.sort((a, b) => a.start - b.start);
}
/* Returns {head, paras[]} as HTML strings with <mark data-i> around flagged quotes. */
function marked(text, fl){
  const html = (s, offset) => {
    const rs = markRanges(text, fl).filter((r) => r.start >= offset && r.end <= offset + s.length);
    let out = "", pos = 0;
    rs.forEach((r) => { const f = fl[r.i];
      out += esc(s.slice(pos, r.start - offset)) + `<mark data-i="${r.i}" style="--c:${TYPES[f.type]?.c || "#888"}">${esc(s.slice(r.start - offset, r.end - offset))}</mark>`;
      pos = r.end - offset; });
    return out + esc(s.slice(pos));
  };
  const out = { head:"", paras:[] };
  const re = /[^\n]+(?:\n(?!\s*\n)[^\n]+)*/g; let m, first = true;
  while ((m = re.exec(text))) {
    const isHead = first && m[0].length < 200 && fl !== null && splitHead(text).head;
    if (isHead) out.head = html(m[0], m.index); else out.paras.push(html(m[0], m.index));
    first = false;
  }
  return out;
}
const plain = (text) => marked(text, []);

/* Word diff grouped into phrases. Returns HTML with <del>/<ins>; paragraphs as \n\n. */
function diffHTML(a, b){
  const A = a.match(/\S+|\s+/g) || [], B = b.match(/\S+|\s+/g) || [];
  const n = A.length, m = B.length;
  if (n * m > 16e6) return "<p>Too long for a word-by-word view.</p>";
  const W = m + 1, dp = new Uint16Array((n + 1) * W);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    dp[i * W + j] = A[i] === B[j] ? dp[(i + 1) * W + j + 1] + 1 : Math.max(dp[(i + 1) * W + j], dp[i * W + j + 1]);
  const parts = []; let i = 0, j = 0;
  const push = (t, s) => { const l = parts[parts.length - 1]; if (l && l.t === t) l.s += s; else parts.push({ t, s }); };
  while (i < n && j < m) { if (A[i] === B[j]) { push("=", A[i]); i++; j++; } else if (dp[(i + 1) * W + j] >= dp[i * W + j + 1]) push("-", A[i++]); else push("+", B[j++]); }
  while (i < n) push("-", A[i++]); while (j < m) push("+", B[j++]);
  const small = (s) => !s.includes("\n") && s.trim().split(/\s+/).length <= 2 && s.trim().length <= 8;
  let out = "", k = 0;
  while (k < parts.length) {
    if (parts[k].t === "=") { out += esc(parts[k].s); k++; continue; }
    let end = k;
    for (let x = k; x < parts.length; x++) { if (parts[x].t !== "=") end = x; else if (!small(parts[x].s)) break; }
    let del = "", ins = "";
    for (let x = k; x <= end; x++) { if (parts[x].t !== "+") del += parts[x].s; if (parts[x].t !== "-") ins += parts[x].s; }
    const lead = (ins || del).match(/^\s*/)[0], trail = (ins.trim() ? ins : del).match(/\s*$/)[0];
    del = del.trim(); ins = ins.trim();
    out += esc(lead) + (del ? `<del>${esc(del)}</del>` : "") + (del && ins ? " " : "") + (ins ? `<ins>${esc(ins)}</ins>` : "") + esc(trail);
    k = end + 1;
  }
  return out.split(/\n\s*\n/).map((p) => `<p>${p.trim()}</p>`).join("");
}
const CHECK_LABEL = { preserved:"Facts preserved", minor_issues:"Minor issues to review", major_issues:"Facts may have changed" };
const ISSUE_LABEL = { omitted:"Left out", altered:"Meaning changed", added:"Added", certainty_changed:"Certainty changed", quote_changed:"Quote changed" };


const today = new Date().toLocaleDateString("en-US", { weekday:"long", month:"long", day:"numeric", year:"numeric" });

/* Paragraph-level annotation: numbers flags in reading order and groups them by paragraph. */
function annotate(text, fl){
  const ranges = markRanges(text, fl); const num = {}; ranges.forEach((r, k) => num[r.i] = k + 1);
  const blocks = []; const re = /[^\n]+(?:\n(?!\s*\n)[^\n]+)*/g; let m;
  while ((m = re.exec(text))) {
    const s = m[0], off = m.index, rs = ranges.filter((r) => r.start >= off && r.end <= off + s.length);
    let html = "", pos = 0;
    rs.forEach((r) => { html += esc(s.slice(pos, r.start - off)) + `<mark data-i="${r.i}" style="--c:${TYPES[fl[r.i].type].c}">${esc(s.slice(r.start - off, r.end - off))}<sup>${num[r.i]}</sup></mark>`; pos = r.end - off; });
    blocks.push({ html: html + esc(s.slice(pos)), notes: rs.map((r) => ({ i:r.i, n:num[r.i], f:fl[r.i] })) });
  }
  const hasHead = blocks.length && splitHead(text).head;
  return { head: hasHead ? blocks[0] : null, paras: hasHead ? blocks.slice(1) : blocks };
}
/* Hand-made copy-edit segments for hero demos: strings stay, [old,new] pairs get struck and replaced. */
const EDITS = {
  millbrook:["Council ",["Rams Through","Approves"]," ",["Reckless Bike Lane Scheme","Bike Lane Plan"]," ",["Over Furious Residents' Objections","in 4-3 Vote"]],
  layoffs:[["Heartless ",""],"Vexa ",["Axes","Cuts"]," 4,000 ",["Workers","Jobs"]," ",["Days","a Week"]," After Record ",["Profits","Profit"]],
  migraine:[["Miracle Pill Could End Migraines Forever, Scientists Say","Early Trial Shows Migraine Drug Cut Attacks for Some Patients"]],
  heat:[["Hellish Heat Wave Turns City Into a Furnace","Delmar Hits 109 Degrees"]," ",["as Officials Scramble","Under Extended Heat Warning"]],
  rent:[["Greedy Landlords Gouge Tenants Again as Rents Explode","Riverton Rents Rise 9% for Third Straight Year"]],
  permits:[["Power-Hungry Bureaucrats Slap Small Businesses With Crushing New Permit Rules","Harlow County Moves to Yearly Business Permits"]]
};

/* Preset stories for the landing page. SAMPLE CONTENT: fictional places, people and companies.
   In production these come from a daily job that analyzes real top headlines. */
const PRESETS = [
{ id:"rent", topic:"Housing", outlet:"Sample metro daily", when:"Mon",
  article:`Greedy Landlords Gouge Tenants Again as Rents Explode

RIVERTON — Greedy landlords hiked rents across Riverton for the third straight year, squeezing already desperate families out of neighborhoods they have called home for decades.

The average rent for a two-bedroom apartment rose 9 percent to $2,180 a month, according to a report released Monday by the county housing office. Property owners blamed higher insurance and tax bills, a convenient excuse tenant advocates dismissed out of hand.

"People are choosing between rent and groceries," said Lena Ortiz of the Riverton Tenants Union. A spokesperson for the Riverton Apartment Association said owners' costs rose 12 percent last year.`,
  analysis:{ summary:"Average two-bedroom rent in Riverton rose 9% to $2,180, per a county report. Owners cite higher costs; tenant advocates say families are being pushed out.", overall:"The facts and both sides' statements are present, but the author's verbs and adjectives side with tenants and treat the owners' explanation as an excuse before the reader sees their numbers.",
    flags:[
      {quote:"Greedy Landlords Gouge Tenants Again as Rents Explode", type:"headline", severity:"high", explanation:"\"Greedy\", \"gouge\" and \"explode\" deliver a verdict; the body reports a 9% increase.", suggestion:"Riverton Rents Rise 9% for Third Straight Year"},
      {quote:"Greedy landlords hiked", type:"loaded_term", severity:"high", explanation:"Labels a whole group with a character judgment in the opening words.", suggestion:"Landlords raised"},
      {quote:"squeezing already desperate families out of neighborhoods", type:"emotional_language", severity:"medium", explanation:"\"Desperate\" and \"squeezing\" add emotion; the article cites no displacement figures.", suggestion:"which tenant advocates say is pushing families out of neighborhoods"},
      {quote:"a convenient excuse tenant advocates dismissed out of hand", type:"unequal_attribution", severity:"medium", explanation:"Calls one side's explanation an excuse while the other side's claims are stated plainly.", suggestion:"an explanation tenant advocates disputed"}]},
  rewrite:{ headline:"Riverton Rents Rise 9% for Third Straight Year", body:`RIVERTON — Landlords raised rents across Riverton for the third straight year, which tenant advocates say is pushing families out of neighborhoods they have lived in for decades.

The average rent for a two-bedroom apartment rose 9 percent to $2,180 a month, according to a report released Monday by the county housing office. Property owners cited higher insurance and tax bills, an explanation tenant advocates disputed.

"People are choosing between rent and groceries," said Lena Ortiz of the Riverton Tenants Union. A spokesperson for the Riverton Apartment Association said owners' costs rose 12 percent last year.` },
  check:{ verdict:"preserved", summary:"All figures, names and quotes were kept.", issues:[] } },

{ id:"permits", topic:"Business", outlet:"Sample business weekly", when:"Tue",
  article:`Power-Hungry Bureaucrats Slap Small Businesses With Crushing New Permit Rules

HARLOW COUNTY — Unelected county bureaucrats unleashed a crushing new permit regime Tuesday that small business owners warn will strangle Main Street.

Under the rules approved by the county planning department, restaurants and shops must renew operating permits every year instead of every three years. The annual fee rises from $150 to $240. Officials claimed the change will speed up safety inspections.

"It's one more thing on a very long list," said bakery owner Tom Reyes. The department said 31 percent of businesses inspected last year had at least one fire-code violation.`,
  analysis:{ summary:"Harlow County will require businesses to renew permits yearly instead of every three years, with fees rising from $150 to $240. Officials say it speeds inspections.", overall:"The rule change and both sides are reported, but the writing frames officials as villains and treats their stated reason with doubt.",
    flags:[
      {quote:"Power-Hungry Bureaucrats Slap Small Businesses With Crushing New Permit Rules", type:"headline", severity:"high", explanation:"\"Power-hungry\", \"slap\" and \"crushing\" judge the policy in the headline.", suggestion:"Harlow County Moves to Yearly Business Permits"},
      {quote:"Unelected county bureaucrats unleashed a crushing new permit regime", type:"loaded_term", severity:"high", explanation:"\"Bureaucrats\", \"unleashed\" and \"regime\" cast a routine rule change as an attack.", suggestion:"The county planning department approved new permit rules"},
      {quote:"will strangle Main Street", type:"sensationalism", severity:"medium", explanation:"A dramatic prediction presented without figures.", suggestion:"will add costs"},
      {quote:"Officials claimed", type:"unequal_attribution", severity:"medium", explanation:"\"Claimed\" signals doubt about officials; the business owner simply \"said\".", suggestion:"Officials said"}]},
  rewrite:{ headline:"Harlow County Moves to Yearly Business Permits", body:`HARLOW COUNTY — The county planning department approved new permit rules Tuesday that small business owners warn will add costs.

Under the rules, restaurants and shops must renew operating permits every year instead of every three years. The annual fee rises from $150 to $240. Officials said the change will speed up safety inspections.

"It's one more thing on a very long list," said bakery owner Tom Reyes. The department said 31 percent of businesses inspected last year had at least one fire-code violation.` },
  check:{ verdict:"minor_issues", summary:"Figures and quotes were kept. One detail was dropped.", issues:[{kind:"omitted", original:"Unelected", revised:"", note:"The original noted the officials are not elected; the rewrite dropped that fact along with the loaded wording."}] } },

{ id:"layoffs", topic:"Technology", outlet:"Sample tech site", when:"Wed",
  article:`Heartless Vexa Axes 4,000 Workers Days After Record Profits

SAN JOSE — In a stunning betrayal, Vexa Systems brutally axed 4,000 employees Wednesday, just days after bragging about record quarterly profits.

The cuts amount to about 6 percent of the company's workforce. Vexa reported $3.1 billion in profit last week, up 22 percent from a year earlier. In a memo, chief executive Dana Holt said the company is "shifting investment toward AI infrastructure."

Laid-off workers will receive 16 weeks of severance, the memo said. Analysts at two firms said the cuts were expected.`,
  analysis:{ summary:"Vexa Systems cut 4,000 jobs (about 6% of staff) a week after reporting $3.1 billion in quarterly profit; the CEO cited a shift toward AI investment.", overall:"The core facts are clear and sourced, but emotionally loaded verbs and a moral judgment in the first line tell readers how to feel before the details arrive.",
    flags:[
      {quote:"Heartless Vexa Axes 4,000 Workers", type:"headline", severity:"high", explanation:"\"Heartless\" is a moral judgment; \"axes\" adds violence to a layoff.", suggestion:"Vexa Cuts 4,000 Jobs"},
      {quote:"In a stunning betrayal", type:"emotional_language", severity:"high", explanation:"Frames the layoffs as a betrayal, which is the writer's opinion.", suggestion:""},
      {quote:"brutally axed", type:"sensationalism", severity:"medium", explanation:"\"Brutally\" adds drama the reporting doesn't describe.", suggestion:"laid off"},
      {quote:"bragging about", type:"loaded_term", severity:"medium", explanation:"\"Bragging\" mocks a routine earnings report.", suggestion:"reporting"}]},
  rewrite:{ headline:"Vexa Cuts 4,000 Jobs a Week After Record Profit", body:`SAN JOSE — Vexa Systems laid off 4,000 employees Wednesday, days after reporting record quarterly profits.

The cuts amount to about 6 percent of the company's workforce. Vexa reported $3.1 billion in profit last week, up 22 percent from a year earlier. In a memo, chief executive Dana Holt said the company is "shifting investment toward AI infrastructure."

Laid-off workers will receive 16 weeks of severance, the memo said. Analysts at two firms said the cuts were expected.` },
  check:{ verdict:"preserved", summary:"All figures, names and the quote were kept.", issues:[] } },

{ id:"migraine", topic:"Health", outlet:"Sample lifestyle site", when:"Thu",
  article:`Miracle Pill Could End Migraines Forever, Scientists Say

A revolutionary new pill could finally free millions of sufferers from the agony of migraines for good, according to a small study published Thursday.

In the trial of 220 adults, 41 percent of those taking the drug reported at least half as many migraine days after 12 weeks, compared with 23 percent of those given a placebo. The study was funded by the drug's maker, Calder Pharma.

Researchers said larger trials are needed before the drug can be approved. "This is promising, but it's early," said Dr. Amara Singh, the study's lead author.`,
  analysis:{ summary:"In a 220-person trial funded by its maker, 41% of patients on a new migraine drug halved their migraine days vs 23% on placebo. Researchers say larger trials are needed.", overall:"The body is careful and includes the funding source and the researchers' caution, but the headline and opening promise far more than a small early trial shows.",
    flags:[
      {quote:"Miracle Pill Could End Migraines Forever", type:"headline", severity:"high", explanation:"\"Miracle\" and \"forever\" overstate a trial where most patients did not halve their migraines.", suggestion:"Early Trial Shows Migraine Drug Cut Attacks for Some Patients"},
      {quote:"revolutionary new pill could finally free millions of sufferers from the agony of migraines for good", type:"sensationalism", severity:"high", explanation:"Promises a cure the study does not claim; the lead author calls it early.", suggestion:"new pill reduced migraine days for some patients"}]},
  rewrite:{ headline:"Early Trial Shows Migraine Drug Cut Attacks for Some Patients", body:`A new pill reduced migraine days for some patients, according to a small study published Thursday.

In the trial of 220 adults, 41 percent of those taking the drug reported at least half as many migraine days after 12 weeks, compared with 23 percent of those given a placebo. The study was funded by the drug's maker, Calder Pharma.

Researchers said larger trials are needed before the drug can be approved. "This is promising, but it's early," said Dr. Amara Singh, the study's lead author.` },
  check:{ verdict:"preserved", summary:"All figures, the funding source and the quote were kept.", issues:[] } },

{ id:"heat", topic:"Weather", outlet:"Sample local TV site", when:"Fri",
  article:`Hellish Heat Wave Turns City Into a Furnace as Officials Scramble

DELMAR — A hellish heat wave turned Delmar into a furnace Friday, with temperatures hitting 109 degrees as clueless city officials scrambled to respond.

The National Weather Service extended an excessive heat warning through Sunday. The city opened 14 cooling centers, up from six on Thursday, and extended library hours.

Hospitals reported 37 heat-related emergency visits since Wednesday, according to the county health department. "We're adding centers as fast as we can staff them," said Mayor Rosa Kline.`,
  analysis:{ summary:"Delmar hit 109°F Friday under a heat warning through Sunday; the city expanded cooling centers from 6 to 14, and hospitals reported 37 heat-related visits.", overall:"The figures are solid and well sourced. The slant is mostly in the opening imagery and one unsupported jab at city officials.",
    flags:[
      {quote:"Hellish Heat Wave Turns City Into a Furnace", type:"headline", severity:"medium", explanation:"Vivid, but \"hellish\" and \"furnace\" are drama rather than information.", suggestion:"Delmar Hits 109 Degrees Under Extended Heat Warning"},
      {quote:"clueless city officials scrambled", type:"subjective_claim", severity:"high", explanation:"\"Clueless\" is an insult with no reporting behind it; the article then shows the city more than doubling cooling centers.", suggestion:"city officials expanded services"}]},
  rewrite:{ headline:"Delmar Hits 109 Degrees Under Extended Heat Warning", body:`DELMAR — Temperatures in Delmar reached 109 degrees Friday during a heat wave, as city officials expanded services.

The National Weather Service extended an excessive heat warning through Sunday. The city opened 14 cooling centers, up from six on Thursday, and extended library hours.

Hospitals reported 37 heat-related emergency visits since Wednesday, according to the county health department. "We're adding centers as fast as we can staff them," said Mayor Rosa Kline.` },
  check:{ verdict:"preserved", summary:"All figures, sources and the quote were kept.", issues:[] } }
];
PRESETS.unshift({ id:"millbrook", topic:"Local politics", outlet:"Sample city paper", when:"Thu", article:SAMPLE, analysis:DEMO.analyze, rewrite:DEMO.rewrite, check:DEMO.check });
function loadPreset(id){ const p = PRESETS.find((x) => x.id === id) || PRESETS[0]; Object.assign(store, { article:p.article, analysis:p.analysis, rewrite:p.rewrite, check:p.check, step:"done", error:"", preset:p.id }); }
const presetHead = (p) => splitHead(p.article).head;

/* Which side a daily story comes from: "a" = Democratic offices, "c" = Republican offices and the White House. */
const SIDE = { a:{ name:"Democratic side", c:"var(--d)" }, c:{ name:"Republican side", c:"var(--r)" } };
const sideOf = (p) => p.side || (/\((D|I)-|Democrat/i.test(p.outlet || "") ? "a" : /\(R-|Republican|White House|Speaker/i.test(p.outlet || "") ? "c" : "");
/* Spin level: share of the text's words that were flagged, on a 1–5 scale. */
function spinLevel(article, fl){
  const words = (article.match(/\S+/g) || []).length || 1;
  const flagged = fl.reduce((n, f) => n + (f.quote.match(/\S+/g) || []).length, 0);
  const pct = flagged / words;
  const level = pct < .05 ? 1 : pct < .1 ? 2 : pct < .18 ? 3 : pct < .28 ? 4 : 5;
  return { pct, level, words, label:["", "Low", "Mild", "Medium", "High", "Very high"][level] };
}
const meterHTML = (lvl) => `<span class="meter" aria-hidden="true">${[1,2,3,4,5].map((i) => `<i class="${i <= lvl ? "f" : ""}"></i>`).join("")}</span>`;
