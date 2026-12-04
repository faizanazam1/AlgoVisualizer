# 42: For-loop targets in derived Index bindings

Status: ready-for-agent
Blocked by: none
Stage: v1.1

## What to build

Derived Index bindings (D57) follow assignments: the tracer records `StaticHints.assignments` (one per function, target and line, with the plain names the value uses), and `src/structures/indexBindings.ts` derives bindings to a fixed point. Augmented and annotated assignments and `:=` count. For-loop targets do not, so a binding does not reach a name that a `for` loop sets, for example `for j in range(i)` gives `j` nothing from `i`. Ticket 14 lists this as open.

The direction matters, and that is the decision: `range(lo, hi)` makes the target a value between `lo` and `hi`, so `hi` is a length, not an index. Copying the binding from the target to `hi` would wrongly give the array's length an index role.

## Decision needed

- Option 1: link the target only to the lower bound of `range(lo, ...)` (for example `j` to `i` in `range(i, n)`), and link nothing for other iterables or the upper bound (recommended). It matches how an index is used in practice, and the upper bound is never a value that is read.
- Option 2: link the target to every plain name in the iterable, as an assignment does. Simpler code, but it gives the length an index role.
- Option 3: leave for-loop targets out (current behaviour), documented.

## Acceptance criteria (for option 1)

- [ ] A tracer pytest test records the `for` target in `assignments` with the lower bound's names only.
- [ ] A Vitest test in `src/structures/indexBindings.test.ts` derives the binding for `for j in range(i, n): arr[j]` and does not derive one for `n`.
- [ ] A fixture (`labels_derived` or a new one) shows the Label for the loop variable, regenerated through the fixtures script with the diff shown.
- [ ] `npm test` and pytest pass.

## References

DESIGN.md §18, ticket 14 ("for-loop targets do not (open)"). D57 (derived Index bindings), ticket 12 (Index Labels, dimension and kind). `tracer/algoviz_tracer/static_facts.py` (assignments, around line 308), `src/structures/indexBindings.ts`.

## Decision

Decided: a for-loop target over `range(lo, hi)` derives a binding to the lower bound only (the upper bound is a length).
