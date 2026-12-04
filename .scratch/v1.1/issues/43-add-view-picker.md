# 43: "+ Add view": show a Structure in a View it is not a Candidate for

Status: ready-for-human
Blocked by: 44, and the graph drawing ticket that follows it
Stage: v1.1

## What to build

The "View as" menu offers only the Candidates of a Structure, ranked (D9). "+ Add view" was cut from v1 (D24): it would let the user draw a Structure in a View it is not a Candidate for, for example a list as a linked list. Ticket 25 keeps a stored View only when it is a Candidate in a later run, so an added View would need its own rule for what happens across re-runs.

## Decision needed

- Option 1: leave it out (current behaviour). The Candidate rules already give every View a clear reason to appear, and the "View as" menu stays honest about what the code shows.
- Option 2: add an "+ Add view" entry at the end of the menu that lists every View, with a warning on the Card when the chosen View does not hold at every Step (the same warning rule as an ignored `# viz:` comment, ticket 23). Recommended if the user wants it, because it reuses the existing warning path.
- Option 3: add it only after graph Views exist (ticket 44), so the picker offers graphs too.

## Acceptance criteria (for option 2)

- [ ] "+ Add view" lists the Views that are not Candidates, and choosing one draws the Structure in it.
- [ ] A View that does not hold at every Step is drawn with the card warning, not hidden.
- [ ] The choice follows the identity key across re-runs (ticket 25 rule), with the same fallback.
- [ ] Vitest through the store and a Playwright test in `e2e/`.
- [ ] `npm test` and Playwright pass.

## References

DESIGN.md §18, "Graph Views, '+ Add view' and the LLM feature: after v1." D9, D24 ("+ Add view" out), ticket 25 (choices by key), ticket 23 (ignored View warning). `src/structures/detect.ts` (Candidates).

## Decision

Deferred to the user: a new feature, not an open bug. Recommendation: add it with the existing warning path for non-Candidate Views.

User (2026-12-04): option 3. Build "+ Add view" only after graph Views exist (ticket 44's rule, then the drawing ticket), so the picker offers graphs too. Not built in this session.
