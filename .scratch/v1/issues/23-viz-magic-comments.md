# 23: `# viz:` comments force a View

Status: done
Blocked by: 14, 15
Stage: 4

## What to build

A `# viz: <var> as <view>` comment forces the View of the Structure that variable points at, overriding every other detection signal.

## Acceptance criteria

- [x] `# viz:` comments from the static facts are the top detection priority.
- [x] A forced View that isn't valid for the Structure's whole lifetime is ignored, with a small warning on the Card.
- [x] Unknown variable or View names produce a warning, not a failure.
- [x] Gallery programs may use `# viz:` to make their expected Views deterministic.
- [x] Vitest through the app store covers override, invalid override and unknown names.

## References

DESIGN.md §6 (Priority and Candidates); D9, D24, D34. Spec user story 76.
