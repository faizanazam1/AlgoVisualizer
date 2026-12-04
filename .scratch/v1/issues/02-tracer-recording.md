# 02: Tracer records a Trace

Status: done
Blocked by: 01
Stage: 1

## What to build

The tracer's single entry point: given code (and limits, used in ticket 04), run it and return a Trace in the format of DESIGN.md §4. Runs on plain CPython 3.14 and must not depend on anything Pyodide-specific.

## Acceptance criteria

- [x] `ast.parse` runs first; a syntax error returns status `error` with type, message and line, and nothing runs.
- [x] Only `collections`, `heapq`, `math`, `functools`, `itertools`, `bisect` (and their submodules) may be imported; `js`, `pyodide`, `micropip` and anything else give a clear `error`.
- [x] Only frames whose filename is `<user>` are traced.
- [x] Steps are `line`, `return` (with return value) and `exception` events; `call` events are not Steps.
- [x] Consecutive line events on the same line in the same Frame merge into one Step.
- [x] Shown Frames: `<module>`, user functions/methods, user generator functions while running, `lru_cache`-wrapped functions. Hidden: lambdas, generator expressions, class bodies.
- [x] Only the first exception event of each raise is kept, with `caught: true/false`; an uncaught exception is the final Step and sets `error`.
- [x] Values: primitives, tuples and frozensets inline (tuples may hold refs); ints beyond ±2^53 as `big`; NaN/±inf tagged; bytes, functions, modules and other unsupported values as `opaque` repr.
- [x] Heap objects: list, set, deque, dict (with subclass name such as `Counter`, `defaultdict`), instances (attributes from `__dict__` or `__slots__`). Self-references work.
- [x] Each Step stores the full Frame stack and only changed Heap objects; strong references keep IDs stable for the whole run.
- [x] `input()` raises a clear error ("input() isn't supported here: put your values in the code").
- [x] stdout captured per Step as a delta.
- [x] Built-in `ListNode`, `TreeNode`, `build_list`, `build_tree` available; a user class with the same name replaces the built-in.
- [x] Globals of `<module>` are recorded like locals; functions, classes, modules, built-in helpers and dunder names are left out of locals (D32).
- [x] pytest covers every bullet above through the entry point only.

## References

DESIGN.md §3, §4, §8; D2–D7, D11, D22, D29–D33. ADR-0002, ADR-0003. Spec user stories 4, 6–11, 24, 25, 80–82.
