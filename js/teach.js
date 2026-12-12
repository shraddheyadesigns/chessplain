// The teaching layer on top of the engine facts (the spec is EXPLAIN.md): a capture's material ledger, how bad a
// slip was, how sure the engine is, why a good move is hard to find, the one lesson to take away, and the
// Simple / Detailed switch. Every sentence here comes from the board or the engine's line; when there's no
// concrete reason, a function returns null instead of guessing.
import { VAL, NAME, sqName } from './pos.js';
import { see, enPrise, swingPhrase, SIDE } from './review.js';
import { store } from './core.js';

// ---------------------------------------------------------------- who the explanation is for
// 'simple': plain words, one or two moves of proof, one lesson. 'detailed': chess terms, a longer line, alternatives.
export const AUDIENCES = { simple: 'Simple', detailed: 'Detailed' };
export const audience = () => (store.get('explain', 'simple') === 'detailed' ? 'detailed' : 'simple');
export const setAudience = a => store.set('explain', a === 'detailed' ? 'detailed' : 'simple');

const GOOD = ['best', 'excellent', 'great', 'brilliant', 'good', 'book'];
const pc = (b, s) => `${NAME[b.pieceType(s)]} on ${sqName(s)}`;

// ---------------------------------------------------------------- captures: the material ledger
// What was taken, what can take back (and what can't, and why), whether it's free, an even trade, a win in the
// trade or a loss, and what it does beyond material (a defender removed).
export function captureLedger(board, m) {
  if (!board.isCapture(m)) return null;
  const mover = board.turn, ep = board.isEp(m), victim = ep ? 'p' : board.pieceType(m.to), t = board.pieceType(m.from);
  const after = board.copy(); after._push(m);
  const legalTakers = new Set(after.legal().filter(x => x.to === m.to).map(x => x.from));
  const takers = [], cant = [];
  for (const s of after.attackers(!mover, m.to)) {
    if (legalTakers.has(s)) { takers.push(s); continue; }
    if (after.pieceType(s) === 'k') cant.push({ piece: 'king', square: sqName(s), reason: 'the square is guarded', why: 'the square is guarded, so the king can\'t take back' });
    else if (after.pinRay(!mover, s)) cant.push({ piece: NAME[after.pieceType(s)], square: sqName(s), reason: 'it\'s pinned to the king', why: `the ${pc(after, s)} is pinned to the king, so it can't take back` });
  }
  takers.sort((a, b) => VAL[after.pieceType(a)] - VAL[after.pieceType(b)]);
  const gain = see(board, m), got = VAL[victim];
  const kind = !takers.length || gain >= got ? 'free' : gain > 0 ? 'wins' : gain === 0 ? 'trade' : 'gives';
  // a defender taken away: their pieces the victim guarded that are now loose
  const before = enPrise(board, !mover), now = enPrise(after, !mover), removes = [];
  for (const q of board.attacks(m.to)) {
    const p = after.at(q); if (!p || q === m.to || after.colorAt(q) === mover || after.pieceType(q) === 'k') continue;
    if (now.has(q) && !before.has(q)) removes.push(pc(after, q));
  }
  return { took: NAME[victim], square: sqName(m.to), with: NAME[t], kind, net: gain,
    takers: takers.map(s => pc(after, s)), cant_take_back: cant, removes_defender_of: removes };
}
// the ledger in words. side = who captured ('White' | 'Black'); good = the move was a good one (then a loss is a sacrifice)
export function ledgerText(l, side, aud = audience(), good = false) {
  if (!l) return null;
  const out = [], first = l.takers[0];
  if (aud === 'simple' && l.kind !== 'free') out.push(`Taking on ${l.square}: what can take back? The ${first}.`);
  if (l.kind === 'free') out.push(l.takers.length ? `Taking back costs ${SIDE(side !== 'White')} more, so the ${l.took} is as good as free.` : `Nothing can take back on ${l.square}, so the ${l.took} is free.`);
  else if (l.kind === 'trade') out.push(l.with === l.took ? `It's an even trade, ${l.with} for ${l.took}.` : `It's an even trade: ${l.with} for ${l.took}.`);
  else if (l.kind === 'wins') out.push(`After the ${first} takes back, ${side} is still up ${l.net} in the trade (${l.with} for ${l.took}).`);
  else out.push(`After the ${first} takes back, ${side} has given ${-l.net} more than it got (${l.with} for ${l.took})${good ? ': a sacrifice, for the reasons in the line' : ''}.`);
  for (const c of l.cant_take_back) out.push(aud === 'simple' ? `The ${c.piece} on ${c.square} can't take back: ${c.reason}.` : `Careful counting: ${c.why}.`);
  if (l.removes_defender_of.length) out.push(`It also removes the defender of the ${l.removes_defender_of.join(' and the ')}.`);
  return out.join(' ');
}

// ---------------------------------------------------------------- how bad a slip was
export function severity(rec) {
  if (GOOD.includes(rec.label) && rec.label !== 'good') return null;
  const p = rec.punish;
  if (p && p.mate_in) return { level: 'decisive', text: `Decisive: it allows a forced mate in ${p.mate_in}.` };
  const net = p ? p.outcome.net : 0, sw = p ? swingPhrase(p.outcome, rec.side) : null;
  if (net <= -5 || rec.loss >= 30) return { level: 'big', text: `A big one: ${sw ? sw : `the winning chance drops from ${Math.round(rec.win_before)}% to ${Math.round(rec.win_after)}%`}.` };
  if (net <= -2 || rec.loss >= 15) return { level: 'medium', text: sw ? `It costs material: ${sw}.` : `It costs a real chunk of the advantage (${Math.round(rec.win_before)}% to ${Math.round(rec.win_after)}%).` };
  return { level: 'small', text: `A small slip: nothing is lost right away, the position just gets a bit worse (${Math.round(rec.win_before)}% to ${Math.round(rec.win_after)}%).` };
}

// ---------------------------------------------------------------- how sure the engine is
// Honest flags instead of false certainty.
export function certainty(rec) {
  const out = [];
  if (rec.win_before >= 97 || rec.win_before <= 3) out.push('The game is already decided here, so the label matters less than usual.');
  if (rec.gap_to_second != null && rec.gap_to_second < 2 && rec.loss < 2 && GOOD.includes(rec.label) && rec.label !== 'great') out.push('Several moves are about equally good here; this was one of them.');
  if (rec.punish && !rec.punish.mate_in && rec.punish.outcome.net === 0 && !rec.punish.reply.phrases.length && ['mistake', 'blunder'].includes(rec.label)) out.push('The engine\'s reason is deep: no material changes hands in its line, the position just gets harder.');
  return out;
}

// ---------------------------------------------------------------- why a good move is hard to find
export function difficulty(rec) {
  if (!['great', 'brilliant'].includes(rec.label)) return null;
  const why = [];
  if (!rec.played.capture && !rec.played.check) why.push('it\'s a quiet move, with no check or capture to draw the eye');
  if (rec.hanging.some(h => h.piece !== 'pawn' && (h.new || h.moved_piece))) why.push('it looks like it just loses material');
  if (rec.gap_to_second != null && rec.gap_to_second >= 15) why.push(`it's the only move that works (the next best is ${Math.round(rec.gap_to_second)} points worse)`);
  return why.length ? why : null;
}

// ---------------------------------------------------------------- the one lesson to take away
// One transferable habit, chosen from the motif the engine actually found. Simple: a board-level habit.
// Detailed: the principle behind it. null when nothing concrete stands out (no generic advice).
export function lesson(rec, aud = audience(), ledger = null) {
  const L = rec.label, p = rec.punish, s = aud === 'simple';
  if (L === 'book' || rec.played.mate) return null;
  const bad = ['inaccuracy', 'mistake', 'blunder', 'miss'].includes(L);
  if (ledger && ledger.cant_take_back.some(c => c.piece !== 'king') && GOOD.includes(L))
    return s ? 'Before you count on a piece taking back, check it isn\'t pinned.' : 'Count recaptures only with pieces that are free to move: a pinned defender makes the material count misleading.';
  if (bad && p && p.mate_in) return s ? 'Before every move, look at every check your opponent could give next.' : 'Check the opponent\'s forcing moves (checks first) before committing; king safety outranks activity.';
  if (bad && (rec.missed_win || L === 'miss') && rec.better && (rec.better.mate_in || rec.better.outcome.net >= 1))
    return s ? 'When your opponent slips, look for checks, captures and threats first.' : 'After an opponent\'s error, scan forcing moves before routine ones: the punishment is usually concrete and short-lived.';
  if (bad && p && p.reply.fork.length >= 2) return s ? 'Watch for squares where one enemy piece can hit two of yours at once, especially knight jumps.' : 'Loose pieces invite forks: keep pieces defended and off the same knight or queen geometry as your king.';
  if (bad && p && p.reply.pins.length) return s ? 'Pieces lined up with your king or queen can get pinned. Step off the line before it happens.' : 'Avoid lining up valuable pieces on one open line; pins and skewers come from that geometry.';
  if (bad && p && p.reply.capture && rec.hanging.some(h => (h.new || h.moved_piece) && h.square === p.reply.capture.square))
    return s ? 'Before you let go of a piece, ask: what attacks this square, and what defends it?' : 'Blunder-check: after your move, list the opponent\'s captures and see whether any wins material.';
  if (bad && p && p.reply.traps && p.reply.traps.length) return s ? 'Before going deep into enemy land, make sure your piece has a way back.' : 'Mind piece mobility: an advanced piece with no retreat squares can be trapped.';
  if (bad && rec.hanging.some(h => h.new && h.piece !== 'pawn')) return s ? 'Each move can leave something else undefended. Check the pieces your moved piece was guarding.' : 'Moving a defender can loosen what it guarded; check what each move stops protecting.';
  if (L === 'brilliant') return s ? 'Giving up material can be right when what follows is forcing: checks, captures, threats.' : 'Material is one factor among several: a sacrifice works when the compensation is concrete and forcing.';
  if (L === 'great') return s ? 'When only one move works, check the forcing moves for both sides before playing on instinct.' : 'In critical positions, compare candidate moves concretely; intuition alone misses only-moves.';
  if (GOOD.includes(L) && ledger && ledger.kind === 'free') return s ? 'Always check whether a piece is defended: free material is worth taking.' : null;
  return null;
}
