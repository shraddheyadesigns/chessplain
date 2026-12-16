// Play vs the computer (or a friend on the same device). Pieces react live; the coach labels your moves.
import { fmtSpent, $, esc, engineReady, atDepth, book, liveEyes, store, toast, badge, listBadge, accuracy, LABEL_TEXT, pgnFrom, gate, mateEyes, mateText, staleText } from './core.js';
import { BoardView } from './board.js';
import { Pos, Move, sqName, NAME } from './pos.js';
import { reviewMove, describe, join, enPrise, personal } from './review.js';
import { mountBot, openWhy, thought, closeDemo, wearCap, setRich, demoOpen } from './why.js';
import { setEyes, MOOD, pieceSvg, capSvg, glyphSvg } from './pieces.js';
import { sampleReady, sampleErrorText } from './core.js';
import { play } from './sound.js';
import { renderBar } from './bars.js';
import { pickShapes } from './youbot.js';

// easier bots think slowly, say what they're thinking and show every effect; stronger bots go quiet and keep the board clean
// slip = chance of a random move instead of the engine's pick (so a new player can actually win)
export const LEVELS = [
  { name: 'Beginner', skill: 0, depth: 1, movetime: 50, think: [2200, 3400], slip: .4, talk: 1, fx: true },
  { name: 'Casual', skill: 3, depth: 4, movetime: 200, think: [1500, 2400], slip: .12, talk: .6, fx: true },
  { name: 'Club', skill: 10, depth: 9, movetime: 400, think: [800, 1300], slip: 0, talk: .25, fx: false },
  { name: 'Strong', skill: 16, depth: 14, movetime: 900, think: [400, 700], slip: 0, talk: 0, fx: false },
  { name: 'Max', skill: 20, depth: 18, movetime: 1500, think: [200, 400], slip: 0, talk: 0, fx: false },
];
export const TIMES = [{ name: '3 min', s: 180 }, { name: '5 min', s: 300 }, { name: '10 min', s: 600 }, { name: '15 min', s: 900 }, { name: 'No clock', s: 0 }];

let board, G = null, timer = null;
const fmt = s => s <= 0 ? '0:00' : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function initPlay() {
  board = new BoardView($('#playBoard'), { interactive: true, onMove: userMove, canMove: s => movableFrom(s) });
  board.onSwap = () => { if (G) renderSide(); };   // the bars swap ends with the pieces, mid-flip
  $('#playBoard').addEventListener('pointerdown', () => { stopHint(); armHint(); }, true);   // touching the board stops the hops and restarts the wait
  $('#pFlip').onclick = () => { board.flip(); if (G) renderSide(); };
  $('#pNew').onclick = () => { location.hash = '#home'; };
  $('#pResign').onclick = () => { if (G && !G.over) finish(G.mode === 'bot' ? (G.you ? '0-1' : '1-0') : (G.pos.turn ? '0-1' : '1-0'), 'resigned'); };
  $('#pUndo').onclick = takeBack;
  $('#pReview').onclick = () => { if (G) import('./reviewui.js').then(m => m.startReview(gamePgn())); };
  $('#pAnalysis').onclick = () => { if (G) import('./reviewui.js').then(m => m.startReview(gamePgn())); };
}

// "Play from here" in Analysis: carry on with the same settings as last time, keep the moves so far, skip the setup
export function continueGame({ fen = null, pre = [], color = 'w' }) {
  const ti = store.get('time', 1), time = (TIMES[ti] || TIMES[1]).s;
  newGame({ mode: 'bot', level: store.get('level', 2), time, color, fen, pre, go: true, fromReview: true });
}
export function newGame({ mode = 'bot', level = 2, time = 300, color = 'w', fen = null, coach: coachOn = store.get('coachOn', true), pre = [], go = false, fromReview = false } = {}) {
  closeDemo(false); endPeek(false); stopHint();
  if (G) G.dead = true;
  { const mv = $('#pMoves'), res = $('#pResult'); if (mv && res && mv.parentElement === res) res.after(mv); if (res) res.classList.remove('rcard', 'rwin', 'rcalm'); }
  const you = color === 'r' ? Math.random() < .5 : color === 'w';
  const start = new Pos(fen || undefined), base = start.copy(); let lastM = null;
  for (const m of pre) { base._push(m); lastM = m; }
  G = { mode, level: LEVELS[level], time, you: mode === 'bot' ? you : null, pos: base, startFen: fen, moves: pre.slice(), recs: [], over: false, result: null, fromReview,
    clock: { w: time, b: time }, last: null, coachOn: !!coachOn, ticking: false, started: false, cfg: { mode, level, time, color, fen, coach: !!coachOn },
    spent: pre.map(() => null), turnAt: performance.now() };   // seconds each move took (null: not timed here)
  G.fx = G.coachOn || G.mode !== 'bot' || G.level.fx;
  board.fearHover = G.mode === 'bot' && G.level.name === 'Beginner';   // hover a scared piece to see what scares it
  board.reach = board.fearHover;   // ...and see each moved piece's reach ripple out (yours and the bot's)
  if (mode !== 'bot') G.shapes = pickShapes();   // two players: a new pair of shapes every game
  window.__gameStarted = true;
  if (board.flipped !== (G.mode === 'bot' && !G.you)) board.flip();
  board.you = G.mode === 'bot' ? G.you : null;
  board.setArrows([]); board.pieces.forEach(el => el.classList.remove('win'));
  board.setPosition(base, lastM, { animate: false, history: pre }); if (lastM) G.last = lastM; board.setLabel(null); board.setEyes({}); board.highlight([], 'chk'); board.highlight([], 'cosmic');
  $('#pReview').hidden = true; $('#pResult').hidden = true; $('#coach').hidden = false; $('#pAnalysis').hidden = true; $('#pResign').hidden = false;
  setTitle();
  $('#v-play').classList.toggle('coaching', G.coachOn);
  coach(G.coachOn ? 'happy' : 'smug', mode === 'bot' ? (G.coachOn ? "I'll tell you about your moves as we go 🎓" : pickOne(OPENERS[Math.min(level, 2)])) : 'Two players, one board. Make the first move to start.');
  renderSide(); renderMoves(); startClock();
  if (go) { G.started = true; coach('curious', `Picking up right where you left off. ${G.pos.turn === G.you ? 'Your move 👀' : 'My move…'}`); }
  renderSetup(); backPill();
  location.hash = '#play';
  if (go && G.pos.turn !== G.you && !G.pos.isGameOver()) setTimeout(() => { if (G && !G.dead && !G.over) botMove(); }, 600);
  else if (go) armHint();
}
// came from Analysis: a floating pill to go back to it (hidden while peeking at an earlier move)
function backPill() {
  let p = document.getElementById('backRev');
  if (!G || !G.fromReview || G.over) { if (p) p.remove(); return; }
  if (!p) { p = document.createElement('button'); p.id = 'backRev'; p.type = 'button'; p.className = 'btn white peekpill'; p.textContent = '◀ Back to analysis'; p.onclick = () => { location.hash = '#review'; }; $('#playBoard').parentElement.appendChild(p); }
  p.hidden = G.peek != null;
}
function setTitle() {
  $('#playTitle').textContent = G.mode === 'bot' ? `vs ${G.level.name} bot` + (G.time ? ` · ${Math.round(G.time / 60)} min` : ' · no clock') : 'Two players' + (G.time ? ` · ${Math.round(G.time / 60)} min` : '');
}
// before the first move: clock, bot strength and colour can still change. Start, or just play a move.
const COLORS = [{ v: 'w', name: 'White' }, { v: 'b', name: 'Black' }, { v: 'r', name: 'Random' }];
const COLS = [{ v: 'w', name: 'White' }, { v: 'r', name: 'Random' }, { v: 'b', name: 'Black' }];
const IH = 40; // one row of a wheel
function renderSetup() {
  const el = $('#setup'), c = G.cfg;
  $('#v-play').classList.toggle('presetup', !G.started);
  if (G.started) { el.hidden = true; return; }
  el.hidden = false;
  // scroll wheels, like a clock picker: the choice in the middle, its neighbours faint above and below
  const ICON = { w: `<span class="wk">${glyphSvg('K')}</span>`, b: `<span class="wk">${glyphSvg('k')}</span>`, r: `<span class="wk">${glyphSvg('K')}</span><span class="wk" style="margin-left:-.3em">${glyphSvg('k')}</span>` };
  const wheel = (k, label, items, cur) => `<div class="wheel" data-k="${k}"><span class="wlab">${label}</span><div class="wl" tabindex="0" aria-label="${label}">${items.map((x, i) => `<button type="button" class="wi" data-i="${i}"${i === cur ? ' aria-current="true"' : ''}>${k === 'color' ? ICON[x.v] : ''}${esc(x.name)}</button>`).join('')}</div></div>`;
  const ti = TIMES.findIndex(t => t.s === c.time), ci = COLS.findIndex(x => x.v === c.color);
  el.innerHTML = `<div class="wheels">${wheel('time', 'Clock', TIMES, ti)}${c.mode === 'bot' ? wheel('level', 'Bot', LEVELS, c.level) + wheel('color', 'You play', COLS, ci) : ''}</div>
    <div class="go">${c.mode === 'bot' ? `<button class="coachsw" type="button" aria-pressed="${!!c.coach}"><span class="cs-cap">${capSvg()}</span><span>Coach mode</span><i></i></button>` : ''}<button class="btn big" id="sStart" type="button">Play <kbd>↵</kbd></button></div>`;
  const change = patch => {
    const n = { ...c, ...patch };
    store.set('time', TIMES.findIndex(t => t.s === n.time)); store.set('level', n.level); store.set('color', n.color); store.set('coachOn', !!n.coach);
    window.dispatchEvent(new CustomEvent('chessplain:settings'));
    newGame(n);
  };
  const pick = (k, i) => change(k === 'time' ? { time: TIMES[i].s } : k === 'level' ? { level: i } : { color: COLS[i].v });
  el.querySelectorAll('.wheel').forEach(w => {
    const list = w.querySelector('.wl'), items = [...list.children], k = w.dataset.k;
    const cur = items.findIndex(b => b.hasAttribute('aria-current'));
    const shade = () => { const f = list.scrollTop / IH; items.forEach((b, i) => b.style.setProperty('--d', Math.min(2, Math.abs(i - f)).toFixed(2))); };
    // set the wheel to the current choice; the view may still be hidden on the first pass, so try again once it shows
    const sync = () => { if (Math.abs(list.scrollTop - cur * IH) > 1) list.scrollTop = cur * IH; shade(); };
    sync(); requestAnimationFrame(sync); setTimeout(sync, 120); setTimeout(sync, 450);
    let tm = null;
    list.addEventListener('scroll', () => { shade(); clearTimeout(tm); tm = setTimeout(() => { const i = Math.round(list.scrollTop / IH); if (i !== cur) pick(k, i); }, 160); }, { passive: true });
    items.forEach((b, i) => b.onclick = () => { if (i === cur) return; list.scrollTo({ top: i * IH, behavior: 'smooth' }); });
    list.addEventListener('keydown', e => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const i = Math.max(0, Math.min(items.length - 1, cur + (e.key === 'ArrowDown' ? 1 : -1))); list.scrollTo({ top: i * IH, behavior: 'smooth' }); } });
  });
  const cs = el.querySelector('.coachsw'); if (cs) cs.onclick = () => change({ coach: !c.coach });
  $('#sStart').onclick = startGame;
}
function startGame() {
  if (!G || G.started) return;
  G.started = true; G.turnAt = performance.now(); renderSetup();
  if (G.mode === 'bot' && G.pos.turn !== G.you) { coach('curious', 'Here we go 👀'); botMove(); }
  else { coach('happy', 'Your move. Good luck 🍀'); armHint(); }
}

function movableFrom(s) {
  if (!G || G.over || G.busy || G.peek != null) return [];
  if (!G.started && G.mode === 'bot' && G.pos.turn !== G.you) return [];
  if (G.mode === 'bot' && G.pos.turn !== G.you) return [];
  const p = G.pos.at(s); if (!p || (p === p.toUpperCase()) !== G.pos.turn) return [];
  return G.pos.legal().filter(m => m.from === s).map(m => m.to);
}

function startClock() {
  clearInterval(timer);
  if (!G.time) { renderClocks(); return; }
  let t0 = performance.now();
  timer = setInterval(() => {
    const now = performance.now(), dt = (now - t0) / 1000; t0 = now;
    if (!G || G.over || !G.moves.length) { renderClocks(); return; }
    const side = G.pos.turn ? 'w' : 'b', before = G.clock[side]; G.clock[side] -= dt;
    // low time, your clock only (both clocks when two people play): one beep at 30 s, then a soft ping every 5 s
    if (G.time > 30 && (G.mode !== 'bot' || (side === 'w') === G.you)) {
      const crossed = s => before > s && G.clock[side] <= s && G.clock[side] > 0;
      if (crossed(30)) play('low');
      else for (const s of [25, 20, 15, 10, 5]) if (crossed(s)) { play('tick'); break; }
    }
    if (G.clock[side] <= 0) { G.clock[side] = 0; finish(side === 'w' ? '0-1' : '1-0', 'on time'); }
    renderClocks();
  }, 200);
}
function renderClocks() {
  for (const side of ['w', 'b']) {
    const el = document.querySelector(`.clock[data-side=${side}]`); if (!el) continue;
    el.textContent = G.time ? fmt(G.clock[side]) : '—';
    el.classList.toggle('run', !G.over && G.time > 0 && (G.pos.turn ? 'w' : 'b') === side);
    el.classList.toggle('low', G.time > 0 && G.clock[side] < 30);
  }
}
// the bars: the bot (or the other player) above the board, you below
function renderSide() {
  if (board.turning) return;   // mid-flip: onSwap draws the bars once the pieces have swapped
  const topWhite = board.vf;
  for (const [el, white] of [[$('#pTop'), topWhite], [$('#pBot'), !topWhite]]) {
    const bot = G.mode === 'bot' && white !== G.you;
    renderBar(el, { name: G.mode === 'bot' ? (bot ? `${G.level.name} bot` : 'You') : (white ? 'White' : 'Black'), sub: G.mode === 'bot' ? (white ? '· White' : '· Black') : '',
      kind: bot ? 'bot' : G.mode === 'bot' ? 'you' : 'other', white, pos: G.pos, clock: true, shape: G.shapes ? G.shapes[white ? 'w' : 'b'] : null });
    // a tiny label under the bot so you always know which level you're up against
    let lv = el.querySelector('.lvl'); if (lv) lv.remove();
    if (bot) { lv = document.createElement('span'); lv.className = 'lvl'; lv.textContent = G.level.name; const av = el.querySelector('.pav'); if (av) av.after(lv); }
  }
  renderClocks();
}
function renderMoves() {
  let h = '';
  const p0 = new Pos(G.startFen || undefined); const sans = []; const p = p0.copy();
  const codes = [];
  for (const m of G.moves) { sans.push(p.san(m)); codes.push(p.at(m.from)); p._push(m); }
  const off = p0.turn ? 0 : 1;
  for (let i = 0; i < sans.length + off; i += 2) {
    h += `<span class="n">${p0.full + i / 2}.</span>`;
    for (const j of [i - off, i + 1 - off]) {
      if (j < 0 || j >= sans.length) { h += '<span></span>'; continue; }
      const r = G.coachOn || G.over ? G.recs[j] : null;
      h += `<button class="mv ${j === sans.length - 1 ? 'cur' : ''}" data-i="${j}">${r ? listBadge(r.played.mate ? 'best' : r.label) : ''}<span class="sn"><span class="fg">${glyphSvg(codes[j])}</span>${esc(sans[j])}</span>${G.spent && G.spent[j] != null ? `<span class="tm">${fmtSpent(G.spent[j])}</span>` : ''}</button>`;
    }
  }
  const box = $('#pMoves'); box.innerHTML = h; box.scrollTop = box.scrollHeight;
  box.querySelectorAll('.mv').forEach(b => b.onclick = () => peek(+b.dataset.i));
}
const PHONE = matchMedia('(max-width:700px)');
function coach(mood, text, rec = null) {
  const c = $('#coach'); c.hidden = false;
  if (!rec) board.sanCtx = null;
  const { cap, box } = thought(c, { mood, text, caption: '', small: true });
  if (G && G.coachOn) wearCap(c.querySelector('.tb'));
  // phones: one bot. The opponent's avatar in the bar under the bubble is the one talking (mood + cap)
  if (G && G.mode === 'bot') {
    const av = $('#pTop .pav'), sv = av && av.querySelector('svg.bot, svg');
    if (av) wearCap(av, G.coachOn && PHONE.matches);
    if (sv && PHONE.matches) try { setEyes(sv, mood); } catch {}
  }
  if (rec) {
    cap.innerHTML = '<button class="btn white explain" type="button">Explain why</button>'; cap.querySelector('button').onclick = e => whyOnBoard(rec, e.currentTarget);
    if (PHONE.matches) { const row = document.createElement('div'); row.className = 'brow end'; row.append(cap); box.append(row); }
  }
  // coach mode: ask the coach about this move
  if (rec && G && G.coachOn) {
    const f = document.createElement('form'); f.className = 'askc';
    f.innerHTML = '<input type="text" placeholder="Ask the coach…" aria-label="Ask the coach"><button class="btn white" type="submit">Ask</button>';
    (c.querySelector('.who') || c).appendChild(f);   // compact, on the same row as the bot and Explain why
    f.onsubmit = async e => {
      e.preventDefault(); const inp = f.querySelector('input'), q = inp.value.trim(); if (!q) return; inp.value = '';
      const s = await sampleReady; if (!s) { toast("Questions need the AI helper, which isn't reachable right now."); return; }
      setRich(box, `You asked: ${q}\nHmm… 🤔`);
      const p = `You're a friendly chess coach (casual, short, 1-2 emojis, chess must be exactly right). Position before the move (FEN): ${rec.fen_before}. The player played ${rec.san} (${LABEL_TEXT[rec.label] || rec.label}). Engine note: ${rec.explain}\nThe player asks: "${q}"\nAnswer in at most 3 short sentences. Write moves in plain notation.`;
      try { const { text: a } = await s(p, { modelTier: 'quick', cache: false, onText: ({ text: x }) => setRich(box, `You asked: ${q}\n${x}`) }); setRich(box, `You asked: ${q}\n${a}`); }
      catch (err) { setRich(box, sampleErrorText(err)); }
    };
  }
  liveBadge();
}
// the bot's candid thoughts (normal play, easier bots): what it's eyeing, relief when you miss something, a joke otherwise
function say(mood, text) { if (!G || G.coachOn || G.mode !== 'bot') return; coach(mood, text); }
// before the game: a line that fits the bot's level (dumb → chill → cocky)
const OPENERS = [
  ['wait… which way do horsies go? 🐴', 'I just learned how pawns work, be nice 🥺', 'is the queen the one with the crown? asking for me 👑'],
  ["let's keep it chill 😌", 'gg in advance, unless I win 😇', "I'm vibing, you're vibing, let's play ✌️"],
  ["you won't last 5 moves 😏", 'I already know your first move. bold of you 💅', 'try not to blunder the queen this time 🙃'],
];
const JOKES = ['hmm, your move bestie 👀', 'just vibing on this square ngl', 'ok ok, I see you 😌', 'lowkey proud of that one', 'thinking… or pretending to 🤔', 'chess is hard fr 😮‍💨'];
const pickOne = a => a[Math.floor(Math.random() * a.length)];
// the Why bot hops onto the game board; "Got it" puts the live game back
function whyOnBoard(rec, from) {
  const c = $('#coach'); const ak = c.querySelector('.askc'); if (ak) ak.remove();
  endPeek(false);
  openWhy({ kind: 'move', rec, board, from, panel: c, mine: true, gotIn: c.querySelector('.cap') || c, restore: restoreBoard });
}
// peek at an earlier position from the move list; the live game (and clock) carry on underneath
function peek(j) {
  if (!G) return;
  if (j >= G.moves.length - 1) { endPeek(); return; }
  closeDemo(false);
  G.peek = j;
  const p = new Pos(G.startFen || undefined); for (const m of G.moves.slice(0, j + 1)) p._push(m);
  board.setPosition(p, G.moves[j], { animate: false, history: G.moves.slice(0, j + 1) }); board.setArrows([]); board.setLabel(null);
  board.setEyes(G.fx ? liveEyes(null, null, p) : {}); board.highlight(p.isCheck() ? [p.king(p.turn)] : [], 'chk');
  document.querySelectorAll('#pMoves .mv').forEach(b => b.classList.toggle('cur', +b.dataset.i === j));
  let pill = document.getElementById('peekPill');
  if (!pill) { pill = document.createElement('button'); pill.id = 'peekPill'; pill.type = 'button'; pill.className = 'btn peekpill'; pill.onclick = () => endPeek(); $('#playBoard').parentElement.appendChild(pill); }
  pill.textContent = 'Back to game ↩'; backPill();
}
function showIdea(ply, played, idea) {
  if (!G) return;
  if (ply > 0) peek(ply - 1);
  else { // the very first move: show the start position
    closeDemo(false); G.peek = -1;
    const p = new Pos(G.startFen || undefined); board.setPosition(p, null, { animate: false, history: [] }); board.setLabel(null);
    let pill = document.getElementById('peekPill');
    if (!pill) { pill = document.createElement('button'); pill.id = 'peekPill'; pill.type = 'button'; pill.className = 'btn peekpill'; pill.onclick = () => endPeek(); $('#playBoard').parentElement.appendChild(pill); }
    pill.textContent = 'Back to game ↩';
  }
  board.highlight([played.from, played.to]);
  board.setArrows([{ from: idea.from, to: idea.to, color: '#2E8B57' }]);
  const pc = board.pieces && board.pieces.get(idea.from); if (pc) { pc.classList.remove('ping'); void pc.offsetWidth; pc.classList.add('ping'); }
}
function endPeek(redraw = true) {
  const pill = document.getElementById('peekPill'); if (pill) pill.remove();
  if (!G || G.peek == null) return;
  G.peek = null; backPill(); if (redraw) { restoreBoard(); renderMoves(); }
}
function restoreBoard() {
  if (!G) return;
  board.setPosition(G.pos, null, { animate: false, history: G.moves });
  board.setEyes(liveEyes(null, null, G.pos)); board.setArrows([]);
  board.highlight(G.last ? [G.last.from, G.last.to] : []); board.highlight([], 'cosmic');
  board.highlight(G.pos.isCheck() ? [G.pos.king(G.pos.turn)] : [], 'chk');
  if (G.pos.isCheckmate()) { board.setEyes(mateEyes(G.pos)); board.showMate(G.pos); } else if (G.pos.isStalemate()) board.showStale(G.pos);
  const r = G.coachOn || G.over ? G.recs[G.moves.length - 1] : null; board.setLabel(r && G.last ? G.last.to : null, r ? (r.played.mate ? 'best' : r.label) : null);
}
function liveBadge() {
  const lg = document.getElementById('liveGame'); if (!lg || !G) return;
  lg.hidden = G.over || !G.moves.length; document.getElementById('liveMoves').textContent = G.moves.length ? Math.ceil(G.moves.length / 2) : '';
}

function applyMove(m) {
  if (G.peek != null) endPeek(false);
  const prev = G.pos.copy();
  const san = G.pos.san(m);
  G.pos._push(m); G.moves.push(m); G.last = m;
  const now = performance.now(); G.spent.push(G.untimed ? null : (now - G.turnAt) / 1000); G.turnAt = now; G.untimed = false;
  closeDemo(false); stopHint(); board.setArrows([]);
  board.setPosition(G.pos, m, { sound: true, history: G.moves });
  board.setLabel(null);
  board.highlight([], 'cosmic');
  board.setEyes(G.fx ? liveEyes(prev, m, G.pos) : {});
  board.highlight(G.pos.isCheck() ? [G.pos.king(G.pos.turn)] : [], 'chk');
  renderMoves(); renderSide();
  if (G.pos.isCheckmate()) finish(G.pos.turn ? '0-1' : '1-0', 'checkmate');
  else if (G.pos.isStalemate()) finish('1/2-1/2', 'stalemate');
  else if (G.pos.isInsufficient()) finish('1/2-1/2', 'not enough pieces left to mate');
  else if (G.pos.half >= 100) finish('1/2-1/2', 'the 50-move rule');
  return { prev, san };
}

async function userMove(from, to) {
  if (!G || G.over) return;
  const cands = G.pos.legal().filter(m => m.from === from && m.to === to); if (!cands.length) return;
  let m = cands[0];
  if (cands.some(x => x.promo)) { const pr = await pickPromo(to, G.pos.turn); if (!pr || !G || G.over) return; m = cands.find(x => x.promo === pr) || cands[0]; }
  if (!G.started) { G.started = true; renderSetup(); G.untimed = true; }   // moved straight from the setup screen: that first move isn't timed
  const g = G; const ply = g.moves.length;
  // did you just walk past a free capture? the bot notices (and is relieved)
  if (g.mode === 'bot') { const hang = [...enPrise(g.pos, !g.pos.turn).entries()].filter(([s, [, gain]]) => gain >= 1 && s !== m.to).sort((a, b) => b[1][1] - a[1][1])[0]; g.relief = hang ? `the ${({ p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' })[g.pos.pieceType(hang[0])]} on ${sqName(hang[0])}` : null; }
  const { prev } = applyMove(m);
  // coach: label the move with a quick engine look, then the bot replies
  g.busy = g.mode === 'bot' && !g.over;
  const eng = await engineReady;
  try {
    if (g.dead) return;
    const rec = await reviewMove(atDepth(eng, 11), book, prev, m, g.recs[ply - 1] || null, g.recs[ply - 2] || null);
    if (g.dead) return;
    g.recs[ply] = rec; if (g.coachOn) renderMoves();
    if (g.coachOn && (!g.over || rec.played.mate)) {
      if (g.fx) board.setEyes({ ...rec.eyes, ...liveEyes(prev, m, g.pos) });
      if (g.last === m) board.setLabel(m.to, rec.played.mate ? 'best' : rec.label);
      if (rec.label === 'brilliant' && g.fx) { board.highlight([], 'last'); board.highlight([m.from, m.to], 'cosmic'); play('brilliant'); }
      const line = rec.label === 'book' ? `${LABEL_TEXT.book}. Known opening theory.` : `${LABEL_TEXT[rec.label]}. ${personal(rec.less || rec.explain, rec.side)}`;
      // tapping a move the coach suggests instead: jump back to before this move, teal = what was played, green arrow = the idea
      board.sanCtx = { pos: prev, played: m, onMove: c => showIdea(ply, m, c) };
      coach(rec.played.mate ? 'happy' : MOOD[rec.label] || 'curious', `${rec.san}: ${line}`, rec);
    }
  } catch (e) { if (!e || !e.cancelled) console.error(e); }
  if (g.mode === 'bot' && !g.over && !g.dead) await botMove();
  g.busy = false;
}

async function botMove() {
  const g = G; g.busy = true;
  const eng = await engineReady;
  try {
    const lv = g.level, talks = !g.coachOn && Math.random() < lv.talk;
    const relief = g.relief; g.relief = null;
    if (talks && relief) say('surprised', `phew… you didn't take my ${relief.replace(/^the /, '')} 😮‍💨`);
    else if (!g.coachOn && lv.talk >= .6) say('attentive', 'hmm… 🤔');
    const [a, b] = lv.think, think = new Promise(r => setTimeout(r, a + Math.random() * (b - a)));
    let m = await eng.play(g.pos, { skill: lv.skill, depth: lv.depth, movetime: lv.movetime });
    await think;
    if (g.dead || g.over) { g.busy = false; return; }
    if (lv.slip && Math.random() < lv.slip) { const all = g.pos.legal(); m = all[Math.floor(Math.random() * all.length)]; }
    if (!m) { g.busy = false; return; }
    const found = g.pos.find(m) || g.pos.legal()[0];
    const prev = g.pos.copy();
    const { san } = applyMove(found);
    const [d] = describe(prev, found);
    if (!g.over && g.coachOn) {
      const danger = Object.values(liveEyes(prev, found, g.pos)).some(e => e.state === 'nervous');
      if (d.phrases.length) {
        const said = `I played ${san}, which ${join(d.phrases)}.`, mood = danger ? 'smug' : 'curious';
        coach(mood, said);
      }
    } else if (!g.over && (talks || (relief && lv.talk > 0))) {
      // honest thoughts only: what it took, what it's now eyeing, or just a joke
      const eye = d.threats[0];
      const line = d.capture && d.capture.gain > 0 ? `yoink, your ${d.capture.piece} 😋`
        : eye ? `ooh, eyeing your ${eye.piece} on ${eye.square} 👀`
        : d.check ? 'check! 😤' : relief ? `phew… you didn't take my ${relief.replace(/^the /, '')} 😮‍💨` : pickOne(JOKES);
      say(d.capture || eye ? 'smug' : 'happy', line);
    } else if (!g.over && !g.coachOn && lv.talk === 0) $('#coach').hidden = true;
  } catch (e) { if (!e || !e.cancelled) console.error(e); }
  g.busy = false;
  if (g === G) armHint();
}

// coach mode: hints while you think. On your turn, after HINT_FIRST ms without touching a piece, the coach gives a
// nudge (what to look for, never the move) and the piece it means does a little hop on its square, again every
// HINT_EVERY ms, until you pick a piece up. One hint per position; "Show me" draws the move.
const HINT_FIRST = 10000, HINT_EVERY = 10000;
let hintT = null, hopT = null;
function stopHint() { clearTimeout(hintT); clearInterval(hopT); hintT = hopT = null; }
function armHint() {
  stopHint();
  if (!G || !G.coachOn || G.mode !== 'bot' || G.over || !G.started || G.pos.turn !== G.you) return;
  const g = G, ply = g.moves.length;
  hintT = setTimeout(() => giveHint(g, ply), HINT_FIRST);
}
const hintLive = (g, ply) => g === G && !g.dead && !g.over && g.moves.length === ply && g.peek == null && !demoOpen();
async function giveHint(g, ply) {
  if (!hintLive(g, ply)) return;
  let h = g.hint && g.hint.ply === ply ? g.hint : null;
  if (!h) {
    const pos = g.pos.copy(); let best;
    try { const eng = await engineReady; best = await eng.play(pos, { skill: 20, depth: 10 }); } catch { return; }
    if (!hintLive(g, ply) || !best) return;
    const m = pos.find(best); if (!m) return;
    h = g.hint = { ply, m, text: hintText(pos, m) };
    coach('curious', h.text);
    const cap = $('#coach .cap');
    if (cap) { cap.innerHTML = '<button class="btn white explain" type="button">Show me</button>'; cap.querySelector('button').onclick = () => { stopHint(); if (hintLive(g, ply)) board.setArrows([{ from: m.from, to: m.to, color: '#2E8B57' }]); }; }
  }
  const hopIt = () => { if (!hintLive(g, ply)) return stopHint(); const el = board.pieces.get(h.m.from); if (el) { el.classList.remove('hint'); void el.offsetWidth; el.classList.add('hint'); setTimeout(() => el.classList.remove('hint'), 800); } };
  hopIt(); hopT = setInterval(hopIt, HINT_EVERY);
}
// what to look for, from the move the engine would play (a nudge, not the answer)
function hintText(pos, m) {
  const [d, after] = describe(pos, m), t = pos.pieceType(m.from), name = NAME[t], me = pos.turn;
  const mine = enPrise(pos, me);
  const runner = pos.pieces().find(([s, p]) => p === (me ? 'p' : 'P') && (me ? (s >> 3) <= 2 : (s >> 3) >= 5));
  if (after.isCheckmate()) return "There's a knockout blow here. Look hard at their king 👑";
  if (d.mate_threat) return 'Their king looks a little lonely. Can you build a real threat against it? 👀';
  if (d.capture && d.capture.gain > 0) return "Something of theirs isn't properly guarded. Can you spot it? 👀";
  if (d.capture) return 'Is there a trade that would help you here? ⚖️';
  if (d.fork.length) return `This ${name} could go after two things at once 🍴`;
  if (mine.has(m.from)) return `Your ${name} is in danger. Wouldn't it be nice to tuck it somewhere safe? 😬`;
  if (mine.size) return "One of your pieces is under attack. Wouldn't it be nice to look after it? 🛡️";
  if (runner && !d.capture) return `Wouldn't it be nice if you could stop that pawn on ${sqName(runner[0])}? 🛑`;
  if (d.traps.length) return 'One of their pieces is running out of squares… 🪤';
  if (d.pins.length) return 'Is there a way to pin one of their pieces? 📌';
  if (d.check) return 'Their king could use a little pressure 👀';
  if (m.promo) return 'That pawn is dreaming of the last rank 👑';
  if (d.threats.length) return `This ${name} could go after their ${d.threats[0].piece} 👀`;
  const home = { n: me ? [1, 6] : [57, 62], b: me ? [2, 5] : [58, 61] }[t];
  if (home && home.includes(m.from) && pos.ply() < 24) return "Wouldn't it be nice to get another piece into the game? 🐴";
  if (t === 'p') return 'A pawn move could help here. Think about the centre 🤔';
  return `This ${name} wants a better job. Where could it do more? 🤔`;
}

// promotion: pick queen, rook, bishop or knight right on the board
function pickPromo(to, white) {
  return new Promise(res => {
    const host = $('#playBoard'), [x, y] = board.xy(to);
    const box = document.createElement('div'); box.className = 'promo';
    box.style.left = (x * 12.5) + '%'; box.style[y < 4 ? 'top' : 'bottom'] = '0';
    const order = y < 4 ? ['q', 'n', 'r', 'b'] : ['b', 'r', 'n', 'q'];
    box.innerHTML = order.map(p => `<button type="button" data-p="${p}" aria-label="${({ q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' })[p]}">${pieceSvg(white ? p.toUpperCase() : p)}</button>`).join('');
    const shade = document.createElement('div'); shade.className = 'promoshade';
    // the tap that finished the pawn move also fires a click a moment later, right where the queen appears: ignore clicks for a beat
    const t0 = performance.now();
    const done = p => { if (performance.now() - t0 < 450) return; box.remove(); shade.remove(); res(p); };
    shade.onclick = () => done(null);
    for (const el of [box, shade]) for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'touchstart']) el.addEventListener(ev, e => e.stopPropagation());
    box.querySelectorAll('button').forEach(b => b.onclick = e => { e.stopPropagation(); done(b.dataset.p); });
    host.append(shade, box); box.querySelector('button').focus();
  });
}
const TAUNTS = ["No take-backs in a real game 😏", 'Nice try. Moves are forever 💅', "Take-backs live in coach mode. This isn't coach mode 😌", 'bold of you to want a redo 😂'];
function takeBack() {
  if (!G || !G.moves.length) return;
  if (G.mode === 'bot' && !G.coachOn && !G.over) { coach('smug', pickOne(TAUNTS)); return; }
  import('./core.js').then(({ engine }) => engine && engine.cancel());
  const n = G.mode === 'bot' ? (G.pos.turn === G.you ? 2 : 1) : 1;
  const keep = Math.max(0, G.moves.length - n);
  const moves = G.moves.slice(0, keep), recs = G.recs.slice(0, keep), spent = (G.spent || []).slice(0, keep);
  const p = new Pos(G.startFen || undefined); for (const m of moves) p._push(m);
  G.dead = true; const old = G;
  endPeek(false); G = { ...old, dead: false, peek: null, pos: p, moves, recs, spent, turnAt: performance.now(), over: false, result: null, busy: false, last: moves[moves.length - 1] || null };
  closeDemo(false); board.setPosition(p, null, { history: moves }); board.setLabel(null); board.setEyes({}); board.setArrows([]); board.highlight(G.last ? [G.last.from, G.last.to] : []); board.highlight([], 'chk');
  board.pieces.forEach(el => el.classList.remove('win'));
  $('#pReview').hidden = true; $('#pResult').hidden = true; $('#coach').hidden = false; $('#pAnalysis').hidden = true; $('#pResign').hidden = false; renderMoves(); renderSide();
  coach('curious', 'Taken back. Try again.');
  if (G.mode === 'bot' && G.pos.turn !== G.you) botMove(); else armHint();
}

function finish(result, why) {
  if (G.over) return;
  stopHint();
  G.over = true; G.result = result; renderClocks(); liveBadge(); renderMoves(); backPill();
  const youWon = G.mode === 'bot' && ((result === '1-0' && G.you) || (result === '0-1' && !G.you));
  const youLost = G.mode === 'bot' && !youWon && result !== '1/2-1/2';
  const draw = result === '1/2-1/2';
  const headline = draw ? 'Draw!' : result === '1-0' ? 'White Won!' : 'Black Won!';
  const happy = youWon || (G.mode !== 'bot' && !draw);
  // say exactly how it ended, and keep the board visible
  let how = why;
  if (why === 'checkmate') {
    const p = G.pos, k = p.king(p.turn), last = G.moves[G.moves.length - 1];
    const prev = new Pos(G.startFen || undefined); for (const m of G.moves.slice(0, -1)) prev._push(m);
    const san = prev.san(last), who = p.turn ? 'White' : 'Black';
    how = `Checkmate with ${san}. ${G.mode === 'bot' && (p.turn === G.you) ? 'Your' : who + "'s"} king on ${sqName(k)} is in check. ${mateText(p)}`;
    board.setEyes(mateEyes(p)); board.showMate(p);
    const wk = board.pieces.get(p.king(!p.turn)); if (wk) { wk.classList.add('win'); import('./pieces.js').then(m => m.setEyes(wk, 'happy')); }
  } else if (why === 'stalemate') { board.showStale(G.pos); how = staleText(G.pos);
  } else if (why === 'resigned') how = 'Resigned.'; else how = how[0].toUpperCase() + how.slice(1) + '.';
  const r = $('#pResult'); r.hidden = false;
  // just the counts; the moves themselves live in the analysis
  const c = counts();
  // short: the board already shows how it ended; the why lives in the review
  const sub = why === 'checkmate' ? '' : why === 'resigned' ? 'by resignation' : why;
  r.innerHTML = `<button class="rclose" type="button" aria-label="Close">✕</button><div class="rhead"><div class="rb"></div><div><h2>${esc(headline)}${sub ? ` <span class="muted rsub">${esc(sub)}</span>` : ''}</h2>${c ? `<p class="counts">${c}</p>` : ''}</div></div>
    <div class="row"><button class="btn ink" id="mReview">Analysis 🔍</button><button class="btn white" id="mNew">New game</button></div>`;
  // the winning king dances with happy eyes and a little confetti; a draw shows both kings, calm
  const rb = r.querySelector('.rb'); rb.classList.add('kings');
  // the same neon card whoever wins (the colour of the lime buttons); the king's shadow stays on the ground while he dances
  r.classList.add('rcard', 'rwin');
  rb.innerHTML = draw ? `<span class="kgw"><span class="kg">${pieceSvg('K')}</span></span><span class="kgw"><span class="kg">${pieceSvg('k')}</span></span>` : `<span class="kgw dance"><span class="kg dance">${pieceSvg(result === '1-0' ? 'K' : 'k')}</span></span>`;
  // desktop: the move list sits inside the card, like Shady's mockup
  if (!PHONE.matches) r.appendChild($('#pMoves'));
  rb.querySelectorAll('.kg svg').forEach(s => setEyes(s, draw ? 'sleepy' : 'happy'));
  r.classList.toggle('rdraw', draw);
  // a slow, faint drizzle of confetti behind the card's text, in the winner's colour (both for a draw)
  const dz = document.createElement('div'); dz.className = 'drz'; dz.setAttribute('aria-hidden', 'true');
  dz.innerHTML = Array.from({ length: 16 }, (_, k) => { const col = draw ? (k % 2 ? 'w' : 'b') : result === '1-0' ? 'w' : 'b';
    return `<i class="${col}" style="left:${(k * 6.3 + Math.random() * 5).toFixed(1)}%;--dur:${(5 + Math.random() * 4).toFixed(1)}s;--del:${(-Math.random() * 8).toFixed(1)}s;--sw:${(Math.random() * 30 - 15).toFixed(0)}px;--rot:${Math.round(Math.random() * 360)}deg"></i>`; }).join('');
  r.prepend(dz);
  $('#coach').hidden = true; $('#pReview').hidden = true; $('#pAnalysis').hidden = false; $('#pResign').hidden = true;
  $('#mReview').onclick = () => import('./reviewui.js').then(m => m.startReview(gamePgn()));
  r.querySelector('.rclose').onclick = () => { r.hidden = true; };
  $('#mNew').onclick = () => { location.hash = '#home'; };
  if (happy) { play('win'); requestAnimationFrame(() => confetti(rb)); } else if (youLost) play('lose');
  store.set('lastGame', gamePgn());
}
// "10 best · 3 mistakes · 2 blunders" for your moves (both sides when two people play)
function counts() {
  const mine = r => G.mode !== 'bot' || (r.side === 'White') === G.you;
  const rs = G.recs.filter(r => r && mine(r)); if (!rs.length) return '';
  const n = f => rs.filter(f).length;
  const best = n(r => ['brilliant', 'great', 'best'].includes(r.label) || r.played.mate), mis = n(r => ['mistake', 'miss'].includes(r.label)), bl = n(r => r.label === 'blunder');
  const bit = (k, num, word) => `<span class="ct">${badge(k)}<b>${num}</b> ${word}${num === 1 ? '' : 's'}</span>`;
  const acc = G.mode === 'bot' ? accuracy(G.recs, G.you ? 'White' : 'Black') : null;
  return [acc != null ? `<span class="ct acc"><b>${Math.round(acc)}%</b> accuracy</span>` : '', best ? bit('best', best, 'best').replace(' bests', ' best') : '', mis ? bit('mistake', mis, 'mistake') : '', bl ? bit('blunder', bl, 'blunder') : ''].filter(Boolean).join('<i>·</i>');
}
function highlights() {
  const mine = r => G.mode !== 'bot' || (r.side === 'White') === G.you;
  const p0 = new Pos(G.startFen || undefined), ply0 = p0.ply();
  const items = G.recs.map((r, i) => r && mine(r) ? { r, i } : null).filter(Boolean);
  const RANK = { brilliant: 5, great: 4, best: 3, excellent: 2 };
  const good = items.filter(x => RANK[x.r.label] || x.r.played.mate).sort((a, b) => (b.r.played.mate ? 9 : RANK[b.r.label]) - (a.r.played.mate ? 9 : RANK[a.r.label]) || b.r.loss - a.r.loss);
  const bad = items.filter(x => ['blunder', 'mistake', 'miss'].includes(x.r.label)).sort((a, b) => b.r.loss - a.r.loss)[0];
  const pick = good.slice(0, bad ? 2 : 3).sort((a, b) => a.i - b.i).map(x => ({ ...x, title: x.r.played.mate ? 'The finish' : x.r.label === 'brilliant' ? 'Brilliant!' : 'Best moment' }));
  if (bad) pick.push({ ...bad, title: 'Worth a look' });
  return pick.map(({ r, i, title }) => { const ply = ply0 + i, n = Math.floor(ply / 2) + 1; return { i, title, san: r.san, label: r.played.mate ? 'best' : r.label, no: ply % 2 === 0 ? `${n}.` : `${n}…` }; });
}
// confetti: little paper pieces burst out from the winning king, flip in 3D (squash + darker back side) and flutter down
function confetti(from) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cv = document.createElement('canvas'); cv.className = 'confetti'; document.body.appendChild(cv);
  const dpr = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight;
  cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext('2d'); g.scale(dpr, dpr);
  const r = from && from.getBoundingClientRect(), ox = r ? r.left + r.width / 2 : W / 2, oy = r ? r.top + r.height * .45 : H / 3;
  const cols = [['#CFEF45', '#9DBA22'], ['#9ED3F5', '#5FA3CF'], ['#E5483C', '#A92F26'], ['#9A57E6', '#6A33AD'], ['#F2C14E', '#C2912A'], ['#FFFFFF', '#D9D2C3']];
  const P = [], burst = (n, power) => { for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (Math.random() - .5) * Math.PI * 1.1, v = power * (.45 + Math.random() * .75), strip = Math.random() < .25;
    P.push({ x: ox, y: oy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, w: strip ? 3 : 6 + Math.random() * 5, h: strip ? 11 + Math.random() * 6 : 4 + Math.random() * 3,
      rot: Math.random() * 6.28, vr: (Math.random() - .5) * .3, flip: Math.random() * 6.28, vf: .12 + Math.random() * .22, sway: Math.random() * 6.28, c: cols[Math.floor(Math.random() * cols.length)], t: 0, life: 150 + Math.random() * 70 });
  } };
  burst(120, 15); setTimeout(() => burst(55, 11), 320);
  let last = performance.now();
  const step = now => {
    const k = Math.min(2.5, (now - last) / 16.7); last = now;
    g.clearRect(0, 0, W, H);
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i]; p.t += k;
      p.vx *= Math.pow(.985, k); p.vy = Math.min(p.vy + .32 * k, 3.4 + Math.sin(p.flip) * .6);   // gravity, with air drag capping the fall
      p.sway += .07 * k; p.x += (p.vx + Math.sin(p.sway) * .9) * k; p.y += p.vy * k;
      p.rot += p.vr * k; p.flip += p.vf * k;
      const sy = Math.cos(p.flip), a = Math.min(1, (p.life - p.t) / 40);
      if (a <= 0 || p.y > H + 30) { P.splice(i, 1); continue; }
      g.save(); g.globalAlpha = a; g.translate(p.x, p.y); g.rotate(p.rot); g.scale(1, Math.max(.08, Math.abs(sy)));
      g.fillStyle = sy > 0 ? p.c[0] : p.c[1]; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); g.restore();
    }
    if (P.length || now - start < 400) requestAnimationFrame(step); else cv.remove();
  };
  const start = performance.now(); requestAnimationFrame(step);
}
function gamePgn() {
  const bot = G.mode === 'bot', lv = `Computer (${G.level.name})`;
  return pgnFrom({ Event: bot ? `Chessplain vs computer (${G.level.name})` : 'Chessplain, two players', White: bot ? (G.you ? 'You' : lv) : 'White', Black: bot ? (G.you ? lv : 'You') : 'Black', Result: G.result || '*', ...(G.startFen ? { SetUp: '1', FEN: G.startFen } : {}) }, G.startFen, G.moves, G.spent);
}
export function playing() { return G && !G.over && G.moves.length > 0; }
