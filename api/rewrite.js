// Step 2 — Rewrite in neutral language, guided by the flags from step 1.
import { callModel, handler, PRINCIPLES } from "../lib/ai.js";

export const config = { maxDuration: 60 };

const schema = {
    type: "object",
    properties: {
      headline: { type: "string", description: "A neutral headline (empty if the original had none)." },
      body: { type: "string", description: "The full rewritten article body. Paragraphs separated by a blank line. Do not repeat the headline." },
    },
    required: ["headline", "body"],
  };

export default handler(async ({ article, flags }) => {
  const flagList = Array.isArray(flags) && flags.length
    ? flags.map((f, i) => `${i + 1}. "${f.quote}" (${f.type}) — ${f.explanation}${f.suggestion ? ` Suggested: "${f.suggestion}"` : ""}`).join("\n")
    : "(none flagged)";

  const r = await callModel({
    system: PRINCIPLES,
    schema,
    maxTokens: 12000,
    user: `Rewrite the article below in neutral, straightforward language.

Rules:
- Keep every fact, number, date, name, source, and event. Keep the same order and roughly the same length.
- Keep all direct quotations word for word, with their attribution.
- Keep all hedges and attribution ("alleged", "according to", "critics say").
- Keep legitimate criticism and opposing views; neutralize only the author's own wording.
- Replace loaded, emotional, or sensational wording with plain descriptive words.
- Turn the author's unattributed opinions into either attributed statements or plain descriptions; drop pure editorializing that carries no fact.
- Add nothing: no new facts, context, or sources, even if you know them.

Passages flagged in the analysis step (use as guidance; you may also fix similar wording):
${flagList}

<article>
${article}
</article>`,
  });
  if (!r.body) throw Object.assign(new Error("The AI returned an empty rewrite. Please try again."), { status: 502 });
  return { headline: r.headline || "", body: r.body };
});
