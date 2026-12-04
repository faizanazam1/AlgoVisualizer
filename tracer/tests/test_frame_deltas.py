"""Frame deltas: each Step lists its stack as Frame ids and carries only new or changed Frames (DESIGN.md section 4, D54)."""

import json

import pytest

from algoviz_tracer import run as run_raw
from trace_helpers import expand_stacks

RECURSION_WITH_SUSPENDED_FRAMES = (
    "def f(n, depth):\n"
    "    if n == 0:\n"
    "        return depth\n"
    "    return f(n - 1, depth + 1)\n"
    "f(5, 0)\n"
)
NONLOCAL_FROM_INNER = (
    "def outer():\n"
    "    total = 1\n"
    "    def inner():\n"
    "        nonlocal total\n"
    "        total = 9\n"
    "        return 0\n"
    "    inner()\n"
    "    done = total\n"
    "    return done\n"
    "outer()\n"
)
GLOBAL_FROM_CALLEE = "counter = 0\ndef bump():\n    global counter\n    counter = 5\n    return 1\nbump()\nseen = counter\n"
GENERATOR = "def gen():\n    yield 1\n    yield 2\nfor v in gen():\n    w = v\n"
ONE_LINE_LOOP = "total = 0\nfor i in range(4): total += i\n"
UNCAUGHT_WITH_FINALLY = "def f():\n    try:\n        raise ValueError('x')\n    finally:\n        y = 2\nf()\n"
CAUGHT_EXCEPTION = "def f(n):\n    try:\n        return 1 / n\n    except ZeroDivisionError:\n        return -1\nf(0)\n"
LIST_PASSED_DOWN = (
    "def fill(n, acc):\n"
    "    if n == 0:\n"
    "        acc.append(0)\n"
    "        return 0\n"
    "    fill(n - 1, acc)\n"
    "    acc.append(n)\n"
    "    return 0\n"
    "fill(3, [])\n"
)


def test_stack_is_a_list_of_frame_ids_innermost_last_and_delta_holds_full_frames():
    trace = run_raw("def a():\n    return b()\ndef b():\n    return 1\na()\n")
    assert trace["status"] == "ok"
    for step in trace["steps"]:
        assert all(type(fid) is int for fid in step["stack"])
        assert len(set(step["stack"])) == len(step["stack"])
        assert set(step["frameDelta"]) <= set(step["stack"])
        for fid, frame in step["frameDelta"].items():
            assert frame["id"] == fid
            assert set(frame) == {"id", "func", "params", "line", "locals"}


def test_module_frame_is_the_first_id_of_every_stack():
    trace = run_raw("def f():\n    return 1\nx = f()\n")
    module_fid = trace["steps"][0]["stack"][0]
    assert all(step["stack"][0] == module_fid for step in trace["steps"])


def test_a_caller_that_has_not_changed_is_not_sent_again_during_a_call():
    trace = run_raw("def f(n):\n    return n\na = 1\nf(2)\n")
    call_line = [i for i, s in enumerate(trace["steps"]) if s["event"] == "line" and s["line"] == 4][0]
    module_fid = trace["steps"][call_line]["stack"][0]
    # The module's locals changed on the Step before the call, so it is sent there.
    assert module_fid in trace["steps"][call_line]["frameDelta"]
    # Inside the call the module's line and locals are unchanged, so only f is sent.
    inside = trace["steps"][call_line + 1]
    assert len(inside["stack"]) == 2
    assert module_fid not in inside["frameDelta"]
    assert set(inside["frameDelta"]) == {inside["stack"][1]}


def test_a_suspended_frame_whose_locals_change_is_sent_on_the_step_where_they_change():
    trace = run_raw(NONLOCAL_FROM_INNER)
    steps = trace["steps"]
    # Inside inner, line 5 is `total = 9` (not yet run) and line 6 is `return 0` (run).
    before_write = [s for s in steps if len(s["stack"]) == 3 and s["event"] == "line" and s["line"] == 5][0]
    after_write = [s for s in steps if len(s["stack"]) == 3 and s["event"] == "line" and s["line"] == 6][0]
    inner_return = [s for s in steps if s["event"] == "return" and len(s["stack"]) == 3][0]
    outer_fid = after_write["stack"][1]
    # outer's line never changes (it is suspended on the call); only its cell variable total does.
    assert outer_fid not in before_write["frameDelta"]
    assert outer_fid in after_write["frameDelta"]
    assert after_write["frameDelta"][outer_fid]["locals"]["total"] == {"k": "prim", "v": 9}
    # Already sent on the Step after the write, so the return Step does not send it again.
    assert outer_fid not in inner_return["frameDelta"]


def test_suspended_callers_are_not_sent_on_the_deepest_step_of_a_recursion():
    trace = run_raw(RECURSION_WITH_SUSPENDED_FRAMES)
    deepest = max(trace["steps"], key=lambda step: len(step["stack"]))
    # Every caller is suspended with unchanged line and locals, so only the innermost Frame is sent.
    assert len(deepest["stack"]) == 7  # module plus six calls of f
    assert set(deepest["frameDelta"]) == {deepest["stack"][-1]}


@pytest.mark.parametrize(
    "code",
    [
        RECURSION_WITH_SUSPENDED_FRAMES,
        NONLOCAL_FROM_INNER,
        GLOBAL_FROM_CALLEE,
        GENERATOR,
        ONE_LINE_LOOP,
        UNCAUGHT_WITH_FINALLY,
        CAUGHT_EXCEPTION,
        LIST_PASSED_DOWN,
    ],
)
def test_frame_delta_is_exactly_the_frames_that_are_new_or_changed_since_the_previous_step(code):
    trace = run_raw(code)
    full_steps = expand_stacks(trace)["steps"]
    previous = {}
    for raw, full in zip(trace["steps"], full_steps):
        current = {frame["id"]: frame for frame in full["stack"]}
        expected = {fid for fid, frame in current.items() if previous.get(fid) != frame}
        assert set(raw["frameDelta"]) == expected
        previous = current


def test_f_900_deep_recursion_trace_is_under_5_mb_of_json():
    trace = run_raw("def f(n): return 0 if n == 0 else f(n - 1)\nf(900)\n")
    assert trace["status"] == "ok"
    size = len(json.dumps(trace))
    assert size < 5_000_000, size
