"""Records one run of user code as a Trace (DESIGN.md sections 3-4; ADR-0002, ADR-0003).

Only raw facts are recorded here: Frames, their locals, Heap objects and stdout.
Grouping and detection happen in TypeScript.

Where the design needed a decision, it is noted inline:
- A `return` Step includes the returning Frame, so its final locals are visible.
- A user generator's `yield` is a `return` Step with the yielded value.
- A `return` event is a normal return only when the opcode at f_lasti is
  RETURN_VALUE, RETURN_CONST or YIELD_VALUE. Anything else is an exception leaving the frame.
- Hidden Frames (lambdas, generator expressions, class bodies) get no local trace at all,
  so their work is part of the calling line.
- Whether an exception is caught is settled after the run: it is uncaught exactly when
  it escapes `<module>`. An uncaught exception that is followed by cleanup Steps (finally
  blocks) is repeated as the final Step.
- The `<module>` return Step is produced after `exec` finishes normally, not from the
  trace callback, because the module frame's return event cannot tell a normal end from an exception.
- Frames live on a shadow stack kept by call/return events, so a Step never walks f_back.
- A suspended Frame's serialised locals are cached and reused. They are re-serialised only when
  the Frame is innermost, is `<module>` (any function may write a global), or its code has cell or
  free variables (a nonlocal write from an inner function can change them while it is suspended).
  Other locals can change only while their own Frame runs. Object contents are still checked on
  every Step through the heap delta.
"""

import dis
import inspect
import sys

from algoviz_tracer.limits import Limits
from algoviz_tracer.sandbox import CapturedStdout
from algoviz_tracer.serialize import HeapTable, visible_items

USER_FILENAME = "<user>"
_HIDDEN_CODE_NAMES = frozenset({"<lambda>", "<genexpr>"})
_NORMAL_EXIT_OPS = frozenset(dis.opmap[name] for name in ("RETURN_VALUE", "RETURN_CONST") if name in dis.opmap)
_YIELD_OP = dis.opmap["YIELD_VALUE"]
_UNSET = object()


def is_shown_code(code):
    """True for user code that appears as a Frame: <module>, functions, methods, generators."""
    if code.co_filename != USER_FILENAME:
        return False
    name = code.co_name
    if name == "<module>":
        return True
    if name in _HIDDEN_CODE_NAMES:
        return False
    # The remaining user code objects are class bodies, which lack CO_OPTIMIZED.
    return bool(code.co_flags & inspect.CO_OPTIMIZED)


def display_name(qualname):
    """Frame func, using the same naming as StaticHints.func: qualname without ".<locals>"."""
    return ".".join(part for part in qualname.split(".") if part != "<locals>")


def _message(exc):
    try:
        return str(exc)
    except Exception:
        return type(exc).__name__


class _FrameRecord:
    __slots__ = (
        "frame",
        "fid",
        "func",
        "local",
        "last_line",
        "is_module",
        "always_fresh",
        "pushed",
        "entry",
        "refs",
    )


class Recorder:
    def __init__(self, limits: Limits | None = None):
        self.limits = limits if limits is not None else Limits()
        self.heap = HeapTable()
        self.stdout = CapturedStdout()
        self.steps = []
        self._records = {}        # id(frame) -> _FrameRecord; keeps the frame alive while registered
        self._stack = []          # shown Frames, outermost first (shadow of the Python call stack)
        self._next_fid = 1
        self._module_fid = None
        self._module_line = 1
        self._user_globals = None
        self._exc_steps = {}      # id(exception) -> (exception, index of its exception Step)
        self._open_line = None    # (fid, line) of the last Step, if it is a line Step that may merge
        self._code_bytes = {}
        self._status = "ok"
        self._error = None

    def run(self, code, compiled, user_globals, hints):
        """Execute compiled user code under the tracer and return the Trace dict."""
        self._user_globals = user_globals
        real_stdout = sys.stdout
        escaped = None
        sys.stdout = self.stdout
        sys.settrace(self._global_trace)
        try:
            exec(compiled, user_globals)
        except BaseException as exc:  # noqa: BLE001 - any escape from user code is a run error
            escaped = exc
        finally:
            sys.settrace(None)
            sys.stdout = real_stdout

        if escaped is None:
            self._finish_normal()
        else:
            self._finish_error(escaped)

        leftover = self.stdout.drain()
        if leftover and self.steps:
            last = self.steps[-1]
            last["stdoutDelta"] = last.get("stdoutDelta", "") + leftover

        trace = {"code": code, "steps": self.steps, "status": self._status, "hints": hints}
        if self._error is not None:
            trace["error"] = self._error
        return trace

    # Tracing

    def _global_trace(self, frame, event, arg):
        if event != "call" or not is_shown_code(frame.f_code):
            return None
        record = self._records.get(id(frame))
        if record is None:
            record = self._register(frame)
        self._push(record)
        return record.local

    def _register(self, frame):
        code = frame.f_code
        record = _FrameRecord()
        record.frame = frame
        record.fid = self._next_fid
        self._next_fid += 1
        record.func = display_name(code.co_qualname)
        record.last_line = frame.f_lineno
        record.is_module = code.co_name == "<module>"
        record.always_fresh = record.is_module or bool(code.co_cellvars or code.co_freevars)
        record.pushed = False
        record.entry = None
        record.refs = ()
        if record.is_module:
            self._module_fid = record.fid

        def local(_frame, event, arg):
            return self._on_local(record, event, arg)

        record.local = local
        self._records[id(frame)] = record
        return record

    def _push(self, record):
        if not record.pushed:
            self._stack.append(record)
            record.pushed = True

    def _pop(self, record):
        stack = self._stack
        if stack and stack[-1] is record:
            stack.pop()
        else:
            for index in range(len(stack) - 1, -1, -1):
                if stack[index] is record:
                    del stack[index]
                    break
        record.pushed = False

    def _on_local(self, record, event, arg):
        self._push(record)
        if event == "line":
            self._on_line(record)
        elif event == "exception":
            self._on_exception(record, arg[1])
        elif event == "return":
            self._on_return(record, arg)
        return record.local

    def _on_line(self, record):
        frame = record.frame
        if frame.f_lineno < 1:  # CPython reports line 0 for an empty module; it is not a real line
            return
        record.last_line = frame.f_lineno
        key = (record.fid, frame.f_lineno)
        self._commit(self._build("line", record), line_key=key)

    def _on_exception(self, record, exc):
        if isinstance(exc, GeneratorExit):  # a suspended generator being closed, not an error
            return
        if id(exc) in self._exc_steps:  # the same raise seen again while unwinding
            return
        step = self._build(
            "exception",
            record,
            exception={"type": type(exc).__name__, "msg": _message(exc), "caught": True},
        )
        self._commit(step)
        self._exc_steps[id(exc)] = (exc, len(self.steps) - 1)

    def _on_return(self, record, value):
        frame = record.frame
        if record.is_module:
            if frame.f_lineno >= 1:
                self._module_line = frame.f_lineno
            self._records.pop(id(frame), None)
            self._pop(record)
            return
        op = self._opcode_at(frame)
        if op == _YIELD_OP:
            self._commit(self._build("return", record, return_value=value))
            self._pop(record)  # a suspended generator stays registered for its next resume
            return
        if op in _NORMAL_EXIT_OPS:
            self._commit(self._build("return", record, return_value=value))
        self._records.pop(id(frame), None)
        self._pop(record)

    def _opcode_at(self, frame):
        code = frame.f_code
        ops = self._code_bytes.get(code)
        if ops is None:
            ops = self._code_bytes[code] = code.co_code
        lasti = frame.f_lasti
        return ops[lasti] if lasti >= 0 else None

    # Building and committing Steps

    def _build(self, event, innermost, return_value=_UNSET, exception=None):
        stack = self._capture_stack(innermost)
        step = {"event": event, "line": innermost.frame.f_lineno, "stack": stack}
        if return_value is not _UNSET:
            step["returnValue"] = self.heap.value(return_value)
        if exception is not None:
            step["exception"] = exception
        step["heapDelta"] = self.heap.flush()
        return step

    def _capture_stack(self, innermost):
        """The shown Frames from the outermost to the innermost, using cached locals where they are still valid."""
        entries = []
        for record in self._stack:
            if record is innermost or record.always_fresh or record.entry is None:
                mark = self.heap.mark()
                record.entry = {
                    "id": record.fid,
                    "func": record.func,
                    "line": record.frame.f_lineno,
                    "locals": {name: self.heap.value(value) for name, value in visible_items(record.frame.f_locals)},
                }
                record.refs = self.heap.refs_since(mark)
            else:
                self.heap.add_refs(record.refs)
            entries.append(record.entry)
        return entries

    def _frame_entry(self, fid, func, line, mapping):
        return {
            "id": fid,
            "func": func,
            "line": line,
            "locals": {name: self.heap.value(value) for name, value in visible_items(mapping)},
        }

    def _commit(self, step, line_key=None):
        """The single place where a Step enters the Trace.

        A line Step on the same line and Frame as the previous Step merges into it: the stack
        is replaced with the latest one, heap changes are merged, and stdout is appended.
        """
        text = self.stdout.drain()
        if line_key is not None and line_key == self._open_line:
            merged = self.steps[-1]
            merged["stack"] = step["stack"]
            merged["heapDelta"].update(step["heapDelta"])
            if text:
                merged["stdoutDelta"] = merged.get("stdoutDelta", "") + text
            return
        if text:
            step["stdoutDelta"] = text
        self.steps.append(step)
        self._open_line = line_key

    def _module_step(self, event, exception=None):
        fid = self._module_fid if self._module_fid is not None else 1
        stack = [self._frame_entry(fid, "<module>", self._module_line, self._user_globals)]
        step = {"event": event, "line": self._module_line, "stack": stack}
        if exception is not None:
            step["exception"] = exception
        else:
            step["returnValue"] = self.heap.value(None)
        step["heapDelta"] = self.heap.flush()
        return step

    def _finish_normal(self):
        self._commit(self._module_step("return"))

    def _finish_error(self, exc):
        exception_info = {"type": type(exc).__name__, "msg": _message(exc), "caught": False}
        known = self._exc_steps.get(id(exc))
        if known is None:
            # Not seen by any traced Frame, so record it at module level.
            self._commit(self._module_step("exception", dict(exception_info)))
            index = len(self.steps) - 1
        else:
            index = known[1]
        exc_step = self.steps[index]
        exc_step["exception"]["caught"] = False
        if index != len(self.steps) - 1:
            # Cleanup Steps (finally blocks) ran after the raise. The uncaught exception must be the final Step.
            self._commit(
                {
                    "event": "exception",
                    "line": exc_step["line"],
                    "stack": exc_step["stack"],
                    "heapDelta": {},
                    "exception": dict(exc_step["exception"]),
                }
            )
        self._status = "error"
        self._error = {"type": exception_info["type"], "msg": exception_info["msg"], "line": exc_step["line"]}
