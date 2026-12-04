"""Static facts (ticket 03, DESIGN.md section 4 StaticHints).

Most tests go through the tracer's entry point, run(code)["hints"]. The
programs are small and only define functions or make trivial calls, so they
run cleanly. The empty-shape tests call static_hints directly.
"""

from algoviz_tracer import run
from algoviz_tracer.static_facts import static_hints

EMPTY = {
    "indexBindings": [], "subscripts": [], "usage": [], "assignments": [], "magic": [], "entry": [], "forLoops": [],
}


def hints(code: str) -> dict:
    return run(code)["hints"]


def line_of(code: str, text: str) -> int:
    return code.splitlines().index(text) + 1


def usage_of(code: str, func: str, var: str) -> list[str]:
    for entry in hints(code)["usage"]:
        if entry["func"] == func and entry["var"] == var:
            return entry["ops"]
    raise AssertionError(f"no usage for {func}.{var}")


# Assignments to plain names (ticket 14; D57). TypeScript derives Index bindings from them.

def assignments_of(code: str) -> list[dict]:
    return hints(code)["assignments"]


def test_assignment_records_the_names_its_value_uses_and_skips_the_array_call_targets_and_attributes():
    code = (
        "def f(nums, lo, hi, self):\n"
        "    mid = (lo + hi) // 2\n"
        "    x = nums[mid]\n"
        "    y = min(lo, len(nums))\n"
        "    z = self.lo + 1\n"
        "    return mid, x, y, z\n"
    )
    assert assignments_of(code) == [
        {"func": "f", "target": "mid", "line": 2, "names": ["lo", "hi"]},
        {"func": "f", "target": "x", "line": 3, "names": ["mid"]},
        {"func": "f", "target": "y", "line": 4, "names": ["lo", "nums"]},
        {"func": "f", "target": "z", "line": 5, "names": []},
    ]


def test_augmented_annotated_and_walrus_assignments_are_recorded_and_bare_annotations_are_not():
    code = (
        "def f(nums, step, i):\n"
        "    i += step\n"
        "    j: int = i - 1\n"
        "    k: int\n"
        "    if (m := i + 2) < len(nums):\n"
        "        return m\n"
    )
    assert assignments_of(code) == [
        {"func": "f", "target": "i", "line": 2, "names": ["step"]},
        {"func": "f", "target": "j", "line": 3, "names": ["i"]},
        {"func": "f", "target": "m", "line": 5, "names": ["i"]},
    ]


def test_tuple_unpacking_pairs_only_equal_length_tuples():
    code = (
        "def f(a, b, c):\n"
        "    lo, hi = a, b + c\n"
        "    p, q = divmod(a, b)\n"
        "    r, *s = a, b, c\n"
        "    return lo, hi, p, q, r, s\n"
    )
    assert assignments_of(code) == [
        {"func": "f", "target": "lo", "line": 2, "names": ["a"]},
        {"func": "f", "target": "hi", "line": 2, "names": ["b", "c"]},
    ]


def test_chained_assignment_records_each_target_and_repeated_names_appear_once():
    code = (
        "def f(a, b):\n"
        "    x = y = a + a + b\n"
        "    x = y = a + a + b\n"
        "    return x\n"
    )
    assert assignments_of(code) == [
        {"func": "f", "target": "x", "line": 2, "names": ["a", "b"]},
        {"func": "f", "target": "y", "line": 2, "names": ["a", "b"]},
        {"func": "f", "target": "x", "line": 3, "names": ["a", "b"]},
        {"func": "f", "target": "y", "line": 3, "names": ["a", "b"]},
    ]


def test_assignments_belong_to_their_function_and_module_level_code_has_its_own_scope():
    code = (
        "lo = 0\n"
        "def f(n):\n"
        "    lo = n\n"
        "    return lo\n"
    )
    assert assignments_of(code) == [
        {"func": "<module>", "target": "lo", "line": 1, "names": []},
        {"func": "f", "target": "lo", "line": 3, "names": ["n"]},
    ]


def test_for_range_target_is_linked_to_the_lower_bound_only():
    code = (
        "def f(arr, i, n, step):\n"
        "    for j in range(i, n):\n"
        "        arr[j]\n"
        "    for k in range(i, n, step):\n"
        "        arr[k]\n"
    )
    assert assignments_of(code) == [
        {"func": "f", "target": "j", "line": 2, "names": ["i"]},
        {"func": "f", "target": "k", "line": 4, "names": ["i"]},
    ]


def test_for_range_with_one_argument_records_nothing_so_the_length_is_not_linked():
    code = (
        "def f(arr, n):\n"
        "    for j in range(n):\n"
        "        arr[j]\n"
        "    for k in range(0, n):\n"
        "        arr[k]\n"
    )
    assert assignments_of(code) == []


def test_for_over_other_iterables_and_non_name_targets_record_nothing():
    code = (
        "def f(arr, i, n, xs):\n"
        "    for x in xs:\n"
        "        arr[x]\n"
        "    for k, v in enumerate(range(i, n)):\n"
        "        arr[k]\n"
        "    for a in range(*xs):\n"
        "        arr[a]\n"
        "    for arr[i] in range(i, n):\n"
        "        pass\n"
    )
    assert assignments_of(code) == []


# For loops over a plain name: the explored edge's facts (ticket 66)

def loops_of(code: str) -> list[dict]:
    return hints(code)["forLoops"]


def test_for_loop_records_subscript_attr_and_name_iterables_with_the_body_extent():
    code = (
        "def bfs(graph, node):\n"
        "    for nxt in graph[node]:\n"
        "        pass\n"
        "    for nb in node.neighbors:\n"
        "        pass\n"
        "    for item in graph:\n"
        "        pass\n"
    )
    assert loops_of(code) == [
        {"func": "bfs", "line": 2, "endLine": 3, "target": "nxt", "iter": {"kind": "subscript", "base": "graph", "index": "node"}},
        {"func": "bfs", "line": 4, "endLine": 5, "target": "nb", "iter": {"kind": "attr", "base": "node", "attr": "neighbors"}},
        {"func": "bfs", "line": 6, "endLine": 7, "target": "item", "iter": {"kind": "name", "name": "graph"}},
    ]


def test_for_loop_over_other_iterables_records_nothing():
    code = (
        "def f(graph, node, i):\n"
        "    for x in range(3):\n"
        "        pass\n"
        "    for x in graph[node][0]:\n"
        "        pass\n"
        "    for x in self_graph.graph[node]:\n"
        "        pass\n"
        "    for x in graph[node + 1]:\n"
        "        pass\n"
        "    for x in graph[i]():\n"
        "        pass\n"
        "    for x in graph.items():\n"
        "        pass\n"
        "    for x in 'abc':\n"
        "        pass\n"
    )
    assert loops_of(code) == []


def test_for_loop_with_a_non_name_target_is_skipped():
    code = (
        "def f(graph, node, arr, i):\n"
        "    for k, v in graph[node]:\n"
        "        pass\n"
        "    for arr[i] in graph[node]:\n"
        "        pass\n"
        "    for (a, b) in graph[node]:\n"
        "        pass\n"
    )
    assert loops_of(code) == []


def test_nested_loops_are_each_recorded_outer_first_with_their_own_extents():
    code = (
        "def f(graph, node):\n"
        "    for nxt in graph[node]:\n"
        "        for deeper in graph[nxt]:\n"
        "            pass\n"
        "        pass\n"
    )
    assert loops_of(code) == [
        {"func": "f", "line": 2, "endLine": 5, "target": "nxt", "iter": {"kind": "subscript", "base": "graph", "index": "node"}},
        {"func": "f", "line": 3, "endLine": 4, "target": "deeper", "iter": {"kind": "subscript", "base": "graph", "index": "nxt"}},
    ]


def test_loop_at_module_level_is_in_the_module_scope():
    code = (
        "node = 1\n"
        "graph = {1: [2]}\n"
        "for nxt in graph[node]:\n"
        "    print(nxt)\n"
    )
    assert loops_of(code) == [
        {"func": "<module>", "line": 3, "endLine": 4, "target": "nxt", "iter": {"kind": "subscript", "base": "graph", "index": "node"}},
    ]


def test_loop_in_a_solution_method_is_named_by_its_qualified_name():
    code = (
        "class Solution:\n"
        "    def bfs(self, graph, node):\n"
        "        for nxt in graph[node]:\n"
        "            pass\n"
    )
    assert loops_of(code) == [
        {"func": "Solution.bfs", "line": 3, "endLine": 4, "target": "nxt", "iter": {"kind": "subscript", "base": "graph", "index": "node"}},
    ]


# Index bindings

def test_index_binding_plain_and_arithmetic():
    code = (
        "def f(nums, i, lo, hi):\n"
        "    a = nums[i]\n"
        "    b = nums[i + 1]\n"
        "    c = nums[lo + (hi - lo) // 2]\n"
        "    return a + b + c\n"
    )
    assert hints(code)["indexBindings"] == [
        {"func": "f", "index": "i", "array": "nums", "line": 2, "kind": "index"},
        {"func": "f", "index": "i", "array": "nums", "line": 3, "kind": "index"},
        {"func": "f", "index": "lo", "array": "nums", "line": 4, "kind": "index"},
        {"func": "f", "index": "hi", "array": "nums", "line": 4, "kind": "index"},
    ]


def test_grid_binds_row_and_column_with_dim():
    code = "def f(grid, r, c):\n    return grid[r][c]\n"
    assert hints(code)["indexBindings"] == [
        {"func": "f", "index": "r", "array": "grid", "line": 2, "kind": "index", "dim": 0},
        {"func": "f", "index": "c", "array": "grid", "line": 2, "kind": "index", "dim": 1},
    ]


def test_string_index_and_slices():
    code = (
        "def f(s, arr, i, j, r):\n"
        "    x = s[r]\n"
        "    y = arr[i:j]\n"
        "    z = arr[i:]\n"
        "    return x, y, z\n"
    )
    assert hints(code)["indexBindings"] == [
        {"func": "f", "index": "r", "array": "s", "line": 2, "kind": "index"},
        {"func": "f", "index": "i", "array": "arr", "line": 3, "kind": "slice"},
        {"func": "f", "index": "j", "array": "arr", "line": 3, "kind": "slice"},
        {"func": "f", "index": "i", "array": "arr", "line": 4, "kind": "slice"},
    ]


def test_constants_bind_nothing_and_same_index_on_two_arrays_binds_both():
    code = (
        "def f(a, b, i):\n"
        "    x = a[0] + b[-1]\n"
        "    y = a[i] + b[i] + a[i]\n"
        "    return x + y\n"
    )
    assert hints(code)["indexBindings"] == [
        {"func": "f", "index": "i", "array": "a", "line": 3, "kind": "index"},
        {"func": "f", "index": "i", "array": "b", "line": 3, "kind": "index"},
    ]


def test_self_attribute_array_uses_dotted_name_and_method_qualname():
    code = (
        "class Solution:\n"
        "    def first(self, k):\n"
        "        return self.arr[k]\n"
    )
    assert hints(code)["indexBindings"] == [
        {"func": "Solution.first", "index": "k", "array": "self.arr", "line": 3, "kind": "index"},
    ]


def test_nested_subscript_binds_outer_to_array_and_inner_to_its_own_array():
    code = "def f(nums, idx, i):\n    return nums[idx[i]]\n"
    assert hints(code)["indexBindings"] == [
        {"func": "f", "index": "i", "array": "nums", "line": 2, "kind": "index"},
        {"func": "f", "index": "i", "array": "idx", "line": 2, "kind": "index"},
    ]


def test_module_level_and_nested_function_qualnames():
    code = (
        "nums = [1, 2]\n"
        "i = 0\n"
        "x = nums[i]\n"
        "def outer():\n"
        "    def inner(xs, k):\n"
        "        return xs[k]\n"
        "    return inner\n"
    )
    assert hints(code)["indexBindings"] == [
        {"func": "<module>", "index": "i", "array": "nums", "line": 3, "kind": "index"},
        {"func": "outer.inner", "index": "k", "array": "xs", "line": 6, "kind": "index"},
    ]


# Container usage

def test_heapq_calls_qualified_import_and_alias_import():
    code = (
        "import heapq\n"
        "import heapq as hq\n"
        "from heapq import heappush, heappop as hpop\n"
        "\n"
        "def f(h, x):\n"
        "    heapq.heappush(h, x)\n"
        "    heappush(h, x)\n"
        "    hq.heapify(h)\n"
        "    hpop(h)\n"
    )
    assert hints(code)["usage"] == [
        {"func": "f", "var": "h", "ops": ["heapq.heappush", "heapq.heapify", "heapq.heappop"]},
    ]


def test_heapq_nlargest_uses_the_iterable_not_the_count():
    code = "import heapq\n\ndef f(k, nums):\n    return heapq.nlargest(k, nums)\n"
    assert hints(code)["usage"] == [{"func": "f", "var": "nums", "ops": ["heapq.nlargest"]}]


def test_stack_ops_append_pop_and_deduplicated_order():
    code = (
        "def stack_like():\n"
        "    st = []\n"
        "    st.append(1)\n"
        "    st.pop()\n"
        "    st.append(2)\n"
        "    return st\n"
    )
    assert usage_of(code, "stack_like", "st") == ["append", "pop"]


def test_queue_ops_pop_zero_insert_zero_and_other_pops():
    code = (
        "def queue_like(q):\n"
        "    q.pop(0)\n"
        "    q.insert(0, 9)\n"
        "    q.insert(1, 9)\n"
        "    q.pop(1)\n"
        "    q.pop(-1)\n"
        "    return q\n"
    )
    assert usage_of(code, "queue_like", "q") == ["pop(0)", "insert(0)", "insert", "pop(i)", "pop"]


def test_deque_appendleft_and_popleft():
    code = (
        "from collections import deque\n"
        "\n"
        "def deque_like():\n"
        "    dq = deque()\n"
        "    dq.appendleft(1)\n"
        "    return dq.popleft()\n"
    )
    assert usage_of(code, "deque_like", "dq") == ["appendleft", "popleft"]


def test_constant_negative_reads_and_other_subscripts():
    code = (
        "def f(stack, nums):\n"
        "    top = stack[-1]\n"
        "    second = stack[-2]\n"
        "    stack[-1] = 0\n"
        "    return nums[0] + top + second\n"
    )
    assert usage_of(code, "f", "stack") == ["read[-1]", "read[-2]", "subscript"]
    assert usage_of(code, "f", "nums") == ["subscript"]


def test_len_and_extend_ops_and_per_function_keys():
    code = (
        "def one(xs):\n"
        "    xs.extend([1])\n"
        "    return len(xs)\n"
        "\n"
        "def two(xs):\n"
        "    return xs[0]\n"
    )
    assert hints(code)["usage"] == [
        {"func": "one", "var": "xs", "ops": ["extend", "len"]},
        {"func": "two", "var": "xs", "ops": ["subscript"]},
    ]


def test_self_attribute_container_usage():
    code = (
        "class Solution:\n"
        "    def push(self, x):\n"
        "        self.stack.append(x)\n"
    )
    assert hints(code)["usage"] == [
        {"func": "Solution.push", "var": "self.stack", "ops": ["append"]},
    ]


def test_self_attribute_usage_is_a_dotted_fact_per_function_and_attribute():
    # Ticket 39: an attribute is recorded as the dotted var "<name>.<attr>", which no local name can be, per function.
    code = (
        "class MinStack:\n"
        "    def push(self, x):\n"
        "        self.stack.append(x)\n"
        "\n"
        "    def pop(self):\n"
        "        return self.stack.pop()\n"
    )
    assert hints(code)["usage"] == [
        {"func": "MinStack.push", "var": "self.stack", "ops": ["append"]},
        {"func": "MinStack.pop", "var": "self.stack", "ops": ["pop"]},
    ]


# Magic comments

def test_viz_magic_comments_with_tolerant_whitespace_and_line_numbers():
    code = (
        "# viz: nums as array\n"
        "nums = [1, 2]\n"
        "grid = [[1]]  # viz:grid as grid\n"
        "#   viz :   pq   as   heap\n"
        "counts = {}  # viz: counts as hash   map\n"
        "# vizualize nums\n"
    )
    assert hints(code)["magic"] == [
        {"var": "nums", "view": "array", "line": 1, "func": None},
        {"var": "grid", "view": "grid", "line": 3, "func": None},
        {"var": "pq", "view": "heap", "line": 4, "func": None},
        {"var": "counts", "view": "hash map", "line": 5, "func": None},
    ]


def test_viz_magic_comment_records_its_enclosing_function_as_frames_name_it():
    code = (
        "def first(n):\n"
        "    items = [n]  # viz: items as queue\n"
        "    def inner():\n"
        "        xs = []  # viz: xs as stack\n"
        "    return items\n"
        "\n"
        "class Solution:\n"
        "    def twoSum(self, nums):\n"
        "        items = []  # viz: items as array\n"
        "        async def step():\n"
        "            pass\n"
        "        return items\n"
        "\n"
        "# viz: first as array\n"
        "items = [1]  # viz: items as set\n"
    )
    assert hints(code)["magic"] == [
        {"var": "items", "view": "queue", "line": 2, "func": "first"},
        {"var": "xs", "view": "stack", "line": 4, "func": "first.inner"},
        {"var": "items", "view": "array", "line": 9, "func": "Solution.twoSum"},
        {"var": "first", "view": "array", "line": 14, "func": None},
        {"var": "items", "view": "set", "line": 15, "func": None},
    ]


# Entry candidates and call facts

def test_solution_entry_excludes_private_and_called_helpers_and_keeps_public_uncalled():
    code = (
        "class TreeNode:\n"
        "    pass\n"
        "\n"
        "class Solution:\n"
        "    def twoSum(self, nums: list[int], target: int) -> list[int]:\n"
        "        return self.helper(nums, target)\n"
        "\n"
        "    def helper(self, nums: list[int], target: int) -> list[int]:\n"
        "        return []\n"
        "\n"
        "    def maxDepth(self, root: TreeNode | None) -> int:\n"
        "        return 0\n"
        "\n"
        "    def _private(self):\n"
        "        return 1\n"
    )
    result = hints(code)
    assert result["entry"] == [
        {
            "func": "Solution.twoSum",
            "cls": "Solution",
            "params": [{"name": "nums", "hint": "list[int]"}, {"name": "target", "hint": "int"}],
            "kinds": ["positional", "positional"],
            "line": line_of(code, "    def twoSum(self, nums: list[int], target: int) -> list[int]:"),
        },
        {
            "func": "Solution.maxDepth",
            "cls": "Solution",
            "params": [{"name": "root", "hint": "TreeNode | None"}],
            "kinds": ["positional"],
            "line": line_of(code, "    def maxDepth(self, root: TreeNode | None) -> int:"),
        },
    ]


def test_several_uncalled_top_level_functions_and_called_one_excluded():
    code = (
        "def first(nums):\n"
        "    return second(nums)\n"
        "\n"
        "def second(nums):\n"
        "    return len(nums)\n"
        "\n"
        "def third(s: str, k: int = 2) -> str:\n"
        "    return s * k\n"
        "\n"
        "def fourth(head, *rest, flag, **extra):\n"
        "    return head\n"
    )
    result = hints(code)
    assert result["entry"] == [
        {"func": "first", "params": [{"name": "nums"}], "kinds": ["positional"], "line": 1},
        {
            "func": "third",
            "params": [{"name": "s", "hint": "str"}, {"name": "k", "hint": "int"}],
            "kinds": ["positional", "positional"],
            "line": line_of(code, "def third(s: str, k: int = 2) -> str:"),
        },
        {
            "func": "fourth",
            "params": [{"name": "head"}, {"name": "rest"}, {"name": "flag"}, {"name": "extra"}],
            "kinds": ["positional", "varargs", "kwonly", "varkw"],
            "line": line_of(code, "def fourth(head, *rest, flag, **extra):"),
        },
    ]


def test_top_level_call_excludes_function_from_entry():
    code = (
        "def helper(nums):\n"
        "    return nums\n"
        "\n"
        "result = helper([1])\n"
    )
    assert hints(code)["entry"] == []


def test_top_level_test_data_without_a_call_is_not_called():
    code = (
        "nums = [2, 7, 11, 15]\n"
        "target = 9\n"
        "\n"
        "def twoSum(nums, target):\n"
        "    return [nums[0], target]\n"
    )
    result = hints(code)
    assert [entry["func"] for entry in result["entry"]] == ["twoSum"]


def test_no_functions_at_all_is_not_called_and_has_no_entries():
    result = hints("x = 1\ny = [x]\n")
    assert result["entry"] == []


def test_entry_records_the_kind_of_each_parameter_in_signature_order():
    # Positional-only and positional-or-keyword are "positional"; kinds runs parallel to params (ticket 33).
    code = (
        "def f(a, b=1, *args, c, d=2, **kw):\n"
        "    return a\n"
        "\n"
        "def g(p, /, q, *, r):\n"
        "    return p\n"
    )
    result = hints(code)
    assert result["entry"] == [
        {
            "func": "f",
            "params": [{"name": "a"}, {"name": "b"}, {"name": "args"}, {"name": "c"}, {"name": "d"}, {"name": "kw"}],
            "kinds": ["positional", "positional", "varargs", "kwonly", "kwonly", "varkw"],
            "line": 1,
        },
        {
            "func": "g",
            "params": [{"name": "p"}, {"name": "q"}, {"name": "r"}],
            "kinds": ["positional", "positional", "kwonly"],
            "line": 4,
        },
    ]


def test_solution_method_kinds_leave_out_self():
    code = (
        "class Solution:\n"
        "    def f(self, nums, *args, **kw):\n"
        "        return nums\n"
    )
    entry = hints(code)["entry"][0]
    assert entry["params"] == [{"name": "nums"}, {"name": "args"}, {"name": "kw"}]
    assert entry["kinds"] == ["positional", "varargs", "varkw"]


def test_recursive_function_only_calling_itself_is_still_an_entry():
    code = (
        "def depth(node):\n"
        "    if node is None:\n"
        "        return 0\n"
        "    return 1 + depth(node)\n"
    )
    result = hints(code)
    assert [entry["func"] for entry in result["entry"]] == ["depth"]


# Annotations, decorators and defaults (regression)

def test_annotations_add_no_index_or_usage_facts_but_hints_keep_their_text():
    # `from __future__ import annotations` keeps the names unevaluated, so no typing import is needed.
    code = (
        "from __future__ import annotations\n"
        "\n"
        "class TreeNode:\n"
        "    pass\n"
        "\n"
        "class Solution:\n"
        "    def solve(self, nums: List[int], root: Optional[TreeNode], grid: List[List[int]]) -> int:\n"
        "        return 0\n"
        "\n"
        "x: List[int] = [1, 2]\n"
    )
    result = hints(code)
    assert result["indexBindings"] == []
    assert result["usage"] == []
    assert result["entry"] == [
        {
            "func": "Solution.solve",
            "cls": "Solution",
            "params": [
                {"name": "nums", "hint": "List[int]"},
                {"name": "root", "hint": "Optional[TreeNode]"},
                {"name": "grid", "hint": "List[List[int]]"},
            ],
            "kinds": ["positional", "positional", "positional"],
            "line": line_of(code, "    def solve(self, nums: List[int], root: Optional[TreeNode], grid: List[List[int]]) -> int:"),
        },
    ]


def test_decorators_and_defaults_belong_to_the_scope_that_evaluates_them():
    code = (
        "from __future__ import annotations\n"
        "\n"
        "arr = [1, 2]\n"
        "i = 0\n"
        "\n"
        "def wrap(x):\n"
        "    return lambda fn: fn\n"
        "\n"
        "@wrap(arr[i])\n"
        "def top(v=arr[i]):\n"
        "    return v\n"
        "\n"
        "y: int = arr[i]\n"
        "\n"
        "class Solution:\n"
        "    total = arr[i]\n"
        "\n"
        "    @wrap(arr[i])\n"
        "    def run(self, v=arr[i]):\n"
        "        return v\n"
        "\n"
        "def outer():\n"
        "    def inner(v=arr[i]):\n"
        "        return v\n"
        "    return inner\n"
    )
    result = hints(code)
    got = sorted((b["func"], b["index"], b["array"], b["line"]) for b in result["indexBindings"])
    expected = sorted([
        ("<module>", "i", "arr", line_of(code, "@wrap(arr[i])")),       # decorator of top
        ("<module>", "i", "arr", line_of(code, "def top(v=arr[i]):")),  # default of top
        ("<module>", "i", "arr", line_of(code, "y: int = arr[i]")),     # annotated assignment value
        ("Solution", "i", "arr", line_of(code, "    total = arr[i]")),  # class body statement
        ("Solution", "i", "arr", line_of(code, "    @wrap(arr[i])")),   # method decorator, class body
        ("Solution", "i", "arr", line_of(code, "    def run(self, v=arr[i]):")),  # method default, class body
        ("outer", "i", "arr", line_of(code, "    def inner(v=arr[i]):")),  # nested default, evaluated in outer
    ])
    assert got == expected
    assert all(b["kind"] == "index" for b in result["indexBindings"])


# Empty shape and robustness (called directly)

def test_syntax_error_returns_empty_shape():
    assert static_hints("def f(:\n    pass\n") == EMPTY


def test_null_byte_returns_empty_shape_without_raising():
    assert static_hints("x = 1\x00\n") == EMPTY


# Subscripts: reads of named arrays with their index or bounds as expression trees (ticket 12)

def subscripts_of(code: str) -> list[dict]:
    return hints(code)["subscripts"]


def test_index_read_records_its_expression_tree():
    code = "def f(nums, i):\n    return nums[i + 1] - nums[-1]\n"
    assert subscripts_of(code) == [
        {
            "func": "f", "array": "nums", "line": 2, "kind": "index",
            "index": {"k": "bin", "op": "+", "left": {"k": "name", "id": "i"}, "right": {"k": "int", "v": 1}},
        },
        {
            "func": "f", "array": "nums", "line": 2, "kind": "index",
            "index": {"k": "unary", "op": "-", "operand": {"k": "int", "v": 1}},
        },
    ]


def test_slice_bounds_are_recorded_and_omitted_bounds_are_absent():
    code = (
        "def f(arr, i, j):\n"
        "    a = arr[i:j]\n"
        "    b = arr[:j]\n"
        "    c = arr[i:j:2]\n"
    )
    facts = subscripts_of(code)
    assert facts[0] == {
        "func": "f", "array": "arr", "line": 2, "kind": "slice",
        "lower": {"k": "name", "id": "i"}, "upper": {"k": "name", "id": "j"},
    }
    assert facts[1] == {"func": "f", "array": "arr", "line": 3, "kind": "slice", "upper": {"k": "name", "id": "j"}}
    assert facts[2] == {
        "func": "f", "array": "arr", "line": 4, "kind": "slice",
        "lower": {"k": "name", "id": "i"}, "upper": {"k": "name", "id": "j"}, "stepped": True,
    }


def test_only_read_subscripts_are_recorded_and_store_targets_are_not():
    code = "def f(nums, grid, i):\n    nums[i] = 3\n    grid[i][2] = nums[0]\n"
    # Line 2 is a store only, so it is no read. Line 3: targets are visited before values, and the store's
    # inner grid[i] is still a read (dim 0); the store grid[i][2] itself is not recorded.
    assert subscripts_of(code) == [
        {"func": "f", "array": "grid", "line": 3, "kind": "index", "dim": 0, "index": {"k": "name", "id": "i"}},
        {"func": "f", "array": "nums", "line": 3, "kind": "index", "index": {"k": "int", "v": 0}},
    ]


def test_nested_reads_carry_their_dimension_and_repeats_are_deduplicated():
    code = "def f(grid, r, c):\n    x = grid[r][c]\n    y = grid[r][c]\n"
    assert [(fact["line"], fact["dim"], fact["index"]["id"]) for fact in subscripts_of(code)] == [
        (2, 0, "r"),
        (2, 1, "c"),
        (3, 0, "r"),
        (3, 1, "c"),
    ]


def test_a_read_chain_carries_every_level_index_on_each_of_its_dimensions():
    code = "def f(dp, i, j):\n    x = dp[i - 1][j]\n    dp[i][j] = 0\n    y = dp[i][1:]\n"
    facts = subscripts_of(code)
    # Line 2 is a read chain: both dimensions carry the whole chain, outermost level first.
    row = {"k": "bin", "op": "-", "left": {"k": "name", "id": "i"}, "right": {"k": "int", "v": 1}}
    assert [fact.get("chain") for fact in facts if fact["line"] == 2] == [
        [row, {"k": "name", "id": "j"}],
        [row, {"k": "name", "id": "j"}],
    ]
    # Line 3 is a store to dp[i][j]: its inner dp[i] is a read of a row, but the chain is not a read of a cell.
    assert [fact.get("chain") for fact in facts if fact["line"] == 3] == [None]
    # A slice in the chain is "other" in the chain, and the chain is still a read.
    assert [fact.get("chain") for fact in facts if fact["line"] == 4] == [
        [{"k": "name", "id": "i"}, {"k": "other"}],
        [{"k": "name", "id": "i"}, {"k": "other"}],
    ]


def test_expressions_outside_the_arithmetic_are_marked_other():
    code = (
        "def f(nums, i, s):\n"
        "    a = nums[i ** 2]\n"
        "    b = nums[True]\n"
        "    c = nums[min(i, 3)]\n"
        "    d = nums[9007199254740993]\n"
    )
    indexes = [fact["index"] for fact in subscripts_of(code)]
    assert indexes[0] == {"k": "bin", "op": "**", "left": {"k": "name", "id": "i"}, "right": {"k": "int", "v": 2}}
    assert indexes[1] == {"k": "other"}
    assert indexes[2] == {"k": "other"}
    assert indexes[3] == {"k": "other"}
