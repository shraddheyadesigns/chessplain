// Pixel-art drawing for the board effects: a canvas on the 32-per-square art grid (256 x 256 for the whole board)
// that an effect redraws every frame, plus a jagged lightning bolt, a sword slash and sparks.
//
// The bolt, the slash and the spark physics are adapted from Sprite Fusion's VFX
// (https://www.spritefusion.com), ported to plain JavaScript, rescaled to the board, recoloured, and drawn without
// their separate light buffer (glow is dithered instead):
//   MIT License
//   Copyright (c) 2026 Hugo Duprez

export const ART = 256, U = ART / 800;   // art pixels on the board, and art pixels per board unit
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export const bayer = (x, y) => (BAYER[((y & 3) << 2) | (x & 3)] + .5) / 16;
export const rgb = (r, g, b, a = 255) => (((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255)) >>> 0;
export const hex = h => { const v = parseInt(h.replace('#', ''), 16); return rgb((v >> 16) & 255, (v >> 8) & 255, v & 255); };
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const outExpo = t => t >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp(t));
const outBack = (t, s = 1.7) => { const u = clamp(t) - 1; return 1 + (s + 1) * u * u * u + s * u * u; };
const rand = (a, b) => a + (b - a) * Math.random();
const TAU = Math.PI * 2;

// the canvas. `parent`/`before` say where it goes (under the pieces or over them); cls sets how it's laid out.
export class Pix {
  constructor(parent, before = null, cls = 'fxpix') {
    const cv = this.cv = document.createElement('canvas'); cv.width = ART; cv.height = ART; cv.className = cls;
    parent.insertBefore(cv, before);
    this.g = cv.getContext('2d'); this.img = this.g.createImageData(ART, ART); this.d = new Uint32Array(this.img.data.buffer);
  }
  clear() { this.d.fill(0); }
  flush() { this.g.putImageData(this.img, 0, 0); }
  remove() { this.cv.remove(); }
  set(x, y, c) { x = Math.floor(x); y = Math.floor(y); if (x >= 0 && y >= 0 && x < ART && y < ART) this.d[y * ART + x] = c; }
  // a pixel that's on for a share `a` of the dither pattern
  dot(x, y, c, a = 1) { const px = Math.floor(x), py = Math.floor(y); if (a >= 1 || a > bayer(px, py)) this.set(px, py, c); }
  disc(cx, cy, r, c, a = 1) {
    if (r <= .5) return this.dot(cx, cy, c, a);
    const r2 = r * r;
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
      const dy = y + .5 - cy;
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) { const dx = x + .5 - cx; if (dx * dx + dy * dy <= r2) this.dot(x, y, c, a); }
    }
  }
  ring(cx, cy, r, thick, c, a = 1) {
    const ro = r + thick / 2, ri = Math.max(0, r - thick / 2), ro2 = ro * ro, ri2 = ri * ri;
    for (let y = Math.floor(cy - ro); y <= Math.ceil(cy + ro); y++) {
      const dy = y + .5 - cy;
      for (let x = Math.floor(cx - ro); x <= Math.ceil(cx + ro); x++) { const dx = x + .5 - cx, d2 = dx * dx + dy * dy; if (d2 <= ro2 && d2 >= ri2) this.dot(x, y, c, a); }
    }
  }
  line(x0, y0, x1, y1, c) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (let n = 0; n < 2048; n++) {
      this.set(x0, y0, c);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }
}

// ---------------------------------------------------------------- lightning
// yellow, from a white-hot core out to a deep amber edge
export const VOLT = ['#ffffff', '#fffbe0', '#ffe55c', '#ffc61a', '#ffa800', '#d67a00', '#8c4700'].map(hex);

// a jagged bolt from (x0, y0) to (x1, y1), in art pixels: split each stroke in two and push the middle sideways,
// again and again (less each time), with side forks that branch off and split the same way.
export function bolt(x0, y0, x1, y1, jag = .32, forks = .35, w = 1, depth = 0) {
  const out = { paths: [] }, L = Math.hypot(x1 - x0, y1 - y0);
  let pts = [[x0, y0], [x1, y1]], off = L * jag;
  while (pts.length < 2 + L / 3) {
    const nxt = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1], l = Math.hypot(bx - ax, by - ay) || 1, o = rand(-off, off);
      nxt.push([(ax + bx) / 2 + (-(by - ay) / l) * o, (ay + by) / 2 + ((bx - ax) / l) * o], [bx, by]);
    }
    pts = nxt; off *= .52;
  }
  out.paths.push({ pts, w });
  if (depth < 2)
    for (let i = 2; i < pts.length - 3; i++)
      if (Math.random() < forks / (1 + depth) / Math.max(4, pts.length / 6)) {
        const [ax, ay] = pts[i], [bx, by] = pts[Math.min(pts.length - 1, i + 3)];
        const a = Math.atan2(by - ay, bx - ax) + (Math.random() < .5 ? -1 : 1) * rand(.35, .9), l = (L - (i / pts.length) * L) * rand(.25, .55);
        out.paths.push(...bolt(ax, ay, ax + Math.cos(a) * l, ay + Math.sin(a) * l, jag * 1.1, forks, w * .55, depth + 1).paths);
      }
  return out;
}
// draw a bolt at brightness k (0..1): a dithered amber glow, a dark-amber edge, a yellow body and a white core
export function strokeBolt(p, b, k, V = VOLT, s = 1) {
  for (const pass of [0, 1, 2, 3])
    for (const path of b.paths) {
      const trunk = path.w >= 1;
      if (!trunk && (k < .5 || (pass === 3 && path.w < .5))) continue;
      for (let i = 0; i < path.pts.length - 1; i++) {
        const [ax, ay] = path.pts[i], [bx, by] = path.pts[i + 1], l = Math.max(1, Math.hypot(bx - ax, by - ay));
        for (let d = 0; d <= l; d += .5) {
          const x = ax + (bx - ax) * d / l, y = ay + (by - ay) * d / l;
          if (pass === 0) { if (trunk && (d === 0 || d % 2 === 0)) p.disc(x, y, 4.2 * s, V[4], .32 * k); }
          else if (pass === 1) p.disc(x, y, (trunk ? (k > .6 ? 2.1 : 1.6) : 1.1) * s, V[5]);
          else if (pass === 2) p.disc(x, y, (trunk ? (k > .6 ? 1.3 : .8) : .5) * s, trunk ? V[2] : V[3]);
          else if (trunk && k > .3) p.set(x, y, V[0]);
        }
      }
    }
}
// a thin, fading bolt (side crackles, the starburst)
export function drawBolt(p, b, k = 1, V = VOLT) {
  for (const path of b.paths) {
    const thick = path.w >= 1;
    for (let i = 0; i < path.pts.length - 1; i++) {
      const [ax, ay] = path.pts[i], [bx, by] = path.pts[i + 1], l = Math.max(1, Math.hypot(bx - ax, by - ay));
      for (let d = 0; d <= l; d += .5) {
        const x = ax + (bx - ax) * d / l, y = ay + (by - ay) * d / l;
        if (k > .45 && thick) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) p.dot(x + dx * 1.5, y + dy * 1.5, V[4], (k - .45) * 1.6);
        if (k > .25 && (thick || path.w > .4)) for (const [dx, dy] of [[1, 0], [0, 1]]) p.dot(x + dx, y + dy, V[2]);
        p.set(x, y, thick && k > .3 ? V[0] : V[2]);
      }
    }
  }
}

// ---------------------------------------------------------------- sparks
// streaks that fly out, slow down and fall; `cols` runs from hot (new) to cool (dying)
export class Sparks {
  constructor() { this.list = []; }
  spawn(x, y, vx, vy, life, cols) { this.list.push({ x, y, vx, vy, life, max: life, cols }); }
  burst(x, y, n, { speed = [60, 200], up = 0, life = [.15, .45], cols, dir = null, spread = Math.PI } = {}) {
    for (let i = 0; i < n; i++) {
      const a = (dir == null ? rand(0, TAU) : dir + rand(-spread, spread)), sp = rand(speed[0], speed[1]);
      this.spawn(x, y, Math.cos(a) * sp, Math.sin(a) * sp - up, rand(life[0], life[1]), cols);
    }
  }
  update(dt) {
    const L = this.list;
    for (let i = L.length - 1; i >= 0; i--) {
      const q = L[i];
      if ((q.life -= dt) <= 0) { L.splice(i, 1); continue; }
      q.vy += 380 * dt; q.vx -= q.vx * 2.4 * dt; q.vy -= q.vy * 2.4 * dt;
      q.x += q.vx * dt; q.y += q.vy * dt;
    }
  }
  draw(p) {
    for (const q of this.list) {
      const k = q.life / q.max, C = q.cols, sp = Math.hypot(q.vx, q.vy) || 1, ux = q.vx / sp, uy = q.vy / sp, len = Math.min(5, 1 + sp * .012);
      const head = k > .6 ? C[0] : k > .3 ? C[1] : C[2];
      p.line(q.x - ux * len, q.y - uy * len, q.x - ux * len * .4, q.y - uy * len * .4, k > .5 ? head : C[C.length - 1]);
      p.line(q.x - ux * len * .45, q.y - uy * len * .45, q.x, q.y, head);
    }
  }
}
export const HOT = ['#fff3a6', '#ffe26b', '#ff8a2a', '#f2561d'].map(hex);

// ---------------------------------------------------------------- the sword slash
// A crescent swipe drawn along a squashed, tilted ellipse: it sweeps fast (head), holds, then its tail catches up
// and it thins out. A thinner echo follows a moment behind, a glint sparkles at the tip and sparks fly off the end.
// Sizes in art pixels, times in seconds.
export const STEEL = ['#ffffff', '#e8f1ff', '#b8c9e8', '#62c8f4', '#3a8bd8', '#2c58aa', '#212f6b'].map(hex);
const WHITE = hex('#ffffff');
const onArc = (cx, cy, R, sy, rot, a) => { const lx = Math.cos(a) * R, ly = Math.sin(a) * R * sy, c = Math.cos(rot), s = Math.sin(rot); return [cx + lx * c - ly * s, cy + lx * s + ly * c]; };
export function slash({ x, y, radius = 20, width = 7, squash = .6, tilt = -.38, from = -2.55, to = .95, facing = 1, sweep = .06, hold = .06, trail = .24, sparks = 10, ramp = STEEL, onLand = null } = {}) {
  const F = facing, ang = a => F < 0 ? Math.PI - a : a;
  const A = { cx: x, cy: y, R: radius, sy: squash, rot: tilt * F, a0: ang(from), a1: ang(to), W: width, t0: 0, sweep, hold, trail, ramp };
  const E = { ...A, R: radius * 33 / 42, W: radius * 4.5 / 42, a0: ang(from + (to - from) * .1), a1: ang(to - (to - from) * (.15 / 3.5)), t0: .017, hold: hold * .5, trail: trail * 5 / 6, ramp: ramp.slice(1) };
  const end = slashEnd(A), ps = new Sparks(), motes = [];
  let t = 0, landed = false;
  return {
    update(dt) {
      t += dt;
      if (!landed && t >= A.sweep) {
        landed = true;
        ps.burst(end.x, end.y, sparks, { speed: [90, 240], life: [.12, .35], cols: HOT, dir: Math.atan2(end.dy, end.dx), spread: .5 });
        for (let i = 0; i < 12; i++) {   // shavings: little steel flecks thrown off the arc
          const a = A.a0 + (A.a1 - A.a0) * rand(.3, 1), [px, py] = onArc(A.cx, A.cy, A.R, A.sy, A.rot, a), ox = px - A.cx, oy = py - A.cy, l = Math.hypot(ox, oy) || 1, sp = rand(30, 90);
          motes.push({ x: px, y: py, vx: ox / l * sp, vy: oy / l * sp - 10, life: rand(.25, .5), max: .5, c: ramp[2 + (Math.random() < .5 ? 0 : 1)] });
        }
        onLand && onLand(end);
      }
      ps.update(dt);
      for (let i = motes.length - 1; i >= 0; i--) { const m = motes[i]; if ((m.life -= dt) <= 0) { motes.splice(i, 1); continue; } m.vx -= m.vx * .6 * dt; m.vy -= m.vy * .6 * dt; m.x += m.vx * dt; m.y += m.vy * dt; }
    },
    draw(p) {
      drawSlash(p, E, t); drawSlash(p, A, t);
      const g = t - A.t0 - A.sweep * .6;   // the glint at the tip
      if (g > 0 && g < .22) sparkle(p, end.x, end.y, 6 * outBack(Math.min(1, g / .05)) * (1 - g / .22), ramp[1], ramp[3]);
      ps.draw(p);
      for (const m of motes) { const k = m.life / m.max; p.dot(m.x, m.y, m.c, k / .35); }
    },
    done: () => t > .5 && ps.list.length === 0 && motes.length === 0,
  };
}
function crescent(p, cx, cy, R, sy, rot, ta, L, W, ramp, age) {
  if (Math.abs(L) < .02 || W < .3) return;
  const dir = Math.sign(L), span = Math.abs(L), c = Math.cos(rot), s = Math.sin(rot), n = ramp.length, B = Math.ceil(R + 2);
  for (let py = Math.floor(cy - B); py <= Math.ceil(cy + B); py++)
    for (let px = Math.floor(cx - B); px <= Math.ceil(cx + B); px++) {
      const dx = px + .5 - cx, dy = py + .5 - cy;
      const lx = dx * c + dy * s, ly = (-dx * s + dy * c) / sy, r = Math.hypot(lx, ly);
      if (r > R + .5 || r < R - W - 1) continue;
      let u = (dir * (Math.atan2(ly, lx) - ta)) % TAU;
      if (u < 0) u += TAU;
      if (u > span) continue;
      const v = u / span, w = W * Math.pow(Math.sin(Math.PI * Math.pow(v, 2.2)), .6);
      if (w < .35) continue;
      const q = (R - r) / w;
      if (q < 0 || q > 1) continue;
      const f = Math.min(1, v / .4);
      if (f < 1 && f <= bayer(px, py)) continue;
      const ci = q < .22 && age < .5 ? 0 : Math.round(q * (n - 1) * .75 + age * 2.4 - v * .8 + .4);
      p.set(px, py, ramp[Math.max(0, Math.min(n - 1, ci))]);
    }
}
function drawSlash(p, s, t) {
  const u = t - s.t0;
  if (u < 0) return;
  const head = outExpo(u / s.sweep), tail = smooth(s.sweep + s.hold, s.sweep + s.hold + s.trail, u), span = s.a1 - s.a0;
  const age = clamp(u / (s.sweep + s.hold + s.trail));
  if (tail < 1) crescent(p, s.cx, s.cy, s.R, s.sy, s.rot, s.a0 + span * tail, span * (head - tail), s.W * (1 - tail * .55), s.ramp, age);
  const th = .7 * (1 - clamp((u - s.sweep - s.hold) / (s.trail + .2)));
  if (tail > .02 && th > 0)
    for (let k = 0; k <= tail; k += .6 / (Math.abs(span) * s.R)) {
      const [x, y] = onArc(s.cx, s.cy, s.R - .5, s.sy, s.rot, s.a0 + span * k);
      p.dot(x, y, s.ramp[s.ramp.length - 2], th * (.4 + .6 * k));
    }
}
function slashEnd(s) {
  const [x, y] = onArc(s.cx, s.cy, s.R - s.W * .3, s.sy, s.rot, s.a1), [x2, y2] = onArc(s.cx, s.cy, s.R - s.W * .3, s.sy, s.rot, s.a1 + Math.sign(s.a1 - s.a0) * .05);
  const l = Math.hypot(x2 - x, y2 - y) || 1;
  return { x, y, dx: (x2 - x) / l, dy: (y2 - y) / l };
}
export function sparkle(p, x, y, arm, c, tip) {
  const px = Math.round(x), py = Math.round(y), n = Math.round(arm);
  if (n < 1) return;
  for (let d = 1; d <= n; d++) { const cc = d > n * .6 ? tip : c; p.set(px + d, py, cc); p.set(px - d, py, cc); p.set(px, py + d, cc); p.set(px, py - d, cc); }
  if (n >= 3) for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) p.set(px + dx, py + dy, c);
  p.set(px, py, WHITE);
}
