# 11: Structures drawn as Cards (array View first)

Status: done
Blocked by: 08
Stage: 2

## What to build

The Card system every later View plugs into: grouping Heap objects into Structures over the whole Trace, identity keys and titles, Card layout rules, the array View and raw-value fallback, "View as ▾", pin/hide, and animation keyed by Heap object ID.

## Acceptance criteria

- [x] Structure grouping over the union of all links in the whole Trace (ADR-0001); Structures that share any object merge; containers of containers are one Structure.
- [x] Identity key = (function, variable) of the first Label that ever pointed at the root; a temporary passed straight into a call takes its key from the receiving parameter.
- [x] Card title lists every variable in the Selected Frame that points at the Structure's root(s); `a = b = []` shows both names.
- [x] Cards flow vertically in order of first appearance; unreachable Structures stay in place, greyed out; each Card is sized to its largest state over the Trace, up to a maximum, then scrolls inside. Decide the maximum and record it in DESIGN.md §18.
- [x] Plain values stay in the Value strip; Structures get Cards.
- [x] Array View for lists (default), raw-value fallback View for anything without a better View.
- [x] Detection framework: ranked Candidates per Structure, each valid at every Step of its lifetime; the priority order from D34 is in place even though only array/raw exist yet.
- [x] "View as ▾" lists only valid Candidates; choice remembered per identity key across Steps.
- [x] Pin and hide Cards.
- [x] Elements keyed by Heap object ID animate with 250 ms CSS transitions.
- [x] Vitest through the app store: grouping, merging, aliasing titles, greying, ordering, sizing, Candidate validity, View choice persistence.

## References

DESIGN.md §5, §6 (Priority and Candidates), §10 (layout, animation); D9, D13, D21, D25, D26, D34, D38, D44. ADR-0001. Spec user stories 31, 32, 38–44, 74, 75, 83.
