# 35: Cap exception messages

Status: ready-for-agent
Blocked by: none
Stage: v1.1

## What to build

Exception messages (the `error.msg` field and the message in an exception Value) are not capped. Only the Trace size limit bounds them, so one very long message can use a large part of the 20 MB budget and is shown in full in the banner. Strings and collection items are capped in §9; messages are not.

## Decision needed

- Option 1: cap `error.msg` at 200 characters with a `truncated` marker, the same rule as string Values (recommended). It is consistent with the existing §9 string limit, and a banner has no reason to show more than that. Needs a new row in the §9 table, a Playwright test in the limits suite (CLAUDE.md: every §9 limit has one), and the limit must not be loosened later without updating that test.
- Option 2: leave messages uncapped and say so in §9 (current behaviour). The Trace size limit is the only bound. Cheaper, but a single huge message can hit `size_limit` with no clear cause.

## Acceptance criteria (for option 1)

- [ ] `error.msg` longer than 200 characters is cut to 200 with a truncation marker in the Trace, and the banner shows the cut text.
- [ ] A pytest test in `tracer/tests` covers the cap, and the message of a normal exception is unchanged.
- [ ] A Playwright test in the limits suite covers a message over the cap.
- [ ] §9 has a row for the new limit, and the change is made in DESIGN.md by the person who approves it.
- [ ] `npm test`, pytest and Playwright limits suite pass.

## References

DESIGN.md §18, ticket 04 open items ("exception messages and `error.msg` are not capped (only the Trace size bounds them)"). §9 (safety limits, D14, D40). CLAUDE.md Testing rule (every §9 limit has a limits test).

## Decision

Decided: cap `error.msg` and exception `msg` at 200 characters with a `truncated` count, like strings. Add the row to DESIGN.md §9 and a Playwright limits test.
