"""Step kinds, return Steps and same-line merging (DESIGN.md sections 4 and 7; D22, D30)."""

from algoviz_tracer import run
from trace_helpers import funcs_of, innermost, lines_of, steps_of


def test_steps_are_only_line_return_or_exception_never_call():
    trace = run("def f():\n    return 1\nf()\n")
    assert {s["event"] for s in trace["steps"]} <= {"line", "return", "exception"}
    assert "call" not in {s["event"] for s in trace["steps"]}


def test_each_line_gets_a_step_and_the_module_ends_with_a_return_step():
    trace = run("a = 1\nb = 2\n")
    assert lines_of(trace) == [1, 2, 2]
    final = trace["steps"][-1]
    assert final["event"] == "return"
    assert final["returnValue"] == {"k": "prim", "v": None}
    assert funcs_of(final) == ["<module>"]


def test_return_step_includes_the_returning_frame_with_its_return_value():
    code = "def f(x):\n    y = x * 2\n    return y + 1\nresult = f(3)\n"
    trace = run(code)
    ret = [s for s in trace["steps"] if s["event"] == "return" and innermost(s)["func"] == "f"][0]
    assert ret["returnValue"] == {"k": "prim", "v": 7}
    assert innermost(ret)["locals"]["y"] == {"k": "prim", "v": 6}  # final locals of the returning frame
    after = trace["steps"][trace["steps"].index(ret) + 1]
    assert innermost(after)["func"] == "<module>"  # the caller continues afterwards


def test_return_without_value_is_none():
    trace = run("def f():\n    pass\nf()\n")
    ret = [s for s in trace["steps"] if s["event"] == "return" and innermost(s)["func"] == "f"][0]
    assert ret["returnValue"] == {"k": "prim", "v": None}


def test_a_return_value_that_is_a_list_is_a_heap_reference():
    trace = run("def f():\n    return [1, 2]\nx = f()\n")
    ret = [s for s in trace["steps"] if s["event"] == "return" and innermost(s)["func"] == "f"][0]
    assert ret["returnValue"]["k"] == "ref"
    assert ret["returnValue"]["id"] in ret["heapDelta"]


def test_consecutive_line_events_on_one_line_in_one_frame_merge_into_one_step():
    trace = run("i = 0\nwhile i < 5: i += 1\n")
    line_steps = steps_of(trace, "line")
    assert [s["line"] for s in line_steps] == [1, 2]
    assert line_steps[1]["stack"][0]["locals"]["i"] == {"k": "prim", "v": 5}  # latest locals are kept


def test_one_line_for_loop_is_a_single_step():
    trace = run("for i in range(5): total = i\n")
    assert lines_of(trace, "line") == [1]
    assert trace["steps"][0]["stack"][0]["locals"]["total"] == {"k": "prim", "v": 4}


def test_one_line_comprehension_is_a_single_step():
    trace = run("xs = [x * x for x in range(5)]\n")
    assert lines_of(trace, "line") == [1]


def test_merged_step_keeps_the_heap_changes_from_every_merged_event():
    trace = run("xs = []\nfor i in range(3): xs.append(i)\n")
    merged = [s for s in trace["steps"] if s["event"] == "line" and s["line"] == 2][0]
    xs_id = trace["steps"][-1]["stack"][0]["locals"]["xs"]["id"]
    assert xs_id in merged["heapDelta"]
    assert merged["heapDelta"][xs_id] == {"t": "list", "items": [{"k": "prim", "v": v} for v in (0, 1, 2)]}


def test_merged_step_stdout_is_appended():
    trace = run("for i in range(3): print(i)\n")
    line_steps = steps_of(trace, "line")
    assert len(line_steps) == 1
    assert line_steps[0]["stdoutDelta"] == "0\n1\n2\n"


def test_a_call_in_between_prevents_merging():
    code = (
        "def f():\n"
        "    return 1\n"
        "for i in range(2): f()\n"
    )
    trace = run(code)
    # Each iteration's line-3 Step is separated by the call's own Steps, so nothing merges.
    assert lines_of(trace, "line") == [1, 3, 2, 3, 2, 3]


def test_different_lines_never_merge():
    trace = run("a = 1\nb = 2\na = 3\n")
    assert lines_of(trace, "line") == [1, 2, 3]
