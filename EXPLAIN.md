# How Chessplain explains moves

The spec for every explanation the app gives: the Analysis bubble, the Why bot, Play's coach notes and the
no-AI fallback. Read this before changing `js/review.js` (`explain`), `js/facts.js`, `js/teach.js` or the
prompts in `js/why.js`.

## Why this exists

Players aren't short on verdicts. They're short on **causal explanations**: what a move changed, why it works or
fails, what the opponent can do about it, and what to take away. The usual complaints about move reviews are:

- the label is there but the explanation is missing or one vague line
- it describes the move, not the logic
- labels feel inconsistent (brilliant in one review, a mistake in another)
- the "better" move looks worse and nothing shows why it works
- the depth is wrong for the player: too basic for strong players, too abstract for beginners
- the AI invents chess: wrong names, false claims about winning material, text that contradicts the engine

So the rule above all others: **every sentence must be checkable against the board.** Brevity is fine. Invented
tactics are not.

## The six layers

A full explanation, in this order (the Why bot's prompt asks for this order; the fallback bullets follow it):

1. **Verdict** in plain words: "this wins a piece", "this walks into a fork", "the only move that holds".
2. **The concrete reason**: material, king safety, activity, structure, tempo or a tactic.
3. **The proof**: the forcing line (checks, captures, threats) and the opponent's best answer.
4. **What the opponent wanted**: the threat allowed or stopped (`threat_if_they_had_passed`).
5. **The alternative**: what was better, **always with the move that follows it**.
6. **One lesson** to take away (`lesson`).

Not every move needs all six. Beginners get one lesson at most.

## Where each layer comes from

| Layer | Source | Code |
|---|---|---|
| Verdict, reason | label + `describe()` phrases (fork, pin, trap, hanging, mate threat) | `review.js` |
| Proof | the engine's PV after the move (`punish`), `lineOutcome()` material count | `review.js` |
| Opponent's threat | the pass test: what they'd play if the side to move did nothing | `facts.js` `passTest` |
| Alternative | engine's best line (`better`), shown with its next moves (`firstMoves`) | `review.js` |
| Capture ledger | what takes back, free / trade / wins / gives, pinned defenders, a defender removed | `teach.js` `captureLedger` |
| Severity | decisive (mate) / big / medium / small, from the material swing and the win-chance drop | `teach.js` `severity` |
| Certainty | "the game is already decided", "several moves are about equal", "the engine's reason is deep" | `teach.js` `certainty` |
| Difficulty | quiet move, looks like it loses material, only move (gap to second best) | `teach.js` `difficulty` |
| Lesson | one habit chosen from the motif actually found; `null` if nothing concrete | `teach.js` `lesson` |

## Captures

A capture is never just "you took a piece". The ledger answers:

- What was taken, and **what can take back** (the cheapest legal recapture).
- **Free, even trade, wins in the trade, or gives material** (a sacrifice if the move is good).
- **Why a defender can't take back**: pinned to the king, or the king can't step into a guarded square. Simple
  mode says it plainly; Detailed calls it out as "careful counting".
- **What it does beyond material**: a defender removed (pieces the captured piece guarded that are now loose).
- Material is counted **after the whole exchange**, never just the first capture.

Beginner framing: "Taking on f5: what can take back? The queen on d8."

## Brilliant moves

- Must give something up on purpose **and** have a concrete line that proves it works (`if_taken`: their capture,
  your answer, the outcome or the mate). **No proof line, no brilliant**: `reviewMove` downgrades it to best or
  excellent.
- Sentence shape: "You gave up X, but because of Y, they can't stop Z."
- Say why it's hard to find (quiet, looks losing, the only move) and whether it was the only winning move.

## Mistakes and blunders

- Show the punishment: their best answer, what it wins, the next move of the line.
- Name the motif (fork, pin, trap, a piece left hanging) and the severity.
- Give the better move with what follows it.
- Never let the word "blunder" be the explanation. Say "this loses a knight because the queen forks your king
  and rook".
- When nothing concrete is lost, say so ("nothing is lost right away, the position gets a bit worse").

## Simple vs Detailed

Chosen with the switch in the Why panel; stored as `chessplain.explain` (`teach.js` `audience()`), default Simple.
It changes the Why bot's prompt and the wording of the ledger and lesson lines everywhere.

| | Simple | Detailed |
|---|---|---|
| Words | plain, any chess term explained in a few words | standard chess terms |
| Main question | "what did I do wrong?" | "why is this better than the alternative?" |
| Line depth | one or two moves | three to five moves |
| Focus | material, king safety, basic tactics | also structure, activity, the engine's plan |
| Length | about 55 words | about 100 words |
| Tone | encouraging and corrective, Gen Z friend | direct and analytical, light on slang |
| Lesson | a board-level habit | the principle behind it |

## Guardrails against invented chess

- The AI gets only the facts JSON (engine + board checks) and is told to add nothing that isn't in it.
- After it answers, `offFacts()` (`why.js`) checks every piece move or capture it wrote against the facts. Any
  move that appears nowhere in them gets a "Heads up" note, and the facts list opens.
- Without AI, the same facts are shown as plain bullets (`bullets()`), so the app never depends on the AI.
- Honest uncertainty beats confident prose: `engine_certainty` lines are passed on and must be said plainly.

## Where it shows

- **Analysis bubble**: the first sentence of the template note; "More" adds labelled lines: Won, Offers,
  Threatens, Sets up, Leaves, **The trade**, **Cost**, **Lesson**, and the better line.
- **Why bot**: acts the line out on the board and explains it (AI, or the fallback bullets), with Simple /
  Detailed, Think harder, follow-up questions and "What the engine found".
- **Play coach**: the first sentence of the same note after each of your moves.

## Adding a new lesson or motif

1. Detect it from the board or the engine line (in `describe()` or `teach.js`). If it can't be detected for
   sure, don't add it.
2. Add a Simple and a Detailed wording to `lesson()`, in priority order (the most specific motif first).
3. Make sure the fact also reaches the AI (add it to `moveFacts`) and the fallback (`bullets`).
4. Note it in `CHANGELOG.md`.
