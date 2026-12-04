# 20: Sorting animation

Status: ready-for-agent
Blocked by: 12
Stage: 4

## What to build

Array cells hold ints, which aren't Heap objects, so they can't be animated by ID. Match cells by value between Steps so swaps and shifts slide, and shade the sorted region.

## Acceptance criteria

- [ ] When an array's contents between two Steps are a rearrangement of the same values, cells are matched by value (nearest position for duplicates) and slide to their new positions; otherwise they update in place.
- [ ] Sorted region: cells that already hold their final value from the end of the Trace, and never change again, are shaded.
- [ ] A note in the UI (and the relevant gallery entry) that `sorted()` and `list.sort()` happen in one Step.
- [ ] Gallery program added with Scene tests: hand-written insertion sort.
- [ ] Vitest through the app store covers swaps, shifts, duplicates and the sorted region.

## References

DESIGN.md §10 (Animation); D12, D44. Spec user stories 84, 85, 87. Gallery 13.
