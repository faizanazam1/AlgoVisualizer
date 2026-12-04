"""Per-Frame locals cache: suspended Frames reuse their serialised locals, and every write still shows (DESIGN.md section 4)."""

from algoviz_tracer import run
from trace_helpers import heap_at, innermost, ref_id


def module_locals(step):
    return step["stack"][0]["locals"]


def test_global_written_inside_a_function_shows_in_module_locals_on_the_next_step():
    code = (
        "counter = 0\n"
        "def bump():\n"
        "    global counter\n"
        "    counter = 5\n"
        "    return 1\n"
        "bump()\n"
        "seen = counter\n"
    )
    trace = run(code)
    bump_return = [s for s in trace["steps"] if s["event"] == "return" and innermost(s)["func"] == "bump"][0]
    assert module_locals(bump_return)["counter"] == {"k": "prim", "v": 5}
    after = trace["steps"][trace["steps"].index(bump_return) + 1]
    assert module_locals(after)["counter"] == {"k": "prim", "v": 5}


def test_global_written_from_the_innermost_of_a_deep_recursion_shows_in_module_locals():
    code = (
        "depth = 0\n"
        "def f(n):\n"
        "    global depth\n"
        "    if n == 0:\n"
        "        depth = 99\n"
        "        return 0\n"
        "    return f(n - 1)\n"
        "f(3)\n"
    )
    trace = run(code)
    returns = [s for s in trace["steps"] if s["event"] == "return"]
    # Every return Step after the write (all of the f frames unwinding) sees depth = 99 in <module>.
    write_index = [i for i, s in enumerate(trace["steps"]) if s["event"] == "line" and s["line"] == 5][0]
    for step in trace["steps"][write_index + 1 :]:
        assert module_locals(step)["depth"] == {"k": "prim", "v": 99}
    assert returns


def test_nonlocal_written_by_an_inner_function_shows_in_the_outer_frame_on_the_next_step():
    code = (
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
    trace = run(code)
    inner_return = [s for s in trace["steps"] if s["event"] == "return" and innermost(s)["func"] == "outer.inner"][0]
    outer_entry = inner_return["stack"][1]
    assert outer_entry["func"] == "outer"
    assert outer_entry["locals"]["total"] == {"k": "prim", "v": 9}
    after = trace["steps"][trace["steps"].index(inner_return) + 1]
    assert after["stack"][1]["locals"]["total"] == {"k": "prim", "v": 9}
    # The Step for "return done" sees the value that was read from the outer frame's cell.
    return_done = [s for s in trace["steps"] if s["event"] == "line" and s["line"] == 9][0]
    assert return_done["stack"][1]["locals"]["done"] == {"k": "prim", "v": 9}


def test_suspended_frames_keep_their_own_correct_locals_through_a_deep_recursion():
    code = (
        "def f(n, depth):\n"
        "    if n == 0:\n"
        "        return depth\n"
        "    return f(n - 1, depth + 1)\n"
        "f(20, 0)\n"
    )
    trace = run(code)
    assert trace["status"] == "ok"
    checked = 0
    for step in trace["steps"]:
        for frame in step["stack"]:
            if frame["func"] == "f":
                n = frame["locals"]["n"]["v"]
                depth = frame["locals"]["depth"]["v"]
                assert n + depth == 20
                checked += 1
    assert checked > 100


def test_a_list_passed_down_a_recursion_ends_with_the_right_contents():
    code = (
        "def fill(n, acc):\n"
        "    if n == 0:\n"
        "        acc.append(0)\n"
        "        return 0\n"
        "    fill(n - 1, acc)\n"
        "    acc.append(n)\n"
        "    return 0\n"
        "fill(3, [])\n"
    )
    trace = run(code)
    assert trace["status"] == "ok"
    final = trace["steps"][-1]
    # The list is referenced only by the recursive frames, so it reaches the heap through their cached locals.
    fill_frame_list = [f for f in trace["steps"][-2]["stack"] if f["func"] == "fill"]
    list_id = ref_id(fill_frame_list[0]["locals"]["acc"])
    contents = heap_at(trace, len(trace["steps"]) - 1)[list_id]["items"]
    assert [item["v"] for item in contents] == [0, 1, 2, 3]
    assert final["event"] == "return"
