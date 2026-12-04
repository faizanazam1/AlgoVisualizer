# 15: Linked lists

Status: done
Blocked by: 11
Stage: 3

## What to build

The linked-list View with pointer Labels on nodes, covering singly and doubly linked lists, `random` pointers, cycles, several chains in one Structure, and smooth reversal.

## Acceptance criteria

- [x] Detection by attribute names: `next` → singly linked list; `next` + `prev` → doubly linked list; `random` → extra curved arrows.
- [x] Structural fallback: an instance with exactly one attribute of its own class is a linked list.
- [x] Variables pointing at nodes (`head`, `curr`, `prev`) are Labels on those nodes, from the Selected Frame.
- [x] Several chains in one Structure are laid out as separate rows that link up (merging two sorted lists is one Card).
- [x] Two lists sharing a tail are one Card with both heads labelled.
- [x] A cycle is drawn as an arrow back to the earlier node.
- [x] A reversal stays one Card and nodes/arrows animate by Heap object ID.
- [x] Gallery programs added with Scene tests: reverse linked list, merge two sorted lists, linked list cycle.
- [x] Vitest through the app store covers each bullet above, including a user class with non-standard attribute names.

## References

DESIGN.md §6 (Objects), §7; D21, D25, D36. ADR-0001. Spec user stories 33–36, 70, 72. Gallery 6, 7, 8.
