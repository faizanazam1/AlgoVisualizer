# 04: Tracer enforces its limits

Status: ready-for-agent
Blocked by: 02, 29
Stage: 1

## What to build

The limits that live inside the tracer (the wall-clock timeout lives in ticket 07). The limits are deliberately generous and flagged as a risk: each one needs a test that goes just past it.

## Acceptance criteria

- [ ] Code over 300 lines or 15,000 characters is rejected before running, with a clear error.
- [ ] Step cap of 20,000 Steps (counted after same-line merging): raises an internal `StepLimit`, keeps the partial Trace, status `step_limit`.
- [ ] Collections over 200 items record the first 200 plus a `truncated` count.
- [ ] More than 500 Heap objects in one Step: excess objects dropped and the Step marked truncated.
- [ ] Strings over 200 characters truncated with the dropped count.
- [ ] Trace size over 20 MB: recording stops, partial Trace kept, status `size_limit`.
- [ ] Recursion limit set to 1,000; going deeper produces a normal `RecursionError` exception Step.
- [ ] stdout over 50 KB truncated with a marker.
- [ ] All limit values come from one limits object passed to the entry point, so tests can lower them.
- [ ] pytest: one test per limit with a program just over it (for example 20,001 Steps, a 201-item list, recursion depth 1,001, 301 lines), asserting status and markers.

## References

DESIGN.md §9; D14, D40. Spec user stories 5, 88, 90–92, 105.
