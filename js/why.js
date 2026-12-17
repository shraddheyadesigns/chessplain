// The Why bot: button with a mood, hover peek board, and the explanation drawer.
import { $, esc, engineReady, atDepth, gate, sample, sampleReady, sampleErrorText, LABEL_TEXT, liveEyes, toast } from './core.js';
import { botSvg, setEyes, MOOD, grainTile, glyphSvg, capSvg } from './pieces.js';
import { BoardView } from './board.js';
import { Pos, Move, parseSq } from './pos.js';
import { describe, personal } from './review.js';
import { moveFacts, positionFacts, bullets } from './facts.js';
import { audience, setAudience, AUDIENCES } from './teach.js';

// moves in the bot's answer that appear nowhere in the engine's facts: the answer may be inventing chess
export function offFacts(text, f) {
  const known = JSON.stringify(f).replace(/[+#]/g, ''), out = [];
  for (const m of String(text).matchAll(SAN_RE)) { const s = m[2].replace(/[+#]/g, ''); if (!/^[KQRBN]|x|O-O/.test(s)) continue;   // bare squares are too common to judge
    if (!known.includes(s) && !out.includes(m[2])) out.push(m[2]); }
  return out;
}

export function wearCap(el, on = true) {
  if (!el) return; const old = el.querySelector(':scope > .capwrap'); if (old) old.remove();
  if (on) { const w = document.createElement('span'); w.className = 'capwrap'; w.innerHTML = capSvg(); el.appendChild(w); }
}
export function mountBot(el, mood = 'curious', look = [0, 0]) {
  el.innerHTML = botSvg(); const svg = el.querySelector('svg'); setEyes(svg, mood, look); return svg;
}
// ---- rich text for the bot: a bold verdict line, short bullets, **bold**, and moves you can tap to see on the board
const SAN_RE = /(\b\d+\.(?:\.\.|…)?\s?)?\b((?:[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8](?:=[QRBN])?|[a-h][1-8](?:=[QRBN])?|O-O(?:-O)?)[+#]?)(?![\w-])/g;
const escH = t => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const PT = { king: 'k', queen: 'q', rook: 'r', bishop: 'b', knight: 'n', pawn: 'p' };
// "the queen on d1" → "the queen ♛ d1": a tiny faceless piece in the right colour sits before the square
function glyphAt(t, s) {
  const b = typeof activeBoard === 'function' ? activeBoard() : null, p = b && b.pos ? b.pos.at(s) : null;
  return `<span class="pqi">${glyphSvg(p && p.toLowerCase() === t ? p : t.toUpperCase())}</span>`;
}
function inline(t) {
  return escH(t).replace(/\b(king|queen|rook|bishop|knight|pawn) on ([a-h])([1-8])\b/g, (m, n, f, r) => `${n} \u0001${PT[n]}${(+r - 1) * 8 + 'abcdefgh'.indexOf(f)}\u0002${f}${r}`)
    .replace(SAN_RE, (m, num, san) => `<span class="mvlink" role="button" tabindex="0" data-san="${san}">${m}</span>`)
    .replace(/\u0001([kqrbnp])(\d+)\u0002/g, (m, p, s) => glyphAt(p, +s))
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
}
export function rich(text = '') {
  const out = []; let list = false;
  const close = () => { if (list) { out.push('</ul>'); list = false; } };
  for (const raw of String(text).split('\n')) {
    const t = raw.trim();
    if (!t) { close(); continue; }
    let m;
    if ((m = t.match(/^#{1,4}\s+(.*)$/))) { close(); out.push(`<h4>${inline(m[1])}</h4>`); }
    else if ((m = t.match(/^\*\*(.+)\*\*$/))) { close(); out.push(`<h4>${inline(m[1])}</h4>`); }
    else if ((m = t.match(/^(?:[-•*]|\d+\))\s+(.*)$/))) { if (!list) { out.push('<ul>'); list = true; } out.push(`<li>${inline(m[1])}</li>`); }
    else if ((m = t.match(/^You asked:\s*(.*)$/))) { close(); out.push(`<p class="asked">${inline(m[1])}</p>`); }
    else { close(); out.push(`<p>${inline(t)}</p>`); }
  }
  close();
  return out.join('');
}
export function setRich(el, text) { el.classList.add('rich'); el.innerHTML = rich(text); }
// tapping a move in the bot's text points at it on whatever board is in front of you
function activeBoard() {
  if (D) return D.board;
  for (const el of document.querySelectorAll('.view.on .board:not(.mini)')) if (el.offsetParent && el._bv) return el._bv;
  return null;
}
const onLink = e => { const l = e.target.closest && e.target.closest('.mvlink'); if (!l) return; if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault(); const b = activeBoard(); if (b) b.pointSan(l.dataset.san); };
document.addEventListener('click', onLink); document.addEventListener('keydown', onLink);

// The cloud behind a thought: ONE merged shape (rounded body + bumps), filled once with the
// gradient and grain, so it reads as a single puffy cloud with no overlap seams.
let cid = 0, grainURL = null;
// Shady's cloud: a rounded box with a repeating row of four bumps along the top and the bottom (none on the ends).
// The pattern stretches to any width; bump size follows the height.
const TOPROW = [[0, .18, 1], [.85, -.02, 1], [1.55, .18, 1], [2.3, -.32, 1]];      // [x step in r, y offset in r, scale]
const BOTROW = [[0, -.05, 1], [.85, -.3, 1], [1.55, -.05, 1], [2.3, -.55, 1]];
function cloudPath(w, h) {
  // a plain rounded rectangle, with SMALL fixed-size repeats of the cloud pattern along the top and bottom
  const rx = Math.min(22, h / 2.4), r = h < 70 ? 9 : 11;
  const out = [`<rect x="0" y="0" width="${w}" height="${h}" rx="${rx.toFixed(1)}"/>`];
  const x0 = rx + r * .3, x1 = w - rx - r * .3, step = r * .78;
  const n = Math.max(2, Math.floor((x1 - x0) / step) + 1), gap = (x1 - x0) / (n - 1);
  for (let i = 0; i < n; i++) {
    const x = x0 + i * gap, [, ty] = TOPROW[i % 4], [, by] = BOTROW[i % 4];
    out.push(`<circle cx="${x.toFixed(1)}" cy="${(ty * r).toFixed(1)}" r="${r}"/>`);
    out.push(`<circle cx="${x.toFixed(1)}" cy="${(h + by * r).toFixed(1)}" r="${r}"/>`);
  }
  return out.join('');
}
function cloudify(bubble) {
  const inEl = bubble.querySelector('.in'), id = 'cb' + (++cid);
  if (!grainURL) grainURL = grainTile([40, 110, 190], .14, 96);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.classList.add('cloudbg'); svg.setAttribute('aria-hidden', 'true');
  bubble.prepend(svg);
  const draw = () => {
    const w = inEl.offsetWidth, h = inEl.offsetHeight; if (!w || !h) return;
    const pad = 30;
    svg.setAttribute('viewBox', `${-pad} ${-pad} ${w + pad * 2} ${h + pad * 2}`);
    svg.style.cssText = `left:${-pad}px;top:${-pad}px;width:${w + pad * 2}px;height:${h + pad * 2}px`;
    svg.innerHTML = `<defs><clipPath id="${id}c">${cloudPath(w, h)}</clipPath>
      <linearGradient id="${id}g" x1="0" y1="${-pad}" x2="0" y2="${h + 10}" gradientUnits="userSpaceOnUse"><stop offset="0" style="stop-color:var(--bub1)"/><stop offset=".55" style="stop-color:var(--bub2)"/><stop offset="1" style="stop-color:var(--bub3)"/></linearGradient>
      <pattern id="${id}p" patternUnits="userSpaceOnUse" width="48" height="48"><image href="${grainURL}" width="48" height="48"/></pattern></defs>
      <g clip-path="url(#${id}c)"><rect x="${-pad}" y="${-pad}" width="${w + pad * 2}" height="${h + pad * 2}" fill="url(#${id}g)"/><rect x="${-pad}" y="${-pad}" width="${w + pad * 2}" height="${h + pad * 2}" fill="url(#${id}p)" opacity=".8"/></g>`;
  };
  draw();
  new ResizeObserver(draw).observe(inEl);
}
// a comic thought bubble: one cloud, puffs trailing down to the thinking bot
export function thought(host, { mood = 'curious', text = '', id = '', caption = '', small = false } = {}) {
  host.innerHTML = `<div class="think${small ? ' sm' : ''}"><div class="bubble"><div class="in" ${id ? `id="${id}"` : ''}></div></div>
    <div class="puffs" aria-hidden="true"><i></i><i></i><i></i></div><div class="who"><span class="tb"></span><div class="cap small muted"></div></div></div>`;
  setRich(host.querySelector('.in'), text); host.querySelector('.cap').textContent = caption;
  cloudify(host.querySelector('.bubble'));
  const bot = mountBot(host.querySelector('.tb'), mood);
  return { bot, box: host.querySelector('.in'), cap: host.querySelector('.cap') };
}
// the Why button: a bot holding a tiny board; hover grows it into a peek of the position
export function whyButton(host, { mood, fen, eyes, last, onClick }) {
  host.innerHTML = `<button class="why" type="button" aria-label="Why? Explain this move"><span class="b"></span>Why?<span class="peek"><span class="pb"></span></span></button>`;
  host.style.marginLeft = 'auto';
  const btn = host.querySelector('.why');
  mountBot(btn.querySelector('.b'), mood);
  let peek = null;
  const show = () => {
    if (peek || !fen) return;
    peek = new BoardView(btn.querySelector('.pb'), { mini: true, coords: false });
    peek.setPosition(new Pos(fen), last || null); if (eyes) peek.setEyes(eyes);
  };
  btn.addEventListener('pointerenter', show); btn.addEventListener('focus', show);
  btn.addEventListener('click', onClick);
  return btn;
}

let ctl = null, convo = null;
function closeDrawer() { $('#drawer').classList.remove('on'); if (ctl) ctl.abort(); ctl = null; }
document.addEventListener('click', e => { if (e.target.closest('[data-close]')) closeDrawer(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#drawer').classList.contains('on')) closeDrawer(); });

function snap(host, fen, { last = null, eyes = null, arrows = null, flip = false } = {}) {
  const b = new BoardView(host, { mini: true, coords: false }); if (flip) b.flip();
  b.setPosition(new Pos(fen), last); if (eyes) b.setEyes(eyes); if (arrows) b.setArrows(arrows); return b;
}
const arrowOf = (uci, color) => ({ from: parseSq(uci.slice(0, 2)), to: parseSq(uci.slice(2, 4)), color });

// Simple (beginners) and Detailed (club and up) get different words, depth and tone: see EXPLAIN.md
const VOICES = {
  simple: `Voice: you're a chill Gen Z chess friend texting them. Casual, warm, a bit playful (think "lowkey", "ngl", "fr", "no cap", "it's giving"), and 1 to 3 emojis that fit. Encouraging and corrective. Never mean, never cringe-heavy, and the chess has to stay exactly right.`,
  detailed: `Voice: a sharp, friendly coach. Direct and analytical, light on slang, at most 1 emoji. The chess has to stay exactly right.`,
};
const AUD = {
  simple: `Audience: a beginner. No jargon: if a chess word is needed, explain it in a few words. Show the proof as one or two moves, not a long line. Never let "blunder" or "mistake" be the whole explanation: say what is lost and by which move ("this loses a knight because the queen forks your king and rook"). For a capture, frame it as "if you take here, what takes back?" using the capture ledger.`,
  detailed: `Audience: an experienced club player. Standard chess terms are fine. Show three to five moves of the line, say why the engine's alternative is better, and use any positional facts given (king safety, activity, pawn structure). For a capture, give the ledger after the whole exchange, including a defender that can't take back.`,
};
const FORMATS = {
  simple: `Format, keep it SHORT (about 55 words in total):
**A one-line verdict in double asterisks**
- 2 or 3 bullets, each under 16 words, starting with "- ". Put the key move or idea in **bold**.
- If the facts have a "lesson", end with one last line: "Lesson: " and the lesson, reworded if you like.
No "Bottom line", no paragraphs. Write moves in plain notation (like Nxd1 or 12. Qe2) so they can be tapped.`,
  detailed: `Format (about 100 words in total):
**A one-line verdict in double asterisks**
- 3 or 4 bullets starting with "- ", each one concrete. Put the key move or idea in **bold**.
- If the facts have a "lesson", end with one last line: "Lesson: " and the lesson.
No "Bottom line", no long paragraphs. Write moves in plain notation (like Nxd1 or 12. Qe2) so they can be tapped.`,
};
const voice = () => VOICES[audience()], fmt = () => FORMATS[audience()];
const RULES = `Rules:
- Use ONLY the facts in the JSON below. They come from Stockfish and from checking the board. Do not add any tactic, plan, square, move or evaluation that is not in the facts. If the facts don't give a reason, say the engine's reason is deep and point to the line.
- Order: the verdict in plain language, the concrete reason (material, king safety, a tactic), the proof (the forcing line from the facts), what the opponent wanted or threatened if the facts say, the alternative, the lesson.
- Never say a move is better without a concrete reason from the facts (compare.why_better, the tactics, or the line). If no reason is in the facts, say the engine's reason is deeper and give its line.
- Captures: use "capture_ledger" (what takes back, free / even trade / wins / gives, a defender that can't take back because it's pinned, a defender removed). Count the material after the whole exchange, not just the first capture.
- Brilliant: say exactly what was given up, then "but because of Y, they can't stop Z" using "if_they_take_the_offer" and the line. If those aren't in the facts, don't call it brilliant.
- Mistakes and blunders: show the punishment (their best answer and what it wins), and use "severity" for how bad it is.
- If "engine_certainty" is in the facts, say it plainly instead of sounding sure.
- Be honest about size: go by the win chances and evals given. Don't call something winning unless the facts do.
- Write moves exactly as given.`;
const VOICE = VOICES.simple;
const LABELS = `Labels: best/excellent/good = fine moves; inaccuracy/mistake/blunder = lost about 10 / 20 / more than 20 points of winning chance; miss = didn't punish the opponent's slip; great = the only good move; brilliant = a sacrifice that works; book = known opening theory.`;
function slim(f) { return JSON.stringify(f, (k, v) => (k === 'endFen' || k === 'template' ? undefined : v)); }
function movePrompt(f) {
  if (f.label === 'book') return `You are the Why bot inside Chessplain, a chess review app. The player tapped "Why?" on ${f.move}, which is a book move (known opening theory: ${f.opening}).
Reply with one bold line naming the opening in double asterisks, then one short line saying in plain words that this is a normal, well-known way to play here. No teasing.
${VOICE}`;
  return `You are the Why bot inside Chessplain, a chess review app. Explain one move: ${f.move}, played by ${f.side}, labelled "${f.label}". The engine's own one-line note was: "${f.template}"
${AUD[audience()]}
${RULES}
${LABELS}
${voice()}
${fmt()}
${f.compare ? `This move was not the engine's choice. Lead with what should have been played (compare.better_move) and WHY, using compare.why_better: what it does, what it gets ready for, how the position is better for it. Then one line on the move played: say plainly whether it still works or not (follow short_verdict: "works too", "playable, but weaker", "doesn't work") and why, using compare.problems_with_your_move (or what_your_move_still_does if there are no problems). The difference between the two moves is the explanation; the win percentages are not a reason.` : 'Cover what the move does, why it got this label, and what it sets up.'}
Do NOT retell the moves that were played ("White played X, then Black played Y"): no recap. The better move is shown on the board next to you.
${f.you_played_this ? 'The player made this move: talk to them as "you" ("you should have played…", "your knight…").' : ''}
Facts (JSON): ${slim(f)}`;
}
function posPrompt(f) {
  return `You are the Why bot inside Chessplain, a chess app. The player wants to understand this position: who is better, why, and why the engine's top move is the right idea. Be concrete.
${AUD[audience()]}
${RULES}
${voice()}
${fmt()}
If the facts list tempting moves that fail, use one of them to show why the obvious idea doesn't work. If there is a sacrifice, explain what is given up and what is gained.
Facts (JSON): ${slim(f)}`;
}

// ---- Why: the bot hops onto the board, plays the idea out, and explains it in his bubble.
// opts: {kind:'move', rec, opening} or {kind:'position', fen}, plus
//   board (the BoardView to act on), from (the Why button), panel (where the follow-up strip goes),
//   restore() (puts the board back when you press "Got it").
// Without a board it falls back to the old drawer.
let D = null;
export const demoOpen = () => !!D;
const wait = ms => new Promise(r => setTimeout(r, ms));
const BOTW = 11;   // bot size, % of the board
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const BAD = ['inaccuracy', 'mistake', 'blunder', 'miss'];

export function openWhy(opts) {
  if (!opts.board) return openDrawer(opts);
  return demo(opts);
}
export function closeDemo(hopHome = true) {
  if (!D) return; const d = D; D = null;
  d.dead = true; if (ctl) ctl.abort(); ctl = null;
  document.removeEventListener('keydown', d.onKey); if (d.ro) d.ro.disconnect();
  const finish = () => {
    d.layer.remove(); d.board.el.classList.remove('demo-on'); d.board.interactive = d.wasInteractive;
    d.strip.remove(); d.got.remove(); d.again.remove(); if (d.box && d.box.isConnected) d.box.innerHTML = d.orig; if (d.from && d.hid) d.from.hidden = false;
    if (d.seat) d.seat.style.visibility = '';
    if (d.restore) d.restore();
  };
  // he hops back to his seat in the panel (or to the button, if there's no seat on screen)
  const home = d.seat && d.seat.isConnected && d.seat.getClientRects().length ? d.seat : d.got.isConnected ? d.got : null;
  if (hopHome && home) { setEyes(d.botSvg, 'happy'); d.say.hidden = true; hop(d, rel(d, home), 460).then(() => { d.bot.style.opacity = 0; setTimeout(finish, 120); }); }
  else finish();
}
function rel(d, el) {
  const r = el.getBoundingClientRect(), L = d.layer.getBoundingClientRect();
  return [(r.left + r.width / 2 - L.left) / L.width * 100 - BOTW / 2, (r.top + r.height / 2 - L.top) / L.height * 100 - BOTW / 2];
}
function sqPos(d, sq) { const [x, y] = d.board.xy(sq); return [clamp(x * 12.5 + 12.5 - BOTW * .32, -1, 100 - BOTW + 2), clamp(y * 12.5 - BOTW * .72, -6, 100 - BOTW)]; }
function hop(d, [x, y], dur = 520) {
  const x0 = d.x, y0 = d.y; d.x = x; d.y = y;
  const peak = Math.min(y0, y) - 7 - Math.hypot(x - x0, y - y0) * .12;
  d.bot.style.left = x + '%'; d.bot.style.top = y + '%';
  const a = d.bot.animate([{ left: x0 + '%', top: y0 + '%' }, { left: (x0 + x) / 2 + '%', top: peak + '%' }, { left: x + '%', top: y + '%' }], { duration: dur, easing: 'ease-in-out' });
  return a.finished.catch(() => {}).then(() => { if (!d.dead) { d.botSvg.parentElement.animate([{ scale: '1.12 .86' }, { scale: '1 1' }], { duration: 220, easing: 'ease-out' }); placeBubble(d); } });
}
function placeBubble() {}
function say(d, text) { d.say.hidden = !text; d.say.textContent = text || ''; d.say.classList.toggle('below', d.y < 16); d.say.classList.toggle('l', d.x < 12); d.say.classList.toggle('r', d.x > 76); }   // near an edge: the bubble goes below / leans in

async function demo(opts) {
  closeDemo(false);
  const b = opts.board, el = b.el, host = el.parentElement;
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
  const layer = document.createElement('div'); layer.className = 'demo';
  layer.innerHTML = `<div class="dbot"><span class="bs"></span><span class="say" hidden></span></div>`;
  host.appendChild(layer);
  const fit = () => { layer.style.left = el.offsetLeft + 'px'; layer.style.top = el.offsetTop + 'px'; layer.style.width = el.offsetWidth + 'px'; layer.style.height = el.offsetHeight + 'px'; };
  fit();
  const isMove = opts.kind === 'move', r = opts.rec;
  const mood = isMove ? (r.played.mate ? 'happy' : MOOD[r.label] || 'curious') : 'curious';
  const d = D = { board: b, layer, from: opts.from, restore: opts.restore, wasInteractive: b.interactive, dead: false,
    bot: layer.querySelector('.dbot'), say: layer.querySelector('.say'), x: 0, y: 0 };
  d.botSvg = mountBot(layer.querySelector('.bs'), 'surprised');
  d.ro = new ResizeObserver(() => { fit(); placeBubble(d); }); d.ro.observe(el);
  b.interactive = false; el.classList.add('demo-on');
  // "Got it" takes the Why button's place
  d.got = document.createElement('button'); d.got.className = 'btn gotit'; d.got.type = 'button';
  d.got.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>Got it';
  d.got.onclick = () => closeDemo(true);
  d.again = document.createElement('button'); d.again.className = 'btn white again'; d.again.type = 'button'; d.again.hidden = true;
  d.again.innerHTML = '↺ Show again';
  if (opts.gotIn) { opts.gotIn.appendChild(d.got); d.got.after(d.again); if (opts.from && opts.gotIn.contains(opts.from)) { opts.from.hidden = true; d.hid = true; } }
  else if (opts.from) { opts.from.after(d.got); d.got.after(d.again); opts.from.hidden = true; d.hid = true; } else layer.appendChild(d.got);
  d.onKey = e => { if (e.key === 'Escape') closeDemo(true); };
  document.addEventListener('keydown', d.onKey);
  // the follow-up strip
  d.strip = document.createElement('div'); d.strip.className = 'dstrip';
  d.strip.innerHTML = `<div class="ask"><input placeholder="Ask a follow-up, e.g. why not Bxc6?" aria-label="Ask a follow-up"><button class="btn" type="button">Ask <kbd>↵</kbd></button></div>
    <p class="small muted note" hidden></p>
    <details><summary class="mono">What the engine found</summary><ul class="facts"></ul></details>
    <div class="row"><span class="aud" role="group" aria-label="Explain for">${Object.entries(AUDIENCES).map(([k, n]) => `<button class="tbtn" type="button" data-aud="${k}" aria-pressed="${audience() === k}">${n}</button>`).join('')}</span><button class="tbtn harder" type="button">Think harder</button><span class="mono depth"></span></div>`;
  (opts.panel || host).appendChild(d.strip); d.panel = opts.panel;
  // he talks in the thought bubble on the right, where he always explains things
  d.box = d.panel && (d.panel.querySelector('.think .btext') || d.panel.querySelector('.think .in'));
  if (!d.box) { const h = document.createElement('div'); d.strip.prepend(h); d.box = thought(h, { mood: 'attentive', small: true }).box; }
  d.orig = d.box.innerHTML; setRich(d.box, 'Hold on, let me show you on the board 👀');
  const q = sel => d.strip.querySelector(sel);
  if (el.getBoundingClientRect().top < 0 || el.getBoundingClientRect().bottom > innerHeight) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  // the coach in the panel is the one who hops onto the board: his seat stays empty until he's back
  // (so there are never two of him on screen)
  const seat = opts.panel && opts.panel.querySelector('.think .tb');
  if (seat && seat.getClientRects().length) d.seat = seat;
  const start = d.seat ? rel(d, d.seat) : opts.from ? rel(d, opts.from) : [100, -10];
  if (d.seat) d.seat.style.visibility = 'hidden';
  d.x = start[0]; d.y = start[1]; d.bot.style.left = d.x + '%'; d.bot.style.top = d.y + '%';
  placeBubble(d);
  const steps = isMove ? moveSteps(r, opts.opening, !!opts.mine) : null;
  const landing = steps && steps[0] && steps[0].move ? sqPos(d, Move.fromUci(steps[0].move).from) : [70, 40];
  await hop(d, landing, 650);
  if (d.dead) return;
  setEyes(d.botSvg, 'attentive');
  // the script and the explanation run side by side
  const play = async st => { d.steps = st; d.again.hidden = true; await runSteps(d, st); if (!d.dead) { setEyes(d.botSvg, mood); d.again.hidden = false; } };
  d.again.onclick = () => play(d.steps);
  if (steps) play(steps);

  let depth = opts.depth || 14, convo = null;
  const box = d.box, note = q('.note');
  const ask = async (prompt, fallback) => {
    const s = await sampleReady; if (d.dead) return;
    if (!s) { setRich(box, fallback.map(x => '- ' + x).join('\n')); note.hidden = false; note.textContent = "The AI helper isn't reachable right now, so these are the engine's own facts."; placeBubble(d); return; }
    ctl = new AbortController();
    try {
      const { text } = await s(prompt, { modelTier: 'quick', signal: ctl.signal, onText: ({ text }) => { if (!d.dead) { setRich(box, text); placeBubble(d); } } });
      if (convo) convo.answer = text;
      const odd = convo && convo.facts ? offFacts(text, convo.facts) : [];
      if (odd.length && !d.dead) { note.hidden = false; note.textContent = `Heads up: ${odd.join(', ')} isn't in the engine's facts. Trust the list under "What the engine found".`; q('details').open = true; }
    } catch (e) {
      if (e && e.code === 'cancelled') return;
      setRich(box, (e && e.text) || fallback.map(x => '- ' + x).join('\n')); note.hidden = false; note.textContent = sampleErrorText(e); setEyes(d.botSvg, 'confused');
    }
    placeBubble(d);
  };
  const run = async () => {
    setRich(box, 'Let me look at this with the engine… 🔍'); placeBubble(d); q('.facts').innerHTML = '';
    q('.depth').textContent = `Engine depth ${depth}`;
    const eng = await engineReady; gate.hold();
    let f;
    try { f = isMove ? await moveFacts(atDepth(eng, depth), r, null, opts.opening, depth) : await positionFacts(atDepth(eng, depth), new Pos(opts.fen), depth); }
    catch (e) { gate.release(); setRich(box, 'The engine got stuck on this one.'); console.error(e); return; }
    gate.release(); if (d.dead) return;
    if (!isMove && !d.steps) play(positionSteps(opts.fen, f));
    if (isMove && opts.mine) f.you_played_this = true;
    const bl = bullets(f).map(x => (isMove && opts.mine ? personal(x, r.side) : x));
    q('.facts').innerHTML = bl.map(x => `<li>${esc(x)}</li>`).join('');
    convo = { facts: f, prompt: isMove ? movePrompt(f) : posPrompt(f), answer: '' };
    note.hidden = true; await ask(convo.prompt, bl);
  };
  d.strip.querySelectorAll('[data-aud]').forEach(btn => btn.onclick = () => {
    setAudience(btn.dataset.aud); d.strip.querySelectorAll('[data-aud]').forEach(x => x.setAttribute('aria-pressed', x === btn)); run();
  });
  q('.harder').onclick = () => { depth = depth >= 20 ? 24 : 20; toast(`Thinking harder (depth ${depth}). This can take a little while.`); run(); };
  const follow = async () => {
    const inp = q('.ask input'), text = inp.value.trim(); if (!text || !convo) return; inp.value = '';
    const s = await sampleReady; if (!s) { toast("Follow-up questions need the AI helper, which isn't reachable right now."); return; }
    const p = `${convo.prompt}\n\nYour earlier answer:\n${convo.answer}\n\nThe player now asks: "${text}"\nAnswer in the same format and voice: one bold line, then at most 2 short bullets. If the facts can't answer it, say so and suggest pressing "Think harder".`;
    setRich(box, 'Hmm… 🤔'); setEyes(d.botSvg, 'attentive');
    try { ctl = new AbortController(); const { text: t } = await s(p, { modelTier: 'quick', cache: false, signal: ctl.signal, onText: ({ text: t }) => { if (!d.dead) { setRich(box, 'You asked: ' + text + '\n' + t); placeBubble(d); } } }); convo.answer = t; setEyes(d.botSvg, mood); }
    catch (e) { if (e && e.code === 'cancelled') return; if (!d.dead) { setRich(box, (e && e.text) || convo.answer || bullets(convo.facts).map(x => '- ' + x).join('\n')); setEyes(d.botSvg, 'confused'); placeBubble(d); note.hidden = false; note.textContent = sampleErrorText(e); } }
  };
  q('.ask .btn').onclick = follow; q('.ask input').addEventListener('keydown', e => { if (e.key === 'Enter') follow(); });
  run();
}

// what the bot acts out for a move: the better move first (with why, in his bubble), then what's wrong with the
// move played, shown from the position after it. No replay of the game's own moves.
const firstBit = t => (t || '').replace(/\s*\([^)]*\)/g, '').split(/[;,] /)[0];
function moveSteps(r, opening, mine = false) {
  const L = r.played.mate ? 'best' : r.label, c = r.compare, you = mine ? 'your' : `${r.side}'s`;
  if (r.label === 'book') return [{ reset: r.fen_before, move: r.uci, say: opening ? `{san}: ${opening}` : '{san}: opening theory', label: L }];
  if (r.is_best || !r.better || !r.better.pv[0]) {   // the engine's own choice: show what it does
    const steps = [{ reset: r.fen_before, move: r.uci, say: r.played.phrases.length ? `{san} ${r.played.phrases[0]}` : '{san}: the engine agrees', label: L, pause: 1500 }];
    if (r.punish && r.punish.pv[0] && !r.played.mate) steps.push({ move: r.punish.pv[0], say: 'Next they\'ll likely play {san}' });
    return steps;
  }
  const steps = [];
  const why = c && c.why.length ? firstBit(c.why[0]) : r.better.move.phrases[0] || 'the engine\'s pick';
  steps.push({ reset: r.fen_before, move: r.better.pv[0], say: `{san}: ${why}`, label: 'best', arrowGood: true, pause: 1700 });
  // its line, up to the move it gets ready for
  const setup = c && c.why.find(x => x.startsWith('gets ready for '));
  const n = setup ? Math.min(4, r.better.pv.length - 1) : 2;
  for (let i = 1; i <= n && r.better.pv[i]; i++) {
    const own = i % 2 === 0, target = setup && own && setup.includes(' which ');
    steps.push({ move: r.better.pv[i], say: target && i === n ? `…{san}, ${setup.slice(setup.indexOf('which'))}` : '…{san}', pause: i === n ? 1400 : 800 });
  }
  // what's wrong with the move played: their best answer, from the position after it
  const problem = c && c.problems[0];
  if (r.punish && r.punish.pv[0] && (BAD.includes(r.label) || problem)) {
    steps.push({ reset: r.fen_after, move: r.punish.pv[0], say: problem ? `{san}: ${firstBit(problem).replace(/ with \S+$/, '')}` : `{san} ${r.punish.reply.phrases[0] || 'punishes it'}`, arrowBad: true, pause: 1300 });
    if (r.punish.pv[1] && (problem && /left with|ends up/.test(problem))) steps.push({ move: r.punish.pv[1], say: `…{san}: ${problem.slice(problem.search(/left with|ends up/))}`, pause: 1600 });
  }
  return steps.map(st => ({ ...st, say: mine ? personal(st.say, r.side) : st.say }));
}
function positionSteps(fen, f) {
  if (!f.top_moves || !f.top_moves.length) return [];
  const p = new Pos(fen), sans = f.top_moves[0].line.replace(/\d+\.(\.\.)?/g, ' ').trim().split(/\s+/).slice(0, 4);
  const out = []; const q = p.copy();
  sans.forEach((s, i) => { try { const m = q.parseSan(s); out.push({ reset: i === 0 ? fen : null, move: m.uci ? m.uci() : null, mv: m, say: i === 0 ? 'The engine likes {san}' : '…{san}', label: i === 0 ? 'best' : null }); q._push(m); } catch {} });
  return out;
}
async function runSteps(d, steps) {
  const b = d.board;
  for (const st of steps) {
    if (d.dead) return;
    if (st.reset) { d.cur = new Pos(st.reset); b.setPosition(d.cur, null, { animate: false }); b.setEyes(liveEyes(null, null, d.cur)); b.setArrows([]); b.setLabel(null); b.highlight([], 'last'); b.highlight([], 'cosmic'); b.highlight(d.cur.isCheck() ? [d.cur.king(d.cur.turn)] : [], 'chk'); await wait(350); }
    const m = st.mv ? d.cur.find(st.mv) : st.move ? d.cur.find(Move.fromUci(st.move)) : null;
    if (st.move || st.mv) {
      if (!m) return;
      say(d, null);
      await hop(d, sqPos(d, m.from), 480); if (d.dead) return;
      await wait(140);
      const prev = d.cur, next = prev.copy(), san = prev.san(m); next._push(m); d.cur = next;
      say(d, (st.say || '').replace('{san}', san));
      const h = hop(d, sqPos(d, m.to), 560);
      b.setPosition(next, m, { sound: true });
      b.setEyes(liveEyes(prev, m, next));
      b.setLabel(st.label ? m.to : null, st.label);
      b.highlight(next.isCheck() ? [next.king(next.turn)] : [], 'chk');
      if (st.arrowGood) d.good = { from: m.from, to: m.to, color: '#2E8B57' };
      if (st.reset) d.good = st.arrowGood ? d.good : null;
      b.setArrows([...(d.good && !st.arrowBad ? [d.good] : []), ...(st.arrowBad ? [{ from: m.from, to: m.to, color: '#C8483D' }] : [])]);
      if (next.isCheckmate()) b.showMate(next); else if (next.isStalemate()) b.showStale(next);
      await h;
    } else say(d, (st.say || '').replace('{san}', ''));
    await wait((st.pause || 1200) * 1.6); // slower, so each step can sink in
  }
}

// ---- open the drawer
// opts: {kind:'move', rec, opening, flip}  or  {kind:'position', fen, flip}
async function openDrawer(opts) {
  const sh = $('#sheet'); $('#drawer').classList.add('on');
  const isMove = opts.kind === 'move', r = opts.rec;
  const mood = isMove ? (r.played.mate ? 'happy' : MOOD[r.label] || 'curious') : 'curious';
  const title = isMove
    ? (r.label === 'book' ? `Why ${r.san}? It's theory.` : r.played.mate ? `${r.san}: checkmate` : `Why is ${r.san} ${/^[aeiou]/i.test(LABEL_TEXT[r.label]) ? 'an' : 'a'} ${LABEL_TEXT[r.label].toLowerCase()}${r.label === 'best' ? ' move' : ''}?`)
    : `Why does the engine like this for ${new Pos(opts.fen).turn ? 'White' : 'Black'}?`;
  sh.innerHTML = `<div class="head"><div style="flex:1"><div class="mono">${isMove ? esc(r.side) + "'s move" : 'Position'} · why</div><h2 class="${isMove && r.label === 'brilliant' ? 'cosmictext' : ''}">${esc(title)}</h2></div><button class="btn quiet" data-close aria-label="Close">✕ <kbd>Esc</kbd></button></div>
    <div class="snaps" id="snaps"></div>
    <div id="thinkHost"></div>
    <p class="small muted" id="ansNote" style="margin:-8px 0 0"></p>
    <div class="ask"><input id="askIn" placeholder="Ask a follow-up, e.g. why not Bxc6?" aria-label="Ask a follow-up"><button class="btn" id="askGo">Ask <kbd>↵</kbd></button></div>
    <details id="factBox"><summary class="mono">What the engine found</summary><ul class="facts" id="facts"></ul></details>
    <div class="row"><button class="btn quiet" id="harder">Think harder</button><span class="mono" id="depthNote"></span></div>`;
  const { bot, cap } = thought($('#thinkHost'), { mood: 'attentive', id: 'ans', text: 'Looking at the board…', caption: 'Thinking…' });
  // snapshots
  const snaps = $('#snaps');
  const add = (cap) => { const f = document.createElement('figure'); f.innerHTML = `<div></div><figcaption>${esc(cap)}</figcaption>`; snaps.appendChild(f); return f.firstElementChild; };
  if (isMove) {
    snap(add('Before'), r.fen_before, { arrows: [arrowOf(r.uci, '#2E8B57')], flip: opts.flip });
    snap(add(`After ${r.san}`), r.fen_after, { last: Move.fromUci(r.uci), eyes: r.eyes, flip: opts.flip });
    if (r.punish && r.punish.pv.length && r.label !== 'book') {
      const a = new Pos(r.fen_after), m = Move.fromUci(r.punish.pv[0]);
      if (a.isLegal(m)) { const b = a.copy(); b._push(m); snap(add(`Their answer: ${r.punish.reply.san}`), b.fen(), { last: m, eyes: liveEyes(a, m, b), flip: opts.flip }); }
    } else if (!r.is_best) snap(add(`Better: ${r.better.move.san}`), r.fen_before, { arrows: [arrowOf(r.better.pv[0], '#2E8B57')], flip: opts.flip });
  } else {
    const p = new Pos(opts.fen);
    snap(add('Now'), opts.fen, { eyes: liveEyes(null, null, p), flip: opts.flip });
  }
  let depth = opts.depth || 14;
  const run = async () => {
    $('#ans').textContent = 'Looking deeper with the engine…'; $('#ansNote').textContent = ''; $('#facts').innerHTML = '';
    $('#depthNote').textContent = `Engine depth ${depth}`;
    const eng = await engineReady;
    gate.hold();
    let f;
    try {
      f = isMove ? await moveFacts(atDepth(eng, depth), r, null, opts.opening, depth) : await positionFacts(atDepth(eng, depth), new Pos(opts.fen), depth);
    } catch (e) { gate.release(); $('#ans').textContent = 'The engine got stuck on this one.'; console.error(e); return; }
    gate.release();
    if (!isMove && f.top_moves.length && snaps.children.length < 3) {
      const p = new Pos(opts.fen), bm = p.parseSan(f.top_moves[0].move);
      snap(add(`Engine: ${f.top_moves[0].move}`), opts.fen, { arrows: [{ from: bm.from, to: bm.to, color: '#2E8B57' }], flip: opts.flip });
      const line = f.top_moves[0].line.replace(/\d+\.(\.\.)?/g, ' ').trim().split(/\s+/).slice(0, 5);
      const q = p.copy(); let last = null, prev = null;
      for (const s of line) { try { const m = q.parseSan(s); prev = q.copy(); q._push(m); last = m; } catch { break; } }
      if (last) snap(add('A few moves later'), q.fen(), { last, eyes: liveEyes(prev, last, q), flip: opts.flip });
    }
    const bl = bullets(f);
    $('#facts').innerHTML = bl.map(b => `<li>${esc(b)}</li>`).join('');
    convo = { facts: f, prompt: isMove ? movePrompt(f) : posPrompt(f), answer: '' };
    await ask(convo.prompt, bl);
  };
  const ask = async (prompt, fallback) => {
    const s = await sampleReady;
    const box = $('#ans');
    if (!s) { setEyes(bot, mood); cap.textContent = "The engine's facts"; box.textContent = fallback.map(b => '- ' + b).join('\n'); $('#ansNote').textContent = "The AI helper isn't reachable right now, so these are the engine's own facts."; $('#factBox').open = false; return; }
    ctl = new AbortController(); box.textContent = 'Thinking…';
    setEyes(bot, 'attentive', [0.3, -0.5]); cap.textContent = 'Thinking…';
    try {
      const { text } = await s(prompt, { modelTier: 'quick', signal: ctl.signal, onText: ({ text }) => { box.textContent = text; } });
      convo.answer = text; setEyes(bot, mood, [0.2, -0.3]); cap.textContent = 'The Why bot';
      const odd = offFacts(text, convo.facts); if (odd.length) { $('#ansNote').textContent = `Heads up: ${odd.join(', ')} isn't in the engine's facts. Trust the list below.`; $('#factBox').open = true; }
    } catch (e) {
      const msg = sampleErrorText(e); if (e && e.code === 'cancelled') return;
      box.textContent = (e && e.text) || fallback.map(b => '- ' + b).join('\n'); $('#ansNote').textContent = msg; setEyes(bot, 'confused'); cap.textContent = 'The engine\'s facts';
    }
  };
  $('#harder').onclick = () => { depth = depth >= 20 ? 24 : 20; toast(`Thinking harder (depth ${depth}). This can take a little while.`); run(); };
  const follow = async () => {
    const q = $('#askIn').value.trim(); if (!q || !convo) return;
    $('#askIn').value = '';
    const p = `${convo.prompt}\n\nYour earlier answer:\n${convo.answer}\n\nThe player now asks: "${q}"\nAnswer in at most 4 short lines, same rules. If the facts can't answer it, say so and suggest pressing "Think harder".`;
    const s = await sampleReady; if (!s) { toast("Follow-up questions need the AI helper, which isn't reachable right now."); return; }
    const box = $('#ans'); box.textContent = 'Thinking…';
    try { ctl = new AbortController(); const { text } = await s(p, { modelTier: 'quick', cache: false, signal: ctl.signal, onText: ({ text }) => { box.textContent = 'You asked: ' + q + '\n\n' + text; } }); convo.answer = text; }
    catch (e) { if (e && e.code === 'cancelled') return; box.textContent = (e && e.text) || convo.answer || bullets(convo.facts).map(b => '- ' + b).join('\n'); $('#ansNote').textContent = sampleErrorText(e); }
  };
  $('#askGo').onclick = follow; $('#askIn').addEventListener('keydown', e => { if (e.key === 'Enter') follow(); });
  sh.querySelector('[data-close]').focus();
  run();
}
