# 28: Mobile layout, dark mode and accessibility

Status: ready-for-agent
Blocked by: 24
Stage: 4

## What to build

The full app usable on phones, dark mode following the system, and a keyboard/accessibility pass.

## Acceptance criteria

- [ ] Below a breakpoint (decide it and record it in DESIGN.md §18), a single column: collapsible editor, Value strip, full-width Cards, fixed bottom bar with scrubber and step buttons.
- [ ] Tap does what hover does on desktop: Chips, Frames, Labels, `parent` pointers, heap cell/node mapping.
- [ ] Swipe left/right steps.
- [ ] Dark mode follows the system setting.
- [ ] Every control reachable by keyboard with an accessible label; colour is never the only signal (read/write highlights, visited overlay, sorted region).
- [ ] Pyodide loading progress clearly visible on phones.
- [ ] Playwright smoke test at a phone-sized viewport: run an example, step with the bottom bar.

## References

DESIGN.md §10 (Platform, Mobile); D45. Spec user stories 30, 100–103.
