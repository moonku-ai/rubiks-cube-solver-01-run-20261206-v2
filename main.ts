// Driver: reads /input/<id>/cube.txt, writes /output/<id>/solution.txt.
// Node 22 runs `node /bot/main.ts` (erasable TypeScript syntax only).
// Deterministic: all search budgets are node counts, never wall clock.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, solveAll } from './solver.ts';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const FACES = 'URFDLB';

function moveName(m: number): string {
  return FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];
}

const ids = readdirSync(I).sort();
const jobs = [];
for (const id of ids) {
  const s = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  const cube = Cube.fromFacelets(s);
  if (cube === null) throw new Error(`bad cube ${id}`);
  jobs.push({ id, cube });
}

// Write each solution as soon as it improves (onSolve), so a later phase can
// only overwrite with a strictly better one.
// Config (tuned on the practice set): modest main pass (the phase-1 pool at
// d1<=12 exhausts; bigger caps plateau) + expensive rotation attempts with
// big candidate caps (the only lever that moved the score past ~701).
const results = solveAll(jobs, {
  perCubeBudget: 10000000,
  candCap: 2000,
  order: true,
  p2Cap: 2000,
  rotBudget: 2000000,
  rotCandCap: 20000,
  rotP2Cap: 2000,
  onSolve: (id, moves) => {
    try {
      mkdirSync(join(O, id), { recursive: true });
      writeFileSync(join(O, id, 'solution.txt'), moves === null ? '\n' : moves.map(moveName).join(' ') + '\n');
    } catch {
      // a failed extra write must not crash the graded run
    }
  },
});

// Final pass: make sure every instance has an answer file on disk.
for (const r of results) {
  try {
    mkdirSync(join(O, r.id), { recursive: true });
    writeFileSync(join(O, r.id, 'solution.txt'), r.moves === null ? '\n' : r.moves.map(moveName).join(' ') + '\n');
  } catch {
    // ignore: the onSolve write above already covered this instance
  }
}
