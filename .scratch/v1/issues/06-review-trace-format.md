# 06: Review the Trace format

Status: done
Blocked by: 05
Stage: 1

## What to do

You personally review the Trace format before UI work builds on it, because interviewers will probe it. Read the TypeScript Trace types and two or three fixtures (one with aliasing, one with an exception).

## Checklist

- [x] Can you explain each field and why it exists (Step kinds, inline vs Heap values, deltas, static facts)?
- [x] Does anything in a fixture surprise you or look redundant?
- [x] Record any change as a comment below; changes become a new ticket before ticket 08 starts.

## References

DESIGN.md §4; ADR-0002, ADR-0003.

## Review (2026-12-04, by Claude on the user's delegation)

The user delegated decisions while away. The format was reviewed against the fixtures `aliasing`, `uncaught_exception`, `caught_exception` and `step_limit`. **No format changes**, so no new ticket; 08 is unblocked. The user should still read the notes below before interviews, which is what this ticket is for.

### What each part is for

- **Step** = the program state just *before* `line` runs (for `line` events), at a `return` (with `returnValue`), or where an exception was raised (`exception`). Same-line events merge, so one-line loops are one Step.
- **`stack: number[]`** names the Frames on the call stack, innermost last. **`frameDelta`** carries only Frames that are new or whose `line`/`locals` changed (D54); the UI keeps the latest copy of each Frame id. This is why a 900-deep recursion is ~4 MB, not 64 MB.
- **Inline vs Heap values (D29).** Immutable values (ints, strs, tuples, frozensets) are inline in locals. Mutable objects are `{k:"ref", id}` into the heap, so `a = b = []` shows `a` and `b` with the same ref id 1: aliasing is visible for free (D4, D6).
- **`heapDelta`** holds only Heap objects whose contents changed in that Step (D5); `TraceStore` rebuilds Step *k* from snapshots every 100 Steps plus deltas.
- **`hints`** are static AST facts (index bindings, method usage, magic comments, entry functions). They are facts, not decisions: TypeScript turns them into Labels and Views (ADR-0003).
- **`status`/`error`** report how the run ended, including every safety limit (§9). `truncated` fields mark every cap so the UI can say "+N more".

### Things noticed, kept as they are

- `Step.line` repeats the innermost Frame's `line`. Kept: cheap, and lets the UI highlight a line without rebuilding the stack.
- The `<module>` Frame is re-sent whenever its line changes, with all its locals. A per-local delta would be smaller, but Frames are small next to the heap. Revisit only if size becomes a problem.
- Frame ids and Heap ids are separate number spaces that both start at 1. Correct, but easy to confuse when reading JSON by eye.
- The effect of the last line shows up in the final `return` Step's `heapDelta` (there is no "after last line" Step). Expected for a line-event tracer.
- A Heap object dropped by the 500-per-Step cap is only sent again if it changes, so a ref can point at a missing object. The UI must show refs to unknown ids as "not recorded".
- `<module>` gets `returnValue: None`. Harmless and uniform.
