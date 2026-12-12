// Port of engine v0 (engine.py). Same facts, same labels, same explanation text.
import { Pos, Move, VAL, NAME, sqName, parseSq, pyRound, fix0 } from './pos.js';
import { compareMoves } from './compare.js';

export const SIDE = c => (c ? 'White' : 'Black');
const VAL_BY_NAME = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 100 };

// ---------------------------------------------------------------- eval
export function povScore(score, color) {    // score is white-POV {cp}|{mate}
  if (score.mate != null) return { mate: color ? score.mate : -score.mate };
  return { cp: color ? score.cp : -score.cp };
}
export function winPct(score, color) {
  const s = povScore(score, color);
  if (s.mate != null) return s.mate > 0 ? 100 : 0;
  const cp = Math.max(-1500, Math.min(1500, s.cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}
export function fmtScore(score) {
  if (score.mate != null) return (score.mate > 0 ? '+' : '-') + 'M' + Math.abs(score.mate);
  const v = score.cp / 100;
  return (v >= 0 ? '+' : '-') + Math.abs(v).toFixed(2);
}

// ---------------------------------------------------------------- tactics helpers
export function see(b, m) {
  let gain = b.isEp(m) ? 1 : (b.at(m.to) ? VAL[b.pieceType(m.to)] : 0);
  if (m.promo) gain += VAL[m.promo] - 1;
  const after = b.copy(); after._push(m);
  let best = 0;
  const replies = after.legal().filter(x => x.to === m.to && after.isCapture(x));
  if (replies.length) {
    replies.sort((x, y) => VAL[after.pieceType(x.from)] - VAL[after.pieceType(y.from)]);
    best = Math.max(0, see(after, replies[0]));
  }
  return gain - best;
}
export function asTurn(b, color) {
  if (b.turn === color) return b;
  const c = b.copy(); c.turn = color; c.ep = null; c._legal = null; return c;
}
// {square: [attackerSquare, gain]} as a Map in insertion order
export function enPrise(board, color) {
  const b = asTurn(board, !color), out = new Map();
  if (b.turn !== board.turn && board.isCheck()) return out;
  for (const m of b.legal()) {
    if (!b.isCapture(m) || b.isEp(m)) continue;
    const v = b.at(m.to);
    if (!v || (v === v.toUpperCase()) !== color || b.pieceType(m.to) === 'k') continue;
    const g = see(b, m);
    if (g > 0 && (!out.has(m.to) || g > out.get(m.to)[1])) out.set(m.to, [m.from, g]);
  }
  return out;
}
const pname = (b, s) => NAME[b.pieceType(s)];
function forkTargets(b, s) {
  const me = b.at(s), myC = me === me.toUpperCase(), out = [];
  for (const t of b.attacks(s)) {
    const p = b.at(t); if (!p) continue;
    const pc = p === p.toUpperCase(); if (pc === myC) continue;
    const loose = b.attackers(pc, t).length === 0, pt = b.pieceType(t);
    if (pt === 'k' || VAL[pt] > VAL[b.pieceType(s)] || (loose && pt !== 'p')) out.push(t);
  }
  return out;
}
function newPins(before, after, victim) {
  const out = [];
  for (const [s, p] of after.pieces()) {
    if ((p === p.toUpperCase()) !== victim || 'kp'.includes(p.toLowerCase())) continue;
    if (after.isPinned(victim, s)) {
      if (before.at(s) === p && before.isPinned(victim, s)) continue;
      const ray = after.pinRay(victim, s);
      const pinner = ray.find(q => { const x = after.at(q); return x && (x === x.toUpperCase()) !== victim && 'brq'.includes(x.toLowerCase()); });
      out.push([s, pinner === undefined ? null : pinner]);
    }
  }
  return out;
}
function canBeSaved(b, s) {
  const color = b.turn;
  for (const m of b.legal()) {
    const dest = m.from === s ? m.to : s;
    if (m.from === s && b.isCapture(m) && see(b, m) >= 0) return true;
    const a = b.copy(); a._push(m);
    if (!enPrise(a, color).has(dest)) return true;
  }
  return false;
}
// the first n moves of a line, keeping their move numbers ("3. d4 exd4 4. c3"), never a dangling "4."
export function firstMoves(line, n) {
  const out = []; let k = 0;
  for (const t of String(line).split(/\s+/)) { if (/^\d+\.+$/.test(t)) { if (k < n) out.push(t); continue; } if (k++ >= n) break; out.push(t); }
  return out.join(' ');
}
export const join = ph => { ph = ph.filter(Boolean); if (!ph.length) return ''; return ph.length === 1 ? ph[0] : ph.slice(0, -1).join(', ') + ' and ' + ph[ph.length - 1]; };

export function describe(board, m, prevCap = null) {
  const mover = board.turn, after = board.copy(); after._push(m);
  const d = { san: board.san(m), phrases: [], capture: null, check: after.isCheck(), mate: after.isCheckmate(), fork: [], threats: [], pins: [], traps: [], mate_threat: null, to: sqName(m.to) };
  const ph = d.phrases;
  if (board.isCapture(m)) {
    const victim = board.isEp(m) ? 'p' : board.pieceType(m.to), gain = see(board, m), rec = prevCap === sqName(m.to);
    d.capture = { piece: NAME[victim], square: sqName(m.to), gain, recapture: rec };
    if (rec) ph.push(`takes back on ${sqName(m.to)}`);
    else if (gain >= VAL[victim] && victim !== 'p') ph.push(`wins the ${NAME[victim]} on ${sqName(m.to)} for free`);
    else if (gain > 0) ph.push(`wins the ${NAME[victim]} on ${sqName(m.to)}`);
    else ph.push(`takes the ${NAME[victim]} on ${sqName(m.to)}`);
  }
  if (d.mate) { ph.push('is checkmate'); return [d, after]; }
  const ownHang = enPrise(after, mover); let covered = new Set();
  if (!ownHang.has(m.to) || after.isCheck()) {
    const f = forkTargets(after, m.to);
    if (f.length >= 2) {
      d.fork = f.map(sqName); covered = new Set(f);
      ph.push('forks the ' + f.map(t => after.pieceType(t) === 'k' ? 'king' : `${pname(after, t)} on ${sqName(t)}`).join(' and the '));
    }
  }
  if (d.check && !d.fork.length) ph.push('gives check');
  const bh = enPrise(board, !mover), ah = enPrise(after, !mover), attacked = [];
  const items = [...ah.entries()].sort((x, y) => y[1][1] - x[1][1]);
  for (const [s, [att, g]] of items) {
    if (bh.has(s) && board.at(s) === after.at(s) && bh.get(s)[0] === att) continue;
    if (after.pieceType(s) === 'p' && g <= 1) continue;
    const t = { square: sqName(s), piece: NAME[after.pieceType(s)], attacker: sqName(att), gain: g, discovered: att !== m.to && !after.attacks(m.to).includes(s) };
    d.threats.push(t);
    const trapped = !after.isCheck() && VAL[after.pieceType(s)] >= 3 && !canBeSaved(after, s);
    if (trapped) { d.traps.push(t); ph.push(`traps the ${t.piece} on ${t.square} (it has no safe square)`); }
    else if (covered.has(s)) continue;
    else if (t.discovered) ph.push(`uncovers the ${pname(after, att)} on ${sqName(att)}, which now attacks the ${t.piece} on ${t.square}`);
    else attacked.push(`the ${t.piece} on ${t.square}`);
  }
  if (attacked.length) ph.push('attacks ' + attacked.join(' and '));
  for (const [s, pinner] of newPins(board, after, !mover)) {
    d.pins.push({ square: sqName(s), piece: pname(after, s), pinner: pinner != null ? sqName(pinner) : null });
    ph.push(`pins the ${pname(after, s)} on ${sqName(s)} to the king`);
  }
  if (!d.check) {
    const b2 = asTurn(after, mover);
    for (const x of b2.legal()) {
      if (b2.givesCheck(x)) {
        const c = b2.copy(); c._push(x);
        if (c.isCheckmate()) { d.mate_threat = b2.san(x); ph.push(`threatens ${b2.san(x)}`); break; }
      }
    }
  }
  return [d, after];
}

function counter(xs) { const c = new Map(); for (const x of xs) c.set(x, (c.get(x) || 0) + 1); return c; }
function minus(a, b) { const out = []; for (const [k, v] of a) { const n = v - (b.get(k) || 0); for (let i = 0; i < n; i++) out.push(k); } return out; }
export function lineOutcome(board, pv, pov, maxPlies = 8) {
  const b = board.copy(); const won = [], lost = []; let last = null;
  for (const mv of pv.slice(0, maxPlies)) {
    if (!b.isLegal(mv)) break;
    const mover = b.turn; last = null;
    if (b.isCapture(mv)) { const v = b.isEp(mv) ? 'p' : b.pieceType(mv.to); (mover === pov ? won : lost).push(v); last = mv.to; }
    if (mv.promo) (mover === pov ? won : lost).push('promo');
    b._push(mv);
  }
  for (let i = 0; i < 6; i++) {
    if (last == null) break;
    const rec = b.legal().filter(m => m.to === last && b.isCapture(m) && see(b, m) >= 0);
    if (!rec.length) break;
    rec.sort((x, y) => VAL[b.pieceType(x.from)] - VAL[b.pieceType(y.from)]);
    (b.turn === pov ? won : lost).push(b.pieceType(rec[0].to));
    b._push(rec[0]);
  }
  const cw = counter(won), cl = counter(lost);
  const nw = minus(cw, cl), nl = minus(cl, cw);
  const v = xs => xs.reduce((s, x) => s + (x === 'promo' ? 8 : VAL[x]), 0);
  return { won: nw.map(x => x === 'promo' ? x : NAME[x]), lost: nl.map(x => x === 'promo' ? x : NAME[x]), net: v(nw) - v(nl) };
}
export function names(pieces) {
  const c = counter(pieces), parts = [];
  for (const n of ['promo', 'queen', 'rook', 'bishop', 'knight', 'pawn']) {
    const k = c.get(n) || 0;
    if (k) parts.push(n === 'promo' ? 'a new queen' : (k === 1 ? 'a ' + n : `${k} ${n}s`));
  }
  return join(parts);
}
export function swingPhrase(o, side) {
  const minor = ['bishop', 'knight'];
  if (o.net <= -1) {
    if (o.lost.length === 1 && o.lost[0] === 'rook' && o.won.length === 1 && minor.includes(o.won[0])) return `${side} loses the exchange (a rook for a ${o.won[0]})`;
    return `${side} loses ${names(o.lost)}` + (o.won.length ? ` for ${names(o.won)}` : '');
  }
  if (o.net >= 1) {
    if (o.won.length === 1 && o.won[0] === 'rook' && o.lost.length === 1 && minor.includes(o.lost[0])) return `${side} wins the exchange (a rook for a ${o.lost[0]})`;
    return `${side} wins ${names(o.won)}` + (o.lost.length ? ` for ${names(o.lost)}` : '');
  }
  return null;
}
const mateIn = (score, color) => { const s = povScore(score, color); return s.mate != null && s.mate > 0 ? s.mate : null; };

// ---------------------------------------------------------------- one move
export async function reviewMove(eng, book, board, move, prev, prev2 = null) {
  const mover = board.turn, you = SIDE(mover), opp = SIDE(!mover);
  const lines = await eng.lines(board);
  const best = lines[0];
  const wpBest = winPct(best.score, mover);
  const wpSecond = lines.length > 1 ? winPct(lines[1].score, mover) : null;
  const prevCap = prev ? prev.capture_sq : null;
  const [played, after] = describe(board, move, prevCap);

  let replyLines = null, wpPlayed, scoreAfter;
  if (after.isCheckmate()) { wpPlayed = 100; scoreAfter = null; }
  else if (after.isGameOver()) { wpPlayed = 50; scoreAfter = null; }
  else { replyLines = await eng.lines(after); scoreAfter = replyLines[0].score; wpPlayed = winPct(scoreAfter, mover); }
  const isBest = move.eq(best.move);
  const loss = isBest ? 0 : Math.max(0, wpBest - wpPlayed);

  const hb = enPrise(board, mover), ha = enPrise(after, mover), hanging = [];
  for (const [s, [att, g]] of ha) {
    const origin = s === move.to ? move.from : s;
    hanging.push({ piece: NAME[after.pieceType(s)], square: sqName(s), attacker: sqName(att), new: !hb.has(origin), moved_piece: s === move.to, value: g });
  }

  let punish = null;
  if (replyLines) {
    const pv = replyLines[0].pv, s = povScore(replyLines[0].score, !mover);
    const [r1, a1] = describe(after, pv[0], played.capture ? played.to : null);
    punish = { reply: r1, line: after.variationSan(pv.slice(0, 8)), outcome: lineOutcome(board, [move, ...pv], mover, 9),
      mate_in: s.mate != null && s.mate > 0 ? s.mate : null, followup: null, if_runs: null, pv: pv.map(m => m.uci()) };
    if (pv.length >= 3) {
      const b2 = a1.copy(); b2._push(pv[1]);
      if (b2.isLegal(pv[2])) punish.followup = describe(b2, pv[2], a1.isCapture(pv[1]) ? sqName(pv[1].to) : null)[0];
    }
    const direct = r1.threats.filter(t => !t.discovered && !r1.traps.includes(t) && VAL_BY_NAME[t.piece] >= 3);
    if (direct.length && loss >= 10 && pv.length >= 2) {
      const tsq = parseSq(direct[0].square);
      const givesUp = pv[1].from === tsq && a1.isCapture(pv[1]) && see(a1, pv[1]) < 0;
      if (pv[1].from !== tsq || givesUp) {
        const runs = a1.legal().filter(m => m.from === tsq && !(a1.isCapture(m) && see(a1, m) < 0));
        if (runs.length) {
          const rl = (await eng.lines(a1, 1, runs, Math.max(10, eng.depth - 4)))[0];
          if (rl.pv.length >= 2) {
            const b3 = a1.copy(), runSan = b3.san(rl.pv[0]);
            b3._push(rl.pv[0]);
            const nxt = describe(b3, rl.pv[1], a1.isCapture(rl.pv[0]) ? sqName(rl.pv[0].to) : null)[0];
            punish.if_runs = { piece: direct[0].piece, run: runSan, then: nxt, outcome: lineOutcome(board, [move, pv[0], ...rl.pv], mover) };
          }
        }
      }
    }
  }

  const bd = describe(board, best.move, prevCap)[0];
  const better = { move: bd, line: board.variationSan(best.pv.slice(0, 8)), outcome: lineOutcome(board, best.pv, mover), mate_in: mateIn(best.score, mover), pv: best.pv.map(m => m.uci()) };

  let label = null;
  for (const [n, cap] of [['best', 0], ['excellent', 2], ['good', 5], ['inaccuracy', 10], ['mistake', 20]]) if (loss <= cap) { label = n; break; }
  label = label || 'blunder';
  if (!isBest && label === 'best') label = 'excellent';
  const gap = wpSecond != null ? wpBest - wpSecond : null;
  const recapture = !!(played.capture && played.capture.recapture);
  const sac = hanging.filter(h => h.piece !== 'pawn' && h.value >= 2);
  const maxBy = (xs, f) => xs.reduce((a, x) => (f(x) > f(a) ? x : a), xs[0]);
  if (book.has(after.epd()) && loss < 10) label = 'book';
  else if (prev && prev.loss >= 5 && loss >= 10 && wpPlayed >= 40) label = 'miss';
  else if (loss <= 5 && sac.length && !board.isCheck() && wpPlayed >= 50 && wpBest < 97.5) {
    const top = maxBy(sac, h => h.value);
    const saving = hb.has(move.from) && hb.get(move.from)[1] >= top.value;
    const grab = played.capture && VAL_BY_NAME[played.capture.piece] >= top.value;
    const stale = prev2 && prev2.hanging.some(h => h.square === top.square && !top.moved_piece);
    if (!saving && !grab && !stale) label = 'brilliant';
  }
  if (label === 'best' && isBest && gap != null && gap >= 15 && !recapture) label = 'great';
  // winning, and this lets it slip to about a draw: a missed win (chess.com calls it a Miss), not a blunder
  let missedWin = false;
  if ((label === 'blunder' || label === 'mistake') && wpBest >= 80 && wpPlayed >= 35 && wpPlayed <= 65) { label = 'miss'; missedWin = true; }
  // mates override the percentages: when you're already losing, win% can't tell "lost slowly" from "mated next move"
  let mateFlag = null;
  if (!isBest && scoreAfter) {
    const pa = povScore(scoreAfter, mover), pb = povScore(best.score, mover);
    const matedAfter = pa.mate != null && pa.mate < 0 ? -pa.mate : null, matedBest = pb.mate != null && pb.mate < 0 ? -pb.mate : null;
    const RANK = { book: 0, brilliant: 0, great: 0, best: 0, excellent: 1, good: 2, inaccuracy: 3, mistake: 4, miss: 4, blunder: 5 };
    const atLeast = l => { if (RANK[l] > RANK[label]) label = l; };
    // only a blunder if the side still had real chances; when it was already lost, the win% label stands
    if (matedAfter != null && matedBest == null) { if (wpBest >= 10) atLeast('blunder'); mateFlag = { kind: 'unavoidable', n: matedAfter }; }
    else if (matedAfter != null && matedBest != null && matedBest > matedAfter) { atLeast(matedBest - matedAfter >= 2 ? 'mistake' : 'inaccuracy'); mateFlag = { kind: 'sooner', n: matedAfter, could: matedBest }; }
  }

  const rec = {
    ply: board.ply() + 1, move_no: board.full, side: you, san: played.san, uci: move.uci(),
    label, win_before: pyRound(wpBest, 1), win_after: pyRound(wpPlayed, 1), loss: pyRound(loss, 1),
    gap_to_second: gap != null ? pyRound(gap, 1) : null,
    eval_before: fmtScore(best.score), eval_after: scoreAfter ? fmtScore(scoreAfter) : null,
    is_best: isBest, played, hanging, better, punish,
    capture_sq: played.capture ? played.to : null, fen_before: board.fen(), fen_after: after.fen(), mate_flag: mateFlag, missed_win: missedWin,
  };
  if (label === 'brilliant') {
    const sq = parseSq(maxBy(sac, h => h.value).square);
    const takes = after.legal().filter(m => m.to === sq && after.isCapture(m)).sort((x, y) => VAL[after.pieceType(x.from)] - VAL[after.pieceType(y.from)]);
    if (takes.length) {
      const b2 = after.copy(), takeSan = after.san(takes[0]); b2._push(takes[0]);
      if (!b2.isGameOver()) {
        const l2 = (await eng.lines(b2, 1))[0];
        const first = describe(b2, l2.pv[0])[0];
        rec.if_taken = { take: takeSan, answer: first, line: takeSan + ' ' + b2.variationSan(l2.pv.slice(0, 8)),
          outcome: lineOutcome(board, [move, takes[0], ...l2.pv], mover, 10), mate_in: mateIn(l2.score, mover), win: pyRound(winPct(l2.score, mover), 1) };
        if (rec.if_taken.win < 45) { rec.label = loss <= 2 ? 'excellent' : 'good'; delete rec.if_taken; }
      }
    }
    // no concrete line that shows the offer works: don't call it brilliant (EXPLAIN.md)
    if (rec.label === 'brilliant' && !rec.if_taken) rec.label = isBest ? 'best' : 'excellent';
  }
  rec.eyes = eyes(after, rec);
  // your move next to the engine's: the "why" behind "X was better" (compare.js, no extra engine time)
  if (!isBest && replyLines && label !== 'book') { try { rec.compare = compareMoves(board, move, [move, ...replyLines[0].pv], best.move, best.pv); } catch (e) { console.error(e); } }
  const ex = explain(rec, you, opp);
  rec.explain = ex.text; rec.less = ex.less; rec.more = ex.more;
  return rec;
}

// ---------------------------------------------------------------- eyes
export function eyes(after, r) {
  const out = {}, p = r.played;
  const put = (sq, state, look) => { if (!(sq in out)) out[sq] = { state, look_at: look }; };
  if (p.check) put(sqName(after.king(after.turn)), 'nervous', sqName(after.checkers()[0]));
  if (p.fork.length >= 2) { put(p.to, 'darting', p.fork); out[p.to].mark = 'fork'; for (const t of p.fork) put(t, 'nervous', p.to); }
  for (const t of p.traps) put(t.square, 'stuck', t.attacker);
  for (const t of p.threats) { put(t.square, 'nervous', t.attacker); put(t.attacker, 'smug', t.square); }
  for (const pin of p.pins) { put(pin.square, 'stuck', pin.pinner); out[pin.square].mark = 'pin'; }
  for (const h of r.hanging) { if (h.piece === 'pawn' && r.loss < 5) continue; put(h.square, 'nervous', h.attacker); }
  if (r.punish && r.loss >= 5) for (const t of r.punish.reply.threats) put(t.square, 'worried', r.punish.reply.to);
  return out;
}

// ---------------------------------------------------------------- the explanation (template v0)
// Returns { less, more, text }: `less` is the short verdict (the bubble), `more` the reasons behind "More", `text`
// both together. For a move that wasn't the engine's choice: what should have been played and why, then whether
// the move played still works and why not (EXPLAIN.md). No recap of the moves themselves.
export function explain(r, you, opp) {
  const out = s => { const t = typeof s === 'string' ? s : s.join(' '); return { less: t, more: [], text: t }; };
  const L = r.label, p = r.punish, b = r.better, played = r.played;
  const cap = s => /^[a-h](?:[1-8]|x)/.test(s) ? s : s[0].toUpperCase() + s.slice(1);
  const does = d => join(d.phrases);
  if (L === 'book') return out('A known opening move.');
  if (played.mate) return out('Checkmate.');
  if (r.mate_flag && p) {
    const mf = r.mate_flag, how = mf.n === 1 ? `${p.reply.san} is mate right away` : `${opp} has mate in ${mf.n}, starting with ${p.reply.san}`;
    if (mf.kind === 'unavoidable') return out(`Checkmate is now unavoidable: ${how}. ${cap(b.move.san)} was the way to stay in the game.`);
    return out(`It speeds up the mate: ${how}. ${cap(b.move.san)} holds out longer (mate in ${mf.could} instead).`);
  }
  if (['inaccuracy', 'mistake', 'blunder', 'miss', 'good'].includes(L)) {
    const c = r.compare, bm = b.move, pNet = p ? p.outcome.net : 0, sw = p ? swingPhrase(p.outcome, you) : null;
    const missedWin = b.mate_in || (b.outcome.net >= 1 && b.outcome.net > pNet);
    // the verdict: what should have been played, and whether the move played still works
    let less;
    const should = `${you} should have played ${bm.san}.`;
    if (L === 'miss') less = (r.missed_win ? `${you} was winning (${fix0(r.win_before)}%), and this lets it slip to about a draw. ` : `${opp} had just slipped and there was a way to punish it. `) + should;
    else if (L === 'good' && r.loss < 3) less = `${cap(bm.san)} was a hair better, but ${r.san} is fine too.`;
    else if (L === 'good') less = `${should} ${r.san} works too.`;
    else if (L === 'inaccuracy') less = `${should} ${r.san} is playable, but weaker.`;
    else {
      const why = p && p.mate_in ? `it allows mate in ${p.mate_in}` : pNet <= -1 && sw ? sw.replace(new RegExp(`^${you} `), 'it ') : '';
      less = `${should} ${r.san} doesn't work${L === 'mistake' && !why ? ' well' : ''}${why ? `: ${why}` : ''}.`;
    }
    const more = [];
    // why the better move
    if (b.mate_in) more.push(`Why ${bm.san}: it's a forced mate in ${b.mate_in} (${firstMoves(b.line, 4)}).`);
    else if (c && c.why.length) more.push(`Why ${bm.san}: it ${join(c.why.slice(0, 3))}.`);
    else if (bm.phrases.length) more.push(`Why ${bm.san}: it ${does(bm)}.`);
    else more.push(`Why ${bm.san}: the engine's reason runs deeper than one move. Its line: ${firstMoves(b.line, 4)}.`);
    if (missedWin && !b.mate_in && !(c && c.why.some(x => /^wins /.test(x)))) { const bs = swingPhrase(b.outcome, you); if (bs) more.push(`In that line ${bs}.`); }
    // what's wrong with the move played (or what it still does)
    if (p && p.mate_in) more.push(`${r.san}: it allows a forced mate in ${p.mate_in}, starting with ${p.reply.san}.`);
    else if (c && c.problems.length) more.push(`${r.san}: ${c.problems.slice(0, 2).join('; ')}.`);
    else if (p && p.reply.phrases.length && L !== 'good') more.push(`${r.san}: ${opp} answers ${p.reply.san}, which ${does(p.reply)}.`);
    else if (c && c.still.length) more.push(`${r.san} still ${join(c.still.slice(0, 2))}, so it's not bad, just less precise.`);
    // the punishment, for real slips: the follow-up and what it wins
    if (p && !p.mate_in && pNet <= -1 && L !== 'good') {
      if (p.if_runs && p.if_runs.then.phrases.length) { const ir = p.if_runs; more.push(`If the ${ir.piece} moves away (${ir.run}), ${ir.then.san} ${does(ir.then)}.`); }
      else if (p.followup && p.followup.phrases.length) more.push(`Next comes ${p.followup.san}, which ${does(p.followup)}.`);
      if (sw && !(c && c.problems.some(x => x.includes(' loses ')))) more.push(`In the engine's line (${p.line}) ${sw}.`);
    } else if (p && (r.eval_after === '+0.00' || r.eval_after === '-0.00') && r.win_before >= 70) more.push(`That line (${p.line}) is a forced draw, so the win is gone.`);
    return { less, more, text: [less, ...more].join(' ') };
  }
  const o = [];
  if (L === 'brilliant') {
    const hs = r.hanging.filter(h => h.piece !== 'pawn');
    const top = hs.reduce((a, x) => (x.value > a.value ? x : a), hs[0]);
    // a brilliant move offers something on purpose: say what, then why it's still fine if they take it
    o.push(`😮 It leaves the ${top.piece} on ${top.square} hanging, on purpose.`);
    const t = r.if_taken;
    if (t) {
      const ans = t.answer.san + (t.answer.phrases.length ? `, which ${does(t.answer)}` : '');
      if (t.mate_in) o.push(`If ${opp} takes it with ${t.take}, ${you} plays ${ans}, and it's forced mate in ${t.mate_in}.`);
      else {
        const sw = swingPhrase(t.outcome, you);
        o.push(`If ${opp} takes it with ${t.take}, ${you} plays ${ans}.`);
        const short = t.line.split(' ').filter(x => !/^\d+\.+$/.test(x)).slice(0, 4).join(' ');
        o.push(sw && t.outcome.net >= 0 ? `Play it out: ${short}… ${cap(sw)}, so the ${top.piece} wasn't really lost.` : `After ${short}… ${you} is a bit down on material but still has a ${fix0(t.win)}% winning chance, thanks to the attack.`);
      }
    }
  }
  if (L === 'great') o.push(`The one move that works: the second-best move is ${fix0(r.gap_to_second)} points worse.`);
  if (played.phrases.length) o.push(cap(does(played)) + '.');
  if (!o.length) o.push({ best: "The engine's top choice.", excellent: 'Almost as good as the top choice.' }[L] || '');
  // nearly as good as the engine's move: name that one too, and what it does (no "should have" for a hair's difference)
  if (L === 'excellent' && r.compare && r.compare.why.length) o.push(`${cap(b.move.san)} was about as good: it ${join(r.compare.why.slice(0, 2))}.`);
  const t = o.filter(Boolean);
  return { less: t[0] || '', more: t.slice(1), text: t.join(' ') };
}
// "Black should have played c5" -> "You should have played c5" when it's the viewer's own move
export function personal(text, side) {
  if (!text) return text;
  return text.replace(new RegExp(`\\b${side} should have played`, 'g'), 'You should have played')
    .replace(new RegExp(`\\b${side} was winning`, 'g'), 'You were winning')
    .replace(new RegExp(`\\b${side} is left with`, 'g'), "you're left with")
    .replace(new RegExp(`\\b${side} ends up with`, 'g'), 'you end up with')
    .replace(new RegExp(`\\b${side}'s pawns`, 'g'), 'your pawns')
    .replace(new RegExp(`\\b${side}'s king`, 'g'), 'your king')
    .replace(new RegExp(`\\b${side}'s pieces`, 'g'), 'your pieces')
    .replace(new RegExp(`\\b${side} loses`, 'g'), 'you lose')
    .replace(new RegExp(`\\bif ${side} had done nothing`, 'g'), 'if you had done nothing')
    .replace(new RegExp(`\\bgets ${side} a`, 'g'), 'gets you a')
    .replace(new RegExp(`\\bgives ${side} more`, 'g'), 'gives you more');
}

export function parsePgn(text) {
  const games = [];
  const chunks = text.replace(/\r/g, '').split(/\n\s*\n(?=\[)/);
  for (const ch of chunks) {
    const headers = {};
    for (const m of ch.matchAll(/^\[(\w+)\s+"((?:[^"\\]|\\.)*)"\]\s*$/gm)) headers[m[1]] = m[2];
    let body = ch.replace(/^\[.*\]\s*$/gm, '');
    // comments: keep the move times ([%emt] = time spent, [%clk] = clock left) as ⟨e7⟩ / ⟨c291⟩ tokens, drop the rest
    const secs = t => t.split(':').reduce((a, x) => a * 60 + parseFloat(x), 0);
    body = body.replace(/\{[^}]*\}/g, c => { const e = c.match(/\[%emt\s+([\d:.]+)\]/), k = c.match(/\[%clk\s+([\d:.]+)\]/); return e ? ` ⟨e${secs(e[1])}⟩ ` : k ? ` ⟨c${secs(k[1])}⟩ ` : ' '; }).replace(/;[^\n]*/g, ' ');
    let depth = 0, flat = '';
    for (const c of body) { if (c === '(') depth++; else if (c === ')') depth--; else if (!depth) flat += c; }
    const toks = flat.replace(/\d+\.(\.\.)?/g, ' ').split(/\s+/).filter(Boolean);
    const pos = new Pos(headers.FEN || undefined), moves = [], nags = [], emt = [], clk = [];
    for (const t of toks) {
      const tm = t.match(/^⟨([ec])([\d.]+)⟩$/);
      if (tm) { if (moves.length) (tm[1] === 'e' ? emt : clk)[moves.length - 1] = +tm[2]; continue; }
      if (/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t)) break;
      if (/^\$\d+$/.test(t)) { if (moves.length) nags[moves.length - 1] = +t.slice(1); continue; }
      const sfx = (t.match(/[!?]+$/) || [''])[0];
      const m = pos.parseSan(t);
      if (sfx) nags[moves.length] = { '!': 1, '?': 2, '!!': 3, '??': 4, '?!': 6 }[sfx] || 0;
      moves.push(m); pos._push(m);
    }
    // time per move: given directly, or worked out from the clock (the side's previous clock, plus any increment)
    let times = null;
    if (emt.some(x => x != null)) times = moves.map((_, i) => emt[i] ?? null);
    else if (clk.some(x => x != null)) {
      const tc = (headers.TimeControl || '').match(/^(\d+)(?:\+(\d+))?$/), base = tc ? +tc[1] : null, inc = tc && tc[2] ? +tc[2] : 0;
      times = moves.map((_, i) => { const before = i >= 2 ? clk[i - 2] : base; return before != null && clk[i] != null ? Math.max(0, before - clk[i] + inc) : null; });
    }
    if (moves.length) games.push({ headers, moves, nags, times, startFen: headers.FEN || null });
  }
  return games;
}
export const NAG_LABEL = { 1: 'great', 2: 'mistake', 3: 'brilliant', 4: 'blunder', 6: 'inaccuracy' };

export async function reviewGame(eng, book, game, onMove) {
  const board = new Pos(game.startFen || undefined); const moves = []; let prev = null;
  for (let i = 0; i < game.moves.length; i++) {
    const rec = await reviewMove(eng, book, board, game.moves[i], prev, moves.length >= 2 ? moves[moves.length - 2] : null);
    const site = NAG_LABEL[game.nags[i]]; if (site) rec.site_label = site;
    moves.push(rec); prev = rec; board._push(game.moves[i]);
    if (onMove && (await onMove(rec, i)) === false) break;
  }
  return moves;
}

// ---------------------------------------------------------------- what a move gives and takes
// Short labelled lines so you always know the trade: Wins / Gives up / Threatens / Sets up / Leaves.
// Built straight from the board (no AI), so they're instant and always match the engine.
export function categories(board, m, played = null) {
  const mover = board.turn, after = board.copy(); after._push(m);
  const d = played || describe(board, m)[0], out = [];
  if (d.mate) return out;
  const nm = s => `the ${NAME[after.pieceType(s)]} on ${sqName(s)}`;
  if (d.capture) {
    if (d.capture.recapture) out.push(['wins', `takes back the ${d.capture.piece} on ${d.capture.square}`]);
    else if (d.capture.gain > 0) out.push(['wins', `the ${d.capture.piece} on ${d.capture.square}`]);
    else out.push(['wins', `the ${d.capture.piece} on ${d.capture.square} (a trade)`]);
  }
  if (m.promo) out.push(['wins', `a new ${NAME[m.promo]} on ${sqName(m.to)}`]);
  // pieces of the mover the other side can now grab
  const hang = [...enPrise(after, mover).entries()].sort((x, y) => y[1][1] - x[1][1]);
  const before = enPrise(board, mover);
  for (const [s, [att, g]] of hang) {
    if (s === m.to) out.push(['gives', `${nm(s)}${after.pieceType(att) ? `: the ${NAME[after.pieceType(att)]} on ${sqName(att)} can take it` : ''}`]);
    else if (!before.has(s) && g >= 1) out.push(['leaves', `${nm(s)} hanging to the ${NAME[after.pieceType(att)]} on ${sqName(att)}`]);
  }
  const thr = [];
  if (d.check) thr.push('check on the king');
  if (d.mate_threat) thr.push(`mate with ${d.mate_threat}`);
  for (const x of d.threats.slice(0, 2)) if (!d.fork.includes(x.square)) thr.push(`the ${x.piece} on ${x.square}`);
  if (thr.length) out.push(['threatens', join(thr)]);
  const sets = [];
  if (d.fork.length) sets.push(`a fork on ${join(d.fork.map(q => { const s = parseSq(q); return after.pieceType(s) === 'k' ? 'the king' : nm(s); }))}`);
  for (const p of d.pins) sets.push(`a pin on the ${p.piece} on ${p.square}`);
  for (const x of d.traps) sets.push(`a trap: the ${x.piece} on ${x.square} has no safe square`);
  // doubled pawns: a capture that leaves the other side with two pawns on one file
  const files = c => { const n = Array(8).fill(0); for (const [s, p] of after.pieces()) if (p.toLowerCase() === 'p' && (p === p.toUpperCase()) === c) n[s & 7]++; return n; };
  const fb = (() => { const n = Array(8).fill(0); for (const [s, p] of board.pieces()) if (p.toLowerCase() === 'p' && (p === p.toUpperCase()) === !mover) n[s & 7]++; return n; })();
  const fa = files(!mover);
  if (fa.some((v, f) => v >= 2 && fb[f] < 2)) sets.push('doubled pawns for the other side');
  if (sets.length) out.push(['sets', join(sets)]);
  return out.slice(0, 5);
}
export const CAT_LABEL = { wins: 'Won', gives: 'Offers', threatens: 'Threatens', sets: 'Sets up', leaves: 'Leaves', then: 'If they take it', trade: 'The trade', cost: 'Cost', lesson: 'Lesson' };

// threat arrows: pieces (either side) that are attacked and not safely defended right now
export function threats(after, max = 3) {
  const all = [];
  for (const c of [true, false]) for (const [s, [att, g]] of enPrise(after, c)) if (g >= 1) all.push({ from: att, to: s, gain: g, mine: c === after.turn });
  // the side to move's grabs first (they're immediate), then bigger gains
  return all.sort((a, b) => (b.mine ? 0 : 1) - (a.mine ? 0 : 1) || b.gain - a.gain).slice(0, max);
}
