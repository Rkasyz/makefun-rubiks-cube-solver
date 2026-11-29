// Rubik's Cube solver for rubiks-cube-solver-01-run-20261129.
//
// One run answers all 10 instances of a set: it reads /input/<id>/cube.txt
// and writes /output/<id>/solution.txt (moves separated by spaces, half-turn
// metric). Per cube it first takes a quick two-phase solution of at most 22
// moves (the kit's driver, first solution), then spends a fixed, deterministic
// node budget searching for a strictly shorter one (search.mjs, my own
// driver over the kit's tables). The search counts nodes, never the clock,
// so two executions of the same set write the same bytes.
//
// The tables and cubie model come from the kit's two-phase baseline
// (twophase.mjs, cube.mjs; MIT, see NOTICE); the search driver in search.mjs
// and this orchestration are written for this entry.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';
import { solveShort } from './search.mjs';

// Search nodes spent per cube looking for a shorter-than-incumbent solution.
// At the measured rate this keeps the whole 10-cube set around 22 seconds
// locally, well inside the 60-second wall (with headroom for a slower
// grading CPU), while still improving most cubes well below 22 moves.
const NODES_PER_CUBE = 40_000_000;

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

initTables();
for (const id of readdirSync(I).sort()) {
  const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  // A guaranteed solution first, so the entry always answers every cube.
  let best = solve(cube, { maxLength: 22, first: true }).moves;
  if (best === null) best = solve(cube, { maxLength: 26, first: true }).moves;
  if (best !== null) {
    const improved = solveShort(cube, { nodeBudget: NODES_PER_CUBE, initBest: best });
    if (improved.moves !== null) best = improved.moves;
  }
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), (best ?? []).map(moveName).join(' ') + '\n');
}
