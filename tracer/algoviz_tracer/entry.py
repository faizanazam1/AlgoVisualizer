"""The single tracer entry point.

Records raw facts only (ADR-0003); interpretation happens in TypeScript.
Parsing and static facts happen here, and the recording itself is in recorder.py.
"""

import ast

from algoviz_tracer.limits import Limits
from algoviz_tracer.recorder import USER_FILENAME, Recorder
from algoviz_tracer.sandbox import make_user_globals
from algoviz_tracer.static_facts import static_hints


def _empty_hints():
    return {"indexBindings": [], "usage": [], "magic": [], "entry": []}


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


def run(code: str, limits: "Limits | None" = None) -> dict:
    if limits is None:
        limits = Limits()
    try:
        tree = ast.parse(code, filename=USER_FILENAME)
        compiled = compile(tree, USER_FILENAME, "exec")
    except (SyntaxError, ValueError) as err:
        return _syntax_error_trace(code, err)
    hints = static_hints(code)
    return Recorder(limits).run(code, compiled, make_user_globals(), hints)
