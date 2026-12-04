"""Safety limits for a tracer run (DESIGN.md section 9).

The values are generous by design (DESIGN.md flags them). Enforcement is
added in a later ticket; this module only declares them.
"""

from dataclasses import dataclass


@dataclass(frozen=True)
class Limits:
    max_lines: int = 300
    max_chars: int = 15_000
    max_steps: int = 20_000
    max_collection_items: int = 200
    max_heap_objects_per_step: int = 500
    max_string_chars: int = 200
    max_trace_bytes: int = 20_000_000
    recursion_limit: int = 1000
    max_stdout_bytes: int = 50_000
