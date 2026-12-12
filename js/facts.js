// New engine facts for the Why bot: king safety, offside pieces, lines, what a move stops,
// why the obvious moves fail, sacrifices. Every fact comes from the board or the engine.
import { Pos, Move, VAL, NAME, sqName, FILES } from './pos.js';
import { describe, enPrise, asTurn, lineOutcome, swingPhrase, winPct, povScore, fmtScore, join, SIDE, see } from './review.js';
import { captureLedger, ledgerText, severity, certainty, difficulty, lesson, audience } from './teach.js';

const dist = (a, b) => Math.max(Math.abs((a & 7) - (b & 7)), Math.abs((a >> 3) - (b >> 3)));
const isWhite = p => p === p.toUpperCase();
const dark = s => ((s & 7) + (s >> 3)) % 2 === 0;
const list = xs => join(xs);
const pc = (b, s) => `${NAME[b.pieceType(s)]} on ${sqName(s)}`;

export function material(b, color) {
  let v = 0; for (const [, p] of b.pieces()) if (isWhite(p) === color && p.toLowerCase() !== 'k') v += VAL[p.toLowerCase()]; return v;
}

// ---- king safety for `color`
export function kingSafety(b, color) {
  const k = b.king(color); if (k == null) return null;
  const kf = k & 7, kr = k >> 3, fwd = color ? 1 : -1, side = SIDE(color), them = SIDE(!color);
  const files = [kf - 1, kf, kf + 1].filter(f => f >= 0 && f < 8);
  const shield = files.filter(f => [1, 2].some(d => { const r = kr + fwd * d; return r >= 0 && r < 8 && b.at(r * 8 + f) === (color ? 'P' : 'p'); }));
  const missing = files.filter(f => !shield.includes(f));
  const fileState = f => {
    let own = false, opp = false;
    for (let r = 0; r < 8; r++) { const p = b.at(r * 8 + f); if (p && p.toLowerCase() === 'p') { if (isWhite(p) === color) own = true; else opp = true; } }
    return own ? null : (opp ? 'half-open' : 'open');
  };
  const openNear = files.map(f => [f, fileState(f)]).filter(([, s]) => s);
  const zone = []; for (let s = 0; s < 64; s++) if (dist(s, k) <= 1) zone.push(s);
  const zone2 = []; for (let s = 0; s < 64; s++) if (dist(s, k) === 2 && ((s >> 3) - kr) * fwd >= 0) zone2.push(s);
  const attackers = [], defenders = [], pawnGrip = new Map();
  for (const [s, p] of b.pieces()) {
    const t = p.toLowerCase(); if (t === 'k') continue;
    const hits = b.attacks(s).filter(q => zone.includes(q));
    if (isWhite(p) !== color) {
      if (t !== 'p' && hits.length) attackers.push(s);
      if (t === 'p') { const g = b.attacks(s).filter(q => zone.includes(q) || zone2.includes(q)); if (g.length) pawnGrip.set(s, g); }
    } else if (t !== 'p' && hits.length) defenders.push(s);
  }
  // a missing bishop colour around the king
  const ownBishops = b.pieces().filter(([s, p]) => p === (color ? 'B' : 'b')).map(([s]) => s);
  const holes = [...new Set([...pawnGrip.values()].flat())].filter(q => !b.at(q) || isWhite(b.at(q)) !== color);
  const holeColorWeak = holes.length && holes.every(dark) && !ownBishops.some(dark) ? 'dark' : holes.length && holes.every(q => !dark(q)) && !ownBishops.some(q => !dark(q)) ? 'light' : null;
  const score = missing.length + openNear.length + attackers.length - 0.5 * defenders.length + (pawnGrip.size ? 1 : 0) + (holeColorWeak ? 1 : 0);
  const level = score >= 4 ? 'exposed' : score >= 2 ? 'a bit airy' : 'safe';
  const phrases = [];
  if (missing.length) phrases.push(`${side}'s king on ${sqName(k)} has ${shield.length} of ${files.length} pawns in front of it`);
  for (const [f, st] of openNear) phrases.push(`the ${FILES[f]}-file next to ${side}'s king is ${st}`);
  if (pawnGrip.size) phrases.push(`${them}'s pawn${pawnGrip.size > 1 ? 's' : ''} on ${[...pawnGrip.keys()].map(sqName).join(' and ')} take${pawnGrip.size > 1 ? '' : 's'} away ${[...new Set([...pawnGrip.values()].flat())].map(sqName).join(', ')} near ${side}'s king`);
  if (holeColorWeak) phrases.push(`${side} has no ${holeColorWeak}-squared bishop to cover those squares`);
  if (attackers.length) phrases.push(`${attackers.length} ${them} piece${attackers.length > 1 ? 's' : ''} hit${attackers.length > 1 ? '' : 's'} the squares around ${side}'s king (${attackers.map(s => pc(b, s)).join(', ')})`);
  phrases.push(defenders.length ? `${defenders.length} ${side} piece${defenders.length > 1 ? 's' : ''} guard${defenders.length > 1 ? '' : 's'} it` : `no ${side} piece besides pawns guards it`);
  return { side, king: sqName(k), level, score, shield: shield.length, of: files.length, open: openNear.map(([f, s]) => `${FILES[f]} (${s})`), attackers: attackers.map(s => pc(b, s)), defenders: defenders.map(s => pc(b, s)), phrases };
}

// ---- pieces far from both kings, and long lines
export function activity(b, color) {
  const myK = b.king(color), opK = b.king(!color), side = SIDE(color);
  const offside = [], lines = [];
  for (const [s, p] of b.pieces()) {
    if (isWhite(p) !== color) continue;
    const t = p.toLowerCase(); if ('kp'.includes(t)) continue;
    const nearKing = opK != null && b.attacks(s).some(q => dist(q, opK) <= 1);
    if (myK != null && opK != null && dist(s, myK) >= 4 && dist(s, opK) >= 4 && !nearKing) offside.push(pc(b, s));
    if ('brq'.includes(t)) {
      const dirs = { b: [[1, 1], [1, -1], [-1, 1], [-1, -1]], r: [[1, 0], [-1, 0], [0, 1], [0, -1]], q: [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]] }[t];
      for (const [df, dr] of dirs) {
        let f = (s & 7) + df, r = (s >> 3) + dr; const hit = [];
        while (f >= 0 && f < 8 && r >= 0 && r < 8 && hit.length < 2) { const q = r * 8 + f; if (b.at(q)) hit.push(q); f += df; r += dr; }
        if (hit.length === 2 && hit.every(q => isWhite(b.at(q)) !== color)) {
          const [a, c] = hit;
          if (VAL[b.pieceType(c)] >= 5 && VAL[b.pieceType(c)] > VAL[b.pieceType(a)]) lines.push(`the ${pc(b, s)} lines up with the ${pc(b, a)} and the ${NAME[b.pieceType(c)]} on ${sqName(c)} behind it`);
        }
      }
      if ('rq'.includes(t)) {
        const f = s & 7; let pawn = false; for (let r = 0; r < 8; r++) if (b.pieceType(r * 8 + f) === 'p') pawn = true;
        if (!pawn) lines.push(`the ${pc(b, s)} owns the open ${FILES[f]}-file`);
      }
    }
  }
  const phrases = [];
  if (offside.length) phrases.push(`${side}'s ${offside.join(', ')} ${offside.length > 1 ? 'are' : 'is'} far from both kings`);
  phrases.push(...lines.map(l => /^[a-h](?:[1-8]|x)/.test(l) ? l : l[0].toUpperCase() + l.slice(1)));
  return { side, offside, lines, phrases };
}

// ---- what a quiet move is for, when it captures and attacks nothing
export function quietIdea(board, m, pv = []) {
  const mover = board.turn, t = board.pieceType(m.from), after = board.copy(); after._push(m);
  const out = [];
  if (t === 'p') {
    const hit = after.attacks(m.to).filter(q => after.pieceType(q) === 'p' && isWhite(after.at(q)) !== mover);
    if (hit.length) out.push(`challenges the pawn on ${hit.map(sqName).join(' and ')} (a pawn break)`);
  }
  if ('rq'.includes(t)) { const f = m.to & 7; let pawn = false; for (let r = 0; r < 8; r++) if (after.pieceType(r * 8 + f) === 'p') pawn = true; if (!pawn && (m.from & 7) !== f) out.push(`takes the open ${FILES[f]}-file`); }
  const b = board.copy(); let n = 0;
  for (const x of pv.slice(0, 5)) { if (!b.isLegal(x)) break; b._push(x); n++; }
  const k0 = kingSafety(board, !mover), k1 = n >= 3 ? kingSafety(b, !mover) : null;
  if (k0 && k1 && k1.score >= k0.score + 1 && k1.level !== k0.level) out.push(`starts opening up ${SIDE(!mover)}'s king (from ${k0.level} to ${k1.level} a few moves later)`);
  const gain = after.attacks(m.to).length - board.attacks(m.from).length;
  if (!out.length && t !== 'p' && t !== 'k' && gain >= 3) out.push(`puts the ${NAME[t]} on a better square (${gain} more squares)`);
  return out;
}

// ---- what the side would face if it passed (the threat its move has to meet)
export async function passTest(eng, board, depth) {
  const mover = board.turn;
  if (board.isCheck()) return null;
  const pass = asTurn(board, !mover);
  if (pass.legal().length === 0 || pass.isCheck()) return null;
  const l = (await eng.lines(pass, 1, null, depth))[0]; if (!l) return null;
  const [d] = describe(pass, l.pv[0]);
  return { by: SIDE(!mover), move: d.san, does: d.phrases, line: pass.variationSan(l.pv.slice(0, 6)), win: winPct(l.score, mover), outcome: swingPhrase(lineOutcome(pass, l.pv, mover, 8), SIDE(mover)) };
}

// ---- natural moves a human would look at
export function safeSquares(b, s) {
  const color = isWhite(b.at(s)), t = asTurn(b, color);
  if (t.isCheck() && t.turn !== b.turn) return 9;
  let n = 0;
  for (const m of t.legal()) { if (m.from !== s) continue; if (t.isCapture(m) && see(t, m) >= 0) { n++; continue; } const a = t.copy(); a._push(m); if (!enPrise(a, color).has(m.to)) n++; }
  return n;
}
function naturalMoves(board) {
  const mover = board.turn, hang = enPrise(board, mover), scored = [];
  const cramped = board.pieces().filter(([q, p]) => isWhite(p) !== mover && 'nbrq'.includes(p.toLowerCase())).map(([q]) => [q, safeSquares(board, q)]).filter(([, n]) => n <= 3 && n >= 1);
  for (const m of board.legal()) {
    let s = 0, why = '';
    const t = board.pieceType(m.from);
    const after = board.copy(); after._push(m);
    const ownHang = enPrise(after, mover);
    if (ownHang.has(m.to) && ownHang.get(m.to)[1] >= 2 && !after.isCheckmate()) continue;   // just hangs it: nobody is tempted
    if (board.isCapture(m)) { const g = see(board, m); if (g < 0) continue; s = 4 + (board.at(m.to) ? VAL[board.pieceType(m.to)] : 1) + (g > 0 ? 2 : 0); why = g > 0 ? 'grabs material' : 'trades'; }
    if (board.givesCheck(m)) { s += 3; why = why || 'gives check'; }
    if (hang.has(m.from)) { s += 3 + VAL[t]; why = why || `saves the ${NAME[t]}`; }
    for (const [q, n] of cramped) { if (!after.at(q)) continue; const n2 = safeSquares(after, q); if (n2 === 0) { s += 4 + VAL[after.pieceType(q)] / 3; why = why || `tries to trap the ${NAME[after.pieceType(q)]} on ${sqName(q)}`; } }
    if (t === 'p' && !board.isCapture(m) && after.attacks(m.to).some(q => after.pieceType(q) === 'p' && isWhite(after.at(q)) !== mover)) { s += 1; why = why || 'challenges a pawn'; }
    const before = board.attacks(m.from);
    const hits = after.attacks(m.to).filter(q => !before.includes(q) && after.at(q) && isWhite(after.at(q)) !== mover && after.pieceType(q) !== 'p' && VAL[after.pieceType(q)] > (t === 'p' ? 1 : VAL[t] - 1));
    if (hits.length) { s += 2 + Math.max(...hits.map(q => VAL[after.pieceType(q)])) / 3; why = why || `attacks the ${NAME[after.pieceType(hits[0])]} on ${sqName(hits[0])}`; }
    if (t === 'p' && hits.length) why = `hits the ${NAME[after.pieceType(hits[0])]} on ${sqName(hits[0])} with a pawn`;
    if (s > 0) scored.push([s, m, why]);
  }
  return scored.sort((a, b) => b[0] - a[0]);
}

// ---- why the obvious moves are worse than the engine's
export async function obviousFails(eng, board, skip, depth, max = 3) {
  const mover = board.turn, out = [];
  const best = (await eng.lines(board, 1, null, depth))[0];
  const bestWin = winPct(best.score, mover);
  for (const [, m, why] of naturalMoves(board)) {
    if (out.length >= max) break;
    if (skip.some(x => x && x.eq(m)) || m.eq(best.move)) continue;
    const l = (await eng.lines(board, 1, [m], depth))[0]; if (!l) continue;
    const w = winPct(l.score, mover);
    if (bestWin - w < 8) continue;
    const after = board.copy(); after._push(m);
    const reply = l.pv[1] ? describe(after, l.pv[1], board.isCapture(m) ? sqName(m.to) : null)[0] : null;
    out.push({ move: board.san(m), idea: why, reply: reply ? reply.san : null, reply_does: reply ? reply.phrases : [], line: board.variationSan(l.pv.slice(0, 7)),
      outcome: (o => (o.net <= -1 ? swingPhrase(o, SIDE(mover)) : null))(lineOutcome(board, l.pv, mover, 8)), eval: fmtScore(l.score), win: Math.round(w), drop: Math.round(bestWin - w) });
  }
  return { best: board.san(best.move), bestEval: fmtScore(best.score), bestWin: Math.round(bestWin), fails: out };
}

// ---- does a line give up material and still come out fine? (a sacrifice)
export function sacrifice(board, pv, score, plies = 14) {
  const mover = board.turn, b = board.copy();
  const start = material(b, mover) - material(b, !mover);
  let low = 0, lowAt = -1, played = [];
  for (let i = 0; i < Math.min(plies, pv.length); i++) {
    if (!b.isLegal(pv[i])) break;
    played.push(pv[i]); b._push(pv[i]);
    const bal = material(b, mover) - material(b, !mover) - start;
    if (bal < low) { low = bal; lowAt = i; }
  }
  const w = winPct(score, mover);
  const o = lineOutcome(board, played, mover, played.length);
  if (!(o.net <= -2 && w >= 45 && low <= -2)) return null;
  const end = o.net;
  const ksStart = kingSafety(board, !mover), ksEnd = kingSafety(b, !mover);
  const threats = [...enPrise(b, !mover).entries()].map(([s, [a]]) => `the ${pc(b, s)} (hit by the ${pc(b, a)})`);
  return { side: SIDE(mover), gives: swingPhrase(o, SIDE(mover)), line: board.variationSan(played), downBy: -end, win: Math.round(w),
    theirKingBefore: ksStart.level, theirKingAfter: ksEnd.level, theirKingFacts: ksEnd.phrases, threatsAtEnd: threats, endFen: b.fen() };
}

export function verdict(score, pov = true) {
  if (score.mate != null) return score.mate > 0 ? 'White has a forced mate' : 'Black has a forced mate';
  const cp = score.cp, a = Math.abs(cp), who = cp > 0 ? 'White' : 'Black';
  if (a < 30) return 'about equal';
  if (a < 90) return `${who} is slightly better`;
  if (a < 200) return `${who} is clearly better`;
  return `${who} is winning`;
}

// ---- everything for one move of a reviewed game
export async function moveFacts(eng, rec, book, opening, depth) {
  const board = new Pos(rec.fen_before), mover = board.turn, after = new Pos(rec.fen_after);
  const f = { kind: 'move', move: rec.san, side: rec.side, label: rec.label, win_before: Math.round(rec.win_before), win_after: Math.round(rec.win_after),
    eval_before: rec.eval_before, eval_after: rec.eval_after, does: rec.played.phrases, template: rec.explain, short_verdict: rec.less, reasons: rec.more };
  // your move next to the engine's (compare.js): why the better move is better, what's wrong with this one
  if (rec.compare) f.compare = { better_move: rec.compare.best, why_better: rec.compare.why, your_move: rec.compare.played, problems_with_your_move: rec.compare.problems, what_your_move_still_does: rec.compare.still, better_move_is_safe: rec.compare.best_safe };
  if (rec.label === 'book') { f.opening = opening || 'a known opening line'; return f; }
  // the teaching layer (EXPLAIN.md): who it's for, the capture ledger, severity, certainty, difficulty, the lesson
  const aud = audience(), good = ['best', 'excellent', 'great', 'brilliant', 'good'].includes(rec.label);
  f.audience = aud;
  const led = captureLedger(board, Move.fromUci(rec.uci));
  if (led) { f.capture_ledger = led; f.capture_ledger_text = ledgerText(led, rec.side, aud, good); }
  const sev = severity(rec); if (sev && sev.level !== 'small') f.severity = sev.text;
  const cert = certainty(rec); if (cert.length) f.engine_certainty = cert;
  const dif = difficulty(rec); if (dif) f.why_hard_to_find = dif;
  if (rec.if_taken) f.if_they_take_the_offer = { take: rec.if_taken.take, answer: rec.if_taken.answer.san, answer_does: rec.if_taken.answer.phrases, line: rec.if_taken.line, mate_in: rec.if_taken.mate_in, win: rec.if_taken.win };
  const les = lesson(rec, aud, led); if (les) f.lesson = les;
  const qi = quietIdea(board, Move.fromUci(rec.uci), [Move.fromUci(rec.uci), ...(rec.punish ? rec.punish.pv.map(Move.fromUci) : [])]);
  if (qi.length && (rec.is_best || ['best', 'great', 'brilliant'].includes(rec.label))) f.quiet_idea = qi;   // a slip's own idea lives in compare
  if (rec.played.mate) { f.checkmate = true; return f; }
  const p = rec.punish, bt = rec.better;
  if (rec.hanging.length) f.leaves_hanging = rec.hanging.filter(h => h.new || h.moved_piece).map(h => `the ${h.piece} on ${h.square} (hit by ${h.attacker})`);
  if (p) f.their_best_answer = { move: p.reply.san, does: p.reply.phrases, line: p.line, result: swingPhrase(p.outcome, rec.side), mate_in: p.mate_in, if_it_runs: p.if_runs ? `${p.if_runs.run}, then ${p.if_runs.then.san} ${join(p.if_runs.then.phrases)}` : null };
  if (!rec.is_best) f.engine_move = { move: bt.move.san, does: bt.move.phrases, line: bt.line, result: swingPhrase(bt.outcome, rec.side), mate_in: bt.mate_in };
  const pt = await passTest(eng, board, depth);
  if (pt && winPct(await bestScore(eng, board, depth), mover) - pt.win >= 8) f.threat_if_they_had_passed = { by: pt.by, move: pt.move, does: pt.does, line: pt.line, result: pt.outcome };
  const ksB = kingSafety(board, mover), ksA = kingSafety(after, mover), oB = kingSafety(board, !mover), oA = kingSafety(after, !mover);
  if (ksA && ksB && ksA.score > ksB.score + 0.9) f.own_king_weaker = { before: ksB.level, after: ksA.level, facts: ksA.phrases };
  if (oA && oB && oA.score > oB.score + 0.9) f.their_king_weaker = { before: oB.level, after: oA.level, facts: oA.phrases };
  f.after_move = { kings: [kingSafety(after, true), kingSafety(after, false)].filter(Boolean).map(k => `${k.side} king: ${k.level}`),
    activity: [...activity(after, true).phrases, ...activity(after, false).phrases].slice(0, 5) };
  if (['best', 'excellent', 'great', 'brilliant', 'good'].includes(rec.label)) {
    const obv = await obviousFails(eng, board, [Move.fromUci(rec.uci)], depth, 2);
    if (obv.fails.length) f.obvious_moves_that_fail = obv.fails.map(x => ({ move: x.move, idea: x.idea, answer: x.reply, answer_does: x.reply_does, result: x.outcome, eval: x.eval }));
    const pv = [Move.fromUci(rec.uci), ...(p ? p.pv.map(Move.fromUci) : [])];
    const sc = sacrifice(board, pv, await bestScore(eng, board, depth));
    if (sc) f.sacrifice = sc;
  }
  if (p && p.pv.length >= 2) {
    const b2 = after.copy(); b2._push(Move.fromUci(p.pv[0]));
    const nx = Move.fromUci(p.pv[1]);
    if (b2.isLegal(nx)) { const [d] = describe(b2, nx); f.next_idea = { after: p.reply.san, then: d.san, does: d.phrases }; }
  }
  return f;
}
async function bestScore(eng, board, depth) { return (await eng.lines(board, 1, null, depth))[0].score; }

// ---- a single position (scan, or "why is this better?")
export async function positionFacts(eng, board, depth) {
  const mover = board.turn;
  const lines = await eng.lines(board, 3, null, depth);
  const top = lines.map(l => { const [d] = describe(board, l.pv[0]); return { move: d.san, does: [...d.phrases, ...quietIdea(board, l.pv[0], l.pv)], eval: fmtScore(l.score), line: board.variationSan(l.pv.slice(0, 10)) }; });
  const f = { kind: 'position', to_move: SIDE(mover), eval: fmtScore(lines[0].score), verdict: verdict(lines[0].score), top_moves: top,
    material: { White: material(board, true), Black: material(board, false) },
    kings: [kingSafety(board, true), kingSafety(board, false)].filter(Boolean).map(k => ({ side: k.side, level: k.level, facts: k.phrases })),
    activity: [activity(board, true), activity(board, false)].map(a => ({ side: a.side, facts: a.phrases })) };
  const pt = await passTest(eng, board, depth);
  if (pt) f.if_side_to_move_passed = { by: pt.by, move: pt.move, does: pt.does, line: pt.line, result: pt.outcome, eval_shift: Math.round(winPct(lines[0].score, mover) - pt.win) };
  const obv = await obviousFails(eng, board, [], depth, 3);
  f.obvious_moves_that_fail = obv.fails.map(x => ({ move: x.move, idea: x.idea, answer: x.reply, answer_does: x.reply_does, result: x.outcome, eval: x.eval }));
  const sc = sacrifice(board, lines[0].pv, lines[0].score); if (sc) f.sacrifice = sc;
  return f;
}

// ---- plain bullets (used when Claude isn't available, and as Claude's input)
export function bullets(f) {
  const out = [], cap = s => s && !/^[a-h](?:[1-8]|x)/.test(s) ? s[0].toUpperCase() + s.slice(1) : s;
  if (f.kind === 'position') {
    out.push(`${cap(f.verdict)} (${f.eval}). ${f.to_move} to move.`);
    const t = f.top_moves[0]; out.push(`Engine's choice: ${t.move}${t.does.length ? ', which ' + join(t.does) : ''}. Line: ${t.line}`);
    if (f.sacrifice) out.push(`It's a sacrifice: in that line ${f.sacrifice.gives}, and the engine still likes it because ${join(f.sacrifice.theirKingFacts.slice(0, 2))}.`);
    for (const k of f.kings) if (k.level !== 'safe') out.push(`${k.side}'s king is ${k.level}: ${join(k.facts.slice(0, 2))}.`);
    for (const a of f.activity) for (const x of a.facts.slice(0, 2)) out.push(cap(x) + '.');
    if (f.if_side_to_move_passed && f.if_side_to_move_passed.eval_shift >= 5) out.push(`If ${f.to_move} just waited, ${f.if_side_to_move_passed.by} would play ${f.if_side_to_move_passed.move} (${f.if_side_to_move_passed.line}).`);
    for (const x of f.obvious_moves_that_fail) out.push(`${x.move} (${x.idea}) doesn't work: ${x.answer ? 'the answer is ' + x.answer + (x.answer_does.length ? ', which ' + join(x.answer_does) : '') : 'it falls short'}${x.result ? '; ' + x.result : ''} (${x.eval}).`);
    return out;
  }
  if (f.opening) { out.push(`Book move: ${f.opening}. Known theory, nothing to explain here.`); return out; }
  if (f.checkmate) return ['Checkmate. Game over.'];
  if (f.short_verdict) out.push(f.short_verdict, ...(f.reasons || [])); else out.push(f.template);
  if (f.severity && !(f.reasons || []).some(x => x.includes("engine's line ("))) out.push(f.severity);
  if (f.capture_ledger_text) out.push(f.capture_ledger_text);
  if (f.why_hard_to_find) out.push(`Hard to find: ${join(f.why_hard_to_find)}.`);
  if (f.engine_certainty) out.push(...f.engine_certainty);
  if (f.quiet_idea) out.push(`The idea: it ${join(f.quiet_idea)}.`);
  if (f.threat_if_they_had_passed) { const t = f.threat_if_they_had_passed, good = ['best', 'excellent', 'great', 'brilliant', 'good'].includes(f.label);
    out.push(`${good ? 'It meets a real threat: ' : 'Something to watch: '}if ${f.side} had done nothing, ${t.by} would play ${t.move}${t.does.length ? ', which ' + join(t.does) : ''}.`); }
  if (f.own_king_weaker) out.push(`It loosens ${f.side}'s own king: ${join(f.own_king_weaker.facts.slice(0, 2))}.`);
  if (f.their_king_weaker) out.push(`It opens up the other king: ${join(f.their_king_weaker.facts.slice(0, 2))}.`);
  if (f.sacrifice) out.push(`It's a sacrifice: ${f.sacrifice.gives} in the engine's line, but the other king ends up ${f.sacrifice.theirKingAfter}.`);
  if (f.next_idea && f.next_idea.does.length && !f.compare) out.push(`After ${f.next_idea.after}, the idea is ${f.next_idea.then}, which ${join(f.next_idea.does)}.`);
  if (f.obvious_moves_that_fail) for (const x of f.obvious_moves_that_fail) out.push(`${x.move} looks natural (${x.idea}) but ${x.answer ? x.answer + (x.answer_does.length ? ' ' + join(x.answer_does) : ' answers it') : 'falls short'}${x.result ? '; ' + x.result : ''}.`);
  // never "better" without the next moves
  if (f.engine_move && f.engine_move.line && !(f.reasons || []).some(x => x.includes('Its line:'))) out.push(`The engine's line with ${f.engine_move.move}: ${f.engine_move.line}.`);
  if (f.lesson) out.push(`Lesson: ${f.lesson}`);
  return out;
}
