# Unspun (working title)

**This week, without the spin.** Paste any news article and Unspun:

1. **Highlights the spin**: emotional language, loaded terms, opinion stated as fact, political framing, sensationalism, selective emphasis, unequal attribution and headline framing. Every highlight points to the exact words, and tapping it explains why.
2. **Writes a clean copy** that keeps every fact, number, name, quote and hedge.
3. **Checks the facts were kept** with a separate pass that lists anything left out, changed or added.

The landing page shows this week's stories already unspun. For now these are **sample stories with fictional places and people**; the daily feed of real headlines is the next step.

## Pages

- **Cover** (`#home`): this week's stories, one link to paste your own
- **Paste** (`#analyze`)
- **Story** (`#report`): Highlighted / Clean copy / What changed, with notes in the margin
- **How it works** (`#method`)

## Project layout

```
public/index.html   the whole website (Sky design; HTML, CSS, JS in one file)
api/analyze.js      step 1: find and explain the spin
api/rewrite.js      step 2: clean copy
api/check.js        step 3: fact-preservation check
lib/ai.js           Gemini API call, guiding principles, limits, region rules
dev/server.js       local test server
```

No npm packages needed.

## AI: Google Gemini, free tier

- Uses `gemini-3.5-flash`, and automatically falls back to `gemini-3.5-flash-lite` when the first model's free daily quota is used up. Change with the `GEMINI_MODELS` environment variable (comma-separated).
- **Cost: $0.** The free tier has no billing. When the daily quota runs out, the paste box shows "Today's free analyses are used up. They reset at midnight Pacific time," and the week's stories keep working.
- **Account rules:** Google's Gemini API terms require the account holder to be **18 or older**, so the key must come from an adult's Google account. The terms also say the free tier may use submitted text to improve Google's products, so the site tells visitors not to paste anything private.
- **Region rule:** the free tier can't serve visitors in the EEA, UK or Switzerland, so pasting is turned off for them (using Vercel's visitor-country header). The week's stories still work for everyone.
- Each article uses 3 requests. A visitor is limited to 5 articles per 10 minutes.

## Deploy on Vercel

1. Push this folder to GitHub (`notrainaarora/unspun`).
2. In Vercel: **Add New → Project**, import the repo, keep the defaults (Framework: Other).
3. Create a key at **aistudio.google.com → Get API key** (adult's Google account, no billing needed).
4. In the Vercel project: **Settings → Environment Variables** → add `GEMINI_API_KEY`. Redeploy.

## Run locally

```
GEMINI_API_KEY=... node dev/server.js
```

Open http://localhost:3000. To click through with sample data and no key: http://localhost:3000/?demo

## Next steps

- **Daily headline feed:** a scheduled job pulls the day's top headlines, analyzes them, and updates the cover. For real outlets, store the neutral headline, a short neutral summary and a link to the original rather than republishing full articles.
- Paste a link or upload a PDF; compare several outlets covering the same story.
