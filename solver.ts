// Rubik's Cube solver v2 — two-phase Kociemba, written from scratch.
// Design: coordinate-only phase-1 search (no cubie apply/undo per node).
// Spec source: kit baselines/two-phase/cube.mjs (facelet order, BASIC turns).
// NEVER read v1 source; this file is an independent reimplementation.

export const FACES = 'URFDLB';

// ---- cubie model (from the kit spec) ----
const URF = 0, UFL = 1, ULB = 2, UBR = 3, DFR = 4, DLF = 5, DBL = 6, DRB = 7;
const UR = 0, UF = 1, UL = 2, UB = 3, DR = 4, DF = 5, DL = 6, DB = 7, FR = 8, FL = 9, BL = 10, BR = 11;

export const BASIC = Object.freeze([
  { cp: [UBR, URF, UFL, ULB, DFR, DLF, DBL, DRB], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [UB, UR, UF, UL, DR, DF, DL, DB, FR, FL, BL, BR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [DFR, UFL, ULB, URF, DRB, DLF, DBL, UBR], co: [2, 0, 0, 1, 1, 0, 0, 2], ep: [FR, UF, UL, UB, BR, DF, DL, DB, DR, FL, BL, UR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [UFL, DLF, ULB, UBR, URF, DFR, DBL, DRB], co: [1, 2, 0, 0, 2, 1, 0, 0], ep: [UR, FL, UL, UB, DR, FR, DL, DB, UF, DF, BL, BR], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  { cp: [URF, UFL, ULB, UBR, DLF, DBL, DRB, DFR], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [UR, UF, UL, UB, DF, DL, DB, DR, FR, FL, BL, BR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [URF, ULB, DBL, UBR, DFR, UFL, DLF, DRB], co: [0, 1, 2, 0, 0, 2, 1, 0], ep: [UR, UF, BL, UB, DR, DF, FL, DB, FR, UL, DL, BR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [URF, UFL, UBR, DRB, DFR, DLF, ULB, DBL], co: [0, 0, 1, 2, 0, 0, 2, 1], ep: [UR, UF, UL, BR, DR, DF, DL, BL, FR, FL, UB, DB], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
]);

const fIdx = (face: string, n: number): number => 9 * FACES.indexOf(face) + n - 1;
export const CORNER_FACELET: number[][] = [
  [fIdx('U', 9), fIdx('R', 1), fIdx('F', 3)], [fIdx('U', 7), fIdx('F', 1), fIdx('L', 3)],
  [fIdx('U', 1), fIdx('L', 1), fIdx('B', 3)], [fIdx('U', 3), fIdx('B', 1), fIdx('R', 3)],
  [fIdx('D', 3), fIdx('F', 9), fIdx('R', 7)], [fIdx('D', 1), fIdx('L', 9), fIdx('F', 7)],
  [fIdx('D', 7), fIdx('B', 9), fIdx('L', 7)], [fIdx('D', 9), fIdx('R', 9), fIdx('B', 7)],
];
export const EDGE_FACELET: number[][] = [
  [fIdx('U', 6), fIdx('R', 2)], [fIdx('U', 8), fIdx('F', 2)], [fIdx('U', 4), fIdx('L', 2)], [fIdx('U', 2), fIdx('B', 2)],
  [fIdx('D', 6), fIdx('R', 8)], [fIdx('D', 2), fIdx('F', 8)], [fIdx('D', 4), fIdx('L', 8)], [fIdx('D', 8), fIdx('B', 8)],
  [fIdx('F', 6), fIdx('R', 4)], [fIdx('F', 4), fIdx('L', 6)], [fIdx('B', 6), fIdx('L', 4)], [fIdx('B', 4), fIdx('R', 6)],
];
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

export class Cube {
  cp: number[];
  co: number[];
  ep: number[];
  eo: number[];
  constructor(o?: { cp: number[]; co: number[]; ep: number[]; eo: number[] }) {
    this.cp = o ? o.cp.slice() : [0, 1, 2, 3, 4, 5, 6, 7];
    this.co = o ? o.co.slice() : [0, 0, 0, 0, 0, 0, 0, 0];
    this.ep = o ? o.ep.slice() : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    this.eo = o ? o.eo.slice() : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  }
  clone(): Cube { return new Cube(this); }
  cornerMultiply(m: { cp: number[]; co: number[] }): Cube {
    const cp = new Array(8);
    const co = new Array(8);
    for (let to = 0; to < 8; to++) {
      const from = m.cp[to];
      cp[to] = this.cp[from];
      co[to] = (this.co[from] + m.co[to]) % 3;
    }
    this.cp = cp; this.co = co;
    return this;
  }
  edgeMultiply(m: { ep: number[]; eo: number[] }): Cube {
    const ep = new Array(12);
    const eo = new Array(12);
    for (let to = 0; to < 12; to++) {
      const from = m.ep[to];
      ep[to] = this.ep[from];
      eo[to] = (this.eo[from] + m.eo[to]) % 2;
    }
    this.ep = ep; this.eo = eo;
    return this;
  }
  turn(m: number): Cube {
    const face = BASIC[(m / 3) | 0];
    for (let k = 0; k <= m % 3; k++) this.cornerMultiply(face).edgeMultiply(face);
    return this;
  }
  apply(moves: number[]): Cube {
    for (const m of moves) this.turn(m);
    return this;
  }
  isSolved(): boolean {
    for (let i = 0; i < 8; i++) if (this.cp[i] !== i || this.co[i] !== 0) return false;
    for (let i = 0; i < 12; i++) if (this.ep[i] !== i || this.eo[i] !== 0) return false;
    return true;
  }
  toFacelets(): string {
    const out = new Array(54);
    for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
    for (let i = 0; i < 8; i++) for (let n = 0; n < 3; n++) out[CORNER_FACELET[i][(n + this.co[i]) % 3]] = CORNER_COLOR[this.cp[i]][n];
    for (let i = 0; i < 12; i++) for (let n = 0; n < 2; n++) out[EDGE_FACELET[i][(n + this.eo[i]) % 2]] = EDGE_COLOR[this.ep[i]][n];
    return out.join('');
  }
  static fromFacelets(s: string): Cube | null {
    if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
    for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
    const c = new Cube();
    const seenC = new Set<number>();
    for (let i = 0; i < 8; i++) {
      let ori = 0;
      while (ori < 3 && s[CORNER_FACELET[i][ori]] !== 'U' && s[CORNER_FACELET[i][ori]] !== 'D') ori++;
      if (ori === 3) return null;
      const col1 = s[CORNER_FACELET[i][(ori + 1) % 3]];
      const col2 = s[CORNER_FACELET[i][(ori + 2) % 3]];
      const j = CORNER_COLOR.findIndex((cc) => cc[0] === s[CORNER_FACELET[i][ori]] && cc[1] === col1 && cc[2] === col2);
      if (j < 0 || seenC.has(j)) return null;
      seenC.add(j);
      c.cp[i] = j;
      c.co[i] = ori;
    }
    const seenE = new Set<number>();
    for (let i = 0; i < 12; i++) {
      const a = s[EDGE_FACELET[i][0]];
      const b = s[EDGE_FACELET[i][1]];
      let j = EDGE_COLOR.findIndex((ec) => ec[0] === a && ec[1] === b);
      let o = 0;
      if (j < 0) {
        j = EDGE_COLOR.findIndex((ec) => ec[0] === b && ec[1] === a);
        o = 1;
      }
      if (j < 0 || seenE.has(j)) return null;
      seenE.add(j);
      c.ep[i] = j;
      c.eo[i] = o;
    }
    if (c.toFacelets() !== s) return null;
    return c;
  }
  inverse(): Cube {
    const c = new Cube();
    for (let i = 0; i < 8; i++) {
      c.cp[this.cp[i]] = i;
      c.co[this.cp[i]] = (3 - this.co[i]) % 3;
    }
    for (let i = 0; i < 12; i++) {
      c.ep[this.ep[i]] = i;
      c.eo[this.ep[i]] = this.eo[i];
    }
    return c;
  }
}

export const moveName = (m: number): string => FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];
export function invertMoves(moves: number[]): number[] {
  const out = new Array(moves.length);
  for (let i = 0; i < moves.length; i++) {
    const m = moves[moves.length - 1 - i];
    out[i] = (m / 3 | 0) * 3 + (m % 3 === 1 ? 1 : 2 - (m % 3));
  }
  return out;
}

// The 18 moves as cubie transforms, built by composing BASIC face turns.
export const MOVE18: { cp: number[]; co: number[]; ep: number[]; eo: number[] }[] = (() => {
  const out = [];
  for (let face = 0; face < 6; face++) {
    for (let power = 0; power < 3; power++) {
      const c = new Cube();
      for (let k = 0; k <= power; k++) c.cornerMultiply(BASIC[face]).edgeMultiply(BASIC[face]);
      out.push({ cp: c.cp, co: c.co, ep: c.ep, eo: c.eo });
    }
  }
  return out;
})();

// ---- coordinates ----
const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
const POW3 = [1, 3, 9, 27, 81, 243, 729];
function CNK(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  if (k === 0 || k === n) return 1;
  let r = 1;
  for (let i = 0; i < k; i++) r = (r * (n - i)) / (i + 1);
  return r;
}

export function twistOf(c: Cube): number {
  let t = 0;
  for (let i = 0; i < 7; i++) t += c.co[i] * POW3[i];
  return t;
}
export function flipOf(c: Cube): number {
  let v = 0;
  for (let i = 0; i < 11; i++) v += c.eo[i] * (1 << i);
  return v;
}
export function sliceOf(c: Cube): number {
  const pos: number[] = [];
  for (let i = 0; i < 12; i++) if (c.ep[i] >= 8) pos.push(i);
  // pos has 4 entries ascending: p0<p1<p2<p3
  const rank = CNK(pos[3], 4) + CNK(pos[2], 3) + CNK(pos[1], 2) + CNK(pos[0], 1);
  return 494 - rank;
}
export function cpIndexOf(cp: number[]): number {
  let idx = 0;
  for (let i = 0; i < 8; i++) {
    let cnt = 0;
    for (let j = i + 1; j < 8; j++) if (cp[j] < cp[i]) cnt++;
    idx += cnt * FACT[7 - i];
  }
  return idx;
}
export function ep8IndexOf(ep: number[]): number {
  let idx = 0;
  for (let i = 0; i < 8; i++) {
    let cnt = 0;
    for (let j = i + 1; j < 8; j++) if (ep[j] < ep[i]) cnt++;
    idx += cnt * FACT[7 - i];
  }
  return idx;
}
export function seIndexOf(ep: number[]): number {
  let idx = 0;
  for (let i = 0; i < 4; i++) {
    let cnt = 0;
    for (let j = i + 1; j < 4; j++) if (ep[8 + j] < ep[8 + i]) cnt++;
    idx += cnt * FACT[3 - i];
  }
  return idx;
}
export function cpOf(c: Cube): number { return cpIndexOf(c.cp); }
export function ep8Of(c: Cube): number { return ep8IndexOf(c.ep); }
export function seOf(c: Cube): number { return seIndexOf(c.ep); }

// Fold a move path over the (cp, ep) arrays and return the phase-2 start
// coordinates (cp, ep8, se). Uses the MOVE18 permutation tables directly on
// plain arrays — no cubie object, no allocation per turn. NOTE: there is no
// separate 18-move table for ep8/se: a general move mixes slice and U/D
// edges, so those two coordinates can only be tracked jointly (via ep).
export function foldPathCoords(cp0: number[], ep0: number[], path: number[]): [number, number, number] {
  let cpA = cp0.slice();
  let cpB = new Array(8);
  let epA = ep0.slice();
  let epB = new Array(12);
  for (let k = 0; k < path.length; k++) {
    const mv = MOVE18[path[k]];
    for (let i = 0; i < 8; i++) cpB[i] = cpA[mv.cp[i]];
    for (let i = 0; i < 12; i++) epB[i] = epA[mv.ep[i]];
    const tc = cpA; cpA = cpB; cpB = tc;
    const te = epA; epA = epB; epB = te;
  }
  return [cpIndexOf(cpA), ep8IndexOf(epA), seIndexOf(epA)];
}

export function cubeFromTwist(t: number): Cube {
  const c = new Cube();
  let sum = 0;
  for (let i = 0; i < 7; i++) { c.co[i] = (t / POW3[i] | 0) % 3; sum += c.co[i]; }
  c.co[7] = (3 - (sum % 3)) % 3;
  return c;
}
export function cubeFromFlip(v: number): Cube {
  const c = new Cube();
  let sum = 0;
  for (let i = 0; i < 11; i++) { c.eo[i] = (v >> i) & 1; sum += c.eo[i]; }
  c.eo[11] = sum % 2;
  return c;
}
export function cubeFromSlice(sl: number): Cube {
  let rank = 494 - sl;
  // find p3>p2>p1>p0 with rank = C(p3,4)+C(p2,3)+C(p1,2)+C(p0,1)
  let p3 = 11;
  while (CNK(p3, 4) > rank) p3--;
  rank -= CNK(p3, 4);
  let p2 = p3 - 1;
  while (CNK(p2, 3) > rank) p2--;
  rank -= CNK(p2, 3);
  let p1 = p2 - 1;
  while (CNK(p1, 2) > rank) p1--;
  rank -= CNK(p1, 2);
  const p0 = rank; // C(p0,1) = p0
  const c = new Cube();
  const slicePos = new Set([p0, p1, p2, p3]);
  let s = 8, u = 0;
  for (let i = 0; i < 12; i++) {
    if (slicePos.has(i)) c.ep[i] = s++;
    else c.ep[i] = u++;
  }
  return c;
}
function unrankPerm(idx: number, n: number): number[] {
  const avail: number[] = [];
  for (let i = 0; i < n; i++) avail.push(i);
  const out = new Array(n);
  let x = idx;
  for (let i = 0; i < n; i++) {
    const f = FACT[n - 1 - i];
    const q = (x / f) | 0;
    x -= q * f;
    out[i] = avail.splice(q, 1)[0];
  }
  return out;
}
export function cubeFromCp(idx: number): Cube {
  const c = new Cube();
  c.cp = unrankPerm(idx, 8);
  return c;
}
export function cubeFromEp8(idx: number): Cube {
  const c = new Cube();
  const p = unrankPerm(idx, 8);
  for (let i = 0; i < 8; i++) c.ep[i] = p[i];
  return c;
}
export function cubeFromSe(idx: number): Cube {
  const c = new Cube();
  const p = unrankPerm(idx, 4);
  for (let i = 0; i < 4; i++) c.ep[8 + i] = 8 + p[i];
  return c;
}

// ---- tables ----
// Phase-2 moves (10): U U2 U' D D2 D' R2 L2 F2 B2
export const P2_MOVES = [0, 1, 2, 9, 10, 11, 4, 13, 7, 16];

export interface Tables {
  twistMove: Uint16Array; // [2187*18]
  flipMove: Uint16Array;  // [2048*18]
  sliceMove: Uint16Array; // [495*18]
  cpMove: Uint16Array;    // [40320*10]
  ep8Move: Uint16Array;   // [40320*10]
  seMove: Uint8Array;     // [24*10]
  prTwSl: Uint8Array;     // [2187*495]
  prFlSl: Uint8Array;     // [2048*495]
  prCpSe: Uint8Array;     // [40320*24]
  prEpSe: Uint8Array;     // [40320*24]
  p2Moves: number[];
}

let cachedTables: Tables | null = null;

function bfsFill(tab: Uint8Array, sizeA: number, sizeB: number, moveA: Uint16Array | Uint8Array, moveB: Uint16Array | Uint8Array, nMoves: number, strideA: number): void {
  tab.fill(255);
  const total = sizeA * sizeB;
  const queue = new Int32Array(total);
  let head = 0, tail = 0;
  tab[0] = 0;
  queue[tail++] = 0;
  while (head < tail) {
    const idx = queue[head++];
    const a = (idx / sizeB) | 0;
    const b = idx - a * sizeB;
    const d = tab[idx] + 1;
    const baseA = a * strideA;
    const baseB = b * strideA;
    for (let m = 0; m < nMoves; m++) {
      const na = moveA[baseA + m];
      const nb = moveB[baseB + m];
      const ni = na * sizeB + nb;
      if (tab[ni] === 255) {
        tab[ni] = d;
        queue[tail++] = ni;
      }
    }
  }
}

export function getTables(): Tables {
  if (cachedTables) return cachedTables;
  const twistMove = new Uint16Array(2187 * 18);
  const flipMove = new Uint16Array(2048 * 18);
  const sliceMove = new Uint16Array(495 * 18);
  for (let t = 0; t < 2187; t++) {
    const base = cubeFromTwist(t);
    for (let m = 0; m < 18; m++) {
      const c = base.clone().turn(m);
      twistMove[t * 18 + m] = twistOf(c);
    }
  }
  for (let v = 0; v < 2048; v++) {
    const base = cubeFromFlip(v);
    for (let m = 0; m < 18; m++) {
      const c = base.clone().turn(m);
      flipMove[v * 18 + m] = flipOf(c);
    }
  }
  for (let s = 0; s < 495; s++) {
    const base = cubeFromSlice(s);
    for (let m = 0; m < 18; m++) {
      const c = base.clone().turn(m);
      sliceMove[s * 18 + m] = sliceOf(c);
    }
  }
  const cpMove = new Uint16Array(40320 * 10);
  const ep8Move = new Uint16Array(40320 * 10);
  const seMove = new Uint8Array(24 * 10);
  for (let i = 0; i < 40320; i++) {
    const base = cubeFromCp(i);
    for (let mi = 0; mi < 10; mi++) {
      const c = base.clone().turn(P2_MOVES[mi]);
      cpMove[i * 10 + mi] = cpOf(c);
    }
  }
  for (let i = 0; i < 40320; i++) {
    const base = cubeFromEp8(i);
    for (let mi = 0; mi < 10; mi++) {
      const c = base.clone().turn(P2_MOVES[mi]);
      ep8Move[i * 10 + mi] = ep8Of(c);
    }
  }
  for (let i = 0; i < 24; i++) {
    const base = cubeFromSe(i);
    for (let mi = 0; mi < 10; mi++) {
      const c = base.clone().turn(P2_MOVES[mi]);
      seMove[i * 10 + mi] = seOf(c);
    }
  }
  const prTwSl = new Uint8Array(2187 * 495);
  const prFlSl = new Uint8Array(2048 * 495);
  const prCpSe = new Uint8Array(40320 * 24);
  const prEpSe = new Uint8Array(40320 * 24);
  bfsFill(prTwSl, 2187, 495, twistMove, sliceMove, 18, 18);
  bfsFill(prFlSl, 2048, 495, flipMove, sliceMove, 18, 18);
  bfsFill(prCpSe, 40320, 24, cpMove, seMove, 10, 10);
  bfsFill(prEpSe, 40320, 24, ep8Move, seMove, 10, 10);
  cachedTables = {
    twistMove, flipMove, sliceMove, cpMove, ep8Move, seMove,
    prTwSl, prFlSl, prCpSe, prEpSe, p2Moves: P2_MOVES,
  };
  return cachedTables;
}

export function h1(T: Tables, tw: number, fl: number, sl: number): number {
  const a = T.prTwSl[tw * 495 + sl];
  const b = T.prFlSl[fl * 495 + sl];
  return a > b ? a : b;
}
export function h2(T: Tables, cp: number, ep: number, se: number): number {
  const a = T.prCpSe[cp * 24 + se];
  const b = T.prEpSe[ep * 24 + se];
  return a > b ? a : b;
}

// ---- search ----
// Shared node budget: deterministic (node counts, never wall clock).
export interface Budget {
  used: number; limit: number;
  p1?: number; p2?: number; // node counters by phase (diagnostics)
  cands?: number; p2calls?: number; p2found?: number; dupes?: number; // candidate counters
}
function budgetLeft(b: Budget): boolean { return b.used < b.limit; }

export interface SolveOptions {
  nodeBudget?: number;   // per solveCube call (direct+inverse share it)
  candCap?: number;      // phase-1 candidates kept per depth
  maxD1?: number;        // max phase-1 depth (12)
  minD1?: number;        // min phase-1 depth (0 = from the heuristic)
  targetLen?: number;    // only accept totals strictly below this (default 99)
  order?: boolean;       // order phase-1 moves by child h1
  p2Cap?: number;        // node cap per phase-2 call (0 = uncapped)
  stats?: SolveStats;    // filled with node/candidate counters (diagnostics)
}

// Phase-2 IDA*: state (cp, ep, se), depth limit `maxD`, returns move indices
// (into P2_MOVES) or null. Budget counted in b; `cap` additionally bounds the
// nodes this one call may spend (0 = no per-call cap).
function phase2(T: Tables, cp: number, ep: number, se: number, maxD: number, b: Budget, cap: number): number[] | null {
  const startH = h2(T, cp, ep, se);
  if (startH > maxD) return null;
  const lb: Budget = { used: 0, limit: cap > 0 ? cap : 1e15 };
  const path: number[] = [];
  for (let limit = startH; limit <= maxD; limit++) {
    path.length = 0;
    const r = p2dfs(T, cp, ep, se, limit, -1, -1, path, b, lb);
    if (r === 1) return path.slice();
    if (r === -1) return null; // budget exhausted
  }
  return null;
}

// returns 1 found, 0 not found at this depth, -1 budget exhausted
function p2dfs(T: Tables, cp: number, ep: number, se: number, depth: number, prevFace: number, prevPow: number, path: number[], b: Budget, lb: Budget): number {
  if (!budgetLeft(b) || !budgetLeft(lb)) return -1;
  b.used++;
  lb.used++;
  if (b.p2 !== undefined) b.p2++;
  const hA = T.prCpSe[cp * 24 + se];
  const hB = T.prEpSe[ep * 24 + se];
  const h = hA > hB ? hA : hB;
  if (h === 0) return 1; // already solved (shorter than depth)
  if (h > depth) return 0;
  for (let mi = 0; mi < 10; mi++) {
    const m = P2_MOVES[mi];
    const face = (m / 3) | 0;
    const pow = m % 3;
    if (face === prevFace) continue;
    // block one order of commuting half-turn pairs (U/D, R/L, F/B)
    if (pow === 1 && prevPow === 1) {
      if ((face === 0 && prevFace === 3) || (face === 3 && prevFace === 0) ||
          (face === 1 && prevFace === 4) || (face === 4 && prevFace === 1) ||
          (face === 2 && prevFace === 5) || (face === 5 && prevFace === 2)) {
        if (face > prevFace) continue;
      }
    }
    const ncp = T.cpMove[cp * 10 + mi];
    const nep = T.ep8Move[ep * 10 + mi];
    const nse = T.seMove[se * 10 + mi];
    const cA = T.prCpSe[ncp * 24 + nse];
    const cB = T.prEpSe[nep * 24 + nse];
    if ((cA > cB ? cA : cB) > depth - 1) continue;
    path.push(mi);
    const r = p2dfs(T, ncp, nep, nse, depth - 1, face, pow, path, b, lb);
    if (r !== 0) return r;
    path.pop();
    if (!budgetLeft(b) || !budgetLeft(lb)) return -1;
  }
  return 0;
}

// Phase-1 IDA* enumerating candidates at depth `d1`. For each candidate found,
// `onCand(path)` is called; enumeration stops when it returns false or the
// candidate cap is hit. Returns 1 if enumeration completed, -1 if budget ran out.
function phase1Enum(
  T: Tables, tw: number, fl: number, sl: number, d1: number, b: Budget,
  candCap: number, order: boolean, onCand: (path: number[]) => boolean,
): number {
  const path: number[] = [];
  let found = 0;
  const res = p1dfs(T, tw, fl, sl, d1, -1, path, b, order, (p) => {
    found++;
    if (found > candCap) return false;
    return onCand(p);
  });
  return res;
}

// returns 1 completed, -1 budget exhausted, 0 stopped by callback
function p1dfs(
  T: Tables, tw: number, fl: number, sl: number, depth: number, prevFace: number,
  path: number[], b: Budget, order: boolean, onCand: (p: number[]) => boolean,
): number {
  if (!budgetLeft(b)) return -1;
  b.used++;
  if (b.p1 !== undefined) b.p1++;
  const hA = T.prTwSl[tw * 495 + sl];
  const hB = T.prFlSl[fl * 495 + sl];
  const h = hA > hB ? hA : hB;
  if (h === 0) {
    return onCand(path) ? 1 : 0;
  }
  if (depth === 0 || h > depth) return 1;
  // move ordering: try children with smallest h1 first (child coords reused)
  if (order) {
    const cand: number[] = [];
    const ch: number[] = [];
    const ctw: number[] = [];
    const cfl: number[] = [];
    const csl: number[] = [];
    const twB = tw * 18, flB = fl * 18, slB = sl * 18;
    const prT = T.prTwSl, prF = T.prFlSl;
    for (let m = 0; m < 18; m++) {
      const face = (m / 3) | 0;
      if (face === prevFace) continue;
      const ntw = T.twistMove[twB + m];
      const nfl = T.flipMove[flB + m];
      const nsl = T.sliceMove[slB + m];
      const a = prT[ntw * 495 + nsl];
      const b2 = prF[nfl * 495 + nsl];
      const hh = a > b2 ? a : b2;
      if (hh > depth - 1) continue;
      // insertion sort by hh (ascending)
      let i = cand.length;
      cand.push(m); ch.push(hh); ctw.push(ntw); cfl.push(nfl); csl.push(nsl);
      while (i > 0 && ch[i - 1] > ch[i]) {
        const tm = cand[i - 1]; cand[i - 1] = cand[i]; cand[i] = tm;
        const th = ch[i - 1]; ch[i - 1] = ch[i]; ch[i] = th;
        const t1 = ctw[i - 1]; ctw[i - 1] = ctw[i]; ctw[i] = t1;
        const t2 = cfl[i - 1]; cfl[i - 1] = cfl[i]; cfl[i] = t2;
        const t3 = csl[i - 1]; csl[i - 1] = csl[i]; csl[i] = t3;
        i--;
      }
    }
    for (let i = 0; i < cand.length; i++) {
      const m = cand[i];
      path.push(m);
      const r = p1dfs(T, ctw[i], cfl[i], csl[i], depth - 1, (m / 3) | 0, path, b, order, onCand);
      path.pop();
      if (r !== 1) return r;
      if (!budgetLeft(b)) return -1;
    }
    return 1;
  }
  const twB = tw * 18, flB = fl * 18, slB = sl * 18;
  const prT = T.prTwSl, prF = T.prFlSl;
  for (let m = 0; m < 18; m++) {
    const face = (m / 3) | 0;
    if (face === prevFace) continue;
    const ntw = T.twistMove[twB + m];
    const nfl = T.flipMove[flB + m];
    const nsl = T.sliceMove[slB + m];
    const a = prT[ntw * 495 + nsl];
    const b2 = prF[nfl * 495 + nsl];
    if ((a > b2 ? a : b2) > depth - 1) continue;
    path.push(m);
    const r = p1dfs(T, ntw, nfl, nsl, depth - 1, face, path, b, order, onCand);
    path.pop();
    if (r !== 1) return r;
    if (!budgetLeft(b)) return -1;
  }
  return 1;
}

// Solve one cube (in its own orientation) with a shared node budget.
// Returns the best move list found, or null.
function solveOriented(T: Tables, cube: Cube, b: Budget, opts: SolveOptions): number[] | null {
  const maxD1 = opts.maxD1 ?? 12;
  const minD1 = opts.minD1 ?? 0;
  const candCap = opts.candCap ?? 60;
  const order = opts.order ?? true;
  const p2Cap = opts.p2Cap ?? 0;
  const tw0 = twistOf(cube), fl0 = flipOf(cube), sl0 = sliceOf(cube);
  let best: number[] | null = null;
  let bestLen = opts.targetLen ?? 99;
  // Dedupe phase-2 start states PER DEPTH only. (A global dedupe across
  // depths is valid only when phase-2 is exact: with a per-call node cap,
  // a failed phase-2 call proves nothing, and retrying the same state at
  // another depth with a different limit can succeed. Global dedupe lost
  // real improvements — reverted 6 Des.)
  const seen = new Set<number>();
  const startH1 = h1(T, tw0, fl0, sl0);
  for (let d1 = Math.max(startH1, minD1); d1 <= maxD1; d1++) {
    if (d1 >= bestLen) break; // phase-2 needs >= 0 more moves
    if (!budgetLeft(b)) break;
    seen.clear();
    const st = phase1Enum(T, tw0, fl0, sl0, d1, b, candCap, order, (p1) => {
      // phase-2 start state: fold the phase-1 path over the (cp, ep) arrays
      // (no cubie object, no allocation per turn).
      const [cp, ep, se] = foldPathCoords(cube.cp, cube.ep, p1);
      if (b.cands !== undefined) b.cands++;
      const key = (cp * 40320 + ep) * 24 + se;
      if (seen.has(key)) { if (b.dupes !== undefined) b.dupes++; return true; }
      seen.add(key);
      const hh2 = h2(T, cp, ep, se);
      if (d1 + hh2 >= bestLen) return true;
      if (b.p2calls !== undefined) b.p2calls++;
      const p2 = phase2(T, cp, ep, se, bestLen - d1 - 1, b, p2Cap);
      if (p2 !== null) {
        if (b.p2found !== undefined) b.p2found++;
        const full = p1.concat(p2.map((mi) => P2_MOVES[mi]));
        if (full.length < bestLen) {
          bestLen = full.length;
          best = full;
        }
      }
      return budgetLeft(b);
    });
    if (st === -1) break;
    if (bestLen <= d1) break; // cannot improve: phase-2 >= 0 and d1 only grows
  }
  return best;
}

export interface SolveStats {
  used: number; p1: number; p2: number;
  cands: number; p2calls: number; p2found: number; dupes: number;
}

// Direct + inverse attempts sharing one node budget. Returns best moves or null.
function solveWithInverse(T: Tables, cube: Cube, b: Budget, opts: SolveOptions): number[] | null {
  b.p1 = 0; b.p2 = 0; b.cands = 0; b.p2calls = 0; b.p2found = 0; b.dupes = 0;
  const direct = solveOriented(T, cube, b, opts);
  let best = direct;
  let bestLen = direct ? direct.length : 99;
  if (budgetLeft(b) && bestLen > 14) {
    const inv = cube.inverse();
    const solInv = solveOriented(T, inv, b, opts);
    if (solInv !== null) {
      const mapped = invertMoves(solInv);
      if (mapped.length < bestLen) { best = mapped; bestLen = mapped.length; }
    }
  }
  return best;
}

export function solveCube(cube: Cube, opts: SolveOptions = {}): number[] | null {
  const T = getTables();
  const budget: Budget = { used: 0, limit: opts.nodeBudget ?? 4000000 };
  const best = solveWithInverse(T, cube, budget, opts);
  if (opts.stats) {
    opts.stats.used = budget.used;
    opts.stats.p1 = budget.p1 ?? 0;
    opts.stats.p2 = budget.p2 ?? 0;
    opts.stats.cands = budget.cands ?? 0;
    opts.stats.p2calls = budget.p2calls ?? 0;
    opts.stats.p2found = budget.p2found ?? 0;
    opts.stats.dupes = budget.dupes ?? 0;
  }
  return best;
}

// ---- rotations (24 orientations from 3D rotation matrices) ----
// A whole-cube rotation in the fixed-centre cubie model is a conjugation:
// geometrically permute the 54 facelets, then relabel colours so the centres
// are canonical again. Implemented via facelet strings + Cube.fromFacelets,
// which keeps the operation a true group automorphism.
interface Rotation {
  facePerm: number[];     // old face -> new face (sticker on old face f moves to facePerm[f])
  invFacePerm: number[];  // new face -> old face
  perm: number[];         // facelet permutation: sticker at facelet i moves to facelet perm[i]
  inverse: number;        // index of the inverse rotation
}

// Facelet (face, row, col) -> 3D position, from the kit's net diagram.
// U: (c-1, r-1, +1)  D: (c-1, 1-r, -1)  F: (c-1, +1, 1-r)
// B: (1-c, -1, 1-r)  R: (+1, 1-c, 1-r)  L: (-1, c-1, 1-r)
function faceletPos(face: number, r: number, c: number): number[] {
  switch (face) {
    case 0: return [c - 1, r - 1, 1];
    case 3: return [c - 1, 1 - r, -1];
    case 2: return [c - 1, 1, 1 - r];
    case 5: return [1 - c, -1, 1 - r];
    case 1: return [1, 1 - c, 1 - r];
    default: return [-1, c - 1, 1 - r];
  }
}

function buildRotations(): Rotation[] {
  // face normals: U=(0,0,1) R=(1,0,0) F=(0,1,0) D=(0,0,-1) L=(-1,0,0) B=(0,-1,0)
  const normals: number[][] = [[0, 0, 1], [1, 0, 0], [0, 1, 0], [0, 0, -1], [-1, 0, 0], [0, -1, 0]];
  const keyOf = (v: number[]): string => v.join(',');
  const normalToFace = new Map<string, number>();
  normals.forEach((n, i) => normalToFace.set(keyOf(n), i));
  // (position, normal) -> facelet index, for the inverse lookup
  const posNormToIdx = new Map<string, number>();
  for (let i = 0; i < 54; i++) {
    const face = (i / 9) | 0;
    const r = ((i % 9) / 3) | 0;
    const c = i % 3;
    posNormToIdx.set(keyOf(faceletPos(face, r, c).concat(normals[face])), i);
  }
  // enumerate rotation matrices: images of ex,ey,ez are signed unit vectors, det +1
  const axes: number[][] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const rotations: Rotation[] = [];
  for (const ix of axes) {
    for (const iy of axes) {
      if (Math.abs(ix[0]) === Math.abs(iy[0]) && Math.abs(ix[1]) === Math.abs(iy[1]) && Math.abs(ix[2]) === Math.abs(iy[2])) continue;
      // iz = ix x iy
      const iz = [
        ix[1] * iy[2] - ix[2] * iy[1],
        ix[2] * iy[0] - ix[0] * iy[2],
        ix[0] * iy[1] - ix[1] * iy[0],
      ];
      const imgs = [ix, iy, iz]; // images of ex, ey, ez
      const applyM = (v: number[]): number[] => [
        v[0] * imgs[0][0] + v[1] * imgs[1][0] + v[2] * imgs[2][0],
        v[0] * imgs[0][1] + v[1] * imgs[1][1] + v[2] * imgs[2][1],
        v[0] * imgs[0][2] + v[1] * imgs[1][2] + v[2] * imgs[2][2],
      ];
      const facePerm = normals.map((n) => normalToFace.get(keyOf(applyM(n))) as number);
      const invFacePerm = [0, 0, 0, 0, 0, 0];
      for (let i = 0; i < 6; i++) invFacePerm[facePerm[i]] = i;
      // facelet permutation: sticker at i moves to perm[i]
      const perm = new Array(54);
      for (let i = 0; i < 54; i++) {
        const face = (i / 9) | 0;
        const r = ((i % 9) / 3) | 0;
        const c = i % 3;
        const p2 = applyM(faceletPos(face, r, c));
        const n2 = applyM(normals[face]);
        perm[i] = posNormToIdx.get(keyOf(p2.concat(n2))) as number;
      }
      rotations.push({ facePerm, invFacePerm, perm, inverse: -1 });
    }
  }
  // rotations[0] must be identity
  const idIdx = rotations.findIndex((r) => r.facePerm.every((f, i) => f === i));
  if (idIdx > 0) {
    const tmp = rotations[0]; rotations[0] = rotations[idIdx]; rotations[idIdx] = tmp;
  }
  for (let i = 0; i < rotations.length; i++) {
    for (let j = 0; j < rotations.length; j++) {
      if (rotations[i].facePerm.every((f, k) => rotations[j].facePerm[f] === k)) {
        rotations[i].inverse = j;
        break;
      }
    }
  }
  return rotations;
}

export const ROTATIONS: Rotation[] = buildRotations();

export function rotateCube(c: Cube, ri: number): Cube {
  const R = ROTATIONS[ri];
  const s = c.toFacelets();
  // geometric rotation: sticker at i moves to perm[i]
  const rot = new Array(54);
  for (let i = 0; i < 54; i++) rot[R.perm[i]] = s[i];
  // relabel colours so centres are canonical: centre of face Y holds colour cY -> g(cY) = Y
  const g: string[] = new Array(6);
  for (let y = 0; y < 6; y++) g[FACES.indexOf(rot[9 * y + 4])] = FACES[y];
  const out = rot.map((ch) => g[FACES.indexOf(ch)]).join('');
  const parsed = Cube.fromFacelets(out);
  if (parsed === null) throw new Error(`rotation ${ri} produced an invalid cube`);
  return parsed;
}

export function unrotateMoves(moves: number[], ri: number): number[] {
  const inv = ROTATIONS[ri].invFacePerm;
  return moves.map((m) => inv[(m / 3) | 0] * 3 + (m % 3));
}

// rotation with a given face on top and a given face at front (F position)
export function rotationWithTopFront(topFace: number, frontFace: number): number {
  for (let i = 0; i < 24; i++) {
    if (ROTATIONS[i].facePerm[topFace] === 0 && ROTATIONS[i].facePerm[frontFace] === 2) return i;
  }
  return rotationWithTop(topFace);
}

// rotation representatives: one per axis group + extra FB rep.
// Returns rotation indices whose top face (face mapped onto U) is the given face.
export function rotationWithTop(topFace: number): number {
  for (let i = 0; i < 24; i++) {
    // facePerm[f] = new face of old face f; top face = old face mapped onto U (0)
    if (ROTATIONS[i].facePerm[topFace] === 0) return i;
  }
  return 0;
}

// ---- solve a whole set ----
export interface Job { id: string; cube: Cube }
export interface SolveResult { id: string; moves: number[] | null; nodes: number }

export interface SolveAllOptions extends SolveOptions {
  perCubeBudget?: number;   // node budget for the main (direct+inverse) pass per cube
  rotBudget?: number;       // node budget per rotation attempt
  rotCandCap?: number;      // phase-1 candidate cap for rotation attempts
  rotP2Cap?: number;        // phase-2 node cap per call for rotation attempts
  rotReps?: number[];       // rotation indices to try (default: tops F, R, D)
  onSolve?: (id: string, moves: number[] | null) => void;
}

export function solveAll(jobs: Job[], opts: SolveAllOptions = {}): SolveResult[] {
  const T = getTables();
  const perCube = opts.perCubeBudget ?? 6000000;
  const rotB = opts.rotBudget ?? 1500000;
  const rotOpts: SolveOptions = {
    ...opts,
    candCap: opts.rotCandCap ?? 2000,
    p2Cap: opts.rotP2Cap ?? 1000,
    maxD1: 12,
  };
  const results: SolveResult[] = [];
  const bests = new Map<string, number[] | null>();
  const nodesUsed = new Map<string, number>();
  for (const job of jobs) {
    const b: Budget = { used: 0, limit: perCube };
    const best = solveWithInverse(T, job.cube, b, opts);
    bests.set(job.id, best);
    nodesUsed.set(job.id, b.used);
    if (opts.onSolve) opts.onSolve(job.id, best);
  }
  // improvement pass: rotations for cubes still long (len >= 19)
  const repIdx = opts.rotReps ?? [rotationWithTop(2), rotationWithTop(1), rotationWithTop(3)];
  for (const job of jobs) {
    const cur = bests.get(job.id);
    const curLen = cur ? cur.length : 99;
    if (curLen < 19) continue;
    for (const ri of repIdx) {
      const rot = rotateCube(job.cube, ri);
      const b: Budget = { used: 0, limit: rotB };
      const sol = solveWithInverse(T, rot, b, rotOpts);
      if (sol !== null) {
        const mapped = unrotateMoves(sol, ri);
        if (mapped.length < curLen) {
          bests.set(job.id, mapped);
          if (opts.onSolve) opts.onSolve(job.id, mapped);
          break;
        }
      }
      nodesUsed.set(job.id, (nodesUsed.get(job.id) ?? 0) + b.used);
      const now = bests.get(job.id);
      if (now !== null && now !== undefined && now.length < 19) break;
    }
  }
  for (const job of jobs) {
    results.push({ id: job.id, moves: bests.get(job.id) ?? null, nodes: nodesUsed.get(job.id) ?? 0 });
  }
  return results;
}
