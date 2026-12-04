# 21: Grids and DP tables

Status: done
Blocked by: 12, 14
Stage: 4

## What to build

The grid View for lists of lists (DP tables included), tuple-cell arrays, grid Candidates for memo dicts, and grid index Labels and read highlights.

## Acceptance criteria

- [x] A list of ≥2 lists of primitives is a grid; ragged rows allowed (Pascal's triangle).
- [x] `dp = []` that later becomes a table is an (empty) grid from its first Step.
- [x] A list of same-length tuples of primitives is an array with tuple cells; grid offered as an alternative Candidate.
- [x] A dict whose keys are all int pairs offers a grid Candidate; all single ints offers an array Candidate (hash map stays the default).
- [x] `grid[r][c]`: `r` labels the row on the left edge, `c` the column on top, the cell outlined.
- [x] Read highlights on grids (`dp[i-1][j]`) using the same safe evaluator as ticket 12; written cells styled differently by outline.
- [x] Gallery programs added with Scene tests: climbing stairs (1D DP) and longest common subsequence (2D DP with reads).
- [x] Vitest through the app store covers each bullet above.

## References

DESIGN.md §6 (Lists, Dicts and sets, Index Labels, Read highlights), §7; D18, D25, D34, D35, D37. Spec user stories 37, 59, 60, 64, 65, 67. Gallery 14.
