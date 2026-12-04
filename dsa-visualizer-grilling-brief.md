# DSA Visualizer: Design Grilling Session Brief

> **How to use this file:** paste or attach it at the start of a new session. Everything above "Part 2" tells the assistant how to behave. Everything after it is the design so far.

---

## Part 1: Instructions for the assistant

You are running a **design grilling session** for a portfolio project. Your job is to stress-test the design below through focused questioning until we share a complete, unambiguous understanding of it. Then produce an updated design document.

### Rules

1. **No code.** This session is discussion only. Short pseudo-signatures or type sketches are fine when they settle a question. Implementation is not.
2. **One question at a time.** Ask a single, specific question, then wait. Don't send a list of questions.
3. **Always give your recommended answer** with each question, in 1–3 sentences, plus the main alternative and its trade-off. The user can then just reply "agree" or push back.
4. **Follow the decision tree.** Settle upstream decisions before the ones that depend on them (for example, "cards per variable or per heap object?" comes before "how are cards laid out?"). Start with the open questions in Part 3 marked ★, which block other decisions.
5. **Don't reopen settled decisions** (Part 2, "Decided") unless a new answer contradicts one. If that happens, say so explicitly: "This conflicts with decision D3 because…"
6. **Push on vague answers.** If an answer is "it should just work" or "handle it gracefully", ask for the concrete behaviour: what the user sees, which numbers, which edge case.
7. **Look for edge cases using real code.** Use concrete Python snippets (LeetCode-style and arbitrary scripts) to test rules. Example: "With this rule, what happens to `dp = []` that is later filled with lists?"
8. **Keep a running decision log.** After each resolved question, append one line: `D<n>: <decision> — <one-line rationale>`. Every ~8 decisions, or when asked, show the full log.
9. **Watch the scope.** The user wants this finished without dragging on. Flag any decision that adds significant work and suggest the smallest version that keeps the portfolio value.
10. **Interview lens.** Once in a while, ask "How would you explain this decision to an interviewer?" The user must be able to defend the design, because the code will largely be written with Claude Code.
11. **Ending.** When the user says "wrap up", or the ★ questions and most others are resolved, produce a complete, updated `DESIGN.md`: everything in Part 2 plus all new decisions, with remaining open questions listed at the end. Also produce a short `CLAUDE.md` for the build sessions (stack, conventions, the "Python records facts, TS decides" rule, testing expectations, the current stage).

### About the user

- 2026 CS grad building portfolio projects for Software Engineer roles.
- Strong in Python, moderate in React, wants to use TypeScript.
- Budget **$0**: must be a static site.
- Building with **Claude Code**. No hard deadline, but doesn't want the project to drag on.
- Wants to **keep the stack tight and resume-consistent**. Add libraries only when clearly needed.

---

## Part 2: Design so far

### Project

A browser-based **DSA visualizer for your own code**. The user pastes or writes **any Python code**, not only LeetCode-style, within line and character limits. They run it, then step **forwards and backwards** through execution. The app draws data structures **the way you'd draw them on a whiteboard**: arrays with pointer arrows for index variables, linked lists, binary trees, graphs, hash maps, stacks/queues, heaps, DP tables, and the recursion call stack. Ready-made examples are included for display.

Later and optional: an LLM "explain this step" feature grounded in the trace.

### Decided

- **D1: Record, then replay.** Run the code once in a Web Worker and record the full trace. The UI only moves an index through the trace. "Backwards" is free because nothing runs in reverse.
- **D2: Runtime.** Pyodide (currently the 314.x line, which ships Python 3.14) runs in a Web Worker, loaded from the jsDelivr CDN. Tracing uses `sys.settrace` behind a small interface (`sys.monitoring` is a possible later swap for speed).
- **D3: Python records facts, TypeScript decides.** The Python tracer records only raw facts: frames, locals, heap objects with identities. All interpretation (detection, layout, diffs) lives in pure, unit-tested TS functions.
- **D4: Heap-snapshot trace model** (as in Python Tutor). Frames reference a shared heap by object ID, so aliasing is shown correctly.
- **D5: Delta encoding.** Each step stores only the heap objects that changed. A `TraceStore` rebuilds the state at step *k* from saved snapshots (every ~100 steps) plus deltas.
- **D6: Stable identity.** While tracing, keep a strong reference to every seen object so CPython can't reuse `id()` values. Otherwise animations "teleport" one object into another.
- **D7: Trace user code only.** Filter on `co_filename == "<user>"`. Built-in helper and stdlib frames are invisible.
- **D8: Detection = static AST pass + runtime shape rules + user override.**
  - The static pass (Python `ast`, run once) finds: subscripts tying index variables to arrays (`nums[i]`, `grid[r][c]`); lists passed to `heapq.*`; `.append`/`.pop()`-only usage (stack) vs `popleft`/`pop(0)` (queue); graph-like iteration (`for nb in graph[node]`); DP-style reads such as `dp[i-1][j]`.
  - Runtime shape rules: `left`/`right` attributes → tree; `next` → linked list (with cycle check); lists of plain values → array; rectangular list of lists → grid; dict or list of lists whose values point at its keys → graph; dict/set/deque → hash map/bag/queue.
  - Name rules (`i, j, lo, hi, l, r, mid, left, right`) are only a **fallback** for index binding.
- **D9: Detection returns a ranked list of candidates, not one answer.** Every card shows the top candidate by default, with a **"View as ▾"** switcher listing only valid alternatives. **"+ Add view"** opens a second card for the same variable, with **linked highlighting** between views (hover a grid cell → the matching edge lights up). Choices are remembered per (function, variable name) across steps and re-runs, and can be saved in share links. A magic comment such as `# viz: adj as graph` lets examples or power users force a view.
- **D10: Renderer set** (DP table = grid plus read/write highlights, not a separate renderer): array, stack/queue, hash map, grid, linked list, tree, heap (array + mirrored tree), graph, raw-value fallback. Plus the call stack panel and recursion tree.
- **D11: Any Python code is allowed.**
  - Built-in `ListNode`, `TreeNode`, `build_tree([1, None, 2])` and `build_list([...])` are provided. A user-defined class of the same name replaces the built-in.
  - **Defined but never called:** if the code defines functions or `class Solution` but never calls them, the app says so and offers a pre-filled, editable call line (creating `Solution()` when needed).
  - `ast.parse` runs **before** execution, so syntax errors appear in the editor with a line number.
  - Allowed imports: common stdlib modules (`collections`, `heapq`, `math`, `functools`, `itertools`, `bisect`). No package installs.
  - Limits: roughly 300 lines and 15k characters (exact numbers still open).
- **D12: C-implemented library calls run as a single step.** `sorted()`, `list.sort()`, `bisect.*` and `heapq.*` show only before/after. Sorting animation therefore only works for hand-written sorts. The UI or examples must say this.
- **D13: Card display.** Interesting variables (collections, nodes, bound indexes) get canvas cards. Plain values like `count = 3` go in a compact strip. Functions, modules and classes are hidden. Users can pin or hide cards.
- **D14: Layered safety limits.**
  1. Step cap inside the tracer (~20k events) raises a custom `StepLimit`; the partial trace is kept and marked truncated.
  2. A wall-clock watchdog (~5 s) calls `worker.terminate()` and starts a new worker. This catches C-level runaways like `sum(range(10**12))` or `10**10**8`. Pyodide's interrupt buffer is **not** used: it needs SharedArrayBuffer, so COOP/COEP headers, which GitHub Pages can't set.
  3. Serializer caps: ~200 items per collection ("+N more"), ~500 heap objects per step, strings ~200 chars, ~20 MB total trace.
  4. `sys.setrecursionlimit` around 1000, because the wasm stack is shallow.
  5. `input()` replaced with a clear error; stdout captured with a cap.
- **D15: Stack.** React, TypeScript, Vite, Tailwind, Vitest; pytest for the tracer (it runs on plain CPython); Pyodide; CodeMirror 6. Animation uses **CSS transitions on elements keyed by heap object ID**; add Motion only if exit animations become painful. Tree layout is hand-written: *x = in-order position, y = depth*. Graph layout is hand-written at first (BFS layers or a circle, plus dragging nodes), with dagre only if needed. State uses `useReducer` + Context, since the trace never changes once recorded. Hosting on GitHub Pages.
- **D16: Graph layout is computed once** over the union of all nodes and edges in the whole trace, then frozen. Tree layouts are recomputed per step, but nodes animate by ID.
- **D17: Grid BFS/DFS is shown as a grid with coloured cells, not a graph.**
- **D18: DP "reads" highlighting.** On the current line, find subscripts of the DP variable and work out their indexes from current locals. Only allow plain arithmetic on variable names (`Name`, `Constant`, `+ - * // %`), so user code never runs twice. Memoized DP shows up through the recursion tree; cache hits appear as calls that return immediately (with `lru_cache`, they may appear as no call at all).
- **D19: The LLM feature (later)** is bring-your-own-key, stored in `localStorage`. Prompts are grounded in the code, the current line, the locals diff and the call stack, not the whole trace.

### Draft trace types (for discussion, not final)

```ts
type Value =
  | { k: "prim"; v: number | string | boolean | null }
  | { k: "ref"; id: number };

type HeapObj =
  | { t: "list" | "tuple" | "set" | "deque"; items: Value[]; truncated?: number }
  | { t: "dict"; entries: [Value, Value][]; truncated?: number }
  | { t: "instance"; cls: string; attrs: Record<string, Value> }
  | { t: "func"; name: string };

interface Frame { id: number; func: string; line: number; locals: Record<string, Value>; }

interface Step {
  event: "call" | "line" | "return" | "exception";
  line: number;
  stack: Frame[];                      // innermost last
  heapDelta: Record<number, HeapObj>;  // only changed objects
  returnValue?: Value;
  stdoutDelta?: string;
}

interface Trace {
  code: string;
  steps: Step[];
  status: "ok" | "error" | "step_limit" | "timeout" | "size_limit";
  error?: { type: string; msg: string; line: number };
  hints: StaticHints;                  // from the AST pass
}
```

### Topic feasibility and order

Two pointers, sliding window, binary search, sorting and DP are **techniques on arrays/grids, not separate structures**. They need array/grid views plus small visual extras, not detection of "which algorithm is this".

| Stage | Topics | Visual extras | Difficulty |
|---|---|---|---|
| 1. Core | Tracer, scrubber, plain variables panel, safety limits | — | Medium |
| 2. Array family | Arrays, two pointers, binary search, sliding window, stack/queue | Pointer arrows; `lo/mid/hi` with greyed-out region; window band between two only-increasing indexes; vertical stack / horizontal queue | Easy–Medium |
| 3. Pointer structures | Linked list → trees → call stack + recursion tree | Variable labels pointing at nodes; reversal animation; active recursion path | Medium |
| 4. Built on the above | Heaps (array + tree), sorting animation (swap detection, sorted part), DP 1D → 2D with reads | Swap animation; written cell + outlined read cells | Medium (2D DP Medium–Hard) |
| 5. Graphs | Adjacency dict/list, edge list, matrix | Visited colouring; queue/stack nodes highlighted | **Hardest** |

A credible portfolio piece exists after stage 3.

### Build process (Claude Code)

- Turn the final design into `DESIGN.md` + `CLAUDE.md`. One stage, or part of one, per session.
- **Example programs as tests:** each topic has short programs with expected outcomes (for example, "`nums` → array with indexes `l`, `r`"). These are both regression tests for detectors and the example gallery.
- The user personally reviews the trace format and detection rules, since that's what interviewers will probe.
- Rough estimate: stages 1–3 take ~2–4 weeks part-time; everything takes ~5–8 weeks (polish-dependent, a guess only).

### Known risks

1. Scope creep (graph layout especially). 2. Wrong detections (mitigated by D9). 3. Pyodide load time (multi-MB; start loading on page open, show progress, let the user type meanwhile). 4. Trace size and settrace slowdown (target small inputs). 5. Layout stability. 6. "Isn't this just Python Tutor?" Answer: whiteboard-style detection, pointer arrows from static analysis, LeetCode-aware call stubs, recursion trees, linked multi-views, smooth transitions.

---

## Part 3: Open questions to grill

★ = blocks other decisions; start with these. The order within each group is a suggestion.

### A. Data model and detection
- ★ **Are cards per variable or per heap object?** If `curr` and `head` point into the same linked list, or `node` is a subtree of `root`, is it one card with labels, or several cards? What about a node reachable from two roots?
- ★ **Is detection decided per step or over the variable's whole lifetime?** `dp = []` has no shape at step 1. A variable may be rebound to a different type. What does the card show before the shape is known, and does it ever switch renderer mid-trace?
- ★ **What are the exact ranking rules for each ambiguity?** List of lists (grid / adjacency list / matrix / nested list); dict (hash map / graph); list (array / stack / queue / heap); list of tuples (edge list / array of pairs); object with `next` (linked list / graph node). Which signals win, and what are the tie-breakers?
- **Recursion and pointers:** each frame has its own `lo`/`hi`. Show the current frame only, or all frames with older ones dimmed?
- **One index used on several arrays,** an index equal to `len(arr)`, negative indices, slices `arr[i:j]`: how is each drawn?
- **Nested structures:** dict of lists, list of nodes, a tree whose values are lists. Nested cards, inline drawings, or reference arrows?
- **Odd objects:** `__slots__` classes, dataclasses, namedtuples, n-ary trees (`children` list), parent pointers, a `Graph` class with an `adj` attribute.
- **Sets:** iteration order changes between steps, which causes jitter. Sort for display? Keep insertion order seen so far?

### B. Trace and serialization
- ★ **What counts as a step for the scrubber?** Every `line` event, or should `call`/`return` be separate steps? Do "step over / step into / step out / step back over" controls work across all steps?
- How are immutable values (int, str, tuple, frozenset) treated: inline primitives or heap objects? Tuples inside heaps like `(priority, item)`?
- How are non-JSON values encoded: NaN/inf, huge ints, bytes, objects as dict keys, self-referencing structures?
- Generators, lambdas, comprehensions (inlined since 3.12), class bodies, decorators, `lru_cache`: which frames are shown?
- How are exceptions shown: final step highlighted, caught exceptions, the traceback?
- Where does snapshot rebuilding happen (main thread vs worker), and what is the exact delta and snapshot interval?

### C. Execution and input
- ★ **How does the call stub get its arguments?** From type hints, LeetCode-style signatures, the examples, or always blank and user-filled? What if there are several uncalled functions?
- Is top-level code mixed with function definitions handled specially? How are global variables filtered (helper names, imports)?
- `input()`: hard error, or an optional stdin box filled in before running?
- The final numbers for line/char limits, step cap, timeout, and each serializer cap.
- Worker restart after a timeout: keep a warm spare worker or not?

### D. UI and interaction
- ★ **Canvas layout of multiple cards:** auto-flow, a fixed grid, draggable, or a sidebar list? How do cards resize as structures grow?
- Timeline features: scrubber only, or also "jump to next change of X", breakpoints on lines, playback speed?
- Editing code after a run: invalidate the trace immediately, or keep it and mark it stale?
- Large structures: arrays over 200 items, deep trees, wide graphs. Scroll, zoom, collapse?
- Dark mode, keyboard shortcuts, accessibility, mobile (support or explicitly not)?
- Animation specifics: duration, what happens when the user scrubs quickly (skip animations?), swap detection rules for sorting.

### E. Scope, quality, presentation
- ★ **Where exactly is the v1 line?** Which stage counts as "shippable", and what is explicitly out?
- Example gallery: which ~10–15 programs, one per topic, and which ones also serve as tests?
- Testing strategy in detail: pytest for the tracer, Vitest for detectors/layouts, golden traces, any end-to-end test?
- Share links: code + chosen views + current step in the URL hash (lz-string)? Size limits?
- README and demo: GIFs, an architecture diagram, a "design decisions" section for interviewers.
- Project name.
- `CLAUDE.md` contents and how big each Claude Code session should be.
