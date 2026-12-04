# 38: Indexed string Card text follows the Selected Frame

Status: ready-for-agent
Blocked by: none
Stage: v1.1

## What to build

An indexed string's Card text is the text of its innermost run, worked out once per Trace (ticket 13, and ticket 18's note that the Card text does not follow the Selected Frame). Its Index Labels do follow the Selected Frame (D61). So when the user selects an outer Frame whose string differs from the innermost one, the Labels describe the outer string while the Card text shows the inner one. The Card's identity does not depend on the Selected Frame (ADR-0001), which is why this was kept.

## Decision needed

- Option 1: keep the innermost text (current behaviour), and note in the Card when the Selected Frame's string differs.
- Option 2: when the Selected Frame holds the string, show that Frame's text in the Card. The Structure and its key stay the same, but the text becomes a per-Step rule (recommended, because the Labels already follow the Selected Frame and the text should match them). Needs a per-Step lookup in `src/structures/strings.ts`, and the pure Scene must stay cheap (ticket 30 performance target).

## Acceptance criteria (for option 2)

- [ ] With an outer Frame selected whose string differs from the innermost, the Card text and the Labels show the same string.
- [ ] With no Frame selected other than the innermost, the Card text is unchanged from today.
- [ ] The Structure identity, key and Card count are unchanged (a test in `src/app/frames.test.ts` on `frames_slices`).
- [ ] The Scene cost stays within the ticket 30 measurement (no regression on `recursion_fib_wide`).
- [ ] `npm test` and the Playwright frames suite pass.

## References

DESIGN.md §18, ticket 18 ("Indexed strings keep the innermost Frame (ticket 13). ... Showing the Selected Frame's string as the Card's text would need a per-Step rule, which is not built."). D61, ADR-0001, D46. Ticket 13 (`src/structures/strings.ts`).

## Decision

Decided: the indexed string Card shows the Selected Frame's text, like its Labels (the Structure itself stays worked out over the whole Trace, ADR-0001).
