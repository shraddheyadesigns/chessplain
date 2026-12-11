// Board effects: the bishop's grappling hook, the rook's train, the check lightning and a pinned piece straining.
// Everything works in board units (a square is 100, the board 800) and cleans up after itself; each effect
// returns a stop() that snaps the board to its final state, so a new move never waits for an old animation.

const NS = 'http://www.w3.org/2000/svg';
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const lerp = (a, b, t) => a + (b - a) * t;
const easeIn = t => t * t * t, easeOut = t => 1 - (1 - t) ** 3, easeInOut = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
const pcb = el => el && el.querySelector('.pcb');
// put a piece's centre at board point (x, y) without the usual slide
const at = (el, x, y) => { el.style.transform = `translate(${(x - 50).toFixed(2)}%, ${(y - 50).toFixed(2)}%)`; };
function svgLayer(bv) {
  const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 800 800'); s.setAttribute('class', 'fxsvg');
  bv.fxEl.appendChild(s); return s;
}
const node = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
// a tiny clock: run step(ms) every frame until `dur`, then done()
function clock(dur, step, done) {
  let raf = 0, off = false; const t0 = performance.now();
  const tick = now => { if (off) return; const ms = Math.min(dur, now - t0); step(ms); if (ms < dur) raf = requestAnimationFrame(tick); else { off = true; done && done(); } };
  raf = requestAnimationFrame(tick);
  return () => { if (off) return; off = true; cancelAnimationFrame(raf); };
}

// ---------------------------------------------------------------- the train (red, ordered dither, pixel art)
// One art pixel = 1/32 of a square, like the checkmate dither. Side view for moves along a rank, top view along a file.
const PAL = { O: [92, 20, 20], D: [152, 32, 30], R: [229, 72, 60], L: [255, 168, 152], W: [255, 232, 226] };
const RAMP = ['W', 'L', 'R', 'D'];
function paint(w, h, colourAt) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d'), img = g.createImageData(w, h), inside = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) inside[y * w + x] = colourAt(x, y, 'in');
  const isIn = (x, y) => x >= 0 && y >= 0 && x < w && y < h && inside[y * w + x];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!isIn(x, y)) continue;
    const edge = !isIn(x - 1, y) || !isIn(x + 1, y) || !isIn(x, y - 1) || !isIn(x, y + 1);
    let c = edge ? 'O' : colourAt(x, y, 'c');
    if (typeof c === 'number') {   // a tone 0..1 along the ramp, dithered
      const p = Math.min(.999, Math.max(0, c)) * (RAMP.length - 1), i = Math.floor(p), thr = (BAYER[(y % 4) * 4 + (x % 4)] + .5) / 16;
      c = RAMP[Math.min(RAMP.length - 1, p - i > thr ? i + 1 : i)];
    }
    const k = (y * w + x) * 4, rgb = PAL[c]; img.data[k] = rgb[0]; img.data[k + 1] = rgb[1]; img.data[k + 2] = rgb[2]; img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0); return cv.toDataURL();
}
const SIDE = { w: 72, h: 24 }, TOP = { w: 24, h: 72 };
let ART = null;
function trainArt() {
  if (ART) return ART;
  // side view, nose to the right: a car (x 0..31), a coupler, the locomotive (x 34..71) with the bullet nose
  const side = paint(SIDE.w, SIDE.h, (x, y, mode) => {
    const wheels = [5, 26, 39, 62];
    if (y >= 20) { const hit = wheels.some(cx => (x - cx) ** 2 + (y - 20) ** 2 <= 10); return mode === 'in' ? hit : (wheels.some(cx => Math.abs(x - cx) <= 0 && y === 21) ? 'D' : 'O'); }
    const car = x <= 31, loco = x >= 34;
    if (!car && !loco) return mode === 'in' ? y >= 13 && y <= 16 : 'D';   // coupler
    let top = 4, bot = 19;
    if (car) { const cx = x < 2 ? 2 - x : x > 29 ? x - 29 : 0; top += cx; bot -= cx; }
    if (loco) {
      if (x < 36) { const c = 36 - x; top += c; bot -= c; }
      if (x > 50) top = 4 + 12 * ((x - 50) / 21) ** 1.7;
      if (x > 65) bot = 19 - (x - 65) * .55;
    }
    if (mode === 'in') return y >= top && y <= bot;
    if (loco && x > 52 && y <= top + 2.2 && y > top) return 'D';             // the dark windscreen line along the nose
    if (loco && x === 69 && y === Math.round(bot) - 3) return 'W';             // headlight
    if ([21, 24, 45, 48].includes(x) && y >= 7 && y <= 17) return 'O';        // door edges
    if (y >= 8 && y <= 12 && (car || x < 62 - (12 - y) * .8)) {               // the window band
      const win = (car ? x - 3 : x - 37);
      return win >= 0 && win % 5 < 3 && y >= 9 && y <= 11 && !(x >= 21 && x <= 24) && !(x >= 45 && x <= 48) ? 'O' : 'R';
    }
    if (y <= 6) return .22 + (6 - y) * .03;                                    // roof: lighter red
    if (y >= 18) return .85;                                                    // skirt
    return .42 + (y - 13) * .05 + (loco && x > 58 ? .06 : 0);                  // lower body: red, a little darker toward the bottom
  });
  // top view, nose up: locomotive (y 0..37), coupler, car (y 40..71); a rounded roof shaded like a cylinder
  const top = paint(TOP.w, TOP.h, (x, y, mode) => {
    const cx = 11.5;
    if (y === 38 || y === 39) return mode === 'in' ? Math.abs(x - cx) <= 2 : 'D';
    let hw = 9;
    if (y < 38) { if (y < 17) hw = 9 * Math.sqrt((y + 1.2) / 18); if (y > 35) hw = 9 - (y - 35) * 1.5; }
    else { if (y < 42) hw = 9 - (42 - y) * 1.5; if (y > 69) hw = 9 - (y - 69) * 1.5; }
    const d = Math.abs(x + .5 - cx - .5) / hw;
    if (mode === 'in') return d <= 1;
    if (y < 38 && y >= 6 && y <= 10) return 'O';                               // windscreen across the nose
    if (y < 38 && y >= 22 && y <= 26 && Math.abs(x - cx) <= 3) return y === 24 ? 'O' : 'D';   // pantograph
    if (y >= 40 && (y - 44) % 9 === 0 && Math.abs(x - cx) <= 2) return 'D';   // roof vents
    if (Math.abs(x - cx) <= .5 && (y < 6 || y > 10)) return 'R';               // the red stripe down the middle
    return .3 + d ** 1.5 * .62;
  });
  return (ART = { side, top });
}

// ---------------------------------------------------------------- rook capture: sink, train, pop up
// The rook squishes into the ground, a train runs from its square to the target (only that stretch, clipped)
// and flattens the piece there, then the rook pops up on the target square.
export function rookTrain(bv, el, victim, from, to) {
  const art = trainArt();
  const [ax, ay] = bv.xy(from), [bx, by] = bv.xy(to), horiz = ay === by;
  const dir = horiz ? Math.sign(bx - ax) : Math.sign(by - ay), n = Math.abs(horiz ? bx - ax : by - ay) + 1;
  const LEN = 2.25, THICK = .75;
  // the clip: just the squares from the rook to the target
  const clip = document.createElement('div'); clip.className = 'fxclip';
  const x0 = Math.min(ax, bx), y0 = Math.min(ay, by);
  Object.assign(clip.style, { left: x0 * 12.5 + '%', top: y0 * 12.5 + '%', width: (horiz ? n : 1) * 12.5 + '%', height: (horiz ? 1 : n) * 12.5 + '%' });
  const tr = document.createElement('div'); tr.className = 'fxtrain';
  tr.style.backgroundImage = `url(${horiz ? art.side : art.top})`;
  // sizes in % of the clip box
  if (horiz) Object.assign(tr.style, { width: LEN / n * 100 + '%', height: THICK * 100 + '%', top: '15%' });
  else Object.assign(tr.style, { height: LEN / n * 100 + '%', width: THICK * 100 + '%', left: (1 - THICK) / 2 * 100 + '%' });
  // the art faces right (side) / up (top): flip it for the other way
  const flip = horiz ? (dir < 0 ? 'scaleX(-1)' : '') : (dir > 0 ? 'scaleY(-1)' : '');
  clip.appendChild(tr);
  // u = where the train's nose is, in squares from the rook's end of the clip
  // the train's left/top edge, from the clip's left/top (the rook sits at the far end when it moves left/up)
  const place = u => {
    const off = (dir > 0 ? u - LEN : n - u) / n * 100;
    if (horiz) tr.style.left = off + '%'; else tr.style.top = off + '%';
    tr.style.transform = flip;
  };
  const u0 = .55, u1 = n + LEN, hitU = n - .5, dist = u1 - u0;
  const SINK = 230, RUN = Math.max(520, dist / 9.5 * 1000), POP = 380;
  // 1. the rook squishes down into its square
  const [fx, fy] = bv.center(from), [tx, ty] = bv.center(to);
  el.style.transition = 'none'; at(el, fx, fy);
  const body = pcb(el);
  body.animate([{ transform: 'none' }, { transform: 'scale(1.18,.78)', offset: .35 }, { transform: 'scale(1.35,.05)', opacity: 1 }], { duration: SINK, easing: 'ease-in', fill: 'forwards' });
  let hit = false, stopRun = null, popT = null;
  const flatten = () => {
    if (hit || !victim) return; hit = true;
    bv.squash(victim);
  };
  const t1 = setTimeout(() => {
    el.style.visibility = 'hidden';
    bv.fxEl.appendChild(clip); place(u0);
    // 2. the train
    stopRun = clock(RUN, ms => { const u = lerp(u0, u1, easeInOut(ms / RUN)); place(u); if (u >= hitU) flatten(); }, () => {
      clip.remove(); flatten();
      // 3. the rook pops back up on the target square
      at(el, tx, ty); el.style.visibility = '';
      body.getAnimations().forEach(a => a.cancel());   // drop the held squish before popping back up
      body.animate([{ transform: 'scale(1.35,.05)' }, { transform: 'scale(.86,1.18)', offset: .55 }, { transform: 'scale(1.06,.95)', offset: .8 }, { transform: 'none' }], { duration: POP, easing: 'ease-out' });
      popT = setTimeout(stop, POP);
    });
  }, SINK);
  let done = false;
  function stop() {
    if (done) return; done = true;
    clearTimeout(t1); clearTimeout(popT); stopRun && stopRun(); clip.remove();
    if (victim && victim.isConnected) victim.remove();
    body.getAnimations().forEach(a => a.cancel());
    el.style.visibility = ''; el.style.transition = ''; bv.place(el, to);
  }
  return { stop, ms: SINK + RUN + POP };
}

// ---------------------------------------------------------------- bishop capture: grappling hook
// The bishop fires an arrow at its target with a rope tied to itself, the arrow sticks, and the bishop
// zips along the rope onto the square, yanking the captured piece away.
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
  // the arrow's tip stops at the edge of the target piece
  const sx = fx + ux * 24, sy = fy + uy * 24, ex = tx - ux * 20, ey = ty - uy * 20;
  const AIM = 130, FLY = 260, HOLD = 110, ZIP = 300, LAND = 260, T = AIM + FLY + HOLD + ZIP + LAND;
  el.style.transition = 'none'; at(el, fx, fy);
  const body = pcb(el), vbody = pcb(victim);
  // a little crouch as it fires
  body.animate([{ transform: 'none' }, { transform: 'scale(1.08,.9)', offset: .5 }, { transform: 'none' }], { duration: AIM + 120, easing: 'ease-out' });
  let stuck = false, zipping = false, yanked = false;
  const stopClock = clock(T, ms => {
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
      body.getAnimations().forEach(a => a.cancel());
      body.animate([{ transform: 'scale(1.18,.82)' }, { transform: 'scale(.94,1.06)', offset: .55 }, { transform: 'none' }], { duration: LAND, easing: 'ease-out' });
    }
  }, stop);
  let done = false;
  function stop() {
    if (done) return; done = true; stopClock(); svg.remove();
    if (!yanked && victim && victim.isConnected) victim.remove();
    body.getAnimations().forEach(a => a.cancel());
    el.style.transition = ''; bv.place(el, to);
  }
  return { stop, ms: T };
}

// ---------------------------------------------------------------- check: a yellow lightning strike
export function lightning(bv, from, king, delay = 0) {
  const [x1, y1] = bv.center(from), [x2, y2] = bv.center(king);
  const L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L, px = -uy, py = ux;
  const a = 26, b = L - 24, n = Math.max(3, Math.round((b - a) / 46));
  const pts = [[x1 + ux * a, y1 + uy * a]];
  for (let i = 1; i < n; i++) { const d = a + (b - a) * i / n + (Math.random() - .5) * 14, o = (i % 2 ? 1 : -1) * (20 + Math.random() * 14); pts.push([x1 + ux * d + px * o, y1 + uy * d + py * o]); }
  pts.push([x1 + ux * b, y1 + uy * b]);
  const P = pts.map(p => p.map(v => v.toFixed(1)).join(',')).join(' ');
  const svg = svgLayer(bv); svg.classList.add('fxbolt');
  const g = node('g', { opacity: 0 });
  g.innerHTML = `<polyline points="${P}" fill="none" stroke="#FFE24A" stroke-opacity=".38" stroke-width="26" stroke-linecap="round" stroke-linejoin="round" filter="url(#fxGlow)"/>
    <polyline class="main" pathLength="100" points="${P}" fill="none" stroke="#FFCC1F" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>
    <polyline class="core" pathLength="100" points="${P}" fill="none" stroke="#FFF9D6" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`;
  svg.innerHTML = '<defs><filter id="fxGlow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="7"/></filter></defs>';
  svg.appendChild(g);
  // yellow dither sparks: little square pixels on a grid around the king and where the bolt leaves
  const sparks = node('g', {}); svg.appendChild(sparks);
  const PX = 7, cells = new Set();
  const scatter = (cx, cy, r0, r1, count) => {
    for (let i = 0; i < count; i++) {
      const t = Math.random() * Math.PI * 2, r = r0 + Math.random() * (r1 - r0);
      const gx = Math.round((cx + Math.cos(t) * r) / PX) * PX, gy = Math.round((cy + Math.sin(t) * r) / PX) * PX, k = gx + ',' + gy;
      if (cells.has(k)) continue; cells.add(k);
      const s = node('rect', { x: gx - PX / 2, y: gy - PX / 2, width: PX, height: PX, fill: Math.random() < .35 ? '#FFF6B8' : '#FFCC1F', opacity: 0 });
      sparks.appendChild(s);
      s.animate([{ opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: 0, offset: .4 }, { opacity: 1, offset: .6 }, { opacity: 0 }], { duration: 520 + Math.random() * 380, delay: delay + 90 + Math.random() * 520, easing: 'steps(5, end)', fill: 'backwards' });
    }
  };
  scatter(x2, y2, 32, 70, 30); scatter(x1, y1, 26, 48, 10);
  const main = g.querySelectorAll('.main,.core');
  main.forEach(m => { m.style.strokeDasharray = '100'; m.animate([{ strokeDashoffset: 100 }, { strokeDashoffset: 0 }], { duration: 120, delay, easing: 'ease-out', fill: 'backwards' }); });
  // strike, flicker, hold, fade
  g.animate([{ opacity: 0 }, { opacity: 1, offset: .06 }, { opacity: .25, offset: .12 }, { opacity: 1, offset: .18 }, { opacity: .5, offset: .3 }, { opacity: 1, offset: .36 }, { opacity: 1, offset: .7 }, { opacity: 0 }], { duration: 1500, delay, fill: 'forwards' });
  const t = setTimeout(() => svg.remove(), delay + 1600);
  return { stop: () => { clearTimeout(t); svg.remove(); }, ms: delay + 1600 };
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
