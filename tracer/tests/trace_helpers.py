"""Readers for Trace dicts returned by run(). Tests use these instead of reaching into the tracer."""


def steps_of(trace, event=None):
    return [s for s in trace["steps"] if event is None or s["event"] == event]


def lines_of(trace, event=None):
    return [s["line"] for s in steps_of(trace, event)]


def funcs_of(step):
    return [frame["func"] for frame in step["stack"]]


def innermost(step):
    return step["stack"][-1]


def locals_at_end(trace):
    """Locals of the innermost Frame at the final Step."""
    return trace["steps"][-1]["stack"][-1]["locals"]


def heap_at(trace, index):
    """Rebuild the heap at a Step by applying every delta up to it, the way the UI's TraceStore does."""
    state = {}
    for step in trace["steps"][: index + 1]:
        state.update(step["heapDelta"])
    return state


def heap_ids_changed_at(trace, index):
    return set(trace["steps"][index]["heapDelta"])


def ref_id(value):
    assert value["k"] == "ref", value
    return value["id"]


def prim(value):
    assert value["k"] == "prim", value
    return value["v"]
