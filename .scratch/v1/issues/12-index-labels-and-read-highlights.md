# 12: Index Labels and read highlights on arrays

Status: ready-for-agent
Blocked by: 11
Stage: 2

## What to build

Index variables drawn as Labels on the array cells they index, and the cells read by the current line outlined.

## Acceptance criteria

- [ ] Index bindings from the static facts resolved through the Selected Frame's locals onto the right Card, including a helper parameter that aliases the caller's array.
- [ ] An index bound to several arrays labels each of them.
- [ ] A bound index is shown only as a Label, not in the Value strip.
- [ ] `i == len(arr)` → ghost cell just past the end; further out of range → Label at the edge with an "→ value" marker; negative index → Label on the real cell, showing its value.
- [ ] `arr[i:j]` → band over cells i…j−1 on Steps where that line runs.
- [ ] Read highlights: on the current line, subscripts of every array Card's variable are evaluated from current locals using only names, constants and `+ - * // %`; read cells outlined. Written cells (changed at this Step) styled differently by outline, not colour alone. User code is never run again.
- [ ] Gallery programs added as fixtures with Scene tests: Two Sum II (two pointers), binary search with `hi = len(nums)`.
- [ ] Vitest through the app store covers each bullet above.

## References

DESIGN.md §6 (Index Labels, Read highlights); D18, D37. Spec user stories 51–57, 59, 60. Gallery 1, 2.
