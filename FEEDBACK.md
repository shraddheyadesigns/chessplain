# Feedback and the work queue

What testers said, what we're changing because of it, and everything else waiting to be built.
Tick items off here as they ship, and log each shipped change in [CHANGELOG.md](CHANGELOG.md).

## 1. Launch feedback (December 2026)

Most of the feedback was very positive about the idea and the design. The main problem:
**the app's strongest idea, learning chess with an animated AI coach, isn't obvious when you first open it.**
The reviewer only understood the coach experience after it was explained to him.

Plan for the next 20–30 days: **polish and launch what exists, don't add new features.** Lessons and training
sessions (mating patterns and so on) are phase two.

### 1.1 First screen around the learning promise
- [ ] Headline makes the promise, e.g. "Learn chess while you play. Your coach explains every move." The current
      five-minute-game message reads like a standard bot app.
- [ ] The home board's capture animation comes with a coach bubble saying *why* the move was good, so people
      see the coach before they play.
- [ ] One big "Play with a coach" button straight into a game.
- Suggested by the reviewer, with our take:
  - **Opening overlay** with the animation, a short coach message and sign-in. Our take: make the home screen
    itself the pitch instead; an overlay is one more thing to dismiss.
  - **Google sign-in.** Our take: after launch. It needs accounts and a backend, and games already stay on the
    device. Offer it after the first game ("Save your progress").
  - **Dark UI by default.** Our take: follow the phone's own light/dark setting; the warm cream look is part of
    the brand.

### 1.2 Coaching visible immediately
- [x] Coach mode on by default (shipped 2026-12-12).
- [ ] **One coach voice.** The coach bubble, the board's move label, Explain why and the Analysis card are
      separate touchpoints right now. Make the coach bubble the single place: centre of the screen (above the
      board on phones), explains each move as it happens, and "Why?" expands inside the bubble instead of a
      separate strip.

### 1.3 Simpler route into play
- [ ] The reviewer landed on an unexpected screen first. Check the route from home to the first move.
- [ ] Game settings need a cue that they can be changed: small up/down arrows on the wheels and a one-time nudge.
- [ ] Photo-to-board becomes its own entry ("Got a board photo? Continue that game") instead of sitting in the
      main play flow.

### 1.4 Make the animations understandable in the game
- [ ] People didn't grasp when the piece animations appear or how they relate to coaching. Fix: **the first time
      each effect plays, the coach names it**, e.g. "That's the rook train: rooks clear whole lines 🚂",
      "It's pinned! It can't move without exposing the king."
- [ ] **Mobile-first, clutter-free.** A real phone layout pass, not a shrunk desktop: one column, one bubble,
      the bottom bar, nothing beside the board.

### 1.5 Launch
- [x] AI on Gemini Flash (already `gemini-flash-latest`).
- [ ] A small "Send feedback" button before sharing.
- [ ] Share with a few more testers for feedback.

## 2. In the tank (polish of what exists, fine before launch)

### 2.1 Lightning on check
- [ ] Much more zig-zag: a proper jagged bolt with small side forks. The bolt shape from the Sprite Fusion
      lightning effect (MIT, keep its copyright line) splits each line and nudges the midpoints sideways, and
      re-randomises every frame so it crackles.
- [ ] The main strike runs **between the checking piece and the king**, not just from the sky onto the king.
      Open question: keep a small flash on the king from above, or drop the sky strike.
- [ ] Optional from the same effect: an impact burst on the king, and electricity crawling round the king's
      outline on checkmate.

### 2.2 Train ending
- [ ] The train is cut off flat at the edge of the captured piece's square. Instead, each part dissolves as it
      passes that edge: its pixels switch off in the checkered (Bayer) dither pattern until it's gone. Not
      scattering into particles, just fading out pixel by pixel.

### 2.3 Pinned piece tugs (any pinned piece)
- [ ] Today it stretches straight toward a square it wants, often on a diagonal, so it looks pulled from two
      corners and squished across the other two.
- [ ] New version: two or three short tugs, each **purely sideways or purely up/down**. Tug right: slides a
      little toward the right edge and stretches wide, the left side staying roughly put. Then an invisible
      leash yanks it back, with a small overshoot and squish. Then it tries the other axis. If it wants to go
      up-right, it tries right, then up. Eyes look toward each tug.

## 3. Parked until after launch

New capture animations (each in the pixel style of the train and arrow):
- **Queen: red carpet** (chosen). A red carpet unrolls along her path, she glides down it, then the carpet rolls
  the captured piece up and flicks it into the tray. Works on straight and diagonal moves.
- **Pawn: slash.** A crescent sword-swipe with sparks, from the Sprite Fusion slash effect (MIT).
- **Knight** (not chosen yet):
  - *Hoof-stomp* (suggested): hoof prints along the L, a high leap, a stomp with a dithered dust ring, the
    piece launched up and into the tray.
  - *Horse kick*: lands beside the piece, bucks, a hind-leg kick sends it spinning to the tray.
  - *Jousting lance*: charges with a pixel lance on the last step of the L and pokes the piece off.
- **Resign: white flag** that waves on hover (desktop only; nothing on phones).

Other features:
- Google sign-in and saved progress.
- Lessons and training sessions, e.g. mating patterns.
