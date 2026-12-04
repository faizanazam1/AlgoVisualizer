# AlgoVisualizer: Design

Status: design complete, build not started (2026-12-04). Vocabulary follows [GLOSSARY.md](GLOSSARY.md); the decisions behind the architecture are in [docs/adr/](docs/adr/). Decision numbers (D1–D72) refer to the log at the end.

## 1. Project

A browser-based **DSA visualizer for your own code**. The user writes or pastes any Python code (within size limits), runs it once, then steps forwards and backwards through the recorded run. Data structures are drawn the way you'd draw them on a whiteboard: arrays with index Labels, linked lists, trees, tries, stacks/queues, hash maps, heaps, DP tables, grids, plus the call stack and recursion tree. A gallery of ready-made examples is included.

Constraints: $0 budget (static site on Cloudflare Workers Static Assets, free plan), built mostly with Claude Code, tight and résumé-consistent stack.

## 2. v1 scope (D20, D24)

**In v1:** stages 1–4 from §15: tracer, scrubber, safety limits, arrays and the array techniques (two pointers, binary search, sliding window), stack/queue, linked lists, trees (binary, n-ary, trie), call stack + recursion tree, heaps, sorting animation, 1D and 2D DP with read highlights, grid BFS/DFS visited overlay, "View as ▾", `# viz:` magic comments, share links, mobile layout.

**Out of v1:** graph Views and everything graph-related (adjacency drawing, graph layout, D16), "+ Add view" with linked highlighting, the LLM "explain this step" feature (D19), zoom/collapse for large structures, full breakpoints, a stdin box.

## 3. Architecture

- **Record, then replay (D1, ADR-0002).** The code runs once in a Web Worker; the full Trace is recorded. The UI only moves an index through it, so stepping backwards is free.
- **Runtime (D2).** Pyodide (314.x line, Python 3.14) in a Web Worker, from the jsDelivr CDN. Tracing via `sys.settrace` behind a small interface (`sys.monitoring` is a later swap for speed).
- **Python records facts, TypeScript decides (D3, ADR-0003).** The tracer records only raw facts (Frames, locals, Heap objects with identities, static AST hints). Structure grouping, detection, layout and diffs are pure, unit-tested TS functions.
- **Heap-snapshot model (D4).** Frames reference a shared heap by object ID, so aliasing is shown correctly.
- **Delta encoding (D5, D54).** Each Step stores only changed Heap objects and only changed Frames. `TraceStore` rebuilds Step *k* from a snapshot every 100 Steps plus deltas.
- **Stable identity (D6).** The tracer keeps a strong reference to every object it has seen, so CPython can't reuse `id()` values. As a consequence, objects are never freed during a run; "unreachable" is computed in TS from the Frames.
- **User code only (D7).** Only frames with `co_filename == "<user>"` are traced.
- **Where work happens (D39).** The worker sends the Trace in one message, plus a progress message every 1,000 Steps. Structure grouping, detection and layout run once on the main thread after the Trace arrives. Move analysis into the worker only if profiling shows it takes over ~100 ms.

## 4. Trace model

### What a Step is (D22, D30, D31)

- A **Step** is a `line`, `return` or `exception` event in user code. `call` events are not Steps; the callee's first line Step shows the new Frame with its arguments.
- Consecutive line events on the same line in the same Frame merge into one Step, so one-line loops and comprehensions don't produce a Step per iteration.
- **Frames shown:** `<module>` (bottom of the stack), user functions and methods, user generator functions while running, `lru_cache`-wrapped functions (cache hits are invisible). **Hidden:** lambdas, generator expressions, class bodies; their work counts as part of the calling line.
- **Exceptions:** only the first exception event (where it was raised) is kept; unwinding events are dropped. A caught exception is one Step marked "raised X", followed by the Step in the `except` block. An uncaught exception is the final Step.
- **Frames are delta-encoded (D54).** A Step's `stack` lists Frame ids, innermost last. Its `frameDelta` holds only the Frames that are new, or whose `line` or `locals` changed since the previous Step, so a suspended caller that has not changed is not repeated. The tracer's per-Frame locals cache (ticket 02) decides which Frames are re-serialised; the delta is then computed by comparing with the previous Step. `TraceStore` (TypeScript) keeps the latest Frame for each id and rebuilds full stacks from it. Deep recursion stays small: `f(900)` is about 4 MB of JSON, against 64 MB when every Step stored the full stack.

### Values (D29)

Immutable values are always inline, never Heap objects: primitives, tuples, frozensets. Tuples can hold references, so `(dist, node)` works. Ints above 2⁵³ are stored as text and marked `big`; every float is tagged `float` (ticket 08), finite ones carrying their number, so `2.0` is sent and shown as `2.0` (JSON itself would read it as `2`), and `prim` holds only ints, strings, booleans and None; NaN and ±inf are tagged by name; bytes and anything else unsupported (functions, modules, generators) are stored as their `repr`. Objects used as dict keys are references. Self-referencing structures work because references are by ID. Tuple aliasing is not shown (harmless, since tuples can't change).

### Implemented types (ticket 05)

The types are in `src/trace/types.ts` and checked at runtime by `src/trace/validate.ts` (`validateTrace`, which lists every problem with its path). They match what the tracer emits, so read them when in doubt. Two JSON facts the draft below does not show: maps keyed by ids (`frameDelta`, `heapDelta`) arrive with string keys (`"1"`), and `stack` and `ref` ids are numbers. `status` also allows `timeout`, which the worker sets (ticket 07), not the tracer. `Frame.params` (ticket 08) lists the parameter names in signature order (positional, `*args`, keyword-only, `**kwargs`), and is `[]` for `<module>`. It is static for a code object and sent with each Frame, so it appears only where a Frame is sent.

### Draft types (revised; not final)

```ts
type Prim = number | string | boolean | null;

type Value =
  | { k: "prim"; v: Prim; truncated?: number }      // truncated: chars dropped from a long string
  | { k: "big"; v: string }                         // int beyond ±2^53, as decimal text
  | { k: "float"; v: number | "nan" | "inf" | "-inf" }  // every float; finite ones carry their number (ticket 08)
  | { k: "tuple"; items: Value[]; truncated?: number }      // first 200 items kept; truncated: items dropped
  | { k: "frozenset"; items: Value[]; truncated?: number }  // sorted for display; first 200 kept
  | { k: "opaque"; repr: string; truncated?: number }       // bytes, functions, anything unsupported; repr cut at 200 chars
  | { k: "ref"; id: number };

type HeapObj =
  | { t: "list" | "set" | "deque"; items: Value[]; truncated?: number }
  | { t: "dict"; cls?: string; entries: [Value, Value][]; truncated?: number }  // cls: "Counter", "defaultdict", ...
  | { t: "instance"; cls: string; attrs: Record<string, Value> };              // __dict__ or __slots__

// func uses the same naming as StaticHints.func: qualified name with ".<locals>" removed ("<module>", "twoSum", "Solution.twoSum", "outer.inner").
// id is assigned at call time and never reused; a generator keeps its id across resumes.
interface Frame { id: number; func: string; params: string[]; line: number; locals: Record<string, Value>; }

interface Step {
  event: "line" | "return" | "exception";
  line: number;
  stack: number[];                       // Frame ids, innermost last (D54)
  frameDelta: Record<number, Frame>;     // only Frames new or changed since the previous Step (D54)
  heapDelta: Record<number, HeapObj>;    // only changed objects
  returnValue?: Value;
  exception?: { type: string; msg: string; caught: boolean };
  stdoutDelta?: string;
  truncated?: true;                      // some heapDelta objects were dropped by the 500-per-Step cap (section 9)
}

interface Trace {
  code: string;
  steps: Step[];
  status: "ok" | "error" | "step_limit" | "timeout" | "size_limit" | "code_too_large";
  error?: { type: string; msg: string; line: number };   // blocked imports, input(), and limit stops (section 9)
  notice?: { type: "TracingStopped"; line: number };    // tracing switched off before the end (ticket 47, D69)
  hints: StaticHints;
}

// Final (ticket 03). Facts from one AST pass over the user's code, never interpretations (ADR-0003).
// The analyser picks no View and no sample value. It never raises: code that does not parse gets the empty shape.
// func: the enclosing scope's qualified name. "<module>" at top level, "twoSum" for a top-level function,
//   "Solution.twoSum" for a method, "outer.inner" for a nested function. Lambdas and comprehensions belong to
//   the enclosing scope. Decorators and default values belong to the scope that evaluates them (for a method,
//   the class body, so "Solution"). Annotations, type params and `type` aliases are never analysed.
//   Runtime Frame.func (ticket 02) may use other names; TypeScript matches them.
interface StaticHints {
  indexBindings: {
    func: string; index: string; array: string; line: number; kind: "index" | "slice";
    dim?: number;      // only in a chain of 2+ subscripts: grid[r][c] gives r dim 0 and c dim 1
  }[];
  // Deduplicated per (func, index, array, line, kind, dim), first-seen order.
  //   nums[i] binds i; nums[i+1] binds i; nums[lo + (hi-lo)//2] binds lo and hi; arr[i:j] binds i and j, kind "slice".
  //   Constants bind nothing. Self attributes use the dotted name: self.arr[i] has array "self.arr".
  //   Skipped: the array itself (len(s)-1), call targets (min), attributes (self.lo), and the inner array of
  //   nested subscripts (nums[idx[i]] binds i to nums; idx is bound by its own subscript).
  // Every read (Load context) of a named array, with its index or slice bounds (ticket 12). Expressions are trees
  //   { k: "name", id } | { k: "int", v } | { k: "unary", op, operand } | { k: "bin", op, left, right } | { k: "other" };
  //   op is the operator as written ("+", "//", "%", "**" ...). An omitted slice bound is absent; stepped is set for a step.
  //   dim is set in a chain of 2+ subscripts, as above. Deduplicated per fact, first-seen order. Python only records the shape;
  //   TypeScript decides what it evaluates (section 6).
  subscripts: {
    func: string; array: string; line: number; kind: "index" | "slice"; dim?: number;
    index?: IndexExpr; lower?: IndexExpr; upper?: IndexExpr; stepped?: true;
  }[];
  usage: { func: string; var: string; ops: string[] }[];
  // Per (func, var), ops deduplicated in first-seen order. Exact strings:
  //   "heapq.<fn>": container argument of heapq.* calls. heappush, heappop, heapify, heapreplace, heappushpop
  //     take the first argument; nlargest and nsmallest take the second (the first is a count); merge takes every
  //     Name argument. Works for heapq.f(...), `import heapq as hq`, and `from heapq import f [as g]` (also `*`).
  //   "append", "appendleft", "popleft", "extend", "len" (from len(var))
  //   "pop" (no argument, or -1), "pop(0)" (literal 0), "pop(i)" (any other argument: not a stack pop)
  //   "insert(0)" (literal 0 first argument), "insert" (any other)
  //   "read[-k]" (a load of a constant negative subscript, k >= 1: stack[-1] gives "read[-1]")
  //   "subscript" (any other subscript, read or write)
  // Assignments to plain names (ticket 14; D57), one per (func, target, line): the plain names the value uses, in
  //   first-seen order. Call targets, attributes and subscript bases are not names; `a, b = x, y` pairs a with x and
  //   b with y when both sides are equal-length tuples, and other unpacking records nothing. Augmented, annotated and
  //   `:=` assignments count. TypeScript derives Index bindings from these (section 6).
  assignments: { func: string; target: string; line: number; names: string[] }[];
  magic: { var: string; view: string; line: number }[];
  // From `# viz: <var> as <view>` comments, found with tokenize (so they can trail code). Whitespace is tolerant.
  //   view keeps the author's words, with runs of whitespace collapsed ("hash map"). TypeScript validates it.
  entry: { func: string; cls?: string; params: { name: string; hint?: string }[]; line: number }[];
  // Entry candidates in definition order: module-level functions, and public (no leading underscore) methods of
  //   a top-level class Solution. A candidate is excluded if any other unit calls it. A unit is a module-level
  //   function, a Solution-style method, or "<module>". A call from a candidate's own body does not count, so a
  //   recursive function is still an entry. self.helper() counts as a call to helper. `self` and `cls` are not
  //   listed. hint is the annotation's source text (e.g. "List[int]"), present only when annotated.
  anyFunctionCalled: boolean;
  // True if any call in the code, including top-level and recursive calls, targets a defined function or method
  //   (def, async def, or a name assigned a lambda). Matching by method name only over-approximates, which only
  //   hides the Call stub (D32). Calling a class to create an instance does not count.
}
```

## 5. Structures, Cards and Labels

- **One Card per Structure (D21, ADR-0001).** A Structure is a group of connected Heap objects drawn as one drawing. Variables are **Labels** pointing into it, not Cards of their own. `head` and `curr` in one list → one Card, two Labels. `a = b = []` → one Card, both names in the header. Structures that share any node merge (LeetCode 160 → one Card, both heads labelled).
- **Worked out over the whole Trace (D25).** Membership is the connected group across the union of all links ever seen; the View is detected from the Structure's whole lifetime. A Structure never changes View partway through. A linked-list reversal stays one Card; `dp = []` is an empty grid from its first Step; merging two sorted lists is one Card with two chains that link up. Rebinding a variable to a new object moves its Label to another Structure.
- **Nesting (D28).** Containers of containers form one Structure, drawn inline up to 2 levels deep (e.g. `defaultdict(list)` → hash map with mini arrays in its value cells); deeper levels collapse to text. A container holding **nodes** is its own Structure: its items are drawn as **Chips** showing the node's value, and hovering (tapping, on mobile) a Chip highlights the node on its own Card. No arrows between Cards. Node values that are collections are drawn inline as compact text.
- **Indexed strings (D46).** A string with an Index binding gets a Card in the array View (one character per cell), keyed by its variable because strings have no stable identity. `s = s[1:]` updates it in place. Strings without an Index binding stay in the Value strip.
- **What gets a Card (D13, refined by D21).** Structures and indexed strings get Cards. Plain values (`count = 3`) go in the **Value strip**. Bound indexes are shown only as Labels, not in the strip (D37). Functions, classes, modules, built-in helpers and dunder names are hidden (D32). Users can pin or hide Cards.
- **Naming and identity (D38, supersedes the keying in D9).** A Card's title lists every variable in the Selected Frame that points at the Structure's root(s). Its **identity key** is the (function, variable) of the first Label that ever pointed at the root; View choices, pin/hide state and share links use this key, so it stays the same across re-runs. A temporary like `f(build_tree([...]))` gets its key from the receiving parameter.
- **Selected Frame (D27).** Only the Selected Frame's Labels are drawn: the innermost Frame by default; clicking a Frame in the call stack selects it; hovering a Frame previews its Labels faded.

## 6. Detection

### Signals (D8)

- **Static AST pass** (Python `ast`, once): subscripts tying index variables to arrays (`nums[i]`, `grid[r][c]`, `s[r]`); lists passed to `heapq.*`; `append`/`pop()`-only usage vs `popleft`/`pop(0)`/`insert(0, …)`; DP-style reads like `dp[i-1][j]`; `# viz:` comments.
- **Runtime shape rules** over the Structure's lifetime.
- **Name hints** as a fallback only.

### Priority and Candidates (D9, D34)

Priority: **`# viz:` comment > static usage evidence > runtime shape > name hints > default**. Detection returns a ranked list of **Candidates**; a View is a valid Candidate only if its shape check passes at every Step of the Structure's lifetime. The Card shows the top Candidate; **"View as ▾"** lists only valid Candidates. Choices are remembered per identity key (D38) across Steps and re-runs, and saved in share links.

### Lists (D34)

1. **Heap:** passed to `heappush`, `heappop`, `heapify`, `heappushpop` or `heapreplace`. `heapq.merge`, `nlargest` and `nsmallest` take any iterable, so they do not make a heap (D34).
2. **Queue:** `pop(0)`, `popleft` or `insert(0, …)`; a `deque` is a queue by default.
3. **Stack:** only `append` and `pop()`, plus constant negative reads like `stack[-1]` (keeps monotonic stacks as stacks).
4. **Grid:** a list of ≥2 lists of primitives; ragged rows allowed (Pascal's triangle).
5. **Array with tuple cells:** a list of same-length tuples of primitives (intervals); grid offered as an alternative.
6. **Name hints:** `stack`/`stk`/`st`, `queue`/`q`, `heap`/`pq`.
7. **Default:** array (an always-empty list is an empty array).

### Dicts and sets (D35)

- Dicts (including `Counter`, `defaultdict`) default to the hash-map View. If every key is a pair of ints (`memo[(i, j)]`), grid is offered as a Candidate; if every key is a single int, array is offered.
- Sets show items in the order they first appeared in the Trace: new items are appended, removed items disappear, nothing reorders.
- A set of `(r, c)` pairs that index a grid becomes the **visited overlay** on that grid (D17, D24). A set of nodes is drawn as Chips.

### Objects (D36)

- **Attribute names first:** `next` → singly linked list; `next` + `prev` → doubly linked list; `random` → extra curved arrows; `left`/`right` → binary tree; `children` list → n-ary tree; `children` dict → trie with keys as edge labels; `parent` → ignored for layout, shown on hover.
- **Structural fallback:** one attribute of the instance's own class → linked list; two → binary tree (definition order).
- **Cycles:** a linked list with a cycle is drawn with an arrow back. A "tree" with a cycle falls back to the record View.
- **Everything else** (dataclasses, `__slots__` classes, a `Graph` or `LRUCache` class): **record View**, a table of attributes; attributes pointing at nodes become Chips, containers are drawn inline.

### Graphs (ticket 44, D68)

A tested rule in `src/structures/graph.ts`, not yet a detector: no Candidate, Card or View exists until the graph drawing ticket registers it. Three shapes, each checked at every Step of the Structure's lifetime (D25):

- **Adjacency dict.** A dict (not `Counter`) whose values are lists, sets or deques of neighbours, or dicts keyed by neighbours (weighted). A neighbour is an int or a str (not bool or float), or a tuple whose first item is one. It needs a link: at some Step a neighbour equals a key. So `defaultdict(list)` grouping anagrams is not a graph.
- **Adjacency list.** A list of lists, sets or deques of ints (or tuples led by an int), each a valid index of the outer list at that Step, with some inner container non-empty at some Step.
- **Node graph.** User-class nodes (with the containers they own) that either hold instances in a `neighbors`, `neighbours`, `adj`, `adjacent` or `edges` attribute, or link to their own class where the tree shape fails at some Step by a shared child, a second parent or a cycle. A Structure that is a linked list at every Step is not one.

Tiers: an adjacency dict or list is at the name tier when a Label is `graph`, `adj`, `adj_list`, `adjacency`, `g`, `neighbors`, `neighbours` or `edges`, and at the fallback tier otherwise, so the hash map and the grid (runtime tier, D59) stay the defaults. A node graph is at the runtime tier, after the tree and linked list Views where those hold and before the record. Not caught: edge lists, sets of pairs (the overlay), a `Graph` class holding its adjacency dict as an attribute (D65), 0/1 matrices read as matrices.

### Index Labels (D37)

- The AST pass records Index bindings per function; at runtime the array variable is resolved through the Selected Frame's locals, so a helper's `arr` that aliases the caller's `nums` puts the Label on the right Card. An index used on several arrays gets a Label on each.
- `i == len(arr)` → a **ghost cell** just past the end. Further out of range → Label at the edge with an "→ 12" marker. Negative index → drawn at the real cell, labelled `i=-1`.
- `arr[i:j]` → a band over cells i…j−1, only on Steps where that line runs.
- `grid[r][c]` → `r` labels the row on the left, `c` labels the column on top, the cell is outlined.
- **Derived bindings (D57).** An index computed from other names labels those names too, on the same array in the same function: `mid = (lo + hi) // 2` with `nums[mid]` makes `lo` and `hi` Labels on `nums`, and `k = lo` with `nums[k]` makes `lo` one. Applied transitively to a fixed point, using the assignment facts (section 4); a derived binding keeps the dimension and kind of its source and takes the line of the assignment. The derivation is TypeScript (`src/structures/indexBindings.ts`); a name that is not an int is never drawn, as before.

### Read highlights (D18, extended by D37)

On the current line, find subscripts of every array/grid Card's variable and evaluate their indexes from current locals. Only plain arithmetic on names is allowed (`Name`, `Constant`, `+ - * // %`), so user code never runs twice. Written cells and read cells are distinguished by outline style, not colour alone. Memoized DP shows through the recursion tree; cache hits appear as calls that return immediately (with `lru_cache`, possibly as no call at all).

## 7. Views (D10, updated)

array (also for indexed strings), stack (vertical), queue (horizontal), hash map, grid (DP table = grid + read/write highlights; visited overlay), linked list (singly, doubly, `random` arrows, cycles), binary tree, n-ary tree, trie, heap (array + mirrored tree), record, raw-value fallback. Plus the call stack panel and the recursion tree. **Graph View: not in v1.** Its detection rule exists (§6, ticket 44); the drawing is a later ticket.

Layout: trees are hand-written (binary: x = in-order position, y = depth; n-ary/trie: leaf order); recomputed per Step, nodes animate by heap ID (D16, tree part).

## 8. Running code

- **Any Python is allowed (D11).** Built-in `ListNode`, `TreeNode`, `build_tree([1, None, 2])`, `build_list([...])`; a user class of the same name replaces the built-in. `ast.parse` runs first, so syntax errors show in the editor with a line number. Allowed imports: common stdlib (`collections`, `heapq`, `math`, `functools`, `itertools`, `bisect`, plus `__future__`, `typing` and `dataclasses`); no package installs. Imports of `js`, `pyodide` and `micropip` are blocked (D49).
- **Call stub (D11, D23).** If no code ever calls a defined function (D32), the app offers a Call stub, inserted as real editable code:
  - **Entry function** from a static call graph: for `class Solution`, the public method no other method calls; outside a class, any defined function no other defined function calls. Several → dropdown, first defined as default.
  - **Arguments:** the first matching type hint wins, then the parameter name, otherwise the placeholder `___`, which is highlighted and blocks Run ("Fill in the highlighted arguments"). Hint text is normalised first: `typing.` prefixes and whitespace removed. Hint table (ticket 10, D23):

    | Type hint (any spelling in the row) | Sample |
    |---|---|
    | `List[int]`, `list[int]` | `[2, 7, 11, 15]` |
    | `int` | `9` |
    | `str` | `"abcabcbb"` |
    | `float` | `2.5` |
    | `bool` | `True` |
    | `List[str]`, `list[str]` | `["eat", "tea", "tan"]` |
    | `List[List[int]]`, `list[list[int]]` | `[[1, 2, 3], [4, 5, 6], [7, 8, 9]]` |
    | `List[List[str]]`, `list[list[str]]` | `[["1", "1", "0"], ["1", "1", "0"], ["0", "0", "1"]]` |
    | `Optional[ListNode]`, `ListNode \| None`, `ListNode` | `build_list([1, 2, 3, 4])` |
    | `Optional[TreeNode]`, `TreeNode \| None`, `TreeNode` | `build_tree([3, 9, 20, None, None, 15, 7])` |

    Name fallbacks, used only when no hint matches: `nums` → `[2, 7, 11, 15]`, `target` → `9`, `head` → `build_list([1, 2, 3, 4])`, `root` → `build_tree([3, 9, 20, None, None, 15, 7])`, `grid` → `[[1, 2, 3], [4, 5, 6], [7, 8, 9]]`, `s` → `"abcabcbb"`, `k` → `2`.
  - **Stub text:** `print(f(args))` for a function, `print(Solution().method(args))` for a Solution method, after a blank line at the end of the code. Pure TypeScript in `src/app/callStub.ts`. The notice ("None of your functions were called.", with **Insert call** and, for several candidates, a dropdown defaulting to the first defined) is offered only for a run whose code is unchanged and in which no user-defined function ran (D56). Placeholders are `___` anywhere in the code: each is highlighted, and Run stays disabled while any remains ("Fill in the highlighted arguments").
- **Top-level code (D32)** isn't special: `<module>` is the bottom Frame and its globals are shown like locals, minus the filtered names.
- **C-implemented calls are one Step (D12).** `sorted()`, `list.sort()`, `bisect.*`, `heapq.*` show only before/after; sorting animation only works for hand-written sorts. The UI and examples say so.
- **`input()` (D33)** is a hard error: "input() isn't supported here: put your values in the code."

## 9. Safety limits (D14, D40)

> ⚠ **Flagged risk:** these limits are deliberately generous. They stay as they are, but every one must be covered by the limits test suite (§13), and the first build sessions must check the recursion limit and the timeout against real Pyodide in the browser.

| Limit | Value | Behaviour when hit |
|---|---|---|
| Code size | 300 lines / 15,000 characters | Run blocked before parsing: status `code_too_large`, no Steps, `error` names the limit |
| Steps (after same-line merging) | 20,000 | Tracer raises `StepLimit`; partial Trace kept, status `step_limit` |
| Wall clock | 5 s | Watchdog calls `worker.terminate()` and restarts the worker in the background ("Restarting Python…"); status `timeout` (ADR-0004) |
| Items per collection | 200 | First 200 kept; `truncated: N` (items dropped) on the HeapObj or Value |
| Heap objects per Step | 500 | Excess dropped, Step marked `truncated: true` |
| String length | 200 characters | First 200 kept; `truncated: N` (characters dropped) on the Value |
| Exception message | 200 characters | `error.msg` and a Step's `exception.msg` keep the first 200; `truncated: N` (characters dropped); the banner shows the cut text with `…+N` (ticket 35) |
| Value nesting depth | 100 levels | A tuple or frozenset nested deeper is cut to `{k: "opaque", repr: "…"}` at that level; the Step is recorded and the run keeps its own status. Lists nest as Heap refs, so they are not cut (ticket 36) |
| Trace size | 20 MB | Status `size_limit`, partial Trace kept |
| Recursion | 1,000 shown Frames, `<module>` included | Normal `RecursionError` exception Step at the deepest Frame |
| stdout | 50 KB | First 50 KB (UTF-8) kept, then `"\n[output truncated]"` once; the rest is dropped |

How the limits are enforced (ticket 04). All values come from one frozen `Limits` object (`tracer/algoviz_tracer/limits.py`), passed to `run()`, so tests can lower them.

- **Code size** is checked before `ast.parse`. The message names the limit: "Code is 301 lines; the limit is 300."
- **Step cap** counts Steps after same-line merging. The Step that would be number 20,001 is not recorded; the Trace keeps the first 20,000 and `error.type` is `StepLimit`.
- **Trace size** is a running total of the JSON of each Step (plus its trailing comma), the code and the hints. A Step that would take the total past 20 MB is not recorded. The `status` and `error` fields add a few hundred bytes on top.
- **Heap objects per Step.** Objects past the cap are left out and not marked as sent, so a later Step carries them if they are still reachable and changed. Collections are walked only up to 200 items, so objects inside items past the cap are never sent.
- **Recursion.** The cap counts shown Frames on the Recorder's shadow stack (`<module>` included). The call that would exceed it records a `RecursionError` Step at the caller, then raises it, because raising from a trace function turns tracing off. The interpreter's own limit is set above the user limit with headroom for the tracer's callbacks, and restored after the run. If user code catches that `RecursionError`, tracing has already stopped: the run ends `ok` with the caught exception Step (`caught: true`) as its last recorded Step, and the Trace carries `notice: { type: "TracingStopped", line }` naming the last recorded line, shown as a warning banner (ticket 47, D69). The same notice covers a `RecursionError` raised in hidden Frames (lambdas) and caught: the interpreter's limit is reached inside the tracer's callback, which also switches tracing off. Recording stops for good when the Step cap or the size cap is hit, even if user code catches `StepLimit` or `TraceSizeLimit` (both are `BaseException`s, so `except Exception` cannot catch them); the status is the limit either way.
- **Limit stops** carry `error: { type: "StepLimit" | "TraceSizeLimit", msg, line }` so the banner can say why the run stopped.

No warm spare worker (it would double memory use). Pyodide's interrupt buffer is not used (ADR-0004).

## 10. UI

- **Layout (D26).** Desktop: editor on the left; on the right the Value strip on top, then the canvas, with the call stack panel alongside. Cards flow vertically in order of first appearance, so new Cards always land at the end. A Card whose Structure becomes unreachable stays in place, greyed out. Each Card is sized to its largest state over the Trace, up to a maximum, then scrolls inside; Cards never resize while scrubbing. No dragging.
- **Controls (D22, D41).** Step ±1, step over (next Step at the same or shallower depth), step out (next Step at a shallower depth), and the reverse of each. Play/pause at 0.5×–4×. "◀ ▶ change" buttons on each Card header jump to the previous/next Step where that Structure changed. Clicking a gutter line number plays forward to that line. Keyboard: ←/→ step, Shift+←/→ step over, Space play/pause.
- **Editing after a run (D42).** The Trace stays scrubbable but is marked stale ("Code changed. Run again"); the editor stops highlighting the current line. Re-running keeps View choices whose identity keys still exist.
- **Large structures (D43).** No zoom or collapse; serializer caps and scrolling inside Cards handle size; the gallery and README recommend small inputs.
- **Platform (D45).** Dark mode follows the system (Tailwind `dark:`). Controls are keyboard-reachable and labelled; colour is never the only signal.
- **Mobile (D45).** Full app (edit, run, step) in a single column below 768 px (§18, ticket 28): collapsible editor, Value strip, full-width Cards, fixed bottom bar with scrubber and step buttons. Tap replaces hover (Chips, Frames, Labels); swipe left/right steps. Pyodide loading progress matters even more on phones.
- **Animation (D15, D44).** CSS transitions on elements keyed by heap object ID (add Motion only if exit animations become painful). 250 ms; during play, 80% of the Step interval. A new Step requested mid-animation jumps to the end state; dragging the scrubber doesn't animate. Array cells (ints aren't Heap objects): when an array's contents between two Steps are a rearrangement of the same values, cells are matched by value (nearest position for duplicates) and slide; otherwise they update in place. Cells already holding their final value from the end of the Trace, and never changing again, are shaded "sorted".
- **Loading.** Start loading Pyodide on page open, show progress, let the user type meanwhile.

## 11. Share links (D49)

Code, View choices (identity keys), pin/hide state and current Step, compressed with `lz-string` into the URL hash. Opening a link runs the code automatically and lands on the saved Step. A warning appears above ~8k characters, since some chat apps cut long links off. Blocking `js`/`pyodide`/`micropip` imports is hygiene, not a sandbox; the site has no accounts or secrets, so the worst case equals visiting any web page.

## 12. Stack (D15)

React, TypeScript, Vite, Tailwind, Vitest; pytest for the tracer (runs on plain CPython 3.14); Pyodide; CodeMirror 6; `lz-string`; Playwright (dev only). State: `useReducer` + Context (the Trace never changes once recorded).

**Hosting (D53).** Cloudflare Workers with Static Assets on the free plan, set up per Cloudflare's React + Vite Workers guide (Cloudflare Vite plugin, `wrangler.jsonc`, `wrangler` as a dev dependency). The app is a client-only SPA: the Worker serves the built files and runs no server code. Cloudflare Pages is not used (Cloudflare steers new projects to Workers Static Assets). Deployment is gated on tests: GitHub Actions runs the test suites, then deploys with `wrangler deploy`, using a Cloudflare API token and account ID stored as repository secrets. Response headers can be set with a `_headers` file, but none are needed in v1 (ADR-0004).

## 13. Testing (D48)

- **pytest (CPython 3.14)** for the tracer: serialization, Frame filtering, same-line merging, exception Steps, serializer caps, static hints.
- **Golden Traces.** A script saves the tracer's output for every gallery program as JSON fixtures. Implemented in ticket 05: programs are `fixtures/programs/<name>.py`, Traces are `fixtures/traces/<name>.json`, regenerated by `npm run fixtures` (`tracer/scripts/make_fixtures.py`, stdlib only, which also deletes JSON with no program). A program may lower limits with a first-line `# fixture-limits: max_steps=50` comment. CI regenerates the fixtures and fails on any diff or new file. `src/trace/fixtures.test.ts` validates every fixture and checks the starter fixtures' expected behaviour. Vitest tests for Structure grouping, detection, layout and the cell-matching diff read these fixtures, so TS tests never need Pyodide. Fixture changes are reviewed as diffs.
- **Vitest** for all pure TS functions.
- **Playwright:**
  - Smoke tests: load, run a gallery example, step, check the DOM.
  - Parity: run one gallery program in real Pyodide and compare to its CPython fixture.
  - **Limits suite:** one program just over each limit, checking status, truncation marker and UI banner: 20,001 Steps; `while True:` / `pass` on two lines (Step cap) and on one line (timeout, D55); `sum(range(10**12))`; recursion depth 1,001; a 201-item list; a >20 MB Trace; a >50 KB print; 301 lines.
- **CI:** GitHub Actions runs pytest, Vitest and Playwright on every push; on the main branch, if all pass, it deploys to Cloudflare with `wrangler deploy` (D53).

## 14. Gallery (D47)

Each program doubles as a test asserting the expected Structures, Views and Labels at chosen Steps.

1. Two Sum II (two pointers)
2. Binary search (`hi = len`, ghost cell)
3. Longest substring without repeating characters (indexed string + hash map)
4. Valid parentheses (stack)
5. Daily temperatures (monotonic stack)
6. Reverse linked list
7. Merge two sorted lists
8. Linked list cycle
9. Max depth of binary tree, recursive (call stack + recursion tree)
10. Level-order BFS (queue of Chips)
11. Implement trie
12. Kth largest element with `heapq`
13. Hand-written insertion sort (sliding cells, sorted region)
14. Climbing stairs (1D DP) and longest common subsequence (2D DP with read highlights)
15. Number of islands (visited overlay)

16. Fibonacci with `lru_cache` (recursion tree without cache hits; ticket 49).

Stretch, not added: an LRU cache. It would be drawn as one record Card with its nodes inside (ticket 40), not as a doubly linked list next to a record (ticket 49).

## 15. Stages and build process

| Stage | Topics | Visual extras |
|---|---|---|
| 1. Core | Tracer, `TraceStore`, worker + watchdog, scrubber and controls, Value strip, safety limits + limits suite | — |
| 2. Array family | Arrays, indexed strings, two pointers, binary search, sliding window, stack/queue, hash map, sets | Index Labels, ghost cell, slice bands, read highlights |
| 3. Pointer structures | Linked lists → binary/n-ary trees, tries → call stack + recursion tree | Labels on nodes, Chips, reversal animation, active recursion path |
| 4. Built on the above | Heaps, sorting animation, DP 1D → 2D, grid visited overlay | Value-matched cell sliding, sorted region, read/write highlights |
| 5. Graphs | **Not in v1** | — |

- One vertical slice per Claude Code session, ending with all tests passing (D52). Stage 1 is three sessions: (1) tracer, pytest, golden fixtures script; (2) worker, `TraceStore`, limits suite; (3) scrubber UI and Value strip.
- The user personally reviews the trace format and detection rules.
- README during development holds only setup, commands and status; the full README (hero GIF of a list reversal, GIFs of binary search / recursion tree / 2D DP, the "Isn't this just Python Tutor?" pitch, architecture diagram, design decisions linking the ADRs, limitations) is written at first ship (D50).
- The name stays "AlgoVisualizer" (D51).
- Rough estimate (a guess): ~4–6 weeks part-time for v1, plus 2–4 days for mobile.

## 16. Known risks

1. Scope creep: stage 4 (especially 2D DP) and mobile are in v1.
2. Wrong detections: mitigated by Candidates, "View as ▾" and `# viz:` (D9, D34).
3. Pyodide load time: multi-MB; worse on phones.
4. Trace size and settrace slowdown; the generous limits (§9, flagged).
5. Layout stability: mitigated by D25 and D26.
6. "Isn't this just Python Tutor?": whiteboard-style Structures, index Labels from static analysis, LeetCode-aware Call stubs, recursion trees, smooth transitions.
7. CPython vs Pyodide differences in tracing: covered by the parity test.

## 17. Decision log

- D1: Record, then replay — backwards is free because nothing runs in reverse.
- D2: Pyodide 314.x (Python 3.14) in a Web Worker from jsDelivr; `sys.settrace` behind a small interface.
- D3: Python records facts, TypeScript decides — interpretation is pure, testable TS.
- D4: Heap-snapshot trace model — aliasing is shown correctly.
- D5: Delta encoding with snapshots every ~100 Steps.
- D6: Keep strong references to every seen object — stable identity, no "teleporting".
- D7: Trace user code only (`co_filename == "<user>"`).
- D8: Detection = static AST pass + runtime shape rules + name-hint fallback.
- D9: Detection returns ranked Candidates; "View as ▾"; `# viz:` comments. (Keying superseded by D38; "+ Add view" out of v1 per D24.)
- D10: View set (updated in §7; graph out of v1).
- D11: Any Python allowed; built-in node helpers; Call stub; `ast.parse` first; stdlib-only imports.
- D12: C-implemented library calls are one Step.
- D13: Cards for interesting things, Value strip for plain values, pin/hide (refined by D21).
- D14: Layered safety limits; watchdog instead of the interrupt buffer.
- D15: Stack: React, TS, Vite, Tailwind, Vitest, pytest, Pyodide, CodeMirror 6, CSS transitions, hand-written layouts, `useReducer` + Context. (Hosting changed from GitHub Pages to Cloudflare by D53.)
- D16: Graph layout computed once over the whole Trace (deferred with graphs); tree layout per Step.
- D17: Grid BFS/DFS shown as a grid with coloured cells.
- D18: Read highlights with a plain-arithmetic evaluator (extended to all arrays/grids by D37).
- D19: LLM feature later, bring-your-own-key (out of v1).
- D20: v1 = everything except graphs and the LLM feature.
- D21: One Card per Structure; variables are Labels; shared nodes merge Structures (ADR-0001).
- D22: A Step is a line, return or exception event; no call Steps; step ±1, over, out, each in both directions.
- D23: Call stub: Entry function from a static call graph; arguments from type hints, then names, then a blocking placeholder; inserted as editable code.
- D24: Grid visited overlay and `# viz:` in v1; "+ Add view" out.
- D25: Structure membership and View worked out over the whole Trace; never change partway.
- D26: Cards flow in order of first appearance; unreachable ones greyed in place; sized to their largest state, then scroll; no dragging.
- D27: Only the Selected Frame's Labels are drawn.
- D28: Containers of containers are one Structure, inline to depth 2; containers of nodes get their own Card with Chips.
- D29: Immutables inline; big ints, NaN/inf tagged; bytes as repr.
- D30: Shown/hidden Frames as in §4; same-line events merge into one Step.
- D31: Exceptions: final Step if uncaught; one marked Step if caught; unwinding dropped.
- D32: Top-level code not special; globals filtered; Call stub whenever no defined function is called.
- D33: `input()` is a hard error.
- D34: Signal priority and list rules (§6).
- D35: Dict and set rules; sets keep first-appearance order.
- D36: Object rules by attribute names, then structure; record View fallback.
- D37: Index Labels via Index bindings and the Selected Frame; ghost cell, edge marker, negative indexes, slice bands, grid row/column Labels; read highlights on every array/grid.
- D38: Card title from the Selected Frame's variables; identity key = first Label's (function, variable).
- D39: Trace sent in one message with progress; analysis on the main thread unless >100 ms.
- D40: Limits as in §9; ⚠ flagged as generous, covered by a dedicated test suite; no spare worker.
- D41: Play with speeds, per-Card change jumps, run to line, keyboard shortcuts; no full breakpoints.
- D42: Edits after a run mark the Trace stale; re-runs keep View choices.
- D43: No zoom or collapse in v1.
- D44: Animation timing, value-matched cell sliding, "sorted" region.
- D45: Dark mode follows the system; keyboard-reachable labelled controls; colour never the only signal; full app on mobile in a single-column layout, tap replaces hover, swipe steps.
- D46: Indexed strings get array-View Cards keyed by variable.
- D47: 15-program gallery, each also a test.
- D48: pytest + golden fixtures + Vitest + Playwright (smoke, parity, limits suite); CI on GitHub Actions.
- D49: Share links in the URL hash with lz-string; auto-run; `js`/`pyodide`/`micropip` imports blocked.
- D50: Minimal README during development; full README at first ship.
- D51: Name stays "AlgoVisualizer".
- D52: One vertical slice per session; stage 1 split into three sessions.
- D53: Host on Cloudflare Workers Static Assets (free plan) instead of GitHub Pages; GitHub Actions deploys with `wrangler deploy` only after all tests pass. The watchdog-only approach from D14 stays, now by choice rather than necessity (ADR-0004).
- D54: Frames are delta-encoded like Heap objects: each Step lists its stack's Frame ids and carries only new or changed Frames; `TraceStore` rebuilds full stacks (ticket 29).
- D55: A one-line endless loop (`while True: pass`) is stopped by the 5 s watchdog (status `timeout`), not the Step cap: same-line merging folds it into one Step, so a partial Trace would show nothing more. No extra limit is added (ticket 07).
- D56: The Call stub is offered when no user-defined function ran during the run (a runtime fact from the Trace's Frames, `TraceStore.userFunctionCalled`), not from the static `anyFunctionCalled` hint, which counts calls inside bodies that never run (ticket 10).
- D57: Derived Index bindings. When a function assigns a plain name from an expression and that name indexes an array, every other plain name in the expression becomes an Index binding for the same array in the same function, applied to a fixed point (section 6). The tracer records the assignments (`StaticHints.assignments`); the rule is TypeScript (ticket 14).
- D58: Grids. A list of ≥2 lists of primitives (ragged rows allowed), a list of same-length tuples of primitives, or a dict whose keys are all (row, column) pairs of non-negative ints is drawn as a grid; an empty list is an empty grid from its first Step (tickets 21, `src/structures/grid.ts`). A dict grid is capped at `GRID_MAX_CELLS` = 10,000 cells. A grid Structure is fitted on its members at each Step, so rows not yet linked to the outer list still count (D25).
- D59: Grid and array Candidates. A list of lists is a grid at the runtime tier, or the static tier when its index bindings are two-dimensional. A list of same-length tuples is an array with tuple cells, with a grid offered as its alternative at the default tier. A dict whose keys are all (row, column) pairs offers a grid at the fallback tier; a dict whose keys are all non-negative ints offers an array at the fallback tier, with cell i holding key i. The hash map stays the default for both (ticket 21).
- D60: Visited overlay. A set, queue or stack whose items are all int pairs is drawn on a grid Card only when every pair is inside that grid at every Step (the bounds must match; index bindings are not used for this). Visited cells get a diagonal pattern; queued cells get a dotted border and their place in the queue. The overlay control sits under the grid Card and offers "View as" for the set's own Card (ticket 22).
- D61: Selected Frame and Frame preview (ticket 18). The Selected Frame is chosen by Frame id, which a Frame keeps for its whole call. It is the innermost Frame unless the user picks one in the call stack or the recursion tree, and while the chosen Frame is off the stack the innermost is selected instead (the choice is kept). Titles, the Value strip and every Label follow it; Structures, Views, greying and change Steps do not (D25, ADR-0001). Hovering a call stack row previews that Frame's Labels faded, and changes nothing else. A new run clears the choice and the preview. Choosing a Frame does not pause playback.
- D62: Recursion tree (ticket 18; `src/structures/recursionTree.ts`). A call is a user Frame: one per Frame id, from its first Step, with its parent (the call below it on the stack), its arguments (its locals at that Step) and, once it has returned, its return value. A call is active while on the stack, returned from its return Step on, and raised when an exception unwound it. A cache hit under `lru_cache` is never a Frame, so it is no call. The drawing has a budget of 60 calls: the top-level calls are always drawn and the active path is always open; other calls with calls below them are opened shallowest first while the drawing fits the budget, and a call that does not fit stays closed with a "+N calls" control that the user opens or closes (the `callToggles` state). A tree within the budget is drawn whole. A constructor call (`__init__`, which the tracer names `Class.__init__`) is not a call at all: it gets no node and is not counted, and a call made inside it attaches to the nearest shown call below the constructor on the stack (the call that built the object), or is a root when there is none.
- D63: `# viz:` comments force a View (ticket 23): the words live in magic.ts, forced Views rank first in comment order and must hold at every Step, else they are ignored with a Card warning; unknown names are noted, not failed.
- D64: a `# viz:` comment applies only in its enclosing function (the tracer records `func` on the magic fact, null at module level or in a class body); a module-level comment applies to the whole run (ticket 37).
- D65: Views, Cards, Labels and `# viz:` comments follow local names only. A container reached through an attribute is part of its instance's Structure (D36, ADR-0001) and drawn in the record table, so attribute usage (`self.stack.append`) chooses no View; the tracer still records it as a dotted usage fact (ticket 39).
- D66: a `for` target over `range(lo, hi[, step])` derives an Index binding from the names in `lo` only; the upper bound is a length (ticket 42, extends D57).
- D67: The heap walk still checks every reachable Heap object at every Step (CPython gives Python code no notice of writes to lists, dicts, sets or attributes, so a walk of changed objects only is not possible). An object whose type, length and item objects are the same as at its last full serialisation reuses that serialisation and its child ids; sets, `__slots__` classes and objects holding an opaque Value are always serialised in full. Traces are byte-identical (ticket 46).
- D68: Graph detection rule (§6): adjacency dicts, adjacency lists and node graphs, with the tiers there. Built as a tested rule only; the graph drawing ticket makes it a detector. "+ Add view" (ticket 43) waits for that drawing (ticket 44).
- D69: When tracing is switched off before the code finishes (a caught `RecursionError`), the Trace carries `notice: { type: "TracingStopped", line }` and the UI shows a warning banner; `status` and `error` keep their meaning (ticket 47).
- D70: The Value strip names the Selected Frame's variables that refer to Heap objects, "On the canvas: …" and "On hidden Cards: …", instead of counting them (ticket 48).
- D71: A visited overlay goes on the first grid Structure that holds every pair at every Step; with two same-size grids that is the one that appeared first. Kept and pinned; `# viz:` or "View as" corrects a wrong guess (ticket 50).
- D72: Gallery entry 16 is `lru_cache` Fibonacci; the LRU cache stretch entry is not added (ticket 49).

## 18. Open items

- **Limits checked in real Pyodide (ticket 07): all hold; no limit changed.** Pyodide 314.0.8 (Python 3.14.2) in Chromium, the default `Limits`, measured once in the Playwright sandbox, so the CDN download time is not included. Recursion 1,001 gives a `RecursionError` Step (1,002 Steps, 182 ms), and depth 990 succeeds (1,985 Steps, 340 ms), with no wasm stack overflow. A two-line endless loop reaches the 20,000-Step cap in 279 ms (2.4 MB of JSON). A 200-item list of 200-character strings rewritten each Step reaches `size_limit` after 6,813 Steps in 1.6 s (19,995,943 characters). Printing 60 KB keeps 50 KB and one marker (122 Steps, 5 ms). `sum(range(10**12))` reports `timeout` at 5.0 s; the status goes restarting then ready and a new run works. Pyodide is ready 2.1 s after page load.
- **One-line `while True: pass`: decided (D55).** It ends in `timeout` from the watchdog; the two-line form hits the Step cap. Both are in the limits suite.
- Pyodide load progress is reported by stage (`loading-pyodide`, `loading-tracer`, `ready`), not by bytes: the `loadPyodide` API has no byte progress.
- Ticket 04 open items: exception messages and `error.msg` are not capped (only the Trace size bounds them); set members whose capped Values are equal share one entry (they differ only past 200 characters); a trace-callback failure inside deeply nested tuple serialisation could still raise `RecursionError` untraced; the recursion check counts shown Frames, so recursion through hidden lambdas or generator expressions is bounded only by the interpreter limit.
- Confirm empirically which line events Python 3.14 emits inside inlined comprehensions, and that same-line merging behaves as intended. Checked on CPython 3.14.10: `[x*x for x in range(5)]`, a dict comprehension, and `for i in range(5): y = i` on one line each emit six line events for that line (one per iteration plus the loop check) and no comprehension frame, so they merge into one Step as intended. A call between iterations (`for i in range(2): f()`) keeps its Steps separate.
- `StaticHints` shape: resolved in ticket 03 (§4). The type-hint → sample table is final (§8, ticket 10).
- **Ticket 10 open items.** (a) `StaticHints.anyFunctionCalled` (ticket 03) is still recorded but no longer decides the Call stub: a `Solution` method calling a helper sets it even when nothing runs. Decide whether to redefine or drop the field. (b) Placeholder blocking covers every `___` in the code, not only the stub's line, because the stub's line is not tracked once the user edits the code. (c) `*args` and `**kwargs` are treated as ordinary parameters: the Call stub passes one sample (or a placeholder) for each, which is not how they are called.
- **Trace size with deep recursion: resolved in ticket 29 (D54).** Frames are delta-encoded like the heap, so `f(900)` is about 4 MB of JSON (it was 64 MB with full stacks), under the 20 MB cap. The recursion limit and Trace size still need checking against real Pyodide in the browser (the first item above).
- The heap walk re-serialises every reachable Heap object on every Step (f(900) with a 2,000-item global list: ~1.7 s on CPython). Made cheaper per object in ticket 46 (D67); the cost is still Steps × reachable objects (see the v1.1 tickets 43 to 51 entry below).
- Mobile breakpoint: decided at the end of this section (ticket 28, 768 px).
- How the recursion tree is drawn for very wide recursion (e.g. naive Fibonacci at n = 20): decided in ticket 18 (D62).
- Before the first deploy: the user creates the Cloudflare account, a Workers-scoped API token, and the repository secrets for the token and account ID. Done: `main` is deployed by CI.
- Graph Views, "+ Add view" and the LLM feature: after v1.
- **Ticket 08 open items.** (a) Not built yet (Frame selection and hover preview were built in ticket 18, D61): run-to-line from the gutter, play/pause (Space is a no-op), the canvas (ticket 11), and object references in the Value strip, which it counts instead of drawing. (b) The production build warned that a chunk was over 500 kB; resolved by the code-splitting entry at the end of this section.

- **Ticket 11 (Structures as Cards, array View, raw-value fallback): decided.**
  - **Card maximum: 640 px wide by 320 px tall of content, then the Card scrolls inside** (`src/structures/layout.ts`). An array cell is 56 px, 11 to a row; raw blocks are 360 px wide.
  - **Identity key (D38).** `function::variable` of the first local that points at a root of the Structure. A temporary passed to a call takes its key from the parameter, because that is the first local to reach it. Keys that collide get `#2`, `#3` in order of first appearance (`<module>::xs`, `<module>::xs#2`).
  - **Containers and nodes (D28, D36).** A free-standing container that holds nodes is its own Structure. A container owned by a node (an attribute, such as an n-ary tree's `children`) belongs to the node's Structure. This refines the spec's wording "containers of nodes are separate Structures" for owned containers.
  - **Candidates.** Array holds when every present Heap object is a list; raw always holds. A Candidate is judged over the whole lifetime, so a Structure that later gains an instance drops the array View from its first Step. The `# viz:` comment ranks its View first if it names a variable of the Structure; only the words `array`, `raw` and `raw value` are recognised for now.
  - **Pin and hide.** A pinned Card moves to the top (pinned first, then first appearance). Hide removes it from the canvas and lists it under "Hidden" so it can be shown again.
  - **Greying.** An unreachable Card stays in place at 45 % opacity. Its title falls back to the key's variable when no Frame variable points at it.
  - **Selected Frame** is the innermost Frame until Frame selection is built (ticket 08 item (a)). Built in ticket 18 (D61).
  - **Animation.** Array rows and raw blocks are keyed by Heap object id, with 250 ms transform and opacity transitions. Array cells are matched by index, so a changed value updates in place (no sliding; D44 is later).
  - **Cost.** The whole-Trace analysis is one sweep, redone only for Structures whose objects changed in a Step. On an 11,000-Step trace with about 1,000 Structures it takes 0.4 s; a Step's Cards take about 1.5 ms.
- **Ticket 11 open items.**
  - **Keys for constructed objects: resolved in ticket 12.** `self` and `cls` are skipped when a Structure's key is taken from the locals that point at its root, so an object built in `__init__` takes the key of the variable that receives it (`<module>::first`, not `Node.__init__::self`). `Node.__init__::self` remains only when nothing else names the object (`structures_constructed_unbound`). The Card title still lists the Selected Frame's names, so `self` appears there while that Frame is selected.
  - Chips (D28) for containers of nodes: nodes are drawn as text (`<Node>`) for now.
  - Pointer Labels, indexed strings (D46) and the grid View are not built. Index Labels and read highlights on arrays are built in ticket 12 (below).
  - Value-matched cell sliding and the sorted region (D44), and shorter transitions while playing or skipped while scrubbing (both wait for play and scrubbing).
- **Ticket 12 (Index Labels, slice bands, read and write highlights): decided.**
  - **Facts.** One new static fact, `hints.subscripts` (section 4): the reads of named arrays with their index or slice bounds as expression trees, because the Index bindings alone do not say which expression is read or which name is the lower bound. TypeScript evaluates only names, integer constants, unary `-` and `+`, and binary `+ - * // %` with Python's floored `//` and `%` (exact on safe integers). Anything else is not evaluated, so a call, an attribute, a bool, a float, or an overflow gives no highlight and no band. Unary minus is allowed so that literal negatives such as `nums[-1]` work.
  - **Labels.** An index in range is a Label under its cell (`i`). A negative index in range is on the real cell, labelled with its value (`i=-1`). An index equal to the length is a ghost cell just past the end (`i`). An index beyond the end is a Label at the end edge (`i → 12`), and an index before the start is one at the start edge (`i=-12 ←`); edge Labels sit on a line under the row. Several Labels on one cell are listed together. A variable gets one Label per Card, however many lines index with it.
  - **Ghost cell in the size.** A Card whose program has any Index binding reserves one cell past its last item in its size, so the ghost cell never resizes the Card. The edge-Label line is not reserved, so a full row scrolls inside its Card.
  - **Bands.** A slice `arr[i:j]` gives cells i to j-1 on the Steps where the Selected Frame is on its line. Python's slice clamping applies (a negative bound counts from the end, and both bounds are clamped to 0..n). An omitted bound is 0 or n. A stepped slice, or a slice whose bounds cannot be evaluated, has no band.
  - **Reads.** The cells read on the Selected Frame's current line, for one-dimensional subscripts (dim undefined) on an array drawn as a row. Read highlights and the band use the same evaluator, and no user code runs again.
  - **Writes.** A cell is written at a Step when its list is in that Step's heapDelta and its value differs from the previous Step's version of the list (an appended cell counts). The loop header that follows a loop body still shows the old `i` (the tracer records the jump back before `i` advances), so that Step shows the cell the body wrote.
  - **Styling (D18: colour is never the only signal).** A read cell has a solid blue outline; a written cell a dashed red one; a band a thick amber top edge; the ghost cell a dashed, faded border. Labels are text. Array rows are 64 px a cell (box 40, Label line 16, gap 8), so `CELL_HEIGHT` changed from 48 and the layout numbers in tests were updated.
  - **Value strip.** A variable of the Selected Frame is left out of the Value strip only when its Label is drawn, that is, on a visible Card in the array View. A hidden Card, or the raw View, keeps the value in the strip.
  - **Out of scope here.** Two-dimensional subscripts (dim set): their row and column Labels and their highlights are the grid View's (ticket 21). Pointer Labels stay with ticket 15.
  - **Cost.** Index marks are worked out per Step for the drawn array Cards only, from the static facts, the Selected Frame and the heap. The write check reads the previous Step's heap only when a drawn list changed at this Step.
- **Ticket 27 (gallery picker): decided.**
  - **Programs.** Section 14 has 15 numbered entries, but entry 14 is two programs, so the gallery is 16 files: `fixtures/programs/gallery_*.py`, one per entry, and their golden Traces are generated by the fixtures script like any other fixture. The two stretch entries (`lru_cache` Fibonacci and the LRU cache) are not added yet: they wait until their Views exist.
  - **Menu metadata lives in the program.** Each program's first line is `# gallery: <number> | <title> | <topic>`. The menu reads `fixtures/programs/gallery_*.py` at build time (`src/gallery/gallery.ts`), so the menu and the fixtures cannot drift apart; `gallery.test.ts` checks that the two lists match.
  - **Unsaved edits.** The store keeps `loadedCode`, the code the app last put in the editor (the starting code or an example). The editor counts as holding edits when `code` differs from it, and loading an example then asks first (`window.confirm`). A Call stub insert counts as an edit too.
  - **Loading runs it.** Choosing an example replaces the editor through the same replacement the Call stub uses, and starts the run with the example text. The menu is a native select, disabled while a run is in progress.
  - **Expectations.** Each program's test asserts Card titles, and the View only where it is the final one for that Structure today (array for lists of numbers). Other Views and Labels are `it.todo` naming the ticket that builds them. Views that are placeholders today (for example a stack drawn as an array, or a linked list drawn as raw) are not asserted.
  - **Observed, not changed.** Constructor frames show `self` as a Card title while `__init__` runs (the ticket 11 keying item), and in the merge program `first` and `second` share one Card title from the Step they are linked, because Structures are worked out over the whole Trace (ADR-0001).
- **Ticket 14 (stacks, queues, hash maps and sets; D57 derived Index bindings): decided.**
  - **Views and ids.** `stack`, `queue`, `hashMap` and `set` join `array` and `raw` (labels Stack, Queue, Hash map, Set). A `# viz:` comment may name them too (`stack`, `queue`, `hash map`, `set`).
  - **Shape and evidence.** A detector has two checks (`src/structures/detect.ts`). Its shape check runs at every Step over the Structure's members and roots, so it is the lifetime rule of D25. Its evidence is worked out once per Structure: the static usage of the (function, variable) pairs its Labels name, the variables themselves (name hints), and whether a deque is a member (runtime shape). A Candidate needs both.
  - **Stack.** Static usage only `append`, `pop()`, `len(...)` and constant negative reads, and it must contain a `pop`, so a list that is only appended to (a result list) stays an array. Members may be lists or deques.
  - **Queue.** Static usage `pop(0)`, `popleft` or `insert(0)`. A deque is a queue by its runtime shape when no usage says otherwise (static beats runtime: a deque used only with append and pop is a stack). Members may be lists or deques.
  - **Name hints** (`stack`/`stk`/`st`, `queue`/`q`) apply only when static usage gives no View. Usage wins over the name: a list named `stack` that is only popped from its front is a queue, with the stack as the next choice in "View as".
  - **Hash map.** Every dict (`Counter`, `defaultdict` included) is a hash map by default, in insertion order. The hash map's shape check is on the roots: a dict's values may be any container, but an instance in it is not allowed (it would be a Chip, ticket 17). The offer of an array for int-only keys (D35) is not built; it needs the grid work of ticket 21.
  - **Inline containers (D28).** A container inside a stack, queue, set or hash map is drawn as a mini View up to two levels below the Card's own container. A level-three container is text (`[…]`, `{…}`, `deque([…])`). Instances show as `<Class>` text until Chips (ticket 17).
  - **Sets.** The tracer already keeps the first-appearance order of a set's items (`_set_order`), so the View draws them as sent. A removed item that is added again is a new item and is appended at the end; it does not return to its old place. The set View has no index Labels.
  - **Sizes.** Items are fixed boxes (`src/structures/containers.ts`): a stack column is 160 px wide with 40 px items and 6 px gaps; a queue or set cell is 72 px; a hash map row is 120 px of key and 200 px of value. A nested container inside one box is a single row that scrolls, so a Card's size does not depend on what it nests.
  - **Usage through attributes.** `self.stack` is not matched to usage (the tracer's usage facts are per local variable); a Structure reached only through an attribute keeps its default View. Open.
  - **Derived Index bindings (D57).** The tracer records `StaticHints.assignments` (one per function, target and line, with the plain names the value uses). `src/structures/indexBindings.ts` derives the bindings to a fixed point, keeping each derived binding's dimension and kind. Tuple unpacking pairs only equal-length tuples. Augmented and annotated assignments and `:=` count; for-loop targets do not (open).
  - **Fixtures.** `containers_queue`, `containers_stack`, `containers_hash`, `containers_sets` and `containers_priority` (fixtures/programs), plus `labels_derived` for D57. The size_limit fixture now stops one Step earlier, because the hints count towards its 3000-byte limit.
  - **Open after ticket 14.** Gallery binary search Labels in `gallery.test.ts` stay `it.todo` (ticket 12; covered by `indexLabels.test.ts`). The chips in the gallery BFS queue wait for ticket 17. The int-key array offer for dicts waits for ticket 21.
- **Ticket 15 (linked lists): decided.**
  - **Detection (D36).** A list node has a `next` attribute whose value is None or an instance, or else exactly one attribute that refers to an instance of its own class (the structural fallback). An instance with `left`, `right` or `children` is never a list node by the fallback, since those are trees (ticket 16). A Structure holds as a linked list only if every member is a list node, or a node still being built. Doubly linked is a flag, not a separate View: a `prev` attribute makes the Card "Linked list" with prev arrows drawn back. A `random` attribute (and any other link to a node) is drawn as a dashed curve that is not a chain link.
  - **Partly built nodes.** A constructor sets attributes one at a time, so a node can be seen with no reference attributes yet. Such a node is accepted when its class is a list node class at some Step of the Trace (`linkNodeClasses`, worked out once per Trace). So a `Point` with no links stays raw, and a user class that builds its links in `__init__` is a linked list from its first Step. The context reaches the shape check as `Shape.ctx` (`Detector.fits({ members, roots, ctx })`; the Heap at the Step and the Trace-wide node classes), and the linked list's evidence tier is `runtime`, since its shape rule is the evidence (ticket 14's shape/evidence split).
  - **Chain attribute.** Found per class (`chainNamesOf`): `next` by name, else the one own-class attribute. A node whose link is still None takes its class's name, so `successor=None` is a link and not a value.
  - **Layout (`src/structures/linkedList.ts`).** Each chain is one row, left to right. A chain starts at a node no `next` points at; in a cycle, at the lowest id. A walk stops at a node already placed, so a shared tail or a cycle back is an arrow into the placed node, and rows link up. Sizes: node 56 by 40 px, 40 px between neighbours, 56 px between rows, 60 px above and 72 px below the drawing. A `next` to the following node in its row is a straight arrow. Other `next` links are curves (over the row, or down into the row below). `prev` bows under the row, and the extra links (`random`, other) bow further under, so they stay apart. The Card size is the largest layout over the Trace (as for arrays), and the Card scrolls inside it when it is bigger than the maximum.
  - **Text and Labels.** A node shows its values that are not links; several values show as `name=value`; with none it shows its class. The Selected Frame's variables that point at a node are Labels above it (D27), in local order. A Value strip entry is unchanged: references are counted there, not drawn.
  - **Animation.** Nodes are keyed by Heap object id and slide by transform in 250 ms, so a reversal keeps each node's identity. Arrows are redrawn in place without a transition (SVG paths do not transition here).
  - **Not decided here.** Structures that hold a container, or a node with two own-class attributes and no `next`, stay raw (the record or tree Views decide them in tickets 16 and 18). `# viz: <var> as linked list` ranks this View first on the magic tier; the words are read by `viewNamed`.
  - **Known limits.** Labels can sit under a curved arrow that rises over a node; random arrows can overlap one another when a node has several. Both are drawing details only and are not checked pixel by pixel.
  - **Fixtures.** `fixtures/programs/structures_linked_custom_names.py` (a class with a `successor` attribute), `structures_linked_doubly.py` and `structures_linked_random.py`. The gallery programs 6, 7 and 8 and `structures_merge` (two heads of one tail) are the others.
- **Ticket 16 (trees, tries and the record View): decided.**
  - **Views.** `binary`, `nary` (N-ary tree), `trie` and `record` join the others (`src/structures/tree.ts`, `src/structures/record.ts`, drawn by `src/views/TreeView.tsx` and `src/views/RecordView.tsx`). `# viz: <var> as binary tree | n-ary tree | trie | record` names them.
  - **Record.** Any Structure whose entry points (roots) are all instances is offered the record View at the default tier, above the raw-value View. So an instance Structure that was raw before is now a record by default (raw stays as the last candidate). The record is one table per instance member: a title row, then one row per attribute. A container attribute is drawn inline (D28), an instance attribute as `<Class>` text until Chips (ticket 17). Tables are 360 px wide with 24 px rows and 8 px gaps.
  - **Node rule (D36).** An instance is a tree node by its own attributes, in this order: a `next` attribute excludes it (linked list); a `children` list makes an n-ary node, a `children` dict a trie node (its dict keys are the edge labels); `left` or `right` by name a binary node; otherwise exactly two attributes of its own class make a binary node, in definition order. `parent` never counts. A node whose slots are all empty (None, or an empty list) takes the slots its class has, worked out once per Trace (`treeFactsOf`), as linked-list nodes take their classes.
  - **Shape and evidence.** The tree shape is checked at every Step (`treeShape`): every member is a node of the one kind, or a handle; each node has at most one parent; nothing cycles; every node is reached from a root. A tree with a cycle, a shared child or a node of another kind is not a tree, so it is a record for its whole lifetime (ticket 16 AC). A forest (more than one root) is a tree: its trees are drawn side by side. The evidence tier is `runtime`, as for linked lists, with one extra requirement: `Evidence.nodes`, a tree needs a node at some Step, so a BST that never gets a node stays a record.
  - **Handles.** An instance that holds nodes and nothing else (`Trie` with a `root`, `BST` with a `root` and a `size`) is a handle. It is not drawn as a node; its nodes are drawn as the tree, the Card is captioned with the handle (`Trie`, `BST (size=3)`; its plain attributes appear in the caption), and a variable that names the handle labels the nodes it holds (D27). A handle with no node yet is accepted when its class holds nodes somewhere in the Trace, so a Step with only the handle is an empty tree and the Card keeps its View as the first node arrives. Nodes are never handles.
  - **Entry points.** A child's `parent` is not an entry point (`analysis.ts`, `rootRefsOf`), so the root of a parent-linked tree stays its root (titles, identity keys and greying use it).
  - **Layout (per Step, `layoutTree`).** Binary: x is the in-order position, y the depth. N-ary and trie: x is the leaf order, and an inner node is centred over its first and last child. A slot is 72 px across; a node is 56 by 40 px; a level is 88 px down; top room is 40 px (the caption at the very top and the Labels of the top row between them); padding 12 px. The Card's size is the largest over the Trace (`analysis.ts`). An edge is a straight line from the bottom middle of its parent to the top middle of its child; a trie edge's label (its key, as text for a string) sits at the midpoint.
  - **Node text.** As a linked list node (ticket 15): no values shows the class, one value shows bare, several show `name=value`. A trie node always shows `name=value` (`is_word=False`), since a bare boolean says nothing. A value that is a container is drawn inline (`[1, 2]`); `parent` is never drawn, it is the hover title (`5 (parent 3)`).
  - **Labels.** A Selected Frame variable that points at a node labels it, and one that points at a handle labels the nodes the handle holds (D27), in local order.
  - **Not built here.** Chips (ticket 17): a node reached only through a record attribute or a non-slot attribute is text. Edges only follow the node's slots, so a link in another attribute is not drawn. Pixel checks of the drawing are not made.
  - **Known limits.** Trie edge labels can overlap when siblings are close; a handle's own plain attributes appear only in the caption; the Card title still lists the Selected Frame's variables that point at the roots, as for other Views.
  - **Fixtures.** `structures_tree_binary` (a BST with `parent`, a collection value), `structures_tree_fallback` (two own-class attributes), `structures_tree_nary`, `structures_tree_cycle`, `structures_trie_root` (a trie with no handle), `structures_tree_handle` (a BST with a `size`), `structures_record` (a dataclass, a `__slots__` class and an LRUCache-style class). The gallery programs 9, 10 and 11 are the binary and trie examples. Existing Traces are unchanged.
  - **Attribute order in fixtures: decided.** `make_fixtures.py` writes the golden Traces in the tracer's own key order (no `sort_keys`), so fixture-based tests see attributes in definition order, like the live worker. The output is still deterministic.
  - **Gallery.** The three `it.todo` entries that named ticket 16 are tests: the max-depth tree and the BFS tree are binary, and the trie is a trie.
- **Ticket 24 (play, change jumps, run to line, animation timing): decided.**
  - **Speeds and interval.** Play at 0.5×, 1×, 2× and 4× (`src/app/timeline.ts`). The Step interval is 500 ms at 1× (1000, 500, 250 and 125 ms). The spec gives only the ratio, so 500 ms is the chosen base.
  - **Transitions (D15, D44).** A Step by hand animates for 250 ms. A play tick animates for 80% of the Step interval (400 ms at 1×). A scrub does not animate (0 ms). A Step that arrives before the previous animation ended jumps to the end state (0 ms). The duration is set as a CSS variable on the canvas and applied by one stylesheet rule, so the Views keep their own transition strings.
  - **Playback stops.** Any move by hand (step, step over, step out, scrub, change jump) pauses playback, as does a new run. Play from the last Step starts again from the first. A stale Trace (D42) can still be played, since playing is scrubbing; run to line is off on a stale Trace, because its lines no longer match the editor.
  - **Timers.** The reducer handles `tick`, `playToggled`, `speedChosen`, `runToLine` and `changeJumped` and stays pure. The React layer (`useApp`) schedules one `tick` per Step interval while playing, so the timer is the only time-dependent code.
  - **Run to line.** A press on a gutter line number plays forward to the next Step on that line, and stops there. If that line never runs again, it plays to the end. A press from the last Step does nothing. CodeMirror consumes gutter presses before editor-level handlers, so the press is caught in the capture phase on the editor's host.
  - **Change jumps.** A Structure changes at a Step when one of its Heap objects is in that Step's heap delta, or when it first appears (`src/structures/changes.ts`, worked out once per Trace). "◀ change" and "change ▶" are disabled when there is no earlier or later change. A Card with a Structure that never changes has both disabled.
  - **Space.** Space toggles play when the focus is not in text entry and not on a button. On a focused button, Space is that button's click (Play, Pin, and so on).
  - **Fixtures and tests.** Vitest: `src/app/timeline.test.ts`, `src/app/playback.test.ts` (fake timers through the store), `src/structures/changes.test.ts`. Playwright: `e2e/timeline.spec.ts`.
- **Ticket 13 (indexed strings): decided.**
  - **Structure.** A string is a Structure when an Index binding (recorded or derived, D57, one-dimensional) names its (function, variable). It is keyed by that variable: `function::name`, with `#2` when a heap Structure already has the key (`src/structures/strings.ts`). A string with no Index binding gets no Card, so `s[1:]` with a constant bound and no index variable is not indexed, and stays in the Value strip.
  - **Runs.** Its Steps are runs: the spans in which the innermost Frame holding that (function, variable) holds the same text. A rebinding (`s = s[1:]`) starts a new run of the same Structure, so the Card is updated in place. Each run start is a change for "◀ change" and "change ▶" (ticket 24).
  - **Gone from the stack.** The Card stays in place, greyed, with the text of its last run, as a Structure does when it becomes unreachable (D26).
  - **Drawing.** The array View, one cell per character (code points), with a `…+N` marker for characters the tracer dropped, and one ghost cell reserved in its size. Index Labels, bands and read highlights use `arrayMarks`, which resolves a plain name holding a string to its Card. A string is never written cell by cell (it is rebound), so it has no write outline. Strings have no other View.
  - **Value strip.** The variable of a drawn indexed string is left out of the strip, since its Card shows it (`CanvasScene.labelled`).
  - **Lists of strings** are ordinary lists of string cells (`'eat'`), with no string Card.
  - **Open.** A string reached through an attribute (`self.s`) is not a Card, since indexed strings are plain names only, and its subscripts still get no string Card.
  - **Fixtures.** `strings_binary` (ghost cell, derived Labels, band, read), `strings_rebind` (rebinding and a string left out of the Cards), `strings_list`. Gallery 3 and gallery 14 (`a` and `b`) are Scene tests.
- **Ticket 20 (sorting animation): decided.**
  - **Matching (`src/structures/sliding.ts`).** A list drawn at a Step is compared with the same list at the Step before. When its new items are a rearrangement of the old (same length, same values, different order), each new cell is matched to an old cell with the same value, the nearest position first, ties going to the lower index, each old cell used once. Anything else keeps the cells in place: cell j came from j, and cells past the old end are new. Strings never slide.
  - **Shifts that copy do not slide.** `items[j + 1] = items[j]` duplicates a value within one Step, so the contents are not a rearrangement and the cells update in place. Gallery 13 is therefore written with swaps (`items[j - 1], items[j] = items[j], items[j - 1]`), which slide. A move in one Step (`items.insert(1, items.pop())`) slides, as in `fixtures/programs/sorting_shift.py`.
  - **Drawing.** Array cells are placed absolutely. A cell keeps the element of the cell it came from when the row was last drawn at the Step before (its React key), so the existing 250 ms transform transition moves the same element. A Step that is not the next one drawn (a scrub or a jump) draws fresh elements in place, with the duration set to 0 by the existing rules (D44, ticket 24).
  - **Sorted region (`src/structures/settled.ts`).** Cell j is sorted at Step k when its last change in the whole Trace is at or before k. A change is a new value or a new cell, and creating the list counts. Only a list that some Step rearranges is shaded at all: a list nobody reorders (Two Sum's `numbers`) is never shaded, although its cells also never change, which the rule taken alone would shade. A consequence: in a list that is rearranged later, a cell that never changed since it was created is shaded from its creation.
  - **Look.** A sorted cell has a green tint and a thick bottom edge, so the signal is not colour alone (`data-sorted`).
  - **UI note.** Under the Cards, when an array Card is drawn: built-in sorts such as `sorted()` and `list.sort()` happen in one Step and are not animated, and shaded cells hold their final value (`data-testid="sort-note"`). The gallery's insertion sort says the same in its program comment.
  - **Fixtures and tests.** `sorting_moves` (swap, duplicates, a move, the sorted region), `sorting_shift` (a multi-cell shift), `gallery_insertion_sort` (now swaps). Vitest: `src/structures/sliding.test.ts`, `src/app/sorting.test.ts`. Playwright: `e2e/sorting.spec.ts`.
- **Ticket 25 (editing after a run; View and pin/hide across re-runs): decided.** Most of this was in place from tickets 08 and 11; the ticket adds the tests and the fixtures that pin it down.
  - **Stale.** A Trace is stale when its code differs from the editor's (`trace.code !== state.code`). A stale Trace keeps its Steps, scrubbing, Cards and playback. The current-line and exception marks and run to line are off, because their lines no longer match the editor. Editing back to the code that was run is not stale again. A run clears the state.
  - **Choices by key.** View, pin and hide live in `cardPrefs` under the identity key (D38), and no run clears them. A stored View is drawn only when it is a Candidate of that Structure in the new Trace; otherwise the top Candidate is drawn and the choice is kept. So a View chosen in one program applies in a later program where it is a Candidate. A key that is absent from a run keeps its pref and draws nothing.
  - **Fixtures.** `stale_views_before`, `stale_views_after` (the same program with one more line) and `stale_views_queued` (`insert(0, 7)` in place of `pop()`, so the top Candidate of `<module>::stack` becomes queue; stack stays a Candidate through its name hint).
  - **Tests.** `src/app/staleTrace.test.ts` (Vitest through the store and the Scene) and `e2e/stale.spec.ts` (the banner, the current-line mark, scrubbing a stale Trace, and a View kept across a re-run).
- **Ticket 26 (share links, D49): decided.**
  - **Dependency.** `lz-string` 1.5.0, pinned exactly (`--save-exact`). Its own typings are used. Nothing else added.
  - **Link.** The URL hash is `#s=<compressToEncodedURIComponent(json)>.<checksum>`. The JSON is `{ format: 1, code, choices, step }`. `choices` holds only the Cards with a View, pin or hide set, keyed by identity key (D38), so an unset choice is not carried. The checksum is FNV-1a of the packed text as 8 hex digits, and it is there because lz-string alone decodes a link missing its last character to the same content, which would count as a link that was not cut off. Every shorter cut fails the checksum or the separator.
  - **Opening.** Pure codec in `src/app/shareLink.ts` (`shareLinkOf`, `decodeShare`). A malformed link (bad prefix, bad checksum, bad lz-string, bad JSON, wrong shape, unknown View, non-integer or negative Step) loads nothing and sets `shareLinkRejected`, shown as a `share_error` banner. The hook (`useApp`) decodes the hash once on page load, through a ref so the development double effect starts one run; the reducer's `shareOpened` action takes the code (as the editor's replacement, like an example), the link's choices (they replace the page's, which is empty on load) and `landStep`. The run then lands on that Step, clamped to the Trace. A link whose code is over the limit or has a `___` placeholder loads the code and does not run, as the Run button would not.
  - **Share button.** Writes the hash into the address bar with `history.replaceState`, then copies the full URL to the clipboard. The note says "Link copied", or "Link is in the address bar" when the clipboard is refused. The link is built from the state when the button is clicked, so it holds the Step the user is on; it is not kept up to date.
  - **Long links.** The length is that of the whole hash (`#s=…`, origin and path excluded). Over 8,000 characters a `long_share_link` warning banner appears, with the length. The Scene carries the link (`scene.share`), memoised on the code, choices and Step.
  - **Tests.** `src/app/shareLink.test.ts` (10, through the store's import action, malformed and truncated input, long-link banner). `e2e/share.spec.ts` (2: a link reopens the code, the View and the Step in a fresh page; a cut-off link shows the message and loads nothing).

- **Ticket 17 (chips for containers that hold nodes): decided.**
  - **Chip.** A reference to an instance drawn inside a Card is a Chip (`Inline` kind `chip`, `src/views/ChipView.tsx`). Its text is the node's value by the node rule of its View: a tree node by `treeNodeText`, a list node by `nodeText`, and any other instance by its class (`src/structures/inline.ts`, `chipTextAt`). Chips appear in stack, queue and set items, hash map values, record attributes, array cells (`ArrayRow.chipIds`) and heap cells (ticket 19). A tuple that holds a node, such as `(node, depth)`, is drawn item by item (`inline-tuple`); a tuple without a reference stays text. Dict keys and tuples in array cells stay text.
  - **Hover.** A Chip reports the node it stands for on pointer enter or keyboard focus, and null on leave or blur. The reducer keeps it as `hoveredNode` (`chipHovered`), and `canvasAt` gives the Card that holds that node a `highlight`, drawn as a thick outline on the tree node, list node, record table or raw block. A run clears it, since node ids belong to one Trace. On touch, the browser's emulated mouse events do the same, so the highlight stays until the next tap elsewhere; the Chip is also focusable.
  - **Structures.** Grouping is unchanged (D28, ADR-0001). A free-standing container of nodes is its own Structure, and its Chips stand for nodes of another Card. A record that holds a node is one Structure with that node (the rule for shared nodes), so the Chip's node is drawn on the same Card, as a table or a node in the record's drawing. Giving the record its own Card would need a rule that tells a record from a tree handle (ticket 16), which is open.
  - **Changed expectation.** `canvas.test.ts` asserted the text `<Node>` for the cells of a list of nodes; those cells are Chips now, so they read `1` and `2`, with the Heap ids in `chipIds`, as ticket 17 asks.
  - **Fixtures and tests.** `chips_containers` (a binary tree, and a stack, queue of `(node, depth)` tuples, set, dict, list and a record holding a list node, all in one program). Gallery 10 (level-order BFS) has the queue Chips. Vitest: `src/structures/inline.test.ts` (text rules), `src/app/chips.test.ts` (Structure separation, the Chip-to-node mapping, hover through the store), and the BFS gallery test. Playwright: `e2e/chips.spec.ts` (hover and keyboard focus on a queue Chip highlight its node on the tree Card, and no SVG arrows are drawn between Cards).
- **Ticket 19 (heaps): decided.**
  - **Detection (D34).** A list that a `heappush`, `heappop`, `heapify`, `heappushpop` or `heapreplace` call works on is a heap at the static tier (`HEAP_FUNCTIONS`, `isHeapUsage`). `heapq.merge`, `nlargest` and `nsmallest` take any iterable, so a call to one of them is not evidence (decided, see the open items below). The name hints `heap` and `pq` are the fallback. A heap fits any list, as an array does, and ranks ahead of the array on the same tier. A `# viz:` comment naming `heap` ranks it first (`viewNamed`). No tracer fact was added: the tracer records every `heapq.*` call since ticket 03, and the rule above decides which of them count (ADR-0003).
  - **Layout (`src/structures/heap.ts`).** The tree mirrors the array: item i's parent is (i - 1) / 2. It is laid out in order: x is the in-order rank (80 px a node, the node box 72 px wide and 40 px high), y the depth (56 px a level). Each heap is its array row, then a 24 px gap, then its tree. The Card size is the largest over the Trace, as for the other Views.
  - **Drawing and links (`src/views/HeapView.tsx`).** The array is drawn by the array View's row (`ArrayRowView`, now exported with optional hover props), so the Index Labels, read and write outlines, and cell sliding of tickets 12 and 20 apply unchanged. Hovering a cell rings its tree node, and hovering a node rings its cell. The link is local to the heap, not in the store. Tuple items show inline in both halves; a node item is a Chip in both.
  - **Never sorted.** A heap's cells are never shaded as the sorted region (ticket 20), because heappush and heappop reorder a heap, and it is not a sorted list.
  - **The heapq note.** Under any Card drawn as a heap, `heap-note` says that heapq calls happen in one Step, so the heap is drawn before and after each call. The gallery's kth-largest program (gallery 12) and the sizes follow from the same rule.
  - **Fixtures and tests.** `heaps_tuples` (tuples, `heappush`, `heappop`, `heapreplace`), `heaps_names` (a list named `pq` with no heapq call) and `heaps_magic` (a `# viz: items as array` comment over a list heapified). Vitest: `src/structures/heap.test.ts` (layout, sizes, detection), `src/app/heaps.test.ts` (detection through the store, and the array and tree agree at a Step). Gallery 12's heap test is real and its expectation is now the heap View. Playwright: `e2e/heaps.spec.ts` (hover links in both directions on the kth-largest heap, and tuple items typed into the editor).
- **Open after tickets 17 and 19.** (a) A record that holds a node is one Structure with it (see ticket 17 above), so the node is drawn in the record's Card, not its own. (b) A heap of more than 200 items shows only the items the array keeps, and the tree is as wide as they are, so a long heap scrolls inside its Card.
- **Ticket 19 open item (c): decided.** `heapq.merge` takes sorted lists, which are not heaps, so it is not heap evidence. Only the five functions that keep a heap ordered (`heappush`, `heappop`, `heapify`, `heappushpop`, `heapreplace`) make a list a heap. A list that only `merge`, `nlargest` or `nsmallest` reads is an array, or a grid or a stack by its other evidence. The tracer still records all eight `heapq` functions (`HEAPQ_FUNCTIONS`); the TypeScript rule decides (ADR-0003). Tests: `src/structures/heap.test.ts` (the rule for each function), `src/app/heaps.test.ts`.

- **Tickets 17, 19, 21 and 22 together (reconciled).** One framework, not two:
  - **Shared rows.** The array View and the heap View draw the same rows (`arrayRowsAt`). A dict with int keys is one of those rows (D59), so its cells carry Chip ids like a list's.
  - **Grid cells are text.** A grid holds primitives only (D58; `gridFits`), and a node is never a grid member, so no grid cell can hold a node. Cell text still uses the Chip text rule, so a node would read the same in a grid.
  - **Tuples.** A list of same-length tuples of primitives is an array with text cells (tickets 17 and 21: tuples in array cells stay text) and a grid Candidate at the default tier. A tuple that holds a node is not a grid, and it stays text in an array cell.
  - **Heap and grid.** A list of lists that `heappush` works on is a heap by the static tier and outranks the grid (runtime). A list of tuples that `heappush` works on is a heap, not an array, by the same rule.
  - **Changed expectations.** `structures.test.ts` lists the detectors in order with `heap` after `queue` (ticket 19) and `grid` after `trie` (ticket 21). The heap-rule test in `src/structures/heap.test.ts` now expects `heapq.nlargest` not to make a heap.
- **Tickets 21 (grids and DP tables) and 22 (visited overlay): decided (D58 to D60).**
  - **Grid reads.** The tracer records a `chain` on each read subscript: the index of every level, so `grid[r][c]` pairs dimension 0 and dimension 1 into one cell (`tracer/algoviz_tracer/static_facts.py`). Reads on grids use the same evaluator as ticket 12 and the same Index Labels as arrays (D37): `r` labels the row on the left edge, `c` the column on top, and neither is in the Value strip.
  - **Grid writes.** A cell is written when its row list changes in the heap diff at that Step. Only list-of-lists rows have a Heap id, so writes to tuple-cell and dict grids are not marked yet (see the open items below).
  - **Fixtures and tests.** `grids_pascal`, `grids_dp_empty`, `grids_tuples`, `grids_memo`, `grids_overlay_bfs` and `grids_overlay_outside` (fixtures/programs), plus the rewritten `gallery_number_of_islands` (`visited` is a set of pairs, gallery 15) and the changed LCS trace (gallery 14). Vitest: `src/app/grids.test.ts` (store tests for each bullet of tickets 21 and 22). Playwright: `e2e/grids.spec.ts` (ragged grid with its Labels and read cell, a written cell, a set overlay with "View as" set, a numbered queue over the visited set).
  - **Open items from these tickets.** (a) Writes to tuple-cell and dict grids are not outlined. (b) An overlay that is not on the grid it indexes (for example a set of pairs with an Index binding into a different array) is never drawn on it; only the bounds decide.

- **Ticket 18 (Selected Frame and the recursion tree): decided.**
  - **Selection (D61).** `AppState.selectedFrame` holds a Frame id; `selectedFrameOf` (`src/structures/frames.ts`) returns that Frame when it is on the stack at the Step, and the innermost Frame otherwise. Choosing a Frame does not move the Step, so it does not pause playback. A new run clears the choice, the preview and the recursion tree's toggles.
  - **What follows the choice.** The Value strip and its heading, every Index Label (array, grid, linked list and tree Labels), and the Card titles, which name the Selected Frame's variables that point at each Structure (falling back to the key's variable when none does). Structure membership, Views, greying, change Steps and indexed strings' own text do not depend on it (D25, ADR-0001, D46).
  - **Preview.** A call stack row previews its Frame when the pointer or focus is on it (`frameHovered`). The preview is `data-preview` on the canvas, which fades the Labels (`index.css`, 40 % opacity). It changes no title, no strip value and no Card. The Scene computes the canvas twice while a different Frame is previewed, so that the strip keeps the Selected Frame's Labels.
  - **Call stack.** Each row is a button that selects its Frame, and the selected row carries `aria-current`.
  - **Model (`callsAt`, `src/structures/recursionTree.ts`).** Worked out once per Trace from the Steps' stacks and `return` Steps, so no tracer fact was needed. A call's status is `active` while it is on the stack, `returned` from its return Step on (the return Step itself is the Step it returns in), and `raised` when it left the stack by an exception, or when it was on the stack at the end of an uncaught exception. Its argument text is worked out at the Step drawn (`argumentText`, shared with the call stack), so a reference shows its class.
  - **`lru_cache` (D62).** A hit makes no Frame, so it is no call and no node. `recursion_lru_cache` (fib(6)) has seven calls, not twenty-five.
  - **Width (D62).** Naive Fibonacci at n = 20 is not drawable in full. Under the 20,000-Step cap its Trace holds 6,672 calls (measured), and drawing every call would put that many nodes in the DOM, in a drawing about 600,000 px wide. Chosen: a budget of 60 drawn calls, plus the top-level calls and the active path, which are always drawn. Other calls with calls below them open shallowest first while the drawing fits the budget; the rest stay closed as "+N calls" (the calls below them), and the user opens or closes any of them with that control. At 338 calls (a 1,000-Step run of fib(20)) 64 nodes are drawn and 25 are closed. The panel scrolls inside its box (32 rem high). Rejected: zoom or collapse for the whole tree (D43 keeps zoom and collapse out of v1 for Structures), and a fixed depth limit, which hides the calls that matter most in a deep recursion.
  - **Layout.** Leaves take the next slot (180 px), and a call is centred over the calls drawn below it; a level is 88 px and a node box 168 × 48 px. Top-level calls sit side by side. The active path has a thick blue border, the selected call a ring and a "▸", a raised call a dashed red border and the word "raised", and a returned call its "→ value": colour is never the only signal.
  - **Selecting from the tree.** A call on the active path selects its Frame when clicked. A call that has returned is not on the stack, so it cannot be selected.
  - **Performance of the Scene and the navigation test: measured, target met (ticket 28 follow-up).** Warm cost of `selectScene` per Step (the Scene the UI draws, averaged over every Step): `recursion_fib_wide` 0.14 ms at 1,000 Steps and 0.23 ms at its new 3,000-Step cap; every gallery program 0.06 to 0.31 ms. The first Step of a Trace also pays the whole-Trace analysis once (16 to 45 ms for the wide tree, 0.3 to 5 ms for the gallery). Per-Step parts for the wide tree at 3,000 Steps: heap 0.02 ms, call stack 0.03 ms, Cards 0.03 ms, the recursion tree 0.14 ms. The slowest single Step of the wide tree was about 10 ms in one measurement (probably a garbage collection pause; not reproduced). No per-Step caching was added: the target is met, and the functions stay pure. The navigation timeout was in the test, not the Scene: `navigation.test.ts` rebuilt every Step's stack array for each Step walked (about 180 million array elements on 3,000 Steps) and called `expect` once per Step passed over (about 9 million assertions). Both are now one assertion per walk over one array, and `recursion_fib_wide` takes 36 ms there (it took 9 to 10 s per direction). The cap is `max_steps=3000`.
- **Constructor calls in the recursion tree: decided (D62, amended).** `__init__` frames are not nodes and not counted; their calls attach to the nearest shown call below them. Gallery 9 now draws its 11 `max_depth` calls (the 15 `TreeNode.__init__` calls it used to show are gone). Fixture `recursion_constructor` (a constructor that calls a recursive function) covers the attachment. Top-level calls are always drawn, so a loop of hundreds of top-level calls is a wide row that scrolls.
  - **Indexed strings keep the innermost Frame (ticket 13).** A string's Card text is worked out per Trace from the innermost Frame that holds it, so that the Card's Structure does not depend on the Selected Frame (ADR-0001). Its Index Labels do follow the Selected Frame. Showing the Selected Frame's string as the Card's text would need a per-Step rule, which is not built.
  - **Fixtures and tests.** `frames_walk` (Labels, strip, preview and the tree of a linear recursion), `frames_slices` (Card titles that change with the Selected Frame), `recursion_lru_cache` and `recursion_fib_wide` (the wide tree, capped at 1,000 Steps: the navigation suite walks every fixture, so a longer Trace would be too slow). Gallery 9 (`gallery_max_depth`) has its call stack and tree test. Vitest: `src/structures/recursionTree.test.ts` (13), `src/app/frames.test.ts` (17). Playwright: `e2e/frames.spec.ts` (4, including naive fib(20) typed into the editor and run to its Step cap).
- **Ticket 23 (`# viz:` comments force a View): decided (D63).**
  - **One place for the words.** `src/structures/magic.ts` holds the words of every View (`VIEW_WORDS`: array, stack, queue, heap, `hash map`, set, `linked list`, `binary tree`, `n-ary tree`, trie, grid, record, `raw value` or `raw`, and `overlay`), and `viewNamed`, which moved there from `detect.ts`. Words are case-insensitive, with whitespace collapsed. The tracer still records the words as written (`hints.magic`); TypeScript decides what they mean (ADR-0003).
  - **Priority (D34).** `# viz:` > static usage > runtime shape > name hints > default > fallback, unchanged. Among forced Views, the order is the order of the comments in the code, and a View is listed once in the Candidates. A user's "View as" choice (ticket 25) still wins over a forced View, since it is the user's own choice for that Card.
  - **Scope.** The magic fact carries a variable and a line, not a function, so a comment forces every Structure with a Label of that name in the run, in any function. A comment on a variable that no Structure holds does nothing but warn.
  - **Lifetime.** A forced View applies only when its shape check holds at every Step of the Structure's lifetime (D25). Otherwise it is ignored for that Structure, and its Card shows a warning ("Line N: "# viz: x as y" is ignored, because it does not hold at every Step of this Structure."), in `card-warning`.
  - **Overlay.** The word `overlay` forces a set, queue or stack onto a grid that holds its pairs at every Step (ticket 22). It is ignored, with a warning on its Card, when no such grid exists. A forced View other than the overlay keeps a set, queue or stack as its own Card, so the default overlay does not apply to it.
  - **Unknown names.** A view word this app does not know, or a variable no Structure in the run holds, gives one note each for the whole Trace, shown above the Cards (`magic-note`). The run is not stopped and nothing else changes.
  - **Code.** Warnings are worked out in `analysis.ts` (`StructureInfo.warnings`, `Analysis.magicNotes`) and carried by `CardScene.warnings` and `CanvasScene.notes`; `rankCandidates` takes the forced Views as an ordered list.
  - **Tests and fixtures.** `magic_override`, `magic_invalid`, `magic_unknown`, `magic_overlay` (fixtures/programs), read by `src/app/magic.test.ts` through the store, and `e2e/magic.spec.ts` for the visible notes and warnings. The existing `heaps_magic`, `structures_magic` and `containers_priority` traces are unchanged. The gallery has no `it.todo` naming this ticket, so `gallery.test.ts` is unchanged.
  - **Open.** A comment cannot name a function, so a variable reused in two functions gets the same forced View in both. A forced View cannot name an attribute (`self.items`), since Labels are local names (ticket 14). The word list has no aliases (for example `list` for array), by design, so a misspelt word is reported rather than guessed at.
- **Mobile layout, dark mode and accessibility (ticket 28, D45): decided.**
  - **Breakpoint: 768 px** (Tailwind `md`, `max-md:` below it). Below it the page is one column. The two-column layout starts at 1024 px (`lg`), as before.
  - **Phone layout.** The Run, example and code-panel toggle row is above the editor; "Hide code" / "Show code" (`aria-expanded`, `aria-controls`) collapses the editor only, and the toggle is hidden from `md` up. The step bar (step buttons, Play, the step label and the scrubber, `data-testid="step-bar"`) is fixed to the bottom of the screen below 768 px and sits at the top of the right-hand column above it, with one set of controls for both. Speed and Share are a separate row in the page flow. `main` keeps 12 rem of bottom padding for the bar.
  - **Why the grid and the select are constrained.** The gallery select's width follows its longest example label (567 px), which made the layout viewport 583 px wide; mobile browsers then widen the page, and a fixed bar lands off-screen. The select is `max-w-full`, and the one-column grid is `grid-cols-[minmax(0,1fr)]`, so that nothing is wider than the phone.
  - **Swipe (`src/ui/swipe.ts`, pure; `src/ui/useSwipeSteps.ts`).** One finger, lasting at most 600 ms, moving at least 48 px and at least twice as far sideways as up or down. Swipe left steps forward, swipe right steps back. A touch that starts in the editor, a form control, or an element marked `data-no-swipe` (the Card body and the recursion tree, which scroll sideways) keeps its own gesture. A second finger cancels a swipe.
  - **Tap replaces hover.** On a touch screen a tap focuses the element tapped, and focus runs the same handlers as hover, so tapping elsewhere clears it. Chips already took focus. A call-stack row previews its Frame's Labels on focus and selects it on click. Heap cells and heap nodes, and tree nodes, are now focusable (`tabIndex`, `role="button"`, named). A tree node shows its `parent` in a `tree-detail` line while it has focus, since the title tooltip never shows on a phone. Index Labels have no hover of their own; they follow the Selected Frame and its preview, as before.
  - **Dark mode.** Follows the system by Tailwind's `dark:` variant (its default; `prefers-color-scheme`). `:root { color-scheme: light dark }` makes native controls and scrollbars dark. The SVG edges of trees, heaps and linked lists were a hard-coded `#404040`; they now use `currentColor` with a dark-aware text colour. CodeMirror bundles only a light theme, and its highlight colours are fixed; a highlight-style package would be a new dependency, which the brief rules out. So in the dark scheme the editor is painted light and inverted with `filter: invert(1) hue-rotate(180deg)` (`src/index.css`): lightness flips and hue is kept, so the syntax colours stay readable.
  - **Colour is never the only signal.** Read and written cells (outline style), the visited overlay (pattern and dotted border), the sorted region (tint and a thick edge), bands and the heap mapping were already two-signal (§18 tickets 12, 20, 21, 22). Nothing needed changing.
  - **Accessibility checks.** Every control has its name from its text or `aria-label`, and `e2e/mobile.spec.ts` asserts those names with `getByRole` (no axe, as asked). The step bar is reached and used from the keyboard (focus, Enter).
  - **Pyodide loading on phones.** While Pyodide or the tracer loads, the header shows a `progress` bar labelled "Loading Python" beside the stage text, and the text is bold (`Scene.loading`).
  - **Tests.** `src/ui/swipe.test.ts` (Vitest: the mapping, and which touches are ignored). `e2e/mobile.spec.ts`: 11 tests at the Pixel 7 device through `test.use` with `colorScheme: 'dark'`, in the existing Chromium project.
- **Code splitting (job 4; resolves the ticket 08 (b) build warning): decided.** The CodeMirror editor (`src/ui/Editor.tsx`, with `codemirror` and `@codemirror/lang-python`) is loaded with `React.lazy` behind a `Suspense` fallback, "Loading editor…", at the editor's height so the page does not jump. The main chunk is 340 kB and the editor chunk 465 kB, both minified, so the build no longer warns. The Pyodide worker is unchanged (61 kB, its own chunk); Pyodide itself comes from the CDN.
- **v1.1 tickets 30 to 42 (DESIGN.md open items triaged into `.scratch/v1.1/issues/`): decided and built.**
  - **Ticket 30.** Card titles never list `self` or `cls`; with no other pointing name the title is the key variable. Closes ticket 11's and ticket 27's `self` title notes.
  - **Ticket 31.** Set members are keyed on their uncapped Value, so members equal only past the 200-character cap stay separate. Closes that ticket 04 open item. Two `object()` members with the same repr still share one entry (opaque Values have no identity in the key).
  - **Tickets 35 and 36.** Exception messages are capped at 200 characters, and nested tuples and frozensets are cut at depth 100 (§9 rows; `Limits.max_exception_message`, `Limits.max_value_depth`; limits tests in `e2e/limits.spec.ts`). A 2,000-deep tuple no longer raises an untraced `RecursionError`. Closes those ticket 04 open items. The syntax-error and code-too-large messages are fixed text and are not capped.
  - **Ticket 32.** Written cells are outlined in tuple grids (compared cell by cell on the outer list) and dict grids (a key that is new or whose value changed), when the outer object is in the heap delta. An appended tuple row counts as written. Closes ticket 21 open item (a). Fixture `grids_tuple_writes`.
  - **Tickets 33 and 34.** The Entry fact has a `kinds` array parallel to `params` (`positional`, `varargs`, `kwonly`, `varkw`). The Call stub passes nothing for `*args` and `**kwargs`, and keyword-only parameters by keyword (it used to pass them positionally, a `TypeError`). `StaticHints.anyFunctionCalled` is dropped; the stub uses the runtime fact only. Every `___` in the code blocks Run (kept, now pinned by a test). Closes ticket 10 open items (a) to (c).
  - **Ticket 37 (D64).** `# viz:` comments are scoped to their enclosing function. Fixtures `magic_scope`, `magic_scope_invalid`. Closes ticket 23's scope item.
  - **Ticket 38.** An indexed string's Card text shows the Selected Frame's string when that Frame holds it, like its Labels; the Structure's size is the widest text any Frame holds. Identity and key are unchanged. Fixture `strings_outer_frame`. Closes the ticket 18 note.
  - **Ticket 39 (D65).** Not built as first decided: attribute-held containers are never Structure roots, so attribute usage has nothing to choose. Closes the attribute items of tickets 13, 14, 16 and 23 as "local names only". Reopen only with an ADR-0001 change that gives attribute-held containers Cards of their own.
  - **Tickets 40 and 41.** Kept: a record that holds a node draws it in the record's Card (pinned in `src/app/chips.test.ts`), and a heap over 200 items draws a tree as wide as its kept items, scrolling in its Card (pinned in `src/structures/heap.test.ts`). Closes ticket 17's record item and ticket 19 open items (a) and (b).
  - **Ticket 42 (D66).** For-loop targets over `range` derive bindings from the lower bound. Fixture `labels_for_range`. Closes ticket 14's for-loop item.
  - **Open (found in ticket 36; made cheaper in ticket 46, still open).** A list nested 2,000 deep (`t = [t]` in a loop) is traced in time that grows with the square of the depth (2.2 s on CPython for 2,000 levels, before and after v1.1), so in Pyodide it hits the 5 s timeout. Lists are Heap refs and are not cut by the depth bound; the cost is the per-Step walk of the reachable chain. Not a §9 limit, so it has a pytest (status ok on CPython) but no limits test. A fix would make the heap walk incremental.
  - **Tickets 43 to 45:** decided in the v1.1 tickets 43 to 51 entry below.
- **v1.1 tickets 43 to 51 (decided with the user, 2026-12-04).** Tickets 46 to 51 triage the §18 items that no ticket had closed.
  - **Ticket 43 (+ Add view).** Waits for graph drawing, so the picker offers graphs too. Blocked by ticket 44 and the drawing ticket after it.
  - **Ticket 44 (D68).** Detection rule and fixtures only (`graphs_adjacency_dict`, `graphs_adjacency_list`, `graphs_clone_node`, `graphs_shared_child`); `src/structures/graph.test.ts` pins every fixture's result. Known limit for the drawing ticket to settle: a list of lists of in-range ints (a DP table, a 0/1 grid) is also an adjacency list at the fallback tier, so it would list a graph in "View as" after the grid (pinned: `gallery_longest_common_subsequence`, `grids_overlay_bfs`, `grids_overlay_outside`, `grids_overlay_two_grids`, `magic_overlay`). `structures_tree_cycle` (a binary class with a cycle) becomes a node graph at the runtime tier. `analysis.ts` gained `lifetimeOf`, a helper that sweeps one Structure's lifetime.
  - **Ticket 45 (LLM explanation).** Set aside by the user, who may build it separately. The Claude API's TypeScript client is `@anthropic-ai/sdk` (browser use needs `dangerouslyAllowBrowser`); either it or a raw request is a new dependency or network call that needs the user's approval.
  - **Ticket 46 (D67).** Measured on CPython 3.14.10 on the development machine, full path → fast path: `for i in range(2000): t = [t]` on one line 3.9 → 3.1 s, on two lines 6.2 → 3.9 s; a 1,000-node linked list built and walked 13.8 → 10.6 s; `f(900)` with a 2,000-item global list 0.47 → 0.31 s. A pytest counts serialisations on the linked list (the fast path must save at least 90%). The quadratic shape remains, so the deep-list and 1,000-node cases still time out in Pyodide; the gallery's small inputs are unaffected.
  - **Ticket 47 (D69).** Closes the ticket 04 item on recursion through hidden lambdas: an uncaught one was already a `RecursionError` Step; a caught one now gets the notice. Fixture `recursion_caught_lambda`; `e2e/tracing_stopped.spec.ts`.
  - **Ticket 48 (D70).** Closes ticket 08 item (a)'s Value strip references. Hidden means the user hid the Structure's Card; greyed Cards and Chips count as on the canvas.
  - **Ticket 49 (D72)** and **ticket 50 (D71).** Fixtures `gallery_lru_fibonacci` and `grids_overlay_two_grids`. Close the ticket 27 stretch note and ticket 22 open item (b).
  - **Ticket 51 (drawing overlaps: Labels under curved arrows, `random` arrows, trie edge labels).** Deferred: the user will do front-end polish separately.
  - **Playwright port.** `playwright.config.ts` reads `PW_PORT` (default 4173), so parallel worktrees do not reuse one another's preview server.
