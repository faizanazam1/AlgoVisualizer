# One Card per Structure, worked out over the whole Trace

The canvas shows one Card per Structure (a group of connected heap objects, such as one linked list or one tree), not one card per variable. Variables are drawn as Labels pointing into the Structure, and Structures that share any node merge into one Card. A Structure's membership and View are worked out over the union of every link seen in the whole Trace, not per Step, so a Card never splits, merges or switches View while the user scrubs (for example, a linked-list reversal stays one Card throughout).

## Considered Options

- **One card per variable with arrows between cards** (Python Tutor style): simpler, but nodes are drawn twice and the result doesn't look like a whiteboard drawing, which is the project's main selling point.
- **Structures worked out per Step**: simpler to compute, but Cards split, merge and change View while the user scrubs, which makes animation unstable.

## Consequences

- Detection works on a Structure's whole lifetime, so `dp = []` is drawn as an (empty) grid from its first Step.
- Rebinding a variable to a new object moves its Label to a different Structure; the old Structure's Card stays in place, greyed out, once nothing can reach it.
