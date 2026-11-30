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
- **Two phase-1 axes** — the same solver runs on the UD axis (25M nodes)
  and the RL axis (20M nodes) and keeps the shorter solution. The RL-axis
  cube is built by conjugation (rotate the facelet positions, then rename
  colours by the rotation's face map), which restores canonical centres and
  keeps the state reachable; moves are mapped back through the inverse face
  map and verified by replay. The FB axis was measured too but needs over
  20M nodes for its first solution, so it does not fit the 60 s server wall.

## Local grade

```
node cli/makefun.mjs grade-local --kit <kit> --bot . --driver process
```

Practice set score: **687,893** (house baseline two-phase 1.0.0: 564,967;
single-axis version: 662,198). All 10 instances answered; i001 and i003
solved in 16 moves (optimal).

## License

MIT
