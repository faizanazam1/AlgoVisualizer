"""Turns live Python objects into Value and HeapObj dicts (DESIGN.md section 4, D29).

Heap objects get small integer ids in first-seen order and are held strongly
for the whole run, so an id never changes or gets reused (D6). Each Step's
delta is computed against the last state that was emitted for each object.
"""

import functools
import json
import math
import types
from collections import deque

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


def visible_items(mapping):
    """Locals (or globals) that the trace shows (D32): no dunder names, functions, classes or modules."""
    for name, value in mapping.items():
        if name.startswith("__") and name.endswith("__"):
            continue
        if isinstance(value, _HIDDEN_VALUE_TYPES):
            continue
        yield str(name), value


def _prim(value):
    return {"k": "prim", "v": value}


def _sort_key(value):
    return json.dumps(value, sort_keys=True)


def _safe_repr(obj):
    try:
        return repr(obj)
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


class HeapTable:
    """Assigns heap ids and produces, for each Step, the heap objects that changed."""

    def __init__(self):
        self._ids = {}        # id(obj) -> heap id; obj is kept alive in _objs
        self._objs = {}       # heap id -> object (strong reference for the whole run)
        self._kinds = {}      # heap id -> "list" | "set" | "deque" | "dict" | "instance"
        self._last = {}       # heap id -> last HeapObj emitted
        self._set_order = {}  # heap id -> item keys in first-appearance order
        self._pending = []    # heap ids referenced since the last flush()
        self._next_id = 1

    # Values

    def value(self, obj):
        obj_type = type(obj)
        if obj_type is bool or obj is None or obj_type is str:
            return _prim(obj)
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
            return _prim(obj)
        if issubclass(obj_type, tuple):
            return {"k": "tuple", "items": [self.value(x) for x in tuple.__iter__(obj)]}
        if issubclass(obj_type, frozenset):
            items = [self.value(x) for x in frozenset.__iter__(obj)]
            items.sort(key=_sort_key)
            return {"k": "frozenset", "items": items}
        kind = _kind_of(obj_type)
        if kind is not None:
            return {"k": "ref", "id": self._ref(obj, kind)}
        return {"k": "opaque", "repr": _safe_repr(obj)}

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

        Returns only the objects whose serialised form differs from the last one emitted.
        """
        queue = self._pending  # value() appends children here while we walk
        delta = {}
        visited = set()
        i = 0
        while i < len(queue):
            hid = queue[i]
            i += 1
            if hid in visited:
                continue
            visited.add(hid)
            state = self._serialise(hid)
            if self._last.get(hid) != state:
                self._last[hid] = state
                delta[hid] = state
        self._pending = []
        return delta

    def _serialise(self, hid):
        obj = self._objs[hid]
        kind = self._kinds[hid]
        if kind == "list":
            return {"t": "list", "items": [self.value(x) for x in list.__iter__(obj)]}
        if kind == "deque":
            return {"t": "deque", "items": [self.value(x) for x in deque.__iter__(obj)]}
        if kind == "set":
            return self._serialise_set(hid, obj)
        if kind == "dict":
            state = {"t": "dict", "entries": [[self.value(k), self.value(v)] for k, v in dict.items(obj)]}
            if type(obj) is not dict:
                state["cls"] = type(obj).__name__
            return state
        return self._serialise_instance(obj)

    def _serialise_set(self, hid, obj):
        """Sets keep the order in which items first appeared (D35); new items are added in sorted key order."""
        items = {}
        for member in set.__iter__(obj):
            value = self.value(member)
            items.setdefault(_sort_key(value), value)
        old_order = self._set_order.get(hid, [])
        order = [key for key in old_order if key in items]
        already = set(order)
        order.extend(sorted(key for key in items if key not in already))
        self._set_order[hid] = order
        return {"t": "set", "items": [items[key] for key in order]}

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
