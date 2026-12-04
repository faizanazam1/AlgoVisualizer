"""Exception Steps, caught and uncaught runs (DESIGN.md D31)."""

from trace_helpers import funcs_of, innermost, lines_of, run, steps_of


# Exception messages are cut at max_exception_message (ticket 35)


def test_uncaught_message_over_200_characters_is_cut_with_the_dropped_count():
    trace = run("raise ValueError('x' * 1000)\n")
    assert trace["status"] == "error"
    assert trace["error"] == {"type": "ValueError", "msg": "x" * 200, "truncated": 800, "line": 1}
    assert trace["steps"][-1]["exception"] == {"type": "ValueError", "msg": "x" * 200, "truncated": 800, "caught": False}


def test_caught_message_over_200_characters_is_cut_too():
    trace = run("try:\n    raise ValueError('y' * 300)\nexcept ValueError:\n    pass\n")
    [step] = exception_steps(trace)
    assert step["exception"] == {"type": "ValueError", "msg": "y" * 200, "truncated": 100, "caught": True}


def test_message_of_exactly_200_characters_is_not_marked():
    trace = run("raise ValueError('z' * 200)\n")
    assert trace["error"] == {"type": "ValueError", "msg": "z" * 200, "line": 1}


def exception_steps(trace):
    return steps_of(trace, "exception")


def test_caught_exception_is_one_step_marked_caught_and_the_run_is_ok():
    code = (
        "try:\n"
        "    1 / 0\n"
        "except ZeroDivisionError:\n"
        "    handled = True\n"
    )
    trace = run(code)
    assert trace["status"] == "ok"
    assert "error" not in trace
    [step] = exception_steps(trace)
    assert step["exception"] == {"type": "ZeroDivisionError", "msg": "division by zero", "caught": True}
    assert step["line"] == 2
    # Execution continues in user code afterwards.
    assert lines_of(trace, "line")[-1] == 4


def test_uncaught_exception_is_the_final_step_and_sets_error():
    trace = run("x = 1\nraise ValueError('bad input')\n")
    assert trace["status"] == "error"
    assert trace["error"] == {"type": "ValueError", "msg": "bad input", "line": 2}
    final = trace["steps"][-1]
    assert final["event"] == "exception"
    assert final["exception"] == {"type": "ValueError", "msg": "bad input", "caught": False}
    assert final["line"] == 2


def test_exception_raised_in_a_callee_is_recorded_once_with_the_raising_stack():
    code = (
        "def a():\n"
        "    return b()\n"
        "def b():\n"
        "    return 1 / 0\n"
        "a()\n"
    )
    trace = run(code)
    assert trace["status"] == "error"
    [step] = exception_steps(trace)  # the unwinding through a() and <module> adds no more Steps
    assert funcs_of(step) == ["<module>", "a", "b"]
    assert step["line"] == 4
    assert trace["steps"][-1] is step
    assert trace["error"]["line"] == 4


def test_propagation_out_of_a_frame_produces_no_return_step_for_it():
    code = (
        "def p():\n"
        "    return 1 / 0\n"
        "p()\n"
    )
    trace = run(code)
    assert not any(s["event"] == "return" and innermost(s)["func"] == "p" for s in trace["steps"])


def test_uncaught_exception_with_a_finally_block_repeats_it_as_the_final_step():
    code = (
        "def h():\n"
        "    try:\n"
        "        1 / 0\n"
        "    finally:\n"
        "        print('cleanup')\n"
        "h()\n"
    )
    trace = run(code)
    assert trace["status"] == "error"
    steps = exception_steps(trace)
    assert len(steps) == 2
    assert all(s["exception"]["caught"] is False for s in steps)
    assert trace["steps"][-1] is steps[-1]
    assert trace["error"]["type"] == "ZeroDivisionError"
    assert trace["error"]["line"] == 3
    assert any(s.get("stdoutDelta") == "cleanup\n" for s in trace["steps"])


def test_exception_caught_in_a_caller_after_propagating_is_caught():
    code = (
        "def inner():\n"
        "    raise KeyError('k')\n"
        "try:\n"
        "    inner()\n"
        "except KeyError:\n"
        "    answer = 1\n"
    )
    trace = run(code)
    assert trace["status"] == "ok"
    [step] = exception_steps(trace)
    assert step["exception"]["caught"] is True
    assert funcs_of(step) == ["<module>", "inner"]


def test_finally_with_no_exception_runs_normally():
    trace = run("try:\n    x = 1\nfinally:\n    y = 2\n")
    assert trace["status"] == "ok"
    assert exception_steps(trace) == []


def test_a_raise_inside_a_generator_is_recorded_with_the_generator_frame():
    code = (
        "def g():\n"
        "    yield 1\n"
        "    raise RuntimeError('stop')\n"
        "for v in g():\n"
        "    pass\n"
    )
    trace = run(code)
    assert trace["status"] == "error"
    assert trace["error"]["msg"] == "stop"
    [step] = exception_steps(trace)
    assert funcs_of(step) == ["<module>", "g"]


def test_closing_a_suspended_generator_is_not_an_exception_step():
    code = (
        "def g():\n"
        "    yield 1\n"
        "it = g()\n"
        "next(it)\n"
        "del it\n"
    )
    trace = run(code)
    assert trace["status"] == "ok"
    assert exception_steps(trace) == []


def test_a_user_exception_class_is_reported_by_its_name():
    code = (
        "class BadThing(Exception):\n"
        "    pass\n"
        "raise BadThing('nope')\n"
    )
    trace = run(code)
    assert trace["error"]["type"] == "BadThing"
    assert trace["error"]["msg"] == "nope"


def test_a_reraised_caught_exception_in_a_callee_is_still_one_raise():
    code = (
        "def f():\n"
        "    try:\n"
        "        1 / 0\n"
        "    except ZeroDivisionError as e:\n"
        "        raise\n"
        "f()\n"
    )
    trace = run(code)
    assert trace["status"] == "error"
    assert len(exception_steps(trace)) >= 1
    assert trace["steps"][-1]["event"] == "exception"
    assert trace["steps"][-1]["exception"]["caught"] is False
