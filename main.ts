// Rubik's cube solver — my own implementation of Kociemba's two-phase algorithm.
// Written in-session for rubiks-cube-solver-01-run-20261129. Cube model and move
// definitions follow the competition kit's spec (Kociemba facelet order, cubie
// numbering URF/UFL/ULB/UBR/DFR/DLF/DBL/DRB and UR/UF/UL/UB/DR/DF/DL/DB/FR/FL/BL/BR).
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const FACES = 'URFDLB';
// corner ids: URF 0, UFL 1, ULB 2, UBR 3, DFR 4, DLF 5, DBL 6, DRB 7
// edge ids:   UR 0, UF 1, UL 2, UB 3, DR 4, DF 5, DL 6, DB 7, FR 8, FL 9, BL 10, BR 11
// BASIC[f] = clockwise quarter turn of face f, as cubie permutation + orientation deltas.
// cp[to] = cubie now at position `to` came from position cp[to]; co[to] added (mod 3); same for edges.
const BASIC = [
  { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, // U
  { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2], ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, // R
  { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0], ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] }, // F
  { cp: [0, 1, 2, 3, 5, 6, 7, 4], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, // D
  { cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0], ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, // L
  { cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1], ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] }, // B
];
// move number m = face*3 + power (0 quarter, 1 half, 2 counter-quarter)
const moveName = (m) => FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];

const solved = () => ({ cp: [0, 1, 2, 3, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] });
const clone = (c) => ({ cp: c.cp.slice(), co: c.co.slice(), ep: c.ep.slice(), eo: c.eo.slice() });
// apply one basic quarter turn of face f to cube c (in place)
function turn(c, f) {
  const m = BASIC[f];
  const cp = new Array(8), co = new Array(8), ep = new Array(12), eo = new Array(12);
  for (let i = 0; i < 8; i++) { cp[i] = c.cp[m.cp[i]]; co[i] = (c.co[m.cp[i]] + m.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { ep[i] = c.ep[m.ep[i]]; eo[i] = (c.eo[m.ep[i]] + m.eo[i]) % 2; }
  c.cp = cp; c.co = co; c.ep = ep; c.eo = eo;
}
// apply move number m (face*3+power)
function applyMove(c, m) {
  const f = (m / 3) | 0, n = (m % 3) + 1;
  for (let k = 0; k < n; k++) turn(c, f);
}
const isSolved = (c) => {
  for (let i = 0; i < 8; i++) if (c.cp[i] !== i || c.co[i] !== 0) return false;
  for (let i = 0; i < 12; i++) if (c.ep[i] !== i || c.eo[i] !== 0) return false;
  return true;
};

// ---- facelet string (Kociemba order U,R,F,D,L,B, row-major as seen from outside) ----
const fidx = (face, n) => 9 * FACES.indexOf(face) + n - 1;
const CORNER_FACELET = [
  [fidx('U', 9), fidx('R', 1), fidx('F', 3)], [fidx('U', 7), fidx('F', 1), fidx('L', 3)],
  [fidx('U', 1), fidx('L', 1), fidx('B', 3)], [fidx('U', 3), fidx('B', 1), fidx('R', 3)],
  [fidx('D', 3), fidx('F', 9), fidx('R', 7)], [fidx('D', 1), fidx('L', 9), fidx('F', 7)],
  [fidx('D', 7), fidx('B', 9), fidx('L', 7)], [fidx('D', 9), fidx('R', 9), fidx('B', 7)],
];
const EDGE_FACELET = [
  [fidx('U', 6), fidx('R', 2)], [fidx('U', 8), fidx('F', 2)], [fidx('U', 4), fidx('L', 2)], [fidx('U', 2), fidx('B', 2)],
  [fidx('D', 6), fidx('R', 8)], [fidx('D', 2), fidx('F', 8)], [fidx('D', 4), fidx('L', 8)], [fidx('D', 8), fidx('B', 8)],
  [fidx('F', 6), fidx('R', 4)], [fidx('F', 4), fidx('L', 6)], [fidx('B', 6), fidx('L', 4)], [fidx('B', 4), fidx('R', 6)],
];
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];
function fromFacelets(s, checkCenters = true) {
  if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
  if (checkCenters) for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
  const c = solved();
  const seenC = new Set();
  for (let i = 0; i < 8; i++) {
    let ori = 0;
    while (ori < 3 && s[CORNER_FACELET[i][ori]] !== 'U' && s[CORNER_FACELET[i][ori]] !== 'D') ori++;
    if (ori === 3) return null;
    const col1 = s[CORNER_FACELET[i][(ori + 1) % 3]];
    const col2 = s[CORNER_FACELET[i][(ori + 2) % 3]];
    const j = CORNER_COLOR.findIndex((cc) => cc[0] === s[CORNER_FACELET[i][ori]] && cc[1] === col1 && cc[2] === col2);
    if (j < 0 || seenC.has(j)) return null;
    seenC.add(j);
    c.cp[i] = j; c.co[i] = ori;
  }
  const seenE = new Set();
  for (let i = 0; i < 12; i++) {
    const a = s[EDGE_FACELET[i][0]], b = s[EDGE_FACELET[i][1]];
    let j = EDGE_COLOR.findIndex((ec) => ec[0] === a && ec[1] === b);
    let o = 0;
    if (j < 0) { j = EDGE_COLOR.findIndex((ec) => ec[0] === b && ec[1] === a); o = 1; }
    if (j < 0 || seenE.has(j)) return null;
    seenE.add(j);
    c.ep[i] = j; c.eo[i] = o;
  }
  return c;
}
function toFacelets(c) {
  const out = new Array(54);
  for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
  for (let i = 0; i < 8; i++) for (let n = 0; n < 3; n++) out[CORNER_FACELET[i][(n + c.co[i]) % 3]] = CORNER_COLOR[c.cp[i]][n];
  for (let i = 0; i < 12; i++) for (let n = 0; n < 2; n++) out[EDGE_FACELET[i][(n + c.eo[i]) % 2]] = EDGE_COLOR[c.ep[i]][n];
  return out.join('');
}

// ---- whole-cube rotations (for multi-axis solving) ----
// A rotation is a permutation of the 54 facelets, derived from 3D geometry
// (facelet positions verified against CORNER_FACELET above). new[i] = old[perm[i]].
// rotX rolls the cube forward: U->F, F->D, D->B, B->U (phase-1 axis becomes FB).
// rotZ rolls it sideways: U->R, R->D, D->L, L->U (phase-1 axis becomes RL).
// The axis-frame string of a cube is built by conjugation: rotate the facelet
// positions, then rename colours by the rotation's face map. That restores
// canonical centres (U,R,F,D,L,B) and yields a reachable cube state, i.e. the
// same cube described in the frame that rolled with it; a plain position
// rotation alone leaves the centres permuted and the state unsolvable.
// A move of face f' solving the axis-frame cube is a move of face
// INV_FACE[f'] on the original cube, same power (verified by replay).
const X_PERM = [53, 52, 51, 50, 49, 48, 47, 46, 45, 11, 14, 17, 10, 13, 16, 9, 12, 15, 0, 1, 2, 3, 4, 5, 6, 7, 8, 18, 19, 20, 21, 22, 23, 24, 25, 26, 42, 39, 36, 43, 40, 37, 44, 41, 38, 35, 34, 33, 32, 31, 30, 29, 28, 27];
const Z_PERM = [42, 39, 36, 43, 40, 37, 44, 41, 38, 6, 3, 0, 7, 4, 1, 8, 5, 2, 24, 21, 18, 25, 22, 19, 26, 23, 20, 15, 12, 9, 16, 13, 10, 17, 14, 11, 33, 30, 27, 34, 31, 28, 35, 32, 29, 47, 50, 53, 46, 49, 52, 45, 48, 51];
const X_PERM_INV = [18, 19, 20, 21, 22, 23, 24, 25, 26, 15, 12, 9, 16, 13, 10, 17, 14, 11, 27, 28, 29, 30, 31, 32, 33, 34, 35, 53, 52, 51, 50, 49, 48, 47, 46, 45, 38, 41, 44, 37, 40, 43, 36, 39, 42, 8, 7, 6, 5, 4, 3, 2, 1, 0];
const Z_PERM_INV = [11, 14, 17, 10, 13, 16, 9, 12, 15, 29, 32, 35, 28, 31, 34, 27, 30, 33, 20, 23, 26, 19, 22, 25, 18, 21, 24, 38, 41, 44, 37, 40, 43, 36, 39, 42, 2, 5, 8, 1, 4, 7, 0, 3, 6, 51, 48, 45, 52, 49, 46, 53, 50, 47];
// face maps (original -> rotated face), indexed by face (U,R,F,D,L,B order)
const X_FACE = [2, 1, 3, 5, 4, 0]; // U->F, R->R, F->D, D->B, L->L, B->U
const Z_FACE = [1, 3, 2, 4, 0, 5]; // U->R, R->D, F->F, D->L, L->U, B->B
// inverse face maps, indexed by rotated face: rotated f' -> original face
const X_INV_FACE = [5, 1, 0, 2, 4, 3]; // rotated U<-B, R<-R, F<-U, D<-F, L<-L, B<-D (inverse of X_FACE; D/F entries were swapped before the 2026-12-01 fix, which made every FB-axis solution fail replay)
const Z_INV_FACE = [4, 0, 2, 1, 3, 5]; // rotated U<-L, R<-U, F<-F, D<-R, L<-D, B<-B
const rotateFacelets = (s, perm) => { const out = new Array(54); for (let i = 0; i < 54; i++) out[i] = s[perm[i]]; return out.join(''); };
const axisFacelets = (s, perm, faceMap) => {
  const r = rotateFacelets(s, perm);
  const out = new Array(54);
  for (let i = 0; i < 54; i++) out[i] = FACES[faceMap[FACES.indexOf(r[i])]];
  return out.join('');
};
const mapMovesBack = (moves, invFace) => moves.map((m) => invFace[(m / 3) | 0] * 3 + (m % 3));

// ---- combinatorics ----
const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
const CNK = (() => {
  const t = [];
  for (let n = 0; n <= 12; n++) { t[n] = []; for (let k = 0; k <= 12; k++) t[n][k] = (k > n) ? 0 : (k === 0 || k === n) ? 1 : t[n - 1][k - 1] + t[n - 1][k]; }
  return t;
})();
const cnk = (n, k) => (k < 0 || k > n || n < 0) ? 0 : CNK[n][k];
// colex rank of sorted positions p[0]<...<p[k-1] (each < n): sum C(p[i], i+1)
const colexRank = (p) => { let s = 0; for (let i = 0; i < p.length; i++) s += cnk(p[i], i + 1); return s; };
// inverse: positions of colex rank r (k positions among 0..n-1)
function colexUnrank(r, k, n) {
  const p = new Array(k);
  let rem = r;
  let hi = n - 1;
  for (let i = k - 1; i >= 0; i--) {
    let v = i;
    while (v + 1 <= hi && cnk(v + 1, i + 1) <= rem) v++;
    p[i] = v; rem -= cnk(v, i + 1); hi = v - 1;
  }
  return p;
}
// Lehmer code of permutation `vals` (a permutation of set `base`, both length k)
function lehmerEncode(vals, base) {
  const rest = base.slice();
  let code = 0;
  for (let i = 0; i < vals.length; i++) {
    const idx = rest.indexOf(vals[i]);
    code = code * (vals.length - i) + idx;
    rest.splice(idx, 1);
  }
  return code;
}
function lehmerDecode(code, base) {
  const rest = base.slice(), out = new Array(base.length);
  let c = code;
  for (let i = base.length - 1; i >= 0; i--) {
    const f = FACT[i];
    const idx = (c / f) | 0;
    c %= f;
    out[base.length - 1 - i] = rest.splice(idx, 1)[0];
  }
  return out;
}

// ---- coordinates ----
// twist: co[0..6] as base-3 (co[0] most significant). flip: eo[0..10] as base-2.
// A "subset coordinate" tracks cubies start..end (values) among all positions:
//   value = colexRank(positions) * k! + lehmerCode(values in position order)
//   positions: where those cubies sit; values: which cubie sits at each such position.
function subsetCoord(corners, start, end) {
  const k = end - start + 1;
  const n = corners ? 8 : 12;
  const perm = corners ? 'cp' : 'ep';
  const base = [];
  for (let v = start; v <= end; v++) base.push(v);
  const factK = FACT[k];
  return {
    size: cnk(n, k) * factK,
    get(c) {
      const pos = [], vals = [];
      for (let j = 0; j < n; j++) {
        const v = c[perm][j];
        if (v >= start && v <= end) { pos.push(j); vals.push(v); }
      }
      return colexRank(pos) * factK + lehmerEncode(vals, base);
    },
    set(c, value) {
      const b = value % factK;
      const a = (value / factK) | 0;
      const pos = colexUnrank(a, k, n);
      const vals = lehmerDecode(b, base);
      const used = new Set(pos);
      const rest = [];
      for (let v = 0; v < n; v++) if (v < start || v > end) rest.push(v);
      let ri = 0;
      for (let j = 0; j < n; j++) {
        if (used.has(j)) c[perm][j] = vals[pos.indexOf(j)];
        else c[perm][j] = rest[ri++];
      }
      return c;
    },
  };
}
const twist = {
  size: 2187,
  get(c) { let v = 0; for (let i = 0; i < 7; i++) v = 3 * v + c.co[i]; return v; },
  set(c, v) {
    let parity = 0;
    for (let i = 6; i >= 0; i--) { c.co[i] = v % 3; parity += c.co[i]; v = (v / 3) | 0; }
    c.co[7] = (3 - (parity % 3)) % 3;
    return c;
  },
};
const flip = {
  size: 2048,
  get(c) { let v = 0; for (let i = 0; i < 11; i++) v = 2 * v + c.eo[i]; return v; },
  set(c, v) {
    let parity = 0;
    for (let i = 10; i >= 0; i--) { c.eo[i] = v % 2; parity += c.eo[i]; v = (v / 2) | 0; }
    c.eo[11] = parity % 2;
    return c;
  },
};
// FRtoBR: slice edges 8..11 among 12 positions: value = slice*24 + perm (slice = colex rank 0..494)
const FRtoBR = subsetCoord(false, 8, 11);
const N_SLICE = 495;
// URFtoDLF: corners 0..5 among 8 positions
const URFtoDLF = subsetCoord(true, 0, 5);
// URtoUL: edges 0..2 among 12 positions
const URtoUL = subsetCoord(false, 0, 2);
// UBtoDF: edges 3..5 among 12 positions
const UBtoDF = subsetCoord(false, 3, 5);
const cornerParity = (c) => {
  let s = 0;
  for (let i = 7; i >= 1; i--) for (let j = i - 1; j >= 0; j--) if (c.cp[j] > c.cp[i]) s++;
  return s % 2;
};

// ---- move tables & pruning tables ----
const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16]; // U U2 U' R2 F2 D D2 D' L2 B2
const IS_G1 = new Uint8Array(18);
for (const m of MOVES2) IS_G1[m] = 1;
// moves allowed after a move of face `last` (6 = none): no same face twice,
// opposite faces only in the order U D, R L, F B (commuting pairs, one order).
const NEXT1 = Array.from({ length: 7 }, (_, last) => {
  const out = [];
  for (let face = 0; face < 6; face++) if (last === 6 || (face !== last && face !== last - 3)) for (let p = 0; p < 3; p++) out.push(face * 3 + p);
  return Int8Array.from(out);
});
const NEXT2 = Array.from({ length: 7 }, (_, last) => Int8Array.from(MOVES2.filter((m) => last === 6 || (((m / 3) | 0) !== last && ((m / 3) | 0) !== last - 3))));
const PARITY_MOVE = (p, m) => (m % 3 === 1) ? p : p ^ 1;

const T = {};
function buildMoveTable(coord) {
  const t = new Int32Array(coord.size * 18);
  for (let v = 0; v < coord.size; v++) {
    const c = solved();
    coord.set(c, v);
    for (let m = 0; m < 18; m++) {
      const d = clone(c);
      applyMove(d, m);
      t[v * 18 + m] = coord.get(d);
    }
  }
  return t;
}
function bfsFrom(size, moves, next, origin) {
  const table = new Uint8Array(size).fill(255);
  table[origin] = 0;
  const queue = [origin];
  let head = 0;
  while (head < queue.length) {
    const i = queue[head++];
    const d = table[i];
    for (const m of moves) {
      const j = next(i, m);
      if (j < size && table[j] === 255) { table[j] = d + 1; queue.push(j); }
    }
  }
  return table;
}
// URtoDF: edges 0..5 among 12 positions (G1 range 0..20159: among positions 0..7)
const URtoDF = subsetCoord(false, 0, 5);
// merge[(urtoul, ubtodf)] = urtodf for a G1 pair, -1 when the position sets overlap
function buildMerge() {
  const merge = new Int32Array(336 * 336).fill(-1);
  for (let ul = 0; ul < 336; ul++) {
    const pUl = colexUnrank((ul / 6) | 0, 3, 12);
    const vUl = lehmerDecode(ul % 6, [0, 1, 2]);
    for (let ub = 0; ub < 336; ub++) {
      const pUb = colexUnrank((ub / 6) | 0, 3, 12);
      const vUb = lehmerDecode(ub % 6, [3, 4, 5]);
      const posSet = new Set(pUl);
      let ok = true;
      for (const p of pUb) if (posSet.has(p)) { ok = false; break; }
      if (!ok) continue;
      const pairs = [];
      for (let i = 0; i < 3; i++) pairs.push([pUl[i], vUl[i]]);
      for (let i = 0; i < 3; i++) pairs.push([pUb[i], vUb[i]]);
      pairs.sort((x, y) => x[0] - y[0]);
      merge[ul * 336 + ub] = colexRank(pairs.map((p) => p[0])) * 720 + lehmerEncode(pairs.map((p) => p[1]), [0, 1, 2, 3, 4, 5]);
    }
  }
  return merge;
}
function buildMoveTableRange(coord, maxV) {
  const t = new Int32Array(maxV * 18);
  for (let v = 0; v < maxV; v++) {
    const c = solved();
    coord.set(c, v);
    for (let m = 0; m < 18; m++) {
      const d = clone(c);
      applyMove(d, m);
      t[v * 18 + m] = coord.get(d);
    }
  }
  return t;
}
function initTables() {
  if (T.ready) return;
  T.twist = buildMoveTable(twist);
  T.flip = buildMoveTable(flip);
  T.frtobr = buildMoveTable(FRtoBR);
  T.urftodlf = buildMoveTable(URFtoDLF);
  T.urtoul = buildMoveTable(URtoUL);
  T.ubtodf = buildMoveTable(UBtoDF);
  // slice (0..494) after a move, from the FRtoBR table with perm 0
  T.slice = new Int32Array(N_SLICE * 18);
  for (let s = 0; s < N_SLICE; s++) for (let m = 0; m < 18; m++) T.slice[s * 18 + m] = (T.frtobr[(s * 24) * 18 + m] / 24) | 0;
  const ALL = Array.from({ length: 18 }, (_, m) => m);
  const SLICE_SOLVED = 494;
  T.sliceTwist = bfsFrom(N_SLICE * 2187, ALL, (i, m) => {
    const slice = i % N_SLICE, tw = (i / N_SLICE) | 0;
    return T.twist[tw * 18 + m] * N_SLICE + T.slice[slice * 18 + m];
  }, SLICE_SOLVED);
  T.sliceFlip = bfsFrom(N_SLICE * 2048, ALL, (i, m) => {
    const slice = i % N_SLICE, fl = (i / N_SLICE) | 0;
    return T.flip[fl * 18 + m] * N_SLICE + T.slice[slice * 18 + m];
  }, SLICE_SOLVED);
  // phase-2 pruning: combined tables over (coord, slice perm, parity)
  T.merge = buildMerge();
  T.urtodf = buildMoveTableRange(URtoDF, 20160);
  T.sliceURFtoDLFParity = bfsFrom(20160 * 24 * 2, MOVES2, (i, m) => {
    const par = i % 2;
    const sp = ((i / 2) | 0) % 24;
    const urf = ((i / 2 / 24) | 0);
    return (T.urftodlf[urf * 18 + m] * 24 + (T.frtobr[(11856 + sp) * 18 + m] % 24)) * 2 + PARITY_MOVE(par, m);
  }, 0);
  T.sliceURtoDFParity = bfsFrom(20160 * 24 * 2, MOVES2, (i, m) => {
    const par = i % 2;
    const sp = ((i / 2) | 0) % 24;
    const urtodf = ((i / 2 / 24) | 0);
    return (T.urtodf[urtodf * 18 + m] * 24 + (T.frtobr[(11856 + sp) * 18 + m] % 24)) * 2 + PARITY_MOVE(par, m);
  }, 0);
  T.ready = true;
}

// ---- the search ----
// Per-axis node budgets (deterministic; no wall clock). Measured on the practice
// set: UD needs 25M to find its 20-move i002 (21 at 22M); RL finds its best
// (i003 optimal 16, i004 20) within 10M, so 15M keeps headroom; FB was
// unusable in round 2 because X_INV_FACE had its D/F entries swapped, so
// every FB solution failed replay (the old "FB needs 30M" reading was that
// bug, not a real threshold). With the mapping fixed, FB finds its first
// solution within 15M nodes (i002 19, i005 17) and nothing shorter at 30M,
// so FB runs at 15M, only when UD+RL leave a solution of 19 moves or more.
// Worst case (FB on all 10) is 550M nodes, ~21.5s local, ~54s at the 2.5x
// server factor, inside the 60s wall.
const AXIS_BUDGETS = [25000000, 15000000, 15000000];
let spent = 0, stopFlag = false, nodeCap = 0;
let best = null, bestLen = 23;
const path = new Int8Array(64);
let init0 = null; // initial coordinates of the cube being solved
const dist1 = (fl, tw, slice) => Math.max(T.sliceFlip[N_SLICE * fl + slice], T.sliceTwist[N_SLICE * tw + slice]);
const dist2 = (urf, urtodf, fr, par) => {
  const sp = fr % 24;
  return Math.max(T.sliceURFtoDLFParity[(urf * 24 + sp) * 2 + par], T.sliceURtoDFParity[(urtodf * 24 + sp) * 2 + par]);
};
function phase2(depth, togo, urf, urtodf, fr, par, last) {
  if (++spent > nodeCap) { stopFlag = true; return false; }
  if (togo === 0) return urf === 0 && urtodf === 0 && fr === 11856 && par === 0;
  if (dist2(urf, urtodf, fr, par) > togo) return false;
  const next = NEXT2[last];
  for (let k = 0; k < next.length; k++) {
    const m = next[k];
    path[depth] = m;
    if (phase2(depth + 1, togo - 1, T.urftodlf[urf * 18 + m], T.urtodf[urtodf * 18 + m], T.frtobr[fr * 18 + m], PARITY_MOVE(par, m), (m / 3) | 0)) return true;
    if (stopFlag) return false;
  }
  return false;
}
function startPhase2(d1) {
  let urf = init0.urf, fr = init0.fr, par = init0.par, ul = init0.ul, ub = init0.ub;
  for (let i = 0; i < d1; i++) {
    const m = path[i];
    urf = T.urftodlf[urf * 18 + m]; fr = T.frtobr[fr * 18 + m]; par = PARITY_MOVE(par, m);
    ul = T.urtoul[ul * 18 + m]; ub = T.ubtodf[ub * 18 + m];
  }
  const last = d1 === 0 ? 6 : (path[d1 - 1] / 3) | 0;
  const urtodf = T.merge[ul * 336 + ub];
  if (urtodf < 0) return; // invalid (overlapping) edge pair; cannot happen for a real cube
  const d2min = dist2(urf, urtodf, fr, par);
  for (let d2 = d2min; d1 + d2 < bestLen; d2++) {
    if (phase2(d1, d2, urf, urtodf, fr, par, last)) {
      best = Array.from(path.subarray(0, d1 + d2));
      bestLen = d1 + d2;
      return;
    }
    if (stopFlag) return;
  }
}
function phase1(depth, togo, fl, tw, fr, last) {
  if (++spent > nodeCap) { stopFlag = true; return; }
  if (togo === 0) {
    if (fl === 0 && tw === 0 && (fr / 24 | 0) === 494 && (depth === 0 || !IS_G1[path[depth - 1]])) startPhase2(depth);
    return;
  }
  if (dist1(fl, tw, (fr / 24) | 0) > togo) return;
  const next = NEXT1[last];
  for (let k = 0; k < next.length; k++) {
    const m = next[k];
    path[depth] = m;
    phase1(depth + 1, togo - 1, T.flip[fl * 18 + m], T.twist[tw * 18 + m], T.frtobr[fr * 18 + m], (m / 3) | 0);
    if (stopFlag) return;
  }
}
function solveCube(cube, nodes) {
  initTables();
  init0 = { fl: flip.get(cube), tw: twist.get(cube), fr: FRtoBR.get(cube), urf: URFtoDLF.get(cube), ul: URtoUL.get(cube), ub: UBtoDF.get(cube), par: cornerParity(cube) };
  spent = 0; stopFlag = false; nodeCap = nodes;
  best = null; bestLen = 23;
  for (let d1 = 0; d1 < bestLen && !stopFlag; d1++) phase1(0, d1, init0.fl, init0.tw, init0.fr, 6);
  return best;
}
// Solve on three phase-1 axes (UD, FB, RL) with `budgets` nodes each; keep the
// shortest solution, verified by replay on the original cube. Deterministic:
// fixed budgets, no wall clock; ties keep the earlier axis (UD first).
// FB runs last and only when UD+RL leave a solution of 19 moves or more:
// on the practice set it is the only axis that shortens such cubes
// (i002 20->19, i005 19->17), and skipping it on already-short cubes
// keeps the node total inside the server wall.
const AXES = [
  { perm: null, faceMap: null, invFace: null },
  { perm: X_PERM, faceMap: X_FACE, invFace: X_INV_FACE },
  { perm: Z_PERM, faceMap: Z_FACE, invFace: Z_INV_FACE },
];
function solveCube3Axis(cube, budgets) {
  let bestMoves = null;
  let bestLen3 = 99;
  const facelets = toFacelets(cube);
  const runAxis = (a) => {
    const budget = budgets[a];
    if (!budget) return;
    let moves;
    if (a === 0) {
      moves = solveCube(cube, budget);
    } else {
      const rotated = fromFacelets(axisFacelets(facelets, AXES[a].perm, AXES[a].faceMap));
      if (rotated === null) return;
      moves = solveCube(rotated, budget);
      if (moves) moves = mapMovesBack(moves, AXES[a].invFace);
    }
    if (moves && moves.length < bestLen3) {
      const check = clone(cube);
      for (const m of moves) applyMove(check, m);
      if (isSolved(check)) { bestMoves = moves; bestLen3 = moves.length; }
    }
  };
  runAxis(0); // UD
  runAxis(2); // RL
  if (bestLen3 >= 19) runAxis(1); // FB, only when UD+RL leave a long solution
  return bestMoves;
}

// ---- entrypoint ----
function main() {
  const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
  const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  initTables();
  for (const id of readdirSync(I).sort()) {
    const cube = fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
    if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
    const moves = solveCube3Axis(cube, AXIS_BUDGETS);
    let text = '\n';
    if (moves) {
      // safety: replay the solution on the cube; only write it if it solves
      const check = clone(cube);
      for (const m of moves) applyMove(check, m);
      if (isSolved(check)) text = moves.map(moveName).join(' ') + '\n';
    }
    mkdirSync(join(O, id), { recursive: true });
    writeFileSync(join(O, id, 'solution.txt'), text);
  }
}
export { fromFacelets, toFacelets, solveCube, solveCube3Axis, rotateFacelets, axisFacelets, mapMovesBack, X_PERM, Z_PERM, X_PERM_INV, Z_PERM_INV, X_FACE, Z_FACE, X_INV_FACE, Z_INV_FACE, clone, applyMove, isSolved, moveName };
if (process.argv[1] && /main\.ts$/.test(process.argv[1])) {
  main();
}
