// Your move vs the engine's move, side by side: what each one does, whether the piece is safe where it lands, what
// the other side's best answer does to it, what it gets ready for, and how the two positions differ a few moves
// later (pawn structure, king safety, the centre, development, material). This is the "why" behind
// "X was better": every phrase comes from the board or from the engine's own lines, nothing is guessed.
// Costs no extra engine time: it reads the lines reviewMove already has.
import { NAME, FILES, sqName } from './pos.js';
import { describe, enPrise, join, SIDE, lineOutcome, names } from './review.js';
import { quietIdea, kingSafety } from './facts.js';

const CENTRE = [27, 28, 35, 36];   // d4 e4 d5 e5
const HOME = { true: { n: [1, 6], b: [2, 5] }, false: { n: [57, 62], b: [58, 61] } };
const LEVEL = { safe: 0, 'a bit airy': 1, exposed: 2 };

function pawns(b, color) {
  const mine = Array.from({ length: 8 }, () => []), theirs = Array.from({ length: 8 }, () => []);
  for (const [s, p] of b.pieces()) { if (p.toLowerCase() !== 'p') continue; ((p === 'P') === color ? mine : theirs)[s & 7].push(s >> 3); }
  const doubled = [], isolated = [], passed = [];
  for (let f = 0; f < 8; f++) {
    if (mine[f].length >= 2) doubled.push(f);
    if (mine[f].length && !(mine[f - 1] || []).length && !(mine[f + 1] || []).length) isolated.push(f);
    for (const r of mine[f]) {
      const ahead = rr => (color ? rr > r : rr < r);
      if (![f - 1, f, f + 1].some(g => g >= 0 && g < 8 && theirs[g].some(ahead))) { passed.push(f); break; }
    }
  }
  return { doubled, isolated, passed };
}
const centre = (b, color) => CENTRE.reduce((n, s) => n + b.attackers(color, s).length, 0);
function undeveloped(b, color) {
  const h = HOME[color]; let n = 0;
  for (const t of ['n', 'b']) for (const s of h[t]) { const p = b.at(s); if (p && p.toLowerCase() === t && (p === p.toUpperCase()) === color) n++; }
  return n;
}
function playOut(board, pv, n) {
  const b = board.copy();
  for (const m of pv.slice(0, n)) { if (!m || !b.isLegal(m)) break; b._push(m); }
  return b;
}

// one candidate: the move and the engine's line that starts with it
function study(board, m, pv) {
  const mover = board.turn, [d, after] = describe(board, m);
  const h = enPrise(after, mover).get(m.to);
  let reply = null, recapture = null, setup = null;
  if (pv[1] && after.isLegal(pv[1])) {
    const [r, a2] = describe(after, pv[1], d.capture ? d.to : null);
    reply = { san: r.san, phrases: r.phrases, takesIt: pv[1].to === m.to && after.isCapture(pv[1]) };
    if (reply.takesIt && pv[2] && a2.isLegal(pv[2]) && pv[2].to === m.to) recapture = a2.san(pv[2]);
  }
  // what it gets ready for: the first of its side's next two moves in the line that does something concrete
  for (const k of [2, 4]) {
    const b = playOut(board, pv, k);
    if (b.ply() - board.ply() !== k || !pv[k] || !b.isLegal(pv[k])) break;
    const [x] = describe(b, pv[k]), recap = pv[k - 1] && pv[k].to === pv[k - 1].to;
    if (x.phrases.length && !recap) { setup = { san: x.san, phrases: x.phrases }; break; }
  }
  return { san: d.san, piece: NAME[board.pieceType(m.from)], to: sqName(m.to), phrases: d.phrases, mate: d.mate,
    hang: h && h[1] >= 1 ? { by: sqName(h[0]), gain: h[1] } : null, reply, recapture, setup,
    ideas: quietIdea(board, m, pv), end: playOut(board, pv, 6), outcome: lineOutcome(board, pv, mover, 8) };
}

// played/best: the moves; ppv/bpv: the lines, each starting with its move
export function compareMoves(board, played, ppv, best, bpv) {
  const mover = board.turn, side = SIDE(mover), opp = SIDE(!mover);
  const P = study(board, played, ppv), B = study(board, best, bpv);
  const why = [], problems = [], still = [], diff = [];
  // the shape of the position a few moves on, both ways
  const pP = pawns(P.end, mover), pB = pawns(B.end, mover), oP = pawns(P.end, !mover), oB = pawns(B.end, !mover);
  const newer = (a, b) => a.filter(f => !b.includes(f));
  const myDoubled = newer(pP.doubled, pB.doubled), myIso = newer(pP.isolated, pB.isolated), theirPassed = newer(oP.passed, oB.passed);
  const theirDoubled = newer(oB.doubled, oP.doubled), myPassed = newer(pB.passed, pP.passed);
  const kP = kingSafety(P.end, mover), kB = kingSafety(B.end, mover), tP = kingSafety(P.end, !mover), tB = kingSafety(B.end, !mover);
  const cP = centre(P.end, mover), cB = centre(B.end, mover);
  const early = board.ply() < 24, uP = undeveloped(P.end, mover), uB = undeveloped(B.end, mover);

  // ---- why the engine's move
  const swapped = P.reply && P.reply.takesIt && !P.hang;
  if ((P.hang || swapped) && !B.hang) why.push(`lands safely on ${B.to}`);
  why.push(...B.phrases, ...B.ideas);
  if (B.setup) why.push(`gets ready for ${B.setup.san}, which ${join(B.setup.phrases)}`);
  if (myDoubled.length) why.push(`keeps ${side}'s pawns healthy`);
  if (theirDoubled.length) why.push(`leaves ${opp} with doubled ${theirDoubled.map(f => FILES[f]).join(' and ')}-pawns`);
  if (myPassed.length) why.push(`gets ${side} a passed ${FILES[myPassed[0]]}-pawn`);
  if (tB && tP && LEVEL[tB.level] > LEVEL[tP.level]) why.push(`opens up ${opp}'s king`);
  if (cB - cP >= 2) why.push(`gives ${side} more say in the centre`);
  if (early && uP - uB >= 1) why.push(`gets ${side}'s pieces out faster`);
  if (B.outcome.net >= 1 && B.outcome.net > P.outcome.net) why.push(`wins ${names(B.outcome.won)}${B.outcome.lost.length ? ` for ${names(B.outcome.lost)}` : ''} in the engine's line`);

  // ---- what's wrong with the move played
  if (P.hang) problems.push(`it leaves the ${P.piece} on ${P.to} hanging (the piece on ${P.hang.by} can take it)`);
  else if (swapped) {
    let s = `${opp} can swap it off with ${P.reply.san}`;
    if (P.recapture && myDoubled.length) s += `, and after ${P.recapture} ${side} is left with doubled ${myDoubled.map(f => FILES[f]).join(' and ')}-pawns`;
    else if (P.recapture && myIso.length) s += `, and after ${P.recapture} ${side} is left with an isolated ${FILES[myIso[0]]}-pawn`;
    problems.push(s);
  } else if (P.reply && P.reply.phrases.length) problems.push(`${opp} answers ${P.reply.san}, which ${join(P.reply.phrases)}`);
  if (!swapped && myDoubled.length) problems.push(`${side} ends up with doubled ${myDoubled.map(f => FILES[f]).join(' and ')}-pawns`);
  if (!swapped && myIso.length && !myDoubled.length) problems.push(`${side} ends up with an isolated ${FILES[myIso[0]]}-pawn`);
  if (theirPassed.length) problems.push(`${opp} gets a passed ${FILES[theirPassed[0]]}-pawn`);
  if (kP && kB && LEVEL[kP.level] > LEVEL[kB.level]) problems.push(`${side}'s king ends up ${kP.level}`);
  if (P.outcome.net <= -1 && P.outcome.net < B.outcome.net) problems.push(`${side} loses ${names(P.outcome.lost)}${P.outcome.won.length ? ` for ${names(P.outcome.won)}` : ''} in the engine's line`);
  // and what it does do (for moves that are fine)
  still.push(...P.phrases, ...P.ideas);

  return { side, opp, best: B.san, played: P.san, best_safe: !B.hang, why: dedupe(why), problems: dedupe(problems), still: dedupe(still) };
}
const dedupe = xs => [...new Set(xs.filter(Boolean))];
