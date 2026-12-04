# 07: Run code in the browser with a watchdog

Status: done
Blocked by: 05
Stage: 1

## What to build

Running the tracer in real Pyodide in a Web Worker, with progress reporting and a wall-clock watchdog, plus the browser-level tests: parity with CPython and the limits suite.

## Acceptance criteria

- [x] Pyodide (314.x) loads from jsDelivr in a Web Worker as soon as the page opens, reporting loading progress. (Progress is by stage: loading-pyodide, loading-tracer, ready.)
- [x] The worker runs the tracer, reports Steps-so-far every 1,000 Steps, and sends the finished Trace in one message.
- [x] Main-thread controller: starts runs, kills the worker with `worker.terminate()` after 5 s, reports `timeout`, and starts a fresh worker in the background ("Restarting Python…"). No spare worker. No SharedArrayBuffer, no COOP/COEP headers, no interrupt buffer (ADR-0004).
- [x] Playwright parity test: a fixture program run in Pyodide produces the same Trace as its CPython fixture. (All 8 match exactly.)
- [x] Playwright limits suite in the browser: `while True: pass` hits the Step cap with a partial Trace; `sum(range(10**12))` times out and the worker restarts and can run again; recursion depth 1,001; a Trace over 20 MB; over 50 KB of output; 301 lines. Assert the outcome reported by the controller. The one-line `while True: pass` ends in `timeout` (D55); the two-line form hits the Step cap.
- [x] Measure and note in DESIGN.md §18 whether the recursion limit, timeout and size cap hold in real Pyodide; adjust only together with the tests. (They hold; no limit changed.)

## References

DESIGN.md §3, §9, §13; D1, D2, D14, D39, D40, D48. ADR-0002, ADR-0004. Spec user stories 3, 88–92.
