"""Safety limits for a tracer run (DESIGN.md section 9).

One frozen object carries every in-tracer limit, so tests can lower them.
The values are generous by design (DESIGN.md flags them). The wall-clock
timeout is not here: it lives in the worker (ticket 07).
"""

from dataclasses import dataclass


@dataclass(frozen=True)
class Limits:
    max_lines: int = 300
    max_chars: int = 15_000
    max_steps: int = 20_000
    max_items: int = 200
    max_heap_objects_per_step: int = 500
    max_string: int = 200
    max_exception_message: int = 200  # characters of an exception message (error.msg and exception.msg)
    max_value_depth: int = 100  # levels of nested tuples/frozensets before a value is cut to "…"
    max_trace_bytes: int = 20_000_000
    recursion_limit: int = 1000
    max_stdout_bytes: int = 50_000
