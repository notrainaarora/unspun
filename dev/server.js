// Local dev server: serves public/ and routes /api/* to the same handlers Vercel runs.
// Usage:  GEMINI_API_KEY=... node dev/server.js   →  http://localhost:3000
// Demo (no key): open http://localhost:3000/?demo
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const handlers = {
  analyze: (await import("../api/analyze.js")).default,
  rewrite: (await import("../api/rewrite.js")).default,
  check: (await import("../api/check.js")).default,
};
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png" };

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  const m = url.pathname.match(/^\/api\/(\w+)$/);
  if (m && handlers[m[1]]) {
    let body = ""; for await (const c of req) body += c;
    req.body = body ? JSON.parse(body) : {};
    res.status = (s) => { res.statusCode = s; return res; };
    res.json = (o) => { res.setHeader("content-type", "application/json"); res.end(JSON.stringify(o)); };
    return handlers[m[1]](req, res);
  }
  let file = url.pathname === "/" ? "/index.html" : url.pathname;
  let full = path.join(root, "public", file);
  if (!full.startsWith(root) || !fs.existsSync(full)) { res.statusCode = 404; return res.end("Not found"); }
  let data = fs.readFileSync(full);
  if (file === "/index.html" && url.searchParams.has("demo")) {
    data = data.toString().replace("<!--DEMO-->", "<script>window.UNSPUN_DEMO_ONLY = true;</script>");
  }
  res.setHeader("content-type", types[path.extname(full)] || "application/octet-stream");
  res.end(data);
}).listen(process.env.PORT || 3000, () => console.log("Unspun dev server on http://localhost:" + (process.env.PORT || 3000)));
