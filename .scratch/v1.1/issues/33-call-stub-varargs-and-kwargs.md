# 33: Call stub calls `*args` and `**kwargs` like ordinary parameters

Status: ready-for-agent
Blocked by: none
Stage: v1.1

## What to build

The Call stub gives one sample to every parameter of the Entry function (`argumentSample` in `src/app/callStub.ts`). `*args` and `**kwargs` are passed as if they were ordinary positional parameters, which is not how Python calls them. The tracer already lists parameters in signature order with `*args` and `**kwargs` after the others (`parameter_names` in `tracer/algoviz_tracer/recorder.py`, and `static_facts.py` around line 445), but the Entry fact keeps only names, so the stub cannot tell a `*args` from a plain parameter.

Rule (the fix): a `**kwargs` parameter gets no argument in the stub, and a `*args` parameter gets no argument either, so the stub calls the function with its named parameters only. Record each Entry parameter's kind (positional, `*args`, keyword-only, `**kwargs`) in the static facts, and have the stub skip the last two kinds. Keyword-only parameters keep their sample, passed by keyword as the stub does today, unless the code already does that.

## Acceptance criteria

- [ ] A pytest test checks that the Entry fact records each parameter's kind, for `def f(a, b=1, *args, c, d=2, **kw)`.
- [ ] A Vitest test in `src/app/callStub.test.ts`: for `def f(nums, *args, **kw)` the stub is `f(nums_sample)`, with no placeholder and no `___` for `args` or `kw`.
- [ ] A function with only `*args` or `**kwargs` gives a stub that runs with no placeholder blocking Run.
- [ ] Existing stub tests (hint table, name table, Solution methods) pass unchanged.
- [ ] Fixtures are regenerated only if a golden Trace's hints change, through the fixtures script, with the diff shown.
- [ ] `npm test` and pytest pass.

## References

DESIGN.md §18, ticket 10 open item (c) ("`*args` and `**kwargs` are treated as ordinary parameters: the Call stub passes one sample (or a placeholder) for each, which is not how they are called"). DESIGN.md §8 (sample table and name fallback), ADR-0003 (the tracer records the kind, TypeScript decides the stub). `src/trace/types.ts` line 28 documents the parameter order.
