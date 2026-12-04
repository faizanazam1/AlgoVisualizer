"""Readers for Trace dicts returned by run(). Tests use these instead of reaching into the tracer."""

from algoviz_tracer import run as _run


def expand_stacks(trace):
    """Rebuild full stacks from the deltas, the way TraceStore does on the UI side (D54).

    Returns a copy of the trace in which each Step's `stack` is a list of full Frame dicts,
    outermost first. Every Frame on a stack must have been delivered by some frameDelta up to
    that Step, and a frameDelta may only name Frames on its own stack; both are asserted here.
    """
    known = {}
    steps = []
    for index, step in enumerate(trace["steps"]):
        assert set(step["frameDelta"]) <= set(step["stack"]), (index, step)
        known.update(step["frameDelta"])
        frames = []
        for fid in step["stack"]:
            assert fid in known, (index, fid, step)
            frames.append(known[fid])
        steps.append({**step, "stack": frames})
    return {**trace, "steps": steps}


def run(code, limits=None):
    """run() from the tracer, with every Step's stack expanded. Frame and locals tests use this."""
    return expand_stacks(_run(code, limits))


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
