# Changelog

Newest first. Dates are when the change was pushed to `main`.

## 2026-12-17: the AI helper rides out Gemini's busy spells

**Fixed**
- **"The AI helper hit a snag"** on explanations and follow-up questions. Gemini was sometimes answering "this model
  is experiencing high demand" (503), and the function passed that straight back. Now `/api/ai` tries the main model
  twice, then a lighter fallback model (`gemini-flash-lite-latest`, or a comma list in the `GEMINI_FALLBACK` env var).
  Quotas are per model, so the fallback also helps when the main model's daily quota (429) runs out.
- Gemini can also just hang when it's swamped (we saw calls take over a minute). Each try now has a time limit
  (16 s for the first), a hung main model goes straight to the fallback, and the whole request gives up after 45 s
  instead of leaving the bubble waiting forever. The response says which model answered (`x-ai-model` header).
- When Gemini is still busy after that, the page says so plainly ("Gemini is swamped right now…") instead of "hit a
  snag".
- A failed follow-up no longer leaves the bubble stuck on "Hmm… 🤔": it shows the earlier answer, or the engine's
  facts if there was none.

## 2026-12-16: the reach ripple (Beginner)

**Added**
- **Favicon** (`favicon.svg`): the cloud bot from the logo, with a soft blue outline so it shows on light and dark
  browser tabs.
- **Reach ripple** in games against the Beginner bot, for your moves and the bot's. Right after a piece lands, a
  ripple of dots (the same soft dots as the possible-move dots) runs out over every square it now attacks: a full dot
  in the middle of each square and smaller ones every quarter square between, so each line is a dotted trail: a pawn's two diagonals, a knight's or king's ring all at once, a bishop's,
  rook's or queen's lines until each meets a piece. An enemy piece it reaches gets a faint peachy-red square and only
  gets scared when the dots get there. Your own pieces in its way get a faint blue square (guarded). When the
  ripple touches the king, that's when the check lightning strikes, and his red check square waits for it too.
  (The first version lit whole squares in red; replaced by the dots before it was finished.)

## 2026-12-12: quieter knight kick

**Changed**
- The knight's kick no longer plays a gallop sound, and the neigh is half as loud.

## 2026-12-12: better explanations, knight kick, promotion, coach hints

**Added**
- **Knight captures: the horse kick.** The knight gallops up beside the piece, skids, turns
  its back, rears and kicks it to the tray with an impact frame and a neigh, then hops onto the square.
- **Promotion.** The pawn slides up, dither sparkles swirl in around it, an impact frame flashes white, gold and
  lilac, and the new piece pops out with happy eyes.
- **Coach hints while you play.** With the coach on, if you haven't moved after about 10 seconds the coach gives a
  gentle nudge ("Is there a trade that would help you here?") instead of the move, and the piece it means hops in
  place every 10 seconds. "Show me" draws the arrow. The old "Your best answer" reveal is gone.
- **Time per move** in the move lists (Play and Analysis), saved in the PGN as `[%emt]`. Imported games show times
  from `[%emt]` or `[%clk]`.
- `js/compare.js`: compares your move with the better one using lines the engine already gave (no extra engine
  time): what each one leads to, whether it's safe, the opponent's answer, pawns, king safety, the centre,
  development and material.
- Vercel Web Analytics loader (only on the live site; the dashboard switch has to be turned on in Vercel).

**Changed**
- **Explanations.** No recap of the move any more. Less: "You should have played X. Y works too / is playable, but
  weaker / doesn't work: it loses a knight." More: why X is better and what's wrong with Y, from the comparison.
  Talks to you as "you" when it's your move.
- **Explain why** acts out the better move first (green arrow, no highlighted squares), then the answer that
  punishes yours. The board bubble is bigger, wraps, sits above the coach's head and stays on the board at the
  edges.
- **Two bots at most.** When the panel coach hops onto the board to explain, its seat in the panel stays empty
  until it hops back.
- The green better-move arrow shows for every non-best move in Analysis, and move links show only the arrow.
- **Check lightning** now joins the checking piece's square to the king's square, edge to edge, under the pieces.
  Both squares light up in the bolt's colours, with no gaps, and the pieces stay on top.
- Pawn slash about 25% smaller.
- Black pieces in the move lists have a lilac outline.
- Neigh sound trimmed to 1 s.
- "Open this page inside Claude" messages now say the AI helper isn't reachable right now.

## 2026-12-12: AI on the live site

**Fixed**
- The live site's AI helper (`/api/ai`) crashed on Vercel, so the page fell back to the engine's plain facts and
  follow-up questions said they needed Claude. The Vercel adapter is now `api/ai.mjs`, so Vercel loads it as a
  modern module like the Netlify function it wraps.

## 2026-12-12: new capture effects, zig-zag lightning, pin tugs

**Added**
- **Queen captures: the red carpet.** A red carpet with gold trim unrolls toward the target, the roll slams into
  the piece with an impact frame and flicks it to the tray, and the queen glides down the carpet, which rolls up
  behind her and dithers away. On checkmate the carpet slams into the king and she stays home.
- **Pawn captures: the slash.** The pawn dashes in and a steel crescent cuts through the piece, with sparks and an
  impact frame, before the pawn lands.
- **Impact frame** for the queen's and the pawn's hits: hit-stop, the board pops in contrast for a few frames, a
  pixel flash, speed lines, a ring and glitter (gold for the queen, steel for the pawn).
- Homepage board: a red-carpet scene and a pawn-slash scene.
- `js/pixel.js`: a pixel canvas that effects redraw every frame, plus the bolt, slash and sparks adapted from
  Sprite Fusion's VFX (MIT licence, notice kept in the file).

**Changed**
- **Check lightning** is now a jagged yellow bolt from the checking piece to the king, with side forks, a leader,
  a starburst and ring at the king, sparks, and crackling arcs. It re-forms every few frames so it flickers. The
  strike from the sky is gone.
- **The train** now dithers out pixel by pixel across the far half of the target square (and dithers in at the
  rook's end) instead of being cut off flat.
- **Pinned pieces** tug only straight sideways or straight up/down: slide a little and stretch that way, strain,
  get yanked back with a small overshoot, then try the other way. No more diagonal stretch. Applies to every piece.

## 2026-12-12: Play screen bottom bar

**Changed**
- Before the first move, the floating bottom bar on phones holds **Coach mode** and **Play** (it used to show
  Take back / Flip / Resign / New, which do nothing before a game starts, and covered the Play button).
- Take back, Flip, Resign and New appear once the game starts (press Play or just make a move). On desktop the
  same row is hidden before the first move too.
- Added `FEEDBACK.md`: launch feedback, the plan for it, what's queued and what's parked until after launch.
- **Coach mode is on by default.** The setting is saved under a new key (`coachOn`), so everyone starts with it on
  once; turning it off is remembered as before.

## 2026-12-11: explanations you can check against the board

Based on research into what players find missing in move reviews (see `EXPLAIN.md` for the full spec).

**Added**
- `js/teach.js`, the teaching layer on top of the engine facts:
  - **Capture ledger** for every capture: what was taken, what can take back, whether it's free, an even trade,
    a win in the trade or a loss (a sacrifice when the move is good). It also catches a defender that **can't**
    take back because it's pinned to the king (or a king that can't step into a guarded square), and a defender
    the capture removes.
  - **Severity** for slips: decisive (allows mate), big, costs material, or small ("nothing is lost right away").
  - **Engine certainty**: says so when the game is already decided, when several moves are about equal, or when
    the engine's reason is deep and no material changes hands.
  - **Why it's hard to find** for great and brilliant moves: a quiet move, looks like it loses material, the only
    move that works.
  - **One lesson** per move, chosen from the motif the engine actually found: allowed mate, a hung piece, a fork,
    a pin, a trap, a loosened defender, a missed punishment, a pinned recapture, a sacrifice, an only-move. No
    generic advice when nothing concrete stands out.
- **Simple / Detailed** switch in the Why panel (remembered). Simple: plain words, one or two moves of proof, a
  board-level habit, encouraging. Detailed: chess terms, three to five moves, the alternative and the engine's
  plan, the principle behind the lesson, direct.
- Analysis bubble "More" now shows **The trade**, **Cost** and **Lesson** lines.
- `EXPLAIN.md`: the explanation spec (six layers, captures, brilliants, blunders, audiences, guardrails).

**Changed**
- The Why bot's prompt asks for the six layers in order (verdict, reason, proof, the opponent's threat, the
  alternative, the lesson) and has explicit rules for captures (count after the whole exchange), brilliants
  ("you gave up X, but because of Y, they can't stop Z") and blunders (show the punishment and the severity).
- "Better was …" always comes with the moves that follow it, so a better move never just looks worse.
- The no-AI fallback bullets include the ledger, severity, certainty, the better line and the lesson.

**Fixed / guarded**
- A move is only labelled **brilliant** if there's a concrete line proving the offer works; otherwise it's best
  or excellent.
- **Invented moves are flagged**: if the AI's answer mentions a piece move or capture that appears nowhere in
  the engine's facts, a "Heads up" note appears and the facts list opens.

**Also in this round (board effects)**
- **Checkmate by a rook**: its train runs into the king (X eyes, he stays put) and the rook hops back home.
  **Checkmate by a bishop**: it fires its arrow at the king and stays on its square. Other mates and all checks
  keep the lightning.

## 2026-12-11: capture effects, round 3

- Every captured piece gets X eyes and flies in a spinning arc into the capturer's tray beside their avatar; the
  new tray icon pops in when it lands (off the board when there's no tray).
- Bishop: pixel-dither arrow; the target gets X eyes when it sticks and is kicked off when the bishop lands.
- Rook: hops aside instead of sinking; the train is the rook's colour (white or black) with a red stripe and
  blows the target away; the rook bounds in behind the last car. Fixed the rook that could be left squished.
- Check: a bolt falls from the sky onto the king, then a straighter bolt arcs from the checking piece.
- Pinned pieces lunge toward a square they'd like to reach.
- The homepage show plays the capture effects (train, knight with check, bishop grapple).

## Earlier

- Impact frames (punch, jolt, rumble), the bendy grappling rope, the full red train, dither lightning, pin
  strain, Beginner fear hover, the scared jump, the new bishop shape.
- Vercel adapter for the AI function, `CLAUDE.md`, `DESIGN.md`.
