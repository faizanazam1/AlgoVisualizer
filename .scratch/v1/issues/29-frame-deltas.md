# 29: Store Frames as deltas

Status: ready-for-agent
Blocked by: 02
Stage: 1

## What to build

Change the Trace format so Frames are delta-encoded like Heap objects (D5, D54). Today every Step stores the full stack, so a 900-deep recursion is about 96 MB of JSON and deep recursion hits the 20 MB cap before it can show a `RecursionError`.

## Acceptance criteria

- [ ] Each Step carries `stack: number[]` (Frame ids, innermost last) and `frameDelta: Record<number, Frame>` holding only Frames that are new or whose `line` or locals changed since the last Step. A Frame keeps `id`, `func`, `line`, `locals`.
- [ ] The tracer's per-Frame locals cache (ticket 02) decides what goes in `frameDelta`; nothing about which Frames are re-serialised gets less correct.
- [ ] DESIGN.md §4 types and text updated; D54 in the decision log.
- [ ] pytest: a test helper rebuilds full stacks from the deltas, and every existing Frame/locals test passes through it; a test that `f(900)` (simple recursion) produces a Trace under 5 MB of JSON.
- [ ] TS side (later, ticket 05 / `TraceStore`) rebuilds stacks from snapshots plus deltas, like the heap.

## References

DESIGN.md §4, §9, §18; D5, D54. Decision made by the user on 2026-12-04.
