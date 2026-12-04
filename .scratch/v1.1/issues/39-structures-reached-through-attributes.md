# 39: Structures reached through an attribute (`self.stack`, `self.s`, `self.items`)

Status: done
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

## Implementation finding (blocked, not done)

- The tracer already records attribute usage: `self.stack.append` gives the usage fact `{func: "MinStack.push", var: "self.stack", ops: ["append"]}`. That dotted var cannot be a local name, so no tracer change is needed; a pytest covers it (`test_self_attribute_usage_is_a_dotted_fact_per_function_and_attribute`).
- The TS half cannot change the View as the ticket describes. `groupHeap` (grouping.ts) always unions an instance with the containers it links to (D36, ADR-0001), so `self.stack`'s list is a member of its instance's Structure and is never a root. The instance is the root, and the stack detector's shape check (`fits`: every member is a list or deque) fails. The existing test `structures_attr_list` asserts the same grouping (`bag` is one record Card with the list inside).
- Making `self.stack` a Structure of its own would change Cards and identity, which this ticket forbids (option 3 territory). The evidence matching alone would be dead code, so it is not implemented.
- Decision needed: either accept option 1 (document that Views follow local names), or reopen the grouping rule for attribute-held containers (a Card-identity change, to be decided in ADR-0001 terms).

## Revised decision

Revised (Claude, on the user's delegation), after the finding above: take option 1. An attribute-held container is part of its instance's Structure (D36, ADR-0001) and is drawn inside the record table, so attribute usage has nothing to choose a View for. Views, Cards, Labels and `# viz:` comments follow local names only; this is documented in DESIGN.md §18. The tracer's dotted usage fact is kept and pinned by the pytest above, so a later grouping change can use it. Reopen as a new ticket only if attribute-held containers get Cards of their own (an ADR-0001 decision).
