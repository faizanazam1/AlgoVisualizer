# 34: Call stub: drop or redefine `anyFunctionCalled`, and set the scope of the placeholder block

Status: ready-for-agent
Blocked by: none
Stage: v1.1

## What to build

Two loose ends in the Call stub (`src/app/callStub.ts`, `StaticHints.anyFunctionCalled` in `tracer/algoviz_tracer/static_facts.py`):

- (a) `anyFunctionCalled` is still recorded, validated (`src/trace/validate.ts`) and tested, but nothing decides from it. The Call stub uses a runtime fact instead, because the static flag also counts calls inside bodies that never run (for example a `Solution` method that calls a helper it never reaches).
- (b) Run is blocked while any `___` remains anywhere in the code, not only on the stub's line. The stub's line is not tracked once the user edits the code, so the block covers every placeholder (`placeholderMessage` and `hasPlaceholderLine` in `callStub.ts`).

## Decision needed

(a) Drop `anyFunctionCalled` from the static facts, its validation and its tests, or redefine it so a helper call counts only when its Frame runs.
- Option 1: drop the field (recommended). Nothing reads it for a decision, so removing it is a smaller and clearer tracer.
- Option 2: redefine it as "a user function was called at runtime", which would duplicate the runtime check the stub already makes.

(b) Keep the block on every `___` in the code (current behaviour), or block only the stub's line.
- Option 1: keep (recommended). Editing the stub's line cannot be tracked, and a stray `___` left anywhere is easy to miss, so blocking every placeholder is the safer rule.
- Option 2: block only the stub's line, found by matching the stub text. Fragile after edits.

## Acceptance criteria (once decided)

- [ ] The chosen option for (a) is applied across the tracer, `validate.ts` and the tests that build the field (`traceStore.test.ts`, `scene.test.ts`, `callStubStore.test.ts`, `fixtures.test.ts`).
- [ ] The chosen option for (b) has a Vitest test in `callStub.test.ts` covering a placeholder on a line other than the stub.
- [ ] DESIGN.md §8 and §4 are updated by the person who makes the change, not by this ticket's agent, unless the user asks.
- [ ] Fixtures are regenerated only if a golden Trace changes, with the diff shown.
- [ ] `npm test` and pytest pass.

## References

DESIGN.md §18, ticket 10 open items (a) and (b). §4 (StaticHints), §8 (Call stub). Ticket 03 (the field was added there).

## Decision

Decided (Claude, on the user's delegation): drop `anyFunctionCalled` from the tracer, types and fixtures; every `___` in the code blocks Run (current behaviour, keep it and pin it with a test).
