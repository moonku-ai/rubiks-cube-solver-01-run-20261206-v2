// Practice runner: solves the kit practice set with solveAll and prints
// lengths, per-instance points and total score against the manifest pars.
// Usage: node run-practice.mjs [variant-json]
// The variant JSON overrides solveAll options, e.g.
//   node run-practice.mjs '{"candCap":20000,"p2Cap":5000,"perCubeBudget":40000000,"rotBudget":5000000}'
import { readFileSync } from 'node:fs';
import { Cube, solveAll, moveName, getTables } from './solver.ts';

const KIT = '../rubiks-v2-kit/rubiks-cube-solver-01-run-20261206-kit';
const manifest = JSON.parse(readFileSync(`${KIT}/practice/reference/manifest.json`, 'utf8'));
const pars = new Map(manifest.instances.map((x) => [x.id, x.key.par]));
const jobs = [];
for (const x of manifest.instances) {
  const s = readFileSync(`${KIT}/practice/input/${x.id}/cube.txt`, 'utf8').trim();
  const cube = Cube.fromFacelets(s);
  if (cube === null) throw new Error(x.id + ' bad cube');
  jobs.push({ id: x.id, cube });
}
const opts = process.argv[2] ? JSON.parse(process.argv[2]) : {};
const tT = Date.now();
getTables();
console.log(`tables built in ${((Date.now() - tT) / 1000).toFixed(1)}s`);
const t0 = Date.now();
const results = solveAll(jobs, {
  perCubeBudget: 10000000,
  candCap: 2000,
  order: true,
  p2Cap: 2000,
  rotBudget: 2000000,
  rotCandCap: 20000,
  rotP2Cap: 2000,
  ...opts,
  onSolve: (id, moves) => console.log(`  ${id}: improved to ${moves === null ? '(none)' : moves.length} (${((Date.now() - t0) / 1000).toFixed(1)}s)`),
});
const wall = (Date.now() - t0) / 1000;
let total = 0;
const lens = [];
let nodes = 0;
for (const r of results) {
  const par = pars.get(r.id);
  const len = r.moves ? r.moves.length : 99;
  lens.push(len);
  const pts = r.moves ? 200 + 800 * Math.min(1, par / len) ** 2 : 0;
  total += pts;
  nodes += r.nodes;
  console.log(`${r.id}: len=${len} par=${par} pts=${pts.toFixed(3)} nodes=${r.nodes} moves=${r.moves ? r.moves.map(moveName).join(' ') : '(none)'}`);
}
const score = Math.round(100 * total);
console.log(`LENGTHS: [${lens.join(',')}]`);
console.log(`SCORE: ${score} (baseline 585405, v1 712089)  WALL: ${wall.toFixed(1)}s  NODES: ${(nodes / 1e6).toFixed(1)}M`);
