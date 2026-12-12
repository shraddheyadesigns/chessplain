// Sounds: tiny synthesized ones (WebAudio) for moves, captures and check, plus a few short clips in /sounds
// (the scared hiss, and the knight's gallop and neigh).
let ctx = null, muted = false;
try { muted = localStorage.getItem('chessplain.muted') === '1'; } catch {}
export const isMuted = () => muted;
export function setMuted(m) { muted = m; try { localStorage.setItem('chessplain.muted', m ? '1' : '0'); } catch {} }
function ac() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}
// unlock on the first tap (browsers only allow audio after a user gesture)
window.addEventListener('pointerdown', () => { const c = ac(); if (c) for (const n of CLIPS) clip(c, n); }, { once: true, capture: true });

function noise(c, dur) {
  const b = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource(); s.buffer = b; return s;
}
function tock(c, t, { freq = 1400, q = 4, gain = .55, dur = .07, thump = 150 } = {}) {
  const n = noise(c, dur), bp = c.createBiquadFilter(), g = c.createGain();
  bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = q;
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  n.connect(bp).connect(g).connect(c.destination); n.start(t); n.stop(t + dur);
  if (thump) {
    const o = c.createOscillator(), og = c.createGain();
    o.frequency.setValueAtTime(thump, t); o.frequency.exponentialRampToValueAtTime(thump * .6, t + .06);
    og.gain.setValueAtTime(gain * .6, t); og.gain.exponentialRampToValueAtTime(.001, t + .08);
    o.connect(og).connect(c.destination); o.start(t); o.stop(t + .09);
  }
}
function tone(c, t, f, dur = .18, gain = .18, type = 'triangle') {
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + .02);
}
// short recorded clips, decoded once (null until loaded)
const CLIPS = ['hiss', 'gallop', 'neigh'], bufs = {}, loading = {};
function clip(c, name) {
  if (bufs[name] || loading[name]) return bufs[name] || null; loading[name] = true;
  fetch(new URL(`../sounds/${name}.mp3`, import.meta.url)).then(r => r.arrayBuffer()).then(b => c.decodeAudioData(b)).then(buf => { bufs[name] = buf; }).catch(() => { loading[name] = false; });
  return null;
}
function playClip(c, t, name, { gain = .6, rate = 1 } = {}) {
  const buf = clip(c, name); if (!buf) return false;
  const s = c.createBufferSource(), g = c.createGain();
  s.buffer = buf; s.playbackRate.value = rate; g.gain.value = gain;
  s.connect(g).connect(c.destination); s.start(t); return true;
}
let lastChatter = 0;
export function play(kind) {
  if (muted) return;
  const c = ac(); if (!c) return;
  const t = c.currentTime + .005;
  if (kind === 'move') tock(c, t);
  else if (kind === 'capture') { tock(c, t, { freq: 1100, gain: .7, thump: 120 }); tock(c, t + .045, { freq: 1700, gain: .4, thump: 0, dur: .05 }); }
  else if (kind === 'check') { tock(c, t); tone(c, t + .04, 880, .22, .14, 'sine'); tone(c, t + .04, 1320, .18, .06, 'sine'); }
  else if (kind === 'chatter') {   // a scared piece: a short snake-like hiss (Shady's clip), a slightly different pitch each time
    const now = performance.now(); if (now - lastChatter < 1100) return; lastChatter = now;
    if (!playClip(c, t, 'hiss', { gain: .55, rate: .92 + Math.random() * .2 })) {   // not loaded yet: a soft filtered-noise hiss
      const n = noise(c, .45), hp = c.createBiquadFilter(), g = c.createGain();
      hp.type = 'highpass'; hp.frequency.value = 3800;
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.09, t + .05); g.gain.exponentialRampToValueAtTime(.0001, t + .45);
      n.connect(hp).connect(g).connect(c.destination); n.start(t); n.stop(t + .46);
    }
  }
  else if (kind === 'gallop') playClip(c, t, 'gallop', { gain: .7 });   // the knight charging in to kick
  else if (kind === 'neigh') playClip(c, t, 'neigh', { gain: .5, rate: .97 + Math.random() * .08 });   // the kick
  else if (kind === 'promote') [784, 988, 1175, 1568, 1976].forEach((f, i) => tone(c, t + i * .05, f, .28, .07, 'sine'));
  else if (kind === 'low') { tone(c, t, 1175, .16, .16, 'sine'); tone(c, t, 2350, .1, .035, 'sine'); }   // 30 seconds left: one short beep
  else if (kind === 'tick') tone(c, t, 1568, .07, .05, 'sine');                                            // every 5 s after that: a tiny quiet ping
  else if (kind === 'brilliant') [1046, 1318, 1568, 2093].forEach((f, i) => tone(c, t + i * .07, f, .35, .09, 'sine'));
  else if (kind === 'win') [523, 659, 784, 1046].forEach((f, i) => tone(c, t + i * .09, f, .3, .14));
  else if (kind === 'lose') [392, 330, 262].forEach((f, i) => tone(c, t + i * .14, f, .35, .12));
}
