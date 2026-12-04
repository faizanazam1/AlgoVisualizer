# 39: Structures reached through an attribute (`self.stack`, `self.s`, `self.items`)

Status: ready-for-agent
Blocked by: none
Stage: v1.1

## What to build

Static usage, Index bindings, name hints and `# viz:` comments all work on local variables (the tracer's usage facts are per (function, local name)). So a Structure reached only through an attribute such as `self.stack` keeps its default View, an indexed string held in `self.s` gets no Card, and a `# viz:` comment cannot name `self.items`. This is one gap seen from four tickets: 13 (`self.s` is not a Card), 14 (`self.stack` usage is not matched), 23 (a forced View cannot name an attribute) and 15/16 (attribute-held nodes are drawn only through their own slots).

## Decision needed

- Option 1: leave it, and document in §4 and §6 that Views and Cards follow local names only (current behaviour). Simplest; keeps the identity rule of ADR-0001 unchanged.
- Option 2: count attribute usage as evidence for the View of a Structure reached through that attribute, by attribute name, without changing Cards or Labels. Medium change in the tracer's usage facts and `detect.ts` (recommended first step: it fixes the wrong default View for `self.stack` without touching identity).
- Option 3: full support: attributes as Labels and Cards, `self.s` as an indexed string, and `# viz: self.items as array`. Large, touches identity (ADR-0001) and the Label rules (D27). Not recommended for v1.1.

## Acceptance criteria (for option 2)

- [ ] A class whose method does `self.stack.append(...)` and `self.stack.pop()` gets the stack View for the Structure reached through `self.stack`.
- [ ] No Card or Label is added for an attribute (the Structure's Labels are unchanged).
- [ ] A pytest test covers the usage fact for attributes; a Vitest test in `src/structures/detect` tests the View.
- [ ] Fixtures are regenerated through the fixtures script if a golden Trace changes, with the diff shown.
- [ ] `npm test` and pytest pass.

## References

DESIGN.md §18: ticket 14 ("Usage through attributes. `self.stack` is not matched to usage ... Open."), ticket 13 ("Open. A string reached through an attribute (`self.s`) is not a Card"), ticket 23 ("A forced View cannot name an attribute (`self.items`)"). D27, D34, D36, ADR-0001.

## Decision

Decided: count attribute usage (`self.stack.append`) for View choice only, as a first step. Attribute Labels and attribute strings stay out.
