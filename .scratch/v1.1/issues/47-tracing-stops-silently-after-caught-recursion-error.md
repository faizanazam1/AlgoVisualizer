# 47: A caught RecursionError ends tracing without saying so

Status: ready-for-human
Blocked by: none
Stage: v1.1

## What to build

Once a `RecursionError` passes through the trace function, CPython switches tracing off for the rest of the run. When the user's code catches it, the code goes on running, but nothing more is recorded. The run ends `ok`, and the Trace jumps from the failing line to the end, with no word about the lines that were skipped:

- Recursion through shown Frames (`def g(n): return g(n - 1)` with `try: g(5000) except RecursionError: pass` then `y = 2`): the caught exception Step is the last Step before the `<module>` return. This is documented in §9 ("tracing has already stopped").
- Recursion through a hidden lambda (`f = lambda n: f(n - 1) + 1 if n else 0` caught the same way): the interpreter's limit is reached inside the tracer's own callback. There is not even an exception Step: the Trace goes from `x = f(5000)` straight to the final return. This is the remaining ticket 04 open item ("recursion through hidden lambdas or generator expressions is bounded only by the interpreter limit").

The uncaught case is fine in both forms: status `error` with a `RecursionError` Step.

## Decision needed

- Option 1 (recommended): say so. After the code finishes, the recorder checks whether tracing was switched off before the end. If it was, the Trace carries a notice that names the last recorded line and says that later lines ran but were not recorded, and the UI shows it as a banner. Covers both forms. The Trace format gets one new optional field (or an `error` alongside status `ok`), checked in `validate.ts`.
- Option 2: option 1, and also count hidden Frames toward the recursion cap, so that the lambda form gets the same `RecursionError` Step as the shown form. Needs a return-only trace on every lambda and generator-expression call, which slows every `key=lambda` sort.
- Option 3: leave it, and pin today's behaviour with pytest.

## Acceptance criteria (for option 1)

- [ ] pytest: both programs above end `ok` with the notice, naming the right line; a run that does not catch a `RecursionError` has no notice.
- [ ] Vitest: `validate.ts` accepts the new field, and the Scene shows the banner.
- [ ] Playwright: the banner appears for the lambda program typed into the editor.
- [ ] `npm test`, pytest and Playwright pass.

## References

DESIGN.md §9 ("Recursion" bullet), §18 (ticket 04 open items). `tracer/algoviz_tracer/recorder.py` (`_global_trace`, `_recursion_error`, `run`), `src/trace/validate.ts`, `src/trace/types.ts`.

## Decision

Waiting for the user.
