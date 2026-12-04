"""stdout deltas, built-in helpers and the local-variable filter (DESIGN.md sections 8 and 4; D32)."""

import sys

from algoviz_tracer import run
from trace_helpers import heap_at, locals_at_end, ref_id, steps_of


# stdout

def test_output_is_attached_to_the_step_after_the_print_as_a_delta():
    trace = run("print('one')\nx = 2\nprint('two')\ny = 3\n")
    deltas = [(s["line"], s.get("stdoutDelta")) for s in steps_of(trace)]
    assert (2, "one\n") in deltas
    assert (4, "two\n") in deltas


def test_steps_without_output_have_no_stdout_key():
    trace = run("x = 1\ny = 2\n")
    assert all("stdoutDelta" not in s for s in trace["steps"])


def test_output_written_after_the_last_line_lands_on_the_final_step():
    trace = run("print('bye')\n")
    assert trace["steps"][-1]["event"] == "return"
    assert trace["steps"][-1]["stdoutDelta"] == "bye\n"


def test_output_is_not_written_to_the_real_stdout(capsys):
    run("print('hidden from the process')\n")
    assert "hidden from the process" not in capsys.readouterr().out


def test_stdout_is_restored_after_a_run_even_when_the_code_fails():
    before = sys.stdout
    run("print('x')\n1 / 0\n")
    assert sys.stdout is before


# built-in helpers

def test_list_node_and_build_list_are_available():
    trace = run("head = build_list([1, 2, 3])\nnode = ListNode(9)\n")
    v = locals_at_end(trace)
    heap = heap_at(trace, len(trace["steps"]) - 1)
    head = heap[ref_id(v["head"])]
    assert head["cls"] == "ListNode"
    assert head["attrs"]["val"] == {"k": "prim", "v": 1}
    second = heap[ref_id(head["attrs"]["next"])]
    assert second["attrs"]["val"] == {"k": "prim", "v": 2}
    assert heap[ref_id(v["node"])]["attrs"] == {"val": {"k": "prim", "v": 9}, "next": {"k": "prim", "v": None}}


def test_build_list_of_nothing_is_none():
    trace = run("empty = build_list([])\n")
    assert locals_at_end(trace)["empty"] == {"k": "prim", "v": None}


def test_tree_node_and_build_tree_use_level_order_with_none_for_missing_children():
    code = "root = build_tree([3, 9, 20, None, None, 15, 7])\n"
    trace = run(code)
    v = locals_at_end(trace)
    heap = heap_at(trace, len(trace["steps"]) - 1)
    root = heap[ref_id(v["root"])]
    assert root["cls"] == "TreeNode"
    assert root["attrs"]["val"] == {"k": "prim", "v": 3}
    nine = heap[ref_id(root["attrs"]["left"])]
    twenty = heap[ref_id(root["attrs"]["right"])]
    assert nine["attrs"]["val"] == {"k": "prim", "v": 9}
    assert nine["attrs"]["left"] == {"k": "prim", "v": None}
    assert twenty["attrs"]["val"] == {"k": "prim", "v": 20}
    assert heap[ref_id(twenty["attrs"]["left"])]["attrs"]["val"] == {"k": "prim", "v": 15}
    assert heap[ref_id(twenty["attrs"]["right"])]["attrs"]["val"] == {"k": "prim", "v": 7}


def test_a_user_class_with_the_same_name_replaces_the_built_in():
    code = (
        "class ListNode:\n"
        "    def __init__(self, v):\n"
        "        self.v = v\n"
        "n = ListNode(5)\n"
    )
    trace = run(code)
    v = locals_at_end(trace)
    node = heap_at(trace, len(trace["steps"]) - 1)[ref_id(v["n"])]
    assert node == {"t": "instance", "cls": "ListNode", "attrs": {"v": {"k": "prim", "v": 5}}}


def test_built_in_helpers_are_left_out_of_locals():
    trace = run("x = 1\n")
    assert set(locals_at_end(trace)) == {"x"}


def test_a_user_variable_holding_a_list_node_is_recorded():
    trace = run("head = build_list([1])\n")
    assert "head" in locals_at_end(trace)


# local-variable filter (D32)

def test_functions_classes_modules_and_dunders_are_left_out_of_module_locals():
    code = (
        "import heapq as hq\n"
        "def helper():\n"
        "    return 1\n"
        "class Thing:\n"
        "    pass\n"
        "value = 3\n"
    )
    trace = run(code)
    assert set(locals_at_end(trace)) == {"value"}
    assert "__name__" not in locals_at_end(trace)
    assert "__builtins__" not in locals_at_end(trace)


def test_functions_classes_modules_and_dunders_are_left_out_of_function_locals():
    code = (
        "def apply(fn, v):\n"
        "    result = fn(v)\n"
        "    return result\n"
        "apply(len, [1, 2])\n"
    )
    trace = run(code)
    apply_steps = [s for s in trace["steps"] if s["stack"][-1]["func"] == "apply"]
    first_locals = apply_steps[0]["stack"][-1]["locals"]
    assert "fn" not in first_locals
    assert "v" in first_locals
    assert all("__" not in name for s in apply_steps for name in s["stack"][-1]["locals"])


def test_an_instance_of_a_user_class_is_still_recorded_as_a_local():
    code = (
        "class Thing:\n"
        "    pass\n"
        "t = Thing()\n"
    )
    trace = run(code)
    assert "t" in locals_at_end(trace)
    assert locals_at_end(trace)["t"]["k"] == "ref"
