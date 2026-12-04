// UCI wrapper around Stockfish. Same `lines()` contract as engine v0's Engine class.
import { Move } from './pos.js';

export class UciEngine {
  constructor(transport, depth = 16) {
    this.t = transport; this.depth = depth; this.cache = new Map();
    this.queue = Promise.resolve(); this.listeners = []; this.gen = 0; this.skill = 20;
    this.t.onLine(line => { for (const l of this.listeners.slice()) l(line); });
  }
  send(c) { this.t.post(c); }
  waitFor(pred) { return new Promise(res => { const f = line => { if (pred(line)) { this.listeners.splice(this.listeners.indexOf(f), 1); res(line); } }; this.listeners.push(f); }); }
  async init() {
    const ok = this.waitFor(l => l.startsWith('uciok')); this.send('uci'); await ok;
    this.send('setoption name Hash value 32');
    const rd = this.waitFor(l => l.startsWith('readyok')); this.send('isready'); await rd;
    this.ready = true;
  }
  // serialised jobs; cancel() drops everything queued
  run(job) {
    const g = this.gen;
    const p = this.queue.then(() => (g === this.gen ? job() : Promise.reject({ cancelled: true })));
    this.queue = p.catch(() => {});
    return p;
  }
  cancel() { this.gen++; this.send('stop'); }
  async search(fen, goCmd, mpv, skill) {
    if (this.skill !== skill) { this.send(`setoption name Skill Level value ${skill}`); this.skill = skill; }
    if (this.mpv !== mpv) { this.send(`setoption name MultiPV value ${mpv}`); this.mpv = mpv; }
    this.send('position fen ' + fen);
    const infos = new Map();
    const collect = line => {
      if (!line.startsWith('info') || !line.includes(' pv ')) return;
      const tok = line.split(' '), get = k => tok[tok.indexOf(k) + 1];
      const mp = tok.includes('multipv') ? +get('multipv') : 1;
      const si = tok.indexOf('score'); if (si < 0) return;
      const kind = tok[si + 1], val = +tok[si + 2];
      const pv = tok.slice(tok.indexOf('pv') + 1);
      infos.set(mp, { kind, val, pv, depth: +get('depth') });
    };
    this.listeners.push(collect);
    const done = this.waitFor(l => l.startsWith('bestmove'));
    this.send(goCmd);
    const bm = await done;
    this.listeners.splice(this.listeners.indexOf(collect), 1);
    return { infos, bestmove: bm.split(' ')[1] };
  }
  // engine v0 contract: [{move, pv, score}] with score from White's view
  lines(pos, multipv = 2, rootMoves = null, depth = null) {
    depth = depth || this.depth;
    const fen = pos.fen();
    const key = `${fen}|${multipv}|${depth}|${rootMoves ? rootMoves.map(m => m.uci()).join(',') : ''}`;
    if (this.cache.has(key)) return Promise.resolve(this.cache.get(key));
    return this.run(async () => {
      if (this.cache.has(key)) return this.cache.get(key);
      const go = `go depth ${depth}` + (rootMoves ? ' searchmoves ' + rootMoves.map(m => m.uci()).join(' ') : '');
      const { infos } = await this.search(fen, go, multipv, 20);
      const white = pos.turn;
      const out = [...infos.keys()].sort((a, b) => a - b).map(k => {
        const i = infos.get(k), sgn = white ? 1 : -1;
        const score = i.kind === 'mate' ? { mate: sgn * i.val } : { cp: sgn * i.val };
        const pv = i.pv.map(Move.fromUci);
        return { move: pv[0], pv, score };
      }).filter(l => l.pv.length);
      this.cache.set(key, out);
      return out;
    });
  }
  // for play: a move at a given strength
  play(pos, { skill = 20, depth = 12, movetime = null }) {
    return this.run(async () => {
      const go = movetime ? `go depth ${depth} movetime ${movetime}` : `go depth ${depth}`;
      const { bestmove } = await this.search(pos.fen(), go, 1, skill);
      return bestmove && bestmove !== '(none)' ? Move.fromUci(bestmove) : null;
    });
  }
}

export function workerTransport(url) {
  const w = new Worker(url); let cb = () => {};
  w.onmessage = e => { const d = typeof e.data === 'string' ? e.data : String(e.data); for (const l of d.split('\n')) if (l) cb(l); };
  return { post: c => w.postMessage(c), onLine: f => { cb = f; }, worker: w };
}
