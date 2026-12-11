// Player bars above and below the board: who's playing, what they've captured, the material lead, the clock.
import { esc } from './core.js';
import { pieceSvg, setEyes } from './pieces.js';
import { mountBot } from './why.js';
import { youSvg, shapeSvg } from './youbot.js';

const START = { p: 8, n: 2, b: 2, r: 2, q: 1 }, VAL = { p: 1, n: 3, b: 3, r: 5, q: 9 }, ORDER = ['q', 'r', 'b', 'n', 'p'];

// pieces each side has taken (the other side's missing pieces) and the material difference (White minus Black)
export function captures(pos) {
  const have = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
  for (const [, x] of pos.pieces()) { const t = x.toLowerCase(); if (t === 'k') continue; have[x === x.toUpperCase() ? 'w' : 'b'][t]++; }
  const took = side => { const opp = side === 'w' ? 'b' : 'w', out = []; for (const t of ORDER) for (let i = 0; i < Math.max(0, START[t] - have[opp][t]); i++) out.push(t); return out; };
  const mat = s => ORDER.reduce((a, t) => a + have[s][t] * VAL[t], 0);
  return { w: took('w'), b: took('b'), diff: mat('w') - mat('b') };
}

// kind: 'bot' | 'you' | 'other'; white: which colour this bar plays
export function renderBar(el, { name, sub = '', kind = 'other', white, pos, clock = false, shape = null }) {
  const cap = pos ? captures(pos) : { w: [], b: [], diff: 0 };
  const mine = white ? cap.w : cap.b, lead = white ? cap.diff : -cap.diff;
  const groups = []; let g = null;
  for (const t of mine) { if (!g || g.t !== t) groups.push(g = { t, n: 0 }); g.n++; }
  // the icons show the OTHER colour's pieces (the ones taken)
  const icons = groups.map(({ t, n }) => `<span class="cg">${Array.from({ length: n }, () => `<span class="ci" data-t="${t}">${pieceSvg(white ? t : t.toUpperCase())}</span>`).join('')}</span>`).join('');
  el.dataset.side = white ? 'w' : 'b';   // the board finds the capturer's tray by this when a taken piece flies over
  const key = `${name}|${kind}|${white}|${shape}`;
  if (el.dataset.key !== key) {
    el.dataset.key = key;
    el.innerHTML = `<span class="pav ${kind}"></span><span class="pinfo"><span class="pname">${esc(name)}${sub ? ` <span class="psub">${esc(sub)}</span>` : ''}</span><span class="caps"></span></span>${clock ? `<span class="clock" data-side="${white ? 'w' : 'b'}"></span>` : ''}`;
    const av = el.querySelector('.pav'); av.title = name;
    if (kind === 'bot') mountBot(av, 'curious');
    else if (kind === 'you') av.innerHTML = youSvg();
    else if (shape) { av.innerHTML = shapeSvg(shape, white); av.classList.add('shape'); }
    else av.innerHTML = `<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" class="disc ${white ? 'w' : 'b'}"/>${kind === 'you' ? '<path d="M13 17.5h.01M27 17.5h.01" class="eye ' + (white ? 'w' : 'b') + '"/>' : `<text x="20" y="25.5" text-anchor="middle" class="ini ${white ? 'w' : 'b'}">${esc((name || '?').trim()[0].toUpperCase())}</text>`}</svg>`;
  }
  el.querySelector('.caps').innerHTML = icons + (lead > 0 ? `<b class="lead">+${lead}</b>` : '');
  el.querySelectorAll('.ci .pc').forEach(x => setEyes(x, 'calm'));
}
