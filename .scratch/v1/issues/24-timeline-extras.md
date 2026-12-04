# 24: Play, change jumps and run to line

Status: ready-for-agent
Blocked by: 11
Stage: 2

## What to build

The timeline features beyond basic stepping, and the animation timing rules.

## Acceptance criteria

- [ ] Play/pause with speeds 0.5×, 1×, 2×, 4×; Space toggles play.
- [ ] "◀ ▶ change" buttons on each Card header jump to the previous/next Step where that Structure changed.
- [ ] Clicking a line number in the gutter plays forward until that line next runs (or to the end).
- [ ] Animation timing: 250 ms; during play, 80% of the Step interval; a new Step requested mid-animation jumps to the end state; dragging the scrubber doesn't animate.
- [ ] Vitest through the app store covers play ticks, change jumps and run-to-line targets.

## References

DESIGN.md §10 (Controls, Animation); D41, D44. Spec user stories 26–29, 86.
