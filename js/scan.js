// Scan: photo or screenshot -> Claude reads the squares -> you fix unsure ones -> explain or play.
import { $, esc, engineReady, atDepth, sampleReady, sampleErrorText, toast, liveEyes, setEvalBar, gate } from './core.js';
import { BoardView } from './board.js';
import { Pos, sqName, parseSq } from './pos.js';
import { pieceSvg, setEyes } from './pieces.js';
import { openWhy, mountBot, thought } from './why.js';
import { describe, join, winPct } from './review.js';
import { verdict } from './facts.js';

export const SINDAROV = 'r5k1/p3pp1p/1qn3p1/1pp1P1P1/5P2/2P1N3/bP2Q1BP/3R2K1 w - - 0 1';
let ed, posBoard, brush = 'P', grid = new Array(64).fill(null), stm = true, unsure = [];

export function initScan() {
  ed = new BoardView($('#editBoard'), {});
  posBoard = new BoardView($('#posBoard'), {});
  ed.el.addEventListener('pointerdown', e => {
    const s = ed.squareAt(e.clientX, e.clientY); if (s == null) return;
    if (STEP === 'read') return;
    // step 2: taps answer the bot's question (which piece moved, where from); pieces are only edited in step 1
    if (STEP === 'last') {
      if (LM.mode === 'from') { const o = LM.origins.find(x => x.s === s); if (o) { pickOrigin(o); return; } }
      if ((LM.mode === 'piece' || LM.mode === 'from') && grid[s]) choosePiece(s);
      return;
    }
    grid[s] = brush === 'x' ? null : (grid[s] === brush ? null : brush);
    unsure = unsure.filter(q => q !== s); draw();
  });
  const pal = $('#palette');
  pal.innerHTML = ['K', 'Q', 'R', 'B', 'N', 'P', 'x', 'k', 'q', 'r', 'b', 'n', 'p'].map(c => `<button data-c="${c}" aria-pressed="${c === brush}" aria-label="${c === 'x' ? 'Eraser' : (c === c.toUpperCase() ? 'White ' : 'Black ') + { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }[c.toLowerCase()]}">${c === 'x' ? '<span style="font-weight:800;font-size:20px">✕</span>' : pieceSvg(c)}</button>`).join('');
  pal.querySelectorAll('button').forEach(b => b.onclick = () => { brush = b.dataset.c; pal.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); });
  const sc = $('#stmChips');
  sc.innerHTML = `<button class="chip" data-w="1">White to move</button><button class="chip" data-w="0">Black to move</button>`;
  sc.querySelectorAll('.chip').forEach(b => b.onclick = () => { stm = b.dataset.w === '1'; draw(); });
  $('#eFlip').onclick = () => { ed.flip(); draw(); };
  $('#scanStart').onclick = () => loadFen(new Pos().fen());
  $('#scanClear').onclick = () => { grid.fill(null); unsure = []; STEP = 'check'; resetLast(); draw(); };
  $('#copyFen').onclick = async () => { try { await navigator.clipboard.writeText(fen()); toast('FEN copied'); } catch { toast('Copy didn\'t work here. Select the text above instead.'); } };
  $('#explainPos').onclick = () => explain();
  $('#playFrom').onclick = () => { const err = check(); if (err) { toast(err); return; } import('./play.js').then(m => m.newGame({ mode: 'bot', level: 2, time: 0, color: stm ? 'w' : 'b', fen: fen() })); };
  for (const id of ['#camScan', '#upScan']) $(id).addEventListener('change', e => { const f = e.target.files[0]; if (f) readPhoto(f); e.target.value = ''; });
  const dz = $('#dropZone');
  dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('over'); });
  dz.addEventListener('dragleave', () => dz.classList.remove('over'));
  dz.addEventListener('drop', e => { e.preventDefault(); dz.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) readPhoto(f); });
  loadFen(new Pos().fen(), false);
  resetLast();
}
export function loadFen(f, scroll = true) {
  const p = new Pos(f); grid = p.sq.slice(); stm = p.turn; unsure = []; HINT = null; photoRead = false; STEP = 'check'; resetLast(); draw();
  if (scroll) $('#editBoard').scrollIntoView({ behavior: 'smooth', block: 'center' });
}
// the same state a photo read leaves behind (used by tests, and handy for pasting a FEN + last-move hint)
export function loadRead(f, hl = [], text = '') { loadFen(f, false); HINT = { hl: hl.map(parseSq), text }; photoRead = true; renderLast(); }
function castleFor() {
  let c = '';
  if (grid[4] === 'K') { if (grid[7] === 'R') c += 'K'; if (grid[0] === 'R') c += 'Q'; }
  if (grid[60] === 'k') { if (grid[63] === 'r') c += 'k'; if (grid[56] === 'r') c += 'q'; }
  return c || '-';
}
function fen() {
  const p = new Pos('8/8/8/8/8/8/8/8 w - - 0 1'); p.sq = grid.slice();
  return `${p.boardFen()} ${stm ? 'w' : 'b'} ${castleFor()} - 0 1`;
}
function check(turnToo = true) {
  const n = c => grid.filter(x => x === c).length;
  if (n('K') !== 1 || n('k') !== 1) return 'Each side needs exactly one king.';
  for (let f = 0; f < 8; f++) if ('Pp'.includes(grid[f] || '-') || 'Pp'.includes(grid[56 + f] || '-')) return 'Pawns can\'t stand on the first or last row.';
  if (!turnToo) return null;
  const p = new Pos(fen()); const other = p.copy(); other.turn = !other.turn;
  if (other.isCheck()) return `${stm ? 'Black' : 'White'} is in check but it's ${stm ? 'White' : 'Black'}'s move. Switch who's to move.`;
  return null;
}
function draw() {
  const p = new Pos('8/8/8/8/8/8/8/8 w - - 0 1'); p.sq = grid.slice(); p.turn = stm;
  ed.setPosition(p); ed.highlight(unsure, 'unsure');
  const lm = STEP === 'last';
  ed.highlight(lm && LM.to != null ? [LM.to] : [], 'lmto'); ed.highlight(lm && LM.mode === 'from' ? LM.origins.map(o => o.s) : [], 'orig'); ed.highlight(lm && LM.pick ? [LM.pick.s] : [], 'lmfrom');
  ed.el.classList.toggle('asking', lm); $('#palette').classList.toggle('off', STEP !== 'check');
  try { ed.setEyes(liveEyes(null, null, new Pos(fen()))); } catch { ed.setEyes({}); }
  $('#stmChips').querySelectorAll('.chip').forEach(b => b.setAttribute('aria-pressed', (b.dataset.w === '1') === stm));
  const err = check(); $('#fenOut').textContent = err ? err : fen();
  $('#fenOut').style.color = err ? 'var(--warn)' : 'var(--muted)';
}

// ---- reading a photo with Claude
const PROMPT = `This image shows a chess position: a photo of a real board, or a screenshot of a chess app. Read every square carefully.
Reply with only JSON in this shape:
{"is_chess": true, "rows": ["r.....k.", "...8 strings in total"], "white_side": "bottom", "to_move": "unknown", "unsure": ["0,3"]}
- rows: exactly 8 strings, the top row of the board as it appears in the image first; each string has exactly 8 characters, left to right as seen in the image.
- Characters: K Q R B N P for White's pieces, k q r b n p for Black's, "." for an empty square. White pieces are the light ones.
- white_side: which edge of the image White's side of the board is on: "bottom", "top", "left" or "right". Use the coordinate letters and numbers if they are printed on the board; otherwise use where the white king and pawns sit.
- to_move: "w" or "b" if the image shows it (a highlighted clock, a "White to move" note), else "unknown".
- unsure: squares you could not read confidently, as "row,col" using the same image rows and columns.
- highlight: the squares tinted or outlined to mark the last move played (chess apps colour the from and to squares), as "row,col". Usually 2 squares, sometimes 1, [] if none.
- move_text: the last move if it's written anywhere in the image (a move list, a caption), like "Kd2", else "".
Add both keys to the JSON.
- If there is no chessboard, reply {"is_chess": false}.`;
function mapSquare(i, j, side) {
  if (side === 'top') return (i) * 8 + (7 - j);
  if (side === 'left') return j * 8 + i;
  if (side === 'right') return (7 - j) * 8 + (7 - i);
  return (7 - i) * 8 + j;
}
async function readPhoto(file) {
  const img = $('#scanImg'); img.src = URL.createObjectURL(file); img.hidden = false; $('#dropZone').classList.add('has');
  const msg = $('#scanMsg');
  const s = await sampleReady;
  if (!s) { msg.textContent = 'Reading photos needs the AI (inside Claude, or with the Gemini key on your site). You can still set up the board by hand.'; return; }
  let lim = null; try { lim = await s.limits(); } catch {}
  if (!lim || !lim.images) { msg.textContent = 'This view can\'t send pictures to the AI. Set up the board by hand.'; return; }
  msg.textContent = ''; STEP = 'read'; HINT = null; resetLast();
  // progress right on the board: an empty board under an overlay that ticks through the steps
  grid = new Array(64).fill(null); unsure = []; draw();
  const ov = $('#readOv'), step = n => ov.querySelectorAll('li').forEach(li => { const k = +li.dataset.s; li.className = k < n ? 'done' : k === n ? 'now' : ''; });
  ov.hidden = false; step(0); const t1 = setTimeout(() => step(1), 1200);
  $('#editBoard').scrollIntoView({ behavior: 'smooth', block: 'center' });
  try {
    const j = await s.json(PROMPT, { images: [file], modelTier: 'default' });
    clearTimeout(t1); step(2); await new Promise(r => setTimeout(r, 350)); ov.hidden = true;
    STEP = 'check';
    if (!j || j.is_chess === false || !Array.isArray(j.rows) || j.rows.length !== 8) { renderLast(); msg.textContent = 'That doesn\'t look like a chessboard to me. Try a straighter photo with the whole board in it.'; return; }
    const side = ['bottom', 'top', 'left', 'right'].includes(j.white_side) ? j.white_side : 'bottom';
    grid = new Array(64).fill(null);
    j.rows.forEach((row, i) => { String(row).padEnd(8, '.').slice(0, 8).split('').forEach((c, jj) => { if ('KQRBNPkqrbnp'.includes(c)) grid[mapSquare(i, jj, side)] = c; }); });
    unsure = (j.unsure || []).map(x => String(x).split(',').map(Number)).filter(a => a.length === 2 && a.every(n => n >= 0 && n < 8)).map(([i, jj]) => mapSquare(i, jj, side));
    if (j.to_move === 'b') stm = false; else stm = true;
    if (ed.flipped !== (side === 'top')) ed.flip();
    resetLast();
    const hl = (j.highlight || []).map(x => String(x).split(',').map(Number)).filter(a => a.length === 2 && a.every(n => n >= 0 && n < 8)).map(([i, jj]) => mapSquare(i, jj, side));
    HINT = { hl, text: String(j.move_text || '') }; photoRead = true;
    renderLast(); draw();
    msg.textContent = `Read it. ${unsure.length ? `I wasn't sure about ${unsure.length} square${unsure.length > 1 ? 's' : ''} (dashed). ` : ''}Check every piece against your photo and fix anything wrong${j.to_move === 'unknown' || !j.to_move ? ', and set who is to move' : ''}.`;
    $('#scanStep').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (e) { clearTimeout(t1); ov.hidden = true; STEP = 'check'; renderLast(); msg.textContent = sampleErrorText(e) || 'Reading stopped.'; }
}

// ---- the last move: what was played to reach this position? (so we can say if it was a blunder)
// two steps: 'check' (fix the pieces) → 'last' (which move was just played); 'read' while the AI reads the photo
let STEP = 'check', HINT = null, photoRead = false;
const LM = { mode: 'idle', to: null, origins: [], pick: null, cap: null, note: '' };
const NAMES = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };
function resetLast() { Object.assign(LM, { mode: 'idle', to: null, origins: [], pick: null, cap: null, note: '' }); renderLast(); }
function posFrom(g, white) {
  const p = new Pos('8/8/8/8/8/8/8/8 w - - 0 1'); p.sq = g.slice();
  let c = '';
  if (g[4] === 'K') { if (g[7] === 'R') c += 'K'; if (g[0] === 'R') c += 'Q'; }
  if (g[60] === 'k') { if (g[63] === 'r') c += 'k'; if (g[56] === 'r') c += 'q'; }
  try { return new Pos(`${p.boardFen()} ${white ? 'w' : 'b'} ${c || '-'} - 0 1`); } catch { return null; }
}
// every square this piece could legally have come from (and whether it must have captured something)
function originsOf(to) {
  const piece = grid[to]; if (!piece) return [];
  const white = piece === piece.toUpperCase(), opp = white ? ['q', 'r', 'b', 'n', 'p'] : ['Q', 'R', 'B', 'N', 'P'], out = [];
  for (let s = 0; s < 64; s++) {
    if (s === to || grid[s]) continue;
    if (piece.toLowerCase() === 'p' && (s < 8 || s >= 56)) continue;
    const ok = cap => {
      if (cap && cap.toLowerCase() === 'p' && (to < 8 || to >= 56)) return false;
      const g = grid.slice(); g[s] = piece; g[to] = cap; const b = posFrom(g, white); if (!b) return false;
      const o = b.copy(); o.turn = !white; if (o.isCheck()) return false;
      return b.legal().some(m => m.from === s && m.to === to && !m.promo);
    };
    const quiet = ok(null), caps = opp.filter(c => ok(c));
    if (quiet || caps.length) out.push({ s, quiet, caps });
  }
  return out;
}
function choosePiece(s) {
  LM.to = s; LM.pick = null; LM.cap = null; LM.origins = originsOf(s);
  if (!LM.origins.length) { LM.mode = 'piece'; LM.note = `That ${NAMES[grid[s].toLowerCase()]} can't have just moved there. Tap another piece.`; LM.to = null; renderLast(); draw(); return; }
  if (LM.origins.length === 1) { pickOrigin(LM.origins[0]); return; }
  LM.mode = 'from'; LM.note = ''; renderLast(); draw();
}
function pickOrigin(o, confirm = false) {
  LM.pick = o; LM.cap = o.quiet ? null : o.caps[0]; LM.mode = confirm ? 'confirm' : 'done';
  const white = grid[LM.to] === grid[LM.to].toUpperCase(); stm = !white;
  renderLast(); draw();
}
function beforePos() {
  const piece = grid[LM.to], white = piece === piece.toUpperCase();
  const g = grid.slice(); g[LM.pick.s] = piece; g[LM.to] = LM.cap; const b = posFrom(g, white);
  const m = b.legal().find(x => x.from === LM.pick.s && x.to === LM.to && !x.promo);
  return { b, m };
}
function guessLast(hl, text) {
  // a typed/caption move wins; else use the highlighted squares
  if (text && tryTyped(text, true)) return;
  const to = hl.find(s => grid[s]), from = hl.find(s => !grid[s]);
  if (to == null) return;
  LM.to = to; LM.origins = originsOf(to);
  if (!LM.origins.length) { LM.to = null; return; }
  const o = from != null && LM.origins.find(x => x.s === from);
  if (o) { pickOrigin(o, true); return; }
  if (LM.origins.length === 1) { pickOrigin(LM.origins[0], true); return; }
  LM.mode = 'from'; LM.note = ''; renderLast(); draw();
}
function tryTyped(txt, quiet = false) {
  const want = txt.replace(/[+#!?\s]/g, '').replace(/^\d+\.+/, '').replace(/0/g, 'O');
  if (!want) return false;
  for (let to = 0; to < 64; to++) {
    if (!grid[to]) continue;
    for (const o of originsOf(to)) for (const cap of (o.quiet ? [null] : []).concat(o.caps)) {
      const piece = grid[to], white = piece === piece.toUpperCase(), g = grid.slice(); g[o.s] = piece; g[to] = cap;
      const b = posFrom(g, white); const m = b && b.legal().find(x => x.from === o.s && x.to === to && !x.promo); if (!m) continue;
      const san = b.san(m).replace(/[+#]/g, '');
      if (san === want || san.replace('x', '') === want.replace('x', '')) { LM.to = to; LM.origins = [o]; LM.cap = cap; pickOrigin(o, quiet); LM.cap = cap; renderLast(); draw(); return true; }
    }
  }
  if (!quiet) toast(`Couldn't find a move "${txt}" that leads to this position.`);
  return false;
}
let botSaid = '';
function botSay(text, mood = 'curious') {
  const h = $('#scanBot'); if (!h) return;
  h.hidden = false; h.classList.remove('quiet'); if (text === botSaid) return; botSaid = text;
  thought(h, { mood, text, small: true });
}
// while the photo is read: the bot is there, but says nothing yet
function botQuiet() {
  const h = $('#scanBot'); if (!h) return;
  h.hidden = false; h.classList.add('quiet'); botSaid = ''; thought(h, { mood: 'attentive', text: '…', small: true });
}
function renderSteps() {
  const s = $('#scanStep'); if (!s) return;
  const n = STEP === 'last' ? 2 : 1;
  s.innerHTML = `<div class="sst${n === 1 ? ' on' : ' done'}"><i></i><span>1 Check the pieces</span></div><div class="sst${n === 2 ? ' on' : ''}"><i></i><span>2 The last move</span></div>`;
}
function renderLast() {
  const c = $('#lastCard'); if (!c) return;
  renderSteps();
  if (STEP === 'read') { botQuiet(); c.innerHTML = ''; return; }
  if (STEP === 'check') {
    botSay(photoRead ? `Does this look right? Fix anything I got wrong, then tap **Looks right**.` : `Set up the pieces (or drop a photo), then tap **Looks right** and show me the last move.`);
    c.innerHTML = `<div class="row"><button class="btn" type="button" id="lmOk">Looks right ✓</button><span class="small muted">Next: the last move</span></div>`;
    $('#lmOk').onclick = () => {
      const err = check(false); if (err) { toast(err); return; }
      STEP = 'last'; resetLast();
      if (HINT) guessLast(HINT.hl, HINT.text);
      if (LM.mode === 'idle') LM.mode = 'piece';
      renderLast(); draw();
      $('#scanStep').scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    return;
  }
  const typed = `<form class="lmtype"><input type="text" placeholder="or type it, e.g. Kd2" aria-label="Last move"><button class="btn white" type="submit">OK</button></form>`;
  const back = `<button type="button" class="link" id="lmBack">◀ Fix pieces</button>`;
  const nm = LM.to != null && grid[LM.to] ? NAMES[grid[LM.to].toLowerCase()] : 'piece';
  if ((LM.mode === 'done' || LM.mode === 'confirm') && LM.pick) {
    const { b, m } = beforePos(); const san = m ? b.san(m) : '?';
    if (LM.mode === 'confirm') {
      botSay(`Looks like the ${nm} went ${sqName(LM.pick.s)} → ${sqName(LM.to)} (${san}). Right?`);
      c.innerHTML = `<div class="row"><button class="btn" type="button" id="lmYes">Yes ✓</button><button class="btn white" type="button" id="lmNo">No, change it</button></div><div class="row">${back}</div>`;
      $('#lmYes').onclick = () => { LM.mode = 'done'; renderLast(); draw(); };
      $('#lmNo').onclick = () => { resetLast(); LM.mode = 'piece'; renderLast(); draw(); };
    } else {
      const opp = LM.pick.caps, capRow = opp.length ? `<div class="lmcap"><span class="small muted">Took:</span>${LM.pick.quiet ? `<button type="button" class="chip" data-c="" aria-pressed="${!LM.cap}">nothing</button>` : ''}${opp.map(x => `<button type="button" class="chip" data-c="${x}" aria-pressed="${LM.cap === x}">${pieceSvg(x)}</button>`).join('')}</div>` : '';
      botSay(`Got it: ${san}. Let's see how good it was 🔍`, 'happy');
      c.innerHTML = `<div class="lmrow"><div class="lmq">Last move: <b>${esc(san)}</b> <span class="small muted">(${sqName(LM.pick.s)} → ${sqName(LM.to)})</span></div><button type="button" class="link" id="lmChange">Change</button></div>
        ${capRow}<button class="btn" id="lmGo" type="button">See the game from this move ▶</button><div class="row">${back}</div>`;
      c.querySelectorAll('.lmcap .chip').forEach(x => x.onclick = () => { LM.cap = x.dataset.c || null; renderLast(); });
      $('#lmChange').onclick = () => { resetLast(); LM.mode = 'piece'; renderLast(); draw(); };
      $('#lmGo').onclick = analyseLast;
    }
  } else if (LM.mode === 'from') {
    botSay(`I think the ${nm} moved to ${sqName(LM.to)}. Where did it come from? Tap a blue dot 👀`);
    c.innerHTML = `${typed}<div class="row">${back}<button type="button" class="link" id="lmSkip">Skip</button></div>`;
  } else if (LM.mode === 'skip') {
    botSay(`No worries. Explain this position or play from here 👇`);
    c.innerHTML = `<div class="row"><button class="btn white" type="button" id="lmAgain">Show me the last move after all</button>${back}</div>`;
    $('#lmAgain').onclick = () => { resetLast(); LM.mode = 'piece'; renderLast(); draw(); };
  } else {
    botSay(LM.note ? `${LM.note.replace(' Tap another piece.', '')} Which piece moved last? Just tap it 👆` : `Which piece moved last? Just tap it 👆`);
    c.innerHTML = `${typed}<div class="row">${back}<button type="button" class="link" id="lmSkip">Skip</button></div>`;
  }
  const f = c.querySelector('.lmtype'); if (f) f.onsubmit = e => { e.preventDefault(); tryTyped(f.querySelector('input').value); };
  const sk = $('#lmSkip'); if (sk) sk.onclick = () => { resetLast(); LM.mode = 'skip'; renderLast(); draw(); };
  const bk = $('#lmBack'); if (bk) bk.onclick = () => { STEP = 'check'; resetLast(); draw(); $('#scanStep').scrollIntoView({ behavior: 'smooth', block: 'start' }); };
}
// the payoff: review that one move in Analysis, with the Why bot
function analyseLast() {
  const { b, m } = beforePos(); if (!m) { toast('That move isn\'t legal from the position before it.'); return; }
  const san = b.san(m), white = b.turn;
  const pgn = `[Event "Scanned position"]\n[White "White"]\n[Black "Black"]\n[SetUp "1"]\n[FEN "${b.fen()}"]\n\n${white ? '1.' : '1...'} ${san} *`;
  import('./reviewui.js').then(r => r.startReview(pgn, 0));
}

// ---- explain a position
let posFen = null;
async function explain() {
  const err = check(); if (err) { toast(err); return; }
  posFen = fen();
  $('#posPane').hidden = false;
  if (posBoard.flipped !== ed.flipped) posBoard.flip();
  const p = new Pos(posFen); posBoard.you = p.turn; posBoard.setPosition(p); posBoard.setEyes(liveEyes(null, null, p)); posBoard.setArrows([]);
  const panel = $('#posPanel');
  panel.innerHTML = `<div class="mvhead"><span class="wb"></span><div><div class="t">Thinking…</div><div class="small muted">${p.turn ? 'White' : 'Black'} to move</div></div></div><div id="posTop" class="muted">The engine is looking at the best moves.</div>`;
  $('#posPane').scrollIntoView({ behavior: 'smooth', block: 'start' });
  const eng = await engineReady; gate.hold();
  let lines; try { lines = await eng.lines(p, 3, null, 16); } finally { gate.release(); }
  const v = verdict(lines[0].score);
  setEvalBar($('#pEval'), fmt(lines[0].score));
  posBoard.setArrows(lines.slice(0, 1).map(l => ({ from: l.move.from, to: l.move.to, color: '#2E8B57' })));
  panel.innerHTML = `<div class="mvhead"><div><div class="t">${esc(v[0].toUpperCase() + v.slice(1))}</div><div class="small muted">${p.turn ? 'White' : 'Black'} to move · engine ${esc(fmt(lines[0].score))}</div></div></div>
    <div class="lbl">Top moves</div><div id="topMoves" style="display:grid;gap:8px"></div>
    <div class="row"><button class="btn" id="posWhy">Explain why</button><button class="btn ghost" id="posPlay">Play from here</button></div>
    <p class="small muted" style="margin:0">The Why bot checks king safety, pieces that are out of play, what each side threatens, and why the obvious moves fail, then explains it in plain words.</p>`;
  const tm = $('#topMoves');
  for (const l of lines) {
    const [d] = describe(p, l.pv[0]);
    const b = document.createElement('div'); b.className = 'gamebtn'; b.style.display = 'block';
    b.innerHTML = `<div class="row"><b>${esc(d.san)}</b><span class="small muted">${esc(fmt(l.score))}</span></div><div class="line"></div>`;
    b.querySelector('.line').textContent = (d.phrases.length ? join(d.phrases) + '. ' : '') + p.variationSan(l.pv.slice(0, 8));
    b.onmouseenter = () => posBoard.setArrows([{ from: l.move.from, to: l.move.to, color: '#2E8B57' }]);
    tm.appendChild(b);
  }
  const restore = () => { posBoard.setPosition(p, null, { animate: false }); posBoard.setEyes(liveEyes(null, null, p)); posBoard.setLabel(null); posBoard.highlight([], 'last'); posBoard.highlight([], 'chk'); posBoard.setArrows([{ from: lines[0].move.from, to: lines[0].move.to, color: '#2E8B57' }]); };
  const open = e => openWhy({ kind: 'position', fen: posFen, flip: posBoard.flipped, depth: 16, board: posBoard, from: e.currentTarget, panel, restore });
  $('#posWhy').onclick = open;
  $('#posPlay').onclick = () => import('./play.js').then(m => m.newGame({ mode: 'bot', level: 2, time: 0, color: p.turn ? 'w' : 'b', fen: posFen }));
}
const fmt = s => s.mate != null ? (s.mate > 0 ? '+M' : '-M') + Math.abs(s.mate) : (s.cp >= 0 ? '+' : '-') + Math.abs(s.cp / 100).toFixed(2);
export function explainSindarov() { location.hash = '#scan'; loadFen(SINDAROV, false); setTimeout(() => explain(), 50); }
