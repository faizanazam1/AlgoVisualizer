# 14: Stacks, queues, hash maps and sets

Status: ready-for-agent
Blocked by: 11
Stage: 2

## What to build

Detection rules and Views for stacks, queues, dicts and sets, plus inline drawing of nested containers.

## Acceptance criteria

- [ ] Queue: `pop(0)`, `popleft` or `insert(0, …)` usage, or a `deque`; drawn horizontally.
- [ ] Stack: only `append` and `pop()`, plus constant negative reads like `stack[-1]`; drawn vertically.
- [ ] Name hints as a fallback only: `stack`/`stk`/`st`, `queue`/`q`.
- [ ] Hash-map View for dicts, `Counter`, `defaultdict` (default for all dicts).
- [ ] Sets show items in order of first appearance in the Trace; new items appended, removed items disappear, nothing reorders.
- [ ] Containers of containers drawn inline up to 2 levels deep (dict of lists → mini arrays in value cells); deeper levels collapse to text.
- [ ] Priority order respected: static usage beats runtime shape beats name hints.
- [ ] Gallery programs added with Scene tests: valid parentheses (stack), daily temperatures (monotonic stack).
- [ ] Vitest through the app store covers each rule, including a list named `stack` used as a queue (usage wins over the name).

## References

DESIGN.md §6 (Lists, Dicts and sets), §5 (Nesting); D28, D34, D35. Spec user stories 49, 50, 62, 63, 66, 68. Gallery 4, 5.
