// Board view: lime and cream squares, Shady's pieces, eyes, arrows, click and drag.
import { pieceSvg, setEyes, PIN_SVG, FORK_SVG } from './pieces.js';
import { badge, mateMap, cosmicSquare } from './core.js';

// a piece that hasn't moved for this many plies gets sleepy eyes
const SLEEP_PLIES = 20;
import { play } from './sound.js';
import { sqName, parseSq } from './pos.js';
import { rookTrain, bishopGrapple, queenCarpet, pawnSlash, knightKick, promote, lightning, reachRipple, strain, reduceMotion } from './fx.js';
const CAPFX = { b: bishopGrapple, r: rookTrain, q: queenCarpet, p: pawnSlash, n: knightKick };   // captures with their own effect

// the squares strictly between a and b on a rank, file or diagonal ([] if they don't share a line)
function lineBetween(a, b) {
  const df = (b & 7) - (a & 7), dr = (b >> 3) - (a >> 3);
  if (!(df === 0 || dr === 0 || Math.abs(df) === Math.abs(dr))) return [];
  const st = Math.sign(df) + Math.sign(dr) * 8, out = [];
  for (let q = a + st; q !== b; q += st) out.push(q);
  return out;
}

// a little silver chain between a guard and the piece it protects
function chainSvg(x1, y1, x2, y2) {
  const L = Math.hypot(x2 - x1, y2 - y1), ang = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI, gap = 17, start = 30, end = L - 30;
  let links = '';
  for (let x = start, i = 0; x <= end; x += gap, i++) links += i % 2
    ? `<rect x="${x - 11}" y="-3.2" width="22" height="6.4" rx="3.2" fill="#8E97A4" stroke="#5F6773" stroke-width="1.5"/><rect x="${x - 8}" y="-1.4" width="16" height="2" rx="1" fill="#E9ECF0" opacity=".8"/>`
    : `<rect x="${x - 12}" y="-8" width="24" height="16" rx="8" fill="none" stroke="#5F6773" stroke-width="5.6"/><rect x="${x - 12}" y="-8" width="24" height="16" rx="8" fill="none" stroke="#C9CFD7" stroke-width="3"/>`;
  return `<g transform="translate(${x1} ${y1}) rotate(${ang})" filter="drop-shadow(0 2px 2px rgba(0,0,0,.3))">${links}</g>`;
}
export class BoardView {
  // fx: play the capture and check effects even on a mini board (the homepage show does)
  constructor(el, { interactive = false, coords = true, onMove = null, canMove = null, mini = false, fx = false } = {}) {
    this.el = el; this.fxOn = fx; this.flipped = false; this.onMove = onMove; this.canMove = canMove; this.interactive = interactive;
    this.pieces = new Map();   // square -> svg element
    el.classList.add('board'); if (mini) el.classList.add('mini'); el._bv = this;
    el.innerHTML = `<div class="sqs"></div><div class="marks"></div><svg class="arrows" viewBox="0 0 800 800" aria-hidden="true"></svg><div class="pcs"></div><div class="fx" aria-hidden="true"></div><div class="tags" aria-hidden="true"></div><div class="cds" aria-hidden="true"></div>`;
    this.sqs = el.querySelector('.sqs'); this.marks = el.querySelector('.marks'); this.arrows = el.querySelector('.arrows'); this.pcs = el.querySelector('.pcs'); this.tagsEl = el.querySelector('.tags'); this.fxEl = el.querySelector('.fx'); this._fx = []; this.cdsEl = el.querySelector('.cds'); this._label = null; this._marks = [];
    this.coords = coords; this.drawSquares();
    if (interactive) { this.bindDraw(); this.bindInput(); }
    this.bindFear();
  }
  // `flipped` is the board's orientation; `vf` is what's on screen. They differ only for the moment a flip is under way,
  // so anything redrawn mid-flip stays on the old side until the pieces are hidden.
  get vf() { return this._vfz ?? this.flipped; }
  get turning() { return this._vfz !== undefined; }
  xy(s) { const f = s & 7, r = s >> 3; return this.vf ? [7 - f, r] : [f, 7 - r]; }
  center(s) { const [x, y] = this.xy(s); return [x * 100 + 50, y * 100 + 50]; }
  drawSquares() {
    let h = '';
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const f = this.vf ? 7 - x : x, r = this.vf ? y : 7 - y, s = r * 8 + f;
      const light = (f + r) % 2 === 1;
      let lab = '';
      h += `<div class="sq ${light ? 'l' : 'd'}" data-sq="${s}"></div>`;
    }
    this.sqs.innerHTML = h;
    // coordinates sit inside the corner squares, small and quiet
    let c = '';
    if (this.coords) for (let i = 0; i < 8; i++) {
      const rank = this.vf ? i + 1 : 8 - i, file = 'abcdefgh'[this.vf ? 7 - i : i];
      c += `<b style="left:4px;top:calc(${i * 12.5}% + 4px)">${rank}</b><b class="f" style="left:calc(${(i + 1) * 12.5}% - 4px);top:calc(100% - 3px)">${file}</b>`;
    }
    this.cdsEl.innerHTML = c;
  }
  place(svg, s) { const [x, y] = this.xy(s); svg.style.transform = `translate(${x * 100}%, ${y * 100}%)`; svg.dataset.sq = s; }
  // history: the moves from the game start to pos (optional). With it, long-idle pieces doze off.
  setPosition(pos, last = null, { sound = false, animate = true, history = null } = {}) {
    const fen = pos && pos.fen ? pos.fen() : null;
    if (fen !== this._fen) { this._fen = fen; this.clearDrawn(false); this.stopFx(); this.clearReach(); this._fear = new Map(); this._fearKey = '-'; this.showFear(null); }
    this.pos = pos;
    this.idle = null;
    if (this._hl) { this._hl.esc = []; this._hl.blk = []; this._hl.kingm = []; this._hl.escc = []; this._hl.kingc = []; }
    if (history) {
      const arrived = new Map();
      history.forEach((m, j) => {
        arrived.delete(m.from); arrived.set(m.to, j);
        const castle = { 4: { 6: [7, 5], 2: [0, 3] }, 60: { 62: [63, 61], 58: [56, 59] } }[m.from];
        if (castle && castle[m.to]) { const [rf, rt] = castle[m.to]; arrived.delete(rf); arrived.set(rt, j); }
      });
      this.idle = sq => history.length - 1 - (arrived.has(sq) ? arrived.get(sq) : -1);
    }
    let captured = false, cap = null, promo = null;
    const hl = last; if (!animate) last = null;
    const want = new Map(pos.pieces());
    const next = new Map();
    // castling: slide the rook too, and let the king hop over it
    if (last && this.pieces.has(last.from)) {
      const k = this.pieces.get(last.from), cs = { 4: { 6: [7, 5], 2: [0, 3] }, 60: { 62: [63, 61], 58: [56, 59] } }[last.from];
      const rk = cs && cs[last.to] && k.dataset.code.toLowerCase() === 'k' ? cs[last.to] : null;
      if (rk && this.pieces.has(rk[0]) && want.get(rk[1]) === this.pieces.get(rk[0]).dataset.code) {
        const rel = this.pieces.get(rk[0]); this.pieces.delete(rk[0]); this.place(rel, rk[1]); next.set(rk[1], rel);
        k.classList.remove('hop'); void k.offsetWidth; k.classList.add('hop'); setTimeout(() => k.classList.remove('hop'), 600);
      }
    }
    // move the piece that moved, so it slides
    if (last && this.pieces.has(last.from)) {
      const el = this.pieces.get(last.from);
      const code = want.get(last.to);
      if (code && el.dataset.code === code) {
        const victim = this.pieces.get(last.to);
        if (victim && victim !== el) {
          captured = true;
          // bishops grapple onto their capture, rooks run it over with a train, queens roll out the red carpet,
          // pawns slash and knights kick it away; kings just take it
          const t = code.toLowerCase();
          if (CAPFX[t] && this.fxOK()) { cap = { t, el, victim }; this.reserveSlot(victim); } else this.fly(victim, { kick: this.dirOf(last.from, last.to), wait: 140 });
        }
        this.pieces.delete(last.from); this.pieces.delete(last.to);
        this.place(el, last.to); next.set(last.to, el);
      } else if (code && el.dataset.code.toLowerCase() === 'p' && code.toLowerCase() !== 'p' && (code !== code.toLowerCase()) === (el.dataset.code === 'P') && this.fxOK()) {
        // promotion: the pawn walks up and turns into the new piece (the effect owns the pawn until then)
        const victim = this.pieces.get(last.to);
        if (victim && victim !== el) { captured = true; this.fly(victim, { kick: this.dirOf(last.from, last.to), wait: 160 }); }
        this.pieces.delete(last.from); this.pieces.delete(last.to);
        promo = el;
      }
    }
    for (const [s, el] of this.pieces) { if (next.has(s)) continue; if (want.get(s) === el.dataset.code) next.set(s, el); else if (last && !want.get(s) && s !== last.from) { this.fly(el, { kick: this.dirOf(last.from, last.to), wait: 140 }); captured = true; } else el.remove(); }
    for (const [s, code] of want) {
      if (next.has(s)) continue;
      const w = document.createElement('div'); w.innerHTML = pieceSvg(code);
      const el = w.firstElementChild; el.dataset.code = code; this.place(el, s); this.pcs.appendChild(el); next.set(s, el);
      setEyes(el.querySelector ? el : el, 'calm');
    }
    this.pieces = next;
    for (const [s, el] of next) this.place(el, s);
    this.highlight(hl ? [hl.from, hl.to] : []);
    let after = 0;
    if (cap) { const f = CAPFX[cap.t](this, cap.el, cap.victim, last.from, last.to, { sound }); this._fx.push(f); after = f.ms; }
    if (promo) { const f = promote(this, promo, next.get(last.to), last.from, last.to, { sound }); this._fx.push(f); after = f.ms; }
    // Beginner: the reach ripple runs out from the piece once it has landed (or its capture effect has played)
    let reach = null;
    if (last && this.reach && this.fxOK() && pos.at(last.to)) {
      reach = reachRipple(this, pos, last.to, after ? after - 80 : 200); this._fx.push(reach);
      const now = performance.now(); this._reachAt = new Map([...reach.hits].map(([q, ms]) => [q, now + ms]));
    }
    // check: lightning from each checking piece to the king, once the move has landed. Checkmate by a rook, a bishop
    // or a queen: instead, its train runs into the king, it fires its arrow at him, or its carpet slams into him
    // (he stays put, with X eyes).
    if (last && pos.isCheck() && this.fxOK()) {
      const k = pos.king(pos.turn), kEl = this.pieces.get(k), mate = pos.isCheckmate();
      for (const c of pos.checkers()) {
        const t = pos.pieceType(c), el = this.pieces.get(c);
        if (mate && el && kEl && (t === 'r' || t === 'b' || t === 'q')) this._fx.push(this.later(after ? after + 60 : 260, () => CAPFX[t](this, el, kEl, c, k, { mate: true })));
        // the moved piece's own check strikes the moment its reach ripple touches the king
        else if (reach && c === last.to && reach.hits.has(k)) this._fx.push(lightning(this, c, k, Math.max(0, reach.hits.get(k) - 110)));
        else this._fx.push(lightning(this, c, k, after ? after - 120 : 200));
      }
    }
    this._fxMs = after;
    if (sound && last) play(pos.isCheck() ? 'check' : captured ? 'capture' : 'move');
  }
  // the reach ripple's pending frights: forget them (a new position, or a jump through the game)
  clearReach() { this._reachAt = null; clearTimeout(this._chkT); for (const el of this.pieces.values()) if (el._reachT) { clearTimeout(el._reachT); el._reachT = 0; } }
  // an effect that starts after ms (stop() before then just cancels it)
  later(ms, start) { let f = null; const t = setTimeout(() => { f = start(); }, ms); return { stop: () => { clearTimeout(t); if (f) f.stop(); }, ms: ms + 1500 }; }
  dirOf(a, b) { const [x1, y1] = this.center(a), [x2, y2] = this.center(b); return [x2 - x1, y2 - y1]; }
  fxOK() { return !reduceMotion() && (this.fxOn || !this.el.classList.contains('mini')) && this.el.offsetParent !== null; }
  // a new position or a flip: snap any running effect to its end
  stopFx() { for (const f of this._fx || []) f.stop(); this._fx = []; }
  setPieceEyes(el, state, look) { setEyes(el, state, look); }
  // a captured piece: X eyes, then it's knocked off the board in a spinning arc and lands in the capturer's tray
  // beside their avatar (the newest icon there waits, hidden, until it arrives). No tray on screen: it flies off.
  // kick = the direction it was hit in, power = how hard (a train blows it away), wait = ms before it goes.
  fly(el, { kick = null, power = 1, wait = 0 } = {}) {
    const code = el.dataset.code;
    if (!code || !this.fxOK()) { this.pop(el); return; }
    setEyes(el, 'dead');
    const r = el.getBoundingClientRect(), b = this.el.getBoundingClientRect();
    const f = el.cloneNode(true); el.remove();
    f.classList.remove('gone', 'scare', 'hop', 'ping', 'dragging');
    Object.assign(f.style, { position: 'fixed', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', transform: 'none', transition: 'none', zIndex: 60, pointerEvents: 'none', transformOrigin: '50% 60%' });
    document.body.appendChild(f);
    // wait a frame: the bars redraw right after the move, so the new icon is there to aim at (and hide)
    requestAnimationFrame(() => {
      const slot = el._slot || this.findSlot(code), bar = slot && slot.bar, icon = slot && slot.icon;
      const w = r.width, cx = r.left + w / 2, cy = r.top + r.height / 2;
      const kl = kick ? Math.hypot(kick[0], kick[1]) || 1 : 1, kx = kick ? kick[0] / kl : 0, ky = kick ? kick[1] / kl : 0;
      let dx, dy, s1, land = null;
      if (icon && icon.getClientRects().length) {
        const q = icon.getBoundingClientRect(); dx = q.left + q.width / 2 - cx; dy = q.top + q.height / 2 - cy; s1 = q.width / w;
        land = icon; icon.style.visibility = 'hidden';
      } else {   // off the side it was hit toward (or the nearer side), falling away
        const sx = kx ? Math.sign(kx) : cx < b.left + b.width / 2 ? -1 : 1;
        dx = sx * (b.width * .5 + w); dy = b.height * .3; s1 = .8;
      }
      // a thrown arc: up and over, pushed the way it was hit; it spins and shrinks to icon size. Hit hard, it's blasted
      // off along the hit first, spinning faster, before it curves round to the tray.
      // (a cubic: the first handle points along the hit, the second sits above the tray so it drops in from above)
      const c1x = kx * w * 1.6 * power, c1y = ky * w * .8 * power - w * (1 + .4 * power), c2x = dx, c2y = Math.min(0, dy) - w * 1.2;
      const spin = (dx >= 0 ? 1 : -1) * 360 * Math.round(1 + power);
      const N = 20, frames = [];
      for (let i = 0; i <= N; i++) {
        const u = i / N, v = 1 - u, x = 3 * v * v * u * c1x + 3 * v * u * u * c2x + u * u * u * dx, y = 3 * v * v * u * c1y + 3 * v * u * u * c2y + u * u * u * dy, s = 1 + (s1 - 1) * u ** 1.3;
        const sq = Math.max(0, 1 - u / .1) * .3 * power;   // squished by the hit at the start
        frames.push({ transform: `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${(spin * u).toFixed(1)}deg) scale(${(s * (1 + .5 * sq)).toFixed(3)},${(s * (1 - .8 * sq)).toFixed(3)})`, opacity: land || u < .7 ? 1 : 1 - (u - .7) / .3 });
      }
      const a = f.animate(frames, { duration: 600 + Math.min(260, Math.hypot(dx, dy) * .3) + 160 * (power - 1), delay: wait, easing: 'cubic-bezier(.25,.45,.55,1)', fill: 'both' });
      const done = () => {
        f.remove(); if (!land || !land.isConnected) return;
        land.style.visibility = '';
        land.animate([{ transform: 'scale(1.9)' }, { transform: 'scale(.8)', offset: .45 }, { transform: 'scale(1.1)', offset: .75 }, { transform: 'none' }], { duration: 380, easing: 'ease-out' });
        const pc = land.querySelector('.pc'); if (pc) { setEyes(pc, 'dead'); setTimeout(() => pc.isConnected && setEyes(pc, 'calm'), 1100); }
        const lead = bar.querySelector('.lead'); if (lead) lead.animate([{ transform: 'scale(1.5)' }, { transform: 'none' }], { duration: 320, easing: 'ease-out' });
      };
      a.onfinish = done; a.oncancel = done;
    });
  }
  // the newest icon of a taken piece (code = the piece taken) in the tray of whoever took it: the player bar in the
  // same view as this board. null if there's no tray on screen.
  findSlot(code) {
    const side = code === code.toUpperCase() ? 'b' : 'w', root = this.el.closest('section') || document.body;
    const bar = root.querySelector(`.pbar[data-side="${side}"]`); if (!bar || !bar.getClientRects().length) return null;
    const icons = bar.querySelectorAll(`.caps .ci[data-t="${code.toLowerCase()}"]`);
    return icons.length ? { bar, icon: icons[icons.length - 1] } : null;
  }
  // an effect cut short before its captured piece flew: just remove it, and show its tray icon
  drop(el) { if (el._slot) el._slot.icon.style.visibility = ''; el.remove(); }
  // a capture whose piece flies over later (after a train or a grapple): keep its tray icon hidden until it lands
  reserveSlot(el) {
    requestAnimationFrame(() => { if (!el.dataset.code) return; const s = this.findSlot(el.dataset.code); if (s) { s.icon.style.visibility = 'hidden'; el._slot = s; } });
  }
  // a captured piece, without effects: X eyes, a little hop, then gone
  pop(el) { setEyes(el, 'dead'); el.classList.add('gone'); el.style.zIndex = 4; setTimeout(() => el.remove(), 520); }
  // flip: a soft ripple from left to right. The pieces sink and fade, swap ends while hidden, then rise back.
  // `flipped` changes at once (callers rely on it); the squares, coordinates and pieces swap together in the middle.
  flip() {
    this.stopFx();
    const was = this.vf; this.flipped = !this.flipped;
    const wave = () => { for (const [s, el] of this.pieces) el.style.setProperty('--fd', (this.xy(s)[0] * 0.012).toFixed(3) + 's'); };
    const swap = () => { this._vfz = undefined; this.syncBar(); this.drawSquares(); for (const [s, el] of this.pieces) this.place(el, s); this.redrawMarks(); this.onSwap && this.onSwap(); };
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    clearTimeout(this._flipT); clearTimeout(this._flipT2); this.el.classList.remove('flipout', 'flipin');
    if (reduce || !this.pieces.size || !this.el.offsetParent) { swap(); return; }
    this._vfz = was; wave();            // keep showing the old side while the pieces sink away
    this.el.classList.add('flipout');
    this._flipT = setTimeout(() => {
      swap(); wave(); this.el.classList.remove('flipout'); void this.el.offsetWidth; this.el.classList.add('flipin');
      this._flipT2 = setTimeout(() => { this.el.classList.remove('flipin'); for (const el of this.pieces.values()) el.style.removeProperty('--fd'); }, 460);
    }, 315);
  }
  // the eval bar beside the board shows White's share from White's side of the board
  syncBar() { const bar = this.el.parentElement && this.el.parentElement.querySelector(':scope > .evalbar'); if (bar) bar.classList.toggle('flip', this.vf); }
  highlight(sqs, cls = 'last') {
    // Beginner: the king's red check square waits for the reach ripple (and its lightning) to get there
    if (cls === 'chk') {
      clearTimeout(this._chkT);
      const due = sqs.length && this._reachAt && this._reachAt.get(sqs[0]), wait = due ? due - performance.now() : 0;
      if (wait > 0) { const later = sqs; this._chkT = setTimeout(() => this.highlight(later, 'chk'), wait); sqs = []; }
    }
    this._hl = { ...(this._hl || {}), [cls]: sqs }; this.redrawMarks();
  }
  redrawMarks() {
    let h = '';
    if (this._hl && this._hl.cosmic && this._hl.cosmic.length) { const u = cosmicSquare((this.el.clientWidth || 640) / 8); if (u) this.el.style.setProperty('--cosmicsq', u); }
    for (const [cls, list] of Object.entries(this._hl || {})) for (const s of list || []) { const [x, y] = this.xy(s); h += `<div class="mk ${cls}" style="transform:translate(${x * 100}%,${y * 100}%)"></div>`; }
    this.marks.innerHTML = h;
    this.drawArrows();
    this.drawTags();
  }
  // the move's label sits on the corner of the square it landed on; pins and forks get a silver marker
  setLabel(sq, label) { this._label = sq == null || !label ? null : { sq, label }; this.drawTags(); }
  drawTags() {
    let h = '';
    const at = s => { const [x, y] = this.xy(s); return `${x === 7 ? ' er' : ''}${x === 0 ? ' el' : ''}${y === 0 ? ' et' : ''}" style="transform:translate(${x * 100}%,${y * 100}%)`; };
    if (this._label) h += `<div class="tag lab${at(this._label.sq)}">${badge(this._label.label)}</div>`;
    for (const m of this._marks) h += `<div class="tag ${m.kind}${at(m.sq)}" title="${m.kind === 'pin' ? 'Pinned' : 'Fork'}">${m.kind === 'pin' ? PIN_SVG : FORK_SVG}</div>`;
    if (this.tagsEl) this.tagsEl.innerHTML = h;
  }
  setArrows(list) { this._arrows = list || []; this.drawArrows(); }
  // point at a move from the bot's text: the piece that makes it bounces, and the move flashes in what it means:
  // green = a move for "you" (the side that just moved, or this.you), red = a move by the other side, blue = just a square
  pointSan(san) {
    if (!this.pos) return;
    const clean = san.replace(/[+#!?]/g, '');
    let m = null, white = null;
    // a move the bot suggested INSTEAD of the one played (e.g. "exd5 was better") belongs to the position before that move
    const ctx = this.sanCtx;
    if (ctx && ctx.pos) {
      try {
        const c = ctx.pos.parseSan(clean);
        if (c && !(ctx.played && c.from === ctx.played.from && c.to === ctx.played.to)) {
          if (ctx.onMove) { ctx.onMove(c); return; }
          m = c; white = ctx.pos.turn;
        }
      } catch {}
    }
    if (!m) try { m = this.pos.parseSan(clean); if (m) white = this.pos.turn; } catch {}
    if (!m) { try { const alt = this.pos.copy(); alt.turn = !alt.turn; alt.ep = null; m = alt.parseSan(clean); if (m) white = alt.turn; } catch {} }
    const sqs = clean.match(/[a-h][1-8]/g); const to = m ? m.to : sqs ? parseSq(sqs[sqs.length - 1]) : null;
    if (to == null) return;
    const you = this.you != null ? this.you : !this.pos.turn;
    const kind = !m ? 'pingb' : white === you ? 'ping' : 'pingr', col = kind === 'ping' ? '#2E8B57' : '#C8483D';
    clearTimeout(this._pingT);
    if (this._pingBase === undefined) this._pingBase = this._arrows || [];
    this._arrows = m ? [...this._pingBase, { from: m.from, to: m.to, color: col }] : this._pingBase;
    this._hl = { ...(this._hl || {}), ping: [], pingr: [], pingb: [], [kind]: m ? [] : [to] };   // a move: just the arrow, no lit squares
    this.redrawMarks();
    this.pieces.forEach(el => el.classList.remove('ping'));
    const pc = this.pieces.get(m ? m.from : to); if (pc) { void pc.offsetWidth; pc.classList.add('ping'); }
    this._pingT = setTimeout(() => { this._arrows = this._pingBase; this._pingBase = undefined; Object.assign(this._hl, { ping: [], pingr: [], pingb: [] }); this.redrawMarks(); this.pieces.forEach(el => el.classList.remove('ping')); }, 2200);
  }
  // checkmate: red dither on every escape square the enemy covers (thin arrows from whoever covers it),
  // a grey hatch where the king's own pieces box him in
  showMate(pos = this.pos) {
    const mm = mateMap(pos); if (!mm) return;
    // the king's square: full red dither; the squares around him he can't use: the same dither, lighter.
    // Squares his own pieces block aren't marked. A guard and the piece it protects are linked by a chain.
    const hit = mm.cells.filter(c => c.kind !== 'own');
    this._hl = { ...(this._hl || {}), chk: [], kingm: [mm.king], esc: hit.map(c => c.sq), blk: [] };
    const arrows = mm.checkers.map(c => ({ from: c, to: mm.king, color: '#E5483C' }));
    for (const c of hit) for (const a of c.by) arrows.push(c.kind === 'guarded' ? { from: a, to: c.sq, chain: true } : { from: a, to: c.sq, color: '#D9433A', thin: true });
    this._arrows = arrows; this.redrawMarks();
  }
  // stalemate: the same picture as checkmate, in rock grey: the king is caged, not caught
  showStale(pos = this.pos) {
    const mm = mateMap(pos); if (!mm) return;
    const hit = mm.cells.filter(c => c.kind !== 'own');
    // only the squares around the king turn to stone; his own square stays clear
    this._hl = { ...(this._hl || {}), chk: [], kingc: [], escc: hit.map(c => c.sq), blk: [] };
    const arrows = [];
    for (const c of hit) for (const a of c.by) arrows.push(c.kind === 'guarded' ? { from: a, to: c.sq, chain: true } : { from: a, to: c.sq, color: '#7D776E', thin: true });
    this._arrows = arrows; this.redrawMarks();
  }
  // arrows: solid = it happened / the bot is sure (a.breathe glows softly); ghost (a.ghost or a.flow) = what might follow:
  // a faint line with a soft pulse running along it, fading in by step. No dashes anywhere.
  drawArrows() {
    let h = '';
    const occ = s => this.pos && this.pos.sq && this.pos.sq[s];
    const between = (a, b) => { const out = [], df = Math.sign((b & 7) - (a & 7)), dr = Math.sign((b >> 3) - (a >> 3)); for (let s = a + df + dr * 8; s !== b; s += df + dr * 8) out.push(s); return out; };
    const mine = [...(this._ua || []), ...(this._uaPrev ? [this._uaPrev] : [])].map(a => ({ ...a, color: 'var(--uarrow)', op: a.prev ? .3 : .5 }));
    for (const a of [...(this._arrows || []), ...mine]) {
      const [x1, y1] = this.center(a.from), [x2, y2] = this.center(a.to);
      if (a.chain) { h += chainSvg(x1, y1, x2, y2); continue; }
      const df = Math.abs((a.to & 7) - (a.from & 7)), dr = Math.abs((a.to >> 3) - (a.from >> 3));
      const knight = (df === 1 && dr === 2) || (df === 2 && dr === 1);
      // a knight's arrow bends in an L; take the side with fewer pieces in the way (two straight first on a tie)
      let cx = x1, cy = y1;
      if (knight) {
        const A = (a.from >> 3) * 8 + (a.to & 7), B = (a.to >> 3) * 8 + (a.from & 7);
        const cost = c => [...between(a.from, c), c, ...between(c, a.to)].filter(occ).length;
        const first = df === 2 ? A : B, second = first === A ? B : A;
        const c = cost(second) < cost(first) ? second : first;
        [cx, cy] = c === A ? [x2, y1] : [x1, y2];
      }
      const bx = knight ? cx : x1, by = knight ? cy : y1;
      const dx = x2 - bx, dy = y2 - by, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
      const ghost = a.ghost || a.flow || a.dash;
      const wide = a.thin || ghost ? 0 : 1, hw = wide ? 24 : 13, head = wide ? 28 : 20, tip = wide ? 4 : 12;
      const ex = x2 - ux * (head + tip), ey = y2 - uy * (head + tip), tx = x2 - ux * tip, ty = y2 - uy * tip;
      const c = a.color || 'var(--arrow)', op = a.op || (ghost ? .3 : a.thin ? .5 : .6), sw = ghost ? 8 : a.thin ? 7 : 16;
      let pts;
      if (knight) { const lx = cx - x1, ly = cy - y1, l1 = Math.hypot(lx, ly); pts = `${x1 + lx / l1 * 22},${y1 + ly / l1 * 22} ${cx},${cy} ${ex},${ey}`; }
      else pts = `${x1 + ux * 22},${y1 + uy * 22} ${ex},${ey}`;
      const shaft = `<polyline points="${pts}" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" opacity="${op}"/>`;
      const tri = `<polygon points="${tx},${ty} ${ex - uy * hw},${ey + ux * hw} ${ex + uy * hw},${ey - ux * hw}" fill="${c}" opacity="${op}"/>`;
      if (ghost) {
        const d = ((a.step || 1) - 1) * .7;
        h += `<g class="arw ghost" style="--d:${d}s">${shaft}<polyline class="pulse" pathLength="100" points="${pts}" fill="none" stroke="${c}" stroke-width="${sw + 6}" stroke-linecap="round" stroke-linejoin="round" filter="url(#cpSoft)"/>${tri}</g>`;
      } else h += `<g class="arw${a.breathe ? ' breathe' : ''}">${shaft}${tri}</g>`;
    }
    // same arrows as before: leave them be. Just one added or taken away (a ping): don't replay the fade-ins
    const old = this._arrowsBody || '';
    if (h === old) return;
    this.arrows.classList.toggle('settled', !!(old && h && (h.startsWith(old) || old.startsWith(h))));
    this._arrowsBody = h;
    this.arrows.innerHTML = '<defs><filter id="cpSoft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="4"/></filter></defs>' + h;
  }
  // eyes: {square: {state, look_at}} with squares as names
  setEyes(map = {}) {
    this._marks = [];
    for (const [k, e] of Object.entries(map)) if (e && e.mark) { try { this._marks.push({ sq: parseSq(k), kind: e.mark }); } catch {} }
    this.drawTags();
    // who is scared of whom (Beginner hover), and which pieces are pinned (they try to break free now and then)
    const fear = new Map(), pins = [];
    for (const [k, e] of Object.entries(map)) {
      if (!e) continue; let s; try { s = parseSq(k); } catch { continue; }
      if (e.state === 'nervous' && typeof e.look_at === 'string') try { fear.set(s, parseSq(e.look_at)); } catch {}
      if (e.mark === 'pin') pins.push(s);
    }
    this._fear = fear; this._fearKey = '-'; this.showFear(null);   // '-' forces a clear
    this.setPins(pins);
    for (const [s, el] of this.pieces) {
      const e = map[sqName(s)];
      if (!e) { setEyes(el, this.idle && this.idle(s) >= SLEEP_PLIES ? 'sleepy' : 'calm'); continue; }
      const look = t => { if (t == null) return null; const [x1, y1] = this.center(s), [x2, y2] = this.center(parseSq(t)); return [(x2 - x1) / 100, (y2 - y1) / 100]; };
      const lk = Array.isArray(e.look_at) ? e.look_at.map(look) : look(e.look_at);
      // Beginner: a piece the reach ripple is heading for only gets scared when the wave reaches it
      if (el._reachT) { clearTimeout(el._reachT); el._reachT = 0; }
      const due = this._reachAt && this._reachAt.get(s), wait = due ? due - performance.now() : 0;
      if (e.state === 'nervous' && wait > 0 && el.dataset.state !== 'nervous') { el._reachT = setTimeout(() => { el._reachT = 0; setEyes(el, 'nervous', lk); }, wait); continue; }
      setEyes(el, e.state, lk);
    }
  }
  // the enemy bishop, rook or queen holding the piece on s in a pin (null if it isn't pinned)
  pinnerOf(s) {
    const p = this.pos; if (!p || !p.at(s)) return null;
    const col = p.colorAt(s), ray = p.pinRay(col, s); if (!ray) return null;
    const q = ray.find(q => { const x = p.at(q); return x && p.colorAt(q) !== col && 'brq'.includes(x.toLowerCase()); });
    return q === undefined ? null : q;
  }
  // pinned pieces strain once when the pin forms, then now and then (about every ten seconds)
  setPins(list) {
    const old = new Set(this._pins || []); this._pins = list;
    clearTimeout(this._pinT0); clearInterval(this._pinTick);
    const fresh = list.filter(s => !old.has(s));
    if (fresh.length) this._pinT0 = setTimeout(() => fresh.forEach(s => this.strainAt(s)), 650 + (this._fxMs || 0));
    if (list.length) this._pinTick = setInterval(() => {
      if (document.hidden || !this.el.offsetParent) return;
      for (const s of this._pins) if (Math.random() < .25) this.strainAt(s);
    }, 2600);
  }
  // it lunges toward some square it would go to if it weren't pinned, and can't (toward = the direction you tried)
  strainAt(s, toward = null) {
    if (reduceMotion()) return;
    const el = this.pieces.get(s), by = this.pinnerOf(s); if (!el || by == null) return;
    let v = toward;
    if (!v) {
      const p = this.pos, col = p.colorAt(s), pawn = p.pieceType(s) === 'p', ray = new Set(p.pinRay(col, s) || []);
      // squares off the pin line it could otherwise reach: its own moves (a pawn: a push, or a capture)
      const want = p.attacks(s).filter(q => !ray.has(q) && (pawn ? p.at(q) && p.colorAt(q) !== col : !(p.at(q) && p.colorAt(q) === col)));
      if (pawn) { const q = s + (col ? 8 : -8); if (q >= 0 && q < 64 && !p.at(q) && !ray.has(q)) want.push(q); }
      if (want.length) v = this.dirOf(s, want[Math.floor(Math.random() * want.length)]);
      else { const [x1, y1] = this.center(s), [x2, y2] = this.center(by), k = Math.random() < .5 ? -1 : 1; v = [-(y2 - y1) * k, (x2 - x1) * k]; }
    }
    strain(el, v[0], v[1], setEyes);
  }
  // you tried to move a pinned piece of the side to move: it strains (toward = a square or a drag vector)
  tryPinned(s, toward = null) {
    const p = this.pos; if (!p || s == null || !p.at(s) || p.colorAt(s) !== p.turn || this.pinnerOf(s) == null) return;
    let v = null;
    if (typeof toward === 'number') { const [a, b] = this.center(s), [c, d] = this.center(toward); v = [c - a, d - b]; }
    else if (Array.isArray(toward)) v = toward;
    this.strainAt(s, v);
  }
  // Beginner: hovering (or touching) a scared piece faintly lights the line to whatever scares it
  bindFear() {
    const show = e => { if (this.fearHover) this.showFear(this.squareAt(e.clientX, e.clientY)); };
    this.el.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') show(e); });
    this.el.addEventListener('pointerleave', () => this.showFear(null));
    this.el.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') show(e); });
    const off = e => { if (e.pointerType !== 'mouse') this.showFear(null); };
    this.el.addEventListener('pointerup', off); this.el.addEventListener('pointercancel', off);
  }
  showFear(s) {
    const a = s != null && this.fearHover && this._fear ? this._fear.get(s) : undefined;
    const key = a === undefined ? '' : s + '>' + a;
    if (key === (this._fearKey ?? '')) return; this._fearKey = key;
    const had = this._hl && ((this._hl.fear || []).length || (this._hl.feara || []).length);
    if (a === undefined) { if (had) { this._hl.fear = []; this._hl.feara = []; this.redrawMarks(); } return; }
    this._hl = { ...(this._hl || {}), fear: [s, ...lineBetween(s, a)], feara: [a] }; this.redrawMarks();
  }
  squareAt(clientX, clientY) {
    const r = this.el.getBoundingClientRect();
    const x = Math.floor((clientX - r.left) / r.width * 8), y = Math.floor((clientY - r.top) / r.height * 8);
    if (x < 0 || x > 7 || y < 0 || y > 7) return null;
    const f = this.vf ? 7 - x : x, rk = this.vf ? y : 7 - y; return rk * 8 + f;
  }
  // your own notes on the board, like chess.com: right-click and drag for a soft grey arrow, right-click a square to mark it
  // (doing the same again takes it away), left-click anywhere clears them. On a Mac, Ctrl+click counts as a right-click.
  clearDrawn(redraw = true) {
    const had = (this._ua && this._ua.length) || (this._hl && this._hl.umk && this._hl.umk.length) || this._uaPrev;
    this._ua = []; this._uaPrev = null;
    if (this._hl) this._hl.umk = [];
    if (redraw && had) { this.redrawMarks(); this.drawArrows(); }
  }
  bindDraw() {
    let d = null, lp = null;   // d: an arrow being drawn; lp: a finger held down, waiting to become a long-press
    const isRight = e => e.pointerType === 'mouse' && (e.button === 2 || (e.button === 0 && e.ctrlKey));
    const start = (s, id, touch) => { d = { from: s, id, touch }; try { this.el.setPointerCapture(id); } catch {} };
    this.el.addEventListener('contextmenu', e => e.preventDefault());
    this.el.addEventListener('pointerdown', e => {
      if (isRight(e)) {
        const s = this.squareAt(e.clientX, e.clientY); if (s == null) return;
        e.stopImmediatePropagation(); e.preventDefault(); start(s, e.pointerId, false);
      } else if (e.pointerType !== 'mouse' && e.isPrimary) {
        // phones: hold still on a square for a moment, then drag to draw (a quick tap clears, like a left-click)
        const s = this.squareAt(e.clientX, e.clientY); if (s == null) return;
        if (lp) clearTimeout(lp.t);
        lp = { id: e.pointerId, x: e.clientX, y: e.clientY, s, fired: false };
        lp.t = setTimeout(() => {
          if (!lp) return; lp.fired = true;
          this._cancelDrag && this._cancelDrag();
          try { navigator.vibrate && navigator.vibrate(12); } catch {}
          start(lp.s, lp.id, true);
        }, 420);
      } else if (e.button === 0) this.clearDrawn();
    }, { capture: true });
    this.el.addEventListener('pointermove', e => {
      if (lp && !lp.fired && e.pointerId === lp.id && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 10) { clearTimeout(lp.t); lp = null; }
      if (!d || e.pointerId !== d.id) return;
      if (d.touch) e.stopImmediatePropagation();
      const s = this.squareAt(e.clientX, e.clientY), prev = this._uaPrev;
      this._uaPrev = s != null && s !== d.from ? { from: d.from, to: s, prev: true } : null;
      if ((prev && prev.to) !== (this._uaPrev && this._uaPrev.to)) this.drawArrows();
    }, { capture: true });
    const end = e => {
      if (lp && e.pointerId === lp.id) {
        clearTimeout(lp.t); const fired = lp.fired; lp = null;
        if (!fired) { if (e.type === 'pointerup') this.clearDrawn(); return; }
      }
      if (!d || e.pointerId !== d.id) return;
      if (d.touch) e.stopImmediatePropagation();
      const from = d.from, s = e.type === 'pointercancel' ? null : this.squareAt(e.clientX, e.clientY); d = null; this._uaPrev = null;
      if (s === from) {
        const m = (this._hl && this._hl.umk) || [];
        this.highlight(m.includes(s) ? m.filter(x => x !== s) : [...m, s], 'umk');
      } else if (s != null) {
        const ua = this._ua || [], i = ua.findIndex(a => a.from === from && a.to === s);
        this._ua = i >= 0 ? ua.filter((_, j) => j !== i) : [...ua, { from, to: s }];
      }
      this.drawArrows();
    };
    this.el.addEventListener('pointerup', end, { capture: true }); this.el.addEventListener('pointercancel', end, { capture: true });
  }
  bindInput() {
    let drag = null;
    const legalFrom = s => (this.canMove ? this.canMove(s) : []);
    const select = s => {
      this.sel = s; const targets = legalFrom(s);
      this._targets = targets;
      this.highlight(s == null ? [] : [s], 'sel');
      this.highlight(targets.filter(t => !this.pos.at(t)), 'tgt');
      this.highlight(targets.filter(t => this.pos.at(t)), 'tcap');
    };
    this.clearSel = () => select(null);
    this._cancelDrag = () => { if (drag) { const d = drag; drag = null; d.el.classList.remove('dragging'); this.place(d.el, d.s); } select(null); };
    this.el.addEventListener('pointerdown', e => {
      if (!this.interactive || e.button > 0) return;
      const s = this.squareAt(e.clientX, e.clientY); if (s == null) return;
      if (this.sel != null && (this._targets || []).includes(s)) { const from = this.sel; select(null); this.onMove && this.onMove(from, s); return; }
      if (legalFrom(s).length) {
        select(s);
        const el = this.pieces.get(s);
        if (el) { drag = { s, el, id: e.pointerId, moved: false, x: e.clientX, y: e.clientY }; this.el.setPointerCapture(e.pointerId); }
      } else { const was = this.sel; select(null); if (was != null && was !== s && !(this.pos.at(s) && this.pos.colorAt(s) === this.pos.turn)) this.tryPinned(was, s); else this.tryPinned(s); }
    });
    this.el.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
      drag.moved = true;
      const r = this.el.getBoundingClientRect(), w = r.width / 8;
      drag.el.classList.add('dragging');
      drag.el.style.transform = `translate(${e.clientX - r.left - w / 2}px, ${e.clientY - r.top - w / 2}px)`;
    });
    const end = e => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag; drag = null; d.el.classList.remove('dragging');
      if (!d.moved) return;
      const s = this.squareAt(e.clientX, e.clientY);
      if (s != null && (this._targets || []).includes(s)) { select(null); this.onMove && this.onMove(d.s, s); }
      else { this.place(d.el, d.s); if (s !== d.s) this.tryPinned(d.s, [e.clientX - d.x, e.clientY - d.y]); }
    };
    this.el.addEventListener('pointerup', end); this.el.addEventListener('pointercancel', end);
  }
}
