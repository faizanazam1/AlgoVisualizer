# 36: Deeply nested values can raise RecursionError inside the trace callback

Status: ready-for-agent
Blocked by: none
Stage: v1.1

## What to build

When a traced Step serialises a deeply nested tuple (or another nested value), the serialiser can hit Python's recursion limit inside the trace callback. The tracer then cannot record the Step cleanly, and the exception is not attributed to user code. The recursion check counts only shown Frames, so this case is not covered by the user's recursion limit. The fix is to make serialisation of nested values bounded, with a defined outcome, and to test it with a nested value that reproduces the failure.

## Decision needed

What to show for a value nested beyond a fixed depth (the depth itself is a new internal bound, to be set near the existing collection cap).
- Option 1: cut the value at that depth and show a string Value `…` in its place (recommended). It needs no schema change, follows the existing truncation style, and the Step is still recorded.
- Option 2: mark the value as unrepresentable (a new Value kind or `truncated` field). Clearer to a reader, but a schema change in the tracer and `validate.ts`.

## Acceptance criteria (for option 1)

- [ ] A pytest test records a Step whose value is nested far beyond the depth bound (for example 2,000 levels of tuples) and the run finishes with the user's own status, not an untraced `RecursionError`.
- [ ] The nested value is shown cut at the bound with the `…` marker; values within the bound are unchanged.
- [ ] A Playwright test in the limits suite covers the nested case, and §9 gets a row for the depth bound.
- [ ] `npm test`, pytest and the limits suite pass.

## References

DESIGN.md §18, ticket 04 open items ("a trace-callback failure inside deeply nested tuple serialisation could still raise `RecursionError` untraced"). §9 (recursion limit, collection and string caps). `tracer/algoviz_tracer/serialize.py` (`value`, the nested serialisers).

## Decision

Decided: cut serialisation at a fixed depth bound and record `{k: "opaque", repr: "…"}` past it; no schema change. pytest for a deeply nested tuple/list.
