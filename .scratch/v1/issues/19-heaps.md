# 19: Heaps

Status: done
Blocked by: 14, 16
Stage: 4

## What to build

A list used with `heapq` drawn as a heap: the array and a mirrored binary tree, kept in sync.

## Acceptance criteria

- [x] Any list that `heappush`, `heappop`, `heapify`, `heappushpop` or `heapreplace` works on is detected as a heap (static usage, top priority after `# viz:`); `heapq.merge`, `nlargest` and `nsmallest` do not count (D34); name hints `heap`/`pq` as a fallback.
- [x] Heap View: array plus mirrored tree (index i's children at 2i+1, 2i+2); hovering a cell highlights its tree node and the reverse.
- [x] Tuple items like `(priority, item)` shown inline in both halves.
- [x] `heapq.*` calls are single Steps showing before/after (D12); the UI says so.
- [x] Gallery program added with Scene tests: kth largest element with `heapq`.
- [x] Vitest through the app store covers detection and the array/tree mapping.

## References

DESIGN.md §6 (Lists), §7; D10, D12, D29, D34. Spec user stories 61, 87. Gallery 12.
