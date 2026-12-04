# 17: Chips for containers that hold nodes

Status: ready-for-agent
Blocked by: 14, 16
Stage: 3

## What to build

A container holding nodes (a BFS queue of tree nodes, a set of visited nodes, a record attribute pointing at a node) is its own Structure and Card, and each node in it is drawn as a Chip.

## Acceptance criteria

- [ ] Containers of nodes are separate Structures from the nodes' Structure.
- [ ] Each node reference is drawn as a Chip showing the node's value.
- [ ] Hovering a Chip highlights the matching node on its own Card; no arrows between Cards.
- [ ] Works for queues, stacks, lists, sets, dict values, tuple items (`(node, depth)`) and record attributes.
- [ ] Gallery program added with Scene tests: level-order BFS over a binary tree.
- [ ] Vitest through the app store covers Structure separation and the Chip-to-node mapping in the Scene.

## References

DESIGN.md §5 (Nesting); D28, D29. Spec user stories 47, 48. Gallery 10.
