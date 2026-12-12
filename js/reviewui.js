// Review screen: labels fill in as the engine works; every move has the Why bot.
import { $, esc, engineReady, atDepth, book, bookReady, gate, store, toast, badge, listBadge, labelIcon, accuracy, LABEL_TEXT, moveNo, setEvalBar, openingName, liveEyes, moveHead, mateEyes, mateText, staleText, pgnFrom, fmtSpent } from './core.js';
import { BoardView } from './board.js';
import { Pos, Move, parseSq } from './pos.js';
import { parsePgn, reviewMove, NAG_LABEL, categories, CAT_LABEL, threats, join, personal } from './review.js';
import { whyButton, openWhy, closeDemo, demoOpen } from './why.js';
import { MOOD, setEyes as eyesOn, pieceSvg, glyphSvg, botSvg } from './pieces.js';
import { youSvg, shapeSvg } from './youbot.js';
import { renderBar } from './bars.js';
import { play } from './sound.js';
import { sqName } from './pos.js';
import { thought, setRich } from './why.js';
import { captureLedger, ledgerText, lesson, severity, audience } from './teach.js';

let board, R = null, depth = store.get('depth', 14);
export const DEPTHS = [{ name: 'Quick', d: 10 }, { name: 'Normal', d: 14 }, { name: 'Deep', d: 17 }];

export function initReview(sampleText) {
  board = new BoardView($('#reviewBoard'), { interactive: true, canMove: tryFrom, onMove: tryMove });
  board.onSwap = () => bars();   // the bars swap ends with the pieces, mid-flip
  $('#rPrev').onclick = () => go(R.cur - 1); $('#rNext').onclick = () => go(R.cur + 1);
  $('#rGo').onclick = () => go(0); $('#rNew').onclick = () => { if (R && R.games.headers.Event === 'Scanned position') { location.hash = '#scan'; return; } window.dispatchEvent(new CustomEvent('chessplain:newgame')); }; $('#rStart').onclick = () => go(-1); $('#rEnd').onclick = () => go(R.games.moves.length - 1);
  $('#rFlip').onclick = () => { board.flip(); bars(); };
  $('#rLoad').onclick = () => showLoad();
  $('#rExport').onclick = exportPgn;
  document.addEventListener('keydown', e => {
    if (location.hash !== '#review' || !R || demoOpen() || $('#drawer').classList.contains('on') || /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
    if (e.key === 'ArrowLeft') { go(R.cur - 1); e.preventDefault(); } if (e.key === 'ArrowRight') { go(R.cur + 1); e.preventDefault(); }
  });
  const dc = $('#depthChips');
  dc.innerHTML = DEPTHS.map(x => `<button class="chip" data-d="${x.d}" aria-pressed="${x.d === depth}">${x.name}</button>`).join('');
  dc.querySelectorAll('.chip').forEach(b => b.onclick = () => { depth = +b.dataset.d; store.set('depth', depth); dc.querySelectorAll('.chip').forEach(x => x.setAttribute('aria-pressed', x === b)); });
  $('#reviewGo').onclick = () => {
    const t = $('#pgnIn').value.trim(); if (!t) { $('#pgnErr').textContent = 'Paste a game first.'; return; }
    try { const gs = parsePgn(t); if (!gs.length) throw new Error('No moves found.'); if (gs.length > 1) { listGames(gs, $('#sampleGames')); $('#pgnErr').textContent = `Found ${gs.length} games. Pick one on the right.`; return; } start(gs[0]); }
    catch (e) { $('#pgnErr').textContent = "Couldn't read that PGN: " + e.message; }
  };
  const samples = parsePgn(sampleText);
  listGames(samples, $('#sampleGames'));
  return samples;
}
export function gameTitle(g) { const h = g.headers; return `${h.White || 'White'} vs ${h.Black || 'Black'}`; }
export function resultFor(g, me = /shrathart|^you$/i) {
  const r = g.headers.Result || '*', w = me.test(g.headers.White || ''), b = me.test(g.headers.Black || '');
  if (!w && !b) return { cls: '', text: r };
  if (r === '1/2-1/2') return { cls: '', text: 'Draw' };
  const won = (r === '1-0' && w) || (r === '0-1' && b);
  return r === '*' ? { cls: '', text: '*' } : { cls: won ? 'win' : 'loss', text: won ? 'Won' : 'Lost' };
}
export function listGames(gs, host, mode = 'plain') {
  host.innerHTML = gs.map((g, i) => { const res = resultFor(g);
    if (mode === 'rows') return `<button class="node ${res.cls}" data-i="${i}"><span class="num">${i + 1}</span><span><b>${esc(opponent(g))}</b><span class="m">${g.headers.Confusing ? 'confusing move ' : esc(g.headers.Event || '')}</span>${g.headers.Confusing ? `<span class="flag">${esc(g.headers.Confusing)}</span>` : ''}</span><span class="res">${esc(res.text)}</span></button>`;
    return `<button data-i="${i}"><span>${esc(gameTitle(g))}<br><span class="r">${esc(g.headers.Event || '')}</span></span><span class="r">${esc(res.text)}</span></button>`; }).join('');
  host.querySelectorAll('[data-i]').forEach(b => b.onclick = () => start(gs[+b.dataset.i]));
}
export function opponent(g) { const w = g.headers.White || 'White', b = g.headers.Black || 'Black'; return /shrathart/i.test(w) ? 'vs ' + b : /shrathart/i.test(b) ? 'vs ' + w : w + ' – ' + b; }
// export the game being analysed: download a .pgn file, and copy it too (downloads can be blocked inside some viewers)
function gamePgnText() {
  const g = R.games, h = { ...g.headers };
  return pgnFrom(h, g.startFen || null, g.moves, g.times);
}
async function exportPgn() {
  if (!R) return;
  const txt = gamePgnText(), h = R.games.headers;
  const name = `${(h.White || 'White')}-vs-${(h.Black || 'Black')}`.replace(/[^\w-]+/g, '_').slice(0, 60) + '.pgn';
  let copied = false; try { await navigator.clipboard.writeText(txt); copied = true; } catch {}
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'application/x-chess-pgn' })); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); } catch {}
  toast(copied ? 'PGN downloaded and copied 📋' : 'PGN downloaded');
}
function showLoad() { $('#loadPane').hidden = false; $('#reviewPane').hidden = true; location.hash = '#review'; }
export function startReview(pgn, at = null) { const gs = parsePgn(pgn); if (gs.length) start(gs[0], at); }

async function start(game, at = null) {
  if (R) R.dead = true;
  location.hash = '#review';
  $('#loadPane').hidden = true; $('#reviewPane').hidden = false;
  const positions = [new Pos(game.startFen || undefined)];
  for (const m of game.moves) { const p = positions[positions.length - 1].copy(); p._push(m); positions.push(p); }
  const youBlack = /shrathart/i.test(game.headers.Black || '') || game.headers.Black === 'You';
  if (board.flipped !== youBlack) board.flip();
  closeDemo(false);
  R = { games: game, positions, recs: [], cur: -1, dead: false, depth, explore: null };
  $('#rTitle').textContent = gameTitle(game);
  renderMoves(); go(at == null ? -1 : at);
  await bookReady;
  const eng = await engineReady;
  const view = atDepth(eng, depth), r = R;
  for (let i = 0; i < game.moves.length; i++) {
    while (location.hash !== '#review' && !r.dead) await new Promise(res => window.addEventListener('hashchange', res, { once: true }));
    await gate.wait();
    if (r.dead) return;
    let rec;
    try { rec = await reviewMove(view, book, positions[i], game.moves[i], r.recs[i - 1] || null, r.recs[i - 2] || null); }
    catch (e) { if (e && e.cancelled) return; console.error(e); toast('The engine hit a problem on move ' + (i + 1)); return; }
    if (r.dead) return;
    const site = NAG_LABEL[game.nags[i]]; if (site) rec.site_label = site;
    r.recs[i] = rec;
    $('#rBarTxt').textContent = `Reviewing ${i + 1}/${game.moves.length}`; $('#rBar').style.width = ((i + 1) / game.moves.length * 100) + '%';
    updateMoveCell(i); drawGraph();
    if (!r.explore && !demoOpen() && (i === r.cur || (r.cur === -1 && i === 0))) render();
  }
  $('#rProg').textContent = '';
  const bad = r.recs.filter(x => ['blunder', 'mistake', 'miss'].includes(x.label)).length;
  $('#rBarTxt').textContent = `Review done ✓ · ${bad} big slip${bad === 1 ? '' : 's'}`;
  $('.progline').classList.add('done');
  if (r.cur === -1 && !r.explore && !demoOpen()) render();
  const sc = $('#slipCount'); sc.hidden = !bad; sc.textContent = bad;
}
function summary(r) {
  const bad = r.recs.filter(x => ['blunder', 'mistake', 'miss'].includes(x.label)).length;
  return `${r.games.headers.Event || 'Game'} · ${r.games.headers.Result || ''} · ${bad} big slip${bad === 1 ? '' : 's'} to look at`;
}
function renderMoves() {
  const g = R.games, p0 = R.positions[0], off = p0.turn ? 0 : 1;
  let h = '';
  for (let i = 0; i < g.moves.length + off; i += 2) {
    h += `<span class="n">${p0.full + i / 2}.</span>`;
    for (const j of [i - off, i + 1 - off]) {
      if (j < 0 || j >= g.moves.length) { h += '<span></span>'; continue; }
      h += `<button class="mv" data-i="${j}"><span class="bd">${listBadge('pending')}</span><span class="sn"><span class="fg">${glyphSvg(R.positions[j].at(g.moves[j].from))}</span>${esc(R.positions[j].san(g.moves[j]))}</span>${g.times && g.times[j] != null ? `<span class="tm" title="Time spent on this move">${fmtSpent(g.times[j])}</span>` : ''}</button>`;
    }
  }
  h += '<button class="mv pgnx" type="button" aria-label="Export PGN">⤓ Export PGN</button>';
  const box = $('#rMoves'); box.innerHTML = h;
  box.querySelector('.pgnx').onclick = exportPgn;
  box.querySelectorAll('.mv:not(.pgnx)').forEach(b => b.onclick = () => go(+b.dataset.i));
  $('#rProg').textContent = ''; $('.progline').classList.remove('done'); $('#rBarTxt').textContent = `Reviewing 0/${g.moves.length}`; $('#rBar').style.width = '0';
}
// who's who above and below the board, with the pieces each side has taken so far
function bars() {
  if (!R || board.turning) return;   // mid-flip: onSwap draws them after the swap
  const h = R.games.headers, pos = R.explore ? R.explore.pos : R.positions[R.cur + 1], topWhite = board.vf;
  const me = /shrathart|^you$/i, bot = /computer|bot|stockfish/i;
  for (const [el, white] of [[$('#rTop'), topWhite], [$('#rBot'), !topWhite]]) {
    const name = (white ? h.White : h.Black) || (white ? 'White' : 'Black'), elo = white ? h.WhiteElo : h.BlackElo;
    renderBar(el, { name, sub: elo && elo !== '?' ? `(${elo})` : '', kind: me.test(name) ? 'you' : 'bot', white, pos });
  }
}
function updateMoveCell(i) { const c = $(`#rMoves .mv[data-i="${i}"] .bd`); if (c) { c.innerHTML = listBadge(R.recs[i].label); c.parentElement.classList.toggle('brill', R.recs[i].label === 'brilliant'); } }
function go(i) {
  if (!R) return;
  closeDemo(false);
  const prev = R.cur, wasExploring = !!R.explore; R.explore = null;
  R.cur = Math.max(-1, Math.min(R.games.moves.length - 1, i));
  render(R.cur === prev + 1 && !wasExploring ? 'step' : 'jump');
}
function render(how = 'jump') { render0(how); capInside(); }
// the chain of what happens next after a slip: the reply's new targets, the follow-up, and the check it lands
// (the reply itself stays a solid arrow; these are line art that marches, appearing one step after another)
let betterArrow = null;
// ---- the game in one sentence, accuracy + label counts, and the game graph
const ROWS = ['brilliant', 'great', 'book', 'best', 'excellent', 'good', 'inaccuracy', 'mistake', 'miss', 'blunder'];
const whiteWin = r => r.side === 'White' ? r.win_after : 100 - r.win_after;
function story() {
  const recs = R.recs, h = R.games.headers, n = recs.length, res = h.Result || '*', fin = R.positions[n];
  const w = recs.map(whiteWin), peakW = Math.max(50, ...w), peakB = 100 - Math.min(50, ...w);
  const mv = (r, i) => `${Math.floor(R.positions[i].ply() / 2) + 1}. ${r.san}`;
  if (fin.isStalemate() || res === '1/2-1/2') {
    const who = peakW >= 85 ? 'White' : peakB >= 85 ? 'Black' : null, mw = recs.findIndex(r => r.missed_win);
    if (who) return `${who}'s winning position ended in a ${fin.isStalemate() ? 'stalemate' : 'draw'}${mw >= 0 ? ` after **${mv(recs[mw], mw)}**` : ''} 😬`;
    return `A tight game that ended in a draw 🤝`;
  }
  const winner = res === '1-0' ? 'White' : res === '0-1' ? 'Black' : (w[n - 1] >= 50 ? 'White' : 'Black'), loser = winner === 'White' ? 'Black' : 'White';
  const lp = winner === 'White' ? peakB : peakW, how = fin.isCheckmate() ? ' by checkmate' : '';
  let worst = -1; recs.forEach((r, i) => { if (r.side === loser && (worst < 0 || r.loss > recs[worst].loss)) worst = i; });
  if (lp >= 70 && worst >= 0) return `${loser} was doing well, but **${mv(recs[worst], worst)}** turned it around. ${winner} won${how} 🎯`;
  if (worst >= 0 && recs[worst].loss >= 20) return `${winner} won${how}. The turning point: **${mv(recs[worst], worst)}** 👀`;
  return `${winner} was in control most of the way and won${how} 💪`;
}
function summaryHtml() {
  const h = R.games.headers, me = /shrathart|^you$/i, bot = /computer|bot|stockfish/i;
  const who = (name, white) => {
    const n = name || (white ? 'White' : 'Black');
    const icon = me.test(n) ? youSvg() : bot.test(n) ? botSvg('gbot') : shapeSvg(white ? 'squircle' : 'blob', white);
    return { n, icon, side: white ? 'White' : 'Black' };
  };
  const P = [who(h.White, true), who(h.Black, false)];
  const cnt = (side, l) => R.recs.filter(r => r.side === side && (r.played.mate ? 'best' : r.label) === l).length;
  const chip = (l, n) => `<span class="mc L-${l}" title="${LABEL_TEXT[l]}"><span class="ic">${labelIcon(l)}</span>${n}</span>`;
  const row = p => `<div class="gp"><span class="gav" title="${esc(p.n)}">${p.icon}</span><b class="gnum">${accuracy(R.recs, p.side) ?? '–'}</b><span class="gal">accuracy</span>
    <span class="gch">${chip('best', cnt(p.side, 'best'))}${chip('excellent', cnt(p.side, 'excellent'))}${chip('blunder', cnt(p.side, 'blunder'))}</span></div>`;
  const rows = ROWS.map(l => [l, cnt('White', l), cnt('Black', l)]);   // every label, so the whole scale is visible (zeros faded)
  return `<div class="gsum">${row(P[0])}${row(P[1])}
    <div class="gtab"${R.sumOpen ? '' : ' hidden'}><span class="gh">${P[0].icon}</span><span></span><span class="gh">${P[1].icon}</span>
      ${rows.map(([l, a, b]) => `<span class="gn${a ? '' : ' z'}">${a}</span><span class="lp L-${l}"><span class="ic">${labelIcon(l)}</span>${LABEL_TEXT[l]}</span><span class="gn${b ? '' : ' z'}">${b}</span>`).join('')}</div>
    <button class="more gmore" type="button" aria-expanded="${!!R.sumOpen}"><span>${R.sumOpen ? 'Less' : 'More'}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9.5l6 6 6-6"/></svg></button></div>`;
}
// the start bubble: kings on its top edge (both, faceless, for a draw; the winner dancing top-right)
function summaryKings(t) {
  t.box.querySelector('.gmore').onclick = e => { e.stopPropagation(); R.sumOpen = !R.sumOpen; t.box.querySelector('.gtab').hidden = !R.sumOpen; e.currentTarget.querySelector('span').textContent = R.sumOpen ? 'Less' : 'More'; e.currentTarget.setAttribute('aria-expanded', !!R.sumOpen); $('#v-review').classList.toggle('sumopen', !!R.sumOpen); };
  const res = R.games.headers.Result, fin = R.positions[R.recs.length], bub = t.box.closest('.bubble'); if (!bub) return;
  const draw = res === '1/2-1/2' || fin.isStalemate(), win = res === '1-0' ? 'K' : res === '0-1' ? 'k' : null;
  if (!draw && !win) return;
  const k = document.createElement('div'); k.className = 'skings' + (draw ? ' draw' : '');
  k.innerHTML = draw ? `<span class="sk nf">${pieceSvg('K')}</span><span class="sk nf">${pieceSvg('k')}</span>` : `<span class="sk dance">${pieceSvg(win)}</span>`;
  if (!draw) eyesOn(k.querySelector('svg'), 'happy');
  bub.append(k);
}
function drawGraph() {
  const g = $('#rGraph'); if (!g || !R) return;
  const recs = R.recs, n = R.games.moves.length; if (!n || !recs.length) { g.hidden = true; return; }
  g.hidden = false;
  const pts = [[0, recs[0] ? (recs[0].side === 'White' ? recs[0].win_before : 100 - recs[0].win_before) : 50]];
  recs.forEach((r, i) => { if (r) pts.push([i + 1, whiteWin(r)]); });
  const X = i => i / n * 100, Y = v => 100 - v;
  const line = pts.map(([i, v]) => `${X(i).toFixed(2)},${Y(v).toFixed(2)}`).join(' ');
  const area = `0,100 ${line} ${X(pts[pts.length - 1][0]).toFixed(2)},100`;
  const KEY = { brilliant: 'br', great: 'gr', best: null, blunder: 'bl', miss: 'bl', mistake: 'mi', inaccuracy: null };
  const dots = recs.map((r, i) => r && KEY[r.label] ? `<i class="gd ${KEY[r.label]}" style="left:${X(i + 1)}%;top:${Y(whiteWin(r))}%" title="${esc(r.san)}"></i>` : '').join('');
  const cur = R.cur >= 0 ? `<i class="gcur" style="left:${X(R.cur + 1)}%"></i>` : '';
  g.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none"><rect width="100" height="100" class="gbg"/><polygon points="${area}" class="gw"/><line x1="0" y1="50" x2="100" y2="50" class="gmid"/></svg>${cur}${dots}`;
  g.onclick = e => { const b = g.getBoundingClientRect(), i = Math.round((e.clientX - b.left) / b.width * n) - 1; go(Math.max(-1, Math.min(n - 1, i))); };
}
function flowArrows(pos, pu) {
  const out = [], mv = (p, u) => u && p.legal().find(x => sqName(x.from) + sqName(x.to) + (x.promo || '') === u);
  try {
    const p = pos.copy(), m1 = mv(p, pu.pv[0]); if (!m1) return out;
    for (const t of (pu.reply.threats || []).slice(0, 2)) out.push({ from: m1.to, to: parseSq(t.square), color: '#C8483D', flow: true, step: 1 });
    p._push(m1); const m2 = mv(p, pu.pv[1]); if (!m2) return out; p._push(m2);
    const m3 = mv(p, pu.pv[2]); if (!m3) return out;
    out.push({ from: m3.from, to: m3.to, color: '#C8483D', flow: true, step: 2 });
    p._push(m3); if (p.isCheck()) out.push({ from: m3.to, to: p.king(p.turn), color: '#C8483D', flow: true, step: 3 });
  } catch {}
  return out;
}
const PHONE = matchMedia('(max-width:700px)');
function capInside() {
  const c = $('#moveCard'), cap = c.querySelector('.think .cap'), bub = c.querySelector('.think .bubble');
  if (!cap || !bub) return;
  // a soft fade at the bottom while there's more text to scroll to
  const inEl = bub.querySelector('.in');
  if (inEl && PHONE.matches) {
    const f = () => { inEl.classList.toggle('fade', inEl.scrollTop + inEl.clientHeight < inEl.scrollHeight - 6); inEl.classList.toggle('fadet', inEl.scrollTop > 6); };
    inEl.addEventListener('scroll', f, { passive: true }); new ResizeObserver(f).observe(inEl); bub.addEventListener('click', () => setTimeout(f, 30)); setTimeout(f, 30);
  }
  // phones: Explain why (or Jump to first slip) sits on the bubble's bottom edge, like the verdict tab on its top edge (CSS)
}
function render0(how = 'jump') {
  const i = R.cur, pos = R.positions[i + 1], m = i >= 0 ? R.games.moves[i] : null, rec = i >= 0 ? R.recs[i] : null;
  board.setPosition(pos, m, { sound: how === 'step', animate: how === 'step', history: R.games.moves.slice(0, i + 1) });
  // links to "better" moves are read in the position before this move; the arrow is drawn next to the teal played move
  board.sanCtx = m ? { pos: R.positions[i], played: m } : null;
  board.highlight([], 'cosmic'); board.setLabel(null);
  board.highlight(pos.isCheck() ? [pos.king(pos.turn)] : [], 'chk');
  document.querySelectorAll('#rMoves .mv').forEach(b => b.classList.toggle('cur', +b.dataset.i === i));
  const cell = $(`#rMoves .mv[data-i="${i}"]`), box = $('#rMoves');
  if (cell && box.scrollWidth > box.clientWidth + 2) box.scrollTo({ left: cell.offsetLeft - box.offsetLeft - box.clientWidth / 2 + cell.offsetWidth / 2, behavior: how === 'step' ? 'smooth' : 'auto' });
  else if (cell) { const top = cell.offsetTop - box.offsetTop; if (top < box.scrollTop) box.scrollTop = top - 4; else if (top + cell.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = top + cell.offsetHeight - box.clientHeight + 4; }
  const card = $('#moveCard');
  $('#v-review').classList.toggle('atstart', i < 0);
  $('#v-review').classList.toggle('atend', i >= 0 && i === R.games.moves.length - 1);
  $('#rNew').textContent = R.games.headers.Event === 'Scanned position' ? '◀ Back to scan' : /computer/i.test(R.games.headers.Event || '') ? 'Rematch ▶' : 'New game ▶';
  bars(); drawGraph();
  $('#rWin').hidden = true;
  if (i < 0) {
    board.setEyes({}); board.setArrows([]); setEvalBar($('#rEval'), R.recs[0] ? R.recs[0].eval_before : null);
    const slips = R.recs.map((r, j) => r && ['blunder', 'mistake', 'miss'].includes(r.label) ? j : -1).filter(j => j >= 0);
    // the bot waits; the Start button lives in the control bar, the first slip is a small pill on the bubble
    const done = R.recs.length >= R.games.moves.length && R.recs.every(Boolean);
    const t = thought(card, { mood: 'curious', small: true, text: done ? story() : slips.length ? `Ready when you are 👀 · **${slips.length} big slip${slips.length > 1 ? 's' : ''}** so far` : 'Ready when you are 👀 · still looking through the moves…' });
    t.box.classList.add('ready');
    if (done) { t.box.insertAdjacentHTML('beforeend', summaryHtml()); summaryKings(t); }
    $('#v-review').classList.toggle('sumopen', !!(done && R.sumOpen));
    if (slips.length) { const b = document.createElement('button'); b.className = 'btn white explain'; b.type = 'button'; b.textContent = 'Jump to first slip'; b.onclick = () => go(slips[0]); t.cap.append(b); }
    return;
  }
  if (!rec) { board.setEyes({}); board.setArrows([]); const t0 = thought(card, { mood: 'attentive', small: true, text: 'Still crunching this one… 🔍' }); headIn(t0, i, R.positions[i].san(m), R.positions[i].at(m.from), m, 'pending', 'Thinking…'); return; }
  board.setLabel(m.to, rec.played.mate ? 'best' : rec.label);
  board.setEyes(pos.isCheckmate() ? mateEyes(pos) : { ...rec.eyes });
  if (rec.label === 'brilliant' && m) { board.highlight([], 'last'); board.highlight([m.from, m.to], 'cosmic'); if (how === 'step') play('brilliant'); }
  const arrows = [];
  // the better move's arrow shows while the coach explains it
  betterArrow = !rec.is_best && rec.label !== 'book' && rec.better.pv[0] ? { from: parseSq(rec.better.pv[0].slice(0, 2)), to: parseSq(rec.better.pv[0].slice(2, 4)), color: '#2E8B57', better: true } : null;
  if (betterArrow) arrows.push(betterArrow);
  if (rec.punish && rec.loss >= 10 && rec.punish.pv[0]) {
    arrows.push({ from: parseSq(rec.punish.pv[0].slice(0, 2)), to: parseSq(rec.punish.pv[0].slice(2, 4)), color: '#C8483D', breathe: true });
    for (const a of flowArrows(pos, rec.punish)) if (!arrows.some(b => b.from === a.from && b.to === a.to)) arrows.push(a);
  }
  // threats: what's attacked and not safely defended now (amber ghost lines, after the flow)
  if (!pos.isCheckmate()) for (const x of threats(pos)) if (!arrows.some(a => a.from === x.from && a.to === x.to)) arrows.push({ from: x.from, to: x.to, color: '#D9A21F', ghost: true, op: .34, step: arrows.some(a => a.flow) ? 3 : 1 });
  board.setArrows(arrows);
  if (pos.isCheckmate()) board.showMate(pos); else if (pos.isStalemate()) board.showStale(pos);
  // the mate / stalemate picture replaces the arrows: put the green better move back on top
  if ((pos.isCheckmate() || pos.isStalemate()) && betterArrow) board.setArrows([...(board._arrows || []), betterArrow]);
  setEvalBar($('#rEval'), rec.eval_after || (rec.played.mate ? (rec.side === 'White' ? '+M0' : '-M0') : rec.eval_before));
  const opening = rec.label === 'book' ? openingName(R.positions, i + 1) : null;
  const L = rec.played.mate ? 'best' : rec.label;
  // chances sit on top of the move list; the move itself sits inside the bot's bubble
  const W = $('#rWin'); W.hidden = false;
  W.innerHTML = `<span class="small muted" style="white-space:nowrap">${esc(rec.side)}'s chances</span><div class="winbar"><i style="width:${rec.win_after}%"></i></div><b style="white-space:nowrap;font-variant-numeric:tabular-nums">${Math.round(rec.win_before)}% → ${Math.round(rec.win_after)}%</b>`;
  // a short summary up top; the rest of the engine's note + the better line hide behind "More"
  // the short verdict up top ("You should have played c5. Nc6 works too."), the reasons behind "More"
  const mine = isMine(rec.side), P = t => mine ? personal(t, rec.side) : t;
  let text, rest;
  if (rec.label === 'book' || rec.played.mate || pos.isStalemate() || rec.less == null) [text, rest] = split(rec.label === 'book' ? `Known theory${opening ? `: **${opening}**` : ''}.` : rec.played.mate ? mateText(pos) : pos.isStalemate() ? staleText(pos) : clean(rec.explain));
  else { text = P(clean(rec.less)); rest = (rec.more || []).map(x => P(clean(x))).join('\n'); }
  // what the move already did reads in the past tense
  const past = s => s.replace(/(^|[.!?] )Wins /g, '$1Won ').replace(/(^|[.!?] )Takes /g, '$1Took ');
  text = past(text); rest = past(rest);
  if (!rec.is_best && !['book', 'brilliant', 'great'].includes(rec.label) && rec.better.line) rest += `${rest ? '\n' : ''}**Better:** ${rec.better.line.split(/\s+/).slice(0, 6).join(' ')}`;
  // what the move gives and takes, as labelled lines at the top of "More"
  const cats = rec.label === 'book' ? [] : categories(R.positions[i], m, rec.played);
  // brilliant: the follow-up that makes the offer work
  if (rec.if_taken) { const it = rec.if_taken, a = it.answer; cats.splice(Math.min(1, cats.length), 0, ['then', `with ${it.take}, you answer ${a.san}${a.phrases.length ? `, which ${join(a.phrases)}` : ''}${it.mate_in ? ` and mate in ${it.mate_in}` : ''}`]); }
  // the teaching layer (EXPLAIN.md): the capture ledger, how bad it was, and one lesson
  if (rec.label !== 'book' && !rec.played.mate) {
    const led = captureLedger(R.positions[i], m), good = ['best', 'excellent', 'great', 'brilliant', 'good'].includes(rec.label);
    if (led) cats.push(['trade', ledgerText(led, rec.side, audience(), good)]);
    const sev = severity(rec); if (sev && sev.level !== 'small') cats.push(['cost', sev.text]);
    const les = lesson(rec, audience(), led); if (les) cats.push(['lesson', les]);
  }
  const catText = cats.map(([k, s]) => `[[${k}]]${s}`).join('\n');
  const t = thought(card, { mood: rec.played.mate ? 'happy' : MOOD[L], small: true, text });
  headIn(t, i, rec.san, R.positions[i].at(m.from), m, L, (rec.played.mate ? 'Checkmate' : LABEL_TEXT[rec.label]));
  if (rest || catText) moreIn(t, rest, catText);
  explainBtn(t.cap, e => openWhy({ kind: 'move', rec, opening, board, from: e.currentTarget, panel: card, mine: isMine(rec.side), restore: () => render() }));
}
// keep the bubble short: drop bracketed engine lines and keep the first two sentences
const clean = (t = '') => t.replace(/\s*\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
// summary = the first sentence (cut at a ';' or ':' if it runs long), rest = everything after
function split(t = '') {
  const parts = t.match(/[^.!?]+(?:[.!?]+|$)/g) || [t];
  let head = parts[0].trim(), rest = parts.slice(1).join(' ').trim();
  if (head.length > 110) {
    const k = head.search(/[;:]\s/);
    if (k > 20) { rest = (head.slice(k + 1).trim().replace(/^./, c => /[a-h]/.test(c) ? c : c.toUpperCase()) + ' ' + rest).trim(); head = head.slice(0, k) + '.'; }
  }
  return [head, rest];
}
function short(t = '') { return split(clean(t))[0]; }
// the fold: a thin line and a "More" chevron; opening it grows the bubble in place
const CAT_EMO = { wins: '🎯', gives: '🎁', threatens: '👀', sets: '🪤', leaves: '⚠️', then: '💡', trade: '⚖️', cost: '📉', lesson: '📌' };
function moreIn(t, rest, catText = '') {
  const body = t.box.querySelector('.btext') || t.box;
  const wrap = document.createElement('div'); wrap.className = 'bfold' + (R.moreOpen ? ' open' : '');
  wrap.innerHTML = `<div class="bmore"></div><hr class="bsep"><button class="more" type="button" aria-expanded="${!!R.moreOpen}"><span>${R.moreOpen ? 'Less' : 'More'}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9.5l6 6 6-6"/></svg></button>`;
  const mo = wrap.querySelector('.bmore');
  if (catText) { const c = document.createElement('div'); c.className = 'cats'; setRich(c, catText); c.innerHTML = c.innerHTML.replace(/<p>\[\[(\w+)\]\]/g, (x, k) => `<p class="cat c-${k}"><b class="ck">${CAT_EMO[k]} ${CAT_LABEL[k]}</b> `); mo.append(c); }
  if (rest) { const r = document.createElement('div'); setRich(r, rest); mo.append(r); }
  body.append(wrap);
  wrap.querySelector('.more').onclick = e => {
    R.moreOpen = wrap.classList.toggle('open');
    e.currentTarget.setAttribute('aria-expanded', R.moreOpen); e.currentTarget.querySelector('span').textContent = R.moreOpen ? 'Less' : 'More';
  };
}
// put the move's name at the top of the bot's bubble: badge, move (big), which way it went, the verdict
function headIn(t, i, san, code, m, label, verdict, prefix = '') {
  const inEl = t.box, body = document.createElement('div'); body.className = 'btext';
  while (inEl.firstChild) body.appendChild(inEl.firstChild);
  const ply = R.positions[0].ply() + i, no = `${Math.floor(ply / 2) + 1}.`;
  let dir = '';
  if (m) { let dx = (m.to & 7) - (m.from & 7), dy = (m.to >> 3) - (m.from >> 3); if (board.flipped) { dx = -dx; dy = -dy; }
    dir = `<svg class="dir" viewBox="0 0 24 24" style="rotate:${(Math.atan2(-dy, dx) * 180 / Math.PI).toFixed(0)}deg"><path d="M4 12h14M13 6.5 18.5 12 13 17.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`; }
  const h = document.createElement('div'); h.className = 'bhead';
  // piece → move number → verdict → the move
  h.innerHTML = `${prefix}<div class="hrow">${code ? `<span class="pi">${pieceSvg(code)}</span>` : ''}<span class="no">${no}</span><span class="verd v-${label}">${badge(label)}<span class="lab">${esc(verdict)}</span></span><span class="san">${esc(san)}</span>${dir}</div>`;
  inEl.append(h, body);
  h.querySelectorAll('.pc').forEach(x => eyesOn(x, 'calm'));
  const tab = document.createElement('span'); tab.className = `vtab verd v-${label}`; tab.innerHTML = `<span class="tno">${no}</span>${badge(label)}<span class="lab">${esc(verdict)}</span>`;
  inEl.parentElement.append(tab);
}

// ---- try your own moves: any legal move for the side to move; the bot reacts and offers to play on from there
const shownPos = () => R.explore ? R.explore.pos : R.positions[R.cur + 1];
// is this side the viewer? (their own games, or "You" in a game played here)
function isMine(side) { const h = R.games.headers; return /shrathart|^you$/i.test((side === 'White' ? h.White : h.Black) || ''); }
function tryFrom(s) {
  if (!R || demoOpen()) return [];
  const p = shownPos(), x = p.at(s); if (!x || (x === x.toUpperCase()) !== p.turn) return [];
  return p.legal().filter(m => m.from === s).map(m => m.to);
}
async function tryMove(from, to) {
  if (!R) return;
  const p = shownPos(), cands = p.legal().filter(m => m.from === from && m.to === to); if (!cands.length) return;
  const m = cands.find(x => !x.promo || x.promo === 'q') || cands[0];
  if (!R.explore) R.explore = { base: R.cur, moves: [], pos: p };
  const prev = R.explore.pos, next = prev.copy(), san = prev.san(m); next._push(m);
  const ex = R.explore; ex.moves.push({ m, san, code: prev.at(m.from) }); ex.pos = next; ex.rec = null;
  board.setPosition(next, m, { sound: true }); board.setLabel(null); board.setArrows([]); board.highlight([], 'cosmic');
  board.setEyes(liveEyes(prev, m, next));
  board.highlight(next.isCheck() ? [next.king(next.turn)] : [], 'chk');
  if (next.isCheckmate()) board.showMate(next); else if (next.isStalemate()) board.showStale(next);
  document.querySelectorAll('#rMoves .mv').forEach(b => b.classList.remove('cur'));
  bars(); renderTry();
  // a quick engine look, then the bot says what it thinks
  const eng = await engineReady; await bookReady; gate.hold();
  let rec = null;
  try { rec = await reviewMove(atDepth(eng, 12), book, prev, m, null, null); } catch (e) { if (!e || !e.cancelled) console.error(e); }
  finally { gate.release(); }
  if (R.explore !== ex || ex.pos !== next || !rec) return;
  ex.rec = rec;
  board.setLabel(m.to, rec.played.mate ? 'best' : rec.label);
  board.setEyes(next.isCheckmate() ? mateEyes(next) : { ...rec.eyes, ...liveEyes(prev, m, next) });
  setEvalBar($('#rEval'), rec.eval_after || rec.eval_before);
  tryReplyArrow();
  renderTry();
}
// after your try: an arrow for what the engine expects the other side to play next
function tryReplyArrow() {
  const ex = R.explore, u = ex && ex.rec && ex.rec.punish && ex.rec.punish.pv[0];
  board.setArrows(u ? [{ from: parseSq(u.slice(0, 2)), to: parseSq(u.slice(2, 4)), color: '#C8483D', breathe: true }] : []);
}
function renderTry() {
  const ex = R.explore, card = $('#moveCard'), last = ex.moves[ex.moves.length - 1], rec = ex.rec;
  const ply = R.positions[0].ply() + ex.base + ex.moves.length;
  const over = ex.pos.isCheckmate() ? 'Checkmate.' : ex.pos.isStalemate() ? 'Stalemate.' : '';
  card.innerHTML = `<div class="expl"></div>
    <div class="row tryacts"><button class="btn" id="tryPlay"${over ? ' hidden' : ''}>Play from here</button><button class="btn white" id="tryBack">Back to the game</button></div>`;
  const next = rec && rec.punish && !over ? `\n${ex.pos.turn ? 'White' : 'Black'} will likely answer ${rec.punish.reply.san} (the arrow).` : '';
  const text = !rec ? `Ooh, ${last.san}. Let me think about that… 🤔` : `${rec.label === 'book' ? 'That\'s book theory.' : personal(rec.explain, rec.side)}${next}${over ? '' : '\nWant to play on from here?'}`;
  const t = thought(card.querySelector('.expl'), { mood: !rec ? 'attentive' : rec.played.mate ? 'happy' : MOOD[rec.label] || 'curious', small: true, text });
  headIn(t, ex.base + ex.moves.length, last.san, last.code, last.m, rec ? (rec.played.mate ? 'best' : rec.label) : 'pending', rec ? (rec.played.mate ? 'Checkmate' : LABEL_TEXT[rec.label]) : 'The bot is looking…', '<span class="tryt">Your try</span>');
  $('#tryBack').onclick = () => go(ex.base);
  // carry on in the same game: same settings, the moves so far + your try, no setup screen; you play the side that made the try
  $('#tryPlay').onclick = () => {
    const pre = [...R.games.moves.slice(0, ex.base + 1), ...ex.moves.map(x => x.m)], start = R.positions[0], std = start.fen().startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq');
    import('./play.js').then(mm => mm.continueGame({ fen: std ? null : start.fen(), pre, color: ex.pos.turn ? 'b' : 'w' }));
  };
  if (rec) explainBtn(t.cap, e => openWhy({ kind: 'move', rec, board, from: e.currentTarget, panel: card, mine: true, restore: restoreTry }));
}
// "Explain why" sits right next to the thinking bot
function explainBtn(cap, onClick) {
  cap.innerHTML = '<button class="btn white explain" type="button">Explain why</button>';
  cap.querySelector('button').onclick = onClick;
}
function restoreTry() {
  const ex = R.explore; if (!ex) return render();
  const last = ex.moves[ex.moves.length - 1];
  board.setPosition(ex.pos, null, { animate: false }); board.setArrows([]);
  board.highlight([last.m.from, last.m.to]); board.highlight(ex.pos.isCheck() ? [ex.pos.king(ex.pos.turn)] : [], 'chk');
  if (ex.rec) { board.setLabel(last.m.to, ex.rec.played.mate ? 'best' : ex.rec.label); board.setEyes(ex.pos.isCheckmate() ? mateEyes(ex.pos) : { ...ex.rec.eyes }); }
  if (ex.pos.isCheckmate()) board.showMate(ex.pos); else if (ex.pos.isStalemate()) board.showStale(ex.pos);
  tryReplyArrow();
  renderTry();
}
