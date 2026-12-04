# 37: `# viz:` comments apply to a variable in every function

Status: ready-for-agent
Blocked by: none
Stage: v1.1

## What to build

A `# viz:` comment names a variable, not a function, so it forces the View of every Structure with a Label of that name in the run, in any function. A variable reused in two functions therefore gets the same forced View in both (ticket 23, "Open"). The tracer knows the function that encloses each comment's line (it parses the code with `ast`), so the scope could be narrowed without new user syntax.

## Decision needed

- Option 1: scope each comment to the function that contains its line, and leave module-level comments applying to the whole run (recommended). No new syntax. Needs the enclosing function recorded in the magic fact (`static_facts.py`) and used in `analysis.ts` when a forced View is applied.
- Option 2: add a qualified form, for example `# viz: Solution.twoSum.items as array`. More precise, but new syntax to document, and the word list in `magic.ts` would change.
- Option 3: keep the whole-run scope (current behaviour), documented as a known limit.

## Acceptance criteria (for option 1)

- [ ] A fixture with `items` in two functions, where the comment sits in one of them, forces the View in that function only.
- [ ] A module-level comment still applies to the whole run (existing `magic_override` fixture unchanged).
- [ ] A Vitest test in `src/app/magic.test.ts` and the Card warning for an ignored comment still work for the scoped case.
- [ ] Fixtures are regenerated through the fixtures script, with the diff shown; no golden Trace is hand-edited.
- [ ] `npm test` and pytest pass.

## References

DESIGN.md §18, ticket 23 "Open" ("A comment cannot name a function, so a variable reused in two functions gets the same forced View in both"). D63 (`# viz:` comments force a View), ticket 23 "Scope" paragraph. `src/structures/magic.ts`, `tracer/algoviz_tracer/static_facts.py` (magic facts).

## Decision

Decided: a `# viz:` comment applies only in its enclosing function (record the function on the magic fact in the tracer, as a fact). No qualified form for now.
