"""Turns live Python objects into Value and HeapObj dicts (DESIGN.md section 4, D29).

Heap objects get small integer ids in first-seen order and are held strongly
for the whole run, so an id never changes or gets reused (D6). Each Step's
delta is computed against the last state that was emitted for each object.
"""

import functools
import itertools
import json
import math
import operator
import re
import types
import typing
from collections import deque

from algoviz_tracer.limits import Limits

_PY_TPFLAGS_HEAPTYPE = 1 << 9  # set on classes created by a class statement
_SAFE_INT = 2**53
_LRU_WRAPPER = type(functools.lru_cache(maxsize=None)(len))
_HIDDEN_VALUE_TYPES = (
    types.FunctionType,
    types.BuiltinFunctionType,
    types.MethodType,
    types.MethodDescriptorType,
    types.WrapperDescriptorType,
    types.ModuleType,
    functools.partial,
    _LRU_WRAPPER,
    type,
)


# Type hints are not data (ticket 70): `from typing import List` binds an object, and so do `T = TypeVar("T")`,
# `IntList = list[int]` and `MaybeInt = int | None`. Anything whose type comes from the typing module is one too
# (`_SpecialGenericAlias`, `_SpecialForm`, `_TupleType`, `_CallableType`, `Union`, ...).
_TYPING_VALUE_TYPES = (
    typing.TypeVar,
    typing.ParamSpec,
    typing.TypeVarTuple,
    typing.TypeAliasType,
    types.GenericAlias,
    types.UnionType,
)


def _is_type_hint(value):
    return isinstance(value, _TYPING_VALUE_TYPES) or type(value).__module__ == "typing"


def visible_items(mapping):
    """Locals (or globals) that the trace shows (D32): no dunder names, functions, classes, modules or type hints."""
    for name, value in mapping.items():
        if name.startswith("__") and name.endswith("__"):
            continue
        if isinstance(value, _HIDDEN_VALUE_TYPES) or _is_type_hint(value):
            continue
        yield str(name), value


def _prim(value):
    return {"k": "prim", "v": value}


_CUT = "…"  # the repr of a value nested past max_value_depth (ticket 36)


def _cap_string(text, limit):
    """Keep the first `limit` characters. Returns (text, dropped count); dropped is 0 when nothing was cut."""
    if len(text) <= limit:
        return text, 0
    return text[:limit], len(text) - limit


def _cap_count(total, limit):
    """Number of items dropped from a collection of `total` items, given the cap."""
    return max(0, total - limit)


def _sort_key(value):
    return json.dumps(value, sort_keys=True)


def _dropped_field(dropped):
    """The `truncated` field, present only when something was dropped."""
    return {"truncated": dropped} if dropped else {}


def _prim_capped(text, dropped):
    return {"k": "prim", "v": text, **_dropped_field(dropped)}


def _capped(kind, items, dropped):
    return {"k": kind, "items": items, **_dropped_field(dropped)}


_MEMORY_ADDRESS = re.compile(r" at 0x[0-9a-fA-F]+")


def _safe_repr(obj):
    """repr(obj) without the memory address that default reprs carry (e.g. "<generator object g at 0x7f..>").

    The address changes from run to run, so it would make the Trace nondeterministic.
    """
    try:
        return _MEMORY_ADDRESS.sub("", repr(obj))
    except Exception:
        return f"<{type(obj).__name__} object>"


def _kind_of(obj_type):
    """Heap kind for a type, or None when the value is opaque."""
    if issubclass(obj_type, type):  # a class object, even one with a Python metaclass
        return None
    if issubclass(obj_type, dict):
        return "dict"
    if issubclass(obj_type, list):
        return "list"
    if issubclass(obj_type, deque):
        return "deque"
    if issubclass(obj_type, set):
        return "set"
    if obj_type.__flags__ & _PY_TPFLAGS_HEAPTYPE:
        return "instance"
    return None


def _mangle(klass, name):
    if name.startswith("__") and not name.endswith("__"):
        return f"_{klass.__name__.lstrip('_')}{name}"
    return name


def _same_shallow(old, new):
    """True when two shallow identities name the same type, length and item objects."""
    return (
        old[0] is new[0]
        and old[1] == new[1]
        and len(old[2]) == len(new[2])
        and all(map(operator.is_, old[2], new[2]))
    )


def _value_has_opaque(value):
    kind = value["k"]
    if kind == "opaque":
        return True
    if kind in ("tuple", "frozenset"):
        return any(_value_has_opaque(item) for item in value["items"])
    return False


def _has_opaque_state(state):
    """True when a HeapObj holds an opaque Value: its object may be mutable in place (ticket 46)."""
    tag = state["t"]
    if tag == "dict":
        return any(_value_has_opaque(k) or _value_has_opaque(v) for k, v in state["entries"])
    if tag == "instance":
        return any(_value_has_opaque(v) for v in state["attrs"].values())
    return any(_value_has_opaque(item) for item in state["items"])


class HeapTable:
    """Assigns heap ids and produces, for each Step, the heap objects that changed.

    Limits (DESIGN.md section 9): collections keep their first `max_items` items, strings and
    opaque reprs keep their first `max_string` characters, nested values are cut past
    `max_value_depth` levels, and a Step carries at most `max_heap_objects_per_step` changed
    objects (see accept()).
    """

    # Ticket 46: when True, an object whose items are the same objects as at its last full
    # serialisation reuses that serialisation. Tests switch it off to compare Traces.
    fast_path = True

    def __init__(self, limits: Limits | None = None):
        limits = limits if limits is not None else Limits()
        self._max_items = limits.max_items
        self._max_string = limits.max_string
        self._max_depth = limits.max_value_depth
        self._max_heap_per_step = limits.max_heap_objects_per_step
        self._ids = {}        # id(obj) -> heap id; obj is kept alive in _objs
        self._objs = {}       # heap id -> object (strong reference for the whole run)
        self._kinds = {}      # heap id -> "list" | "set" | "deque" | "dict" | "instance"
        self._last = {}       # heap id -> last HeapObj emitted
        self._snaps = {}      # heap id -> (shallow, state, children) from its last full serialisation
        self._set_order = {}  # heap id -> item keys in first-appearance order
        self._pending = []    # heap ids referenced since the last flush()
        self._next_id = 1

    # Values

    def value(self, obj, depth=0, capped=True):
        """The Value for `obj`, nested `depth` levels down a tuple or frozenset.

        Past `max_value_depth` levels the value is cut to an opaque "…" (ticket 36), so the recursion
        stays far below Python's limit. Lists, dicts and instances are heap references, so they never
        nest here. `capped=False` keeps full strings, collections and reprs; it is used only for set
        identity keys (ticket 31) and is never shown.
        """
        if depth >= self._max_depth:
            return {"k": "opaque", "repr": _CUT}
        obj_type = type(obj)
        if obj_type is bool or obj is None:
            return _prim(obj)
        if obj_type is str:
            text, dropped = self._cut(obj, self._max_string, capped)
            return _prim_capped(text, dropped)
        if obj_type is int:
            if -_SAFE_INT <= obj <= _SAFE_INT:
                return _prim(obj)
            try:
                return {"k": "big", "v": str(obj)}
            except ValueError:  # beyond CPython's int-to-str digit limit
                return {"k": "opaque", "repr": f"<int with {obj.bit_length()} bits>"}
        if obj_type is float:
            if math.isnan(obj):
                return {"k": "float", "v": "nan"}
            if math.isinf(obj):
                return {"k": "float", "v": "inf" if obj > 0 else "-inf"}
            # Every float is tagged, so the UI can show 2.0 as "2.0" (JSON loses the ".0"). Ints stay prims.
            return {"k": "float", "v": obj}
        if issubclass(obj_type, tuple):
            limit = self._max_items if capped else len(obj)
            items = [self.value(x, depth + 1, capped) for x in itertools.islice(tuple.__iter__(obj), limit)]
            return _capped("tuple", items, _cap_count(len(obj), limit))
        if issubclass(obj_type, frozenset):
            items = [self.value(x, depth + 1, capped) for x in frozenset.__iter__(obj)]
            items.sort(key=_sort_key)
            limit = self._max_items if capped else len(items)
            return _capped("frozenset", items[:limit], _cap_count(len(items), limit))
        kind = _kind_of(obj_type)
        if kind is not None:
            return {"k": "ref", "id": self._ref(obj, kind)}
        text, dropped = self._cut(_safe_repr(obj), self._max_string, capped)
        return {"k": "opaque", "repr": text, **_dropped_field(dropped)}

    @staticmethod
    def _cut(text, limit, capped):
        """(text, dropped): text cut to `limit` characters when capped, whole when not."""
        return _cap_string(text, limit) if capped else (text, 0)

    def _ref(self, obj, kind):
        hid = self._ids.get(id(obj))
        if hid is None:
            hid = self._next_id
            self._next_id += 1
            self._ids[id(obj)] = hid
            self._objs[hid] = obj
            self._kinds[hid] = kind
        self._pending.append(hid)
        return hid

    # Reference bookkeeping, used by the recorder's per-Frame cache

    def mark(self):
        return len(self._pending)

    def refs_since(self, mark):
        """Heap ids referenced since mark() was taken (a Frame's own references, when it was serialised)."""
        return tuple(self._pending[mark:])

    def add_refs(self, refs):
        """Re-add a cached Frame's references, so its objects are still walked by flush()."""
        self._pending.extend(refs)

    # Heap deltas

    def flush(self):
        """Serialise every heap object reachable from the references collected since the last flush.

        Returns the objects whose serialised form differs from the last one emitted. Nothing is
        marked as emitted here: the recorder passes the result through accept() when it commits
        a Step, so objects dropped by the per-Step cap are sent in a later Step if still reachable.
        """
        queue = self._pending  # value() appends children here while we walk
        changes = {}
        visited = set()
        i = 0
        while i < len(queue):
            hid = queue[i]
            i += 1
            if hid in visited:
                continue
            visited.add(hid)
            state = self._state_for(hid, queue)
            last = self._last.get(hid)
            if last is not state and last != state:
                changes[hid] = state
        self._pending = []
        return changes

    def _state_for(self, hid, queue):
        """The HeapObj for hid, reusing its last serialisation when its items are unchanged (ticket 46).

        Appends the heap ids the walk must visit next to `queue`, in the order a full serialisation
        would append them.
        """
        shallow = self._shallow(hid) if self.fast_path else None
        if shallow is None:
            self._snaps.pop(hid, None)
            return self._serialise(hid)
        snap = self._snaps.get(hid)
        if snap is not None and _same_shallow(snap[0], shallow):
            queue.extend(snap[2])
            return snap[1]
        mark = len(queue)
        state = self._serialise(hid)
        children = tuple(queue[mark:])
        if _has_opaque_state(state):
            self._snaps.pop(hid, None)
        else:
            self._snaps[hid] = (shallow, state, children)
        return state

    def _shallow(self, hid):
        """The identity of the items that decide hid's serialisation, or None when it has no snapshot.

        Holds the item objects themselves, so they cannot be freed and their ids reused while the
        snapshot exists. Sets, classes with __slots__ and objects without a plain __dict__ have none.
        """
        obj = self._objs[hid]
        kind = self._kinds[hid]
        limit = self._max_items
        if kind == "list":
            return (type(obj), len(obj), tuple(itertools.islice(list.__iter__(obj), limit)))
        if kind == "deque":
            return (type(obj), len(obj), tuple(itertools.islice(deque.__iter__(obj), limit)))
        if kind == "dict":
            flat = []
            for key, value in itertools.islice(dict.items(obj), limit):
                flat.append(key)
                flat.append(value)
            return (type(obj), len(obj), tuple(flat))
        if kind == "instance":
            if any("__slots__" in klass.__dict__ for klass in type(obj).__mro__):
                return None
            try:
                instance_dict = object.__getattribute__(obj, "__dict__")
            except AttributeError:
                return None
            if type(instance_dict) is not dict:
                return None
            flat = []
            for key, value in list(instance_dict.items()):
                flat.append(key)
                flat.append(value)
            return (type(obj), len(instance_dict), tuple(flat))
        return None

    def accept(self, changes, delta):
        """Add changed objects to a Step's heapDelta, up to max_heap_objects_per_step.

        Objects beyond the cap are left out and not marked as emitted. Returns True if any were dropped.
        """
        dropped = False
        for hid, state in changes.items():
            if hid not in delta and len(delta) >= self._max_heap_per_step:
                dropped = True
                continue
            delta[hid] = state
            self._last[hid] = state
        return dropped

    def _serialise(self, hid):
        obj = self._objs[hid]
        kind = self._kinds[hid]
        if kind == "list":
            return self._serialise_sequence("list", list.__iter__(obj), len(obj))
        if kind == "deque":
            return self._serialise_sequence("deque", deque.__iter__(obj), len(obj))
        if kind == "set":
            return self._serialise_set(hid, obj)
        if kind == "dict":
            entries = itertools.islice(dict.items(obj), self._max_items)
            state = {
                "t": "dict",
                "entries": [[self.value(k), self.value(v)] for k, v in entries],
                **_dropped_field(_cap_count(len(obj), self._max_items)),
            }
            if type(obj) is not dict:
                state["cls"] = type(obj).__name__
            return state
        return self._serialise_instance(obj)

    def _serialise_sequence(self, tag, iterator, total):
        items = [self.value(x) for x in itertools.islice(iterator, self._max_items)]
        return {"t": tag, "items": items, **_dropped_field(_cap_count(total, self._max_items))}

    def _serialise_set(self, hid, obj):
        """Sets keep the order in which items first appeared (D35); new items are added in sorted key order.

        Each member is keyed on its uncapped Value (ticket 31), so members that differ only past
        max_string characters, max_items items or max_value_depth levels are still two entries; the
        key is what decides whether two members are the same. The member is shown with its capped
        Value. Every member is converted, so members past the cap are still walked for ordering.
        """
        items = {}
        for member in set.__iter__(obj):
            key = _sort_key(self.value(member, capped=False))
            items.setdefault(key, self.value(member))
        old_order = self._set_order.get(hid, [])
        order = [key for key in old_order if key in items]
        already = set(order)
        order.extend(sorted(key for key in items if key not in already))
        self._set_order[hid] = order
        dropped = _cap_count(len(order), self._max_items)
        return {"t": "set", "items": [items[key] for key in order[: self._max_items]], **_dropped_field(dropped)}

    def _serialise_instance(self, obj):
        attrs = {}
        try:
            instance_dict = object.__getattribute__(obj, "__dict__")
        except AttributeError:
            instance_dict = None
        if isinstance(instance_dict, dict):
            for name, value in list(instance_dict.items()):
                attrs[str(name)] = self.value(value)
        for klass in type(obj).__mro__:
            slots = klass.__dict__.get("__slots__")
            if slots is None:
                continue
            if isinstance(slots, str):
                slots = (slots,)
            for name in slots:
                if name in ("__dict__", "__weakref__"):
                    continue
                descriptor = klass.__dict__.get(_mangle(klass, name))
                if descriptor is None:
                    continue
                try:
                    value = descriptor.__get__(obj, klass)
                except AttributeError:  # slot not set yet
                    continue
                attrs[name] = self.value(value)
        return {"t": "instance", "cls": type(obj).__name__, "attrs": attrs}
