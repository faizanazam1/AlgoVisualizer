from trace_helpers import run


def test_run_reports_ok_status():
    assert run("x = 1")["status"] == "ok"
