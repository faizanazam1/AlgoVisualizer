"""The on_progress hook (ticket 07): the worker reports Steps-so-far every 1,000 committed Steps."""

from algoviz_tracer import run
from algoviz_tracer.limits import Limits


def test_progress_is_reported_at_every_1000_committed_steps():
    code = "for i in range(1500):\n    x = i\n"  # two lines alternate, so no Steps merge
    seen = []
    trace = run(code, on_progress=seen.append)
    assert len(trace["steps"]) > 2000
    assert seen == list(range(1000, len(trace["steps"]) + 1, 1000))


def test_progress_is_not_reported_below_1000_steps():
    seen = []
    trace = run("x = 1\ny = 2\n", on_progress=seen.append)
    assert len(trace["steps"]) < 1000
    assert seen == []


def test_merged_same_line_events_do_not_count_towards_progress():
    # Every iteration is a line event on the same line, so they all merge into one Step.
    code = "for i in range(5000): y = i\n"
    seen = []
    trace = run(code, on_progress=seen.append)
    assert len(trace["steps"]) < 1000
    assert seen == []


def test_progress_reaches_the_step_cap_and_the_trace_is_unchanged():
    code = "while True:\n    pass\n"  # the two-line form reaches the Step cap (the one-line form merges forever)
    seen = []
    with_hook = run(code, Limits(), on_progress=seen.append)
    without_hook = run(code, Limits())
    assert with_hook["status"] == "step_limit"
    assert seen == list(range(1000, 20_001, 1000))
    assert with_hook == without_hook
