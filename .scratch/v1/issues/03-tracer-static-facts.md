# 03: Tracer records static facts

Status: done
Blocked by: 01
Stage: 1

## What to build

The static analyser part of the tracer: one AST pass over the code that records facts (never interpretations) into the Trace's static facts. Also finalise the exact shape of the static facts (DESIGN.md §18 open item) and update DESIGN.md §4 with it.

## Acceptance criteria

- [x] Index bindings per function: `nums[i]`, `grid[r][c]`, `s[r]`, including index expressions with arithmetic (`nums[i+1]` binds `i`), and slices `arr[i:j]`.
- [x] Container usage per function and variable: `heapq.*` calls with the variable as first argument, `append`, `pop()`, `pop(0)`, `popleft`, `insert(0, …)`, constant negative reads like `stack[-1]`, other subscripts.
- [x] `# viz: <var> as <view>` comments, with their line.
- [x] Entry function candidates: user-defined functions, and public `Solution` methods, that no other user code calls; for each, the parameter names and the type-hint source text; whether any defined function is called at all.
- [x] The analyser does not pick Views or sample values (ADR-0003).
- [x] pytest covers each fact type through the tracer's entry point, including a `Solution` with helper methods, several uncalled top-level functions, and code with top-level test data but no call.

## References

DESIGN.md §6 (Signals), §8 (Call stub); D8, D11, D23, D32, D34, D37. Spec user stories 12–16, 51, 57, 61–63, 76.
