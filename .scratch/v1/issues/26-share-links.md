# 26: Share links

Status: done
Blocked by: 25
Stage: 4

## What to build

A share button that puts the code, View choices, pin/hide state and current Step into the URL hash, and opening such a link reproduces the view.

## Acceptance criteria

- [x] Encode code, View choices and pin/hide state (by identity key) and the current Step with `lz-string` into the URL hash; no server involved.
- [x] Opening a link loads the code, runs it automatically, applies the saved choices and lands on the saved Step.
- [x] A warning appears when a link is over about 8,000 characters.
- [x] A malformed or truncated link shows a clear message and loads nothing.
- [x] Vitest: encode/decode round-trip through the app store's import action, malformed input.
- [x] Playwright: open a share link and see the saved Step.

## References

DESIGN.md §11; D49. Spec user stories 97–99.
