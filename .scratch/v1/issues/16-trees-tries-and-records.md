# 16: Trees, tries and the record View

Status: done
Blocked by: 15
Stage: 3

## What to build

Binary trees, n-ary trees and tries, plus the record View for any other object.

## Acceptance criteria

- [x] `left`/`right` → binary tree laid out with x = in-order position, y = depth, recomputed per Step, nodes animating by Heap object ID.
- [x] `children` list → n-ary tree laid out by leaf order.
- [x] `children` dict → trie, with the keys as edge labels.
- [x] `parent` ignored for layout, shown on hover only.
- [x] Structural fallback: an instance with two attributes of its own class is a binary tree (attributes in definition order).
- [x] A "tree" containing a cycle falls back to the record View.
- [x] Record View: a table of attributes for any other instance (dataclasses, `__slots__` classes, `LRUCache`-style classes); attributes holding containers drawn inline.
- [x] Node values that are collections drawn inline as compact text.
- [x] Pointer Labels on tree nodes from the Selected Frame.
- [x] Gallery program added with Scene tests: implement trie.
- [x] Vitest through the app store covers each bullet above.

## References

DESIGN.md §6 (Objects), §7; D15 (tree layout), D16 (tree part), D28, D36. Spec user stories 71–73.  Gallery 11.
