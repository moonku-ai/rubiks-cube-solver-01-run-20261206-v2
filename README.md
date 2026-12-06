# Two-Phase Kociemba Rubik's Cube Solver

[![make.fun](https://make.fun/badge.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)

A fast, deterministic Rubik's Cube solver built for [make.fun's "Build the best Rubik's Cube solver, 6 December 2026" bounty](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206) ($150 in USDC).

## How it works

Two-phase Kociemba search, written from scratch in TypeScript (Node 22, no dependencies):

- **Coordinate-only phase 1**: the search state is just three coordinates
  (corner twist 2187, edge flip 2048, slice 495) moved through precomputed
  transition tables — no cubie array apply/undo per search node.
- **Pruning tables** built by BFS: twist×slice and flip×slice (phase 1),
  corner-permutation×slice-edge and edge-permutation×slice-edge (phase 2).
- **Phase 1** is IDA\* to depth 12 (direct cube and its inverse); **phase 2**
  is IDA\* over the 10 half-turn-metric moves that keep the cube in the
  phase-2 subgroup. Candidate phase-1 solutions are deduplicated by their
  phase-2 start state.
- **Whole-cube rotations** (24 orientations from 3D rotation matrices) give
  the search fresh phase-1 pools for cubes that are still long.
- All budgets are **node counts, never wall clock**, so two executions write
  byte-identical `solution.txt` files.

## Run

```sh
mkdir -p out && MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` reads `/input/<id>/cube.txt` (or `$MAKEFUN_INPUT_DIR`) and writes
`/output/<id>/solution.txt` for every instance. Practice set: 10 cubes,
score 200 + 800·min(1, par/len)² per instance, 1000 × mean overall.

## Files

- `main.ts` — driver (reads cubes, writes solutions as soon as they improve)
- `solver.ts` — cubie model, coordinates, move/pruning tables, two-phase search, rotations
- `tests.mjs` — test suite (`node --test tests.mjs`): model vs the kit's
  `cube.mjs` oracle, coordinate round-trips, move/pruning tables, rotations,
  solver correctness on short scrambles, determinism, full practice set
- `run-practice.mjs` — practice-set runner with score/wall/node report
- `run-bench.mjs`, `probe-cube.mjs`, `probe-d13.mjs`, `probe-nodes.mjs` — tuning probes

## License

MIT.
