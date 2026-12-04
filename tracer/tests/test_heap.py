"""Heap objects: containers, instances, identity and deltas (DESIGN.md sections 3-4; D4-D6, D35-D36)."""

from algoviz_tracer import run
from trace_helpers import heap_at, heap_ids_changed_at, locals_at_end, prim, ref_id


def test_list_set_deque_and_dict_are_heap_objects_with_their_type_tags():
    code = (
        "from collections import deque\n"
        "a = [1]\n"
        "s = {2}\n"
        "q = deque([3])\n"
        "d = {'k': 4}\n"
    )
    trace = run(code)
    v = locals_at_end(trace)
    heap = heap_at(trace, len(trace["steps"]) - 1)
    assert heap[ref_id(v["a"])]["t"] == "list"
    assert heap[ref_id(v["s"])]["t"] == "set"
    assert heap[ref_id(v["q"])]["t"] == "deque"
    assert heap[ref_id(v["d"])] == {"t": "dict", "entries": [[{"k": "prim", "v": "k"}, {"k": "prim", "v": 4}]]}


def test_dict_subclasses_are_named_by_cls():
    code = (
        "from collections import Counter, defaultdict, OrderedDict\n"
        "c = Counter('aab')\n"
        "dd = defaultdict(list)\n"
        "od = OrderedDict()\n"
        "plain = {}\n"
    )
    trace = run(code)
    v = locals_at_end(trace)
    heap = heap_at(trace, len(trace["steps"]) - 1)
    assert heap[ref_id(v["c"])]["cls"] == "Counter"
    assert heap[ref_id(v["dd"])]["cls"] == "defaultdict"
    assert heap[ref_id(v["od"])]["cls"] == "OrderedDict"
    assert "cls" not in heap[ref_id(v["plain"])]


def test_instance_attributes_come_from_the_instance_dict():
    code = (
        "class Point:\n"
        "    def __init__(self, x, y):\n"
        "        self.x = x\n"
        "        self.y = y\n"
        "p = Point(1, 2)\n"
    )
    trace = run(code)
    v = locals_at_end(trace)
    heap = heap_at(trace, len(trace["steps"]) - 1)
    assert heap[ref_id(v["p"])] == {
        "t": "instance",
        "cls": "Point",
        "attrs": {"x": {"k": "prim", "v": 1}, "y": {"k": "prim", "v": 2}},
    }


def test_instance_attributes_come_from_slots_when_there_is_no_dict():
    code = (
        "class Slotted:\n"
        "    __slots__ = ('a', 'b')\n"
        "    def __init__(self):\n"
        "        self.a = 5\n"
        "s = Slotted()\n"
    )
    trace = run(code)
    v = locals_at_end(trace)
    heap = heap_at(trace, len(trace["steps"]) - 1)
    assert heap[ref_id(v["s"])] == {"t": "instance", "cls": "Slotted", "attrs": {"a": {"k": "prim", "v": 5}}}


def test_only_changed_heap_objects_appear_in_a_step_delta():
    code = (
        "a = [1]\n"
        "b = [2]\n"
        "a.append(5)\n"
        "c = 0\n"
    )
    trace = run(code)
    v = locals_at_end(trace)
    a_id, b_id = ref_id(v["a"]), ref_id(v["b"])
    # a.append runs between the Step for line 3 and the Step for line 4.
    line4 = [i for i, s in enumerate(trace["steps"]) if s["event"] == "line" and s["line"] == 4][0]
    assert a_id in heap_ids_changed_at(trace, line4)
    assert b_id not in heap_ids_changed_at(trace, line4)
    assert b_id in heap_ids_changed_at(trace, line4 - 1)  # b first appeared in the line-3 Step


def test_a_mutation_is_shown_in_the_step_after_it_and_applying_deltas_gives_the_current_value():
    code = (
        "a = [1]\n"
        "b = [2]\n"
        "a.append(9)\n"
        "x = 1\n"
    )
    trace = run(code)
    a_id = ref_id(locals_at_end(trace)["a"])
    b_id = ref_id(locals_at_end(trace)["b"])
    line4_index = [i for i, s in enumerate(trace["steps"]) if s["line"] == 4][0]
    assert b_id not in trace["steps"][line4_index]["heapDelta"]
    assert heap_at(trace, line4_index)[a_id]["items"] == [{"k": "prim", "v": 1}, {"k": "prim", "v": 9}]
    assert heap_at(trace, line4_index - 1)[a_id]["items"] == [{"k": "prim", "v": 1}]


def test_ids_are_small_integers_in_first_seen_order():
    trace = run("first = []\nsecond = []\n")
    v = locals_at_end(trace)
    assert ref_id(v["first"]) == 1
    assert ref_id(v["second"]) == 2


def test_aliases_share_one_stable_id():
    trace = run("x = []\ny = x\nx.append(1)\n")
    v = locals_at_end(trace)
    assert ref_id(v["x"]) == ref_id(v["y"])


def test_dropped_objects_keep_their_ids_so_ids_are_never_reused():
    code = (
        "seen = []\n"
        "for i in range(3):\n"
        "    tmp = [i]\n"
        "    seen.append(tmp)\n"
        "tmp = None\n"
    )
    trace = run(code)
    v = locals_at_end(trace)
    heap = heap_at(trace, len(trace["steps"]) - 1)
    inner_ids = [item["id"] for item in heap[ref_id(v["seen"])]["items"]]
    assert len(set(inner_ids)) == 3  # three distinct lists; the first two are no longer bound to any name
    assert all(heap[i]["t"] == "list" for i in inner_ids)


def test_set_items_keep_their_first_appearance_order():
    code = (
        "s = {3}\n"
        "s.add(1)\n"
        "s.add(2)\n"
        "s.discard(3)\n"
        "s.add(3)\n"
        "done = True\n"
    )
    trace = run(code)
    s_id = ref_id(locals_at_end(trace)["s"])
    items = heap_at(trace, len(trace["steps"]) - 1)[s_id]["items"]
    assert [prim(item) for item in items] == [1, 2, 3]


def test_new_items_join_a_set_in_the_order_they_arrive():
    code = (
        "s = {1}\n"
        "s.add(5)\n"
        "s.add(4)\n"
        "done = True\n"
    )
    trace = run(code)
    s_id = ref_id(locals_at_end(trace)["s"])
    items = heap_at(trace, len(trace["steps"]) - 1)[s_id]["items"]
    assert [prim(item) for item in items] == [1, 5, 4]


def test_a_list_holding_a_user_object_is_followed_into_the_heap():
    code = (
        "class Box:\n"
        "    def __init__(self):\n"
        "        self.items = [7]\n"
        "boxes = [Box()]\n"
    )
    trace = run(code)
    v = locals_at_end(trace)
    heap = heap_at(trace, len(trace["steps"]) - 1)
    box_id = ref_id(heap[ref_id(v["boxes"])]["items"][0])
    inner = heap[box_id]["attrs"]["items"]
    assert heap[ref_id(inner)]["items"] == [{"k": "prim", "v": 7}]


def test_unreachable_objects_are_not_included_in_new_deltas():
    code = (
        "a = [1]\n"
        "del a\n"
        "b = 2\n"
    )
    trace = run(code)
    final = trace["steps"][-1]
    assert final["heapDelta"] == {}
