"""The single tracer entry point.

Records raw facts only (ADR-0003); interpretation happens in TypeScript.
Parsing and static facts happen here, and the recording itself is in recorder.py.
"""

import ast

from algoviz_tracer.limits import Limits
from algoviz_tracer.recorder import USER_FILENAME, Recorder
from algoviz_tracer.sandbox import make_user_globals
from algoviz_tracer.static_facts import _empty_shape, static_hints


def _empty_hints():
    return _empty_shape()


def _code_too_large(code, limits):
    """Why the code is over the size limits (DESIGN.md section 9), or None when it is within them."""
    lines = len(code.splitlines())
    if lines > limits.max_lines:
        return f"Code is {lines} lines; the limit is {limits.max_lines}."
    if len(code) > limits.max_chars:
        return f"Code is {len(code)} characters; the limit is {limits.max_chars}."
    return None


def _code_too_large_trace(code, message):
    return {
        "code": code,
        "steps": [],
        "status": "code_too_large",
        "error": {"type": "CodeTooLarge", "msg": message, "line": 1},
        "hints": _empty_hints(),
    }


def _syntax_error_trace(code, err):
    error_type = "SyntaxError" if isinstance(err, SyntaxError) else type(err).__name__
    line = getattr(err, "lineno", None) or 1
    message = getattr(err, "msg", None) or str(err)
    return {
        "code": code,
        "steps": [],
        "status": "error",
        "error": {"type": error_type, "msg": message, "line": line},
        "hints": _empty_hints(),
    }


def run(code: str, limits: "Limits | None" = None, on_progress=None) -> dict:
    """Trace `code`. `on_progress(steps)` is called every 1,000 committed Steps (used by the worker)."""
    if limits is None:
        limits = Limits()
    too_large = _code_too_large(code, limits)
    if too_large is not None:
        return _code_too_large_trace(code, too_large)
    try:
        tree = ast.parse(code, filename=USER_FILENAME)
        compiled = compile(tree, USER_FILENAME, "exec")
    except (SyntaxError, ValueError) as err:
        return _syntax_error_trace(code, err)
    hints = static_hints(code)
    return Recorder(limits, on_progress).run(code, compiled, make_user_globals(), hints)
