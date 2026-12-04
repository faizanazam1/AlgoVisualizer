"""The heap fast path (ticket 46): reusing an object's last serialisation must never change a Trace.

Each case runs a program with HeapTable.fast_path on and off and asserts the two Traces are equal.
The cases are the ones that must take the full path (DESIGN.md section 18, ticket 46).
"""

import json

from algoviz_tracer import run as raw_run
from algoviz_tracer.limits import Limits
from algoviz_tracer.serialize import HeapTable


def traces_with_and_without_fast_path(monkeypatch, code, limits=None):
    monkeypatch.setattr(HeapTable, "fast_path", True)
    with_fast_path = raw_run(code, limits)
    monkeypatch.setattr(HeapTable, "fast_path", False)
    without_fast_path = raw_run(code, limits)
    return with_fast_path, without_fast_path


def assert_same_trace(monkeypatch, code, limits=None):
    on, off = traces_with_and_without_fast_path(monkeypatch, code, limits)
    assert on["status"] == off["status"]
    assert json.dumps(on) == json.dumps(off)
    return on


def test_item_replaced_by_an_equal_but_different_object(monkeypatch):
    code = (
        "a = [[1], [2]]\n"
        "b = a[0]\n"
        "a[0] = [1]\n"
        "b.append(3)\n"
        "a[1] = [2]\n"
        "a.append(a[0])\n"
    )
    assert_same_trace(monkeypatch, code)


def test_two_big_int_writes_to_one_cell_on_one_line(monkeypatch):
    code = "a = [10**20]\na[0] = a[0] + 1; a[0] = a[0] + 1\nprint(a[0])\n"
    assert_same_trace(monkeypatch, code)


def test_instance_class_reassigned(monkeypatch):
    code = (
        "class A:\n"
        "    def __init__(self):\n"
        "        self.x = 1\n"
        "class B:\n"
        "    def __init__(self):\n"
        "        self.x = 1\n"
        "o = A()\n"
        "xs = [o]\n"
        "o.__class__ = B\n"
        "o.x = 2\n"
    )
    assert_same_trace(monkeypatch, code)


def test_bytearray_item_mutated_in_place(monkeypatch):
    code = (
        "b = bytearray(b'ab')\n"
        "xs = [b, (b,)]\n"
        "b[0] = 99\n"
        "xs.append(0)\n"
        "b[1] = 98\n"
    )
    assert_same_trace(monkeypatch, code)


def test_slots_instance_whose_slot_changes(monkeypatch):
    code = (
        "class P:\n"
        "    __slots__ = ('x',)\n"
        "    def __init__(self):\n"
        "        self.x = 1\n"
        "p = P()\n"
        "holder = [p]\n"
        "p.x = 2\n"
        "p.x = 3\n"
    )
    assert_same_trace(monkeypatch, code)


def test_set_that_changes_in_place(monkeypatch):
    code = (
        "s = {1, 2}\n"
        "holder = [s]\n"
        "s.add(3)\n"
        "s.discard(1)\n"
        "s.add(1)\n"
    )
    assert_same_trace(monkeypatch, code)


def test_step_where_more_objects_change_than_the_per_step_cap(monkeypatch):
    code = (
        "xs = [[0] for _ in range(6)]\n"
        "for x in xs: x.append(1)\n"
        "xs[0].append(2)\n"
    )
    assert_same_trace(monkeypatch, code, Limits(max_heap_objects_per_step=3))


def test_instance_attribute_replaced_by_an_equal_object(monkeypatch):
    code = (
        "class Box:\n"
        "    pass\n"
        "b = Box()\n"
        "b.items = [1]\n"
        "keep = b.items\n"
        "b.items = [1]\n"
        "keep.append(2)\n"
    )
    assert_same_trace(monkeypatch, code)


LINKED_LIST = (
    "class Node:\n"
    "    def __init__(self, value, nxt):\n"
    "        self.value = value\n"
    "        self.next = nxt\n"
    "head = None\n"
    "for i in range(1000):\n"
    "    head = Node(i, head)\n"
    "node = head\n"
    "total = 0\n"
    "while node is not None:\n"
    "    total += node.value\n"
    "    node = node.next\n"
)


def test_linked_list_takes_far_fewer_full_serialisations(monkeypatch):
    calls = {"count": 0}
    original = HeapTable._serialise

    def counting(self, hid):
        calls["count"] += 1
        return original(self, hid)

    monkeypatch.setattr(HeapTable, "_serialise", counting)
    monkeypatch.setattr(HeapTable, "fast_path", False)
    off = raw_run(LINKED_LIST)
    off_calls = calls["count"]

    calls["count"] = 0
    monkeypatch.setattr(HeapTable, "fast_path", True)
    on = raw_run(LINKED_LIST)
    on_calls = calls["count"]

    assert json.dumps(on) == json.dumps(off)
    assert off_calls > 0
    assert on_calls <= 0.10 * off_calls, (on_calls, off_calls)
