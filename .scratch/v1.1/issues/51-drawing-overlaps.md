# 51: Known drawing overlaps

Status: ready-for-human
Blocked by: none
Stage: v1.1

## What to build

§18 records three drawing overlaps as known limits, none checked pixel by pixel:

- Linked lists (ticket 15): a Label can sit under a curved arrow that rises over a node, and `random` arrows can overlap one another when several leave one node.
- Tries (ticket 16): edge labels can overlap when sibling nodes are close.

## Decision needed

- Option 1 (recommended): close as `wontfix`. They are cosmetic, no example in the gallery shows them badly, and fixing them is layout work with no test that could catch a regression short of screenshots.
- Option 2: fix the layout: route curved arrows above the Label line, fan out several `random` arrows from one node, and widen trie slots by their longest edge label. Add Playwright screenshot tests for each.

## Acceptance criteria (for option 2)

- [ ] Each overlap has a fixture and a Playwright screenshot test.
- [ ] `npm test` and Playwright pass.

## References

DESIGN.md §18 (ticket 15 and ticket 16 "Known limits"). `src/structures/linkedList.ts`, `src/structures/tree.ts`.

## Decision

User (2026-12-04): deferred. The user will do front-end and drawing polish separately, so this stays open for that work. Agents do not build it.
