// Board effects: the bishop's grappling hook, the rook's train, impact frames, the check lightning and a pinned
// piece straining. Everything works in board units (a square is 100, the board 800) and cleans up after itself;
// each effect returns a stop() that snaps the board to its final state, so a new move never waits for an old one.

const NS = 'http://www.w3.org/2000/svg';
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const thr = (x, y) => (BAYER[(y & 3) * 4 + (x & 3)] + .5) / 16;
export const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const lerp = (a, b, t) => a + (b - a) * t;
const easeIn = t => t * t * t, easeOut = t => 1 - (1 - t) ** 3;
const pcb = el => el && el.querySelector('.pcb');
// put a piece's centre at board point (x, y) without the usual slide
const at = (el, x, y) => { el.style.transform = `translate(${(x - 50).toFixed(2)}%, ${(y - 50).toFixed(2)}%)`; };
function svgLayer(bv) {
  const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 800 800'); s.setAttribute('class', 'fxsvg');
  bv.fxEl.appendChild(s); return s;
}
const node = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
// a tiny clock: run step(ms) every frame until `dur`, then done(). hold(ms) freezes it for a moment (hit-stop).
function clock(dur, step, done) {
  let raf = 0, off = false, t0 = performance.now(), holdUntil = 0, held = 0;
  const tick = now => {
    if (off) return;
    if (now < holdUntil) { raf = requestAnimationFrame(tick); return; }
    const ms = Math.min(dur, now - t0 - held); step(ms);
    if (ms < dur) raf = requestAnimationFrame(tick); else { off = true; done && done(); }
  };
  raf = requestAnimationFrame(tick);
  return {
    stop: () => { if (off) return; off = true; cancelAnimationFrame(raf); },
    hold: ms => { const now = performance.now(); holdUntil = Math.max(holdUntil, now + ms); held += ms; },
  };
}

// ---------------------------------------------------------------- impact frames (anime-style hits)
// A blink of a black-and-white negative with speed lines bursting from the hit, a white pop, then the board jolts.
// Negative flashes are kept to at most ~3 a second (safe for people sensitive to flashing); faster hits only jolt.
const FLASH_GAP = 340;
export function impact(bv, x, y, { power = 1, dx = 0, dy = 1 } = {}) {
  if (reduceMotion()) return;
  const now = performance.now(), flash = now - (bv._lastFlash || -1e9) >= FLASH_GAP;
  const el = bv.el;
  // the jolt: a hard kick along the hit, then smaller shakes that settle (added on top of any rumble)
  const L = Math.hypot(dx, dy) || 1, kx = dx / L, ky = dy / L, A = 7 * power;
  el.animate([
    { translate: '0 0' }, { translate: `${kx * A}px ${ky * A}px` }, { translate: `${-kx * A * .6 - ky * A * .3}px ${-ky * A * .6 + kx * A * .3}px` },
    { translate: `${kx * A * .35}px ${ky * A * .35}px` }, { translate: `${-kx * A * .15}px ${-ky * A * .15}px` }, { translate: '0 0' },
  ], { duration: 300 * Math.max(.6, power), easing: 'linear', composite: 'add' });
  // speed lines: tapering spikes from a ring around the hit out past the board's edge
  const svg = svgLayer(bv); svg.classList.add('fximp');
  let spikes = '';
  const N = 28, r0 = 62 + Math.random() * 12;
  for (let i = 0; i < N; i++) {
    const a = (i + Math.random() * .7) / N * Math.PI * 2, w = (3 + Math.random() * 6) * (.7 + power * .3) / 100;
    const ri = r0 + Math.random() * 40, ro = 700 + Math.random() * 300;
    const p = (r, s) => `${(x + Math.cos(a + s) * r).toFixed(1)},${(y + Math.sin(a + s) * r).toFixed(1)}`;
    spikes += `<polygon points="${p(ri, -w)} ${p(ri, w)} ${p(ro, 0)}"/>`;
  }
  svg.innerHTML = `<g class="spk">${spikes}</g>`;
  if (flash) {
    bv._lastFlash = now;
    el.classList.add('fxneg');                                   // negative frame: the dark lines invert to white on a black board
    setTimeout(() => {
      el.classList.remove('fxneg');
      const pop = document.createElement('div'); pop.className = 'fxpop'; bv.fxEl.insertBefore(pop, svg);   // white pop under the lines
      pop.animate([{ opacity: .85 }, { opacity: 0 }], { duration: 140, easing: 'ease-out', fill: 'forwards' });
      svg.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'ease-in', fill: 'forwards' });
      setTimeout(() => { pop.remove(); svg.remove(); }, 170);
    }, 60);
  } else {
    svg.animate([{ opacity: .55 }, { opacity: 0 }], { duration: 150, easing: 'ease-in', fill: 'forwards' });
    setTimeout(() => svg.remove(), 160);
  }
}
function clearImpacts(bv) { bv.el.classList.remove('fxneg'); bv.fxEl.querySelectorAll('.fximp,.fxpop').forEach(n => n.remove()); }

// ---------------------------------------------------------------- the train (red, ordered dither, pixel art)
// One art pixel = 1/32 of a square, like the checkmate dither. A full bullet train: a locomotive at each end
// (the tail one facing back) and four cars. Side view for moves along a rank, top view along a file.
const PAL = { O: [92, 20, 20], D: [152, 32, 30], R: [229, 72, 60], L: [255, 168, 152], W: [255, 232, 226] };
const RAMP = ['W', 'L', 'R', 'D'];
function paint(w, h, colourAt) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d'), img = g.createImageData(w, h), inside = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) inside[y * w + x] = colourAt(x, y, 'in') ? 1 : 0;
  const isIn = (x, y) => x >= 0 && y >= 0 && x < w && y < h && inside[y * w + x];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!isIn(x, y)) continue;
    const edge = !isIn(x - 1, y) || !isIn(x + 1, y) || !isIn(x, y - 1) || !isIn(x, y + 1);
    let c = edge ? 'O' : colourAt(x, y, 'c');
    if (typeof c === 'number') {   // a tone 0..1 along the ramp, dithered
      const p = Math.min(.999, Math.max(0, c)) * (RAMP.length - 1), i = Math.floor(p);
      c = RAMP[Math.min(RAMP.length - 1, p - i > thr(x, y) ? i + 1 : i)];
    }
    const k = (y * w + x) * 4, rgb = PAL[c]; img.data[k] = rgb[0]; img.data[k + 1] = rgb[1]; img.data[k + 2] = rgb[2]; img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0); return cv.toDataURL();
}
const LOCO = 38, CAR = 32, GAP = 2, NCARS = 4;
// segments from the tail (x = 0) to the nose; `lx` inside a segment always grows toward the front
const SEGS = (() => {
  const s = []; let x = 0;
  const add = (k, w, rev = false) => { s.push({ k, x0: x, w, rev }); x += w; };
  add('loco', LOCO, true);
  for (let i = 0; i < NCARS; i++) { add('gap', GAP); add('car', CAR); }
  add('gap', GAP); add('loco', LOCO);
  return s;
})();
const TRAIN = SEGS[SEGS.length - 1].x0 + LOCO, THICK = 24;
const segAt = p => { for (const s of SEGS) if (p < s.x0 + s.w) return { s, lx: s.rev ? s.w - 1 - (p - s.x0) : p - s.x0 }; return null; };
let ART = null;
function trainArt() {
  if (ART) return ART;
  // side view, nose to the right
  const side = paint(TRAIN, THICK, (x, y, mode) => {
    const { s, lx } = segAt(x), w = s.w;
    if (s.k === 'gap') return mode === 'in' ? y >= 13 && y <= 16 : 'D';               // coupler
    const wheels = s.k === 'car' ? [5, 26] : [5, 28];
    if (y >= 20) { const hit = wheels.some(cx => (lx - cx) ** 2 + (y - 20) ** 2 <= 10); return mode === 'in' ? hit : (wheels.includes(lx) && y === 21 ? 'D' : 'O'); }
    const loco = s.k === 'loco';
    let top = 4, bot = 19;
    if (!loco) { const c = lx < 2 ? 2 - lx : lx > w - 3 ? lx - (w - 3) : 0; top += c; bot -= c; }
    else {
      if (lx < 2) { const c = 2 - lx; top += c; bot -= c; }
      if (lx > 16) top = 4 + 12 * ((lx - 16) / 21) ** 1.7;                              // the bullet nose
      if (lx > 31) bot = 19 - (lx - 31) * .55;
    }
    if (mode === 'in') return y >= top && y <= bot;
    if (loco && lx > 18 && y <= top + 2.2 && y > top) return 'D';                      // windscreen line along the nose
    if (loco && lx === 35 && y === Math.round(bot) - 3) return 'W';                    // headlight
    const doors = loco ? [11, 14] : [20, 23];
    if (doors.includes(lx) && y >= 7 && y <= 17) return 'O';
    if (y >= 8 && y <= 12 && (!loco || lx < 28 - (12 - y) * .8)) {                      // the window band
      const win = lx - 3, inDoor = lx >= doors[0] && lx <= doors[1];
      return win >= 0 && win % 5 < 3 && y >= 9 && y <= 11 && !inDoor ? 'O' : 'R';
    }
    if (y <= 6) return .22 + (6 - y) * .03;                                             // roof: lighter red
    if (y >= 18) return .85;                                                             // skirt
    return .42 + (y - 13) * .05 + (loco && lx > 24 ? .06 : 0);                          // lower body: red, darker toward the bottom
  });
  // top view, nose up: a rounded roof shaded like a cylinder
  const top = paint(THICK, TRAIN, (x, y, mode) => {
    const { s, lx } = segAt(TRAIN - 1 - y), cx = 11.5, ax = Math.abs(x - cx);
    if (s.k === 'gap') return mode === 'in' ? ax <= 2 : 'D';
    let hw = 9;
    if (s.k === 'loco') { const d = LOCO - 1 - lx; if (d < 17) hw = 9 * Math.sqrt((d + 1.2) / 18); if (lx < 3) hw = 9 - (3 - lx) * 1.5; }
    else if (lx < 3 || lx > CAR - 4) hw = 9 - (lx < 3 ? 3 - lx : lx - (CAR - 4)) * 1.5;
    const d = ax / hw;
    if (mode === 'in') return d <= 1;
    const nose = s.k === 'loco' ? LOCO - 1 - lx : -1;
    if (nose >= 6 && nose <= 10) return 'O';                                            // windscreen
    if (nose >= 22 && nose <= 26 && ax <= 3) return nose === 24 ? 'O' : 'D';            // pantograph
    if (s.k === 'car' && (lx - 4) % 9 === 0 && ax <= 2) return 'D';                     // roof vents
    if (ax <= .5) return 'R';                                                            // the red stripe down the middle
    return .3 + d ** 1.5 * .62;
  });
  return (ART = { side, top });
}
// where each body (locomotives and cars) sits along the train, measured back from the nose, in squares
const BODIES = SEGS.filter(s => s.k !== 'gap').map(s => (TRAIN - (s.x0 + s.w / 2)) / 32).sort((a, b) => a - b);

// ---------------------------------------------------------------- rook capture: sink, train, pop up
// The rook squishes into the ground, a train runs from its square to the target (only that stretch, clipped)
// and every carriage that rolls over the captured piece lands an impact; then the rook pops up there.
export function rookTrain(bv, el, victim, from, to) {
  const art = trainArt(), LEN = TRAIN / 32, TH = THICK / 32;
  const [ax, ay] = bv.xy(from), [bx, by] = bv.xy(to), horiz = ay === by;
  const dir = horiz ? Math.sign(bx - ax) : Math.sign(by - ay), n = Math.abs(horiz ? bx - ax : by - ay) + 1;
  const clip = document.createElement('div'); clip.className = 'fxclip';
  const x0 = Math.min(ax, bx), y0 = Math.min(ay, by);
  Object.assign(clip.style, { left: x0 * 12.5 + '%', top: y0 * 12.5 + '%', width: (horiz ? n : 1) * 12.5 + '%', height: (horiz ? 1 : n) * 12.5 + '%' });
  const tr = document.createElement('div'); tr.className = 'fxtrain';
  tr.style.backgroundImage = `url(${horiz ? art.side : art.top})`;
  if (horiz) Object.assign(tr.style, { width: LEN / n * 100 + '%', height: TH * 100 + '%', top: '15%' });
  else Object.assign(tr.style, { height: LEN / n * 100 + '%', width: TH * 100 + '%', left: (1 - TH) / 2 * 100 + '%' });
  const flip = horiz ? (dir < 0 ? 'scaleX(-1)' : '') : (dir > 0 ? 'scaleY(-1)' : '');
  tr.style.transform = flip;
  clip.appendChild(tr);
  // u = where the nose is, in squares from the rook's end of the clip; the train's left/top edge follows from it
  const place = u => { const off = (dir > 0 ? u - LEN : n - u) / n * 100; if (horiz) tr.style.left = off + '%'; else tr.style.top = off + '%'; };
  const u0 = .55, u1 = n + LEN, hitU = n - .5, dist = u1 - u0;
  // a quick pull-away, then a steady run
  const V = 7.5, ACC = 260, RUN = ACC + (dist - V * ACC / 2000) / V * 1000;
  const uAt = ms => ms < ACC ? u0 + V * ms * ms / (2 * ACC) / 1000 : u0 + V * (ACC / 2 + (ms - ACC)) / 1000;
  const SINK = 230, POP = 380;
  const [fx, fy] = bv.center(from), [tx, ty] = bv.center(to), [hx, hy] = [horiz ? dir : 0, horiz ? 0 : dir];
  el.style.transition = 'none'; at(el, fx, fy);
  const body = pcb(el);
  // 1. the rook squishes down into its square
  body.animate([{ transform: 'none' }, { transform: 'scale(1.18,.78)', offset: .35 }, { transform: 'scale(1.35,.05)' }], { duration: SINK, easing: 'ease-in', fill: 'forwards' });
  let hits = 0, run = null, popT = null, rumble = null;
  const t1 = setTimeout(() => {
    el.style.visibility = 'hidden';
    bv.fxEl.appendChild(clip); place(u0);
    // a low rumble while it runs
    rumble = bv.el.animate([{ translate: '0 0' }, { translate: '.8px -.6px' }, { translate: '-.7px .5px' }, { translate: '.5px .7px' }, { translate: '0 0' }], { duration: 160, iterations: Math.ceil(RUN / 160) + 2, composite: 'add' });
    // 2. the train: each body that reaches the captured piece hits it
    run = clock(RUN, ms => {
      const u = Math.min(u1, uAt(ms)); place(u);
      while (hits < BODIES.length && u >= hitU + BODIES[hits]) {
        const first = hits === 0; hits++;
        if (first && victim) bv.squash(victim);
        impact(bv, tx, ty, { power: first ? 1 : .55, dx: hx, dy: hy });
        run.hold(first ? 70 : 35);                                // hit-stop
      }
    }, () => {
      clip.remove(); rumble && rumble.cancel();
      // 3. the rook pops back up on the target square
      at(el, tx, ty); el.style.visibility = '';
      body.getAnimations().forEach(a => a.cancel());           // drop the held squish before popping back up
      body.animate([{ transform: 'scale(1.35,.05)' }, { transform: 'scale(.86,1.18)', offset: .55 }, { transform: 'scale(1.06,.95)', offset: .8 }, { transform: 'none' }], { duration: POP, easing: 'ease-out' });
      popT = setTimeout(stop, POP);
    });
  }, SINK);
  let done = false;
  function stop() {
    if (done) return; done = true;
    clearTimeout(t1); clearTimeout(popT); run && run.stop(); rumble && rumble.cancel(); clip.remove(); clearImpacts(bv);
    if (victim && victim.isConnected) victim.remove();
    body.getAnimations().forEach(a => a.cancel());
    el.style.visibility = ''; el.style.transition = ''; bv.place(el, to);
  }
  return { stop, ms: SINK + RUN + BODIES.length * 50 + POP };
}

// ---------------------------------------------------------------- bishop capture: grappling hook
// The bishop fires an arrow at its target with a rope tied to itself, the arrow sticks, and the bishop
// zips along the rope onto the square, yanking the captured piece away with an impact.
export function bishopGrapple(bv, el, victim, from, to) {
  const [fx, fy] = bv.center(from), [tx, ty] = bv.center(to);
  const L = Math.hypot(tx - fx, ty - fy), ux = (tx - fx) / L, uy = (ty - fy) / L, ang = Math.atan2(uy, ux) * 180 / Math.PI;
  const svg = svgLayer(bv);
  const ropeU = node('line', { stroke: '#5A3C1E', 'stroke-width': 7, 'stroke-linecap': 'round' });
  const rope = node('line', { stroke: '#C29462', 'stroke-width': 3.6, 'stroke-linecap': 'round' });
  const arrow = node('g', {});
  arrow.innerHTML = `<line x1="-34" y1="0" x2="-2" y2="0" stroke="#5A3C1E" stroke-width="5" stroke-linecap="round"/>
    <path d="M-36-7L-28 0L-36 7L-30 7L-22 0L-30-7Z" fill="#E5483C" stroke="#8E2A22" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M14 0L-4-9L0 0L-4 9Z" fill="#D5DAE1" stroke="#4F5763" stroke-width="2.2" stroke-linejoin="round"/>`;
  svg.append(ropeU, rope, arrow);
  const line = (x1, y1, x2, y2) => { for (const r of [ropeU, rope]) { r.setAttribute('x1', x1); r.setAttribute('y1', y1); r.setAttribute('x2', x2); r.setAttribute('y2', y2); } };
  const sx = fx + ux * 24, sy = fy + uy * 24, ex = tx - ux * 20, ey = ty - uy * 20;   // the tip stops at the target's edge
  const AIM = 130, FLY = 260, HOLD = 110, ZIP = 300, LAND = 320, T = AIM + FLY + HOLD + ZIP + LAND;
  el.style.transition = 'none'; at(el, fx, fy);
  const body = pcb(el), vbody = pcb(victim);
  body.animate([{ transform: 'none' }, { transform: 'scale(1.08,.9)', offset: .5 }, { transform: 'none' }], { duration: AIM + 120, easing: 'ease-out' });
  let stuck = false, zipping = false, yanked = false;
  const c = clock(T, ms => {
    if (ms < AIM) { arrow.style.opacity = 0; line(sx, sy, sx, sy); return; }
    arrow.style.opacity = 1;
    if (ms < AIM + FLY) {
      const t = easeOut((ms - AIM) / FLY), x = lerp(sx, ex, t), y = lerp(sy, ey, t);
      arrow.setAttribute('transform', `translate(${x} ${y}) rotate(${ang})`); line(sx, sy, x - ux * 34, y - uy * 34); return;
    }
    arrow.setAttribute('transform', `translate(${ex} ${ey}) rotate(${ang})`);
    if (!stuck) { stuck = true; if (vbody) vbody.animate([{ transform: 'none' }, { transform: `translate(${ux * 5}px,${uy * 5}px) rotate(${ux >= 0 ? 7 : -7}deg)` }, { transform: 'translate(-2px,0) rotate(-3deg)' }, { transform: 'none' }], { duration: 260 }); bv.setPieceEyes(victim, 'shocked', [-ux, -uy]); }
    if (ms < AIM + FLY + HOLD) { line(sx, sy, ex - ux * 34, ey - uy * 34); return; }
    if (ms < AIM + FLY + HOLD + ZIP) {
      if (!zipping) { zipping = true; body.animate([{ transform: 'none' }, { transform: `rotate(${ang}deg) scale(1.22,.84) rotate(${-ang}deg)`, offset: .4 }, { transform: `rotate(${ang}deg) scale(1.15,.88) rotate(${-ang}deg)` }], { duration: ZIP, fill: 'forwards' }); }
      const t = easeIn((ms - AIM - FLY - HOLD) / ZIP), x = lerp(fx, tx, t), y = lerp(fy, ty, t);
      at(el, x, y); line(x + ux * 24, y + uy * 24, ex - ux * 34, ey - uy * 34); return;
    }
    if (!yanked) {
      yanked = true; at(el, tx, ty); svg.remove();
      if (victim) bv.pop(victim);
      impact(bv, tx, ty, { power: 1, dx: ux, dy: uy }); c.hold(70);
      body.getAnimations().forEach(a => a.cancel());
      body.animate([{ transform: 'scale(1.18,.82)' }, { transform: 'scale(.94,1.06)', offset: .55 }, { transform: 'none' }], { duration: LAND - 60, easing: 'ease-out' });
    }
  }, stop);
  let done = false;
  function stop() {
    if (done) return; done = true; c.stop(); svg.remove(); clearImpacts(bv);
    if (!yanked && victim && victim.isConnected) victim.remove();
    body.getAnimations().forEach(a => a.cancel());
    el.style.transition = ''; bv.place(el, to);
  }
  return { stop, ms: T + 70 };
}

// ---------------------------------------------------------------- check: a yellow lightning strike, in dither
// Drawn on the 32-per-square art grid: a pale core, a solid yellow bolt, and a dithered yellow glow that thins out.
export function lightning(bv, from, king, delay = 0) {
  const [x1, y1] = bv.center(from), [x2, y2] = bv.center(king);
  const L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L, px = -uy, py = ux;
  const a = 26, b = L - 24, n = Math.max(3, Math.round((b - a) / 46));
  const pts = [[x1 + ux * a, y1 + uy * a]];
  for (let i = 1; i < n; i++) { const d = a + (b - a) * i / n + (Math.random() - .5) * 14, o = (i % 2 ? 1 : -1) * (20 + Math.random() * 14); pts.push([x1 + ux * d + px * o, y1 + uy * d + py * o]); }
  pts.push([x1 + ux * b, y1 + uy * b]);
  // rasterise onto a 256×256 grid (board units / 3.125)
  const G = 256, k = G / 800, P = pts.map(([x, y]) => [x * k, y * k]);
  const cv = document.createElement('canvas'); cv.width = G; cv.height = G; cv.className = 'fxdither';
  const g = cv.getContext('2d'), img = g.createImageData(G, G);
  const segD = (x, y, [ax_, ay_], [bx_, by_]) => { const vx = bx_ - ax_, vy = by_ - ay_, t = Math.max(0, Math.min(1, ((x - ax_) * vx + (y - ay_) * vy) / (vx * vx + vy * vy))); return Math.hypot(x - ax_ - vx * t, y - ay_ - vy * t); };
  const xs = P.map(p => p[0]), ys = P.map(p => p[1]), R = 10;
  const X0 = Math.max(0, Math.floor(Math.min(...xs) - R)), X1 = Math.min(G - 1, Math.ceil(Math.max(...xs) + R));
  const Y0 = Math.max(0, Math.floor(Math.min(...ys) - R)), Y1 = Math.min(G - 1, Math.ceil(Math.max(...ys) + R));
  const put = (x, y, [r, gg, bb]) => { const i = (y * G + x) * 4; img.data[i] = r; img.data[i + 1] = gg; img.data[i + 2] = bb; img.data[i + 3] = 255; };
  for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
    let d = 1e9; for (let i = 1; i < P.length; i++) d = Math.min(d, segD(x + .5, y + .5, P[i - 1], P[i]));
    if (d <= .9) put(x, y, [255, 250, 214]);                                   // pale core
    else if (d <= 2.3) put(x, y, [255, 204, 31]);                              // the bolt
    else if (d <= R) { const t = 1 - (d - 2.3) / (R - 2.3); if (t * t * .95 > thr(x, y)) put(x, y, t > .55 ? [255, 214, 59] : [255, 190, 20]); }   // dithered glow
  }
  g.putImageData(img, 0, 0);
  bv.fxEl.appendChild(cv);
  // yellow dither sparks on the same grid around the king and where the bolt leaves
  const svg = svgLayer(bv); const PX = 800 / G * 2, cells = new Set();
  const scatter = (cx, cy, r0, r1, count) => {
    for (let i = 0; i < count; i++) {
      const t = Math.random() * Math.PI * 2, r = r0 + Math.random() * (r1 - r0);
      const gx = Math.round((cx + Math.cos(t) * r) / PX) * PX, gy = Math.round((cy + Math.sin(t) * r) / PX) * PX, key = gx + ',' + gy;
      if (cells.has(key)) continue; cells.add(key);
      const s = node('rect', { x: gx, y: gy, width: PX, height: PX, fill: Math.random() < .35 ? '#FFF6B8' : '#FFCC1F', opacity: 0 });
      svg.appendChild(s);
      s.animate([{ opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: 0, offset: .4 }, { opacity: 1, offset: .6 }, { opacity: 0 }], { duration: 520 + Math.random() * 380, delay: delay + 90 + Math.random() * 520, easing: 'steps(5, end)', fill: 'backwards' });
    }
  };
  scatter(x2, y2, 32, 70, 30); scatter(x1, y1, 26, 48, 10);
  // strike, flicker, hold, fade (stepped, so it stays crisp)
  cv.animate([{ opacity: 0 }, { opacity: 1, offset: .06 }, { opacity: .2, offset: .12 }, { opacity: 1, offset: .18 }, { opacity: .45, offset: .3 }, { opacity: 1, offset: .36 }, { opacity: 1, offset: .7 }, { opacity: 0 }], { duration: 1500, delay, fill: 'both' });
  const t = setTimeout(() => { cv.remove(); svg.remove(); }, delay + 1600);
  return { stop: () => { clearTimeout(t); cv.remove(); svg.remove(); }, ms: delay + 1600 };
}

// ---------------------------------------------------------------- a pinned piece tries to break free
// It stretches across the pin line, trembling, then snaps back with a recoil and a wobble. Angry eyes while it strains.
export function strain(el, dx, dy, setEyes) {
  const body = pcb(el); if (!body || el._straining) return;
  const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
  const ang = Math.atan2(dy, dx) * 180 / Math.PI;
  const S = (k, sx, sy) => `translate(${(dx * k).toFixed(2)}px,${(dy * k).toFixed(2)}px) rotate(${ang.toFixed(1)}deg) scale(${sx},${sy}) rotate(${(-ang).toFixed(1)}deg)`;
  el._straining = true;
  const prev = el.dataset.state, look = el._look;
  setEyes(el, 'strain', [dx, dy]);
  const a = body.animate([
    { transform: 'none' },
    { transform: S(6, 1.2, .88), offset: .3, easing: 'ease-in-out' },
    { transform: S(7.5, 1.27, .85), offset: .4 },
    { transform: S(6.5, 1.23, .87), offset: .46 },
    { transform: S(8.5, 1.32, .83), offset: .56, easing: 'cubic-bezier(.6,0,1,.4)' },
    { transform: S(-3.5, .84, 1.12), offset: .64, easing: 'ease-out' },
    { transform: S(1.8, 1.06, .96), offset: .76 },
    { transform: S(-.8, .98, 1.02), offset: .88 },
    { transform: 'none' },
  ], { duration: 1350 });
  const end = () => { el._straining = false; if (el.dataset.state === 'strain') setEyes(el, prev || 'calm', look); };
  a.onfinish = end; a.oncancel = end;
}
