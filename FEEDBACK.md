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
- [x] Much more zig-zag: a proper jagged bolt with small side forks. The bolt shape from the Sprite Fusion
      lightning effect (MIT, keep its copyright line) splits each line and nudges the midpoints sideways, and
      re-randomises every frame so it crackles.
- [x] The main strike runs **between the checking piece and the king**. The sky strike was dropped.
- [x] An impact burst on the king (starburst, ring, sparks) and small arcs crawling round him.
- [x] The bolt joins the checking piece's **square** to the king's **square**, edge to edge and under the pieces,
      and both squares light up like the bolt with no gaps (shipped 2026-12-12).
- [ ] Optional later: electricity crawling round the king's outline on checkmate.

### 2.2 Train ending
- [x] The train is cut off flat at the edge of the captured piece's square. Instead, each part dissolves as it
      passes that edge: its pixels switch off in the checkered (Bayer) dither pattern until it's gone. Not
      scattering into particles, just fading out pixel by pixel.

### 2.3 Pinned piece tugs (any pinned piece)
- [x] It used to stretch straight toward a square it wants, often on a diagonal, so it looks pulled from two
      corners and squished across the other two.
- [x] New version: two or three short tugs, each **purely sideways or purely up/down**. Tug right: slides a
      little toward the right edge and stretches wide, the left side staying roughly put. Then an invisible
      leash yanks it back, with a small overshoot and squish. Then it tries the other axis. If it wants to go
      up-right, it tries right, then up. Eyes look toward each tug.

### 2.4 Shipped 2026-12-12
- [x] Explanations: no recap; Less says what you should have played and whether your move works; More says why.
- [x] Explain why shows the better move's arrow (no highlighted squares) and acts it out first.
- [x] Bigger thought bubble above the coach on the board.
- [x] Two bots on screen at most: the panel coach's seat stays empty while it's on the board.
- [x] Time per move in the move list.
- [x] Lilac outline on black pieces in the move list.
- [x] Pawn slash about 25% smaller.
- [x] Promotion effect: dither sparkles, then an impact frame.
- [x] Knight horse kick with a quiet neigh (the gallop sound was dropped).
- [x] Coach hints during play: a nudge, not the move; the piece hops every ~10 s.

### 2.5 Reach ripple (shipped 2026-12-16)
- [x] Beginner only, for both sides: after a move, a ripple of dots (like the possible-move dots) runs over the squares
      the moved piece attacks (a dotted trail: square centres and quarter steps between), a wave along each line. An enemy piece it reaches gets a
      faint peachy-red square and gets scared as the dots arrive; touching the king sets off the check lightning.
      Own pieces in the way get a faint blue square.

## 3. Next builds

Waiting on the owner:
- Hero section (Figma → design link).
- Domain.
- Gemini spending cap in Google AI Studio.
- Turn on Web Analytics in the Vercel dashboard (the loader is already in the page).

Planned:
- Installable app (PWA) and a phone-first layout pass (see 1.4).
- Battle-style player cards: you and the opponent face each other and the opponent's avatar flinches when hit.
- Event tracking (e.g. PostHog): games started and finished, Explain why opened, coach hints used.
- The launch items in 1.1 to 1.5.

## 4. Parked until after launch

Shipped early (2026-12-12): **queen red carpet** and **pawn slash**, both with an impact frame.

New capture animations still parked:
Also shipped (2026-12-12): **knight horse kick** and the **promotion** sparkles.

- **Resign: white flag** that waves on hover (desktop only; nothing on phones).

Other features:
- Google sign-in and saved progress.
- Lessons and training sessions, e.g. mating patterns.
