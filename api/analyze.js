// Step 1 — Detect and explain potential bias. No rewriting happens here.
import { callModel, handler, PRINCIPLES } from "../lib/ai.js";

export const config = { maxDuration: 60 };

const TYPES = [
  "emotional_language",
  "loaded_term",
  "subjective_claim",
  "political_framing",
  "sensationalism",
  "selective_emphasis",
  "unequal_attribution",
  "headline",
];

const schema = {
    type: "object",
    properties: {
      headline: { type: "string", description: "The article's headline, copied exactly, or empty if none." },
      summary: { type: "string", description: "Two neutral sentences describing what the article reports." },
      overall: { type: "string", description: "2-4 sentences describing the article's overall framing and tone, evenhanded and specific. Mention what it does well too." },
      flags: {
        type: "array",
        description: "Each potentially biased passage. Usually 3-20 items; zero is fine for a neutral article.",
        items: {
          type: "object",
          properties: {
            quote: { type: "string", description: "The EXACT text from the article (copied character for character, short as possible: a word or phrase, at most one sentence)." },
            type: { type: "string", enum: TYPES },
            explanation: { type: "string", description: "One or two plain-English sentences a high schooler understands: why this wording could shape the reader's view." },
            suggestion: { type: "string", description: "A neutral replacement for the quoted text, or empty if it should be removed or the issue is about what's missing." },
            severity: { type: "string", enum: ["low", "medium", "high"] },
          },
          required: ["quote", "type", "explanation", "suggestion", "severity"],
        },
      },
    },
    required: ["headline", "summary", "overall", "flags"],
  };

export default handler(async ({ article }) => {
  const result = await callModel({
    system: PRINCIPLES,
    schema,
    user: `Analyze this article for potential bias. Identify specific passages only; do not rewrite the article.

Bias types:
- emotional_language: words chosen to provoke feelings (fear, outrage, pity)
- loaded_term: words with strong positive/negative connotations where a neutral term exists
- subjective_claim: the author's opinion or interpretation stated as fact
- political_framing: wording that presumes one ideological interpretation
- sensationalism: exaggeration or drama beyond what the facts show
- selective_emphasis: important context or a side noticeably missing or buried (quote the passage where it shows)
- unequal_attribution: one side's claims stated as fact while the other's are hedged or doubted
- headline: the headline frames the story in a way the body doesn't support

<article>
${article}
</article>`,
  });

  // Keep only flags whose quote really appears in the article, so highlights are trustworthy.
  result.flags = (Array.isArray(result.flags) ? result.flags : []).filter((f) => f && f.quote && TYPES.includes(f.type) && article.includes(f.quote));
  result.summary = result.summary || ""; result.overall = result.overall || "";
  return result;
});
