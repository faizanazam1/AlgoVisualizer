from algoviz_tracer import run


def test_run_reports_ok_status():
    assert run("x = 1")["status"] == "ok"
