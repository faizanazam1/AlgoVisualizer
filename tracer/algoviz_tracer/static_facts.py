"""Static AST facts about user code (ticket 03, ADR-0003).

`static_hints(code)` makes one AST pass and returns facts only: which names
index which arrays, which container operations appear, which `# viz:`
comments exist, which functions nobody calls. It never picks a View or a
sample value; TypeScript decides. The returned shape is the StaticHints
interface in DESIGN.md section 4.

`static_hints` never raises. Code that does not parse gets the empty shape,
because the entry point reports syntax errors itself.
"""

from __future__ import annotations

import ast
import io
import json
import re
import tokenize

HEAPQ_FUNCTIONS = frozenset(
    {"heappush", "heappop", "heapify", "heapreplace", "heappushpop", "merge", "nlargest", "nsmallest"}
)
# nlargest(n, iterable) and nsmallest(n, iterable): the container is the second argument.
HEAPQ_SECOND_ARG = frozenset({"nlargest", "nsmallest"})
HEAPQ_ALL_ARGS = frozenset({"merge"})
PLAIN_OPS = {"append": "append", "appendleft": "appendleft", "popleft": "popleft", "extend": "extend"}
MAGIC_COMMENT = re.compile(r"#\s*viz\s*:\s*([A-Za-z_][\w.]*)\s+as\s+(\S.*?)\s*$")
FUNC_DEFS = (ast.FunctionDef, ast.AsyncFunctionDef)
# Operators an index expression can carry, as the source writes them (ticket 12). TypeScript decides which it evaluates.
BIN_OPS = {
    ast.Add: "+", ast.Sub: "-", ast.Mult: "*", ast.FloorDiv: "//", ast.Mod: "%", ast.Div: "/", ast.Pow: "**",
    ast.LShift: "<<", ast.RShift: ">>", ast.BitOr: "|", ast.BitXor: "^", ast.BitAnd: "&", ast.MatMult: "@",
}
UNARY_OPS = {ast.USub: "-", ast.UAdd: "+", ast.Not: "not", ast.Invert: "~"}
SAFE_INT = 2**53  # larger ints would not survive JSON into a JavaScript number, so they are "other"


def static_hints(code: str) -> dict:
    try:
        return _analyse(code)
    except Exception:
        return _empty_shape()


def _empty_shape() -> dict:
    return {
        "indexBindings": [], "subscripts": [], "usage": [], "assignments": [], "magic": [], "entry": [], "forLoops": [],
    }


def _analyse(code: str) -> dict:
    tree = ast.parse(code)
    heapq_modules, heapq_funcs = _heapq_imports(tree)
    facts = _Facts(heapq_modules, heapq_funcs)
    facts.visit(tree)
    return {
        "indexBindings": list(facts.bindings.values()),
        "subscripts": facts.subscripts,
        "usage": [{"func": func, "var": var, "ops": ops} for (func, var), ops in facts.usage.items()],
        "assignments": facts.assignments,
        "magic": _magic_comments(code, tree),
        "forLoops": facts.loops,
        "entry": _entry_candidates(tree, code, facts),
    }


def _dotted(node: ast.expr) -> str | None:
    """'x' for a Name, 'self.arr' for a dotted attribute chain, else None."""
    if isinstance(node, ast.Name):
        return node.id
    if isinstance(node, ast.Attribute):
        base = _dotted(node.value)
        return None if base is None else f"{base}.{node.attr}"
    return None


def _is_int_constant(node: ast.expr, value: int) -> bool:
    return isinstance(node, ast.Constant) and type(node.value) is int and node.value == value


def _negative_constant(node: ast.expr) -> int | None:
    """k for a constant -k (k >= 1), else None."""
    if isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.USub):
        operand = node.operand
        if isinstance(operand, ast.Constant) and type(operand.value) is int and operand.value >= 1:
            return operand.value
    return None


def _subscript_chain(node: ast.Subscript) -> tuple[ast.expr, list[ast.Subscript]]:
    """grid[r][c] -> (Name grid, [grid[r], grid[r][c]]). Outermost-left first."""
    levels = [node]
    base = node.value
    while isinstance(base, ast.Subscript):
        levels.append(base)
        base = base.value
    levels.reverse()
    return base, levels


def _index_names(expr: ast.expr, array: str) -> list[str]:
    """Load-context names that take part in an index expression, in source order.

    Skipped: the array itself (len(nums) - 1), call targets (min, len), and
    attributes (self.lo). A nested subscript contributes only its index, so
    nums[idx[i]] binds i to nums and idx is bound by its own subscript.
    """
    names: list[str] = []

    def walk(node: ast.AST) -> None:
        if isinstance(node, ast.Name):
            if isinstance(node.ctx, ast.Load) and node.id != array:
                names.append(node.id)
        elif isinstance(node, ast.Call):
            for arg in node.args:
                walk(arg)
            for keyword in node.keywords:
                walk(keyword.value)
        elif isinstance(node, ast.Subscript):
            walk(node.slice)
        elif isinstance(node, ast.Attribute):
            return
        else:
            for child in ast.iter_child_nodes(node):
                walk(child)

    walk(expr)
    return names


def _heapq_imports(tree: ast.Module) -> tuple[set[str], dict[str, str]]:
    """Module aliases bound to heapq, and local names bound to heapq functions."""
    modules = {"heapq"}
    funcs: dict[str, str] = {}
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                if alias.name == "heapq":
                    modules.add(alias.asname or "heapq")
        elif isinstance(node, ast.ImportFrom) and node.module == "heapq":
            for alias in node.names:
                if alias.name == "*":
                    for name in HEAPQ_FUNCTIONS:
                        funcs.setdefault(name, name)
                elif alias.name in HEAPQ_FUNCTIONS:
                    funcs[alias.asname or alias.name] = alias.name
    return modules, funcs


class _Facts(ast.NodeVisitor):
    def __init__(self, heapq_modules: set[str], heapq_funcs: dict[str, str]) -> None:
        self.heapq_modules = heapq_modules
        self.heapq_funcs = heapq_funcs
        self.scopes: list[tuple[str, str]] = []  # ("func" | "class", name), outermost first
        self.bindings: dict[tuple, dict] = {}
        self.subscripts: list[dict] = []
        self._subscript_keys: set[str] = set()
        self.usage: dict[tuple[str, str], list[str]] = {}
        self.assignments: list[dict] = []
        self._assignment_keys: set[str] = set()
        self.name_calls: list[tuple[str, str]] = []  # (callee name, unit)
        self.attr_calls: list[tuple[str, str]] = []  # (method name, unit)
        self.loops: list[dict] = []  # `for` loops over a plain name (ticket 66)

    # Scope naming. A "unit" is the top-level function or Solution-style method
    # that a call site belongs to; module-level code is "<module>".

    def func_name(self) -> str:
        return ".".join(name for _, name in self.scopes) or "<module>"

    def unit(self) -> str:
        if not self.scopes:
            return "<module>"
        kind, name = self.scopes[0]
        if kind == "func":
            return name
        if len(self.scopes) >= 2 and self.scopes[1][0] == "func":
            return f"{name}.{self.scopes[1][1]}"
        return "<module>"

    def visit_FunctionDef(self, node: ast.FunctionDef) -> None:
        self._visit_function(node)

    def visit_AsyncFunctionDef(self, node: ast.AsyncFunctionDef) -> None:
        self._visit_function(node)

    def _visit_function(self, node: ast.FunctionDef | ast.AsyncFunctionDef) -> None:
        # Decorators and default values run in the scope that contains the def
        # (for a method, the class body). Annotations are type expressions, not
        # runtime facts, so they are never walked (type_params likewise).
        args = node.args
        evaluated_outside = [
            *node.decorator_list,
            *args.defaults,
            *(d for d in args.kw_defaults if d is not None),
        ]
        for expr in evaluated_outside:
            self.visit(expr)
        self.scopes.append(("func", node.name))
        for stmt in node.body:
            self.visit(stmt)
        self.scopes.pop()

    def visit_ClassDef(self, node: ast.ClassDef) -> None:
        # Decorators and bases run in the enclosing scope; type_params are skipped.
        for expr in [*node.decorator_list, *node.bases, *node.keywords]:
            self.visit(expr)
        self.scopes.append(("class", node.name))
        for stmt in node.body:
            self.visit(stmt)
        self.scopes.pop()

    def visit_Assign(self, node: ast.Assign) -> None:
        for target in node.targets:
            self._record_assignment(target, node.value, node.lineno)
        self.generic_visit(node)

    def visit_AugAssign(self, node: ast.AugAssign) -> None:
        self._record_assignment(node.target, node.value, node.lineno)
        self.generic_visit(node)

    def visit_NamedExpr(self, node: ast.NamedExpr) -> None:
        self._record_assignment(node.target, node.value, node.lineno)
        self.generic_visit(node)

    def visit_AnnAssign(self, node: ast.AnnAssign) -> None:
        # `x: List[int] = value`: the annotation is a type expression and is skipped.
        self.visit(node.target)
        if node.value is not None:
            self._record_assignment(node.target, node.value, node.lineno)
            self.visit(node.value)

    def visit_For(self, node: ast.For) -> None:
        self._record_range_target(node)
        self._record_loop(node)
        self.generic_visit(node)

    def _record_loop(self, node: ast.For) -> None:
        """A `for` over a plain name: its header line, the line its body ends on, the target and what it iterates (ticket 66).

        The iterable is recorded only as `X[Y]` (both plain names), `X.attr` (X a plain name) or a bare name; any other
        iterable records nothing. TypeScript decides what the loop means (DESIGN.md section 7).
        """
        if not isinstance(node.target, ast.Name):
            return
        iter_fact = _loop_iter(node.iter)
        if iter_fact is None:
            return
        self.loops.append({
            "func": self.func_name(), "line": node.lineno, "endLine": node.end_lineno,
            "target": node.target.id, "iter": iter_fact,
        })

    def _record_range_target(self, node: ast.For) -> None:
        """`for j in range(lo, hi[, step])` binds j to the names in lo only (ticket 42; D57).

        The upper bound is a length, not an index, so it is never linked. `range(hi)` has a literal lower bound 0 and
        records nothing, and so does any lower bound that uses no names (`range(0, n)`). Other iterables record nothing.
        """
        call = node.iter
        if not (isinstance(node.target, ast.Name) and isinstance(call, ast.Call)):
            return
        if not (isinstance(call.func, ast.Name) and call.func.id == "range" and len(call.args) in (2, 3)):
            return
        if any(isinstance(arg, ast.Starred) for arg in call.args):
            return
        lower = call.args[0]
        if _index_names(lower, array=""):
            self._add_assignment(node.target.id, lower, node.lineno)

    def visit_TypeAlias(self, node: ast.TypeAlias) -> None:
        # `type X[T] = list[T]` is entirely a type expression.
        return

    def visit_Subscript(self, node: ast.Subscript) -> None:
        base, levels = _subscript_chain(node)
        array = _dotted(base)
        if array is None:
            self.visit(base)
        else:
            self._record_bindings(levels, array)
            self._record_subscripts(levels, array)
            self._record_subscript_op(levels[0], array)
        for level in levels:
            self.visit(level.slice)

    def visit_Call(self, node: ast.Call) -> None:
        func = node.func
        if isinstance(func, ast.Name):
            self.name_calls.append((func.id, self.unit()))
            if func.id in self.heapq_funcs:
                self._record_heapq(self.heapq_funcs[func.id], node)
            elif func.id == "len" and node.args:
                self._add_op_for(node.args[0], "len")
        elif isinstance(func, ast.Attribute):
            self.attr_calls.append((func.attr, self.unit()))
            receiver = _dotted(func.value)
            if receiver in self.heapq_modules and func.attr in HEAPQ_FUNCTIONS:
                self._record_heapq(func.attr, node)
            elif receiver is not None:
                self._record_method_op(receiver, func.attr, node)
        self.generic_visit(node)

    def _record_bindings(self, levels: list[ast.Subscript], array: str) -> None:
        nested = len(levels) >= 2
        for dim, level in enumerate(levels):
            sl = level.slice
            if isinstance(sl, ast.Slice):
                kind, parts = "slice", [sl.lower, sl.upper]
            else:
                kind, parts = "index", [sl]
            for part in parts:
                if part is None:
                    continue
                for name in _index_names(part, array):
                    key = (self.func_name(), name, array, level.lineno, kind, dim if nested else None)
                    if key not in self.bindings:
                        fact = {"func": self.func_name(), "index": name, "array": array,
                                "line": level.lineno, "kind": kind}
                        if nested:
                            fact["dim"] = dim
                        self.bindings[key] = fact

    def _record_assignment(self, target: ast.expr, value: ast.expr, line: int) -> None:
        """Assignments to plain names, with the names their value uses (ticket 14; DESIGN.md section 6, D57).

        `a, b = x, y` pairs a with x and b with y, but only when both sides are tuples of the same length with no
        starred item; any other unpacking records nothing for its targets. Attributes and subscripts are not names.
        """
        if isinstance(target, ast.Name):
            self._add_assignment(target.id, value, line)
        elif isinstance(target, (ast.Tuple, ast.List)) and isinstance(value, (ast.Tuple, ast.List)):
            sides = [*target.elts, *value.elts]
            if len(target.elts) == len(value.elts) and not any(isinstance(e, ast.Starred) for e in sides):
                for name, item in zip(target.elts, value.elts):
                    if isinstance(name, ast.Name):
                        self._add_assignment(name.id, item, line)

    def _add_assignment(self, target: str, value: ast.expr, line: int) -> None:
        names = list(dict.fromkeys(_index_names(value, array="")))
        fact = {"func": self.func_name(), "target": target, "line": line, "names": names}
        key = json.dumps(fact, sort_keys=True)
        if key not in self._assignment_keys:
            self._assignment_keys.add(key)
            self.assignments.append(fact)

    def _record_subscripts(self, levels: list[ast.Subscript], array: str) -> None:
        """Every read of a named array (Load context), with its index or slice bounds as expressions (ticket 12)."""
        nested = len(levels) >= 2
        for dim, level in enumerate(levels):
            if not isinstance(level.ctx, ast.Load):
                continue
            sl = level.slice
            fact: dict = {"func": self.func_name(), "array": array, "line": level.lineno}
            if isinstance(sl, ast.Slice):
                fact["kind"] = "slice"
                if sl.lower is not None:
                    fact["lower"] = _expr(sl.lower)
                if sl.upper is not None:
                    fact["upper"] = _expr(sl.upper)
                if sl.step is not None:
                    fact["stepped"] = True
            else:
                fact["kind"] = "index"
                fact["index"] = _expr(sl)
            if nested:
                fact["dim"] = dim
                # A read of a whole chain (grid[r][c]) also carries every level's index, so TypeScript can pair the
                # row and the column of one cell (ticket 21). Only a chain whose outermost level is read is one.
                if isinstance(levels[-1].ctx, ast.Load):
                    fact["chain"] = [_chain_index(level.slice) for level in levels]
            key = json.dumps(fact, sort_keys=True)
            if key not in self._subscript_keys:
                self._subscript_keys.add(key)
                self.subscripts.append(fact)

    def _record_subscript_op(self, sub: ast.Subscript, var: str) -> None:
        op = "subscript"
        if isinstance(sub.ctx, ast.Load):
            k = _negative_constant(sub.slice)
            if k is not None:
                op = f"read[-{k}]"
        self._add_op(var, op)

    def _record_heapq(self, fn: str, call: ast.Call) -> None:
        if fn in HEAPQ_SECOND_ARG:
            targets = call.args[1:2]
        elif fn in HEAPQ_ALL_ARGS:
            targets = call.args
        else:
            targets = call.args[:1]
        for target in targets:
            self._add_op_for(target, f"heapq.{fn}")

    def _record_method_op(self, receiver: str, attr: str, call: ast.Call) -> None:
        if attr in PLAIN_OPS:
            self._add_op(receiver, PLAIN_OPS[attr])
        elif attr == "pop":
            self._add_op(receiver, _pop_op(call))
        elif attr == "insert":
            literal_zero = bool(call.args) and _is_int_constant(call.args[0], 0)
            self._add_op(receiver, "insert(0)" if literal_zero else "insert")

    def _add_op_for(self, expr: ast.expr, op: str) -> None:
        var = _dotted(expr)
        if var is not None:
            self._add_op(var, op)

    def _add_op(self, var: str, op: str) -> None:
        ops = self.usage.setdefault((self.func_name(), var), [])
        if op not in ops:
            ops.append(op)


def _loop_iter(node: ast.expr) -> dict | None:
    """What a `for` iterates, for the forLoops fact (ticket 66): `X[Y]`, `X.attr` or a bare name, else None."""
    if isinstance(node, ast.Name):
        return {"kind": "name", "name": node.id}
    if isinstance(node, ast.Attribute) and isinstance(node.value, ast.Name):
        return {"kind": "attr", "base": node.value.id, "attr": node.attr}
    if isinstance(node, ast.Subscript) and isinstance(node.value, ast.Name) and isinstance(node.slice, ast.Name):
        return {"kind": "subscript", "base": node.value.id, "index": node.slice.id}
    return None


def _chain_index(sl: ast.expr) -> dict:
    """One level's index of a subscript chain: its expression, or "other" for a slice (ticket 21)."""
    return {"k": "other"} if isinstance(sl, ast.Slice) else _expr(sl)


def _expr(node: ast.expr) -> dict:
    """An index expression as a tree: names, integer constants, unary and binary operators; "other" for the rest.

    The tree is the source's shape, not a value: TypeScript evaluates the arithmetic it allows (DESIGN.md section 6).
    """
    if isinstance(node, ast.Name):
        return {"k": "name", "id": node.id}
    if isinstance(node, ast.Constant) and type(node.value) is int and abs(node.value) <= SAFE_INT:
        return {"k": "int", "v": node.value}
    if isinstance(node, ast.UnaryOp) and type(node.op) in UNARY_OPS:
        return {"k": "unary", "op": UNARY_OPS[type(node.op)], "operand": _expr(node.operand)}
    if isinstance(node, ast.BinOp):
        return {"k": "bin", "op": BIN_OPS.get(type(node.op), "?"), "left": _expr(node.left), "right": _expr(node.right)}
    return {"k": "other"}


def _pop_op(call: ast.Call) -> str:
    if not call.args:
        return "pop"
    arg = call.args[0]
    if _is_int_constant(arg, 0):
        return "pop(0)"
    if _negative_constant(arg) == 1:
        return "pop"
    return "pop(i)"


def _magic_comments(code: str, tree: ast.Module) -> list[dict]:
    """Each `# viz:` comment with the function that encloses its line (ticket 37), or None at module level.

    The function is named as _Facts.func_name names it (the dotted scope chain), so it matches a Frame's func.
    """
    spans = _function_spans(tree)
    found = []
    for token in tokenize.generate_tokens(io.StringIO(code).readline):
        if token.type != tokenize.COMMENT:
            continue
        match = MAGIC_COMMENT.match(token.string)
        if match:
            view = " ".join(match.group(2).split())
            line = token.start[0]
            found.append({"var": match.group(1), "view": view, "line": line, "func": _enclosing(spans, line)})
    return found


def _function_spans(tree: ast.Module) -> list[tuple[int, int, str]]:
    """(first line, last line, name) of every def, named as _Facts.func_name names it."""
    spans: list[tuple[int, int, str]] = []
    scopes: list[str] = []

    class Spans(ast.NodeVisitor):
        def visit_ClassDef(self, node: ast.ClassDef) -> None:
            scopes.append(node.name)
            self.generic_visit(node)
            scopes.pop()

        def visit_FunctionDef(self, node: ast.FunctionDef) -> None:
            spans.append((node.lineno, node.end_lineno or node.lineno, ".".join([*scopes, node.name])))
            scopes.append(node.name)
            self.generic_visit(node)
            scopes.pop()

        visit_AsyncFunctionDef = visit_FunctionDef

    Spans().visit(tree)
    return spans


def _enclosing(spans: list[tuple[int, int, str]], line: int) -> str | None:
    """The innermost def whose lines hold `line`: the one that starts last among those that contain it."""
    inside = [span for span in spans if span[0] <= line <= span[1]]
    return max(inside, key=lambda span: span[0])[2] if inside else None


def _entry_candidates(tree: ast.Module, code: str, facts: _Facts) -> list[dict]:
    entries = []
    for stmt in tree.body:
        if isinstance(stmt, FUNC_DEFS):
            if not _called_elsewhere(facts.name_calls, stmt.name, stmt.name):
                entries.append(_entry(stmt, code, stmt.name, cls=None))
        elif isinstance(stmt, ast.ClassDef) and stmt.name == "Solution":
            for item in stmt.body:
                if not isinstance(item, FUNC_DEFS) or item.name.startswith("_"):
                    continue
                qualified = f"Solution.{item.name}"
                if not _called_elsewhere(facts.attr_calls, item.name, qualified):
                    entries.append(_entry(item, code, qualified, cls="Solution"))
    entries.sort(key=lambda entry: entry["line"])
    return entries


def _called_elsewhere(calls: list[tuple[str, str]], name: str, qualified: str) -> bool:
    return any(callee == name and unit != qualified for callee, unit in calls)


def _entry(fn: ast.FunctionDef | ast.AsyncFunctionDef, code: str, func: str, cls: str | None) -> dict:
    # Parameters in signature order, each with its kind: "positional" (positional-only included), "varargs",
    # "kwonly" or "varkw". `kinds` runs parallel to `params`, so the names list stays as it was.
    args = fn.args
    positional = [*args.posonlyargs, *args.args]
    pairs = [(arg, "positional") for arg in positional]
    if args.vararg:
        pairs.append((args.vararg, "varargs"))
    pairs += [(arg, "kwonly") for arg in args.kwonlyargs]
    if args.kwarg:
        pairs.append((args.kwarg, "varkw"))
    if cls is not None and positional and positional[0].arg in ("self", "cls"):
        pairs = pairs[1:]
    params = []
    kinds = []
    for arg, kind in pairs:
        param: dict = {"name": arg.arg}
        if arg.annotation is not None:
            hint = ast.get_source_segment(code, arg.annotation)
            if hint:
                param["hint"] = hint
        params.append(param)
        kinds.append(kind)
    entry: dict = {"func": func}
    if cls is not None:
        entry["cls"] = cls
    entry["params"] = params
    entry["kinds"] = kinds
    entry["line"] = fn.lineno
    return entry
