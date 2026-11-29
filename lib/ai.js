// Shared helpers for calling the Google Gemini API (free tier) from Vercel serverless functions.
// The key lives only in the GEMINI_API_KEY environment variable on Vercel.

import https from "node:https";

export const MAX_ARTICLE_CHARS = 30000;
// Tried in order. If the first model's free daily quota is used up, the next one is tried.
const MODELS = (process.env.GEMINI_MODELS || "gemini-3.5-flash,gemini-3.5-flash-lite").split(",").map((s) => s.trim()).filter(Boolean);
const ENDPOINT = (m) => "https://generativelanguage.googleapis.com/v1beta/models/" + m + ":generateContent";

// Gemini's free tier may not be offered to users in the EEA, UK or Switzerland.
const BLOCKED = new Set("AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO GB CH".split(" "));

const hits = new Map(); // best-effort per-visitor rate limit (per server instance)
function rateLimited(req) {
  const ip = String(req.headers["x-forwarded-for"] || "unknown").split(",")[0].trim();
  const now = Date.now(), recent = (hits.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  recent.push(now); hits.set(ip, recent);
  return recent.length > 15; // 15 requests = 5 articles per 10 minutes
}

export const PRINCIPLES = [
  "You are the analysis engine of a media-literacy website. Your job is to help readers see HOW an article's language may shape their impression, without changing WHAT the article reports.",
  "",
  "Principles you must follow:",
  "- No political preference. Apply exactly the same standard whether the article leans left, right, or neither. Never label an article or outlet with a political side unless the text itself makes the framing explicit.",
  "- Context matters. Strong language is not automatically biased: a word like \"deadly\" for an event that killed people is accurate. Flag language only when it adds judgment, emotion, or certainty the reported facts don't support.",
  "- Direct quotations are the speaker's words, not the author's. Never alter quotes. Only flag a quote when the author's choice or framing of it is the issue.",
  "- Attribution and uncertainty are facts. \"Alleged\", \"according to\", \"critics say\", \"unconfirmed\" must be preserved exactly in meaning.",
  "- Never invent statistics, quotes, sources, or claims.",
  "- Be humble: these are potential bias indicators for the reader to consider, not verdicts.",
].join("\n");

// When Google says the model is overloaded (503/500) or the connection drops, wait and try again before giving up.
// The daily GitHub run can afford long waits; the website can't keep a visitor waiting.
const BUSY_WAITS = process.env.GITHUB_ACTIONS ? [15000, 40000, 90000] : [2000];
const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
const busy = (s) => s === 503 || s === 500 || s === 0;

const err = (status, message) => Object.assign(new Error(message), { status });

// Gemini's older "responseSchema" format wants upper-case type names.
function toGeminiSchema(s) {
  if (Array.isArray(s)) return s.map(toGeminiSchema);
  if (!s || typeof s !== "object") return s;
  const out = {};
  for (const [k, v] of Object.entries(s)) out[k] = k === "type" && typeof v === "string" ? v.toUpperCase() : toGeminiSchema(v);
  return out;
}

// Node's built-in fetch gives up when an answer takes more than 5 minutes to start ("fetch failed"),
// and big batches on a busy day can take longer. node:https lets us wait up to 10 minutes.
// A dropped connection comes back as status 0, which is retried like an overloaded model.
const WAIT_MS = 10 * 60 * 1000;
function request(model, body, key) {
  return new Promise((resolve) => {
    const data = JSON.stringify(body);
    const failed = (e) => resolve({ ok: false, status: 0, text: "connection problem: " + e.message });
    const req = https.request(ENDPOINT(model), {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key, "content-length": Buffer.byteLength(data) },
      timeout: WAIT_MS,
    }, (res) => {
      let text = "";
      res.setEncoding("utf8");
      res.on("data", (c) => { text += c; });
      res.on("end", () => resolve({ ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode, text }));
      res.on("error", failed);
    });
    req.on("timeout", () => req.destroy(new Error("no answer after " + WAIT_MS / 60000 + " minutes")));
    req.on("error", failed);
    req.end(data);
  });
}

// A 400 that complains about the output-format settings: try the next way of asking for JSON.
const formatProblem = (t) => /response_?format|response_?mime|response_?schema|response_?json|generation_?config|unknown name|cannot find field|invalid json payload/i.test(t);

export async function callModel({ system, user, schema, maxTokens = 8192 }) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw err(500, "Analysis isn't set up yet (missing API key).");

  const base = { maxOutputTokens: maxTokens, temperature: 0.2 };
  const withSchemaInPrompt = user + "\n\nRespond with only a JSON object that matches this JSON Schema:\n" + JSON.stringify(schema);
  // Several ways of asking for JSON, most widely supported first.
  const attempts = [
    { text: user, config: { ...base, responseMimeType: "application/json", responseSchema: toGeminiSchema(schema) } },
    { text: user, config: { ...base, responseMimeType: "application/json", responseJsonSchema: schema } },
    { text: user, config: { ...base, responseFormat: { text: { mimeType: "JSON", schema } } } },
    { text: withSchemaInPrompt, config: { ...base, responseMimeType: "application/json" } },
    { text: withSchemaInPrompt, config: { ...base } },
  ];

  let quotaHit = false, last = null;
  for (const model of MODELS) {
    for (const a of attempts) {
      let r, tries = 0;
      for (;;) {
        r = await request(model, {
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: a.text }] }],
          generationConfig: a.config,
        }, key);
        if (r.ok || !busy(r.status) || tries >= BUSY_WAITS.length) break;
        console.error("Gemini busy", model, r.status, "- trying again in", BUSY_WAITS[tries] / 1000, "seconds");
        await sleep(BUSY_WAITS[tries++]);
      }
      if (r.ok) {
        let data; try { data = JSON.parse(r.text); } catch { throw err(502, "The AI returned an unexpected response."); }
        let out = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("").trim();
        out = out.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
        try { return JSON.parse(out); } catch { console.error("Unreadable answer from", model, "| finish:", data.candidates?.[0]?.finishReason, "| length:", out.length, "| start:", out.slice(0, 200)); throw err(502, "The AI returned an unreadable answer. Please try again."); }
      }
      last = r;
      console.error("Gemini error", model, r.status, r.text.slice(0, 500));
      if (r.status === 400 && formatProblem(r.text)) continue; // try the next way of asking for JSON
      break; // any other error: move on to the next model (or stop)
    }
    if (last?.status === 429) { quotaHit = true; continue; }   // free quota used up on this model: try the next
    if (last?.status === 404) continue;                         // model not available: try the next
    if (busy(last?.status)) continue;                           // still overloaded after waiting: try the next model
    break;
  }
  if (quotaHit) throw err(429, "Today's free analyses are used up. They reset at midnight Pacific time. In the meantime, browse this week's stories.");
  if (last && (last.status === 401 || last.status === 403 || (last.status === 400 && /api key/i.test(last.text)))) throw err(503, "Analysis is temporarily unavailable. This week's stories still work.");
  throw err(502, "The AI service had a problem. Please try again in a minute.");
}

export function handler(work) {
  return async (req, res) => {
    if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
    const country = String(req.headers["x-vercel-ip-country"] || "").toUpperCase();
    if (BLOCKED.has(country)) return res.status(451).json({ error: "Sorry, pasting your own article isn't available in your region yet. This week's stories still work." });
    if (rateLimited(req)) return res.status(429).json({ error: "That's a lot of articles at once. Please wait a few minutes and try again." });
    try {
      const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
      const article = String(body.article || "").trim();
      if (article.length < (body.feed ? 40 : 200)) return res.status(400).json({ error: "Paste a full article, at least a few paragraphs." });
      if (article.length > MAX_ARTICLE_CHARS) return res.status(400).json({ error: "That article is too long (max " + MAX_ARTICLE_CHARS.toLocaleString() + " characters)." });
      res.status(200).json(await work({ ...body, article }));
    } catch (e) {
      res.status(e.status || 500).json({ error: e.message || "Something went wrong." });
    }
  };
}
