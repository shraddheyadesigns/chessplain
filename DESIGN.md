# Chessplain design

How Chessplain looks, moves and talks. Follow it when adding or changing anything visible.
The values below are the real ones in `index.html` and `js/`.

## Feel

Warm, tactile and a bit playful: cream paper, grain texture, pieces with faces, a cloud bot that talks
like a friend. Chess should feel less scary. Never cold, never corporate, never cluttered.

## Theme

Light by default; dark mode via the knob in the rail (`html[data-theme=dark]`).

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#FBF8F0` | `#15140F` | page background (warm cream / warm near-black) |
| `--ink` | `#1F1D1A` | `#F2EEE2` | text |
| `--muted` | `#7D776B` | `#A39C8B` | secondary text |
| `--soft` / `--soft2` | `#F2EEE3` / `#EAE5D7` | `#29271F` / `#34312A` | panels, wells, button lips |
| `--line` | `rgba(31,29,26,.09)` | `rgba(255,248,230,.08)` | hairlines |
| `--lime` | `#CFEF45` | same | primary action (Play, Start analysis), victory card |
| `--red` | `#E5483C` | same | danger, checkmate |
| `--bub1…3` | white → `#DCEEFC` | `#2E3540` → `#1E3A58` | Why bot speech bubbles |

Font: **Nunito** (400–900), 16px / 1.55. Headlines are heavy (800–900).

## Shape and depth

- Rounded everywhere: 12–18px for cards and controls, 99px for pills, squircles for chips.
- Buttons are chunky and pressable: a top-to-bottom gradient, a bright inset top edge, a solid 4px "lip"
  underneath and a soft drop shadow. Variants: lime (primary), `.btn.white`, `.btn.ink` (dark).
- Grain texture on pieces, labels, avatars and light squares (`--grain`). Keep it subtle.
- Board: no frame or outline, soft shadow on the squares, coordinates inside the corner squares.

## The Why bot and avatars

- The bot is a cloud with eyes (`Cloud Union.svg`). It's always the opponent avatar in bot games.
- "You" is a purple grainy hexagon. Two-player games give each side a random chunky shape with blinking eyes
  (cream for White, ink for Black).
- In coach mode the bot wears Shady's graduation cap (`Grad Hat.svg`, lime gradient tassel).
- Bubbles: one merged shape, a rounded rectangle plus small fixed-size cloud bumps on top and bottom only
  (not fluffy). Eye-blue text.

## Pieces

Grain-textured SVGs with faces. Eyes always open and look around. Moods: scared, happy (∩ eyes),
sad, sleepy after ~20 plies. Strong/Max bots play on a clean board with no moods.

- **Scared** (attacked, in check, forked): the piece first jumps in place, stretched thin on the way up and
  squished fat when it lands, with a red "!" over its head and a soft hiss (~0.8 s). No jitter during the
  jump. Then it settles into a relaxed sway plus a sweat drop for as long as it stays scared.
- The ground shadow stays on the square when a piece hops, so the jump reads as a real lift.
- **Pinned**: now and then (when the pin forms, at random about every ten seconds, and when you try to move it)
  the piece strains across the pin line with angry eyes and flipped-down brows, then snaps back with a recoil.
- The bishop has a side notch so it can't be mistaken for a pawn.

## Capture and check effects (`js/fx.js`)

- **Every capture**: the taken piece gets X eyes and is knocked off the board in a spinning arc into the
  capturer's tray beside their avatar (`BoardView.fly`). The newest tray icon stays hidden until the piece
  lands, then pops in and the +N bumps. With no tray on screen (the homepage) it just flies off the board.
- **Bishop captures**: fires a pixel-dither arrow (silver head, wooden shaft, red fletching, on the 32-per-square
  grid) on a rope at the piece. The rope whips in S-bends and thins as it pays out, twangs when the arrow sticks
  (the target gets X eyes), hums tight during the zip; then the bishop lands and kicks the piece off the board.
- **Rook captures**: the rook hops aside, and a dither bullet train in the rook's own colour (white or black,
  with a red stripe along the windows; a locomotive at each end, four cars; side view along a rank, top view
  along a file) runs only from its square to the target while the board rumbles. Every car that rolls over the
  captured piece lands an impact; the first blows it away. The rook bounds along behind the last car and lands
  on the target as the train leaves. Nothing is held with `fill: 'forwards'`, so a cut-short capture can never
  leave a squished rook behind.
- **Queen and other captures**: no special animation yet, just the flight to the tray.
- **Checkmate by a rook or bishop**: the rook's train runs into the king (he gets X eyes and stays put) and
  the rook hops back home; a bishop fires its arrow at the king and stays on its square. Other mates keep the
  lightning.
- **Impact** (a plain, heavy hit; no flashes or speed lines, those didn't fit the style): a split-second
  hit-stop, the board punches out a hair, jolts along the hit, then rumbles for a moment and settles.
- **Check**: yellow lightning in pixel dither (pale core, yellow bolt, dithered glow). First a bolt falls from
  the sky, above the board, onto the king (with an impact), then the same lightning arcs from the checking piece
  to him. Bolts are a few long, gently bent strokes, not a zigzag. Yellow dither sparks; no red in it.
- **Pins**: a pinned piece lunges, with angry eyes, toward a square it would go to if it weren't pinned (or the
  one you tried), stretches, and snaps back. Once when the pin forms, now and then after, and when you try it.
- **Beginner bot only**: hovering (or touching) a scared piece faintly lights, in amber, the line to the piece
  that scares it.
- **Homepage**: the hero board's little show includes a train capture, a knight capture with check, a bishop
  grapple and the back-rank mate, with every effect on (`new BoardView(el, { mini: true, fx: true })`).
- All of these are skipped with reduced motion.

## Move labels

Colours flow around the colour wheel, soft tinted glass with grain. One source: `LABEL_TEXT`, `labelIcon()`
and the `.L-*` classes. Never invent a new label colour.

| Label | Hue |
|---|---|
| Brilliant | cosmic purple → pink dither (only brilliant uses it) |
| Great | periwinkle |
| Best | sky blue (the Why bot's colour) |
| Excellent | green |
| Good | yellow-green |
| Inaccuracy | yellow |
| Mistake | orange |
| Missed win | coral |
| Blunder | pink-red |
| Book | tan, with a little book icon |

Lists stay quiet: excellent/good show only a dot; louder labels get a badge.

## Board colour language

| Colour | Means |
|---|---|
| Teal | the last move |
| Red | danger from the other side: their reply, checkmate dither |
| Green | a better move for you |
| Amber | threats (pieces attacked and not safely defended) |
| Blue | the bot pointing or asking |
| Grey | neutral, your own arrows, stalemate (rock dither) |
| Cosmic purple | brilliant only |

- **Solid = happened, ghost = might happen.** Ghost arrows are faint with a soft pulse running along them.
- No dashed lines anywhere.
- Knight arrows bend in an L.
- Checkmate: the king's square in full red Bayer dither, escape squares lighter, a silver chain for guarded pieces.
  Stalemate is the same picture in rock grey.
- Move hints: grey dots on faint grey diagonal hatching.

## Dither

Ordered (Bayer) dither in whole screen pixels so it stays crisp. Named effects (use these names):
- **Rain dither**: falls from the top of the home screen and fades out by about two-thirds of the way down.
- **Halo dither**: pink at the board's edge turning purple further out, around the hero board on the brilliant scene.
- **Cosmic square**: the brilliant move's square.

Keep dither soft (low opacity); it's atmosphere, not decoration.

## Motion

- Gentle and springy: pieces hop, kings dance on a win, confetti bursts then stops, the board flip sinks,
  fades, swaps and rises (~0.7 s).
- Every animation turns off under `prefers-reduced-motion`.

## Layout

- **Desktop (>1060px):** left rail, board with player bars (opponent on top, you at the bottom), side panel
  up to ~480–540px.
- **Tablet (701–1060px):** single column, board up to 640px.
- **Phone (≤700px):** its own layout, not shrunk desktop. Floating logo and ☰ chips, board edge to edge,
  fixed floating bottom action bars, the bubble in a fixed slot that scrolls inside so the board never moves,
  bottom sheets for game over. Everything needed for a step fits in one view.

## Voice

- Short, warm, Gen Z, emojis okay. A bold verdict plus 2–3 bullets, about 50 words.
- Honest: the bot never bluffs. It says what it took, what it's eyeing, or makes a joke.
- Kind about mistakes: "X was a touch better", not "Better was X".
- Moves in text are underlined links that point at the pieces on the board.
- Notation stays lowercase at the start of a sentence (`e5`, not `E5`).
- Bot levels have personality: Beginner clueless, Casual chill, Club and up cocky, Strong/Max silent.
