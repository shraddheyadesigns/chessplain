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
  on the target as the train leaves. The train is drawn on a canvas and **dithers in** over the first half
  square (out of the rook's side) and **dithers out** over the far half of the target square, pixel by pixel in
  the Bayer pattern, instead of being cut off flat. Nothing is held with `fill: 'forwards'`, so a cut-short
  capture can never leave a squished rook behind.
- **Queen captures: the red carpet.** A red carpet with gold trim and little gold diamonds unrolls from her feet
  toward the target (straight or diagonal), gathering speed, with a roll at its front that thins as it unrolls.
  The roll slams into the piece with an **impact frame** (see below), then flicks it off to the tray and rolls on
  into the square. The queen glides down the carpet with a slight float, leaving gold twinkles; the carpet rolls
  up behind her and dithers away when she arrives. The carpet is drawn under the pieces (`.fxlow`).
- **Pawn captures: the slash.** The pawn crouches and dashes; a smaller (about three quarters of a square)
  steel-blue crescent (with a thinner echo, a
  glint and sparks) sweeps over the top and cuts down through the piece as the pawn closes in; an impact frame
  in steel, the piece flies to the tray and the pawn lands on the square. The pawn stays in front of the effect.
- **Knight captures: the horse kick.** The knight gallops up beside the piece in two bounces (no sound),
  skids to a stop with a puff of dust, turns its back (the knight art faces right, so it flips to face away from
  the target), rears and kicks: hit-stop, an impact frame, sparks, a neigh, and the piece spins to the tray. Then
  it hops onto the square and lands with a squash.
- **King captures**: no special animation, just the flight to the tray.
- **Promotion**: the pawn slides to the last rank, dither sparkles spiral in while it shivers and brightens, an
  impact frame in white, gold and lilac, and the new piece pops out with happy eyes and a rising chime.
- **Checkmate by a rook, bishop or queen**: the rook's train runs into the king (he gets X eyes and stays put)
  and the rook hops back home; a bishop fires its arrow at the king and stays on its square; a queen's carpet
  slams into the king (impact frame) and she stays home. Other mates keep the lightning.
- **Impact** (every heavy hit): a split-second hit-stop, the board punches out a hair, jolts along the hit, then
  rumbles for a moment and settles. No flashes or speed lines here; those didn't fit the train and arrow.
- **Impact frame** (the queen's and the pawn's hits only, asked for on purpose): the impact above, plus the board
  popping in contrast for a few stepped frames, and on the art grid a solid flash that shrinks, eight
  two-pixel speed lines, an expanding dithered ring and glitter hanging in the air. Gold for the queen, steel for
  the pawn.
- **Check**: a jagged yellow bolt joins the checking piece's **square** to the king's **square**, edge to edge,
  drawn under the pieces so it never covers them. Both squares light up in the bolt's colours, edge to edge with
  no gaps: an amber border, a white rim, and a body dithered from white to yellow with a slow shimmer. A thin
  leader feels its way across first while the squares glow faintly; the strike lands with an impact and sparks;
  the bolt keeps crackling (re-formed every ~45 ms, with small arcs along the squares' edges), then everything
  dithers away. Yellow from a white core to a deep amber edge; no red or blue in it.
- **Pins**: a pinned piece tugs, with angry eyes, toward a square it would go to if it weren't pinned (or the
  one you tried), **always straight sideways or straight up/down, never on a slant**. Each tug slides it a
  little toward the edge of its square and stretches it that way (the far side stays put), it strains, then an
  invisible leash yanks it back with a small overshoot and squish. A diagonal wish tries one axis, then the other,
  then the first again (hardest); a straight wish tugs twice. Every pinned piece type does this. Once when the
  pin forms, now and then after, and when you try it.
- **Coach hint**: the piece the coach's hint is about hops in place (a squash, a jump, a small second hop)
  every ~10 s until you move.
- **Reach ripple (Beginner bot only, both sides' moves)**: right after a piece lands, a dotted trail flows out along
  everything it now attacks, about 85 ms a square outward: the same soft dark dots as the possible-move dots (a
  full-size one in the middle of each square it reaches, smaller ones every quarter square between, starting at the
  edge of its own square). A pawn's diagonals, a knight's or king's ring at once, sliding pieces' lines up to the first
  piece in the way. Each dot pops a touch big, settles, then shrinks and fades. An enemy piece reached gets a very faint
  peachy-red square with a soft red edge (a gentle cousin of the check square) and its scared eyes (with the "!" jump)
  wait until the dots arrive. The moving side's own pieces in the way get a faint blue square: guarded. A king reached
  is when the check lightning strikes, and his red check square waits for it. Plain elements in a `.reachfx` layer
  under the pieces. Code: `reachRipple` in `fx.js`, switched on by `board.reach`.
- **Beginner bot only**: hovering (or touching) a scared piece faintly lights, in amber, the line to the piece
  that scares it.
- **Homepage**: the hero board's little show includes a train capture, a red-carpet queen capture, a knight
  horse kick with check, a pawn slash, a promotion, a bishop grapple and the back-rank mate, with every effect on (`new BoardView(el, { mini: true, fx: true })`).
- All of these are skipped with reduced motion.
- **Pixel canvas** (`js/pixel.js`): the lightning, carpet, slash and impact frames draw into a 256 x 256 canvas
  (32 art pixels a square) every frame and clear it again. The bolt shape, the slash and the spark physics are
  adapted from Sprite Fusion's VFX (MIT licence; keep the copyright notice at the top of `pixel.js`).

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
