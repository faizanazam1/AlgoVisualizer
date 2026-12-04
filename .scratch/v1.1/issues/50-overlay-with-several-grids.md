# 50: Which grid a visited overlay is drawn on

Status: ready-for-human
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

Waiting for the user.
