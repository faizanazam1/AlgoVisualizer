# 27: Gallery picker

Status: ready-for-agent
Blocked by: 08
Stage: 2

## What to build

A gallery UI that loads ready-made example programs into the editor. The programs themselves are added by the feature tickets (12–22) as they land; this ticket only builds the picker and adds whichever programs already exist.

## Acceptance criteria

- [ ] A gallery menu listing every example program by name and topic.
- [ ] Choosing one replaces the editor contents (after confirming if there are unsaved edits) and runs it.
- [ ] Example programs are read from the same folder the fixtures script uses, so gallery entries and test fixtures can't drift apart.
- [ ] Stretch entries (lru_cache Fibonacci, LRU cache) only if their Views exist.
- [ ] Playwright smoke test: pick an example, it runs, the expected Card appears.

## References

DESIGN.md §14; D47. Spec user story 96.
