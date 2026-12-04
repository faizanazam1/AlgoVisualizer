# 46: The heap walk costs Steps × reachable objects

Status: ready-for-agent
Blocked by: none
Stage: v1.1

## What to build

At every Step the tracer re-serialises every Heap object reachable from the Frames (`HeapTable.flush`) to find the ones that changed. The cost of a run is therefore the number of Steps times the number of reachable objects, which grows with the square of the input for a structure built one item per Step. The open item from ticket 36 (a list nested 2,000 deep) is one case; a plain linked list is a more common one.

Measured on CPython 3.14.10 on the development machine (Pyodide is slower; the open item's 2.2 s case hits the 5 s timeout there):

| Program | Steps | Time | Share in `flush` |
|---|---|---|---|
| `for i in range(2000): t = [t]` (one line) | 4 | 3.6–4.1 s | — |
| the same loop on two lines | 4,004 | 5.8 s | — |
| 1,000-node linked list built node by node, then walked | 7,006 | 11.1 s | 98% |
| `f(900)` with a 2,000-item global list | 2,707 | 0.5 s | — |

A walk that visits only the objects that changed is not possible here: CPython gives Python code no notice of writes to lists, dicts, sets or instance attributes, so the only way to know that an object did not change is to look at it. Narrowing the walk to the objects the current line can reach is unsound (aliases through function defaults, class attributes and lambda closures are not walked), and patching user classes' `__setattr__` changes the user's code and still misses lists and dicts.

## Decision needed

- Option 1 (recommended): a cheap unchanged-check per object. Keep a shallow snapshot of each list, deque, dict and plain-`__dict__` instance: its type, its length and the item objects themselves, held so their ids cannot be reused. When the same objects sit in the same places, reuse the last serialised state and the child ids it found, instead of serialising again. Sets, `__slots__` classes and objects whose state holds an opaque Value always take the full path. A prototype gave byte-identical Traces on all four programs above and was 1.3–1.7× faster (4.1 → 2.8 s, 5.8 → 3.7 s, 11.1 → 6.5 s, 0.50 → 0.35 s). The cost is still Steps × reachable objects, only cheaper per object.
- Option 2: option 1, plus check every object seen so far in bulk with C-level passes and serialise only the changed and new ones. Estimated 3–4×, not prototyped; it changes which objects are looked at (an object reachable only through a class attribute would start being sent).
- Option 3: leave it. The run ends cleanly with `timeout`, and the README and gallery already ask for small inputs (D43).

## Acceptance criteria (for option 1)

- [ ] `npm run fixtures` leaves no diff: every golden Trace is byte-identical.
- [ ] pytest covers each case that must take the full path: an item replaced by an equal but different object, two big-int writes to one cell on one line (address reuse), `obj.__class__` reassigned, a `bytearray` item (opaque, mutable), a `__slots__` class, a set, and a Step whose objects were dropped by the 500-per-Step cap.
- [ ] A pytest counts full serialisations on the 1,000-node linked list, so that a regression of the fast path fails without a timing test.
- [ ] §18's measurements are updated with the new times.
- [ ] `npm test`, pytest and Playwright pass.

## References

DESIGN.md §18 (ticket 36 open item; "The heap walk re-serialises every reachable Heap object on every Step"), §3 (D5, D6), §9. `tracer/algoviz_tracer/serialize.py` (`HeapTable.flush`, `_serialise`).

## Decision

User (2026-12-04): option 1, the cheap per-object check. Status set to ready-for-agent.

**Where.** `tracer/algoviz_tracer/serialize.py`, `HeapTable` only. The recorder, the Trace format and every golden Trace stay byte-identical (this is a tracer internal, ADR-0003 unaffected).

**Snapshot.** For each heap id, after a full `_serialise`, keep `(shallow, state, children)`:
- `shallow` is `(type(obj), len(obj), items)` where `items` is a tuple holding the objects themselves (so they stay alive and their ids cannot be reused): for a list or deque, its first `max_items` items; for a dict, its first `max_items` entries flattened `(k0, v0, k1, v1, …)`; for an instance with a plain `__dict__` (type exactly `dict`) and no `__slots__` anywhere in its MRO, the `__dict__` entries flattened. Any other object (set, `__slots__` class, no `__dict__`) gets no snapshot and always takes the full path. Read `__dict__` with `object.__getattribute__`, as `_serialise_instance` does, so no user code runs.
- `state` is the serialised HeapObj, and `children` the heap ids that serialising it appended to the walk queue, in order.
- A snapshot is kept only when no Value in `state` (recursing into tuple and frozenset items) is `opaque`: an opaque item may be mutable (a `bytearray`) while its identity stays the same.

**Fast path in `flush`.** For each heap id walked: build the current `shallow`; if a snapshot exists, its type is the same object (`is`), its length is equal, and every item is the same object (`all(map(operator.is_, old, new))` with equal item counts), reuse the snapshot's `state` and extend the queue with its `children`. Otherwise serialise in full and replace (or drop) the snapshot. Then compare with `_last` as today, short-circuiting on identity first (`last is not state and last != state`). `accept` and the 500-per-Step cap are unchanged: an object dropped by the cap is still compared with `_last`, so it is sent at a later Step.

**Children order.** Reusing `children` must queue exactly the ids a full serialisation would, in the same order, so the walk and the delta order are unchanged.

**Tests (pytest, `tracer/tests/test_heap_fast_path.py`).** Each must-take-full-path case from the acceptance criteria, each asserting that the Trace equals a run with the fast path disabled (a module-level switch or a `HeapTable` subclass used only by tests), plus the serialisation count on the 1,000-node linked list (count calls to `_serialise`: the fast path must cut them by at least 90%). No timing assertions.

**Measurement.** Report the four programs' times before and after in the agent's report; the main session updates §18.
