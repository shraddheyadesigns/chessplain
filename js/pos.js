// Chess core that mirrors python-chess behaviour (move order, SAN, FEN, pins, attacks)
// so the review port gives the same answers as engine v0. Squares: a1=0 ... h8=63.
export const WHITE = true, BLACK = false;
export const FILES = 'abcdefgh';
export const sqName = s => FILES[s & 7] + ((s >> 3) + 1);
export const parseSq = n => FILES.indexOf(n[0]) + 8 * (parseInt(n[1]) - 1);
export const fileOf = s => s & 7, rankOf = s => s >> 3;
export const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
export const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const KN = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const KG = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]], ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const on = (f, r) => f >= 0 && f < 8 && r >= 0 && r < 8;
const colorOf = p => p === p.toUpperCase();          // true = white
const typeOf = p => p.toLowerCase();

export class Move {
  constructor(from, to, promo = null) { this.from = from; this.to = to; this.promo = promo; }
  uci() { return sqName(this.from) + sqName(this.to) + (this.promo || ''); }
  eq(m) { return m && m.from === this.from && m.to === this.to && (m.promo || null) === (this.promo || null); }
  static fromUci(u) { return new Move(parseSq(u.slice(0, 2)), parseSq(u.slice(2, 4)), u[4] || null); }
}

export class Pos {
  constructor(fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1') { this.setFen(fen); }
  setFen(fen) {
    const [b, t, c, ep, h, f] = fen.trim().split(/\s+/);
    this.sq = new Array(64).fill(null);
    let r = 7, fl = 0;
    for (const ch of b) {
      if (ch === '/') { r--; fl = 0; } else if (/\d/.test(ch)) fl += +ch; else { this.sq[r * 8 + fl] = ch; fl++; }
    }
    this.turn = t !== 'b';
    this.castle = c && c !== '-' ? c : '';
    this.ep = ep && ep !== '-' ? parseSq(ep) : null;
    this.half = h ? +h : 0; this.full = f ? +f : 1;
    this.stack = [];
  }
  copy(stack = false) {
    const p = Object.create(Pos.prototype);
    p.sq = this.sq.slice(); p.turn = this.turn; p.castle = this.castle; p.ep = this.ep; p.half = this.half; p.full = this.full;
    p.stack = stack ? this.stack.slice() : [];
    return p;
  }
  at(s) { return this.sq[s]; }
  pieceType(s) { const p = this.sq[s]; return p ? typeOf(p) : null; }
  colorAt(s) { const p = this.sq[s]; return p ? colorOf(p) : null; }
  king(color) { const k = color ? 'K' : 'k'; const i = this.sq.indexOf(k); return i < 0 ? null : i; }
  ply() { return 2 * (this.full - 1) + (this.turn ? 0 : 1); }

  // ---- attacks (python attacks_mask semantics)
  attacks(s) {
    const p = this.sq[s]; if (!p) return [];
    const t = typeOf(p), c = colorOf(p), f = s & 7, r = s >> 3, out = [];
    const step = ds => { for (const [df, dr] of ds) if (on(f + df, r + dr)) out.push((r + dr) * 8 + f + df); };
    const slide = ds => { for (const [df, dr] of ds) { let ff = f + df, rr = r + dr; while (on(ff, rr)) { const q = rr * 8 + ff; out.push(q); if (this.sq[q]) break; ff += df; rr += dr; } } };
    if (t === 'p') { const d = c ? 1 : -1; for (const df of [-1, 1]) if (on(f + df, r + d)) out.push((r + d) * 8 + f + df); }
    else if (t === 'n') step(KN); else if (t === 'k') step(KG);
    else if (t === 'b') slide(DIAG); else if (t === 'r') slide(ORTH); else if (t === 'q') { slide(DIAG); slide(ORTH); }
    return out.sort((a, b) => a - b);
  }
  // Who of `color` attacks square s. Looks outward from s (knight jumps, king steps, pawn diagonals, sliding rays)
  // instead of generating every piece's attacks: same answer, far less work. `first` stops at the first attacker.
  _attackersOf(color, s, first) {
    const sq = this.sq, f = s & 7, r = s >> 3, out = [];
    const P = color ? 'P' : 'p', N = color ? 'N' : 'n', B = color ? 'B' : 'b', R = color ? 'R' : 'r', Q = color ? 'Q' : 'q', K = color ? 'K' : 'k';
    const pr = r + (color ? -1 : 1);   // a white pawn attacks upwards, so it stands one rank below s
    if (pr >= 0 && pr < 8) for (const df of [-1, 1]) { const ff = f + df; if (ff >= 0 && ff < 8 && sq[pr * 8 + ff] === P) { if (first) return [pr * 8 + ff]; out.push(pr * 8 + ff); } }
    for (const [df, dr] of KN) { const ff = f + df, rr = r + dr; if (on(ff, rr) && sq[rr * 8 + ff] === N) { if (first) return [rr * 8 + ff]; out.push(rr * 8 + ff); } }
    for (const [df, dr] of KG) { const ff = f + df, rr = r + dr; if (on(ff, rr) && sq[rr * 8 + ff] === K) { if (first) return [rr * 8 + ff]; out.push(rr * 8 + ff); } }
    for (let d = 0; d < 8; d++) {
      const [df, dr] = d < 4 ? DIAG[d] : ORTH[d - 4], a = d < 4 ? B : R;
      let ff = f + df, rr = r + dr;
      while (on(ff, rr)) { const q = rr * 8 + ff, p = sq[q]; if (p) { if (p === a || p === Q) { if (first) return [q]; out.push(q); } break; } ff += df; rr += dr; }
    }
    return out.length > 1 ? out.sort((a, b) => a - b) : out;
  }
  attackers(color, s) { return this._attackersOf(color, s, false); }   // ascending, like SquareSet iteration
  isAttackedBy(color, s) { return this._attackersOf(color, s, true).length > 0; }
  checkers() { const k = this.king(this.turn); return k == null ? [] : this.attackers(!this.turn, k); }
  isCheck() { const k = this.king(this.turn); return k != null && this.isAttackedBy(!this.turn, k); }

  // ---- pins (python pin_mask semantics: full line through king and sniper)
  pinRay(color, s) {
    const king = this.king(color); if (king == null) return null;
    const kf = king & 7, kr = king >> 3, sf = s & 7, sr = s >> 3;
    const groups = [
      { lines: [[0, 1]], same: () => sf === kf, sliders: 'rq' },
      { lines: [[1, 0]], same: () => sr === kr, sliders: 'rq' },
      { lines: [[1, 1], [1, -1]], same: () => Math.abs(sf - kf) === Math.abs(sr - kr) && s !== king, sliders: 'bq' },
    ];
    for (const g of groups) {
      if (!g.same()) continue;
      // snipers on the full line(s) through the king, scanned high to low
      const lineSq = new Set();
      for (const [df, dr] of g.lines) for (const sg of [1, -1]) { let ff = kf + df * sg, rr = kr + dr * sg; while (on(ff, rr)) { lineSq.add(rr * 8 + ff); ff += df * sg; rr += dr * sg; } }
      const snipers = [...lineSq].filter(q => { const p = this.sq[q]; return p && colorOf(p) !== color && g.sliders.includes(typeOf(p)); }).sort((a, b) => b - a);
      for (const sn of snipers) {
        const btw = between(sn, king);
        const occ = btw.filter(q => this.sq[q] || q === s);
        if (occ.length === 1 && occ[0] === s) return fullLine(king, sn);
      }
      break;
    }
    return null;
  }
  isPinned(color, s) { return this.pinRay(color, s) !== null; }

  // ---- move generation in python-chess order
  pseudo(fromMask = null, toMask = null) {
    const us = this.turn, out = [];
    const okF = s => !fromMask || fromMask.has(s), okT = s => !toMask || toMask.has(s);
    for (let s = 63; s >= 0; s--) {
      const p = this.sq[s]; if (!p || colorOf(p) !== us || typeOf(p) === 'p' || !okF(s)) continue;
      const tg = this.attacks(s).filter(q => !(this.sq[q] && colorOf(this.sq[q]) === us) && okT(q)).sort((a, b) => b - a);
      for (const q of tg) out.push(new Move(s, q));
    }
    const k = this.king(us);
    if (k != null && okF(k)) out.push(...this.castling(toMask));
    const pawns = []; for (let s = 63; s >= 0; s--) { const p = this.sq[s]; if (p && colorOf(p) === us && typeOf(p) === 'p' && okF(s)) pawns.push(s); }
    const PR = ['q', 'r', 'b', 'n'];
    for (const s of pawns) {
      const tg = this.attacks(s).filter(q => this.sq[q] && colorOf(this.sq[q]) !== us && okT(q)).sort((a, b) => b - a);
      for (const q of tg) { if ((q >> 3) === 0 || (q >> 3) === 7) for (const pr of PR) out.push(new Move(s, q, pr)); else out.push(new Move(s, q)); }
    }
    const d = us ? 8 : -8, singles = [], doubles = [];
    for (const s of pawns) {
      const q = s + d; if (q < 0 || q > 63 || this.sq[q]) continue;
      singles.push(q);
      const q2 = q + d, r2 = q >> 3;
      if ((us && r2 === 2) || (!us && r2 === 5)) if (!this.sq[q2]) doubles.push(q2);
    }
    for (const q of singles.filter(okT).sort((a, b) => b - a)) { const s = q - d; if ((q >> 3) === 0 || (q >> 3) === 7) for (const pr of PR) out.push(new Move(s, q, pr)); else out.push(new Move(s, q)); }
    for (const q of doubles.filter(okT).sort((a, b) => b - a)) out.push(new Move(q - 2 * d, q));
    if (this.ep != null && okT(this.ep)) out.push(...this.epMoves(fromMask));
    return out;
  }
  epMoves(fromMask = null) {
    const out = [], ep = this.ep, us = this.turn;
    if (ep == null || this.sq[ep]) return out;
    const behind = ep + (us ? -8 : 8);
    if (!this.sq[behind] || this.sq[behind] !== (us ? 'p' : 'P')) return out;
    const cands = [];
    for (const df of [-1, 1]) { const f = (ep & 7) + df, r = (ep >> 3) + (us ? -1 : 1); if (on(f, r)) { const q = r * 8 + f; if (this.sq[q] === (us ? 'P' : 'p') && (!fromMask || fromMask.has(q))) cands.push(q); } }
    for (const q of cands.sort((a, b) => b - a)) out.push(new Move(q, ep));
    return out;
  }
  castling(toMask) {
    const us = this.turn, out = [], k = this.king(us), r = us ? 0 : 7;
    if (k !== r * 8 + 4 || this.isCheck()) return out;
    const opts = [[us ? 'K' : 'k', 7, [5, 6], [5, 6], 6], [us ? 'Q' : 'q', 0, [1, 2, 3], [3, 2], 2]];
    for (const [flag, rf, empty, safe, kt] of opts) {
      if (!this.castle.includes(flag) || this.sq[r * 8 + rf] !== (us ? 'R' : 'r')) continue;
      if (empty.some(f => this.sq[r * 8 + f])) continue;
      if (safe.some(f => this.isAttackedBy(!us, r * 8 + f))) continue;
      const m = new Move(k, r * 8 + kt); m.castle = true;
      if (!toMask || toMask.has(m.to) || toMask.has(r * 8 + rf)) out.push(m);
    }
    return out;
  }
  legal() {
    if (this._legal) return this._legal;
    const us = this.turn, k = this.king(us);
    let cands;
    const chk = k == null ? [] : this.attackers(!us, k);
    if (chk.length) {
      cands = [];
      for (const q of this.attacks(k).filter(q => !(this.sq[q] && colorOf(this.sq[q]) === us)).sort((a, b) => b - a)) cands.push(new Move(k, q));
      if (chk.length === 1) {
        const target = new Set([...between(k, chk[0]), chk[0]]);
        const nonKing = { has: s => s !== k };
        const save = this.ep; let epTarget = false;
        if (this.ep != null && target.has(this.ep)) epTarget = true;
        this.ep = epTarget ? this.ep : null;
        cands.push(...this.pseudo(nonKing, target));
        this.ep = save;
        if (this.ep != null && !target.has(this.ep) && this.ep + (us ? -8 : 8) === chk[0]) cands.push(...this.epMoves());
      }
    } else cands = this.pseudo();
    this._legal = cands.filter(m => this.safe(m));
    return this._legal;
  }
  safe(m) {
    const b = this.copy(); b._push(m);
    const k = b.king(this.turn);
    return k == null || !b.isAttackedBy(!this.turn, k);
  }
  isLegal(m) { return this.legal().some(x => x.eq(m)); }
  find(m) { return this.legal().find(x => x.eq(m)); }

  // ---- making moves
  _push(m) {
    const p = this.sq[m.from], t = typeOf(p), us = colorOf(p);
    const epCap = t === 'p' && m.to === this.ep && !this.sq[m.to] && (m.to & 7) !== (m.from & 7);
    const cap = this.sq[m.to] || epCap;
    this._legal = null;
    if (epCap) this.sq[m.to + (us ? -8 : 8)] = null;
    this.sq[m.to] = m.promo ? (us ? m.promo.toUpperCase() : m.promo) : p;
    this.sq[m.from] = null;
    if (t === 'k' && Math.abs((m.to & 7) - (m.from & 7)) === 2) {
      const r = m.from >> 3, kside = (m.to & 7) === 6;
      this.sq[r * 8 + (kside ? 5 : 3)] = this.sq[r * 8 + (kside ? 7 : 0)]; this.sq[r * 8 + (kside ? 7 : 0)] = null;
    }
    let c = this.castle;
    const strip = s => { if (s === 0) c = c.replace('Q', ''); if (s === 7) c = c.replace('K', ''); if (s === 56) c = c.replace('q', ''); if (s === 63) c = c.replace('k', ''); };
    if (t === 'k') c = us ? c.replace(/[KQ]/g, '') : c.replace(/[kq]/g, '');
    strip(m.from); strip(m.to);
    this.castle = c;
    this.ep = t === 'p' && Math.abs(m.to - m.from) === 16 ? (m.from + m.to) / 2 : null;
    this.half = t === 'p' || cap ? 0 : this.half + 1;
    if (!us) this.full++;
    this.turn = !this.turn;
  }
  push(m) { this.stack.push(m); this._push(m); return this; }
  pushNull() { this._legal = null; this.ep = null; this.turn = !this.turn; this.half++; return this; }

  isCapture(m) { return !!this.sq[m.to] || this.isEp(m); }
  isEp(m) { return this.pieceType(m.from) === 'p' && m.to === this.ep && !this.sq[m.to] && (m.to & 7) !== (m.from & 7); }
  givesCheck(m) { const b = this.copy(); b._push(m); return b.isCheck(); }
  isCheckmate() { return this.isCheck() && !this.hasLegal(); }
  isStalemate() { return !this.isCheck() && !this.hasLegal(); }
  // "is there any legal move?" without building the whole list (mate/stalemate tests run on every SAN)
  hasLegal() {
    if (this._legal) return this._legal.length > 0;
    const k = this.king(this.turn);
    if (k != null && !this.isAttackedBy(!this.turn, k)) { for (const m of this.pseudo()) if (this.safe(m)) return true; return false; }
    return this.legal().length > 0;
  }
  insufficient(color) {
    const mine = [], theirs = [];
    for (let s = 0; s < 64; s++) { const p = this.sq[s]; if (!p) continue; (colorOf(p) === color ? mine : theirs).push([typeOf(p), s]); }
    if (mine.some(([t]) => 'prq'.includes(t))) return false;
    if (mine.some(([t]) => t === 'n')) return mine.length <= 2 && !theirs.some(([t]) => t !== 'k' && t !== 'q');
    if (mine.some(([t]) => t === 'b')) {
      const bs = []; for (let s = 0; s < 64; s++) if (this.sq[s] && typeOf(this.sq[s]) === 'b') bs.push(s);
      const dark = s => ((s & 7) + (s >> 3)) % 2 === 0;
      const same = bs.every(dark) || bs.every(s => !dark(s));
      const any = t => this.sq.some(p => p && typeOf(p) === t);
      return same && !any('p') && !any('n');
    }
    return true;
  }
  isInsufficient() { return this.insufficient(true) && this.insufficient(false); }
  isGameOver() { return this.isCheckmate() || this.isStalemate() || this.isInsufficient() || this.half >= 150; }

  // ---- notation
  boardFen() {
    let s = '';
    for (let r = 7; r >= 0; r--) { let e = 0; for (let f = 0; f < 8; f++) { const p = this.sq[r * 8 + f]; if (!p) e++; else { if (e) s += e; e = 0; s += p; } } if (e) s += e; if (r) s += '/'; }
    return s;
  }
  legalEp() { if (this.ep == null) return null; return this.legal().some(m => m.to === this.ep && this.isEp(m)) ? this.ep : null; }
  castleStr() { const c = ['K', 'Q', 'k', 'q'].filter(x => this.castle.includes(x)).join(''); return c || '-'; }
  epd() { const e = this.legalEp(); return `${this.boardFen()} ${this.turn ? 'w' : 'b'} ${this.castleStr()} ${e == null ? '-' : sqName(e)}`; }
  fen() { return `${this.epd()} ${this.half} ${this.full}`; }
  san(m) {
    const p = this.sq[m.from], t = typeOf(p);
    let s;
    if (t === 'k' && Math.abs((m.to & 7) - (m.from & 7)) === 2) s = (m.to & 7) === 6 ? 'O-O' : 'O-O-O';
    else {
      const cap = this.isCapture(m);
      if (t === 'p') { s = cap ? FILES[m.from & 7] + 'x' : ''; s += sqName(m.to); if (m.promo) s += '=' + m.promo.toUpperCase(); }
      else {
        s = t.toUpperCase();
        const others = this.legal().filter(x => x.to === m.to && x.from !== m.from && this.sq[x.from] === p).map(x => x.from);
        if (others.length) {
          let row = false, col = false;
          if (others.some(o => (o >> 3) === (m.from >> 3))) col = true;
          if (others.some(o => (o & 7) === (m.from & 7))) row = true; else col = true;
          if (col) s += FILES[m.from & 7]; if (row) s += (m.from >> 3) + 1;
        }
        if (cap) s += 'x';
        s += sqName(m.to);
      }
    }
    const b = this.copy(); b._push(m);
    if (b.isCheckmate()) s += '#'; else if (b.isCheck()) s += '+';
    return s;
  }
  parseSan(san) {
    let w = san.trim().replace(/[+#!?]+$/, '').replace(/^0-0-0/, 'O-O-O').replace(/^0-0/, 'O-O');
    if (w === 'O-O' || w === 'O-O-O') {
      const m = this.legal().find(x => this.pieceType(x.from) === 'k' && Math.abs((x.to & 7) - (x.from & 7)) === 2 && ((x.to & 7) === 6) === (w === 'O-O'));
      if (m) return m; throw new Error('illegal ' + san);
    }
    const g = w.match(/^([NBRQK])?([a-h])?([1-8])?x?([a-h][1-8])(?:=?([NBRQnbrq]))?$/);
    if (!g) throw new Error('bad san ' + san);
    const t = (g[1] || 'P').toLowerCase(), to = parseSq(g[4]), promo = g[5] ? g[5].toLowerCase() : null;
    const c = this.legal().filter(x => x.to === to && this.pieceType(x.from) === t && (x.promo || null) === (t === 'p' ? (promo || null) : null)
      && (!g[2] || FILES[x.from & 7] === g[2]) && (!g[3] || (x.from >> 3) + 1 === +g[3]));
    if (c.length === 1) return c[0];
    throw new Error((c.length ? 'ambiguous ' : 'illegal ') + san + ' in ' + this.fen());
  }
  variationSan(moves) {
    const b = this.copy(), out = [];
    for (const m of moves) {
      if (!b.isLegal(m)) break;
      const s = b.san(m);
      if (b.turn) out.push(`${b.full}. ${s}`); else if (!out.length) out.push(`${b.full}...${s}`); else out.push(s);
      b._push(m);
    }
    return out.join(' ');
  }
  pieces() { const out = []; for (let s = 0; s < 64; s++) if (this.sq[s]) out.push([s, this.sq[s]]); return out; }
}

export function between(a, b) {
  const af = a & 7, ar = a >> 3, bf = b & 7, br = b >> 3;
  const df = Math.sign(bf - af), dr = Math.sign(br - ar);
  if (!(af === bf || ar === br || Math.abs(af - bf) === Math.abs(ar - br)) || a === b) return [];
  const out = []; let f = af + df, r = ar + dr;
  while (f !== bf || r !== br) { out.push(r * 8 + f); f += df; r += dr; }
  return out;
}
function fullLine(a, b) {
  const af = a & 7, ar = a >> 3, bf = b & 7, br = b >> 3;
  const df = Math.sign(bf - af), dr = Math.sign(br - ar), out = new Set([a]);
  for (const sg of [1, -1]) { let f = af + df * sg, r = ar + dr * sg; while (on(f, r)) { out.add(r * 8 + f); f += df * sg; r += dr * sg; } }
  return [...out].sort((x, y) => x - y);
}

// python-style rounding: correct rounding of the exact binary value, half-even on exact ties
export function pyRound(x, d) {
  if (d === 0) { const fl = Math.floor(x); if (x - fl === 0.5) return fl % 2 === 0 ? fl : fl + 1; return Number(x.toFixed(0)); }
  if (d === 1 && Number.isInteger(x * 4) && !Number.isInteger(x * 2)) {
    const lo = Math.floor(x * 10), hi = lo + 1; return (lo % 2 === 0 ? lo : hi) / 10;
  }
  return Number(x.toFixed(d));
}
export const fix0 = x => String(pyRound(x, 0));
