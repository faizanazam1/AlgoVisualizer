"""Safety limits enforced inside the tracer (DESIGN.md section 9, ticket 04).

Each limit has a program just over it. Most tests lower the limit through a Limits object to keep the
suite fast; the ones that name the real default values (20,001 Steps, 201 items, 1,001 deep) use the
defaults. The wall-clock timeout is not here (ticket 07).
"""

import json
import sys

from algoviz_tracer import run as raw_run
from algoviz_tracer.limits import Limits
from trace_helpers import heap_at, locals_at_end, run, steps_of


def limited(**overrides):
    return Limits(**overrides)


def stdout_of(trace):
    return "".join(step.get("stdoutDelta", "") for step in trace["steps"])


def exception_steps(trace):
    return [s for s in trace["steps"] if s["event"] == "exception"]


def counted_bytes(trace):
    """What the size limit counts: the Steps plus the code and hints (DESIGN.md section 9)."""
    parts = [trace["steps"], trace["code"], trace["hints"]]
    return sum(len(json.dumps(part, separators=(",", ":"))) for part in parts)


# Code size (lines and characters), checked before anything runs


def test_code_over_300_lines_is_rejected_before_running():
    code = "print('ran')\n" + "x = 1\n" * 300  # 301 lines
    trace = raw_run(code)
    assert trace["status"] == "code_too_large"
    assert trace["steps"] == []
    assert trace["error"]["msg"] == "Code is 301 lines; the limit is 300."


def test_code_of_exactly_300_lines_runs():
    trace = raw_run("x = 1\n" * 300)
    assert trace["status"] == "ok"


def test_code_over_15000_characters_is_rejected_before_running():
    code = "x = 1\n# " + "a" * 14993  # one line over the character limit
    assert len(code) > 15_000
    trace = raw_run(code)
    assert trace["status"] == "code_too_large"
    assert trace["steps"] == []
    assert trace["error"]["msg"] == f"Code is {len(code)} characters; the limit is 15000."


def test_code_of_exactly_15000_characters_runs():
    code = "x = 1\n# " + "a" * (15_000 - 8)
    assert len(code) == 15_000
    assert raw_run(code)["status"] == "ok"


# Steps (counted after same-line merging)


def test_step_cap_keeps_the_first_20000_steps_and_reports_step_limit():
    # Two lines alternate, so every line event is its own Step: 20,001 Steps in all, plus the module's return.
    code = "x = 0\nfor i in range(10000):\n    x = i\n"
    trace = raw_run(code)
    assert trace["status"] == "step_limit"
    assert len(trace["steps"]) == 20_000
    assert trace["error"]["type"] == "StepLimit"
    assert trace["steps"][-1]["event"] == "line"  # partial: the module never reached its return Step


def test_step_cap_counts_merged_steps_once():
    # One line that runs 50 times is one Step, so it fits a cap of 2.
    trace = run("for i in range(50): x = i\n", limited(max_steps=2))
    assert trace["status"] == "ok"
    assert len(steps_of(trace, "line")) == 1


def test_step_cap_is_exact_with_a_lowered_limit():
    trace = run("a = 1\nb = 2\nc = 3\nd = 4\n", limited(max_steps=3))
    assert trace["status"] == "step_limit"
    assert len(trace["steps"]) == 3


# Collections


def test_list_over_200_items_keeps_the_first_200_and_counts_the_rest():
    trace = run("xs = list(range(201))\n")
    assert trace["status"] == "ok"
    ref = locals_at_end(trace)["xs"]["id"]
    obj = heap_at(trace, len(trace["steps"]) - 1)[ref]
    assert len(obj["items"]) == 200
    assert obj["truncated"] == 1


def test_list_of_exactly_200_items_is_not_marked():
    trace = run("xs = list(range(200))\n")
    obj = heap_at(trace, len(trace["steps"]) - 1)[locals_at_end(trace)["xs"]["id"]]
    assert len(obj["items"]) == 200
    assert "truncated" not in obj


def test_dict_over_200_entries_is_truncated_with_a_count():
    trace = run("d = {i: i for i in range(205)}\n")
    obj = heap_at(trace, len(trace["steps"]) - 1)[locals_at_end(trace)["d"]["id"]]
    assert len(obj["entries"]) == 200
    assert obj["truncated"] == 5


def test_set_over_200_items_is_truncated_with_a_count():
    trace = run("s = set(range(201))\n")
    obj = heap_at(trace, len(trace["steps"]) - 1)[locals_at_end(trace)["s"]["id"]]
    assert len(obj["items"]) == 200
    assert obj["truncated"] == 1


def test_tuple_over_200_items_is_truncated_on_the_value():
    trace = run("t = tuple(range(201))\n")
    value = locals_at_end(trace)["t"]
    assert value["k"] == "tuple"
    assert len(value["items"]) == 200
    assert value["truncated"] == 1


# Heap objects per Step


# One line, so there is no line Step between the three assignments and all of them change in the module's
# return Step. Three outer lists (200, 200, 98 items) and their inner lists: 3 + 200 + 200 + 98 = 501 objects.
HEAP_PROGRAM = "a = [[i] for i in range(200)]; b = [[i] for i in range(200)]; c = [[i] for i in range({n})]\n"


def test_more_than_500_heap_objects_in_one_step_drops_the_excess_and_marks_the_step():
    trace = run(HEAP_PROGRAM.format(n=98))  # 501 objects
    final = trace["steps"][-1]
    assert final["event"] == "return"
    assert len(final["heapDelta"]) == 500
    assert final["truncated"] is True


def test_exactly_500_heap_objects_in_one_step_is_not_truncated():
    trace = run(HEAP_PROGRAM.format(n=97))  # 500 objects
    final = trace["steps"][-1]
    assert len(final["heapDelta"]) == 500
    assert "truncated" not in final


def test_objects_dropped_by_the_per_step_cap_are_sent_in_a_later_step():
    # Cap 2. At line 2 the list and its first inner list fit; the other two inner lists are dropped
    # and are not marked as sent, so the return Step carries them.
    trace = run("xs = [[0], [1], [2]]\ny = 1\n", limited(max_heap_objects_per_step=2))
    line2 = [s for s in trace["steps"] if s["event"] == "line" and s["line"] == 2][0]
    assert line2["truncated"] is True
    assert len(line2["heapDelta"]) == 2
    final = trace["steps"][-1]
    assert "truncated" not in final
    xs_id = locals_at_end(trace)["xs"]["id"]
    assert set(heap_at(trace, len(trace["steps"]) - 1)) >= {xs_id}
    assert len(heap_at(trace, len(trace["steps"]) - 1)) == 4


# Strings


def test_string_over_200_characters_is_truncated_with_the_dropped_count():
    trace = run("s = 'a' * 201\n")
    assert locals_at_end(trace)["s"] == {"k": "prim", "v": "a" * 200, "truncated": 1}


def test_string_of_exactly_200_characters_is_not_marked():
    trace = run("s = 'a' * 200\n")
    assert locals_at_end(trace)["s"] == {"k": "prim", "v": "a" * 200}


# stdout


def test_stdout_over_50_kb_keeps_the_first_50_kb_and_one_marker():
    trace = run("for i in range(60):\n    print('x' * 1000)\n")
    expected_line = "x" * 1000 + "\n"
    assert stdout_of(trace) == (expected_line * 60)[:50_000] + "\n[output truncated]"
    assert trace["status"] == "ok"


def test_stdout_under_50_kb_is_complete_and_unmarked():
    trace = run("for i in range(40):\n    print('x' * 1000)\n")
    assert stdout_of(trace) == ("x" * 1000 + "\n") * 40


# Trace size


def test_trace_over_20_mb_stops_recording_and_keeps_the_partial_trace():
    # Every iteration changes one of 200 strings, so each `for` Step re-sends the 200-item list of
    # 200-character strings (about 40 KB). Half the Steps carry it, so 20 MB is reached after about 1,000 Steps,
    # well before the 2,000-iteration loop ends.
    code = "xs = ['x'] * 200\nfor i in range(2000):\n    xs[i % 200] = f'{i:0200d}'\n"
    trace = raw_run(code)
    assert trace["status"] == "size_limit"
    assert trace["error"]["type"] == "TraceSizeLimit"
    assert 0 < len(trace["steps"]) < 2000
    assert counted_bytes(trace) <= 20_000_000


def test_trace_size_limit_is_enforced_with_a_lowered_limit():
    trace = raw_run("for i in range(100):\n    x = i\n", limited(max_trace_bytes=3000))
    assert trace["status"] == "size_limit"
    assert 0 < len(trace["steps"]) < 100
    assert counted_bytes(trace) <= 3000


# Recursion


RECURSE = "def f(n):\n    return 0 if n == 0 else 1 + f(n - 1)\nf({depth})\n"


def test_recursion_depth_990_succeeds():
    trace = run(RECURSE.format(depth=990))
    assert trace["status"] == "ok"
    assert exception_steps(trace) == []


def test_recursion_depth_1001_gives_a_recursion_error_step_at_the_deepest_frame():
    trace = run(RECURSE.format(depth=1001))
    assert trace["status"] == "error"
    assert trace["error"]["type"] == "RecursionError"
    exc = exception_steps(trace)
    assert len(exc) == 1
    assert exc[0]["exception"] == {"type": "RecursionError", "msg": "maximum recursion depth exceeded", "caught": False}
    assert exc[0]["stack"][-1]["func"] == "f"
    assert trace["steps"][-1] is exc[0]


def test_recursion_limit_is_restored_after_a_run():
    before = sys.getrecursionlimit()
    run(RECURSE.format(depth=1001))
    assert sys.getrecursionlimit() == before


def test_recursion_limit_can_be_lowered():
    assert run(RECURSE.format(depth=5), limited(recursion_limit=10))["status"] == "ok"
    trace = run(RECURSE.format(depth=20), limited(recursion_limit=10))
    assert trace["status"] == "error"
    assert trace["error"]["type"] == "RecursionError"


def test_step_limit_is_not_swallowed_by_except_exception_in_a_loop():
    from algoviz_tracer.limits import Limits
    from algoviz_tracer import run as run_raw

    code = "while True:\n    try:\n        x = 1\n    except Exception:\n        pass\n"
    trace = run_raw(code, Limits(max_steps=50))
    assert trace["status"] == "step_limit"
    assert len(trace["steps"]) == 50


# Nested values (ticket 36): tuples past max_value_depth are cut to an opaque "…"


def nested_tuples(levels):
    return f"t = ()\nfor i in range({levels}): t = (t,)\nx = 1\n"


def depth_and_tail(value):
    """Walks down a chain of one-item tuples: (number of tuples passed, the value after the chain)."""
    depth = 0
    while value["k"] == "tuple" and value["items"]:
        depth += 1
        value = value["items"][0]
    return depth, value


def test_tuple_nested_2000_levels_finishes_with_status_ok_and_is_cut_at_the_depth_bound():
    trace = run(nested_tuples(2000))
    assert trace["status"] == "ok", trace.get("error")
    depth, tail = depth_and_tail(locals_at_end(trace)["t"])
    assert depth == 100  # Limits.max_value_depth
    assert tail == {"k": "opaque", "repr": "…"}


def test_tuple_nested_100_levels_is_not_cut_and_101_is():
    depth, tail = depth_and_tail(locals_at_end(run(nested_tuples(99)))["t"])
    assert (depth, tail) == (99, {"k": "tuple", "items": []})  # innermost at depth 99: inside the bound
    depth, tail = depth_and_tail(locals_at_end(run(nested_tuples(100)))["t"])
    assert (depth, tail) == (100, {"k": "opaque", "repr": "…"})


def test_nested_tuple_inside_a_function_finishes_with_status_ok():
    code = "def f():\n    t = ()\n    for i in range(2000): t = (t,)\n    return 1\nf()\n"
    trace = run(code)
    assert trace["status"] == "ok", trace.get("error")
    assert trace["steps"][-1]["event"] == "return"


def test_nested_frozensets_2000_levels_finish_with_status_ok():
    trace = run("t = frozenset()\nfor i in range(2000): t = frozenset([t])\nx = 1\n")
    assert trace["status"] == "ok", trace.get("error")


def test_lists_nested_2000_deep_finish_with_status_ok():
    # Lists are heap references, so nesting never recurses in the serialiser; each list is its own heap object.
    trace = run("t = []\nfor i in range(2000): t = [t]\nx = 1\n")
    assert trace["status"] == "ok", trace.get("error")
    assert trace["steps"][-1]["event"] == "return"
