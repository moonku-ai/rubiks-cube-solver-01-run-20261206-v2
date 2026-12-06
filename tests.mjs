// TDD tests for the v2 solver (written FIRST, before solver.ts exists).
// Oracle: the kit's own cube.mjs (spec), never v1 source.
// Run: node --test tests.mjs   (Node 24 strips types from solver.ts)
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Cube, BASIC, MOVE18, moveName, invertMoves,
  twistOf, flipOf, sliceOf, cpOf, ep8Of, seOf, foldPathCoords,
  cubeFromTwist, cubeFromFlip, cubeFromSlice, cubeFromCp, cubeFromEp8, cubeFromSe,
  getTables, h1, h2, solveCube, solveAll, ROTATIONS, rotateCube, unrotateMoves,
} from './solver.ts';
import { Cube as KitCube, parseMoves as kitParseMoves } from '../rubiks-v2-kit/rubiks-cube-solver-01-run-20261206-kit/baselines/two-phase/cube.mjs';

// deterministic PRNG (mulberry32)
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function randScramble(r, n) {
  const out = [];
  let prevFace = -1;
  for (let i = 0; i < n; i++) {
    let f;
    do { f = (r() * 6) | 0; } while (f === prevFace);
    prevFace = f;
    out.push(f * 3 + ((r() * 3) | 0));
  }
  return out;
}
function applyKit(facelets, moves) {
  const c = KitCube.fromFacelets(facelets);
  c.apply(moves);
  return c.toFacelets();
}

// --- model vs kit oracle ---
test('model matches kit oracle on random scrambles', () => {
  const r = rng(1234);
  for (let t = 0; t < 200; t++) {
    const moves = randScramble(r, 1 + ((r() * 17) | 0));
    const mine = new Cube().apply(moves).toFacelets();
    const kit = applyKit('UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB', moves);
    assert.equal(mine, kit, `scramble ${moves.map(moveName).join(' ')}`);
  }
});

test('fromFacelets round-trips random scrambles', () => {
  const r = rng(99);
  for (let t = 0; t < 100; t++) {
    const moves = randScramble(r, 18);
    const s = new Cube().apply(moves).toFacelets();
    const c = Cube.fromFacelets(s);
    assert.ok(c !== null);
    assert.equal(c.toFacelets(), s);
    assert.equal(c.isSolved(), moves.length === 0);
  }
  assert.equal(Cube.fromFacelets('UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB').isSolved(), true);
  assert.equal(Cube.fromFacelets('XXXX'), null);
});

test('move inversion: move then inverse returns to solved', () => {
  for (let m = 0; m < 18; m++) {
    const c = new Cube().apply([m, ...invertMoves([m])]);
    assert.equal(c.isSolved(), true, `move ${moveName(m)}`);
  }
});

// --- coordinates ---
test('coordinates of solved cube are all zero', () => {
  const c = new Cube();
  assert.equal(twistOf(c), 0);
  assert.equal(flipOf(c), 0);
  assert.equal(sliceOf(c), 0);
  assert.equal(cpOf(c), 0);
  assert.equal(ep8Of(c), 0);
  assert.equal(seOf(c), 0);
});

test('coordinate builders round-trip', () => {
  const r = rng(7);
  for (let t = 0; t < 300; t++) {
    const tw = (r() * 2187) | 0;
    assert.equal(twistOf(cubeFromTwist(tw)), tw);
    const fl = (r() * 2048) | 0;
    assert.equal(flipOf(cubeFromFlip(fl)), fl);
    const sl = (r() * 495) | 0;
    assert.equal(sliceOf(cubeFromSlice(sl)), sl);
    const cp = (r() * 40320) | 0;
    assert.equal(cpOf(cubeFromCp(cp)), cp);
    const ep = (r() * 40320) | 0;
    assert.equal(ep8Of(cubeFromEp8(ep)), ep);
    const se = (r() * 24) | 0;
    assert.equal(seOf(cubeFromSe(se)), se);
  }
});

test('move tables agree with cubie model', () => {
  const T = getTables();
  const r = rng(4242);
  for (let t = 0; t < 200; t++) {
    const tw = (r() * 2187) | 0, fl = (r() * 2048) | 0, sl = (r() * 495) | 0;
    const m = (r() * 18) | 0;
    // a cube with exactly these coords: twist from co, flip from eo, slice from ep
    const c = cubeFromTwist(tw);
    const c2 = cubeFromFlip(fl);
    const c3 = cubeFromSlice(sl);
    const cc = new Cube();
    cc.co = c.co.slice(); cc.eo = c2.eo.slice(); cc.ep = c3.ep.slice();
    assert.equal(twistOf(cc), tw); assert.equal(flipOf(cc), fl); assert.equal(sliceOf(cc), sl);
    const after = cc.clone().apply([m]);
    assert.equal(T.twistMove[tw * 18 + m], twistOf(after));
    assert.equal(T.flipMove[fl * 18 + m], flipOf(after));
    assert.equal(T.sliceMove[sl * 18 + m], sliceOf(after));
  }
  // phase-2 move tables
  for (let t = 0; t < 100; t++) {
    const cp = (r() * 40320) | 0, ep = (r() * 40320) | 0, se = (r() * 24) | 0;
    const mi = (r() * 10) | 0;
    const m = T.p2Moves[mi];
    const c = cubeFromCp(cp);
    const c2 = cubeFromEp8(ep);
    const c3 = cubeFromSe(se);
    const cc = new Cube();
    cc.cp = c.cp.slice(); cc.ep = c2.ep.slice();
    // merge slice edges: ep positions 8..11 from se cube
    for (let i = 8; i < 12; i++) cc.ep[i] = c3.ep[i];
    assert.equal(cpOf(cc), cp); assert.equal(ep8Of(cc), ep); assert.equal(seOf(cc), se);
    const after = cc.clone().apply([m]);
    assert.equal(T.cpMove[cp * 10 + mi], cpOf(after));
    assert.equal(T.ep8Move[ep * 10 + mi], ep8Of(after));
    assert.equal(T.seMove[se * 10 + mi], seOf(after));
  }
  // folding a path over (cp, ep) arrays matches the cubie model
  for (let t = 0; t < 100; t++) {
    const cp = (r() * 40320) | 0, ep = (r() * 40320) | 0, se = (r() * 24) | 0;
    const c = cubeFromCp(cp);
    const c2 = cubeFromEp8(ep);
    const c3 = cubeFromSe(se);
    const cc = new Cube();
    cc.cp = c.cp.slice(); cc.ep = c2.ep.slice();
    for (let i = 8; i < 12; i++) cc.ep[i] = c3.ep[i];
    const path = randScramble(r, 1 + ((r() * 11) | 0));
    const [fcp, fep, fse] = foldPathCoords(cc.cp, cc.ep, path);
    const after = cc.clone().apply(path);
    assert.equal(fcp, cpOf(after));
    assert.equal(fep, ep8Of(after));
    assert.equal(fse, seOf(after));
  }
});

// --- pruning tables ---
test('pruning tables: solved is 0, one move away is <= 1, admissible', () => {
  const T = getTables();
  assert.equal(h1(T, 0, 0, 0), 0);
  assert.equal(h2(T, 0, 0, 0), 0);
  const r = rng(31337);
  for (let t = 0; t < 100; t++) {
    const moves = randScramble(r, 1 + ((r() * 11) | 0));
    const c = new Cube().apply(moves);
    const v = h1(T, twistOf(c), flipOf(c), sliceOf(c));
    assert.ok(v <= moves.length, `h1 ${v} > depth ${moves.length}`);
    assert.ok(v >= 0 && v <= 12);
  }
  // h1 of a single move is <= 1 (U/D leave twist/flip/slice at 0, so h1 = 0)
  for (let m = 0; m < 18; m++) {
    const c = new Cube().apply([m]);
    const v = h1(T, twistOf(c), flipOf(c), sliceOf(c));
    assert.ok(v <= 1, `move ${moveName(m)} h1=${v}`);
  }
  for (const m of [3, 6]) { // R, F moves leave the phase-2 group: h1 = 1
    const c = new Cube().apply([m]);
    assert.equal(h1(T, twistOf(c), flipOf(c), sliceOf(c)), 1, `move ${moveName(m)}`);
  }
});

// --- rotations ---
test('rotations: solved stays solved, rotation then inverse is identity', () => {
  assert.equal(ROTATIONS.length, 24);
  const r = rng(555);
  const moves = randScramble(r, 12);
  const c = new Cube().apply(moves);
  for (let i = 0; i < 24; i++) {
    const rot = rotateCube(c, i);
    assert.equal(rotateCube(new Cube(), i).isSolved(), true, `rot ${i} of solved`);
    const back = rotateCube(rot, ROTATIONS[i].inverse);
    assert.equal(back.toFacelets(), c.toFacelets(), `rot ${i} inverse`);
  }
});

test('rotated solve maps back to a solution of the original', () => {
  const r = rng(777);
  for (let t = 0; t < 5; t++) {
    const moves = randScramble(r, 10);
    const c = new Cube().apply(moves);
    for (let i = 0; i < 24; i++) {
      const rot = rotateCube(c, i);
      const sol = solveCube(rot, { nodeBudget: 2000000 });
      assert.ok(sol !== null, `rot ${i} t${t} unsolved`);
      const mapped = unrotateMoves(sol, i);
      const check = new Cube().apply(moves).apply(mapped);
      assert.equal(check.isSolved(), true, `rot ${i} t${t} mapped does not solve`);
    }
  }
});

// --- solver correctness on short scrambles ---
test('solver solves short scrambles near-optimally', () => {
  const r = rng(2026);
  for (let t = 0; t < 30; t++) {
    const n = 2 + ((r() * 4) | 0);
    const moves = randScramble(r, n);
    const c = new Cube().apply(moves);
    const sol = solveCube(c, { nodeBudget: 5000000 });
    assert.ok(sol !== null, `scramble ${moves.map(moveName).join(' ')} unsolved`);
    assert.ok(sol.length <= n, `len ${sol.length} > scramble ${n}`);
    assert.equal(new Cube().apply(moves).apply(sol).isSolved(), true);
    // verify with the kit oracle too
    const kit = KitCube.fromFacelets(new Cube().apply(moves).toFacelets());
    kit.apply(sol);
    assert.equal(kit.isSolved(), true);
  }
});

test('solver is deterministic: same cube twice gives same moves', () => {
  const r = rng(60606);
  const moves = randScramble(r, 16);
  const c = new Cube().apply(moves);
  const a = solveCube(c, { nodeBudget: 3000000 });
  const b = solveCube(c, { nodeBudget: 3000000 });
  assert.deepEqual(a, b);
});

test('solveAll solves the practice set and beats the house baseline', async () => {
  const { readFileSync } = await import('node:fs');
  const manifest = JSON.parse(readFileSync('../rubiks-v2-kit/rubiks-cube-solver-01-run-20261206-kit/practice/reference/manifest.json', 'utf8'));
  const jobs = manifest.instances.map((x) => ({
    id: x.id,
    cube: Cube.fromFacelets(readFileSync(`../rubiks-v2-kit/rubiks-cube-solver-01-run-20261206-kit/practice/input/${x.id}/cube.txt`, 'utf8').trim()),
  }));
  const t0 = Date.now();
  const results = solveAll(jobs, {});
  const wall = (Date.now() - t0) / 1000;
  let total = 0;
  const lens = [];
  for (const res of results) {
    const par = manifest.instances.find((x) => x.id === res.id).key.par;
    assert.ok(res.moves !== null, `${res.id} unsolved`);
    const len = res.moves.length;
    lens.push(len);
    total += 200 + 800 * Math.min(1, par / len) ** 2;
    const job = jobs.find((j) => j.id === res.id);
    assert.equal(job.cube.clone().apply(res.moves).isSolved(), true);
  }
  const score = Math.round(100 * total);
  console.log(`  practice: lens=[${lens.join(',')}] score=${score} wall=${wall.toFixed(1)}s nodes=${results.reduce((a, b) => a + b.nodes, 0)}`);
  assert.ok(score > 585405, `score ${score} must beat house baseline 585405`);
});
