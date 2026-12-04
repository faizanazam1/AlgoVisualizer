# 10: Call stub for code that is never called

Status: ready-for-agent
Blocked by: 03, 08
Stage: 1

## What to build

When the code defines functions or a `Solution` class but never calls any of them, offer a Call stub: an editable line inserted into the code that calls the Entry function with sample arguments.

## Acceptance criteria

- [ ] After a run where no defined function was called, the app says so and offers the Call stub.
- [ ] Default Entry function from the static facts: the public `Solution` method no other method calls, otherwise a top-level function nothing else calls; with several candidates, a dropdown (first defined is the default).
- [ ] Arguments from type-hint text using a table of about 10 patterns (`List[int]` → `[2, 7, 11, 15]`, `int` → `9`, `str` → `"abcabcbb"`, `List[List[int]]` → a 3×3 grid, `Optional[ListNode]` → `build_list([1, 2, 3, 4])`, `Optional[TreeNode]` → `build_tree([3, 9, 20, None, None, 15, 7])`, plus `list[...]` lowercase forms, `float`, `bool`, `List[str]`); finalise the table and record it in DESIGN.md §8.
- [ ] Without hints, from parameter names: `nums`, `target`, `head`, `root`, `grid`, `s`, `k`.
- [ ] Unknown arguments become highlighted placeholders that block Run until filled.
- [ ] Method entry functions create `Solution()` in the stub.
- [ ] The stub is inserted as normal editable code.
- [ ] The argument-choosing logic is pure TypeScript (ADR-0003); Vitest covers it through the app store, using fixtures of uncalled code.

## References

DESIGN.md §8; D11, D23, D32. Spec user stories 12–19.
