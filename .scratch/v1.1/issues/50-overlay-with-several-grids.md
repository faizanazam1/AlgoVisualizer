# 50: Which grid a visited overlay is drawn on

Status: ready-for-agent
Blocked by: none
Stage: v1.1

## What to build

A set, queue or stack of int pairs is drawn as the visited overlay on the first grid Structure that holds every pair at every Step (D60, `overlayTarget` in `src/structures/analysis.ts`). Only the bounds decide. With two grids of the same size (`grid` and `dist`), the overlay lands on whichever appeared first, which may not be the one the code indexes (ticket 22 open item (b)).

## Decision needed

- Option 1 (recommended): keep the rule and pin it: a Vitest test with two same-size grids asserts the overlay goes on the first, and §18 records the rule as decided. Programs where it guesses wrong can use `# viz: visited as overlay` or "View as".
- Option 2: prefer the grid whose Index bindings use the same names that the set is filled with (`visited.add((r, c))` next to `grid[r][c]`). Needs a new static fact (the names in the tuple passed to `add`, `append` or `appendleft`), and a tie rule.
- Option 3: add a "drawn on" choice to the overlay control under the grid Card.

## Acceptance criteria (for option 1)

- [ ] A fixture with two same-size grids and a visited set, and a Vitest test that pins which grid gets the overlay.
- [ ] `npm test` passes.

## References

DESIGN.md D60, §18 (tickets 21 and 22, open item (b)). `src/structures/analysis.ts` (`overlayTarget`).

## Decision

User (2026-12-04): option 1, keep the rule (the first grid that holds every pair at every Step) and pin it. Status set to ready-for-agent.

Fixture `fixtures/programs/grids_overlay_two_grids.py`: a 3×3 `grid` of ints, then a 3×3 `dist` of ints made after it, then a BFS from (0, 0) over `grid` that fills a `visited` set of `(r, c)` pairs and writes `dist[r][c]`. Generate its Trace with `npm run fixtures`. A Vitest test in `src/app/grids.test.ts` asserts that the overlay of `visited` is drawn on `grid` (the first grid), not on `dist`. No change to `analysis.ts`.
