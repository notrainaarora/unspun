// Vercel runs this every night (see vercel.json) to start the "Daily stories" update on GitHub.
// GitHub's own scheduler often starts jobs hours late or skips them; Vercel's runs on time.
// It only asks GitHub to start the update. The update stops right away if today's stories already exist,
// so calling this more than once a day does no harm.
export default async function nightly(req, res) {
  const token = process.env.GH_DISPATCH_TOKEN;
  if (!token) return res.status(500).json({ error: "GH_DISPATCH_TOKEN is not set in Vercel." });
  const r = await fetch("https://api.github.com/repos/notrainaarora/unspun/actions/workflows/daily.yml/dispatches", {
    method: "POST",
    headers: {
      authorization: "Bearer " + token,
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      "user-agent": "unspun-nightly",
      "content-type": "application/json",
    },
    body: JSON.stringify({ ref: "main", inputs: { nightly: "true" } }),
  });
  if (r.status === 204) return res.status(200).json({ started: true, at: new Date().toISOString() });
  const detail = (await r.text()).slice(0, 300);
  console.error("GitHub refused to start the update:", r.status, detail);
  return res.status(502).json({ started: false, github_status: r.status, detail });
}
