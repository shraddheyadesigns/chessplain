import { $, esc, bootEngine, store, toast, cosmicDither, redDither, mateEyes as mateEyesOf, setPieceIcon } from './core.js';
import { defs, onPieceScared, CLOUD, grainTile, pieceSvg, setEyes, PIN_SVG, FORK_SVG } from './pieces.js';
setPieceIcon(code => pieceSvg(code));
import { BoardView } from './board.js';
import { Pos, Move, parseSq } from './pos.js';
import { initPlay, newGame, LEVELS, TIMES } from './play.js';
import { initReview, listGames } from './reviewui.js';
import { initScan } from './scan.js';
import { mountBot, thought } from './why.js';
import { play, isMuted, setMuted } from './sound.js';

$('#svgDefs').innerHTML = defs();
cosmicDither(); redDither();
// dither dot size: a whole number of screen pixels so the dots stay crisp (3 on retina = 1.5 CSS px, 5 on 3× phones, 2 on 1× screens)
const DPR = devicePixelRatio || 1, DOT = DPR >= 2.5 ? 5 : DPR >= 1.5 ? 3 : 2, DOTCSS = DOT / DPR;
// draw a small dither (one canvas pixel per dot) at screen resolution, each dot DOT screen pixels, no smoothing
function crisp(c) { const u = document.createElement('canvas'); u.width = c.width * DOT; u.height = c.height * DOT;
  const g = u.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(c, 0, 0, u.width, u.height); return u; }
// home: an ordered (Bayer) dither that is densest at the very top and thins out to nothing by the middle of the screen
{ try {
  const W = 16, Hh = Math.ceil(480 / DOTCSS), c = document.createElement('canvas'); c.width = W; c.height = Hh;
  const g = c.getContext('2d'), img = g.createImageData(W, Hh), B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let y = 0; y < Hh; y++) { const v = Math.pow(Math.max(0, 1 - y / (Hh * .72)), 1.7) * .9;
    for (let x = 0; x < W; x++) { const on = v > (B[(y % 4) * 4 + (x % 4)] + .5) / 16; img.data[(y * W + x) * 4 + 3] = on ? 255 : 0; } }
  g.putImageData(img, 0, 0); const u = crisp(c), st = document.documentElement.style;
  st.setProperty('--rain', `url(${u.toDataURL()})`); st.setProperty('--rainw', u.width / DPR + 'px'); st.setProperty('--rainh', u.height / DPR + 'px');
} catch {} }
// halo dither: a still Bayer dither gradient around the hero board (same dots as the rain), densest at the board's edge;
// pink right at the board, turning purple further out. Drawn in colour (not a mask) so the hue can change with distance.
function halo() { try {
  const hb = document.querySelector('.heroBoard'); if (!hb) return;
  const P = DOTCSS, r = hb.getBoundingClientRect(), bw = r.width || 600, room = innerWidth - r.right - 4;
  const pad = Math.round(Math.max(18, Math.min(innerWidth <= 700 ? 30 : 72, room))), S = Math.round((bw + pad * 2) / P), m = pad / P;
  hb.style.setProperty('--hpad', pad + 'px');
  const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], pink = [214, 108, 196], purple = [122, 70, 210];
  const c = document.createElement('canvas'); c.width = S; c.height = S;
  const g = c.getContext('2d'), img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = Math.max(m - x, 0, x - (S - m)), dy = Math.max(m - y, 0, y - (S - m));
    if (!dx && !dy) continue;
    const d = Math.min(1, Math.hypot(dx, dy) / m), v = Math.pow(1 - d, 1.7) * .9;
    if (v > (B[(y % 4) * 4 + (x % 4)] + .5) / 16) { const t = Math.min(1, d * 1.6), i = (y * S + x) * 4;
      for (let k = 0; k < 3; k++) img.data[i + k] = Math.round(pink[k] + (purple[k] - pink[k]) * t); img.data[i + 3] = 255; }
  }
  g.putImageData(img, 0, 0); document.documentElement.style.setProperty('--halo', `url(${crisp(c).toDataURL()})`);
} catch {} }
requestAnimationFrame(halo); let haloT; addEventListener('resize', () => { clearTimeout(haloT); haloT = setTimeout(halo, 300); });
{ const g = grainTile([90, 70, 30], .16, 96); if (g) document.documentElement.style.setProperty('--grain', `url(${g})`); }
{ const g = grainTile([40, 110, 190], .075, 96); if (g) document.documentElement.style.setProperty('--grainB', `url(${g})`); }
{ const g = grainTile([170, 120, 235], .2, 96); if (g) document.documentElement.style.setProperty('--grainP', `url(${g})`); }
{ const g = grainTile([60, 45, 20], .11, 96); if (g) document.documentElement.style.setProperty('--grainS', `url(${g})`); }
// label tints: a visible grain (dark specks on light, light specks on dark)
{ const g = grainTile([50, 35, 15], .3, 96); if (g) document.documentElement.style.setProperty('--grainK', `url(${g})`); }
{ const g = grainTile([255, 250, 240], .22, 96); if (g) document.documentElement.style.setProperty('--grainW', `url(${g})`); }
mountBot($('#logoMark'), 'happy');
onPieceScared(() => play('chatter'));

// sound toggle
const SPK = '<svg viewBox="0 0 24 24"><path d="M4 10v4h4l5 4V6L8 10z"/>', mb = $('#muteBtn');
const drawMute = () => { mb.innerHTML = SPK + (isMuted() ? '<path d="m17 9 5 6M22 9l-5 6"/>' : '<path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>') + '</svg>'; mb.setAttribute('aria-label', isMuted() ? 'Sound off' : 'Sound on'); };
mb.onclick = () => { setMuted(!isMuted()); drawMute(); if (!isMuted()) play('move'); }; drawMute();
// dark mode knob
const tb = $('#themeBtn');
const drawTheme = () => { const dark = document.documentElement.dataset.theme === 'dark';
  tb.innerHTML = dark ? '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></svg>'
    : '<svg viewBox="0 0 24 24"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>';
  tb.setAttribute('aria-label', dark ? 'Light mode' : 'Dark mode'); tb.title = dark ? 'Light mode' : 'Dark mode'; };
tb.onclick = () => { const dark = document.documentElement.dataset.theme !== 'dark';
  if (dark) document.documentElement.dataset.theme = 'dark'; else delete document.documentElement.dataset.theme;
  try { localStorage.setItem('chessplain.theme', dark ? 'dark' : 'light'); } catch {} drawTheme(); };
drawTheme();

// drifting clouds in the sky
$('#sky').innerHTML = [[8, 90, 70], [26, 140, 95], [52, 70, 60], [71, 120, 80]].map(([top, w, dur], i) =>
  `<svg viewBox="-110 -90 220 190" style="top:${top}%;width:${w}px;animation-duration:${dur}s;animation-delay:-${i * 19}s"><path d="${CLOUD}" fill="#fff"/></svg>`).join('');

// ---- router
const VIEWS = ['home', 'play', 'review', 'scan'];
function route() {
  let v = (location.hash || '#home').slice(1); if (!VIEWS.includes(v)) v = 'home';
  for (const x of VIEWS) $('#v-' + x).classList.toggle('on', x === v);
  document.querySelectorAll('nav.tabs a').forEach(a => { if (a.getAttribute('href') === '#' + v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  if (v === 'play' && !window.__gameStarted) startFromSettings();
  $('#mtitle').textContent = { home: 'Chessplain', play: 'Play', review: 'Analysis', scan: 'Scan a board' }[v];
  document.querySelector('.rail').classList.remove('open'); $('#burger').setAttribute('aria-expanded', 'false');
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);
// phones: the rail becomes a top bar with a menu
$('#burger').onclick = e => { e.stopPropagation(); const r = document.querySelector('.rail'); const on = r.classList.toggle('open'); $('#burger').setAttribute('aria-expanded', String(on)); };
document.addEventListener('click', e => { const r = document.querySelector('.rail'); if (r.classList.contains('open') && !e.target.closest('.rail .in')) { r.classList.remove('open'); $('#burger').setAttribute('aria-expanded', 'false'); } });

// ---- home: one playful sentence instead of a settings form
const COLORS = [{ v: 'w', name: 'White' }, { v: 'b', name: 'Black' }, { v: 'r', name: 'either colour' }];
const S = { time: store.get('time', 1), level: store.get('level', 2), color: store.get('color', 'w') };
function drawWords() {
  $('#wTime').textContent = TIMES[S.time].s ? TIMES[S.time].name : 'relaxed, no-clock';
  $('#wLevel').textContent = LEVELS[S.level].name;
  $('#wColor').textContent = (COLORS.find(c => c.v === S.color) || COLORS[0]).name;
}
let touched = false;
const STEP = {
  wTime: () => { S.time = (S.time + 1) % TIMES.length; },
  wLevel: () => { S.level = (S.level + 1) % LEVELS.length; },
  wColor: () => { const i = COLORS.findIndex(c => c.v === S.color); S.color = COLORS[(i + 1) % COLORS.length].v; },
};
const pop = id => { const el = $('#' + id); el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); };
for (const id of Object.keys(STEP)) $('#' + id).onclick = () => { touched = true; STEP[id](); store.set('time', S.time); store.set('level', S.level); store.set('color', S.color); drawWords(); pop(id); };
drawWords();
window.addEventListener('chessplain:settings', () => { S.time = store.get('time', 1); S.level = store.get('level', 2); S.color = store.get('color', 'w'); touched = true; drawWords(); });
{ let k = 0, over = false; $('#madlib').addEventListener('pointerenter', () => over = true); $('#madlib').addEventListener('pointerleave', () => over = false);
  setInterval(() => {
    if (touched || over || document.hidden || !(location.hash === '' || location.hash === '#home') || !$('#madlib').closest('.slide').classList.contains('on')) return;
    const id = ['wTime', 'wLevel', 'wColor'][k++ % 3]; STEP[id](); drawWords(); pop(id);
  }, 2600); }
function startFromSettings(mode = 'bot') { window.__gameStarted = true; newGame({ mode, level: S.level, time: TIMES[S.time].s, color: S.color }); }
$('#startGame').onclick = () => startFromSettings('bot');
window.addEventListener('chessplain:newgame', () => startFromSettings('bot'));
$('#passPlay').onclick = () => startFromSettings('friend');
document.addEventListener('keydown', e => { if (e.key === 'Enter' && (location.hash === '' || location.hash === '#home') && !/INPUT|TEXTAREA|BUTTON/.test(document.activeElement.tagName)) startFromSettings('bot'); });
for (const id of ['#camHome', '#upHome']) $(id).addEventListener('change', e => { const f = e.target.files[0]; if (!f) return; location.hash = '#scan'; const dt = new DataTransfer(); dt.items.add(f); const up = $('#upScan'); up.files = dt.files; up.dispatchEvent(new Event('change')); e.target.value = ''; });

thought($('#heroThink'), { mood: 'happy', small: true, text: "I'll toast your wins and roast your blunders 🔥" });
thought($('#revThink'), { mood: 'curious', small: true, text: "Let's see where it went sideways 👀" });
thought($('#scanThink'), { mood: 'curious', small: true, text: "Pic of a board? Bet. I'll read it 📸" });

// ---- hero carousel: play / scan / review. The active pill fills up, then the next one takes over.
{
  const slides = [...document.querySelectorAll('.slide')], dots = [...document.querySelectorAll('#hdots button')], L = $('#heroL');
  const DUR = 9000; let cur = 0, t = 0, last = performance.now(), paused = false;
  const show = i => {
    cur = (i + slides.length) % slides.length; t = 0;
    slides.forEach((x, j) => { x.classList.toggle('on', j === cur); x.setAttribute('aria-hidden', j === cur ? 'false' : 'true'); x.querySelectorAll('button,label,a').forEach(b => b.tabIndex = j === cur ? 0 : -1); });
    dots.forEach((d, j) => { d.classList.toggle('on', j === cur); d.setAttribute('aria-selected', j === cur); d.style.removeProperty('--p'); });
  };
  dots.forEach((d, j) => d.onclick = () => show(j));
  L.addEventListener('pointerenter', () => paused = true); L.addEventListener('pointerleave', () => paused = false);
  L.addEventListener('focusin', () => paused = true); L.addEventListener('focusout', () => paused = false);
  // the frame loop only runs while the carousel is actually moving (home tab, visible, not hovered),
  // so other screens and background tabs don't pay for a 60 fps loop
  let raf = 0;
  const live = () => !paused && !document.hidden && (location.hash === '' || location.hash === '#home');
  const tick = now => {
    raf = 0; if (!live()) return;
    const dt = Math.min(now - last, 100); last = now;
    t += dt; dots[cur].style.setProperty('--p', Math.min(1, t / DUR).toFixed(3));
    if (t >= DUR) show(cur + 1);
    raf = requestAnimationFrame(tick);
  };
  const wake = () => { if (!raf && live()) { last = performance.now(); raf = requestAnimationFrame(tick); } };
  L.addEventListener('pointerleave', wake); L.addEventListener('focusout', wake);
  addEventListener('hashchange', wake); document.addEventListener('visibilitychange', wake);
  show(0); wake();
}

// ---- hero board: little scenes where the pieces act out their feelings
const hero = new BoardView($('#heroBoard'), { mini: true, coords: false, fx: true });
const hbot = $('#hbot'), hbotSvg = mountBot(hbot.querySelector('.bs'), 'curious');
const SCENES = [
  { pre: 'r3k3/8/8/1N6/8/8/5PPP/6K1 w - - 0 1', mv: 'b5c7', focus: 'c7', cap: `<span class="capic">${FORK_SVG}</span> Fork! The knight can't decide`, eyes: { c7: { state: 'darting', look_at: ['a8', 'e8'], mark: 'fork' }, a8: { state: 'nervous', look_at: 'c7' }, e8: { state: 'nervous', look_at: 'c7' } } },
  { pre: '4k3/8/2n5/8/8/3B4/5PPP/6K1 w - - 0 1', mv: 'd3b5', focus: 'c6', cap: `<span class="capic">${PIN_SVG}</span> Pinned, and not happy about it`, eyes: { c6: { state: 'stuck', look_at: 'b5', mark: 'pin' }, b5: { state: 'smug', look_at: 'c6' } } },
  { pre: '6k1/5ppp/8/8/R4n2/8/5PPP/6K1 w - - 0 1', mv: 'a4f4', focus: 'f4', mood: 'surprised', cap: 'Rook takes. All aboard the train!', eyes: { f4: { state: 'smug', look_at: 'g8' } } },
  { pre: '6k1/5ppp/8/4n3/8/8/5PPP/Q5K1 w - - 0 1', mv: 'a1e5', focus: 'e5', mood: 'surprised', cap: 'Queen takes. Roll out the red carpet!', eyes: { e5: { state: 'smug', look_at: 'g8' }, g8: { state: 'nervous', look_at: 'e5' } } },
  { pre: '4k3/8/3q4/8/4P3/8/5PPP/6K1 b - - 0 1', mv: 'd6d5', focus: 'd5', cap: 'Uh oh, the queen is hanging', eyes: { d5: { state: 'nervous', look_at: 'e4' }, e4: { state: 'smug', look_at: 'd5' } } },
  { pre: 'r1bq1rk1/pppn1ppp/4p3/3pP3/1b1P4/2NB1N2/PPP2PPP/R2QK2R w KQ - 0 8', mv: 'd3h7', focus: 'h7', mood: 'happy', cap: '<span class="badge L-brilliant">!!</span> Brilliant: the bishop sacrifice on h7', eyes: { h7: { state: 'smug', look_at: 'g8' }, g8: { state: 'nervous', look_at: 'h7' }, f3: { state: 'curious', look_at: 'g5' }, d1: { state: 'curious', look_at: 'h5' } }, cosmic: ['d3', 'h7'] },
  { pre: '4k3/8/3q4/8/4N3/8/5PPP/6K1 w - - 0 1', mv: 'e4d6', focus: 'd6', mood: 'surprised', cap: 'Knight kicks the queen away, with check!', eyes: { d6: { state: 'smug', look_at: 'e8' }, e8: { state: 'nervous', look_at: 'd6' } } },
  { pre: '4k3/8/8/3n4/4P3/8/5PPP/6K1 w - - 0 1', mv: 'e4d5', focus: 'd5', mood: 'happy', cap: 'Pawn slashes the knight. Small but brave', eyes: { d5: { state: 'smug', look_at: 'e8' }, e8: { state: 'nervous', look_at: 'd5' } } },
  { pre: '6k1/1P6/8/8/8/8/5PPP/6K1 w - - 0 1', mv: 'b7b8q', focus: 'b8', mood: 'surprised', cap: 'Promotion! The pawn becomes a queen', eyes: { b8: { state: 'happy' }, g8: { state: 'nervous', look_at: 'b8' } } },
  { pre: '6k1/6p1/8/8/8/8/1B3PPP/6K1 w - - 0 1', mv: 'b2g7', focus: 'g7', mood: 'happy', cap: 'Bishop grapples in and takes the pawn', eyes: { g7: { state: 'smug', look_at: 'g8' }, g8: { state: 'nervous', look_at: 'g7' } } },
  { pre: '7k/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', mv: 'd1d8', focus: 'h8', mood: 'surprised', cap: 'Back-rank checkmate. XX', eyes: { d8: { state: 'smug', look_at: 'h8' }, g1: { state: 'happy' } } },
];
const wait = ms => new Promise(r => setTimeout(r, ms));
let bx = null, by = null;
// px position (inside .heroBoard) for the bot standing on a square
function spot(s) {
  const hb = hero.el.parentElement.getBoundingClientRect(), br = hero.el.getBoundingClientRect(), q = br.width / 8, [x, y] = hero.xy(s), w = hbot.offsetWidth;
  return [br.left - hb.left + (x + .5) * q - w / 2, br.top - hb.top + (y + .5) * q - w * .62];
}
function hopTo([x, y], dur = 520) {
  if (bx == null) { bx = x; by = y; }
  const peak = Math.min(by, y) - 26 - Math.hypot(x - bx, y - by) * .1;
  const a = hbot.animate([{ left: bx + 'px', top: by + 'px' }, { left: (bx + x) / 2 + 'px', top: peak + 'px' }, { left: x + 'px', top: y + 'px' }], { duration: dur, easing: 'ease-in-out' });
  bx = x; by = y; hbot.style.left = x + 'px'; hbot.style.top = y + 'px';
  return a.finished.catch(() => {});
}
// the nearest EMPTY square a couple of steps from the action, so he never stands on a piece
function perchFor(pos, focus) {
  const f = focus & 7, r = focus >> 3; let best = null, bd = 1e9;
  for (let s = 0; s < 64; s++) {
    if (pos.at(s)) continue;
    const d = Math.max(Math.abs((s & 7) - f), Math.abs((s >> 3) - r)); if (d < 1) continue;
    const score = Math.abs(d - 1.6) + ((s >> 3) === r || (s & 7) === f ? 0 : .3);
    if (score < bd) { bd = score; best = s; }
  }
  return best;
}
function aim(focus) {
  const [px, py] = spot(focus), cx = bx, cy = by, ang = Math.atan2(py - cy, px - cx);
  hbot.querySelector('.ptr').style.transform = `translate(${(Math.cos(ang) * 190).toFixed(0)}%,${(Math.sin(ang) * 190).toFixed(0)}%) rotate(${(ang * 180 / Math.PI).toFixed(0)}deg)`;
  return ang;
}
let si = 0, busy = false;
async function playScene() {
  if (busy) return; busy = true;
  const s = SCENES[si++ % SCENES.length], pre = new Pos(s.pre), m = pre.find(Move.fromUci(s.mv));
  hero.setPosition(pre, null, { animate: false }); hero.setEyes({}); hero.setArrows([]); hero.setLabel(null);
  hero.highlight([], 'chk'); hero.highlight([], 'cosmic'); hero.highlight([], 'last'); $('#heroBoard').parentElement.classList.remove('brill');
  $('#heroCap').style.opacity = 0;
  hbot.querySelector('.ptr').style.opacity = 0; setEyes(hbotSvg, 'attentive');
  await hopTo(spot(m.from), 560); await wait(160);
  const next = pre.copy(); next._push(m);
  const h = hopTo(spot(m.to), 600);
  hero.setPosition(next, m);
  await h; await wait(260);
  hero.setEyes(next.isCheckmate() ? { ...mateEyesOf(next), ...s.eyes } : s.eyes);
  if (next.isCheck() && !next.isCheckmate()) hero.highlight([next.king(next.turn)], 'chk');
  if (next.isCheckmate()) hero.showMate(next); else if (next.isStalemate()) hero.showStale(next);
  if (s.cosmic) { hero.highlight(s.cosmic.map(parseSq), 'cosmic'); $('#heroBoard').parentElement.classList.add('brill'); }
  $('#heroCap').innerHTML = s.cap; $('#heroCap').style.opacity = 1;
  const focus = parseSq(s.focus), perch = perchFor(next, focus);
  await hopTo(spot(perch), 560);
  const ang = aim(focus); hbot.querySelector('.ptr').style.opacity = 1;
  setEyes(hbotSvg, s.mood || 'curious', [Math.cos(ang), Math.sin(ang) * .6]);
  busy = false;
}
playScene(); setInterval(() => { if ((location.hash === '' || location.hash === '#home') && !document.hidden) playScene(); }, 5600);

// ---- boot
initPlay(); initScan();
bootEngine();
fetch('data/games.txt').then(r => r.text()).then(t => {
  const games = initReview(t);
  const mine = games.filter(g => /shrathart/i.test((g.headers.White || '') + (g.headers.Black || '')));
  listGames(mine, $('#homeGames'), 'rows');
  if (mine[0]) {
    const g = mine[0], me = /shrathart/i.test(g.headers.White || '') ? 'White' : 'Black';
    $('#lastOpp').textContent = (me === 'White' ? g.headers.Black : g.headers.White) || 'your last opponent';
    $('#reviewLast').onclick = () => $('#homeGames .node').click();
  } else $('#reviewLast').onclick = () => (location.hash = '#review');
  $('#seeGames').onclick = () => $('#homeGames').closest('.hcard').scrollIntoView({ behavior: 'smooth', block: 'start' });
  listGames(games.filter(g => !mine.includes(g)), $('#famousGames'), 'plain');
}).catch(() => toast('Sample games could not load.'));
route();
