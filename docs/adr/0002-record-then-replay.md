# Record the whole run once, then replay it

The user's code runs once in a Web Worker under a tracer that records every Step; the UI never runs code again and only moves an index through the recorded Trace. This makes stepping backwards free, keeps the UI deterministic, and lets analysis use the whole lifetime of a Structure (ADR-0001). The cost is memory and a hard cap on run length, so the Trace is delta-encoded and bounded by safety limits.

## Considered Options

- **Live stepping with a paused interpreter**: no size cap, but stepping backwards would need re-execution or snapshots of interpreter state, and every step would round-trip to the worker.
