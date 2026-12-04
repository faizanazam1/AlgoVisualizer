# 04: Tracer enforces its limits

Status: done
Blocked by: 02, 29
Stage: 1

## What to build

The limits that live inside the tracer (the wall-clock timeout lives in ticket 07). The limits are deliberately generous and flagged as a risk: each one needs a test that goes just past it.

## Acceptance criteria

- [x] Code over 300 lines or 15,000 characters is rejected before running, with a clear error.
- [x] Step cap of 20,000 Steps (counted after same-line merging): raises an internal `StepLimit`, keeps the partial Trace, status `step_limit`.
- [x] Collections over 200 items record the first 200 plus a `truncated` count.
- [x] More than 500 Heap objects in one Step: excess objects dropped and the Step marked truncated.
- [x] Strings over 200 characters truncated with the dropped count.
- [x] Trace size over 20 MB: recording stops, partial Trace kept, status `size_limit`.
- [x] Recursion limit set to 1,000; going deeper produces a normal `RecursionError` exception Step.
- [x] stdout over 50 KB truncated with a marker.
- [x] All limit values come from one limits object passed to the entry point, so tests can lower them.
- [x] pytest: one test per limit with a program just over it (for example 20,001 Steps, a 201-item list, recursion depth 1,001, 301 lines), asserting status and markers.

## References

DESIGN.md §9; D14, D40. Spec user stories 5, 88, 90–92, 105.
