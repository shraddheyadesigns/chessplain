// Shared app state: engine, opening book, Claude, small UI helpers.
import { UciEngine, workerTransport } from './uci.js';
import { Pos } from './pos.js';
import { describe, enPrise } from './review.js';
import { sqName } from './pos.js';

export const $ = s => document.querySelector(s);
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const store = {
  get(k, d) { try { const v = localStorage.getItem('chessplain.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('chessplain.' + k, JSON.stringify(v)); } catch {} },
};
export function toast(msg, ms = 2600) { const t = $('#toast'); t.textContent = msg; t.style.display = 'block'; clearTimeout(t._h); t._h = setTimeout(() => (t.style.display = 'none'), ms); }
export function status(text, cls = '') { const s = $('#status'); s.className = 'item status ' + cls; s.querySelector('span:last-child').textContent = text; }

// ---- engine: WebAssembly build, with a plain-JS fallback if WebAssembly can't run here
let engineResolve; export const engineReady = new Promise(r => (engineResolve = r));
export let engine = null;
async function tryEngine(url, ms) {
  const t = workerTransport(url);
  const e = new UciEngine(t, 16);
  const ok = await Promise.race([e.init().then(() => true), new Promise(r => setTimeout(() => r(false), ms)), new Promise(r => (t.worker.onerror = () => r(false)))]);
  if (!ok) { t.worker.terminate(); return null; }
  return e;
}
export async function bootEngine() {
  status('Starting the engine…');
  let e = null;
  try { if (typeof WebAssembly === 'object') e = await tryEngine('engine/stockfish-19-lite-single.js', 12000); } catch {}
  if (!e) { status('Starting the engine (slower mode)…'); try { e = await tryEngine('engine/stockfish-19-asm.js', 20000); if (e) e.slow = true; } catch {} }
  if (!e) { status('Engine could not start', 'err'); return; }
  engine = e; status(e.slow ? 'Engine ready (slower mode)' : 'Engine ready', 'ok');
  engineResolve(e);
}
// a view of the engine at a fixed depth (review.js reads eng.depth)
export function atDepth(eng, depth) { return { depth, lines: (p, m = 2, r = null, d = null) => eng.lines(p, m, r, d || depth) }; }

// ---- gate: lets the Why bot jump ahead of a running review
export const gate = { held: 0, waiters: [], hold() { this.held++; }, release() { this.held = Math.max(0, this.held - 1); if (!this.held) { const w = this.waiters; this.waiters = []; w.forEach(f => f()); } }, wait() { return this.held ? new Promise(r => this.waiters.push(r)) : Promise.resolve(); } };

// ---- opening book (hashed EPDs) with names
const fnv = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16); };
export const book = { set: new Set(), names: {}, has(epd) { return this.set.has(fnv(epd)); }, name(epd) { return this.names[fnv(epd)] || null; } };
export const bookReady = fetch('data/book.json').then(r => r.json()).then(j => { book.set = new Set(j.book); book.names = j.names; }).catch(() => {});
export function openingName(positions, upto) { for (let i = upto; i >= 0; i--) { const n = book.name(positions[i].epd()); if (n) return n; } return null; }

// ---- Claude (the viewer's own account, via the artifact runtime)
export let sample = null;
export const sampleReady = (async () => {
  try { if (window.claude && window.claude.use) sample = await window.claude.use('sample'); } catch { sample = null; }
  if (!sample) sample = await webBridge();   // on our own site: the /api/ai function (Gemini) stands in for Claude
  return sample;
})();
// Same shape as Claude's sample: s(prompt, {signal, onText}) → {text}; s.json(prompt, {images}) → object; s.limits().
async function webBridge() {
  if (!/^https?:$/.test(location.protocol)) return null;
  try { const r = await fetch('/api/ai', { method: 'GET' }); if (!r.ok) return null; const j = await r.json(); if (!j.ok) return null; } catch { return null; }
  const call = async (body, signal) => {
    let r;
    try { r = await fetch('/api/ai', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal }); }
    catch (e) { const err = new Error('network'); err.code = e && e.name === 'AbortError' ? 'cancelled' : 'web_error'; throw err; }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const err = new Error(j.error || 'ai'); err.code = r.status === 429 ? 'rate_limited' : r.status === 503 ? 'busy' : 'web_error'; throw err; }
    return j;
  };
  // phone photos are big: shrink to 1600 px JPEG before sending
  const shrink = file => new Promise((res, rej) => {
    const img = new Image(); img.onload = () => {
      const k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      res(c.toDataURL('image/jpeg', .88)); URL.revokeObjectURL(img.src);
    }; img.onerror = rej; img.src = URL.createObjectURL(file);
  });
  const s = async (prompt, { signal, onText } = {}) => { const j = await call({ prompt }, signal); if (onText) onText({ text: j.text }); return { text: j.text }; };
  s.json = async (prompt, { images = [], signal } = {}) => { const imgs = await Promise.all(images.map(shrink)); return (await call({ prompt, images: imgs, json: true }, signal)).json; };
  s.limits = async () => ({ images: true });
  s.web = true;
  return s;
}
export function sampleErrorText(e) {
  const c = e && e.code;
  if (c === 'not_granted' || c === 'sampling_disabled' || c === 'not_declared' || c === 'capability_disabled') return "Claude isn't switched on for this page, so here's what the engine found.";
  if (c === 'rate_limited') return 'Too many questions at once. Try again in a minute.';
  if (c === 'images_unavailable') return "This view can't send pictures to Claude.";
  if (c === 'image_rejected') return "That picture couldn't be read. Try a JPEG or PNG under 20 MB.";
  if (c === 'session_expired') return 'Please sign in to Claude again.';
  if (c === 'cancelled') return '';
  if (c === 'busy') return "Gemini is swamped right now, so here's what the engine found. Try again in a minute.";
  if (c === 'web_error') return 'The AI helper hit a snag. Try again in a moment.';
  return 'Something went wrong talking to Claude. Try again.';
}

// ---- eyes for a live position (no engine needed)
// ---- checkmate, square by square: every square the mated king might have stepped to, and why it can't
const KDIRS = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
export function mateMap(pos) {
  const k = pos.king(pos.turn); if (k == null) return null;
  const bare = pos.copy(); bare.sq[k] = null;    // an attacker's line goes "through" the king to the square behind
  const cells = [];
  for (const [df, dr] of KDIRS) {
    const f = (k & 7) + df, r = (k >> 3) + dr; if (f < 0 || f > 7 || r < 0 || r > 7) continue;
    const s = r * 8 + f, x = pos.at(s);
    if (x && ((x === x.toUpperCase()) === pos.turn)) { cells.push({ sq: s, kind: 'own' }); continue; }
    cells.push({ sq: s, kind: x ? 'guarded' : 'hit', by: bare.attackers(!pos.turn, s) });   // guarded: an enemy piece the king can't take
  }
  return { king: k, checkers: pos.checkers(), cells };
}
const PNAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
// stalemate: the king isn't in check but every square around him is covered or blocked, and nothing else can move
export function staleText(pos) {
  const t = mateText(pos);
  return t ? t.replace(/^No way out: /, "Stalemate, it's a draw 🪨 The king isn't in check, but he's caged: ").replace(/\.$/, ', and nothing else can move.') : "Stalemate, it's a draw 🪨 No legal moves, but no check either.";
}
export function mateText(pos) {
  const mm = mateMap(pos); if (!mm) return '';
  const by = new Map();
  for (const c of mm.cells) if (c.kind === 'hit') for (const a of c.by) by.set(a, [...(by.get(a) || []), sqName(c.sq)]);
  const parts = [...by].map(([a, sqs]) => `the ${PNAME[pos.pieceType(a)]} on ${sqName(a)} covers ${sqs.join(', ')}`);
  for (const c of mm.cells) if (c.kind === 'guarded' && c.by.length) parts.push(`the ${PNAME[pos.pieceType(c.sq)]} on ${sqName(c.sq)} can't be taken because the ${PNAME[pos.pieceType(c.by[0])]} on ${sqName(c.by[0])} protects it`);
  const own = mm.cells.filter(c => c.kind === 'own').length;
  if (own) parts.push(`his own piece${own === 1 ? '' : 's'} block${own === 1 ? 's' : ''} the rest`);
  return parts.length ? 'No way out: ' + parts.join('; ') + '.' : '';
}
// the whole team reacts: winners happy (the checking piece keeps its star eyes), losers sad, the king falls
export function mateEyes(pos) {
  const out = {}, k = pos.king(pos.turn), chk = pos.checkers();
  for (const [s, p] of pos.pieces()) {
    const white = p === p.toUpperCase(), loser = white === pos.turn;
    out[sqName(s)] = s === k ? { state: 'dead' } : chk.includes(s) ? { state: 'smug', look_at: sqName(k) } : { state: loser ? 'sad' : 'happy', look_at: sqName(k) };
  }
  return out;
}
export function liveEyes(prev, move, pos) {
  if (pos.isCheckmate()) return mateEyes(pos);
  const out = {};
  const put = (s, st, look) => { if (!(s in out)) out[s] = { state: st, look_at: look }; };
  if (pos.isCheck()) put(sqName(pos.king(pos.turn)), 'nervous', sqName(pos.checkers()[0]));
  if (prev && move) {
    const [d] = describe(prev, move);
    if (d.fork.length >= 2) { put(d.to, 'darting', d.fork); out[d.to].mark = 'fork'; for (const t of d.fork) put(t, 'nervous', d.to); }
    for (const t of d.traps) put(t.square, 'stuck', t.attacker);
    for (const t of d.threats) { put(t.square, 'nervous', t.attacker); put(t.attacker, 'smug', t.square); }
    for (const p of d.pins) { put(p.square, 'stuck', p.pinner); out[p.square].mark = 'pin'; }
  }
  for (const color of [true, false]) {
    for (const [s, [a, g]] of enPrise(pos, color)) { if (pos.pieceType(s) === 'p' && g < 2) continue; put(sqName(s), 'nervous', sqName(a)); put(sqName(a), 'smug', sqName(s)); }
    for (const [s, p] of pos.pieces()) {
      if ((p === p.toUpperCase()) !== color || 'kp'.includes(p.toLowerCase())) continue;
      const ray = pos.pinRay(color, s);
      if (ray) { const pin = ray.find(q => { const x = pos.at(q); return x && (x === x.toUpperCase()) !== color && 'brq'.includes(x.toLowerCase()); }); if (pin != null) { put(sqName(s), 'stuck', sqName(pin)); out[sqName(s)].mark = 'pin'; } }
    }
  }
  return out;
}

// ---- small helpers
export const LABEL_TEXT = { brilliant: 'Brilliant', great: 'Great move', best: 'Best', excellent: 'Excellent', good: 'Good', book: 'Book', inaccuracy: 'Inaccuracy', mistake: 'Mistake', miss: 'Missed win', blunder: 'Blunder', pending: 'Thinking' };
export const LABEL_SIGN = { brilliant: '!!', great: '!', best: '★', excellent: '✓', good: '✓', book: 'B', inaccuracy: '?!', mistake: '?', miss: '✗', blunder: '??', pending: '…' };
const BOOK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true" class="bk"><path d="M12 6.5C10 5 7.2 4.6 4 5v12.6c3.2-.4 6 0 8 1.5 2-1.5 4.8-1.9 8-1.5V5c-3.2-.4-6 0-8 1.5Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 6.5V19" stroke="currentColor" stroke-width="2"/></svg>';
// the move list stays quiet: badges only on the moves that matter; best/excellent/good get a small dot
const LOUD = new Set(['book', 'brilliant', 'great', 'best', 'inaccuracy', 'mistake', 'miss', 'blunder', 'pending']);
export const listBadge = l => LOUD.has(l) ? badge(l) : `<span class="qd" title="${LABEL_TEXT[l] || l}"></span>`;
// accuracy per side, from how much winning chance each move gave away (Lichess's published curve), averaged
// half arithmetic, half harmonic so a couple of big slips weigh in
export function accuracy(recs, side) {
  const xs = recs.filter(r => r && r.side === side).map(r => r.label === 'book' ? 100 : Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * Math.max(0, r.win_before - r.win_after)) - 3.1669)));
  if (!xs.length) return null;
  const mean = xs.reduce((a, x) => a + x, 0) / xs.length, harm = xs.length / xs.reduce((a, x) => a + 1 / Math.max(x, 1), 0);
  return Math.round((mean + harm) / 2 * 10) / 10;
}
// the label's icon on its own (for pills that carry the word too)
export const labelIcon = l => l === 'book' ? BOOK_SVG : LABEL_SIGN[l] || '';
export const badge = l => `<span class="badge L-${l}" title="${LABEL_TEXT[l] || l}">${l === 'book' ? BOOK_SVG : LABEL_SIGN[l] || ''}</span>`;
// "19." small and quiet, then the moving piece, the move big, and a little arrow for the direction it went
export function moveHead(ply, san, code, move, flipped = false) {
  const no = ply % 2 === 0 ? `${Math.floor(ply / 2) + 1}.` : `${Math.floor(ply / 2) + 1}…`;
  let dir = '';
  if (move) {
    let dx = (move.to & 7) - (move.from & 7), dy = (move.to >> 3) - (move.from >> 3); if (flipped) { dx = -dx; dy = -dy; }
    const ang = Math.atan2(-dy, dx) * 180 / Math.PI;
    dir = `<svg class="dir" viewBox="0 0 24 24" style="rotate:${ang.toFixed(0)}deg" aria-hidden="true"><path d="M4 12h14M13 6.5 18.5 12 13 17.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }
  return `<span class="mvt"><span class="no">${no}</span>${code ? `<span class="pi">${pieceIcon(code)}</span>` : ''}<span class="san">${esc(san)}</span>${dir}</span>`;
}
let pieceIcon = () => '';
export function setPieceIcon(f) { pieceIcon = f; }
export function moveNo(ply, san) { const n = Math.floor(ply / 2) + 1; return ply % 2 === 0 ? `${n}. ${san}` : `${n}... ${san}`; }
export function evalToWhitePct(ev) {   // "+0.70" / "-M3" -> 0..100 for the eval bar
  if (!ev) return 50;
  if (ev.includes('M')) return ev.startsWith('-') ? 2 : 98;
  const cp = parseFloat(ev) * 100; return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}
export function setEvalBar(el, ev) { const p = evalToWhitePct(ev); el.querySelector('i').style.height = p + '%'; el.style.setProperty('--ev', p + '%'); el.querySelector('b').textContent = ev ? ev.replace('+', '') : ''; railMeter(p); }
export function railMeter(p = 50) { const t = $('#railTicks'); if (!t) return; const n = 22, on = Math.round(p / 100 * n); t.innerHTML = Array.from({ length: n }, (_, i) => `<i class="${n - i <= on ? 'on' : ''}${n - i === on ? ' r' : ''}"></i>`).join(''); }
// times: seconds each move took (optional), written as {[%emt h:mm:ss]} after the move
export function pgnFrom(headers, startFen, moves, times = null) {
  const p = new Pos(startFen || undefined); const out = [];
  const emt = t => { t = Math.max(0, Math.round(t)); return `{[%emt ${Math.floor(t / 3600)}:${String(Math.floor(t / 60) % 60).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}]}`; };
  moves.forEach((m, i) => { const s = p.san(m); out.push((p.turn ? `${p.full}. ${s}` : (out.length ? s : `${p.full}... ${s}`)) + (times && times[i] != null ? ' ' + emt(times[i]) : '')); p._push(m); });
  const h = Object.entries(headers).map(([k, v]) => `[${k} "${String(v).replace(/"/g, "'")}"]`).join('\n');
  return h + '\n\n' + out.join(' ') + ' ' + (headers.Result || '*');
}

// how long a move took: "7s", "1:05"
export const fmtSpent = t => t < 59.5 ? `${Math.max(0, Math.round(t))}s` : `${Math.floor(Math.round(t) / 60)}:${String(Math.round(t) % 60).padStart(2, '0')}`;

// ---- a dithered "cosmic" gradient for brilliant moves (ordered 4x4 Bayer dither, pixel-crisp)
export function redDither(w = 32, h = 32) {
  try {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'), img = g.createImageData(w, h);
    const pal = [[255, 132, 112], [238, 84, 68], [216, 58, 48], [178, 34, 30]];
    const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const t = Math.min(.999, Math.max(0, .08 + (x / w) * .45 + (y / h) * .45 + .05 * Math.sin(x / 3 + y / 5)));
      const pos = t * (pal.length - 1), i = Math.floor(pos), f = pos - i, thr = (B[(y % 4) * 4 + (x % 4)] + .5) / 16;
      const c = pal[Math.min(pal.length - 1, f > thr ? i + 1 : i)], k = (y * w + x) * 4;
      img.data[k] = c[0]; img.data[k + 1] = c[1]; img.data[k + 2] = c[2]; img.data[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    document.documentElement.style.setProperty('--reddither', `url(${cv.toDataURL()})`);
    // a paler version for the squares around the king, drawn at full strength so it never mixes into orange on green
    const pale = [[255, 226, 220], [252, 196, 186], [246, 162, 148], [236, 128, 112]];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const t = Math.min(.999, Math.max(0, .08 + (x / w) * .45 + (y / h) * .45 + .05 * Math.sin(x / 3 + y / 5)));
      const pos = t * (pale.length - 1), i = Math.floor(pos), f = pos - i, thr = (B[(y % 4) * 4 + (x % 4)] + .5) / 16;
      const c = pale[Math.min(pale.length - 1, f > thr ? i + 1 : i)], k = (y * w + x) * 4;
      img.data[k] = c[0]; img.data[k + 1] = c[1]; img.data[k + 2] = c[2]; img.data[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    document.documentElement.style.setProperty('--reddither2', `url(${cv.toDataURL()})`);
    // stalemate: the same dither in rock greys (a little speckle so it reads as stone), for a caged king
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const rock = (pal, name) => {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const t = Math.min(.999, Math.max(0, .1 + (x / w) * .4 + (y / h) * .4 + .1 * Math.sin(x / 2.5 + y / 4) + (rnd() - .5) * .22));
        const pos = t * (pal.length - 1), i = Math.floor(pos), f = pos - i, thr = (B[(y % 4) * 4 + (x % 4)] + .5) / 16;
        const c = pal[Math.min(pal.length - 1, f > thr ? i + 1 : i)], k = (y * w + x) * 4;
        img.data[k] = c[0]; img.data[k + 1] = c[1]; img.data[k + 2] = c[2]; img.data[k + 3] = 255;
      }
      g.putImageData(img, 0, 0); document.documentElement.style.setProperty(name, `url(${cv.toDataURL()})`);
    };
    rock([[150, 144, 134], [112, 106, 97], [82, 77, 70], [56, 52, 47]], '--rockdither');
    rock([[196, 190, 180], [170, 164, 154], [142, 136, 127], [114, 109, 101]], '--rockdither2');
  } catch {}
}
// the brilliant square on the board: the cosmic dither at the rain's small dot size (whole screen pixels, so it stays crisp),
// with the deep purples see-through so the square glows softly; the pinks stay strong. Cached by size.
const _cosq = new Map();
export function cosmicSquare(sqPx) {
  const dpr = devicePixelRatio || 1, dot = dpr >= 2.5 ? 5 : dpr >= 1.5 ? 3 : 2, n = Math.max(12, Math.round(sqPx * dpr / dot));
  if (_cosq.has(n)) return _cosq.get(n);
  try {
    const cv = document.createElement('canvas'); cv.width = n; cv.height = n; const g = cv.getContext('2d'), img = g.createImageData(n, n);
    const pal = [[22, 14, 58, .35], [58, 34, 140, .45], [122, 75, 224, .62], [200, 104, 230, .9], [255, 170, 230, .95], [120, 220, 245, .85]];
    const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const u = 36 + x / n * 24, v = y / n * 24;   // the middle of the original 96×24 tile (what the square always showed), sampled finer
      const t = Math.min(.999, Math.max(0, (u / 96) * .85 + (1 - v / 24) * .25 + .06 * Math.sin(u / 7 + v / 3)));
      const pos = t * (pal.length - 1), i = Math.floor(pos), f = pos - i, thr = (B[(y % 4) * 4 + (x % 4)] + .5) / 16;
      const c = pal[Math.min(pal.length - 1, f > thr ? i + 1 : i)], k = (y * n + x) * 4;
      img.data[k] = c[0]; img.data[k + 1] = c[1]; img.data[k + 2] = c[2]; img.data[k + 3] = Math.round(c[3] * 255);
    }
    g.putImageData(img, 0, 0);
    const u = document.createElement('canvas'); u.width = n * dot; u.height = n * dot; const ug = u.getContext('2d'); ug.imageSmoothingEnabled = false; ug.drawImage(cv, 0, 0, u.width, u.height);
    const url = `url(${u.toDataURL()})`; _cosq.set(n, url); return url;
  } catch { return null; }
}
export function cosmicDither(w = 96, h = 24) {
  try {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'), img = g.createImageData(w, h);
    const pal = [[22, 14, 58], [58, 34, 140], [122, 75, 224], [200, 104, 230], [255, 170, 230], [120, 220, 245]];
    const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const t = Math.min(.999, Math.max(0, (x / w) * .85 + (1 - y / h) * .25 + .06 * Math.sin(x / 7 + y / 3)));
      const pos = t * (pal.length - 1), i = Math.floor(pos), f = pos - i, thr = (B[(y % 4) * 4 + (x % 4)] + .5) / 16;
      const c = pal[Math.min(pal.length - 1, f > thr ? i + 1 : i)], k = (y * w + x) * 4;
      img.data[k] = c[0]; img.data[k + 1] = c[1]; img.data[k + 2] = c[2]; img.data[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    document.documentElement.style.setProperty('--cosmic', `url(${cv.toDataURL()})`);
  } catch {}
}
