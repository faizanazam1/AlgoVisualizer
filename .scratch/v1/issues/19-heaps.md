# 19: Heaps

Status: ready-for-agent
Blocked by: 14, 16
Stage: 4

## What to build

A list used with `heapq` drawn as a heap: the array and a mirrored binary tree, kept in sync.

## Acceptance criteria

- [ ] Any list passed to a `heapq.*` function is detected as a heap (static usage, top priority after `# viz:`); name hints `heap`/`pq` as a fallback.
- [ ] Heap View: array plus mirrored tree (index i's children at 2i+1, 2i+2); hovering a cell highlights its tree node and the reverse.
- [ ] Tuple items like `(priority, item)` shown inline in both halves.
- [ ] `heapq.*` calls are single Steps showing before/after (D12); the UI says so.
- [ ] Gallery program added with Scene tests: kth largest element with `heapq`.
- [ ] Vitest through the app store covers detection and the array/tree mapping.

## References

DESIGN.md §6 (Lists), §7; D10, D12, D29, D34. Spec user stories 61, 87. Gallery 12.
