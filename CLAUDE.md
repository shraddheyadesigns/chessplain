# Chessplain

A friendly chess app. A cloud-shaped "Why bot" explains moves in short, plain, Gen Z-ish language.
Play a Stockfish bot, review any PGN move by move, see *why* a move works acted out on the board,
and scan a photo of a real board.

Visual and voice rules live in [DESIGN.md](DESIGN.md). Read it before touching UI or copy.
How moves are explained (the six layers, captures, brilliants, blunders, Simple vs Detailed, guardrails) lives in
[EXPLAIN.md](EXPLAIN.md). Read it before touching explanations or AI prompts. Log every change in [CHANGELOG.md](CHANGELOG.md). Feedback and the work queue live in [FEEDBACK.md](FEEDBACK.md); tick items off there as they ship.

## Stack

- **No framework, no build step, no npm.** Plain HTML + CSS + ES modules. Keep it that way unless asked.
- `index.html` holds **all** CSS and markup (desktop rules, then dark mode, then the `≤700px` phone block).
- `js/*.js` are native ES modules loaded straight by the browser.
- Chess engine: Stockfish 19 lite, WebAssembly, runs in a Web Worker in the browser (`engine/`).
- The only server code is one AI bridge function (Gemini), deployed on Vercel or Netlify.

## Run locally

Must be served over http (modules + worker). Double-clicking `index.html` won't work.

```bash
python -m http.server 8765    # then open http://localhost:8765
```

AI features stay off locally (no `/api/ai`); everything else works.

## File map

| Path | What |
|---|---|
| `index.html` | all CSS + markup |
| `js/app.js` | router, burger menu, home hero carousel + scenes, grain/dither generation |
| `js/core.js` | AI access (`sample` in claude.ai, else `/api/ai`), labels/badges, accuracy, mate maps, helpers |
| `js/pos.js` | chess rules (mirrors python-chess) |
| `js/review.js` | move classification (port of the original Python `engine.py`), threats, categories |
| `js/reviewui.js` | Analysis screen: bubble, move strip, game graph, summary |
| `js/play.js` | Play screen: setup wheels, bot levels + thoughts, coach mode, clocks, promotion, game over |
| `js/bars.js` | player bars (avatar, captured pieces, +N, clock) |
| `js/youbot.js` | "you" avatar (purple grainy hexagon) + two-player shape avatars |
| `js/why.js` | Explain why: cloud bubble (`cloudPath`), bot demo on the board, prompts |
| `js/board.js` | board renderer: arrows, marks, pins/forks, mate/stalemate visuals, flip, user arrows |
| `js/pieces.js` | grain-textured piece SVGs with faces and moods |
| `js/facts.js` | engine facts for the Why bot (its AI input and the no-AI fallback bullets) |
| `js/compare.js` | compares the played move with the better one (no extra engine time): the "why" in explanations |
| `js/teach.js` | the teaching layer: capture ledger, severity, certainty, difficulty, the lesson, Simple / Detailed |
| `js/fx.js` | board effects: train, grappling arrow, red carpet, slash, horse kick, promotion, lightning, impacts, pin tugs |
| `js/pixel.js` | pixel canvas for effects, plus the bolt, slash and sparks adapted from Sprite Fusion (MIT) |
| `js/scan.js` | photo → board (AI vision) + two-step manual fix-up |
| `js/uci.js` | Stockfish worker wrapper |
| `js/sound.js` | synthesized sounds + clips in `sounds/` (hiss, gallop, neigh) |
| `engine/` | Stockfish WASM + license (don't edit) |
| `data/` | opening book (`book.json`) and sample games |
| `api/ai.mjs` | **Vercel** adapter for the AI function (imports the Netlify one) |
| `netlify/functions/ai.mjs` | the AI function itself: Gemini bridge at `/api/ai` |
| `vercel.json`, `netlify.toml` | headers (wasm type, caching) for each host |
| `*.svg` at root | Shady's original piece / icon artwork |

## AI bridge

- The page calls `GET /api/ai` → `{ok:true}` switches AI features on. `POST /api/ai {prompt, images?, json?}` → `{text}` or `{json}`.
- Key lives only in the host's env vars: `GEMINI_API_KEY` (optional `GEMINI_MODEL`, default `gemini-flash-latest`). **Never put a key in the repo.**
- Limits: prompt ≤ 24,000 chars, ≤ 1 image (~5 MB), ~12 requests/min per visitor.
- Logic lives once, in `netlify/functions/ai.mjs`. `api/ai.mjs` only adapts it for Vercel. Change the Netlify file, not both.
- **The app must work without AI.** Explanations fall back to `facts.js`; scan falls back to setting the board by hand. Don't make any chess feature depend on the AI.

## Deploy

- **Vercel** (current): project imported from GitHub, preset "Other", no build command, root `./`. Every push to `main` redeploys. Check `https://<site>/api/ai` shows `{"ok":true}`.
- **Netlify** also works from the same repo (`netlify.toml`).

## Conventions

- Phones (`≤700px`) have their own layouts, not just shrunk desktop. Check both when changing UI.
- Respect `prefers-reduced-motion`: every animation needs an off switch.
- Light and dark themes: theme with `html[data-theme=dark]` and the CSS variables (`--bg`, `--ink`, `--soft`, …). Don't hardcode colours that should flip.
- Chess notation stays lowercase at sentence starts (`e5`, not `E5`).
- Label names/colours/icons come from one place (`LABEL_TEXT`, `labelIcon()`, `.L-*` classes). Reuse them, don't redefine.
- Engine work stays in the browser; don't add server calls for chess logic.
- `HANDOFF.md` is private working notes and is gitignored. Never commit it or quote it in public files.
