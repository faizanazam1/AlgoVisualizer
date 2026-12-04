# Python records facts, TypeScript decides

The Python tracer records only raw facts: Frames, locals, Heap objects with stable identities, and static AST hints. All interpretation (grouping Heap objects into Structures, detection, layout, diffs, read highlights) lives in pure TypeScript functions. This keeps the Python side small and the logic interviewers probe unit-testable with Vitest against golden Trace fixtures, without loading Pyodide.

## Considered Options

- **Detect in Python while tracing**: fewer bytes to send, but detection would be split across two languages, slow down tracing, and couldn't use the whole Trace (ADR-0001).
