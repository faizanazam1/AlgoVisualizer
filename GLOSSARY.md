# AlgoVisualizer

A browser tool that runs a user's own Python code once, records it, and lets them step forwards and backwards through it while data structures are drawn the way they would be on a whiteboard.

## Running code

**Trace**:
The complete record of one run of the user's code, which the UI replays without running anything again.
_Avoid_: Log, recording, execution history

**Step**:
One moment in a Trace that the scrubber can land on: a line about to run, a function returning, or an exception being raised.
_Avoid_: Event, tick, frame

**Frame**:
One active function call at a given Step, with its local variables.
_Avoid_: Scope, context, stack entry

**Selected Frame**:
The Frame whose variables are currently drawn as Labels; the innermost Frame unless the user picks another one in the call stack.
_Avoid_: Current frame, active frame

**Heap object**:
An object in the traced program that keeps one stable identity for the whole Trace, so aliases are recognisably the same thing.
_Avoid_: Node (reserved for list and tree nodes), reference

**Entry function**:
The function the user defined but never called that the app proposes to call: a function (or `Solution` method) that no other user-defined code calls.
_Avoid_: Main, target function

**Call stub**:
The editable line of code the app inserts to call the Entry function with sample arguments.
_Avoid_: Harness, driver, test call

## Drawing

**Structure**:
A group of Heap objects that are connected at any point in the Trace and are drawn together as one whiteboard drawing, such as one linked list, one tree, or one grid; a string that the code indexes into is also a Structure, tied to its variable rather than to a Heap object.
_Avoid_: Data structure (too broad), object, variable

**View**:
One way of drawing a Structure, such as array, linked list, tree or grid.
_Avoid_: Renderer (that's the implementation), mode, visualization

**Card**:
A box on the canvas that shows one View of one Structure.
_Avoid_: Panel, widget, variable card

**Label**:
A variable name drawn onto the part of a Structure it refers to or indexes, such as `curr` on a list node or `i` on an array cell.
_Avoid_: Pointer, arrow, marker

**Chip**:
A small drawing inside one Card that stands for a node belonging to a different Structure, such as a tree node sitting in a BFS queue.
_Avoid_: Reference, link, token

**Index binding**:
The pairing of an index variable with an array it subscripts in a given function, such as `i` with `nums` because the code reads `nums[i]`; it decides which Card an index's Label appears on. A name an index is computed from, such as `lo` and `hi` in `mid = (lo + hi) // 2`, is bound to the same array too.
_Avoid_: Pointer binding, index link

**Candidate**:
One possible View for a Structure, as proposed and ranked by detection.
_Avoid_: Guess, suggestion, option

**Value strip**:
The compact row showing plain values like `count = 3` that don't get a Card.
_Avoid_: Variables panel, locals bar
