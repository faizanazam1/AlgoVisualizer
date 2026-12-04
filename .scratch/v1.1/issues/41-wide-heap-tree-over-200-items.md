# 41: Heaps with more than 200 items: how the tree is drawn

Status: ready-for-agent
Blocked by: none
Stage: v1.1

## What to build

A heap of more than 200 items shows only the items the array keeps (the §9 200-item cap), and its tree is as wide as those items, so a long heap scrolls inside its Card (ticket 19 open item (b)). Each node is 80 px wide in the in-order layout, so 200 nodes make a drawing about 16,000 px wide. That is correct under the cap, but hard to read.

## Decision needed

- Option 1: keep the tree as wide as the array, with scrolling (current behaviour, consistent with the array row and §9). Recommended: no new rule, and the array row still shows every kept item.
- Option 2: cap the drawn tree at a fixed number of nodes with a "+N more" control, the way the recursion tree closes calls past its budget (D62). More readable, but a second budget rule and a control to test.

## Acceptance criteria (for option 2)

- [ ] A heap of 200 items draws no more than the chosen node budget, with a "+N more" control that shows the rest when pressed.
- [ ] A heap under the budget is drawn exactly as today (`heaps_tuples`, `heaps_names` unchanged).
- [ ] A Vitest test in `src/structures/heap.test.ts` covers the budget and the control; a Playwright test in `e2e/heaps.spec.ts` covers the control.
- [ ] `npm test` and Playwright pass.

## References

DESIGN.md §18, ticket 19 open item (b) ("A heap of more than 200 items shows only the items the array keeps, and the tree is as wide as they are, so a long heap scrolls inside its Card"). §9 (200-item cap). D62 (recursion tree budget, for comparison). Ticket 19 layout (`src/structures/heap.ts`).

## Decision

Decided: keep the wide scrolling tree. No code change; pin the 200-item behaviour with a test and record the decision.
