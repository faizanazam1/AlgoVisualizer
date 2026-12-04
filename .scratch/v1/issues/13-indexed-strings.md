# 13: Strings the code indexes into get Cards

Status: ready-for-agent
Blocked by: 12, 14
Stage: 2

## What to build

A string with an Index binding becomes a Structure keyed by its variable (strings have no stable identity) and is drawn in the array View, one character per cell, with index Labels, slice bands and read highlights.

## Acceptance criteria

- [ ] A string variable with an Index binding gets a Card; one without stays in the Value strip.
- [ ] Rebinding (`s = s[1:]`) updates the same Card in place.
- [ ] Index Labels, ghost cell, slice bands and read highlights from ticket 12 work on string Cards.
- [ ] Lists of strings are ordinary arrays with string cells.
- [ ] Gallery program added with Scene tests: longest substring without repeating characters (string window plus hash map).

## References

DESIGN.md §5 (Indexed strings); D46. Spec user story 58. Gallery 3.
