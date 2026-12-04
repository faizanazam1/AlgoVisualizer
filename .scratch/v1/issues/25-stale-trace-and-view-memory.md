# 25: Editing after a run, and View choices across re-runs

Status: ready-for-agent
Blocked by: 11
Stage: 2

## What to build

Editing the code after a run keeps the Trace usable but marks it stale; re-running keeps View choices and pin/hide state for Structures that still exist.

## Acceptance criteria

- [ ] Any edit after a run shows a "Code changed. Run again" banner and turns off the current-line highlight; the canvas stays scrubbable.
- [ ] Re-running clears the stale state.
- [ ] View choices and pin/hide state are stored by identity key and reapplied after a re-run wherever the key still exists (and the View is still a valid Candidate).
- [ ] Vitest through the app store covers stale state and persistence across two fixtures of slightly different code.

## References

DESIGN.md §5 (Naming and identity), §10 (Editing after a run); D38, D42. Spec user stories 93–95.
