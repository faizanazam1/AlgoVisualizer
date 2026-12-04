# 16: Trees, tries and the record View

Status: ready-for-agent
Blocked by: 15
Stage: 3

## What to build

Binary trees, n-ary trees and tries, plus the record View for any other object.

## Acceptance criteria

- [ ] `left`/`right` → binary tree laid out with x = in-order position, y = depth, recomputed per Step, nodes animating by Heap object ID.
- [ ] `children` list → n-ary tree laid out by leaf order.
- [ ] `children` dict → trie, with the keys as edge labels.
- [ ] `parent` ignored for layout, shown on hover only.
- [ ] Structural fallback: an instance with two attributes of its own class is a binary tree (attributes in definition order).
- [ ] A "tree" containing a cycle falls back to the record View.
- [ ] Record View: a table of attributes for any other instance (dataclasses, `__slots__` classes, `LRUCache`-style classes); attributes holding containers drawn inline.
- [ ] Node values that are collections drawn inline as compact text.
- [ ] Pointer Labels on tree nodes from the Selected Frame.
- [ ] Gallery program added with Scene tests: implement trie.
- [ ] Vitest through the app store covers each bullet above.

## References

DESIGN.md §6 (Objects), §7; D15 (tree layout), D16 (tree part), D28, D36. Spec user stories 71–73.  Gallery 11.
