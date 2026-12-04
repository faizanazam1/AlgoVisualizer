# 44: Graph Views

Status: ready-for-human
Blocked by: none
Stage: v1.1

## What to build

Graphs are not a v1 View (D10, D20). Objects that link to each other in arbitrary ways (adjacency lists, dicts of neighbour lists, objects with several references) are drawn today as a record, a raw value, or a list of Chips, not as a graph. D16 already fixes the layout rule for graphs: computed once over the whole Trace, not per Step, so that nodes do not move between Steps.

## Decision needed

- Option 1: build a graph View now, as the spec planned: detection of a graph Candidate (a container of nodes whose links are not a chain or a tree), a whole-Trace layout with stable positions (D16), and a View of its own. Large, and needs a layout library or a hand-written layout (the stack rule forbids a new dependency without asking).
- Option 2: first decide the detection rule only, with a fixture set and a list of expected Candidates, and build the drawing in a later ticket. Smaller first step, still needs a product decision on the rule.
- Option 3: keep graphs out of v1.1 (current state, "after v1").

Recommendation: option 2. Fix the detection rule and the fixtures first, so the layout choice (hand-written against a dependency) can be made with real examples.

## Acceptance criteria (for option 2)

- [ ] A written detection rule in DESIGN.md §6 (by the person who approves it), with the Structures it does and does not catch named.
- [ ] Fixtures for an adjacency dict, a cyclic node set and a record with a neighbour list, with expected Candidates in a Vitest test.
- [ ] No new dependency is added without the user's approval (CLAUDE.md, "Ask before adding any other dependency").

## References

DESIGN.md §18, "Graph Views, '+ Add view' and the LLM feature: after v1." D10 (View set; graph out of v1), D16 (graph layout computed once over the whole Trace), D20 (v1 excludes graphs). §6 (detection), §7 (Views).

## Decision

Deferred to the user: large new feature. Recommendation: detection rule and fixtures first, no new dependency without approval.
