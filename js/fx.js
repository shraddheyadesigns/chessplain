// Board effects: the bishop's grappling hook, the rook's train, the queen's red carpet, the pawn's slash, the knight's
// kick, promotion sparkles, impact frames, the check lightning and a pinned piece straining. Everything works in board units (a square is 100, the
// board 800) and cleans up after itself; each effect returns a stop() that snaps the board to its final state, so a
// new move never waits for an old one. The pixel canvas, the bolt and the slash live in pixel.js.

import { play } from './sound.js';
import { Pix, U, ART, bayer, rgb, hex, clamp, bolt, strokeBolt, drawBolt, Sparks, VOLT, slash, STEEL, sparkle } from './pixel.js';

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

// ---------------------------------------------------------------- impact frames (a plain, heavy hit)
// A split-second hit-stop (the caller holds its clock), the board punches out a hair, jolts along the hit,
// then rumbles for a moment and settles. No flashes, no lines.
export function impact(bv, x, y, { power = 1, dx = 0, dy = 1 } = {}) {
  if (reduceMotion()) return;
  const el = bv.el, L = Math.hypot(dx, dy) || 1, kx = dx / L, ky = dy / L, A = 7 * power;
  // the punch
  el.animate([{ scale: '1' }, { scale: String(1 + .016 * power), offset: .22 }, { scale: '1' }], { duration: 240, easing: 'ease-out' });
  // the jolt: a hard kick along the hit, then smaller shakes (added on top of anything else moving the board)
  el.animate([
    { translate: '0 0' }, { translate: `${kx * A}px ${ky * A}px` }, { translate: `${-kx * A * .6 - ky * A * .3}px ${-ky * A * .6 + kx * A * .3}px` },
    { translate: `${kx * A * .35}px ${ky * A * .35}px` }, { translate: `${-kx * A * .15}px ${-ky * A * .15}px` }, { translate: '0 0' },
  ], { duration: 300 * Math.max(.6, power), easing: 'linear', composite: 'add' });
  // the rumble: quick small random shudders that die away
  const frames = [{ translate: '0 0' }];
  for (let i = 0; i < 12; i++) { const k = A * .32 * (1 - i / 12); frames.push({ translate: `${((Math.random() * 2 - 1) * k).toFixed(2)}px ${((Math.random() * 2 - 1) * k).toFixed(2)}px` }); }
  frames.push({ translate: '0 0' });
  el.animate(frames, { duration: 460 * Math.max(.6, power), delay: 110, easing: 'linear', composite: 'add' });
}

// ---------------------------------------------------------------- the train (the rook's colour with a red stripe, ordered dither)
// One art pixel = 1/32 of a square, like the checkmate dither. A full bullet train: a locomotive at each end
// (the tail one facing back) and four cars. Side view for moves along a rank, top view along a file.
// A white rook runs a white train, a black rook a black one; both carry a red stripe (R) along the windows.
// Tones 0..1 run along the ramp W, L, M, D (lightest to darkest) and are dithered between neighbours.
const PALS = {
  w: { O: [58, 52, 56], D: [150, 144, 146], M: [200, 195, 194], L: [234, 230, 224], W: [255, 252, 246], R: [222, 58, 48], Q: [150, 30, 28] },
  b: { O: [14, 14, 18], D: [30, 30, 36], M: [52, 52, 60], L: [84, 84, 96], W: [128, 128, 142], R: [214, 52, 44], Q: [130, 26, 24] },
};
const RAMP = ['W', 'L', 'M', 'D'];
function paint(w, h, colourAt, PAL) {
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
  g.putImageData(img, 0, 0); return cv;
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
const TRAINS = {};
function trainArt(col) {
  if (TRAINS[col]) return TRAINS[col];
  const PAL = PALS[col];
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
      return win >= 0 && win % 5 < 3 && y >= 9 && y <= 11 && !inDoor ? 'O' : y === 12 ? 'Q' : 'R';
    }
    if (y <= 6) return .12 + (6 - y) * .03;                                             // roof: the lightest
    if (y >= 18) return .85;                                                             // skirt
    return .36 + (y - 13) * .06 + (loco && lx > 24 ? .06 : 0);                          // lower body, darker toward the bottom
  }, PAL);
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
    if (ax <= 1.5) return ax <= .5 ? 'R' : 'Q';                                          // the red stripe down the middle
    return .12 + d ** 1.5 * .8;
  }, PAL);
  return (TRAINS[col] = { side, top });
}
// where each body (locomotives and cars) sits along the train, measured back from the nose, in squares
const BODIES = SEGS.filter(s => s.k !== 'gap').map(s => (TRAIN - (s.x0 + s.w / 2)) / 32).sort((a, b) => a - b);

// ---------------------------------------------------------------- rook capture: step aside, train, hop in behind it
// The rook hops off to the side of its square, a train in its own colour runs from there to the target (only that
// stretch, clipped) and every carriage that rolls over the captured piece lands an impact; the first one knocks
// it off to the capturer's tray. The rook bounds along behind the last carriage and lands on the target as it leaves.
// Nothing here is held with fill:'forwards', so an interrupted capture can never leave a squished rook behind.
// mate: the rook gives checkmate; the train runs into the king (X eyes, he stays put) and the rook hops back home.
export function rookTrain(bv, el, victim, from, to, { mate = false } = {}) {
  const col = el.dataset.code && el.dataset.code === el.dataset.code.toUpperCase() ? 'w' : 'b';
  const art = trainArt(col), LEN = TRAIN / 32, TH = THICK / 32;
  const [ax, ay] = bv.xy(from), [bx, by] = bv.xy(to), horiz = ay === by;
  const dir = horiz ? Math.sign(bx - ax) : Math.sign(by - ay), n = Math.abs(horiz ? bx - ax : by - ay) + 1;
  // the train is drawn on a canvas over just the squares it runs along (32 art pixels a square). In the canvas the
  // rook's end is on the left (side view) or at the bottom (top view); a CSS flip points it the right way.
  const x0 = Math.min(ax, bx), y0 = Math.min(ay, by), SQ = 32, CW = horiz ? n * SQ : SQ, CH = horiz ? SQ : n * SQ;
  const clip = document.createElement('canvas'); clip.className = 'fxtrain'; clip.width = CW; clip.height = CH;
  Object.assign(clip.style, { left: x0 * 12.5 + '%', top: y0 * 12.5 + '%', width: (horiz ? n : 1) * 12.5 + '%', height: (horiz ? 1 : n) * 12.5 + '%' });
  clip.style.transform = horiz ? (dir < 0 ? 'scaleX(-1)' : '') : (dir > 0 ? 'scaleY(-1)' : '');
  const cg = clip.getContext('2d'), img = horiz ? art.side : art.top;
  // where the train shows: it dithers in over the first half square (out of the rook's side) and dithers out over
  // the far half of the target square, pixel by pixel in the Bayer pattern, instead of being cut off flat
  const mask = document.createElement('canvas'); mask.width = CW; mask.height = CH;
  { const mg = mask.getContext('2d'), mi = mg.createImageData(CW, CH), FIN = .45, FOUT = .6;
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
      const a = horiz ? (x + .5) / SQ : (CH - y - .5) / SQ, keep = Math.min(a / FIN, (n - a) / FOUT);
      if (keep >= 1 || keep > thr(x, y)) mi.data[(y * CW + x) * 4 + 3] = 255;
    }
    mg.putImageData(mi, 0, 0); }
  // u = where the nose is, in squares from the rook's end
  const place = u => {
    cg.globalCompositeOperation = 'source-over'; cg.clearRect(0, 0, CW, CH);
    if (horiz) cg.drawImage(img, Math.round((u - LEN) * SQ), 5); else cg.drawImage(img, Math.round((1 - TH) / 2 * SQ), Math.round((n - u) * SQ));
    cg.globalCompositeOperation = 'destination-in'; cg.drawImage(mask, 0, 0);
  };
  const u0 = .55, u1 = n + LEN, hitU = n - .5, dist = u1 - u0;
  // a quick pull-away, then a steady run
  const V = 7.5, ACC = 260, RUN = ACC + (dist - V * ACC / 2000) / V * 1000;
  const uAt = ms => ms < ACC ? u0 + V * ms * ms / (2 * ACC) / 1000 : u0 + V * (ACC / 2 + (ms - ACC)) / 1000;
  const ASIDE = 250, LAND = 300;
  const [fx, fy] = bv.center(from), [tx, ty] = bv.center(to), [hx, hy] = [horiz ? dir : 0, horiz ? 0 : dir];
  // where it steps to: up off a rank (down from the top row), toward the middle off a file
  const [sx, sy] = horiz ? [0, ay === 0 ? 1 : -1] : [ax < 4 ? 1 : -1, 0], OFF = horiz ? 52 : 60;
  const rookAt = (along, side, lift) => at(el, fx + hx * along * 100 + sx * side, fy + hy * along * 100 + sy * side - lift);
  el.style.transition = 'none'; rookAt(0, 0, 0);
  el.style.zIndex = horiz && sy < 0 ? '' : '8';          // behind a side-view train, in front of (or beside) the others
  const body = pcb(el);
  const squish = (k, ms) => body.animate([{ transform: `scale(${1 + .2 * k},${1 - .16 * k})` }, { transform: `scale(${1 - .06 * k},${1 + .07 * k})`, offset: .55 }, { transform: 'none' }], { duration: ms, easing: 'ease-out' });
  // 1. it hops out of the way
  body.animate([{ transform: 'none' }, { transform: 'scale(.88,1.14)', offset: .25 }, { transform: 'scale(.96,1.04)', offset: .6 }, { transform: 'none' }], { duration: ASIDE, easing: 'ease-out' });
  let hits = 0, run = null, rumble = null, landT = null, lastHop = 0, back = null;
  const hopLen = (n - 1) / Math.max(1, Math.round((n - 1) / 2)), H = 30;
  const aside = clock(ASIDE, ms => { const t = ms / ASIDE; rookAt(0, OFF * easeOut(t), 26 * Math.sin(Math.PI * t)); }, () => {
    squish(.8, 220);
    bv.fxEl.appendChild(clip); place(u0);
    // a low rumble while it runs
    rumble = bv.el.animate([{ translate: '0 0' }, { translate: '.8px -.6px' }, { translate: '-.7px .5px' }, { translate: '.5px .7px' }, { translate: '0 0' }], { duration: 160, iterations: Math.ceil(RUN / 160) + 2, composite: 'add' });
    // 2. the train: each body that reaches the captured piece hits it; the rook chases the tail
    run = clock(RUN, ms => {
      const u = Math.min(u1, uAt(ms)); place(u);
      while (hits < BODIES.length && u >= hitU + BODIES[hits]) {
        const first = hits === 0; hits++;
        if (first && victim && mate) { bv.setPieceEyes(victim, 'dead'); const vb = pcb(victim); if (vb) vb.animate([{ transform: 'none' }, { transform: `translate(${hx * 9}px,${hy * 9}px) rotate(${hx >= 0 ? 9 : -9}deg) scale(1.1,.86)` }, { transform: 'translate(-2px,0) rotate(-3deg)' }, { transform: 'none' }], { duration: 380 }); }
        else if (first && victim) bv.fly(victim, { kick: [hx, hy], power: 2.2 });   // blown away by the train
        impact(bv, tx, ty, { power: first ? 1 : .55, dx: hx, dy: hy });
        run.hold(first ? 70 : 35);                                // hit-stop
      }
      const along = mate ? 0 : Math.max(0, Math.min(n - 1, u - LEN - .95));
      if (along > 0) {
        const hop = Math.floor(along / hopLen + 1e-6);
        if (hop > lastHop && along < n - 1) { lastHop = hop; squish(.6, 180); }   // touch down between bounds
        rookAt(along, OFF * (1 - easeOut(Math.min(1, along / .8))), H * Math.abs(Math.sin(Math.PI * along / hopLen)));
      }
    }, () => {
      clip.remove(); rumble && rumble.cancel();
      // mate: it hops back onto its own square
      if (mate) { back = clock(LAND, ms => { const t = ms / LAND; rookAt(0, OFF * (1 - easeOut(t)), 22 * Math.sin(Math.PI * t)); }, () => { squish(.9, 220); landT = setTimeout(stop, 220); }); return; }
      // 3. it lands on the target square
      rookAt(n - 1, 0, 0); el.style.zIndex = '';
      body.getAnimations().forEach(a => a.cancel());
      squish(1.2, LAND);
      landT = setTimeout(stop, LAND);
    });
  });
  let done = false;
  function stop() {
    if (done) return; done = true;
    aside.stop(); clearTimeout(landT); run && run.stop(); back && back.stop(); rumble && rumble.cancel(); clip.remove();
    if (victim && victim.isConnected && !mate) bv.drop(victim);
    body.getAnimations().forEach(a => a.cancel());
    el.style.visibility = ''; el.style.zIndex = ''; el.style.transition = ''; bv.place(el, mate ? from : to);
  }
  return { stop, ms: ASIDE + RUN + BODIES.length * 50 + LAND + (mate ? 220 : 0) };
}

// ---------------------------------------------------------------- bishop capture: grappling hook
// The bishop fires a pixel-art arrow at its target with a rope tied to itself; the arrow sticks (X eyes), and the
// bishop zips along the rope onto the square and kicks the captured piece off the board, with an impact.
const APX = 800 / 256;   // one art pixel, in board units (the same grid as the train and the lightning)
const AMID = -7.5;       // the art's centre, in art pixels along the arrow from its tip (the tip is at +1)
// the arrow, drawn once at the angle it flies: a silver head, a wooden shaft and red fletching, shaded in dither
function arrowArt(rad) {
  const S = 24, co = Math.cos(rad), si = Math.sin(rad);
  const C = { O: [52, 34, 22], H: [238, 241, 246], h: [146, 154, 166], W: [178, 124, 74], w: [112, 74, 40], R: [232, 76, 62], r: [148, 32, 28] };
  const part = (lx, ly) => {
    const a = Math.abs(ly);
    if (lx <= 1 && lx >= -5 && a <= (1 - lx) * .62) return 'head';
    if (a > .9 && a <= 3.4 && lx >= -17 + (a - .9) * .9 && lx <= -12 + (a - .9) * .9) return 'fletch';
    if (lx >= -15 && lx < -4 && a <= 1) return 'shaft';
    return null;
  };
  const local = (x, y) => { const dx = x + .5 - S / 2, dy = y + .5 - S / 2; return [dx * co + dy * si + AMID, -dx * si + dy * co]; };
  const partAt = (x, y) => x < 0 || y < 0 || x >= S || y >= S ? null : part(...local(x, y));
  const cv = document.createElement('canvas'); cv.width = S; cv.height = S;
  const g = cv.getContext('2d'), img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const p = partAt(x, y); if (!p) continue;
    const ly = local(x, y)[1], edge = !partAt(x - 1, y) || !partAt(x + 1, y) || !partAt(x, y - 1) || !partAt(x, y + 1);
    const t = Math.min(1, Math.max(0, (ly + 3.6) / 7.2)), dark = t > thr(x, y);   // lit from one side, dithered across
    const c = edge && p !== 'shaft' ? 'O' : p === 'head' ? (dark ? 'h' : 'H') : p === 'fletch' ? (dark ? 'r' : 'R') : (edge || dark ? 'w' : 'W');
    const k = (y * S + x) * 4, rgb = C[c]; img.data[k] = rgb[0]; img.data[k + 1] = rgb[1]; img.data[k + 2] = rgb[2]; img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0); return { url: cv.toDataURL(), size: S * APX };
}
const snap = v => Math.round(v / APX) * APX;
// mate: the bishop gives checkmate; it only fires the arrow (the king gets X eyes and stays), then the rope fades.
export function bishopGrapple(bv, el, victim, from, to, { mate = false } = {}) {
  const [fx, fy] = bv.center(from), [tx, ty] = bv.center(to);
  const L = Math.hypot(tx - fx, ty - fy), ux = (tx - fx) / L, uy = (ty - fy) / L, ang = Math.atan2(uy, ux) * 180 / Math.PI;
  const svg = svgLayer(bv);
  const ropeU = node('path', { stroke: '#5A3C1E', fill: 'none', 'stroke-linecap': 'round' });
  const rope = node('path', { stroke: '#C29462', fill: 'none', 'stroke-linecap': 'round' });
  const art = arrowArt(Math.atan2(uy, ux)), arrow = node('g', {});
  arrow.appendChild(node('image', { href: art.url, x: -art.size / 2, y: -art.size / 2, width: art.size, height: art.size, style: 'image-rendering:pixelated' }));
  svg.append(ropeU, rope, arrow);
  // (x, y) is 34 ahead of where the rope ties on and 14 behind the tip; the art is centred behind the tip, on the pixel grid
  const back = 14 - (1 - AMID) * APX;
  const aim = (x, y) => arrow.setAttribute('transform', `translate(${snap(x + ux * back).toFixed(3)} ${snap(y + uy * back).toFixed(3)})`);
  // the rope: a curve whose two bends (s1, s2, across the shot) make it whip and wave; w = thickness (thinner = stretched)
  const px = -uy, py = ux;
  const line = (x1, y1, x2, y2, s1 = 0, s2 = 0, w = 3.4) => {
    const dx = x2 - x1, dy = y2 - y1;
    const d = `M${x1.toFixed(1)} ${y1.toFixed(1)}C${(x1 + dx / 3 + px * s1).toFixed(1)} ${(y1 + dy / 3 + py * s1).toFixed(1)} ${(x1 + dx * 2 / 3 + px * s2).toFixed(1)} ${(y1 + dy * 2 / 3 + py * s2).toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
    ropeU.setAttribute('d', d); rope.setAttribute('d', d);
    ropeU.setAttribute('stroke-width', (w + 3.4).toFixed(2)); rope.setAttribute('stroke-width', w.toFixed(2));
  };
  const sx = fx + ux * 24, sy = fy + uy * 24, ex = tx - ux * 20, ey = ty - uy * 20;   // the tip stops at the target's edge
  const AIM = 130, FLY = 280, HOLD = 210, ZIP = 300, LAND = 320, FADE = 420, T = mate ? AIM + FLY + HOLD + FADE : AIM + FLY + HOLD + ZIP + LAND;
  el.style.transition = 'none'; at(el, fx, fy);
  const body = pcb(el), vbody = pcb(victim);
  body.animate([{ transform: 'none' }, { transform: 'scale(1.08,.9)', offset: .5 }, { transform: 'none' }], { duration: AIM + 120, easing: 'ease-out' });
  let stuck = false, zipping = false, yanked = false;
  const c = clock(T, ms => {
    if (ms < AIM) { arrow.style.opacity = 0; line(sx, sy, sx, sy); return; }
    arrow.style.opacity = 1;
    if (ms < AIM + FLY) {
      const t = easeOut((ms - AIM) / FLY), x = lerp(sx, ex, t), y = lerp(sy, ey, t);
      aim(x, y);
      // paying out: slack, whipping S-bends that shrink as it straightens, thinning as it stretches
      const r = (ms - AIM) / FLY, sl = (1 - r) ** .7;
      line(sx, sy, x - ux * 34, y - uy * 34, 78 * sl * Math.sin(r * 9 + .4), -58 * sl * Math.sin(r * 9 + 2.2), 4.6 - 1.7 * r); return;
    }
    aim(ex, ey);
    if (!stuck) { stuck = true; if (vbody) vbody.animate([{ transform: 'none' }, { transform: `translate(${ux * 5}px,${uy * 5}px) rotate(${ux >= 0 ? 7 : -7}deg)` }, { transform: 'translate(-2px,0) rotate(-3deg)' }, { transform: 'none' }], { duration: 260 }); bv.setPieceEyes(victim, 'dead'); if (mate) impact(bv, tx, ty, { power: .9, dx: ux, dy: uy }); }   // hit: X eyes
    if (mate && ms >= AIM + FLY + HOLD) { svg.style.opacity = Math.max(0, 1 - (ms - AIM - FLY - HOLD) / FADE).toFixed(2); return; }
    if (ms < AIM + FLY + HOLD) {   // the twang: snaps taut and vibrates out
      const s = (ms - AIM - FLY) / 1000, v = 34 * Math.exp(-s * 14) * Math.sin(s * 80);
      line(sx, sy, ex - ux * 34, ey - uy * 34, v, -v * .6, 3.1); return;
    }
    if (ms < AIM + FLY + HOLD + ZIP) {
      if (!zipping) { zipping = true; body.animate([{ transform: 'none' }, { transform: `rotate(${ang}deg) scale(1.22,.84) rotate(${-ang}deg)`, offset: .4 }, { transform: `rotate(${ang}deg) scale(1.15,.88) rotate(${-ang}deg)` }], { duration: ZIP, fill: 'forwards' }); }
      const t = easeIn((ms - AIM - FLY - HOLD) / ZIP), x = lerp(fx, tx, t), y = lerp(fy, ty, t);
      const hum = 4 * Math.sin(ms * .09);   // pulled tight: a thin humming line
      at(el, x, y); line(x + ux * 24, y + uy * 24, ex - ux * 34, ey - uy * 34, hum, -hum, lerp(3, 1.9, t)); return;
    }
    if (!yanked) {
      yanked = true; at(el, tx, ty); svg.remove();
      if (victim) bv.fly(victim, { kick: [ux, uy] });   // kicked off the board, over to the tray
      impact(bv, tx, ty, { power: 1, dx: ux, dy: uy }); c.hold(70);
      body.getAnimations().forEach(a => a.cancel());
      body.animate([{ transform: 'scale(1.18,.82)' }, { transform: 'scale(.94,1.06)', offset: .55 }, { transform: 'none' }], { duration: LAND - 60, easing: 'ease-out' });
    }
  }, stop);
  let done = false;
  function stop() {
    if (done) return; done = true; c.stop(); svg.remove();
    if (!yanked && !mate && victim && victim.isConnected) bv.drop(victim);
    body.getAnimations().forEach(a => a.cancel());
    el.style.transition = ''; bv.place(el, mate ? from : to);
  }
  return { stop, ms: T + 70 };
}

// ---------------------------------------------------------------- check: yellow lightning, square to square
// The checking piece's square and the king's square light up with crackling yellow electricity, and a jagged bolt
// joins them edge to edge, so it reads as one shape: lit square, bolt, lit square, no gaps. It all sits UNDER the
// pieces (they stay fully visible on their glowing squares). A leader feels its way across first, the strike lands
// with a flash of both squares and an impact, the bolt keeps crackling and re-forming, then everything dithers away
// and the king's red check square shows again. Drawn on the 32-per-square art grid.
export function lightning(bv, from, king, delay = 0) {
  const [x1, y1] = bv.center(from), [x2, y2] = bv.center(king);
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
  // where the line between the centres leaves each square (a square is 100 board units, so its half is 50)
  const edge = 50 / Math.max(Math.abs(dx), Math.abs(dy)) - 3 / L;   // a hair inside, so the bolt and the square fuse
  const ax = (x1 + dx * edge) * U, ay = (y1 + dy * edge) * U, kx = (x2 - dx * edge) * U, ky = (y2 - dy * edge) * U;
  const sq = s => { const [x, y] = bv.xy(s); return [x * 32, y * 32]; };
  const SQS = [sq(from), sq(king)];
  const LEAD = 110, END = 1450, OFF = 1020, FADE = 300;   // ms: the leader, the whole effect, when the crackling stops, the fade
  let pix = null, c = null, last = -1e9, b = null, struck = false, frame = 0;
  const sparks = new Sparks(), crawls = [];
  const level = ms => {   // brightness: a strobe as it lands, then a flicker, then out
    const t = ms - LEAD; if (t < 0) return 0;
    const f = t < 120 ? (Math.floor(t / 17) % 3 === 1 ? .55 : 1) : .8 + .2 * Math.sin(t * .061) * Math.sin(t * .023);
    return ms < OFF ? f : f * clamp(1 - (ms - OFF) / 180);
  };
  // one lit square: a shimmering electric fill, brighter toward the edges, with a white-hot rim
  const litSquare = ([sx, sy], k, fade, h) => {
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
      const X = sx + x, Y = sy + y;
      if (fade < 1 && !(fade > bayer(X, Y))) continue;
      const e = Math.min(x, y, 31 - x, 31 - y);   // distance to the square's edge
      if (h >= 0 && h < 60) { pix.set(X, Y, e < 2 ? VOLT[0] : (h < 30 ? VOLT[0] : VOLT[1])); continue; }   // the strike's flash
      // like the bolt itself: a deep amber edge, a white-hot rim, a saturated yellow body with brighter streaks
      if (e < 1) { pix.set(X, Y, VOLT[5]); continue; }
      if (e < 2) { pix.set(X, Y, k > .45 ? VOLT[0] : VOLT[2]); continue; }
      const wave = .5 + .5 * Math.sin(x * .55 + y * .35 + frame * .9) * Math.sin(y * .5 - x * .2 + frame * .6);
      const v = clamp(.2 + .6 * wave * k + (e < 5 ? (5 - e) * .09 : 0));
      const i = 4.3 - v * 2.6, lo = Math.floor(i), f = i - lo;   // dither between neighbouring yellows
      pix.set(X, Y, VOLT[clamp(f > bayer(X, Y) ? lo + 1 : lo, 1, 5)]);
    }
  };
  const start = setTimeout(() => {
    pix = new Pix(bv.el, bv.pcs, 'fxlow');
    let prev = 0;
    c = clock(END, ms => {
      const dt = Math.min(.05, (ms - prev) / 1000); prev = ms; frame = Math.floor(ms / 33);
      const k = level(ms), h = ms - LEAD;
      if (ms >= LEAD && !struck) {   // the strike lands
        struck = true;
        impact(bv, x2, y2, { power: .85, dx: ux, dy: uy });
        sparks.burst(x2 * U, y2 * U, 26, { speed: [70, 200], up: 40, life: [.2, .55], cols: [VOLT[0], VOLT[2], VOLT[4], VOLT[5]] });
        sparks.burst(x1 * U, y1 * U, 10, { speed: [40, 120], up: 20, life: [.15, .35], cols: [VOLT[0], VOLT[2], VOLT[4], VOLT[5]] });
      }
      if (k > 0 && ms - last > 45) { last = ms; b = bolt(ax, ay, kx, ky, .2, .5); }   // re-form: it crackles
      if (k > .3 && Math.random() < .45) {   // small arcs running along the squares' edges
        const [sx, sy] = SQS[Math.random() < .65 ? 1 : 0], side = Math.floor(Math.random() * 4), p = Math.random() * 28 + 2;
        const [ex, ey] = [[sx + p, sy], [sx + 31, sy + p], [sx + p, sy + 31], [sx, sy + p]][side];
        const l = 5 + Math.random() * 6, a = side % 2 ? Math.PI / 2 : 0;
        crawls.push({ b: bolt(ex, ey, ex + Math.cos(a) * l, ey + Math.sin(a) * l, .45, .2), t: ms });
      }
      for (let i = crawls.length - 1; i >= 0; i--) if (ms - crawls[i].t > 70) crawls.splice(i, 1);
      sparks.update(dt);
      // draw
      pix.clear();
      const fade = ms < OFF + 120 ? 1 : clamp(1 - (ms - OFF - 120) / FADE);
      if (ms < LEAD) {   // the leader: the squares glow faintly, a thin line feels its way across in steps
        for (const q of SQS) litSquare(q, .15, ms / LEAD * .6, -1);
        const lb = b || (b = bolt(ax, ay, kx, ky, .2, .3)), reach = Math.floor(ms / LEAD * 7) / 7, P = lb.paths[0].pts, upto = Math.max(2, Math.ceil(P.length * reach));
        for (let i = 0; i < upto - 1; i++) pix.line(P[i][0], P[i][1], P[i + 1][0], P[i + 1][1], VOLT[3]);
      } else {
        if (fade > 0) for (const q of SQS) litSquare(q, Math.max(k, .35), fade, h);
        if (k > 0) strokeBolt(pix, b, k);
        else if (b && fade > 0) for (const p of b.paths) if (p.w >= 1) for (const [x, y] of p.pts) pix.dot(x, y, VOLT[4], fade * .8);   // the bolt's ghost dithers away with the squares
      }
      for (const cr of crawls) drawBolt(pix, cr.b, 1 - (ms - cr.t) / 90);
      sparks.draw(pix);
      pix.flush();
    }, () => { pix.remove(); });
  }, delay);
  return { stop: () => { clearTimeout(start); c && c.stop(); pix && pix.remove(); }, ms: delay + END };
}
const outBackT = (t, s = 2.2) => { const u = Math.min(1, t) - 1; return 1 + (s + 1) * u * u * u + s * u * u; };

// ---------------------------------------------------------------- reach (Beginner): what the piece just moved can hit
// Right after a move, a ripple of dots (the same soft dark dots as the possible-move dots) runs out from the piece over
// everything it now attacks: a full-size dot in the middle of each square it reaches and smaller ones every quarter
// square between, so each line reads as a dotted trail flowing outward (a pawn's two diagonals, a knight's or king's
// ring all at once, a bishop's, rook's or queen's lines until each meets a piece). An enemy piece it reaches gets a
// faint peachy-red square (like a soft check square) and only gets scared when the dots get there; a king it reaches
// is when the check lightning strikes. One of its own pieces in the way gets a faint blue square instead: it's guarded.
// Plain page elements under the pieces, gone when it ends. Returns hits: square -> ms from now when it gets there.
export function reachRipple(bv, pos, from, delay = 0) {
  const STEP = 85, POP = 150, HOLD = 260, OUT = 280, TIN = 150, THOLD = 720, TOUT = 320;   // ms
  const col = pos.colorAt(from), [fx, fy] = bv.center(from);
  const cells = pos.attacks(from).map(q => {
    const x = pos.at(q), [cx, cy] = bv.center(q);
    return { q, cx, cy, d: Math.max(Math.abs((q & 7) - (from & 7)), Math.abs((q >> 3) - (from >> 3))), kind: !x ? 'empty' : pos.colorAt(q) === col ? 'own' : 'foe' };
  });
  const hits = new Map();
  if (!cells.length) return { stop() {}, ms: 0, hits };
  // dots: quarter steps k along the line from the piece (4 = one square), from the piece's own edge (k = 2) on; each cell
  // draws its stretch since the previous square, so a line never doubles up
  const dots = [], tints = [];
  for (const c of cells) {
    const n = 4 * c.d;
    for (let k = Math.max(2, n - 3); k <= n; k++) dots.push({ x: fx + (c.cx - fx) * k / n, y: fy + (c.cy - fy) * k / n, big: k === n, t: (k - 2) / 4 * STEP });
    const t = (n - 2) / 4 * STEP;
    hits.set(c.q, delay + t + POP * .5);
    if (c.kind !== 'empty') tints.push({ ...c, t });
  }
  const END = Math.max(...dots.map(d => d.t + POP + HOLD + OUT), ...tints.map(c => c.t + TIN + THOLD + TOUT));
  let layer = null, gone = 0;
  const start = setTimeout(() => {
    layer = document.createElement('div'); layer.className = 'reachfx'; bv.el.insertBefore(layer, bv.pcs);
    for (const c of tints) {
      const [x, y] = bv.xy(c.q), e = document.createElement('i'); e.className = 'rtint ' + c.kind;
      e.style.transform = `translate(${x * 100}%,${y * 100}%)`; layer.appendChild(e);
      e.animate([{ opacity: 0 }, { opacity: 1, offset: TIN / (TIN + THOLD + TOUT) }, { opacity: 1, offset: (TIN + THOLD) / (TIN + THOLD + TOUT) }, { opacity: 0 }],
        { duration: TIN + THOLD + TOUT, delay: c.t, fill: 'both', easing: 'ease-out' });
    }
    const L = POP + HOLD + OUT;
    for (const d of dots) {
      const e = document.createElement('i'); e.className = 'rdot' + (d.big ? ' big' : '');
      e.style.left = d.x / 8 + '%'; e.style.top = d.y / 8 + '%'; layer.appendChild(e);
      e.animate([{ transform: 'translate(-50%,-50%) scale(0)', opacity: 1 }, { transform: 'translate(-50%,-50%) scale(1.3)', offset: POP * .6 / L },
        { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: POP / L }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: (POP + HOLD) / L },
        { transform: 'translate(-50%,-50%) scale(.6)', opacity: 0 }], { duration: L, delay: d.t, fill: 'both', easing: 'ease-out' });
    }
    gone = setTimeout(() => layer && layer.remove(), END + 40);
  }, delay);
  return { stop: () => { clearTimeout(start); clearTimeout(gone); layer && layer.remove(); }, ms: delay + END, hits };
}

// ---------------------------------------------------------------- a pinned piece tries to break free
// It tugs one way, then another, always straight sideways or straight up/down: each tug slides it a little toward
// the edge of its square and stretches it that way (the far side stays put, so it reads as reaching), it strains,
// then an invisible leash yanks it back (a small overshoot and squish) and it tries the next way.
// (dx, dy) is the way it wants to go: an up-right wish tries right, then up, then right again.
export function strain(el, dx, dy, setEyes) {
  const body = pcb(el); if (!body || el._straining) return;
  const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
  const hx = Math.abs(dx) > .3 ? [Math.sign(dx), 0] : null, vy = Math.abs(dy) > .3 ? [0, Math.sign(dy)] : null;
  const first = Math.abs(dx) >= Math.abs(dy) ? hx : vy, second = first === hx ? vy : hx;
  const tugs = second ? [first, second, first] : [first, first];
  // a transform for: tug along axis (sx, sy) with stretch `al` along it and `cr` across, stepped `step`% that way.
  // The body scales about 50% 90% of itself, so pin the far edge by moving it back by what the stretch adds.
  const T = ([sx, sy], al, cr, step) => {
    const horiz = sx !== 0, d = horiz ? sx : sy, o = horiz ? .5 : .9, back = d > 0 ? 0 : 1;
    const t = (step * d - (al - 1) * (back - o) * 100).toFixed(2);
    return horiz ? `translate(${t}%,0) scale(${al},${cr})` : `translate(0,${t}%) scale(${cr},${al})`;
  };
  const ONE = 480, GAP = 70, total = tugs.length * ONE + (tugs.length - 1) * GAP, frames = [{ transform: 'none', offset: 0 }];
  tugs.forEach((v, i) => {
    const o0 = i * (ONE + GAP), at = f => (o0 + f * ONE) / total, hard = i === tugs.length - 1 ? 1.12 : 1;   // the last tug pulls hardest
    frames.push(
      { transform: T(v, 1 + .2 * hard, 1 - .1 * hard, 7 * hard), offset: at(.3), easing: 'ease-in-out' },
      { transform: T(v, 1 + .17 * hard, 1 - .08 * hard, 5.5 * hard), offset: at(.4) },
      { transform: T(v, 1 + .23 * hard, 1 - .12 * hard, 8 * hard), offset: at(.5) },
      { transform: T(v, 1 + .21 * hard, 1 - .11 * hard, 7 * hard), offset: at(.58), easing: 'cubic-bezier(.6,0,1,.4)' },
      { transform: T(v, .87, 1.1, -4), offset: at(.7), easing: 'ease-out' },   // yanked back past the middle
      { transform: T(v, 1.04, .97, 1.5), offset: at(.84) },
      { transform: 'none', offset: at(1) });
    if (i < tugs.length - 1) frames.push({ transform: 'none', offset: (o0 + ONE + GAP) / total });
  });
  el._straining = true;
  const prev = el.dataset.state, look = el._look, timers = [];
  tugs.forEach((v, i) => timers.push(setTimeout(() => el._straining && setEyes(el, 'strain', v), i * (ONE + GAP))));
  const a = body.animate(frames, { duration: total });
  const end = () => { timers.forEach(clearTimeout); el._straining = false; if (el.dataset.state === 'strain') setEyes(el, prev || 'calm', look); };
  a.onfinish = end; a.oncancel = end;
}

// ---------------------------------------------------------------- impact frame (the queen's and the pawn's hits)
// The heavy hit (hit-stop is the caller's), plus a frame or two of the board popping in contrast, and a pixel
// starburst with a ring and sparks where it landed. `p` is the canvas over the pieces, (x, y) in art pixels.
function impactFrame(bv, p, x, y, { power = 1, dx = 0, dy = 1, cols = GOLD } = {}) {
  impact(bv, x / U, y / U, { power, dx, dy });
  if (!reduceMotion()) bv.el.animate([{ filter: 'none' }, { filter: 'brightness(1.25) contrast(1.35) saturate(1.3)', offset: .12 }, { filter: 'brightness(1.1) contrast(1.15)', offset: .3 }, { filter: 'none' }], { duration: 200, easing: 'steps(4, end)' });
  return { x, y, t0: performance.now(), rays: Array.from({ length: 8 }, (_, i) => i / 8 * Math.PI * 2 + Math.random() * .4), cols, power };
}
function drawImpact(p, f, now) {
  const h = now - f.t0, P = f.power, C = f.cols; if (h > 460) return;
  if (h < 90) {   // the flash: a solid burst that shrinks
    const k = 1 - h / 90;
    p.disc(f.x, f.y, (6 + 8 * k) * P, C[4]); p.disc(f.x, f.y, (5 + 6.5 * k) * P, C[3]); p.disc(f.x, f.y, (3.5 + 5 * k) * P, C[1]); p.disc(f.x, f.y, (2 + 3 * k) * P, C[0]);
  }
  if (h < 320) {   // speed lines out from the hit, two pixels thick, white then gold
    const t = h / 320, r0 = (5 + 12 * t) * P, r1 = (11 + 18 * Math.min(1, t * 2.2)) * P, col = t < .35 ? C[0] : t < .7 ? C[2] : C[3];
    for (const a of f.rays) {
      const cx = Math.cos(a), cy = Math.sin(a), ox = -cy * .8, oy = cx * .8;
      p.line(f.x + cx * r0, f.y + cy * r0, f.x + cx * r1, f.y + cy * r1, col);
      p.line(f.x + cx * r0 + ox, f.y + cy * r0 + oy, f.x + cx * r1 + ox, f.y + cy * r1 + oy, t < .35 ? C[1] : C[4]);
    }
  }
  if (h < 360) { const t = h / 360; p.ring(f.x, f.y, (5 + 19 * (1 - (1 - t) ** 3)) * P, Math.max(1.2, 4 * (1 - t)), t < .3 ? C[0] : t < .6 ? C[2] : C[3], 1.3 - t); }
  if (h > 80) for (let i = 0; i < 10 * (1 - h / 460); i++) {   // glitter left hanging in the air
    const s = Math.floor(h / 30) * 13 + i, a = hash(s, 1) * Math.PI * 2, d = (5 + hash(s, 2) * 20) * P;
    p.dot(f.x + Math.cos(a) * d, f.y + Math.sin(a) * d, hash(s, 3) < .35 ? C[0] : C[2]);
  }
}
const hash = (n, k = 0) => ((Math.imul(n + 1 + k * 7919, 2654435761) >>> 0) % 100000) / 100000;
const GOLD = ['#ffffff', '#fff3b0', '#ffd23f', '#f5a80f', '#b86e08'].map(hex);

// ---------------------------------------------------------------- queen capture: the red carpet
// A red carpet with gold trim unrolls from the queen's feet toward her target (straight or diagonal), gathering
// speed; the roll slams into the piece: an impact frame (hit-stop, the board pops, a gold starburst), and the roll
// flicks it off to the tray as it rolls on into the square. The queen glides down the carpet, which rolls up behind
// her and dithers away once she's there.
// mate: the carpet slams into the king (X eyes, he stays), the queen stays home and the carpet dithers away.
const RUG = { O: [70, 14, 22], R: [192, 34, 48], r: [138, 20, 34], L: [226, 76, 78], G: [252, 206, 80], g: [190, 128, 34] };
const RUGC = Object.fromEntries(Object.entries(RUG).map(([k, [r, g, b]]) => [k, rgb(r, g, b)]));
export function queenCarpet(bv, el, victim, from, to, { mate = false } = {}) {
  const [fx, fy] = bv.center(from), [tx, ty] = bv.center(to);
  const L = Math.hypot(tx - fx, ty - fy), ux = (tx - fx) / L, uy = (ty - fy) / L;
  const low = new Pix(bv.el, bv.pcs, 'fxlow'), top = new Pix(bv.fxEl);
  const OX = fx * U, OY = fy * U, LA = L * U, HW = 9.5;           // art pixels: the carpet's start, length to the target centre, half width
  const S0 = 22 * U, HIT = (L - 40) * U, ENDA = mate ? HIT : LA + 12 * U;
  const UNROLL = 240 + L * .32, STOP = 120, ROLLON = mate ? 0 : 150, GLIDE = mate ? 0 : 300 + L * .35, FADE = 320;
  const T = UNROLL + ROLLON + GLIDE + FADE + (mate ? 260 : 0);
  el.style.transition = 'none'; at(el, fx, fy); el.style.zIndex = '8';
  const body = pcb(el);
  body.animate([{ transform: 'none' }, { transform: 'scale(1.06,.94)', offset: .4 }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });   // a regal little nod: go
  let reach = S0, tail = S0 - 1, fadeK = 1, hitF = null, flicked = false, landed = false, prev = 0;
  const sparks = new Sparks(), twinkles = [];
  const draw = now => {
    low.clear(); top.clear();
    const rr = 7 - 3 * clamp((reach - S0) / Math.max(1, ENDA - S0));   // the roll thins as it unrolls
    const x0 = Math.floor(Math.min(OX, OX + ux * (reach + rr)) - HW - 3), x1 = Math.ceil(Math.max(OX, OX + ux * (reach + rr)) + HW + 3);
    const y0 = Math.floor(Math.min(OY, OY + uy * (reach + rr)) - HW - 3), y1 = Math.ceil(Math.max(OY, OY + uy * (reach + rr)) + HW + 3);
    for (let y = Math.max(0, y0); y <= Math.min(ART - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(ART - 1, x1); x++) {
      if (fadeK < 1 && !(fadeK > bayer(x, y))) continue;
      const px = x + .5 - OX, py = y + .5 - OY, a = px * ux + py * uy, c = -px * uy + py * ux, ac = Math.abs(c);
      let k = null;
      const q = (a - reach) / rr;
      if (q >= -1 && q <= 1 && ac <= HW + 1) {   // the roll: a cylinder lying across the path
        if (Math.abs(q) > .8 || ac > HW + .3) k = 'O';
        else if (ac > HW - 2) k = Math.abs(q) < .35 ? 'r' : 'G';   // the rolled-up ends show the trim spiral
        else k = q < -.35 ? 'r' : q > .3 ? 'L' : (Math.abs(q - .05) < .12 ? 'r' : 'R');
      } else if (a >= tail && a <= reach && ac <= HW) {   // the flat carpet
        if (ac > HW - 1 || a < tail + 1) k = 'O';
        else if (ac > HW - 3) k = (((a | 0) % 4) === 0) ? 'g' : 'G';
        else if (ac > HW - 4) k = 'r';
        else {
          const m = ((a % 11) + 11) % 11;
          if (ac + Math.abs(m - 5.5) <= 2.6) k = ac + Math.abs(m - 5.5) <= 1.2 ? 'L' : 'G';   // little gold diamonds down the middle
          else k = ac / (HW - 4) > .62 && ac / (HW - 4) - .62 > bayer(x, y) * .5 ? 'r' : 'R';
        }
      }
      if (k) low.set(x, y, RUGC[k]);
    }
    for (const tw of twinkles) { const g = (now - tw.t) / 420; if (g < 1) sparkle(top, tw.x, tw.y, 3 * (1 - g), GOLD[1], GOLD[3]); }
    if (hitF) drawImpact(top, hitF, now);
    sparks.draw(top);
    low.flush(); top.flush();
  };
  const c = clock(T, ms => {
    const now = performance.now(), dt = Math.min(.05, (ms - prev) / 1000); prev = ms;
    if (ms < UNROLL) reach = S0 + (HIT - S0) * (ms / UNROLL) ** 1.6;   // gathering speed
    else {
      if (!hitF) {   // the roll slams into the piece: impact frame
        reach = HIT; c.hold(STOP);
        hitF = impactFrame(bv, top, (tx - ux * 34) * U, (ty - uy * 34) * U, { power: mate ? 1.1 : 1.2, dx: ux, dy: uy });
        sparks.burst(hitF.x, hitF.y, 18, { speed: [70, 200], up: 30, life: [.2, .5], cols: [GOLD[0], GOLD[2], GOLD[3], GOLD[4]], dir: Math.atan2(uy, ux), spread: 1.3 });
        if (victim) {
          bv.setPieceEyes(victim, 'dead');
          const vb = pcb(victim); if (vb) vb.animate([{ transform: 'none' }, { transform: `translate(${ux * 8}px,${uy * 8}px) scale(${1 + .22 * Math.abs(uy)},${1 + .22 * Math.abs(ux)}) scale(.86)`, offset: .3 }, { transform: 'translate(-2px,0) rotate(-3deg)' }, { transform: 'none' }], { duration: mate ? 420 : 200 });
        }
      }
      const r = ms - UNROLL;
      if (!mate && r < ROLLON) reach = HIT + (ENDA - HIT) * easeOut(r / ROLLON);
      else if (!mate) reach = ENDA;
      if (!mate && !flicked && r >= 20) { flicked = true; if (victim) bv.fly(victim, { kick: [ux, uy], power: 1.7 }); }   // flicked off by the roll
      const g = r - ROLLON;
      if (!mate && g >= 0 && g < GLIDE) {   // she glides down it, floating a little; the carpet rolls up behind her
        const t = g / GLIDE, e = t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2, d = L * e;
        at(el, fx + ux * d, fy + uy * d - 7 * Math.sin(Math.PI * t));
        tail = Math.max(S0 - 1, (d - 46) * U);
        if (Math.random() < .5) twinkles.push({ x: (fx + ux * (d - 30)) * U + (Math.random() - .5) * 14, y: (fy + uy * (d - 30)) * U + (Math.random() - .5) * 14, t: now });
      } else if (!mate && g >= GLIDE && !landed) {
        landed = true; at(el, tx, ty); el.style.zIndex = '';
        body.animate([{ transform: 'scale(1.1,.9)' }, { transform: 'scale(.97,1.03)', offset: .55 }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
      }
      const fs = UNROLL + ROLLON + GLIDE + (mate ? 260 : 0);
      if (ms > fs) fadeK = 1 - (ms - fs) / FADE;
    }
    for (let i = twinkles.length - 1; i >= 0; i--) if (now - twinkles[i].t > 420) twinkles.splice(i, 1);
    sparks.update(dt);
    draw(now);
  }, stop);
  let done = false;
  function stop() {
    if (done) return; done = true; c.stop(); low.remove(); top.remove();
    if (!flicked && !mate && victim && victim.isConnected) bv.drop(victim);
    body.getAnimations().forEach(a => a.cancel());
    el.style.transition = ''; el.style.zIndex = ''; bv.place(el, mate ? from : to);
  }
  return { stop, ms: T + STOP };
}

// ---------------------------------------------------------------- pawn capture: the slash
// The pawn crouches, then dashes at the piece; a steel crescent slashes through it as the pawn closes in: an impact
// frame (hit-stop, the board pops, a burst), sparks off the blade, and the piece is knocked off to the tray just
// before the pawn lands on its square. The pawn stays in front of the effects until it lands.
export function pawnSlash(bv, el, victim, from, to) {
  const [fx, fy] = bv.center(from), [tx, ty] = bv.center(to);
  const L = Math.hypot(tx - fx, ty - fy), ux = (tx - fx) / L, uy = (ty - fy) / L;
  const p = new Pix(bv.fxEl), WIND = 130, DASH = 170, HITAT = .5, AFTER = 640, T = WIND + DASH + AFTER;
  el.style.transition = 'none'; at(el, fx, fy); el.style.zIndex = '8';
  const body = pcb(el);
  body.animate([{ transform: 'none' }, { transform: `translate(${-ux * 6}px,${-uy * 6}px) scale(1.12,.86)`, offset: .8 }, { transform: `translate(${-ux * 5}px,${-uy * 5}px) scale(1.1,.88)` }], { duration: WIND, easing: 'ease-out' });
  let sl = null, hitF = null, hit = false, landed = false, prev = 0, zT = null;
  const c = clock(T, ms => {
    const now = performance.now(), dt = Math.min(.05, (ms - prev) / 1000); prev = ms;
    if (ms >= WIND && !landed) {
      const t = Math.min(1, (ms - WIND) / DASH), e = t * t;
      at(el, fx + (tx - fx) * e, fy + (ty - fy) * e);
      if (!sl) {   // the blade sweeps through the piece as the pawn sets off
        // the arc sweeps over the top and down the front (the side the pawn is heading), so centre it back toward
        // the pawn: its front edge then cuts through the piece
        const F = ux >= 0 ? 1 : -1, R = 20;   // about a quarter smaller than it was, so it stays pawn-sized
        sl = slash({ x: tx * U - F * R * .78, y: ty * U - 1, radius: R, width: 7, squash: .62, facing: F, sparks: 11 });
        body.getAnimations().forEach(a => a.cancel());
        body.style.transform = `scale(${1 + .14 * Math.abs(ux) - .06 * Math.abs(uy)},${1 + .14 * Math.abs(uy) - .06 * Math.abs(ux)})`;   // stretched along the dash
      }
      if (t >= HITAT && !hit) {
        hit = true;
        hitF = impactFrame(bv, p, tx * U, ty * U, { power: .56, dx: ux, dy: uy, cols: [hex('#ffffff'), ...STEEL.slice(1, 5)] });
        c.hold(60);
        if (victim) bv.fly(victim, { kick: [ux, uy], power: 1.35 });
      }
      if (t >= 1) {
        landed = true; at(el, tx, ty); body.style.transform = '';
        body.animate([{ transform: 'scale(1.16,.84)' }, { transform: 'scale(.95,1.05)', offset: .55 }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
        zT = setTimeout(() => { el.style.zIndex = ''; }, 260);
      }
    }
    if (sl) sl.update(dt);
    p.clear(); if (sl) sl.draw(p); if (hitF) drawImpact(p, hitF, now); p.flush();
  }, stop);
  let done = false;
  function stop() {
    if (done) return; done = true; c.stop(); clearTimeout(zT); p.remove();
    if (!hit && victim && victim.isConnected) bv.drop(victim);
    body.getAnimations().forEach(a => a.cancel()); body.style.transform = '';
    el.style.transition = ''; el.style.zIndex = ''; bv.place(el, to);
  }
  return { stop, ms: T + 60 };
}

// ---------------------------------------------------------------- knight capture: the horse kick
// The knight gallops up beside its target (bouncing), skids to a stop, turns its back on it,
// rears up and kicks it off the board with its hind legs: an impact frame, a puff of dust and the neigh. Then it
// turns round and hops into the empty square. The knight always kicks sideways, so it stops level with the target.
// The knight's art faces right, so its rear is on the left: to kick something on its right it faces left.
const DUST = ['#fff6e2', '#e9d3a8', '#c9a774', '#9a7444'].map(hex);
const KICKC = ['#ffffff', '#fff4d6', '#f3d28c', '#d9a24f', '#9a6a2c'].map(hex);
export function knightKick(bv, el, victim, from, to, { sound = false } = {}) {
  const [fx, fy] = bv.center(from), [tx, ty] = bv.center(to);
  const F = tx >= fx ? 1 : -1;                       // the side the target is on
  const sx = tx - F * 66, sy = ty;                   // where it stops: level with the target, its back to it
  const run = sign => `scale(${sign},1)`;            // facing: 1 = right (as drawn), -1 = left
  const go = F, back = -F;                           // faces the target while running, away from it to kick
  const p = new Pix(bv.fxEl), sparks = new Sparks();
  const APP = 420, TURN = 110, COCK = 150, KICK = 70, REC = 220, HOP = 300, T = APP + TURN + COCK + KICK + REC + HOP;
  el.style.transition = 'none'; at(el, fx, fy); el.style.zIndex = '8';
  const body = pcb(el); body.getAnimations().forEach(a => a.cancel());
  if (victim) bv.setPieceEyes(victim, 'nervous', [-F, 0]);
  let hitF = null, kicked = false, skid = false, landed = false, prev = 0;
  const pose = (face, rot = 0, ax = 1, ay = 1, dx = 0) => { body.style.transform = `translate(${dx}%,0) rotate(${rot}deg) scale(${face * ax},${ay})`; };
  const c = clock(T, ms => {
    const now = performance.now(), dt = Math.min(.05, (ms - prev) / 1000); prev = ms;
    let m = ms;
    if (m < APP) {   // the gallop: two big bounces, rocking forward and back
      const t = m / APP, e = t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2, b = Math.abs(Math.sin(Math.PI * 2 * t));
      at(el, fx + (sx - fx) * e, fy + (sy - fy) * e - 13 * b);
      pose(go, go * 9 * Math.sin(Math.PI * 4 * t), 1 + .06 * (1 - b), 1 - .06 * (1 - b));
      return draw(now, dt);
    }
    m -= APP;
    if (!skid) {   // skids to a stop in a puff of dust
      skid = true; at(el, sx, sy);
      sparks.burst((sx - F * 20) * U, (sy + 38) * U, 10, { speed: [30, 90], up: 40, life: [.25, .55], cols: DUST, dir: Math.atan2(-.4, -F), spread: .9 });
    }
    if (m < TURN) {   // turns its back: squashes through edge-on
      const t = m / TURN, face = t < .5 ? go * (1 - 2 * t) : back * (2 * t - 1);
      pose(Math.abs(face) < .08 ? .08 * Math.sign(face || 1) : face, 0, 1, 1 + .06 * Math.sin(Math.PI * t));
      return draw(now, dt);
    }
    m -= TURN;
    if (m < COCK) {   // winds up: rear down, head up, crouched
      const t = easeOut(m / COCK);
      pose(back, F * 10 * t, 1 + .04 * t, 1 - .08 * t, -F * 2 * t);
      return draw(now, dt);
    }
    m -= COCK;
    if (m < KICK) {   // the kick: rear flies up and back at the target
      const t = m / KICK;
      pose(back, F * (10 - 38 * t), 1 + .14 * t, 1 - .1 * t, F * 7 * t);
      if (t > .6 && !kicked) {
        kicked = true; c.hold(90);
        hitF = impactFrame(bv, p, (tx - F * 30) * U, (ty + 4) * U, { power: .95, dx: F, dy: -.2, cols: KICKC });
        sparks.burst((tx - F * 30) * U, (ty + 4) * U, 14, { speed: [70, 190], up: 50, life: [.2, .5], cols: [KICKC[0], KICKC[2], KICKC[3], DUST[2]], dir: F > 0 ? 0 : Math.PI, spread: 1.1 });
        if (victim) bv.fly(victim, { kick: [F, -.55], power: 2.1 });
        if (sound) play('neigh');
      }
      return draw(now, dt);
    }
    m -= KICK;
    if (m < REC) {   // comes back down with a little wobble
      const t = m / REC, k = outBackT(t, 1.6);
      pose(back, F * -28 * (1 - k), 1 + .1 * (1 - k), 1 - .08 * (1 - k), F * 7 * (1 - k));
      return draw(now, dt);
    }
    m -= REC;
    if (m < HOP) {   // turns to face the square and hops into it
      const t = m / HOP, e = easeOut(t);
      at(el, sx + (tx - sx) * e, sy - 26 * Math.sin(Math.PI * t));
      pose(t < .25 ? back * (1 - 8 * t) || go : go, go * -8 * Math.sin(Math.PI * t), 1, 1 + .05 * Math.sin(Math.PI * t));
    } else if (!landed) {
      landed = true; at(el, tx, ty); el.style.zIndex = ''; body.style.transform = '';
      body.animate([{ transform: 'scale(1.14,.86)' }, { transform: 'scale(.96,1.04)', offset: .55 }, { transform: 'none' }], { duration: 240, easing: 'ease-out' });
    }
    draw(now, dt);
  }, stop);
  function draw(now, dt) { sparks.update(dt); p.clear(); sparks.draw(p); if (hitF) drawImpact(p, hitF, now); p.flush(); }
  let done = false;
  function stop() {
    if (done) return; done = true; c.stop(); p.remove();
    if (!kicked && victim && victim.isConnected) bv.drop(victim);
    body.style.transform = '';
    el.style.transition = ''; el.style.zIndex = ''; bv.place(el, to);
  }
  return { stop, ms: T + 90 };
}

// ---------------------------------------------------------------- promotion: dither sparkles, then the new piece
// The pawn slides up to the last rank; dithered sparkles swirl in around it, faster and tighter, while it shivers and
// glows; then an impact frame, and the pawn becomes the new piece with a pop and a burst of glitter.
const PROMO = ['#ffffff', '#fff3b0', '#ffd23f', '#c9b6ff', '#8f78d8'].map(hex);
export function promote(bv, pawn, piece, from, to, { sound = false } = {}) {
  const [fx, fy] = bv.center(from), [tx, ty] = bv.center(to);
  const p = new Pix(bv.fxEl), sparks = new Sparks(), cx = tx * U, cy = (ty - 4) * U;
  const SLIDE = 240, SWIRL = 640, AFTER = 520, T = SLIDE + SWIRL + AFTER, N = 14;
  pawn.style.transition = 'none'; at(pawn, fx, fy); pawn.style.zIndex = '8';
  if (piece) { piece.style.opacity = '0'; }
  const body = pcb(pawn);
  let hitF = null, swapped = false, prev = 0;
  const c = clock(T, ms => {
    const now = performance.now(), dt = Math.min(.05, (ms - prev) / 1000); prev = ms;
    p.clear();
    if (ms < SLIDE) { const e = easeOut(ms / SLIDE); at(pawn, fx + (tx - fx) * e, fy + (ty - fy) * e); }
    else if (!swapped) {
      at(pawn, tx, ty);
      const t = (ms - SLIDE) / SWIRL;
      if (body) body.style.transform = `translate(${((Math.random() * 2 - 1) * 2.5 * t).toFixed(2)}%,${(-4 * t).toFixed(2)}%) scale(${1 + .08 * t},${1 + .08 * t})`;
      if (body) body.style.filter = `brightness(${1 + .7 * t})`;
      for (let i = 0; i < N; i++) {   // sparkles spiral in, faster and tighter
        const a = i / N * Math.PI * 2 + t * t * 14 + Math.sin(i * 3.1) * .4, r = (24 - 15 * t) * (1 + .18 * Math.sin(i * 1.7 + t * 9));
        const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * .82, sz = 1.2 + 1.6 * t + (i % 3 === 0 ? 1 : 0);
        sparkle(p, x, y, sz, PROMO[i % 2 ? 0 : 1], PROMO[i % 3 === 0 ? 4 : i % 3 === 1 ? 2 : 3]);
        if (t > .2) p.dot(x - Math.cos(a + .5) * 3, y - Math.sin(a + .5) * 3, PROMO[3], .55 * t);   // a dithered trail behind each
      }
      if (t >= 1) {
        swapped = true; c.hold(80);
        hitF = impactFrame(bv, p, cx, cy, { power: .85, dx: 0, dy: -1, cols: PROMO });
        sparks.burst(cx, cy, 22, { speed: [60, 170], up: 60, life: [.3, .7], cols: PROMO, spread: Math.PI });
        pawn.remove();
        if (piece) { piece.style.opacity = ''; const pb = pcb(piece); if (pb) pb.animate([{ transform: 'scale(1.4,.62)' }, { transform: 'scale(.86,1.16)', offset: .4 }, { transform: 'scale(1.05,.96)', offset: .7 }, { transform: 'none' }], { duration: 420, easing: 'ease-out' }); bv.setPieceEyes(piece, 'happy'); }
        if (sound) play('promote');
      }
    }
    sparks.update(dt); sparks.draw(p); if (hitF) drawImpact(p, hitF, now); p.flush();
  }, stop);
  let done = false;
  function stop() {
    if (done) return; done = true; c.stop(); p.remove(); pawn.remove();
    if (piece) piece.style.opacity = '';
  }
  return { stop, ms: T + 80 };
}
