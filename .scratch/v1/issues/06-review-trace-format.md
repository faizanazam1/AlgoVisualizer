# 06: Review the Trace format

Status: ready-for-human
Blocked by: 05
Stage: 1

## What to do

You personally review the Trace format before UI work builds on it, because interviewers will probe it. Read the TypeScript Trace types and two or three fixtures (one with aliasing, one with an exception).

## Checklist

- [ ] Can you explain each field and why it exists (Step kinds, inline vs Heap values, deltas, static facts)?
- [ ] Does anything in a fixture surprise you or look redundant?
- [ ] Record any change as a comment below; changes become a new ticket before ticket 08 starts.

## References

DESIGN.md §4; ADR-0002, ADR-0003.
