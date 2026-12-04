"""Which Frames are traced and shown (DESIGN.md section 4, D7, D30)."""

from algoviz_tracer import run
from trace_helpers import funcs_of, innermost, lines_of, steps_of


def all_frame_funcs(trace):
    return {frame["func"] for step in trace["steps"] for frame in step["stack"]}


def test_only_user_frames_are_traced_so_stdlib_internals_never_appear():
    # collections.Counter is written in Python, but its frames are not "<user>" code.
    trace = run("from collections import Counter\nc = Counter('abca')\n")
    assert trace["status"] == "ok"
    assert all_frame_funcs(trace) == {"<module>"}


def test_module_frame_is_the_bottom_of_every_stack():
    trace = run("def f():\n    return 1\nx = f()\n")
    assert all(funcs_of(step)[0] == "<module>" for step in trace["steps"])


def test_lambda_is_hidden_and_its_work_counts_as_the_calling_line():
    trace = run("g = lambda x: x + 1\nv = g(1)\nw = g(2)\n")
    assert "<lambda>" not in all_frame_funcs(trace)
    assert lines_of(trace, "line") == [1, 2, 3]  # the lambda bodies add no Steps of their own


def test_generator_expression_is_hidden():
    trace = run("total = sum(x * 2 for x in range(3))\n")
    assert "<genexpr>" not in all_frame_funcs(trace)
    assert lines_of(trace, "line") == [1]


def test_class_body_is_hidden_but_the_class_statement_is_a_line():
    trace = run("class A:\n    x = 1\n    y = 2\nz = A.x\n")
    assert "A" not in all_frame_funcs(trace)
    assert lines_of(trace, "line") == [1, 4]
    assert trace["steps"][-1]["event"] == "return"


def test_user_functions_and_methods_are_shown():
    code = (
        "class Solution:\n"
        "    def solve(self, n):\n"
        "        return n + 1\n"
        "result = Solution().solve(2)\n"
    )
    trace = run(code)
    assert "Solution.solve" in all_frame_funcs(trace)
    solve_steps = [s for s in trace["steps"] if innermost(s)["func"] == "Solution.solve"]
    assert solve_steps


def test_func_of_a_top_level_function_is_its_name():
    trace = run("def twoSum(nums):\n    return nums\ntwoSum([1])\n")
    assert all_frame_funcs(trace) == {"<module>", "twoSum"}


def test_func_of_a_method_is_class_dot_method():
    code = "class Solution:\n    def twoSum(self, nums):\n        return nums\nSolution().twoSum([1])\n"
    trace = run(code)
    assert all_frame_funcs(trace) == {"<module>", "Solution.twoSum"}


def test_func_of_a_nested_function_drops_the_locals_segment():
    code = (
        "def outer():\n"
        "    def inner():\n"
        "        return 1\n"
        "    return inner()\n"
        "outer()\n"
    )
    trace = run(code)
    assert all_frame_funcs(trace) == {"<module>", "outer", "outer.inner"}


def test_a_generator_function_is_shown_while_it_runs_and_not_while_suspended():
    code = (
        "def gen():\n"
        "    yield 1\n"
        "    yield 2\n"
        "for v in gen():\n"
        "    w = v\n"
    )
    trace = run(code)
    assert trace["status"] == "ok"
    gen_steps = [i for i, s in enumerate(trace["steps"]) if any(f["func"] == "gen" for f in s["stack"])]
    assert gen_steps
    # After a yield Step, the caller's next Step must not show the suspended generator.
    for index, step in enumerate(trace["steps"]):
        if step["event"] == "return" and innermost(step)["func"] == "gen" and index + 1 < len(trace["steps"]):
            following = trace["steps"][index + 1]
            assert not any(f["func"] == "gen" for f in following["stack"])


def test_generator_frame_keeps_its_id_across_resumes():
    code = (
        "def gen():\n"
        "    yield 1\n"
        "    yield 2\n"
        "for v in gen():\n"
        "    pass\n"
    )
    trace = run(code)
    gen_ids = {frame["id"] for step in trace["steps"] for frame in step["stack"] if frame["func"] == "gen"}
    assert len(gen_ids) == 1


def test_lru_cache_decorated_function_shows_its_real_calls_as_frames():
    code = (
        "from functools import lru_cache\n"
        "@lru_cache(maxsize=None)\n"
        "def fib(n):\n"
        "    return n if n < 2 else fib(n - 1) + fib(n - 2)\n"
        "answer = fib(4)\n"
    )
    trace = run(code)
    assert trace["status"] == "ok"
    assert "fib" in all_frame_funcs(trace)
    calls = [s for s in steps_of(trace, "line") if innermost(s)["func"] == "fib" and s["line"] == 4]
    # fib(4) makes fib(3) and fib(2) miss the cache; later calls are cache hits, which are invisible.
    assert len(calls) == 5


def test_list_comprehension_is_inlined_and_is_not_a_frame():
    trace = run("xs = [x * x for x in range(5)]\n")
    assert all_frame_funcs(trace) == {"<module>"}
    assert "<listcomp>" not in all_frame_funcs(trace)


def test_frame_ids_tell_recursive_calls_apart_and_stay_stable():
    code = (
        "def f(n):\n"
        "    if n == 0:\n"
        "        return 0\n"
        "    return f(n - 1)\n"
        "f(2)\n"
    )
    trace = run(code)
    deepest = [s for s in trace["steps"] if len(s["stack"]) == 4]
    assert deepest
    ids = [frame["id"] for frame in deepest[0]["stack"][1:]]
    assert len(set(ids)) == 3  # module plus three distinct f frames on the stack
    # Frame ids are assigned at call time, and a frame keeps its id for its whole life.
    for step in trace["steps"]:
        for frame in step["stack"]:
            if frame["func"] == "f":
                assert frame["id"] in ids


def test_stack_is_stored_in_full_with_the_innermost_frame_last():
    code = (
        "def a():\n"
        "    return b()\n"
        "def b():\n"
        "    return c()\n"
        "def c():\n"
        "    return 1\n"
        "a()\n"
    )
    trace = run(code)
    deepest = [s for s in trace["steps"] if innermost(s)["func"] == "c"][0]
    assert funcs_of(deepest) == ["<module>", "a", "b", "c"]
    assert [frame["line"] for frame in deepest["stack"]] == [7, 2, 4, 6]


def test_globals_of_module_are_the_module_frame_locals():
    trace = run("answer = 42\nname_list = [1]\n")
    assert trace["steps"][-1]["stack"][0]["locals"]["answer"] == {"k": "prim", "v": 42}
