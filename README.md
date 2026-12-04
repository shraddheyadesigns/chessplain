# Chessplain on Netlify

Everything chess (engine, labels, reacting pieces, checkmate) runs in the visitor's browser.
Only two features need an AI: the Why bot's friendly explanations and reading a board photo.
On Netlify those go through `netlify/functions/ai.mjs`, which calls Google's Gemini API.

## Setup (once)
1. Get a free key: https://aistudio.google.com/apikey (sign in with Google → "Create API key").
   Don't add billing; on the free tier it can never charge you, it just pauses when the daily quota runs out.
2. In Netlify: your site → Site configuration → Environment variables → add
   `GEMINI_API_KEY` = your key. (Optional: `GEMINI_MODEL`, default `gemini-flash-latest`.)
3. Deploy again so the function picks up the key.
4. Check: open `https://YOUR-SITE.netlify.app/api/ai`. It should say `{"ok":true}`.

Without the key the site still works; explanations fall back to the engine's own facts and the photo
reader asks you to set the board up by hand.
