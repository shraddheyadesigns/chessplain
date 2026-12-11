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
const ART = {};
function trainArt(col) {
  if (ART[col]) return ART[col];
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
  return (ART[col] = { side, top });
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
  const clip = document.createElement('div'); clip.className = 'fxclip';
  const x0 = Math.min(ax, bx), y0 = Math.min(ay, by);
  Object.assign(clip.style, { left: x0 * 12.5 + '%', top: y0 * 12.5 + '%', width: (horiz ? n : 1) * 12.5 + '%', height: (horiz ? 1 : n) * 12.5 + '%' });
  const tr = document.createElement('div'); tr.className = 'fxtrain';
  tr.style.backgroundImage = `url(${horiz ? art.side : art.top})`;
  if (horiz) Object.assign(tr.style, { width: LEN / n * 100 + '%', height: TH * 100 + '%', top: '15%' });
  else Object.assign(tr.style, { height: LEN / n * 100 + '%', width: TH * 100 + '%', left: (1 - TH) / 2 * 100 + '%' });
  tr.style.transform = horiz ? (dir < 0 ? 'scaleX(-1)' : '') : (dir > 0 ? 'scaleY(-1)' : '');
  clip.appendChild(tr);
  // u = where the nose is, in squares from the rook's end of the clip; the train's left/top edge follows from it
  const place = u => { const off = (dir > 0 ? u - LEN : n - u) / n * 100; if (horiz) tr.style.left = off + '%'; else tr.style.top = off + '%'; };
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

// ---------------------------------------------------------------- check: yellow lightning, in dither
// First a bolt falls out of the sky (from above the board) onto the king, then the same lightning arcs from the
// checking piece to him. Each bolt is a few long, gently bent strokes, not a zigzag, drawn on the 32-per-square
// art grid: a pale core, a solid yellow bolt and a dithered yellow glow that thins out.
const GRID = 256 / 800;
// a bolt from (x1, y1) to (x2, y2): `kinks` long strokes, each bowed a little, with small turns between them
function boltPath(x1, y1, x2, y2, kink) {
  const L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L, px = -uy, py = ux;
  const n = Math.max(2, Math.min(4, Math.round(L / 150))), side = Math.random() < .5 ? 1 : -1, pts = [[x1, y1]];
  for (let i = 1; i < n; i++) {
    const d = L * (i + (Math.random() - .5) * .3) / n, o = side * (i % 2 ? 1 : -1) * kink * (.55 + Math.random() * .45);
    pts.push([x1 + ux * d + px * o, y1 + uy * d + py * o]);
  }
  pts.push([x2, y2]);
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], l = Math.hypot(bx - ax, by - ay), qx = -(by - ay) / l, qy = (bx - ax) / l, bow = (Math.random() - .5) * 12;
    for (let j = 1; j <= 4; j++) { const t = j / 4, b = bow * Math.sin(Math.PI * t); out.push([ax + (bx - ax) * t + qx * b, ay + (by - ay) * t + qy * b]); }
  }
  return out;
}
// rasterise a bolt onto a canvas covering board rows top..bottom (board units; top may be above the board).
// w scales its thickness; above `fade` (board units) it dithers away into the sky.
function boltCanvas(bv, pts, top, bottom, w = 1, fade = null) {
  const G = 256, H = Math.round((bottom - top) * GRID);
  const cv = document.createElement('canvas'); cv.width = G; cv.height = H; cv.className = 'fxdither';
  Object.assign(cv.style, { top: top / 8 + '%', height: (bottom - top) / 8 + '%' });
  const g = cv.getContext('2d'), img = g.createImageData(G, H);
  const P = pts.map(([x, y]) => [x * GRID, (y - top) * GRID]), R = 9 * w, core = .9 * w, bolt = 2.3 * w;
  const segD = (x, y, [ax, ay], [bx, by]) => { const vx = bx - ax, vy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy))); return Math.hypot(x - ax - vx * t, y - ay - vy * t); };
  const xs = P.map(p => p[0]), ys = P.map(p => p[1]);
  const X0 = Math.max(0, Math.floor(Math.min(...xs) - R)), X1 = Math.min(G - 1, Math.ceil(Math.max(...xs) + R));
  const Y0 = Math.max(0, Math.floor(Math.min(...ys) - R)), Y1 = Math.min(H - 1, Math.ceil(Math.max(...ys) + R));
  const fy = fade == null ? -1 : (fade - top) * GRID;
  const put = (x, y, [r, gg, bb]) => { const i = (y * G + x) * 4; img.data[i] = r; img.data[i + 1] = gg; img.data[i + 2] = bb; img.data[i + 3] = 255; };
  for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
    const keep = fy > 0 && y < fy ? y / fy : 1;   // up in the sky the bolt breaks up into dither
    let d = 1e9; for (let i = 1; i < P.length; i++) d = Math.min(d, segD(x + .5, y + .5, P[i - 1], P[i]));
    const on = keep >= 1 || keep > thr(x, y);
    if (d <= core) { if (on) put(x, y, [255, 250, 214]); }                       // pale core
    else if (d <= bolt) { if (on) put(x, y, [255, 204, 31]); }                   // the bolt
    else if (d <= R) { const t = 1 - (d - bolt) / (R - bolt); if (t * t * .95 * keep > thr(x, y)) put(x, y, t > .55 ? [255, 214, 59] : [255, 190, 20]); }   // dithered glow
  }
  g.putImageData(img, 0, 0);
  bv.fxEl.appendChild(cv);
  return cv;
}
export function lightning(bv, from, king, delay = 0) {
  const [x1, y1] = bv.center(from), [x2, y2] = bv.center(king);
  const L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L;
  const ARC = 230;   // the arc follows the sky strike after this long
  // 1. from the sky onto the king (starting well above the board)
  const SKY = -420, sky = boltCanvas(bv, boltPath(x2 + (Math.random() - .5) * 90, SKY, x2, y2 - 30, 20), SKY, y2 + 20, 1.25, SKY + 300);
  // 2. the checking piece to the king
  const arc = boltCanvas(bv, boltPath(x1 + ux * 26, y1 + uy * 26, x2 - ux * 24, y2 - uy * 24, 15), 0, 800);
  // yellow dither sparks on the same grid around the king and where the arc leaves
  const svg = svgLayer(bv); const PX = 800 / 256 * 2, cells = new Set();
  const scatter = (cx, cy, r0, r1, count, at0) => {
    for (let i = 0; i < count; i++) {
      const t = Math.random() * Math.PI * 2, r = r0 + Math.random() * (r1 - r0);
      const gx = Math.round((cx + Math.cos(t) * r) / PX) * PX, gy = Math.round((cy + Math.sin(t) * r) / PX) * PX, key = gx + ',' + gy;
      if (cells.has(key)) continue; cells.add(key);
      const s = node('rect', { x: gx, y: gy, width: PX, height: PX, fill: Math.random() < .35 ? '#FFF6B8' : '#FFCC1F', opacity: 0 });
      svg.appendChild(s);
      s.animate([{ opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: 0, offset: .4 }, { opacity: 1, offset: .6 }, { opacity: 0 }], { duration: 520 + Math.random() * 380, delay: at0 + 60 + Math.random() * 480, easing: 'steps(5, end)', fill: 'backwards' });
    }
  };
  scatter(x2, y2, 32, 74, 34, delay); scatter(x1, y1, 26, 48, 10, delay + ARC);
  // strike, flicker, hold, fade (stepped, so it stays crisp)
  sky.animate([{ opacity: 0 }, { opacity: 1, offset: .05 }, { opacity: .15, offset: .1 }, { opacity: 1, offset: .15 }, { opacity: .4, offset: .3 }, { opacity: 1, offset: .36 }, { opacity: 1, offset: .55 }, { opacity: 0 }], { duration: 1100, delay, fill: 'both' });
  arc.animate([{ opacity: 0 }, { opacity: 1, offset: .06 }, { opacity: .2, offset: .12 }, { opacity: 1, offset: .18 }, { opacity: .45, offset: .3 }, { opacity: 1, offset: .36 }, { opacity: 1, offset: .7 }, { opacity: 0 }], { duration: 1350, delay: delay + ARC, fill: 'both' });
  const hit1 = setTimeout(() => impact(bv, x2, y2, { power: .9, dx: 0, dy: 1 }), delay + 20);            // the sky strike lands
  const hit2 = setTimeout(() => impact(bv, x2, y2, { power: .55, dx: ux, dy: uy }), delay + ARC + 20);   // and the arc
  const END = delay + ARC + 1400;
  const clean = () => { sky.remove(); arc.remove(); svg.remove(); };
  const t = setTimeout(clean, END);
  return { stop: () => { clearTimeout(t); clearTimeout(hit1); clearTimeout(hit2); clean(); }, ms: END };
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
