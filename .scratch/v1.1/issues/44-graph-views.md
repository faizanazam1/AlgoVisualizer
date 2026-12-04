# 44: Graph Views

Status: ready-for-agent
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

User (2026-12-04): option 2, the detection rule and fixtures first. The drawing (layout, D16, and the View) is a later ticket, and "+ Add view" (ticket 43) waits for it. No new dependency.

**Scope.** A pure TypeScript rule in `src/structures/graph.ts`, tested on fixtures. It is not yet a detector: `graph` is not added to `ViewId` or `DETECTORS`, so no Candidate, Card or existing test changes. The rule returns, for one Structure over its whole lifetime (D25), whether a graph Candidate would be offered and at which tier (the existing `Tier`), or nothing. When the drawing ticket lands, it registers the rule as a detector unchanged.

**The rule (to be copied into DESIGN.md §6 as "Graphs (ticket 44)" by the main session).** Three shapes, each checked at every Step of the lifetime (D25); a Step where the Structure is empty passes.

1. **Adjacency dict.** The root is a dict (`Counter` excluded; `defaultdict` included). Every value is a list, set or deque whose items are neighbours, or a dict whose keys are neighbours (weighted: `{u: {v: w}}`). A neighbour is an int or a str (not bool), or a tuple whose first item is one (weighted: `(v, w)`). **Link evidence:** at some Step, some neighbour equals some key of the dict. Without a link it is not a graph (so `defaultdict(list)` grouping anagrams, whose values are never keys, is not one).
2. **Adjacency list.** The root is a list whose every item is a list, set or deque of ints (or tuples whose first item is an int), and every such int is a valid index of the outer list at that Step (0 ≤ v < len). **Link evidence:** some inner container is non-empty at some Step.
3. **Node graph.** Every member is an instance of a user class, or a container owned by one (D28), and either
   - (a) by attribute name: some node has an attribute named `neighbors`, `neighbours`, `adj`, `adjacent` or `edges` holding a list, set or deque of instances (LeetCode 133's `Node`); every instance member is such a node or a node of the same class still being built (as `linkNodeClasses` does for lists); or
   - (b) by structure: the nodes link to instances of their own class (any attribute, any list of them), and the tree shape (`treeShape`) fails at some Step because of a shared child, a node with two parents, or a cycle. A linked list with a cycle (the linked list View already draws it) is excluded.

**Tiers.**
- Adjacency dict: `name` tier when a Label of the Structure is one of `graph`, `adj`, `adj_list`, `adjacency`, `g`, `neighbors`, `neighbours`, `edges`; otherwise `fallback`. The hash map stays the default, so a dict is a graph by default only when its name says so.
- Adjacency list: `name` tier on the same names, otherwise `fallback`. A list of lists is a grid at the runtime tier (D59), which outranks `name`, so an `adj` list of lists stays a grid by default with the graph next in "View as". This keeps the D34 priority order; it is recorded as a known limit.
- Node graph (a) and (b): `runtime` tier, as other attribute and shape rules (D36). It ranks after the tree and linked list Views where those hold, and before the record.

**Not caught (stay as today).** Edge lists (`edges = [[0, 1], [1, 2]]`, a grid), sets of pairs (the visited overlay), a `Graph` class holding its adjacency dict as an attribute (D65: an attribute-held container is part of its instance's record), matrices (`grid[r][c]` with 0/1), and dicts whose values are dicts of non-neighbours.

**Fixtures** (`fixtures/programs/graphs_*.py`, Traces from `npm run fixtures`): `graphs_adjacency_dict` (BFS over `graph = defaultdict(list)` built from an edge list, plus a weighted `{u: {v: w}}` dict named `dist_to`, plus an anagram grouping dict that must not be a graph), `graphs_adjacency_list` (`adj = [[] for _ in range(n)]` topological sort), `graphs_clone_node` (LeetCode 133 `Node(val, neighbors)` with a 4-cycle), `graphs_shared_child` (a binary-shaped class where two parents share a child, today a record).

**Test** `src/structures/graph.test.ts`: for every Structure in those fixtures, the expected result (tier or none), plus every existing fixture's Structures that must not be graphs at a tier above `fallback` (a sweep over `fixtures/traces`, asserting that no existing Structure gets a `name` or `runtime` graph tier, except where the test names it).
