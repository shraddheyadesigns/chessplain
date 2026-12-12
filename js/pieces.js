// Shady's flat piece shapes. The shine strokes are the eyes: calm = two little slanted
// shine marks, and when something happens to the piece they open into eyes.
const SHAPES = {
  p: { w: 49, h: 49, H: 50, eye: [0.62, 0.36], d: ['M24.5 0a24.5 24.5 0 1 0 0 49a24.5 24.5 0 1 0 0-49z'] },
  b: { w: 49, h: 63, H: 70, eye: [0.62, 0.52], d: ['M19.6309 2C22.3917 -0.711806 26.5745 -0.654623 29.29 2.10254C37.3801 10.3167 49 26.9459 49 37.9717C48.9997 51.5024 38.0308 62.4717 24.5 62.4717C10.9692 62.4717 0.000259261 51.5024 0 37.9717C0 34.5848 1.035 30.7009 2.71108 26.7022C3.49903 24.8224 5.93043 24.4288 7.3768 25.8649L10.709 29.1737C11.6889 30.1467 13.2721 30.1409 14.2449 29.1608C15.2175 28.181 15.2117 26.5982 14.232 25.6255L8.62262 20.0561C7.64462 19.085 7.44955 17.5696 8.18873 16.4064C11.76 10.7866 15.9597 5.60612 19.6309 2Z'] },
  n: { w: 54, h: 60, H: 67, eye: [0.775, 0.45], one: true, slash: [[0.49, 0.64], [0.77, 0.95]], d: ['M46.3943 0C44.3223 1.08491e-06 42.2819 0.13745 40.2817 0.404049C38.9244 0.584944 38.1456 2.00472 38.6479 3.27847C39.0881 4.39465 38.5466 5.65703 37.4345 6.10738L33.982 7.50547C32.5349 8.09147 30.8876 7.38501 30.3147 5.9327C29.7427 4.48267 28.095 3.76797 26.6876 4.43807C23.8728 5.77825 21.2127 7.3969 18.7416 9.25843C17.6998 10.0432 17.6308 11.5601 18.547 12.4884C19.4048 13.3577 19.4047 14.7551 18.5468 15.6243L15.4875 18.7235C14.6337 19.5885 13.2374 19.5884 12.3837 18.7233C11.4739 17.8015 9.96226 17.8689 9.19394 18.9115C7.03094 21.8468 5.19855 25.0466 3.75247 28.4544C3.31698 29.4807 3.89696 30.6386 4.96591 30.9553C5.97922 31.2554 6.56055 32.3169 6.26777 33.3323L4.85489 38.2326C4.5793 39.1885 3.57796 39.737 2.62411 39.4546C1.59511 39.1499 0.549111 39.8148 0.456683 40.8839C0.156024 44.3618 1.14539e-06 50.0501 0 52.2949C0 56.5503 3.40518 60 7.60566 60H42.3483C44.0986 60 45.0045 57.9107 43.8082 56.633L27.9768 39.725C27.4842 39.1989 27.5097 38.3736 28.0339 37.879C28.5643 37.3784 29.4015 37.4081 29.8952 37.945L37.1522 45.8371L42.3278 51.4656C44.2257 53.5297 47.0736 54.9746 49.5168 53.5986C52.1908 52.0926 54 49.2017 54 45.8824V7.70508C54 3.44969 50.5948 0 46.3943 0Z'] },
  r: { w: 60, h: 56, H: 60, eye: [0.64, 0.42], d: ['M14.5055 6.16238C14.5055 7.09645 15.2627 7.85366 16.1968 7.85366H21.056C21.99 7.85366 22.7473 7.09645 22.7473 6.16238V3.38256C22.7473 1.51443 24.2617 0 26.1298 0H33.5405C35.4086 0 36.9231 1.51442 36.9231 3.38256V6.16238C36.9231 7.09645 37.6803 7.85366 38.6144 7.85366H43.4736C44.4076 7.85366 45.1648 7.09645 45.1648 6.16238V3.38256C45.1648 1.51443 46.6793 0 48.5474 0H57.033C58.6716 9.01958e-07 60 1.37591 60 3.07317V16.0488L56.044 20.1463V49.2349C56.044 52.9711 53.0151 56 49.2788 56H10.7212C6.9849 56 3.95604 52.9711 3.95604 49.2349V20.1463L0 16.0488V3.07317C2.12399e-07 1.37591 1.32839 2.61238e-08 2.96703 0H11.1229C12.9911 0 14.5055 1.51442 14.5055 3.38256V6.16238Z'] },
  q: { w: 70, h: 64, H: 64, eye: [0.62, 0.55], d: ['M0.233929 19.6425C-1.05012 15.9029 3.22585 12.7214 6.43873 15.0258L16.365 22.1454C18.5225 23.6928 21.5602 22.7865 22.517 20.3099L28.6922 4.32701C30.9213 -1.4423 39.0842 -1.4423 41.3132 4.32701L47.4884 20.3099C48.4453 22.7865 51.483 23.6928 53.6405 22.1454L63.5668 15.0258C66.7796 12.7214 71.0556 15.9029 69.7716 19.6425L56.1902 59.1953C55.2518 61.9282 52.6812 63.7634 49.7917 63.7634H20.2138C17.3243 63.7634 14.7537 61.9282 13.8153 59.1953L0.233929 19.6425Z'] },
  k: { w: 85, h: 73, H: 74, eye: [0.60, 0.63], d: ['M11.4095 52.0439C5.76795 42.534 11.0194 30.2849 21.7973 27.8143C26.6695 26.6975 31.7848 27.8755 35.6778 31.0108L41.0521 35.339C41.6713 35.8378 42.5544 35.8378 43.1737 35.339L48.548 31.0108C52.441 27.8755 57.5563 26.6975 62.4285 27.8143C73.2064 30.2849 78.4579 42.5339 72.8163 52.0439L63.4964 67.7548C61.6685 70.836 58.3514 72.7251 54.7688 72.7251H29.457C25.8744 72.7251 22.5573 70.836 20.7294 67.7548L11.4095 52.0439Z', 'M42.1133 0C45.1955 0.000170057 47.6942 2.49881 47.6943 5.58105V9.13281H51.2451C54.3275 9.13281 56.827 11.6316 56.8271 14.7139C56.8271 17.7963 54.3275 20.2949 51.2451 20.2949H47.6943V23.8467C47.6943 26.929 45.1956 29.4285 42.1133 29.4287C39.0309 29.4287 36.5322 26.9291 36.5322 23.8467V20.2949H32.3027C29.2205 20.2947 26.7217 17.7962 26.7217 14.7139C26.7218 11.6317 29.2206 9.13304 32.3027 9.13281H36.5322V5.58105C36.5323 2.49871 39.0309 0 42.1133 0Z'] },
};
export const INK = '#0F0F0F', CREAM = '#FFFCF3', LINE = '#A47C4E';
const geo = {};
for (const [t, s] of Object.entries(SHAPES)) {
  const k = s.H / s.h, w = s.w * k;
  geo[t] = { k, tx: 50 - w / 2, ty: 50 - s.H / 2 + 4, w, H: s.H };
}
// ---- eyes: flat ink shapes, no eyeballs or pupils (Shady's bloub style).
// Calm = the two slanted shine strokes; a reaction morphs them into dots, pills or lines.
// grain: two tiny noise tiles (light specks for black pieces, brown specks for white ones)
export function grainTile(rgb, alphaMax, n = 64) {
  try {
    const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), im = g.createImageData(n, n);
    for (let i = 0; i < n * n; i++) { const a = Math.random() ** 2.2 * alphaMax; im.data[i * 4] = rgb[0]; im.data[i * 4 + 1] = rgb[1]; im.data[i * 4 + 2] = rgb[2]; im.data[i * 4 + 3] = a * 255; }
    g.putImageData(im, 0, 0); return c.toDataURL();
  } catch { return ''; }
}
export function defs() {
  const gl = grainTile([255, 236, 205], .7), gd = grainTile([120, 84, 40], .62), ge = grainTile([110, 76, 36], 1);
  let out = `<pattern id="grainL" patternUnits="userSpaceOnUse" width="22" height="22"><image href="${gl}" width="22" height="22"/></pattern>
  <pattern id="grainD" patternUnits="userSpaceOnUse" width="22" height="22"><image href="${gd}" width="22" height="22"/></pattern>
  <pattern id="grainE" patternUnits="userSpaceOnUse" width="16" height="16"><image href="${ge}" width="16" height="16"/></pattern>
  <filter id="softEdge" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="1.1"/></filter>
  <radialGradient id="shineB" cx=".16" cy=".16" r="1"><stop offset="0" stop-color="#E9C89B" stop-opacity=".42"/><stop offset=".38" stop-color="#9A774C" stop-opacity=".16"/><stop offset=".8" stop-color="#000" stop-opacity="0"/></radialGradient>
  <linearGradient id="shadeB" x1="0" y1="0" x2="0" y2="1"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></linearGradient>
  <linearGradient id="fillW" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".5" stop-color="#FFF7E8"/><stop offset="1" stop-color="#EFDDC0"/></linearGradient>
  <linearGradient id="shadeW" x1="0" y1="0" x2="0" y2="1"><stop offset=".5" stop-color="#8A6338" stop-opacity="0"/><stop offset="1" stop-color="#8A6338" stop-opacity=".26"/></linearGradient>
  <radialGradient id="baseSh"><stop offset="0" stop-color="#3C2A10" stop-opacity=".34"/><stop offset="1" stop-color="#3C2A10" stop-opacity="0"/></radialGradient>
  <pattern id="grainBot" patternUnits="userSpaceOnUse" width="60" height="60"><image href="${grainTile([40, 110, 190], .22)}" width="60" height="60"/></pattern>
  <linearGradient id="botCloud" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".5" stop-color="#F7FBFF"/><stop offset="1" stop-color="#B9DDF8"/></linearGradient>
 <linearGradient id="eyeW" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9A6A3C"/><stop offset="1" stop-color="#3A2413"/></linearGradient>
  <linearGradient id="eyeB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF9EC"/><stop offset="1" stop-color="#DDBF8E"/></linearGradient>
  <radialGradient id="silverHead" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".45" stop-color="#D5DAE1"/><stop offset="1" stop-color="#7F8896"/></radialGradient>
  <linearGradient id="silverBar" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8E97A4"/><stop offset=".45" stop-color="#F4F6F9"/><stop offset="1" stop-color="#9AA3AF"/></linearGradient>
  <linearGradient id="botEye" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5DB0F7"/><stop offset="1" stop-color="#1F4FB8"/></linearGradient>`;
  for (const [t, s] of Object.entries(SHAPES)) {
    const g = geo[t], tf = `translate(${g.tx.toFixed(2)} ${g.ty.toFixed(2)}) scale(${g.k.toFixed(4)})`;
    s.d.forEach((d, i) => { out += `<path id="pc-${t}${i}" d="${d}" transform="${tf}"/>`; });
    out += `<clipPath id="clip-${t}"><use href="#pc-${t}0"/></clipPath>`;
  }
  return `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${out}</defs></svg>`;
}
const STAR = 'M0-5.6C1.1-2 2-1.1 5.6 0C2 1.1 1.1 2 0 5.6C-1.1 2-2 1.1-5.6 0C-2-1.1-1.1-2 0-5.6Z';
// brows only show when scared (a touch of sadness): inner ends raised
const BROW = { '-1': 'M-4.4-8.2L3-10.9', '1': 'M-3-10.9L4.4-8.2', '0': 'M-3-10.9L4.4-8.2' };
const eyeSvg = (x, y, side, fill, knight) =>
  `<g class="eye" data-side="${side}" data-x="${x.toFixed(2)}" data-y="${y.toFixed(2)}" style="transform:translate(${x.toFixed(2)}px,${y.toFixed(2)}px)"><g class="eye-in"><ellipse class="sh" rx="1" ry="1" fill="${fill}"/><path class="star" d="${STAR}" fill="${fill}"/><path class="xx" d="M-3-3L3 3M3-3L-3 3" stroke="${fill}" stroke-width="2.9" stroke-linecap="round" fill="none"/><path class="brow" d="${BROW[side]}" stroke="${fill}" stroke-width="2" stroke-linecap="round" fill="none"/><path class="arc" d="${knight ? 'M-5.6 2.2A5.9 5.9 0 0 1 5.6 2.2' : 'M-5.2 2.1A5.4 5.4 0 0 1 5.2 2.1'}" stroke="${fill}" stroke-width="${knight ? 2.5 : 2.6}" stroke-linecap="round" fill="none"/></g></g>`;

export function pieceSvg(code) {
  const t = code.toLowerCase(), white = code !== t, s = SHAPES[t], g = geo[t];
  const all = f => s.d.map((_, i) => `<use href="#pc-${t}${i}" ${f}/>`).join('');
  const base = `<ellipse class="bsh" cx="50" cy="${(g.ty + g.H - .5).toFixed(1)}" rx="${(g.w * .5).toFixed(1)}" ry="4.2" fill="url(#baseSh)"/>`;
  const body = all(`fill="${white ? 'url(#fillW)' : INK}"`);
  const over = white
    // edge: a soft blurred rim inside the shape plus a speckled grain line, instead of one hard stroke
    ? all('fill="url(#shadeW)"') + all('fill="url(#grainD)" opacity=".62"')
      + `<g clip-path="url(#clip-${t})">${all(`fill="none" stroke="${LINE}" stroke-opacity=".5" stroke-width="${(5 / g.k).toFixed(2)}" filter="url(#softEdge)"`)}</g>`
      + all(`fill="none" stroke="url(#grainE)" stroke-width="${(2.6 / g.k).toFixed(2)}" stroke-linejoin="round"`)
      + all(`fill="none" stroke="${LINE}" stroke-opacity=".28" stroke-width="${(1.2 / g.k).toFixed(2)}" stroke-linejoin="round"`)
    : all('fill="url(#shineB)"') + all('fill="url(#shadeB)"') + all('fill="url(#grainL)" opacity=".7"');
  const ex = g.tx + s.eye[0] * g.w, ey = g.ty + s.eye[1] * g.H, ink = white ? 'url(#eyeW)' : 'url(#eyeB)';
  const eyes = s.one ? eyeSvg(ex, ey, 0, ink, true) : eyeSvg(ex - 5.6, ey + 0.6, -1, ink) + eyeSvg(ex + 5.2, ey - 0.6, 1, ink);
  let slash = '';
  if (s.slash) { const [[a, b], [c, d]] = s.slash; slash = `<line x1="${g.tx + a * g.w}" y1="${g.ty + b * g.H}" x2="${g.tx + c * g.w}" y2="${g.ty + d * g.H}" stroke="${white ? LINE : '#F6F3E8'}" stroke-opacity="${white ? .9 : .85}" stroke-width="2.3" stroke-linecap="round"/>`; }
  const drop = `<g transform="translate(${Math.min(88, g.tx + g.w).toFixed(1)} ${(g.ty + 8).toFixed(1)}) rotate(14) scale(1.75)"><path class="sweat" d="M0-6C2.6-2 3.8 .2 3.8 1.9a3.8 3.8 0 0 1-7.6 0C-3.8 .2-2.6-2 0-6z" fill="#7EC3F5" stroke="#2F78B7" stroke-width=".9"/></g>`;
  const spark = `<g transform="translate(${Math.min(84, g.tx + g.w * .8).toFixed(1)} ${Math.max(10, g.ty - 1).toFixed(1)})"><path class="spark" d="${STAR}" fill="#F7C531" stroke="#fff" stroke-width="1.1" stroke-linejoin="round"/></g>`;
  // the "!" that pops over a piece's head only while it jumps in fright (see .pc.scare in index.html)
  const yikes = `<g transform="translate(${Math.min(86, g.tx + g.w * .82).toFixed(1)} ${(g.ty - 3).toFixed(1)}) rotate(12)"><g class="yikes"><path d="M0-17V-8" stroke="#fff" stroke-width="8.6" stroke-linecap="round"/><circle cy="-1.4" r="4.5" fill="#fff"/><path d="M0-17V-8" stroke="#E5483C" stroke-width="5.2" stroke-linecap="round"/><circle cy="-1.4" r="2.8" fill="#E5483C"/></g></g>`;
  return `<svg viewBox="0 0 100 100" class="pc ${white ? 'w' : 'b'} t-${t}" data-state="calm">${base}<g class="pcb">${body}${slash}<g clip-path="url(#clip-${t})">${eyes}</g>${over}${drop}${spark}${yikes}</g></svg>`;
}

// per state: [left eye, right eye] as [w, h, rotate°, dx, dy] in board units (a square is 100)
const SHAPE = {
  calm:    [[2.8, 10.5, -25, 0, 0], [2.8, 10.5, -25, 0, 0]],               // the shine strokes
  nervous: [[10.2, 10.6, 0, -.9, 1.6], [10.2, 10.6, 0, .9, 1.6]],                // scared: big round dots, sad brows, sweat
  shocked: [[10, 10, 0, -.8, .8], [10, 10, 0, .8, .8]],
  worried: [[4.4, 9.8, -5, 0, -.8], [4.4, 9.8, -3, 0, -1]],                 // attentive: tall pills
  stuck:   [[4.2, 9.6, -13, -.4, -.4], [6.6, 3.8, 23, .4, .6]],             // confused: one pill, one squint
  darting: [[5.2, 10, -20, 0, .8], [4.2, 8.2, -24, 0, 0]],                  // curious: tilted pills, flicking
  curious: [[5.2, 10, -20, 0, .8], [4.2, 8.2, -24, 0, 0]],
  smug:    [[12.5, 12.5, 0, -.9, 0], [12.5, 12.5, 0, .9, 0]],                   // can capture: 4-point star eyes
  dead:    [[7.4, 7.4, 0, -1, .6], [7.4, 7.4, 0, 1, .6]],                          // XX
  happy:   [[6.6, 2.6, 14, 0, 0], [6.6, 2.6, -14, 0, 0]],
  sleepy:  [[6.4, 1.9, 4, 0, 1.4], [6.4, 1.9, -4, 0, 1.4]],
  strain:  [[6.8, 3.4, 18, -.3, .9], [6.8, 3.4, -18, .3, .9]],                // a pinned piece pulling: angry squint, brows down
  sad:     [[6.6, 3.6, -20, -.4, 2], [6.6, 3.6, 20, .4, 2]],                  // the losing side: droopy eyes, sad brows                    // dozing: flat lids
};
let onScared = null; export function onPieceScared(f) { onScared = f; }
// Paint the eye shapes for a state. look = [dx, dy] in squares. Looking left mirrors the face
// (except the knight, who always faces right), so eyes don't all stare to the right.
function paint(svg, state, look, reach) {
  const sh = SHAPE[state] || SHAPE.calm, knight = svg.classList.contains('t-n');
  const [lx, ly] = look || [0, 0], m = Math.hypot(lx, ly) || 1;
  const ox = lx / m * reach * Math.min(1, m), oy = ly / m * reach * Math.min(1, m);
  const mirror = !knight && lx < -0.12;
  const mode = state === 'smug' ? 'star' : state === 'dead' ? 'xx' : (knight && state === 'calm') || state === 'happy' ? 'arc' : 'sh';
  svg.querySelectorAll('.eye').forEach((e, i) => {
    const side = +e.dataset.side;
    let [w, h, r, dx, dy] = side === 0 ? sh[0] : sh[i];
    if (side === 0 && mode === 'sh') { const k = knight && (state === 'nervous' || state === 'shocked') ? .72 : 1.15; w *= k; h *= k; }
    let x = +e.dataset.x;
    if (mirror) { x = 100 - x; r = -r; dx = -dx; }
    const kx = knight ? Math.max(-1.2, Math.min(.5, ox)) : ox;   // the knight's eye sits near the edge of its face: don't let it look out of it
    e.style.transform = `translate(${(x + dx + kx).toFixed(2)}px,${(+e.dataset.y + dy + oy).toFixed(2)}px)`;
    const el = e.querySelector('.sh');
    el.style.transform = mode === 'sh' ? `rotate(${r}deg) scale(${w / 2},${h / 2})` : 'scale(.2)';
    el.style.opacity = mode === 'sh' ? 1 : 0;
    const st = e.querySelector('.star'), xx = e.querySelector('.xx'), arc = e.querySelector('.arc'), brow = e.querySelector('.brow');
    st.style.opacity = mode === 'star' ? 1 : 0; st.style.transform = mode === 'star' ? `scale(${w / 11.2})` : 'scale(.2)';
    xx.style.opacity = mode === 'xx' ? 1 : 0; xx.style.transform = mode === 'xx' ? `scale(${w / 6})` : 'scale(.2)';
    if (arc) { arc.style.opacity = mode === 'arc' ? 1 : 0; arc.style.transform = mode === 'arc' ? 'scale(1)' : 'scale(.3)'; }
    brow.style.transform = mirror !== (state === 'strain') ? 'scaleX(-1)' : '';   // flipped brows = angry
  });
}
export function setEyes(svg, state = 'calm', look = null) {
  if (!svg) return;
  if (svg.classList.contains('bot')) return setBot(svg, state, look);
  const prev = svg.dataset.state;
  svg._look = look;
  state = SHAPE[state] ? state : 'calm';
  svg.dataset.state = state;
  if (state === 'nervous' && prev !== 'nervous' && prev !== 'strain') {   // back from a strain isn't a new fright
    // newly scared: jump in place with a "!" first, then the usual shaking takes over
    svg.classList.remove('scare'); void svg.getBoundingClientRect(); svg.classList.add('scare');
    clearTimeout(svg._scareT); svg._scareT = setTimeout(() => svg.classList.remove('scare'), 1100);
    if (onScared) onScared(svg);
  }
  if (state !== 'nervous' && svg.classList.contains('scare')) { clearTimeout(svg._scareT); svg.classList.remove('scare'); }
  if (state === 'nervous' && !svg.style.getPropertyValue('--wd')) svg.style.setProperty('--wd', (-Math.random() * .6).toFixed(2) + 's');
  if (svg._dart) { clearInterval(svg._dart); svg._dart = null; }
  const eyes = [...svg.querySelectorAll('.eye-in')];
  if (!svg._delay) { svg._delay = (-Math.random() * 3).toFixed(2) + 's'; eyes.forEach(e => (e.style.animationDelay = svg._delay)); }
  // nowhere special to look: each piece keeps its own side (half face left, half right)
  if (!look && state !== 'dead') { svg._side = svg._side || (Math.random() < .5 ? -1 : 1); look = [svg._side * .6, 0]; }
  if (state === 'darting' && Array.isArray(look) && Array.isArray(look[0])) {
    let i = 0; paint(svg, state, look[0], 1.8);
    svg._dart = setInterval(() => { if (!svg.isConnected) { clearInterval(svg._dart); return; } i = 1 - i; paint(svg, state, look[i], 1.8); }, 900);
  } else paint(svg, state, Array.isArray(look) && Array.isArray(look[0]) ? look[0] : look, state === 'calm' || state === 'sleepy' ? 0 : 1.8);
}
// silver markers that sit on a square: a pushpin for a pinned piece, a little fork for a forking one
export const PIN_SVG = `<svg viewBox="0 0 24 24"><g transform="rotate(-28 12 12)"><path d="M12 13.5v9" stroke="#6E7783" stroke-width="1.6" stroke-linecap="round"/><path d="M12 13.5v8" stroke="url(#silverBar)" stroke-width="1" stroke-linecap="round"/><ellipse cx="12" cy="13.2" rx="4.4" ry="1.7" fill="url(#silverBar)" stroke="#6E7783" stroke-width=".8"/><path d="M9.6 12.6 9 6.8h6l-.6 5.8z" fill="url(#silverBar)" stroke="#6E7783" stroke-width=".8" stroke-linejoin="round"/><ellipse cx="12" cy="5.6" rx="5.4" ry="3.6" fill="url(#silverHead)" stroke="#6E7783" stroke-width=".8"/><ellipse cx="10.2" cy="4.6" rx="1.7" ry=".9" fill="#fff" opacity=".9"/></g></svg>`;
export const FORK_SVG = `<svg viewBox="0 0 24 24"><g transform="rotate(-24 12 12)" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.5v5M12 2.5v5M16 2.5v5M8 7.5c0 2.6 1.8 3.8 4 3.8s4-1.2 4-3.8M12 11.3v10.2" stroke="#6E7783" stroke-width="3.4"/><path d="M8 2.5v5M12 2.5v5M16 2.5v5M8 7.5c0 2.6 1.8 3.8 4 3.8s4-1.2 4-3.8M12 11.3v10.2" stroke="url(#silverBar)" stroke-width="1.8"/></g></svg>`;

// ---- the Why bot: Shady's cloud bloub, thinking
export const CLOUD = 'M91.76 0.33C93.06 3.31 94.09 6.47 94.78 9.65C95.47 12.82 95.86 16.12 95.92 19.37C95.98 22.62 95.71 25.93 95.13 29.13C94.56 32.33 93.65 35.53 92.46 38.55C91.27 41.57 89.75 44.53 87.99 47.26C86.23 49.99 84.17 52.6 81.91 54.93C79.65 57.27 77.12 59.42 74.45 61.27C71.77 63.12 68.87 64.74 65.89 66.03C62.91 67.32 59.74 68.34 56.56 69.02C53.38 69.7 49.48 68.96 46.83 70.13C44.18 71.31 42.86 74.23 40.67 76.06C38.47 77.9 36.12 79.62 33.66 81.14C31.2 82.65 28.59 84.02 25.92 85.17C23.25 86.32 20.46 87.3 17.64 88.05C14.81 88.81 11.9 89.36 8.99 89.69C6.08 90.03 3.11 90.15 0.19 90.05C-2.74 89.95 -5.69 89.63 -8.56 89.11C-11.43 88.59 -14.29 87.84 -17.04 86.91C-19.78 85.98 -22.49 84.84 -25.05 83.53C-27.62 82.22 -30.07 80.66 -32.42 79.06C-34.78 77.46 -36.4 74.8 -39.16 73.94C-41.91 73.07 -45.7 74.19 -48.95 73.87C-52.2 73.55 -55.49 72.92 -58.64 72.01C-61.79 71.1 -64.93 69.87 -67.88 68.39C-70.82 66.91 -73.69 65.12 -76.32 63.12C-78.95 61.11 -81.45 58.82 -83.67 56.36C-85.89 53.9 -87.92 51.18 -89.65 48.35C-91.38 45.51 -92.87 42.47 -94.05 39.36C-95.23 36.26 -96.13 32.99 -96.71 29.72C-97.29 26.46 -97.57 23.08 -97.54 19.77C-97.51 16.46 -97.17 13.09 -96.53 9.85C-95.89 6.61 -94.93 3.38 -93.72 0.33C-92.5 -2.73 -90.97 -5.71 -89.23 -8.48C-87.48 -11.24 -85.45 -13.88 -83.25 -16.27C-81.05 -18.65 -77.97 -20.6 -76.03 -22.79C-74.09 -24.98 -72.47 -26.93 -71.62 -29.41C-70.77 -31.89 -71.4 -34.96 -70.93 -37.68C-70.46 -40.41 -69.74 -43.15 -68.8 -45.77C-67.86 -48.39 -66.67 -50.97 -65.28 -53.4C-63.89 -55.82 -62.25 -58.16 -60.45 -60.31C-58.66 -62.46 -56.63 -64.49 -54.48 -66.29C-52.33 -68.09 -49.98 -69.72 -47.55 -71.12C-45.12 -72.51 -42.52 -73.71 -39.89 -74.65C-37.26 -75.6 -34.5 -76.32 -31.75 -76.78C-29.01 -77.25 -26.18 -77.47 -23.41 -77.46C-20.64 -77.44 -17.83 -77.17 -15.13 -76.68C-12.43 -76.18 -9.74 -75.44 -7.18 -74.5C-4.63 -73.56 -2.14 -72.38 0.19 -71.04C2.51 -69.71 4.63 -67.64 6.77 -66.47C8.9 -65.3 10.71 -64.02 12.98 -64.01C15.26 -64 17.89 -65.83 20.43 -66.41C22.98 -66.98 25.63 -67.34 28.26 -67.45C30.89 -67.56 33.59 -67.43 36.21 -67.06C38.83 -66.69 41.47 -66.07 43.99 -65.23C46.51 -64.39 49.01 -63.3 51.34 -62C53.68 -60.71 55.93 -59.18 58 -57.48C60.06 -55.78 62 -53.86 63.72 -51.81C65.44 -49.76 66.99 -47.52 68.31 -45.19C69.62 -42.86 70.74 -40.37 71.61 -37.85C72.48 -35.32 73.12 -32.68 73.51 -30.04C73.9 -27.41 72.77 -24.44 73.96 -22.05C75.14 -19.65 78.45 -17.98 80.62 -15.67C82.79 -13.37 85.12 -10.89 86.98 -8.22C88.84 -5.55 90.46 -2.65 91.76 0.33Z';
// eye poses taken from Shady's animated SVGs: [cx, cy, w, h, rotate°] per eye
const BOT = {
  curious:   [[-5, 18, 24, 46, -20], [45, 6, 20, 38, -25]],
  attentive: [[-13, -7, 21, 44, -6], [30, -10, 21, 44, -2]],
  surprised: [[-23, 3, 44, 45, 0], [41, 3, 41, 45, -1]],
  confused:  [[-34, -6, 20, 44, -13], [11, 0, 28, 17, 23]],
  scared:    [[-27, 29, 38, 57, 6], [40, 30, 36, 57, -7]],
  happy:     [[-20, 8, 34, 10, 12], [38, 6, 30, 10, -12]],
  smug:      [[-18, 10, 34, 9, -6], [38, 8, 30, 9, 6]],
};
export function botSvg(cls = '') {
  const eye = i => `<g class="be" data-i="${i}"><g class="eye-in"><ellipse class="sh" rx="1" ry="1" fill="url(#botEye)"/></g></g>`;
  return `<svg viewBox="-125 -125 250 250" class="bot ${cls}" data-state="curious" aria-hidden="true"><path d="${CLOUD}" fill="url(#botCloud)" class="cloud"/><path d="${CLOUD}" fill="url(#grainBot)" opacity=".7" class="gr"/><ellipse class="hl" cx="-48" cy="-38" rx="20" ry="11" fill="#fff" opacity=".9" transform="rotate(-24 -48 -38)"/>${eye(0)}${eye(1)}</svg>`;
}
const BOT_ALIAS = { nervous: 'scared', shocked: 'scared', worried: 'attentive', stuck: 'confused', darting: 'curious', calm: 'curious' };
function setBot(svg, mood, look) {
  const m = BOT[mood] ? mood : BOT_ALIAS[mood] || 'curious';
  svg.dataset.state = m;
  const [lx, ly] = Array.isArray(look) && !Array.isArray(look[0]) ? look : [0, 0];
  svg.querySelectorAll('.be').forEach(e => {
    const [cx, cy, w, h, r] = BOT[m][+e.dataset.i];
    e.style.transform = `translate(${cx + lx * 6}px,${cy + ly * 6}px)`;
    e.querySelector('.sh').style.transform = `rotate(${r}deg) scale(${w / 2},${h / 2})`;
  });
}
// label -> how the bot (and its thought bubble) feels
export const MOOD = { brilliant: 'surprised', great: 'happy', best: 'happy', excellent: 'curious', good: 'curious', book: 'smug', inaccuracy: 'confused', mistake: 'attentive', miss: 'confused', blunder: 'scared', pending: 'attentive', checkmate: 'happy' };

// a tiny faceless piece for inline text ("the queen ♛ d1") and the move list. Black ones get a muted lilac
// outline (not black on black), so the shape reads as clearly as the white ones' brown edge.
export const LILAC = '#8C7FA8';
export function glyphSvg(code) {
  const t = code.toLowerCase(), white = code !== t, s = SHAPES[t], g = geo[t];
  const all = f => s.d.map((_, i) => `<use href="#pc-${t}${i}" ${f}/>`).join('');
  return `<svg viewBox="0 0 100 100" class="pg ${white ? 'w' : 'b'}" aria-hidden="true">${all(`fill="${white ? CREAM : INK}" stroke="${white ? LINE : LILAC}" stroke-width="${((white ? 6 : 11) / g.k).toFixed(2)}" stroke-linejoin="round"`)}</svg>`;
}
// coach mode: Shady's graduation cap, tilted, with the lime tassel
let capN = 0;
export function capSvg() {
  const id = 'gc' + (++capN);
  return `<svg class="gradcap" viewBox="0 0 124 84" aria-hidden="true"><defs>
  <linearGradient id="${id}a" x1="26.5" y1="55.5" x2="99.5" y2="58" gradientUnits="userSpaceOnUse"><stop stop-color="#fff" stop-opacity="0"/><stop offset=".24" stop-color="#fff"/><stop offset=".74" stop-color="#fff" stop-opacity="0"/></linearGradient>
  <radialGradient id="${id}b" cx="0" cy="0" r="1" gradientTransform="matrix(45.551 43.6996 -97.4286 20.431 16.449 11.9181)" gradientUnits="userSpaceOnUse"><stop stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
  <linearGradient id="${id}g" x1="0" y1="27" x2="0" y2="68" gradientUnits="userSpaceOnUse"><stop stop-color="#EEFB9A"/><stop offset=".55" stop-color="#D6F25A"/><stop offset="1" stop-color="#A9D12C"/></linearGradient>
  <filter id="${id}f" x="0" y="-5" width="124" height="70" filterUnits="userSpaceOnUse"><feOffset in="SourceAlpha" dy="-2"/><feGaussianBlur stdDeviation="2"/><feComposite in2="SourceAlpha" operator="arithmetic" k2="-1" k3="1"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .55 0"/><feBlend in2="SourceGraphic"/></filter></defs>
  <path d="M103.18 70V71C103.18 78.18 84.82 84 62.18 84S21.18 78.18 21.18 71V70L26.18 42H98.18Z" fill="#0F0F0F"/>
  <path d="M103.18 70V71C103.18 78.18 84.82 84 62.18 84S21.18 78.18 21.18 71V70L26.18 42H98.18Z" fill="url(#${id}a)" opacity=".2"/>
  <g filter="url(#${id}f)"><path d="M58.91 1.52C60.86.56 63.14.56 65.09 1.52L118.53 27.81C120.76 28.91 120.76 32.09 118.53 33.19L65.09 59.48C63.14 60.44 60.86 60.44 58.91 59.48L5.47 33.19C3.24 32.09 3.24 28.91 5.47 27.81Z" fill="#0F0F0F"/>
  <path d="M58.91 1.52C60.86.56 63.14.56 65.09 1.52L118.53 27.81C120.76 28.91 120.76 32.09 118.53 33.19L65.09 59.48C63.14 60.44 60.86 60.44 58.91 59.48L5.47 33.19C3.24 32.09 3.24 28.91 5.47 27.81Z" fill="url(#${id}b)" opacity=".2"/></g>
  <path d="M63 27L109.48 32.58C111.49 32.82 113 34.52 113 36.55V56.5" stroke-width="3" stroke-linecap="round" stroke="url(#${id}g)" fill="none"/>
  <circle cx="113" cy="57" r="3" fill="url(#${id}g)"/><path d="M113 57L117 67H109Z" fill="url(#${id}g)"/></svg>`;
}
