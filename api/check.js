// Step 3 — Fact-preservation check: compare the rewrite to the original.
import { callModel, handler } from "../lib/ai.js";

export const config = { maxDuration: 60 };

const schema = {
    type: "object",
    properties: {
      verdict: { type: "string", enum: ["preserved", "minor_issues", "major_issues"] },
      summary: { type: "string", description: "One sentence for the reader." },
      issues: {
        type: "array",
        items: {
          type: "object",
          properties: {
            kind: { type: "string", enum: ["omitted", "altered", "added", "certainty_changed", "quote_changed"] },
            original: { type: "string", description: "The relevant original text (or empty for 'added')." },
            revised: { type: "string", description: "The relevant revised text (or empty for 'omitted')." },
            note: { type: "string", description: "One sentence explaining the problem." },
          },
          required: ["kind", "original", "revised", "note"],
        },
      },
    },
    required: ["verdict", "summary", "issues"],
  };

export default handler(async ({ article, revised }) => {
  if (!revised || String(revised).length < 50) {
    throw Object.assign(new Error("Missing revised article."), { status: 400 });
  }
  const r = await callModel({
    system: "You are a meticulous fact-preservation auditor. You compare an original news article to a neutral-language rewrite. Changes in tone and word choice are EXPECTED and are not issues. Report only substantive problems: a fact, number, name, date, event, source, or opposing view that was dropped; a claim whose meaning changed; anything added that the original didn't say; hedging/attribution that was strengthened or weakened (e.g. 'alleged' became fact); or a direct quote that was altered. Be precise and don't pad the list.",
    schema,
    user: `<original>
${article}
</original>

<rewrite>
${revised}
</rewrite>`,
  });
  return { verdict: ["preserved","minor_issues","major_issues"].includes(r.verdict) ? r.verdict : "minor_issues", summary: r.summary || "", issues: Array.isArray(r.issues) ? r.issues : [] };
});
