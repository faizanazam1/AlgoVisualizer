"""The TracingStopped notice: tracing switched off after a caught RecursionError (ticket 47)."""

from algoviz_tracer import run as raw_run
from algoviz_tracer.limits import Limits

LAMBDA_PROGRAM = (
    "f = lambda n: f(n - 1) + 1 if n else 0\n"
    "try:\n"
    "    x = f(5000)\n"
    "except RecursionError:\n"
    "    pass\n"
    "y = 2\n"
)

SHOWN_PROGRAM = (
    "def g(n):\n"
    "    return g(n - 1)\n"
    "try:\n"
    "    g(5000)\n"
    "except RecursionError:\n"
    "    pass\n"
    "y = 2\n"
)


def test_caught_recursion_through_a_hidden_lambda_gets_the_notice_on_the_call_line():
    trace = raw_run(LAMBDA_PROGRAM)
    assert trace["status"] == "ok"
    assert trace["notice"] == {"type": "TracingStopped", "line": 3}
    # Nothing after the caught error is recorded, so the last Step is the call itself, then the module return.
    assert [(step["event"], step["line"]) for step in trace["steps"]][-2:] == [("line", 3), ("return", 1)]


def test_caught_recursion_through_shown_frames_names_the_last_recorded_line():
    trace = raw_run(SHOWN_PROGRAM)
    assert trace["status"] == "ok"
    assert trace["notice"] == {"type": "TracingStopped", "line": 2}
    assert [(step["event"], step["line"]) for step in trace["steps"]][-2:] == [("exception", 2), ("return", 1)]
    assert trace["steps"][-2]["exception"]["caught"] is True


def test_uncaught_recursion_through_a_hidden_lambda_has_no_notice():
    trace = raw_run("f = lambda n: f(n - 1) + 1 if n else 0\nx = f(5000)\n")
    assert trace["status"] == "error"
    assert trace["error"]["type"] == "RecursionError"
    assert "notice" not in trace


def test_uncaught_recursion_through_shown_frames_has_no_notice():
    trace = raw_run("def g(n):\n    return g(n - 1)\ng(5000)\n")
    assert trace["status"] == "error"
    assert trace["error"]["type"] == "RecursionError"
    assert "notice" not in trace


def test_a_normal_run_has_no_notice():
    assert "notice" not in raw_run("x = 1\n")


def test_a_caught_ordinary_exception_has_no_notice():
    trace = raw_run("try:\n    raise ValueError('no')\nexcept ValueError:\n    pass\ny = 2\n")
    assert trace["status"] == "ok"
    assert "notice" not in trace


def test_a_run_stopped_by_the_step_limit_has_no_notice():
    trace = raw_run(LAMBDA_PROGRAM, Limits(max_steps=2))
    assert trace["status"] == "step_limit"
    assert "notice" not in trace
