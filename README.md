[![make.fun](https://make.fun/badge/rubiks-cube-solver-01-run-20261129.svg)](https://make.fun/c/rubiks-cube-solver-01-run-20261129)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/Rkasyz/makefun-rubiks-cube-solver/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/Rkasyz/makefun-rubiks-cube-solver/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)

# Rubik's Cube Solver

A two-phase Rubik's Cube solver for the make.fun competition
[rubiks-cube-solver-01-run-20261129](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129).

`main.ts` drives `search.mjs`, a self-written two-phase search: phase 1
ascends by depth, phase 2 runs inside each exact-depth leaf of the
subgroup, with incumbent-best tracking, phase-2 dedup and a deterministic
40M-node budget per cube. `cube.mjs` and `twophase.mjs` come from the kit
(only `getTables` / `initialCoords` exports added).

Practice set (official grade-local): score 666.433, 10/10 solved,
16–21 moves per cube vs par 14–16 — strictly above the house baseline
(two-phase 1.0.0, 564.967). Every solution is verified to actually solve
its cube. Two full runs are byte-identical.

## Files

- `main.ts` — the entrypoint (reads cases, writes `/output/<id>/solution.txt`)
- `search.mjs` — the two-phase search driver
- `cube.mjs`, `twophase.mjs` — cube model and phase tables (from the kit)
- `package.json`, `NOTICE`, `LICENSE` — MIT
