"""Entry point, syntax errors, the import allow-list and input() (DESIGN.md sections 8 and 9)."""

import pytest

from algoviz_tracer.limits import Limits
from trace_helpers import run


def test_syntax_error_returns_error_and_runs_nothing():
    trace = run("print('ran')\nx = (\n")
    assert trace["status"] == "error"
    assert trace["steps"] == []
    assert trace["error"]["type"] == "SyntaxError"
    assert trace["error"]["line"] == 2
    assert trace["error"]["msg"]


def test_compile_time_error_is_reported_before_running():
    trace = run("x = 1\nreturn 5\n")  # ast.parse accepts this; the compiler rejects it
    assert trace["status"] == "error"
    assert trace["steps"] == []
    assert trace["error"]["type"] == "SyntaxError"
    assert trace["error"]["line"] == 2


def test_trace_carries_code_and_hints_after_a_successful_parse():
    trace = run("x = 1\n")
    assert trace["code"] == "x = 1\n"
    assert set(trace["hints"]) >= {"indexBindings", "usage", "magic", "entry"}


def test_accepts_an_explicit_limits_object():
    assert run("x = 1", Limits())["status"] == "ok"


def test_empty_program_is_a_single_return_step_on_line_one():
    trace = run("")
    assert trace["status"] == "ok"
    assert [(s["event"], s["line"]) for s in trace["steps"]] == [("return", 1)]


@pytest.mark.parametrize(
    "code",
    [
        "import collections",
        "from collections import deque",
        "import collections.abc",
        "import heapq",
        "import math",
        "import functools",
        "from functools import lru_cache",
        "import itertools",
        "import bisect",
        "from __future__ import annotations",
        "from typing import List, Optional",
        "import typing",
        "import dataclasses",
        "from dataclasses import dataclass",
    ],
)
def test_allowed_stdlib_imports_run(code):
    assert run(code + "\nx = 1")["status"] == "ok"


def test_leetcode_style_signatures_with_typing_imports_run():
    code = (
        "from typing import List, Optional\n"
        "class Solution:\n"
        "    def twoSum(self, nums: List[int], target: int) -> List[int]:\n"
        "        return [0, 1]\n"
        "answer = Solution().twoSum([2, 7], 9)\n"
    )
    trace = run(code)
    assert trace["status"] == "ok"


def test_unimported_annotations_are_fine_because_annotations_are_lazy():
    code = (
        "class Solution:\n"
        "    def f(self, nums: List[int]) -> int:\n"
        "        return 1\n"
        "answer = Solution().f([1])\n"
    )
    trace = run(code)
    assert trace["status"] == "ok"
    assert trace["steps"][-1]["stack"][0]["locals"]["answer"] == {"k": "prim", "v": 1}


def test_dataclass_definitions_run_and_their_instances_are_recorded():
    code = (
        "from dataclasses import dataclass\n"
        "@dataclass\n"
        "class Point:\n"
        "    x: int\n"
        "    y: int = 0\n"
        "p = Point(3)\n"
    )
    trace = run(code)
    assert trace["status"] == "ok"
    p_id = trace["steps"][-1]["stack"][0]["locals"]["p"]["id"]
    assert trace["steps"][-1]["heapDelta"][p_id]["attrs"] == {"x": {"k": "prim", "v": 3}, "y": {"k": "prim", "v": 0}}


@pytest.mark.parametrize("module", ["js", "pyodide", "micropip", "os", "sys", "json"])
def test_other_imports_are_an_error(module):
    trace = run(f"x = 1\nimport {module}\ny = 2\n")
    assert trace["status"] == "error"
    assert trace["error"]["type"] == "ImportError"
    assert trace["error"]["line"] == 2
    assert f"'{module}'" in trace["error"]["msg"]
    assert "only collections, heapq, math, functools, itertools, bisect, typing, dataclasses and __future__" in (
        trace["error"]["msg"]
    )
    assert trace["steps"][-1]["event"] == "exception"


def test_blocked_import_inside_a_function_is_an_error():
    trace = run("def f():\n    import js\nf()\n")
    assert trace["status"] == "error"
    assert trace["error"]["type"] == "ImportError"
    assert trace["error"]["line"] == 2


def test_blocked_import_can_be_caught_by_user_code():
    trace = run("try:\n    import js\nexcept ImportError:\n    ok = True\n")
    assert trace["status"] == "ok"


def test_input_raises_the_exact_message():
    trace = run('n = input("how many? ")\n')
    assert trace["status"] == "error"
    assert trace["error"]["msg"] == "input() isn't supported here: put your values in the code"
    assert trace["error"]["line"] == 1


FULL_EMPTY_HINTS = {
    "indexBindings": [],
    "subscripts": [],
    "usage": [],
    "assignments": [],
    "magic": [],
    "entry": [],
    "anyFunctionCalled": False,
}


def test_error_and_size_traces_carry_the_full_empty_hints_shape():
    # Every Trace has the same hints keys, whatever its status (the TypeScript Trace type relies on it).
    assert run("def f(:\n")["hints"] == FULL_EMPTY_HINTS
    assert run("x = 1\nreturn 5\n")["hints"] == FULL_EMPTY_HINTS
    too_long = run("x = 1\n" * 301, None)
    assert too_long["status"] == "code_too_large"
    assert too_long["hints"] == FULL_EMPTY_HINTS
