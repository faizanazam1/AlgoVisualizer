# 40: A record that holds a node: its own Card, or drawn inside the record

Status: ready-for-agent
Blocked by: none
Stage: v1.1

## What to build

Today a record that holds a node is one Structure with that node. The node is drawn on the record's Card, not on its own, because a record that holds a node shares that node (the shared-node rule, ADR-0001). Ticket 17 notes that giving the record its own Card needs a rule that tells a record from a tree handle (ticket 16), which is not built. Ticket 19 open item (a) records the same thing for heaps. Ticket 16's "Not built here" also says a node reached only through a record attribute is drawn as text, and edges only follow a node's slots.

## Decision needed

- Option 1: keep the current rule (recommended). The node stays on the record's Card, and its Chip points there. It matches ADR-0001 and needs no new rule, so this is mostly a documentation change plus a test that pins it.
- Option 2: give the record its own Card and draw the node on the tree or list Card, linked by its Chip. Needs a rule that separates a record from a handle (a handle has nodes as its slots; a record's nodes are attributes), and changes gallery expectations.

## Acceptance criteria (for option 1)

- [ ] A fixture `chips_containers` (or a new one) with a record holding a list node has one Card whose drawing contains the node; a Vitest test in `src/app/chips.test.ts` asserts it.
- [ ] §18 ticket 17 and 19 open items are closed in DESIGN.md by the person who approves this decision.
- [ ] `npm test` passes; no golden Trace changes.

## References

DESIGN.md §18, ticket 17 ("Giving the record its own Card would need a rule that tells a record from a tree handle (ticket 16), which is open"), ticket 19 open item (a), ticket 16 "Not built here". D28, D36, ADR-0001, ticket 17's Chip rules.

## Decision

Decided: keep the current rule (ADR-0001) and pin it with a test; record the decision in §18.
