# 18: Selected Frame and the recursion tree

Status: ready-for-agent
Blocked by: 12, 16
Stage: 3

## What to build

Interactive call stack (choosing whose Labels are drawn) and a recursion tree showing every call made so far.

## Acceptance criteria

- [ ] Only the Selected Frame's Labels are drawn; the innermost Frame is selected by default.
- [ ] Clicking a Frame in the call stack selects it: Labels, Card titles and the Value strip switch to that Frame's variables.
- [ ] Hovering a Frame previews its Labels, faded.
- [ ] Recursion tree: one node per call made up to the current Step, with arguments and (once returned) return values; the active path from the root call to the current call is highlighted.
- [ ] `lru_cache` hits show as calls that return immediately, or no call at all, matching what the Trace records.
- [ ] Decide how a very wide recursion tree is drawn (for example naive Fibonacci at n = 20) and record it in DESIGN.md §18.
- [ ] Gallery program added with Scene tests: max depth of binary tree, recursive.
- [ ] Vitest through the app store covers Frame selection, hover preview and the recursion tree at chosen Steps.

## References

DESIGN.md §5 (Selected Frame), §6 (Read highlights, memoized DP), §7; D18, D27. Spec user stories 45, 46, 77–79. Gallery 9.
