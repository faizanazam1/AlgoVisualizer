"""Value encodings (DESIGN.md section 4, D29)."""

from trace_helpers import heap_at, locals_at_end, prim, ref_id, run


def local_values(code):
    trace = run(code)
    assert trace["status"] == "ok", trace.get("error")
    return trace, locals_at_end(trace)


def test_primitives_are_inline_prims():
    _, v = local_values("a = 3\nb = 2.5\nc = 'hi'\nd = True\ne = None\n")
    assert v["a"] == {"k": "prim", "v": 3}
    assert v["b"] == {"k": "float", "v": 2.5}
    assert v["c"] == {"k": "prim", "v": "hi"}
    assert v["d"] == {"k": "prim", "v": True}
    assert v["e"] == {"k": "prim", "v": None}


def test_bool_is_not_confused_with_int():
    _, v = local_values("t = True\n")
    assert v["t"] == {"k": "prim", "v": True}


def test_int_at_the_safe_limit_is_a_prim_and_beyond_it_is_big_text():
    _, v = local_values("a = 2**53\nb = 2**53 + 1\nc = -(2**60)\n")
    assert v["a"] == {"k": "prim", "v": 2**53}
    assert v["b"] == {"k": "big", "v": str(2**53 + 1)}
    assert v["c"] == {"k": "big", "v": str(-(2**60))}


def test_nan_and_infinities_are_tagged_floats():
    _, v = local_values("n = float('nan')\ni = float('inf')\nj = -float('inf')\n")
    assert v["n"] == {"k": "float", "v": "nan"}
    assert v["i"] == {"k": "float", "v": "inf"}
    assert v["j"] == {"k": "float", "v": "-inf"}


def test_finite_floats_are_tagged_floats_so_2_0_keeps_its_point_zero():
    _, v = local_values("x = 2.0\ny = 2.5\nz = -0.0\nw = 1e300\nk = 7\n")
    assert v["x"] == {"k": "float", "v": 2.0}
    assert v["y"] == {"k": "float", "v": 2.5}
    assert v["z"] == {"k": "float", "v": -0.0}
    assert v["w"] == {"k": "float", "v": 1e300}
    assert v["k"] == {"k": "prim", "v": 7}


def test_tuples_are_inline_and_may_hold_references():
    trace, v = local_values("pair = ([1], 2)\n")
    assert v["pair"]["k"] == "tuple"
    first, second = v["pair"]["items"]
    assert first["k"] == "ref"
    assert second == {"k": "prim", "v": 2}
    assert trace["steps"][-1]["heapDelta"][first["id"]]["t"] == "list"


def test_frozenset_is_inline_and_sorted_for_display():
    _, v = local_values("fs = frozenset({3, 1, 2})\nss = frozenset({'b', 'a'})\n")
    assert v["fs"] == {"k": "frozenset", "items": [{"k": "prim", "v": n} for n in (1, 2, 3)]}
    assert v["ss"] == {"k": "frozenset", "items": [{"k": "prim", "v": "a"}, {"k": "prim", "v": "b"}]}


def test_bytes_are_opaque_with_their_repr():
    trace = run("data = [b'ab']\n")
    items = trace["steps"][-1]["stack"][0]["locals"]["data"]
    heap = trace["steps"][-1]["heapDelta"][ref_id(items)]
    assert heap["items"] == [{"k": "opaque", "repr": "b'ab'"}]


def test_a_class_with_a_custom_metaclass_is_still_opaque_not_an_instance():
    code = (
        "class Meta(type):\n"
        "    pass\n"
        "class Weird(metaclass=Meta):\n"
        "    pass\n"
        "holder = [Weird]\n"
    )
    trace = run(code)
    items = trace["steps"][-1]["heapDelta"][ref_id(trace["steps"][-1]["stack"][0]["locals"]["holder"])]
    assert items["items"][0]["k"] == "opaque"


def test_functions_modules_classes_and_generators_are_opaque_inside_containers():
    code = (
        "import heapq\n"
        "class Thing:\n"
        "    pass\n"
        "def g():\n"
        "    yield 1\n"
        "things = [len, heapq, Thing, g()]\n"
    )
    trace = run(code)
    assert trace["status"] == "ok"
    final = trace["steps"][-1]
    heap_id = final["stack"][0]["locals"]["things"]["id"]
    opaque = final["heapDelta"][heap_id]["items"]
    reprs = [item["repr"] for item in opaque]
    assert all(item["k"] == "opaque" for item in opaque)
    assert reprs[0].startswith("<built-in function len")
    assert reprs[1].startswith("<module 'heapq'")
    assert reprs[2].startswith("<class ")
    assert reprs[3].startswith("<generator object")


def test_dict_keys_that_are_objects_become_references():
    code = (
        "class Key:\n"
        "    pass\n"
        "k = Key()\n"
        "d = {k: 1}\n"
    )
    trace = run(code)
    final = trace["steps"][-1]
    d_id = final["stack"][0]["locals"]["d"]["id"]
    [(key, value)] = final["heapDelta"][d_id]["entries"]
    assert key == {"k": "ref", "id": final["stack"][0]["locals"]["k"]["id"]}
    assert value == {"k": "prim", "v": 1}


def test_self_referencing_structures_work_by_id():
    trace, v = local_values("a = []\na.append(a)\n")
    list_id = ref_id(v["a"])
    assert trace["steps"][-1]["heapDelta"][list_id]["items"] == [{"k": "ref", "id": list_id}]


def test_a_mutually_referencing_pair_of_nodes_terminates():
    code = (
        "class Node:\n"
        "    def __init__(self):\n"
        "        self.other = None\n"
        "a = Node()\n"
        "b = Node()\n"
        "a.other = b\n"
        "b.other = a\n"
    )
    trace, v = local_values(code)
    a_id = ref_id(v["a"])
    b_id = ref_id(v["b"])
    heap = heap_at(trace, len(trace["steps"]) - 1)
    assert heap[a_id]["attrs"]["other"] == {"k": "ref", "id": b_id}
    assert heap[b_id]["attrs"]["other"] == {"k": "ref", "id": a_id}


def test_set_items_are_serialised_as_values():
    trace, v = local_values("s = {5, 'x'}\n")
    set_id = ref_id(v["s"])
    items = heap_at(trace, len(trace["steps"]) - 1)[set_id]["items"]
    assert len(items) == 2
    assert {prim(item) for item in items} == {5, "x"}


# Set members are keyed on uncapped Values (ticket 31)


def set_items(code):
    trace, v = local_values(code)
    return heap_at(trace, len(trace["steps"]) - 1)[ref_id(v["s"])]["items"]


def test_set_members_equal_only_past_the_cap_are_two_entries():
    # The capped Values of these strings are equal (200 characters, 51 dropped), but the members are not.
    items = set_items("s = {'a' * 250 + 'x', 'a' * 250 + 'y'}\n")
    assert len(items) == 2
    assert [(item["v"], item["truncated"]) for item in items] == [("a" * 200, 51), ("a" * 200, 51)]


def test_set_of_tuples_equal_only_past_the_cap_are_two_entries():
    items = set_items("s = {('a' * 250 + 'x',), ('a' * 250 + 'y',)}\n")
    assert len(items) == 2


def test_set_keeps_first_appearance_order_with_a_capped_equal_pair():
    # 'z' then the capped-equal pair: first-appearance order keeps 'z' first; sorting would put 'a...' first.
    trace = run("s = set()\ns.add('z')\ns.add('a' * 250 + 'y')\ns.add('a' * 250 + 'x')\n")
    set_id = ref_id(locals_at_end(trace)["s"])
    items = heap_at(trace, len(trace["steps"]) - 1)[set_id]["items"]
    assert [item["v"] for item in items] == ["z", "a" * 200, "a" * 200]


def test_equal_set_members_still_appear_once():
    items = set_items("s = {'a' * 250, 'a' * 250}\n")  # two equal strings: one member
    assert len(items) == 1




def test_default_reprs_drop_the_memory_address_so_traces_are_deterministic():
    # A default repr carries "at 0x..." (the object's address), which changes from run to run.
    code = "def g():\n    yield 1\nx = g()\ny = object()\n"
    locals_now = locals_at_end(run(code))
    assert locals_now["x"] == {"k": "opaque", "repr": "<generator object g>"}
    assert locals_now["y"] == {"k": "opaque", "repr": "<object object>"}
    assert locals_at_end(run(code)) == locals_now
