"""Frames carry their parameter names in signature order (ticket 08; DESIGN.md section 4)."""

from trace_helpers import run


def frame_named(step, func):
    return next(frame for frame in step["stack"] if frame["func"] == func)


def test_parameters_are_listed_in_signature_order_with_varargs_and_kwargs():
    trace = run(
        "def f(a, b=1, *args, c, d=2, **kw):\n"
        "    return a\n"
        "f(1, 2, 3, c=4)\n"
    )
    step = next(s for s in trace["steps"] if s["event"] == "line" and s["stack"][-1]["func"] == "f")
    assert frame_named(step, "f")["params"] == ["a", "b", "args", "c", "d", "kw"]


def test_positional_only_parameters_are_included():
    trace = run("def f(a, /, b):\n    return a\nf(1, 2)\n")
    step = next(s for s in trace["steps"] if s["stack"][-1]["func"] == "f")
    assert frame_named(step, "f")["params"] == ["a", "b"]


def test_a_method_lists_self_and_module_code_has_no_parameters():
    trace = run("class Solution:\n    def go(self, n):\n        return n\nSolution().go(3)\n")
    method = next(s for s in trace["steps"] if s["stack"][-1]["func"] == "Solution.go")
    assert frame_named(method, "Solution.go")["params"] == ["self", "n"]
    assert all(frame_named(s, "<module>")["params"] == [] for s in trace["steps"])


def test_every_frame_delta_entry_carries_params():
    trace = run("def f(n):\n    return n\nf(1)\n")
    for step in trace["steps"]:
        for frame in step["frameDelta"].values():
            assert isinstance(frame["params"], list)
