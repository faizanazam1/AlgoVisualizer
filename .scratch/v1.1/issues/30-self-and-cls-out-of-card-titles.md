# 30: Card titles never name `self` or `cls`

Status: ready-for-agent
Blocked by: none
Stage: v1.1

## What to build

A Card's title lists the Selected Frame's local names that point at its Structure (`src/structures/cards.ts`, where `title` is built from `selected.locals`). While an `__init__` Frame is selected, `self` points at the object being built, so the title reads `self`. Leave `self` and `cls` out of that list. When no other name is left, the title falls back to the Structure's key variable (`info.keyVar`), which already skips `self` and `cls` (`KEY_SKIPPED` in `src/structures/analysis.ts`).

## Acceptance criteria

- [ ] With an `__init__` Frame selected, a Card whose only pointing local is `self` is titled with its key variable, not `self`.
- [ ] A Card with other pointing names keeps them, in local order (for example `first = second` in the merge program).
- [ ] A Vitest test (in `src/app/frames.test.ts` or a Cards test) covers a constructor Frame and an `__init__` Frame selected on the same Step.
- [ ] The gallery expectation that asserts constructor Card titles is updated, if it asserts `self`, and the change is explained in the test comment.
- [ ] `npm test` and the pytest suite pass.

## References

DESIGN.md §18, ticket 11 open items ("The Card title still lists the Selected Frame's names, so `self` appears there") and ticket 27 "Observed, not changed" (constructor frames show `self`). D38 (identity keys), D61 (Selected Frame drives titles). Ticket 12 already skips `self`/`cls` for keys.
