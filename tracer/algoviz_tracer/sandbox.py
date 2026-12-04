"""The environment the user's code runs in.

Import allow-list, blocked input(), injected helpers and captured stdout.
Import blocking is hygiene, not a sandbox (DESIGN.md section 11).
"""

import builtins

from algoviz_tracer.builtins_helpers import ListNode, TreeNode, build_list, build_tree

ALLOWED_IMPORT_ROOTS = frozenset(
    {"collections", "heapq", "math", "functools", "itertools", "bisect", "__future__", "typing", "dataclasses"}
)
IMPORT_NOTICE = (
    "only collections, heapq, math, functools, itertools, bisect, typing, dataclasses "
    "and __future__ can be imported"
)
INPUT_MESSAGE = "input() isn't supported here: put your values in the code"

_real_import = builtins.__import__


def _guarded_import(name, globals=None, locals=None, fromlist=(), level=0):
    if level:
        raise ImportError("relative imports aren't supported here")
    if name.partition(".")[0] not in ALLOWED_IMPORT_ROOTS:
        raise ImportError(f"import of '{name}' isn't supported here: {IMPORT_NOTICE}")
    return _real_import(name, globals, locals, fromlist, level)


def _blocked_input(prompt=""):
    raise RuntimeError(INPUT_MESSAGE)


class CapturedStdout:
    """Collects what the user's code prints. The recorder drains it at each Step."""

    def __init__(self):
        self._parts = []

    def write(self, text):
        self._parts.append(text)
        return len(text)

    def flush(self):
        pass

    def drain(self):
        text = "".join(self._parts)
        self._parts.clear()
        return text


def make_user_globals():
    """Fresh globals for one run: guarded builtins plus the injected helpers."""
    table = dict(vars(builtins))
    table["__import__"] = _guarded_import
    table["input"] = _blocked_input
    return {
        "__name__": "__main__",
        "__builtins__": table,
        "ListNode": ListNode,
        "TreeNode": TreeNode,
        "build_list": build_list,
        "build_tree": build_tree,
    }
