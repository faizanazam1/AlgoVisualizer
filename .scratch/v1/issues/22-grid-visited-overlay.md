# 22: Visited overlay for grid BFS/DFS

Status: ready-for-agent
Blocked by: 21
Stage: 4

## What to build

A set of `(r, c)` pairs that index a grid is drawn as coloured cells on that grid, instead of as its own Card.

## Acceptance criteria

- [ ] A set whose items are all int pairs, used to index a grid (from Index bindings or matching bounds), becomes an overlay on that grid's Card.
- [ ] Overlay cells are distinguishable without colour alone (for example a pattern or border).
- [ ] The set can still be shown as its own Card via "View as ▾".
- [ ] A queue/stack of `(r, c)` pairs in grid BFS/DFS highlights its cells as well.
- [ ] Gallery program added with Scene tests: number of islands.
- [ ] Vitest through the app store covers the overlay mapping.

## References

DESIGN.md §6 (Dicts and sets); D17, D24, D35. Spec user story 69. Gallery 15.
