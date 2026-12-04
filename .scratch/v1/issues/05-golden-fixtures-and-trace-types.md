# 05: Golden Trace fixtures and TypeScript Trace types

Status: ready-for-agent
Blocked by: 02, 03, 04
Stage: 1

## What to build

The contract between Python and TypeScript: TypeScript types for the Trace, and a script that runs example programs through the tracer on CPython and saves their Traces as JSON fixtures for Vitest.

## Acceptance criteria

- [ ] TypeScript types for the Trace matching what the tracer actually emits (DESIGN.md §4, plus the static facts shape from ticket 03).
- [ ] A command that regenerates every fixture from a folder of example programs; fixtures are never edited by hand.
- [ ] A Vitest test that loads every fixture and checks it against the types at runtime (shape validation), so drift between Python and TypeScript fails CI.
- [ ] Starter example programs covering: plain values and prints, nested function calls, an uncaught and a caught exception, aliasing (`a = b = []`), a step-limit program.
- [ ] CI fails if regenerating fixtures produces a diff (fixtures are committed and up to date).
- [ ] Later tickets add their gallery program to the examples folder and regenerate.

## References

DESIGN.md §4, §13; D3, D48. ADR-0003. Spec user story 107.
