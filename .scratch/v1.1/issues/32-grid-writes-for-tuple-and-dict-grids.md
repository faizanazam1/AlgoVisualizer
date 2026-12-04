# 32: Outline written cells in tuple grids and dict grids

Status: ready-for-agent
Blocked by: none
Stage: v1.1

## What to build

`writesOf` in `src/structures/gridMarks.ts` marks a written cell only for a grid of lists of lists (its rows have Heap ids). A grid of same-length tuples and a grid from a dict keyed by (row, column) get no write outline, so a cell changed at a Step looks the same as an unchanged one. Extend the write rule (ticket 12 rule: a cell is written when its row changed in the Step's heap delta and its value differs from the Step before, a new cell counts):

- Tuple grid: the rows are immutable, so the write shows up on the outer list. Compare cell by cell with the list's previous version, using the list's Heap id.
- Dict grid: a cell (r, c) is written when the dict's value for key (r, c) differs from the Step before, or the key is new. Use the dict's Heap id in the heap delta.

Keep the existing rules for list-of-lists grids and for the 1-D writes unchanged.

## Acceptance criteria

- [ ] `grids_tuples`: a cell that a Step replaces with a new tuple is marked as written (dashed red outline), and no other cell is.
- [ ] `grids_memo` or a new fixture: a dict grid cell whose value changes, or that is added, at a Step is marked as written.
- [ ] Vitest in `src/app/grids.test.ts`: store-level test for each kind (list, tuple, dict), including a Step that writes nothing.
- [ ] Playwright `e2e/grids.spec.ts` is extended only if the outline is not already covered there (not required).
- [ ] The first Step (k = 0) marks no writes for any kind.
- [ ] `npm test` passes; no golden fixture is hand-edited.

## References

DESIGN.md §18, ticket 21 open items (a) ("Writes to tuple-cell and dict grids are not outlined"). D58 (grid kinds), D59 (tuple and dict Candidates), ticket 12 (write rule and outline style, D18 "colour is never the only signal"). `gridMarks.ts` comment: "A tuple grid and a dict grid have no writes".
