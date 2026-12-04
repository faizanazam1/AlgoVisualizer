# 08: First runnable app: editor, Run, scrubber, Value strip

Status: done
Blocked by: 06, 07
Stage: 1

## What to build

The first end-to-end slice a person can use: write code, press Run, step through it and see plain values, the call stack and output. Introduces the TraceStore and the app store (reducer + Scene selector), which is the main TypeScript test seam.

## Acceptance criteria

- [x] TraceStore rebuilds the full heap and Frames at any Step from a snapshot every 100 Steps plus deltas.
- [x] App store: a pure reducer and a pure Scene selector, as in the spec's Implementation Decisions (module 7). The Scene is plain serialisable data; React components only draw it and dispatch actions.
- [x] CodeMirror 6 editor with Python highlighting and line numbers; you can type while Pyodide loads, with visible loading progress.
- [x] Syntax errors marked in the editor at their line; the code size limit message disables Run.
- [x] Run button; current line highlighted in the editor at each Step.
- [x] Scrubber; step forward/back; step over and step out, each in both directions.
- [x] Keyboard: ←/→ step, Shift+←/→ step over, Space play/pause (play itself arrives in ticket 24; Space may be a no-op until then).
- [x] Value strip shows plain values of the Selected Frame (innermost for now).
- [x] Call stack panel lists active Frames with their arguments.
- [x] stdout panel, truncated marker when capped.
- [x] Uncaught exception: final Step, line underlined in red, banner with type and message. Caught exception: marker on the raise Step.
- [x] Banners for step limit, timeout ("Restarting Python…"), size limit.
- [x] Desktop layout: editor left; Value strip, canvas area (empty for now) and call stack panel right.
- [x] Vitest through the app store with fixtures: stepping and step over/out in both directions, exception Steps, banners, Value strip contents.
- [x] Playwright smoke test: load, type a program, run, step, see values change.

## References

DESIGN.md §5 (Value strip), §10; D5, D13, D22, D26 (layout), D31, D39. Spec user stories 1–5, 11, 20–23, 29, 38, 77, 80–82, 88–92.
