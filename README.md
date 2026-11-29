# Rubik's Cube Solver

A Rubik's Cube solver for make.fun's `rubiks-cube-solver-01-run-20261129` bounty.

## Approach

Kociemba's two-phase algorithm, implemented from scratch in a single
TypeScript file (`main.ts`, plain JavaScript, no dependencies):

- **Phase 1** — IDA\* search to the subgroup `<U, D, R2, F2, L2, B2>` using
  twist (2187), flip (2048) and UD-slice (495) coordinates with combined
  pruning tables.
- **Phase 2** — optimal search inside the subgroup using corner
  (URFtoDLF), edge (URtoDF via a merge table) and slice-permutation
  coordinates with combined `(coordinate, slice-perm, parity)` pruning tables.
- The search is **node-budgeted and deterministic** (it counts nodes, never
  the clock), so two executions write the same bytes. It keeps the shortest
  solution found within the budget (up to 22 moves).

## Local grade

```
node cli/makefun.mjs grade-local --kit <kit> --bot . --driver process
```

Practice set score: **662,198** (house baseline two-phase 1.0.0: 564,967).
All 10 instances answered; i001 solved in 16 moves (optimal).

## License

MIT
