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


OUTPUT_TRUNCATED_MARKER = "\n[output truncated]"


class CapturedStdout:
    """Collects what the user's code prints. The recorder drains it at each Step.

    At most `limit_bytes` of UTF-8 are kept across the whole run. The first write that
    goes past the cap keeps what fits, appends OUTPUT_TRUNCATED_MARKER once and drops the rest.
    """

    def __init__(self, limit_bytes=None):
        self._parts = []
        self._limit = limit_bytes
        self._size = 0
        self._full = False

    def write(self, text):
        if self._full:
            return len(text)
        if self._limit is None:
            self._parts.append(text)
            return len(text)
        data = text.encode("utf-8", "replace")
        room = self._limit - self._size
        if len(data) <= room:
            self._parts.append(text)
            self._size += len(data)
        else:
            kept = data[:room].decode("utf-8", "ignore")
            self._parts.append(kept + OUTPUT_TRUNCATED_MARKER)
            self._size = self._limit
            self._full = True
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
