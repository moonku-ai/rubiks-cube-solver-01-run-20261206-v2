// Benchmark solveAll variants on the practice set.
// Usage: node run-bench.mjs
import { readFileSync } from 'node:fs';
import { Cube, solveAll, getTables, rotationWithTop, rotationWithTopFront } from './solver.ts';

const KIT = '../rubiks-v2-kit/rubiks-cube-solver-01-run-20261206-kit';
const manifest = JSON.parse(readFileSync(`${KIT}/practice/reference/manifest.json`, 'utf8'));
const jobs = manifest.instances.map((x) => ({
  id: x.id,
  cube: Cube.fromFacelets(readFileSync(`${KIT}/practice/input/${x.id}/cube.txt`, 'utf8').trim()),
}));
const pars = new Map(manifest.instances.map((x) => [x.id, x.key.par]));

const tT = Date.now();
getTables();
console.log(`tables built in ${((Date.now() - tT) / 1000).toFixed(1)}s`);

function run(label, opts) {
  const t0 = Date.now();
  const results = solveAll(jobs, opts);
  const wall = (Date.now() - t0) / 1000;
  let total = 0;
  const lens = [];
  let nodes = 0;
  for (const r of results) {
    const par = pars.get(r.id);
    const len = r.moves ? r.moves.length : 99;
    lens.push(len);
    total += r.moves ? 200 + 800 * Math.min(1, par / len) ** 2 : 0;
    nodes += r.nodes;
  }
  console.log(`${label}: score=${Math.round(100 * total)} lens=[${lens.join(',')}] wall=${wall.toFixed(1)}s nodes=${(nodes / 1e6).toFixed(1)}M rate=${(nodes / wall / 1e6).toFixed(1)}M/s`);
}

const variant = process.argv[2] || 'all';
if (variant === 'all' || variant === 'A') run('A order/cap60', { perCubeBudget: 6000000, candCap: 60, order: true, rotBudget: 1500000 });
if (variant === 'all' || variant === 'B') run('B noorder/cap60', { perCubeBudget: 6000000, candCap: 60, order: false, rotBudget: 1500000 });
if (variant === 'all' || variant === 'C') run('C order/cap2000', { perCubeBudget: 20000000, candCap: 2000, order: true, rotBudget: 0 });
if (variant === 'all' || variant === 'D') run('D noorder/cap2000', { perCubeBudget: 20000000, candCap: 2000, order: false, rotBudget: 0 });
if (variant === 'all' || variant === 'E') run('E order/cap2000/rot', { perCubeBudget: 20000000, candCap: 2000, order: true, rotBudget: 3000000 });
if (variant === 'all' || variant === 'F') run('F order/cap10000', { perCubeBudget: 30000000, candCap: 10000, order: true, rotBudget: 0 });
if (variant === 'all' || variant === 'G') run('G order/cap10000/rot', { perCubeBudget: 30000000, candCap: 10000, order: true, rotBudget: 3000000 });
if (variant === 'all' || variant === 'H') run('H cap20000/p2cap2k/rot5M', { perCubeBudget: 40000000, candCap: 20000, order: true, p2Cap: 2000, rotBudget: 5000000 });
if (variant === 'all' || variant === 'I') run('I cap20000/p2cap5k/rot5M', { perCubeBudget: 40000000, candCap: 20000, order: true, p2Cap: 5000, rotBudget: 5000000 });
if (variant === 'all' || variant === 'J') run('J cap20000/nocap/rot5M', { perCubeBudget: 40000000, candCap: 20000, order: true, p2Cap: 0, rotBudget: 5000000 });
if (variant === 'all' || variant === 'K') run('K mainOnly cap20000/p2cap2k', { perCubeBudget: 40000000, candCap: 20000, order: true, p2Cap: 2000, rotBudget: 0 });
if (variant === 'all' || variant === 'L') run('L mainOnly cap20000/p2cap5k', { perCubeBudget: 40000000, candCap: 20000, order: true, p2Cap: 5000, rotBudget: 0 });
if (variant === 'all' || variant === 'M') run('M cap20000/p2cap2k/cheapRot', { perCubeBudget: 40000000, candCap: 20000, order: true, p2Cap: 2000, rotBudget: 1000000, rotCandCap: 2000, rotP2Cap: 1000 });
if (variant === 'all' || variant === 'N') run('N cap10000/p2cap2k/cheapRot', { perCubeBudget: 20000000, candCap: 10000, order: true, p2Cap: 2000, rotBudget: 1000000, rotCandCap: 2000, rotP2Cap: 1000 });
// P: modest main pass + many cheap rotation reps (all 6 tops + extra F twist)
const repsP = [2, 1, 3, 0, 4, 5].map((t) => rotationWithTop(t));
repsP.push(rotationWithTopFront(2, 1));
if (variant === 'all' || variant === 'P') run('P cap2000/7reps/cheapRot', { perCubeBudget: 10000000, candCap: 2000, order: true, p2Cap: 2000, rotBudget: 1000000, rotCandCap: 2000, rotP2Cap: 1000, rotReps: repsP });
if (variant === 'all' || variant === 'Q') run('Q cap2000/3reps/cheapRot', { perCubeBudget: 10000000, candCap: 2000, order: true, p2Cap: 2000, rotBudget: 1000000, rotCandCap: 2000, rotP2Cap: 1000 });
// S: cheap main + expensive rotations (3 reps, 5M)
if (variant === 'all' || variant === 'S') run('S cap2000/rot5M/3reps', { perCubeBudget: 10000000, candCap: 2000, order: true, p2Cap: 2000, rotBudget: 5000000, rotCandCap: 2000, rotP2Cap: 1000 });
// T: cheap main + mid rotations (3 reps, 3M)
if (variant === 'all' || variant === 'T') run('T cap2000/rot3M/3reps', { perCubeBudget: 10000000, candCap: 2000, order: true, p2Cap: 2000, rotBudget: 3000000, rotCandCap: 2000, rotP2Cap: 1000 });
// U: cheap main + expensive rotations, top-F rep only
if (variant === 'all' || variant === 'U') run('U cap2000/rot5M/topF', { perCubeBudget: 10000000, candCap: 2000, order: true, p2Cap: 2000, rotBudget: 5000000, rotCandCap: 2000, rotP2Cap: 1000, rotReps: [rotationWithTop(2)] });
// V: noorder diversity, cheap main + mid rotations
if (variant === 'all' || variant === 'V') run('V noorder cap2000/rot3M', { perCubeBudget: 10000000, candCap: 2000, order: false, p2Cap: 2000, rotBudget: 3000000, rotCandCap: 2000, rotP2Cap: 1000 });
// S2: cheap main + expensive rotations with BIG caps (H's rotation settings)
if (variant === 'all' || variant === 'S2') run('S2 cap2000/rot5M/bigCaps', { perCubeBudget: 10000000, candCap: 2000, order: true, p2Cap: 2000, rotBudget: 5000000, rotCandCap: 20000, rotP2Cap: 2000 });
