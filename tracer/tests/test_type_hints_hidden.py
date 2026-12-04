"""Type hints are not data, so the trace never shows them (ticket 70; D32)."""

import pytest
from trace_helpers import run


def module_locals(trace):
    return trace["steps"][-1]["stack"][0]["locals"]


@pytest.mark.parametrize(
    "line",
    [
        "from typing import Dict, List, Optional, Tuple, Set, Callable, Iterable, Deque, DefaultDict, Any, Union",
        "from typing import TypeVar\nT = TypeVar('T')",
        "from typing import ParamSpec, TypeVarTuple\nP = ParamSpec('P')\nTs = TypeVarTuple('Ts')",
        "IntList = list[int]",
        "MaybeInt = int | None",
        "from typing import Optional\nAlias = Optional[int]",
        "type Pair = tuple[int, int]",
    ],
)
def test_type_hints_at_module_level_are_not_recorded(line):
    trace = run(line + "\nx = 1\n")
    assert trace["status"] == "ok"
    assert module_locals(trace) == {"x": {"k": "prim", "v": 1}}


def test_a_type_hint_local_inside_a_function_is_not_recorded():
    trace = run("from typing import List\ndef f():\n    hint = List[int]\n    y = 2\n    return y\nf()\n")
    f_steps = [s for s in trace["steps"] if s["stack"][-1]["func"] == "f"]
    assert "hint" not in f_steps[-1]["stack"][-1]["locals"]
    assert f_steps[-1]["stack"][-1]["locals"]["y"] == {"k": "prim", "v": 2}


def test_data_beside_the_hints_is_still_recorded():
    trace = run("from typing import List\nfrom math import inf\nnums: List[int] = [1, 2]\n")
    names = set(module_locals(trace))
    assert names == {"inf", "nums"}
