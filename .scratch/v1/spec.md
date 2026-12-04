# Spec: AlgoVisualizer v1

Status: ready-for-agent

Source of truth for behaviour: `DESIGN.md` (decisions D1–D53). Vocabulary: `GLOSSARY.md`. Architecture constraints: `docs/adr/0001`–`0004`.

## Problem Statement

When I practise data structures and algorithms in Python, I can't see what my code is doing. I mentally simulate pointers, indexes, recursion and table fills, and when the answer is wrong I fall back on print statements that dump nested lists and object addresses. Existing step-through tools show every variable as a separate box with arrows between them, which doesn't look like the whiteboard drawing I'd actually make: a linked list with `prev` and `curr` on its nodes, an array with `lo`, `mid` and `hi` under the cells, a DP table with the cells being read outlined. They also can't step backwards cheaply, and they don't understand LeetCode-style code that defines a `Solution` class but never calls it.

## Solution

A browser app where I paste or write any Python code (within size limits), press Run, and then step forwards and backwards through the whole run. The code runs once in the background and every Step is recorded, so moving through time is instant in both directions. The app works out which data structures my code is using and draws each one as a whiteboard-style Card: arrays with index Labels, strings I index into, stacks, queues, hash maps, grids and DP tables with read highlights, linked lists, binary trees, n-ary trees, tries, heaps, and a record view for other objects, plus the call stack and a recursion tree. If it guesses a View wrong I can switch it. If my code defines functions but never calls them, it offers a ready-made Call stub with sample arguments. It works on desktop and on phones, runs entirely in the browser, and I can share a link that reopens my code at the same Step.

## User Stories

### Writing and running code

1. As a learner, I want to type or paste any Python code into an editor, so that I can visualize my own solutions rather than only canned examples.
2. As a learner, I want the editor to have Python syntax highlighting and line numbers, so that my code is easy to read and Steps can point at lines.
3. As a learner, I want to start typing while the Python runtime is still loading, with visible loading progress, so that the large download doesn't block me.
4. As a learner, I want syntax errors shown in the editor at the right line before anything runs, so that I can fix them immediately.
5. As a learner, I want a clear message when my code is over 300 lines or 15,000 characters, so that I know why Run is disabled.
6. As a learner, I want to use `collections`, `heapq`, `math`, `functools`, `itertools` and `bisect`, so that typical LeetCode solutions work unchanged.
7. As a learner, I want a clear error when I import something that isn't available, so that I don't wonder why it failed.
8. As a learner, I want built-in `ListNode`, `TreeNode`, `build_list` and `build_tree` helpers, so that linked-list and tree problems work without boilerplate.
9. As a learner, I want my own `ListNode` or `TreeNode` class to replace the built-in one, so that my exact LeetCode code runs as written.
10. As a learner, I want `input()` to fail with a clear message telling me to put values in the code, so that I'm not stuck waiting for input that can't come.
11. As a learner, I want printed output captured and shown, so that print debugging still works alongside the drawing.

### Call stubs

12. As a learner, I want the app to notice when my code defines functions or a `Solution` class but never calls anything, so that pressing Run isn't a silent no-op.
13. As a learner, I want it to propose a call to the right Entry function (the one nothing else calls), so that helper methods aren't picked by mistake.
14. As a learner, I want a dropdown when there are several possible Entry functions, so that I can choose which one to run.
15. As a learner, I want sample arguments filled in from my type hints (for example, a list of ints, a linked list, a tree, a grid, a string), so that I can run a LeetCode signature with one click.
16. As a learner, I want sample arguments guessed from parameter names like `nums`, `target`, `head`, `root`, `grid`, `s` and `k` when there are no type hints, so that untyped code also gets a useful stub.
17. As a learner, I want arguments the app can't guess to show as highlighted placeholders that block Run, so that I never run with nonsense input.
18. As a learner, I want the Call stub inserted as normal, editable code, so that I can change the inputs freely.
19. As a learner, I want a `Solution()` instance created automatically in the stub when the Entry function is a method, so that class-based solutions just work.

### Stepping through time

20. As a learner, I want a scrubber over the whole run, so that I can jump to any Step.
21. As a learner, I want step forward and step back buttons, so that I can move one Step at a time in either direction.
22. As a learner, I want step over and step out, each also in reverse, so that I can skip or rewind whole function calls.
23. As a learner, I want the current line highlighted in the editor, so that I can see which code produced the current state.
24. As a learner, I want a function's return to be its own Step showing the return value, so that I can see what each call produced.
25. As a learner, I want one-line loops and comprehensions to count as one Step, so that `[x*x for x in range(1000)]` doesn't flood the timeline.
26. As a learner, I want play and pause with speeds from 0.5× to 4×, so that I can watch the algorithm run like an animation.
27. As a learner, I want "previous change" and "next change" buttons on each Card, so that I can jump straight to the Steps where that structure changed.
28. As a learner, I want to click a line number to play forward until that line runs, so that I can reach the interesting part quickly.
29. As a learner, I want keyboard shortcuts (arrows to step, Shift+arrows to step over, Space to play), so that I can move through the run without the mouse.
30. As a learner, I want to swipe left and right on my phone to step, so that stepping is comfortable on a touch screen.

### Cards, Structures and Labels

31. As a learner, I want each data structure drawn as one Card, with my variables shown as Labels pointing into it, so that the picture matches how I'd draw it on a whiteboard.
32. As a learner, I want two variables that refer to the same list to appear as two names on one Card, so that aliasing is obvious.
33. As a learner, I want `head` and `curr` on the same linked list to be Labels on its nodes, so that I can watch the pointer move.
34. As a learner, I want two linked lists that share a tail to appear as one Card with both heads labelled, so that the shared nodes are visible.
35. As a learner, I want a linked-list reversal to stay one Card for the whole run and animate within it, so that cards don't split and merge as I scrub.
36. As a learner, I want merging two sorted lists to show as one Card with two chains that link up, so that I can follow the merge.
37. As a learner, I want `dp = []` to be drawn as an (empty) grid from its first Step when it later becomes a table, so that its View never switches partway.
38. As a learner, I want plain values like `count = 3` in a compact Value strip rather than on Cards, so that the canvas holds only interesting things.
39. As a learner, I want functions, classes, modules and the built-in helpers hidden, so that the display shows only my data.
40. As a learner, I want each Card's title to list the variables that point at it in the selected function call, so that I know what I'm looking at.
41. As a learner, I want Cards to appear in the order their structures first appear and never jump around, so that I don't lose my place while scrubbing.
42. As a learner, I want a Card whose structure is no longer reachable to stay in place, greyed out, so that the layout doesn't shift.
43. As a learner, I want each Card sized for its largest state in the run, scrolling inside past a maximum, so that Cards never resize while I scrub.
44. As a learner, I want to pin or hide Cards, so that I can focus on what matters.
45. As a learner, I want only the selected function call's Labels drawn, with the innermost call selected by default, so that deep recursion doesn't clutter the drawing.
46. As a learner, I want to click a Frame in the call stack to see that call's Labels, and hover a Frame to preview them faded, so that I can inspect any level of recursion.
47. As a learner, I want a container that holds nodes, such as a BFS queue of tree nodes, to be its own Card showing Chips with each node's value, so that I can see what's queued.
48. As a learner, I want hovering (or tapping) a Chip to highlight the matching node on its own Card, so that I can connect the queue to the tree.
49. As a learner, I want a dict of lists drawn as a hash map with mini arrays inside its cells, so that grouped data reads naturally.
50. As a learner, I want deeply nested data collapsed to text after two levels, so that Cards stay readable.

### Arrays, strings and indexes

51. As a learner, I want lists drawn as arrays with my index variables as Labels under the cells they index, so that two-pointer and binary-search code is easy to follow.
52. As a learner, I want an index equal to the array's length shown on a ghost cell just past the end, so that `hi = len(nums)` binary search is drawn correctly.
53. As a learner, I want an index further out of range shown at the edge with its value, so that off-by-one bugs are visible instead of hidden.
54. As a learner, I want negative indexes drawn on the real cell they refer to, labelled with their value, so that `nums[-1]` makes sense.
55. As a learner, I want slices like `arr[i:j]` shown as a band over the cells when that line runs, so that windows are visible.
56. As a learner, I want an index used on several arrays to label each of them, so that merge-style code shows both positions.
57. As a learner, I want an index passed into a helper function to still label the right array even if the helper calls it something else, so that helpers don't break the drawing.
58. As a learner, I want strings I index into (`s[r]`) drawn as arrays of characters with Labels, so that sliding-window problems on strings are visualized.
59. As a learner, I want the cells my current line reads (for example `nums[i+1]` or `dp[i-1][j]`) outlined, so that I can see which values feed the computation.
60. As a learner, I want written cells and read cells to look different by outline style, not only by colour, so that the difference is clear to everyone.

### Detection and Views

61. As a learner, I want a list used with `heapq` drawn as a heap (array plus mirrored tree), so that heap operations are understandable.
62. As a learner, I want a list I only `append` to and `pop()` from (peeking with `stack[-1]` allowed) drawn as a vertical stack, so that stack and monotonic-stack problems look right.
63. As a learner, I want a `deque`, or a list I `pop(0)` from, drawn as a horizontal queue, so that BFS reads naturally.
64. As a learner, I want a list of lists of numbers drawn as a grid, ragged rows included, so that matrices, DP tables and Pascal's triangle display well.
65. As a learner, I want a list of same-length tuples drawn as an array with tuple cells, so that interval problems read naturally.
66. As a learner, I want dicts, Counters and defaultdicts drawn as hash maps, so that counting and lookup code is clear.
67. As a learner, I want a memo dict keyed by `(i, j)` offered as a grid, so that top-down DP can be seen as a table.
68. As a learner, I want sets to keep the order items first appeared in, so that the display doesn't jitter.
69. As a learner, I want a set of `(r, c)` pairs that index a grid shown as coloured visited cells on that grid, so that grid BFS/DFS is visualized.
70. As a learner, I want nodes with `next` drawn as linked lists, with `prev` drawn as a doubly linked list, `random` as extra curved arrows, and cycles as an arrow back, so that every common list problem looks right.
71. As a learner, I want nodes with `left`/`right` drawn as binary trees, `children` lists as n-ary trees, and `children` dicts as tries with labelled edges, so that tree and trie problems look right.
72. As a learner, I want node classes with unusual attribute names still recognised by their shape, so that my own node classes work.
73. As a learner, I want any other object (a dataclass, an `LRUCache` class) shown as a record of its attributes, so that nothing is invisible.
74. As a learner, I want a "View as ▾" menu listing only Views that fit the structure for the whole run, so that I can fix a wrong guess without being offered nonsense.
75. As a learner, I want my View choice remembered across Steps and re-runs, so that I don't have to choose again.
76. As a learner, I want to force a View with a `# viz: x as grid` comment, so that I can control the drawing in code.

### Call stack, recursion and exceptions

77. As a learner, I want a call stack panel showing each active function call and its arguments, so that I understand where I am.
78. As a learner, I want a recursion tree that grows as calls happen and highlights the active path, so that I can see the shape of the recursion.
79. As a learner, I want `lru_cache` hits to show as calls that return immediately (or no call), so that memoization is understandable.
80. As a learner, I want an uncaught exception to be the final Step, with the line underlined in red and the error type and message in a banner, so that I can see exactly where it failed.
81. As a learner, I want to scrub back from an exception through all earlier Steps, so that I can find what caused it.
82. As a learner, I want a caught exception marked on the Step where it was raised, followed by the Step in the `except` block, so that error handling is visible.

### Sorting and animation

83. As a learner, I want changes to animate smoothly when I step, so that I can see what moved.
84. As a learner, I want swapped or shifted array cells to slide to their new positions, so that hand-written sorts are animated.
85. As a learner, I want cells already in their final sorted position shaded, so that I can see the sorted region grow.
86. As a learner, I want fast scrubbing to skip animations and land on the end state immediately, so that the UI stays responsive.
87. As a learner, I want the app to say that built-in sorts (`sorted`, `list.sort`) and `heapq`/`bisect` calls happen in a single Step, so that I understand why they aren't animated.

### Limits and failures

88. As a learner, I want runaway loops stopped after 20,000 Steps with the partial run still scrubbable and marked as cut off, so that I can see what the loop was doing.
89. As a learner, I want code that hangs inside a built-in call stopped after 5 seconds, with a clear message while Python restarts, so that the page never freezes.
90. As a learner, I want collections over 200 items shown with "+N more", long strings truncated, and oversized runs stopped at 20 MB with a clear message, so that the browser stays responsive.
91. As a learner, I want deep recursion past 1,000 levels to raise a normal `RecursionError` Step, so that it behaves like Python.
92. As a learner, I want large printed output truncated with a marker, so that it doesn't freeze the page.

### Editing after a run

93. As a learner, I want the drawing to stay scrubbable after I edit the code, with a "Code changed. Run again" banner, so that fixing a typo doesn't wipe what I was looking at.
94. As a learner, I want the current-line highlight turned off while the run is stale, so that it never points at the wrong line.
95. As a learner, I want my View choices kept when I re-run, wherever the same structures still exist, so that iterating on code is smooth.

### Gallery and sharing

96. As a learner, I want a gallery of about 15 ready-made examples covering every topic, so that I can see what the app does before writing code.
97. As a learner, I want to share a link that contains my code, View choices, pinned and hidden Cards, and the current Step, so that someone else sees exactly what I see.
98. As a link recipient, I want the link to run the code automatically and open at the saved Step, so that I don't have to do anything.
99. As a learner, I want a warning when a share link is very long, so that I know some chat apps may cut it off.

### Platform

100. As a learner on a phone, I want the full app in a single column with a fixed bottom bar for the scrubber and step buttons, so that I can use it away from a desk.
101. As a learner on a phone, I want tapping to do what hovering does on desktop, so that Chips, Frames and Labels still work.
102. As a learner, I want dark mode that follows my system setting, so that the app is comfortable to use.
103. As a keyboard user, I want every control reachable and labelled, so that I can use the app without a mouse.
104. As a portfolio visitor, I want the site to load from a public URL at no cost to the owner, so that the project can stay online indefinitely.

### Maintainer

105. As the maintainer, I want every tracer behaviour, detection rule and safety limit covered by automated tests, so that changes made with Claude Code don't silently break the app.
106. As the maintainer, I want deployment to happen only after all tests pass, so that a broken build never goes live.
107. As the maintainer, I want golden Trace fixtures regenerated by a script and reviewed as diffs, so that changes to the trace format are deliberate.

## Implementation Decisions

### Architecture

- **Record, then replay** (ADR-0002). User code runs once in a Web Worker under the tracer; the UI only moves an index through the recorded Trace and never runs user code again.
- **Python records facts, TypeScript decides** (ADR-0003). The Python side records Frames, locals, Heap objects with stable identities, and static facts from the AST. Structure grouping, detection, Labels, layout, highlights, diffs, navigation and Call stub argument choice are pure TypeScript.
- **Structures and Views are worked out over the whole Trace, never per Step** (ADR-0001). A Card never splits, merges or switches View while scrubbing.
- **Timeout by watchdog only** (ADR-0004). No SharedArrayBuffer, no COOP/COEP headers, no Pyodide interrupt buffer.

### Modules

1. **Tracer (Python, runs in Pyodide and on plain CPython 3.14).** One entry point: given the code and the limits, return a Trace. Internally:
   - *Static analyser:* parses the code first (syntax errors reported with a line number), blocks imports outside the allowed list and blocks `js`, `pyodide` and `micropip`, and records static facts: Index bindings per function (array subscripts, grid subscripts, string subscripts), container usage per variable (`heapq.*`, `append`, `pop()`, `pop(0)`, `popleft`, `insert(0, …)`, constant negative reads), `# viz:` comments, and candidate Entry functions (functions and `Solution` methods no other user code calls) with their parameter names and type-hint text. It records facts only; it never picks a View or a sample value.
   - *Recorder:* `sys.settrace` behind a small interface, user-code frames only (`<user>` filename). Steps are `line`, `return` and `exception` events; `call` is not a Step. Consecutive same-line events in one Frame merge. Lambda, generator-expression and class-body frames are hidden; their work belongs to the calling line. Only the first exception event of each raise is kept, with a `caught` flag. Keeps a strong reference to every seen object so identities stay stable. Replaces `input()` with a clear error. Captures stdout with a cap. Sets the recursion limit.
   - *Serializer:* converts values and changed Heap objects into the Trace format, applying the caps.
   - *Built-in helpers:* `ListNode`, `TreeNode`, `build_list`, `build_tree`, shadowed by user classes of the same name.
2. **Trace format (the contract between Python and TypeScript).** As drafted in DESIGN.md §4. Key points: immutable values (primitives, tuples, frozensets) are inline, never Heap objects; tuples may hold references; big ints, NaN/±inf and unsupported values (bytes, functions, modules) have their own tagged forms; Heap objects are lists, sets, deques, dicts (with an optional subclass name such as Counter) and instances (attributes from `__dict__` or `__slots__`); each Step stores the full Frame stack, only the changed Heap objects, an optional return value, optional exception info and optional stdout; the Trace has a status (`ok`, `error`, `step_limit`, `timeout`, `size_limit`), an optional error with line, and the static facts. The exact shape of the static facts is finalised in stage 1 session 1.
3. **Runtime bridge (worker side).** Loads Pyodide (314.x) from jsDelivr when the page opens, reports loading progress, runs the tracer, reports progress every 1,000 Steps, and sends the finished Trace in one message.
4. **Runtime controller (main-thread side).** Starts runs, enforces the 5-second watchdog by terminating the worker, restarts a fresh worker in the background, and reports the run outcome to the app store. No spare worker.
5. **TraceStore.** Rebuilds the full heap and Frames at any Step from a snapshot every 100 Steps plus deltas.
6. **Analysis (pure TypeScript, runs once per Trace on the main thread).**
   - *Structure grouping:* groups Heap objects connected at any point in the Trace into Structures (union of all links); containers of containers are one Structure; containers of nodes are separate Structures; indexed strings are Structures keyed by variable. Computes each Structure's identity key (the function and variable of its first Label) and its lifetime and reachability per Step.
   - *Detection:* produces ranked Candidates per Structure using the priority `# viz:` comment > static usage > runtime shape > name hints > default, with every Candidate valid across the whole lifetime. Rules as in DESIGN.md §6 (lists, dicts, sets, objects).
   - *Labels:* resolves Index bindings through the Selected Frame's locals onto the right Card; handles ghost cell, out-of-range markers, negative indexes, slice bands and grid row/column Labels; pointer Labels on nodes.
   - *Read highlights:* evaluates subscripts on the current line using only names, constants and `+ - * // %`, for every array and grid Card.
   - *Layout:* binary trees by in-order position and depth; n-ary trees and tries by leaf order; linked lists with multiple chains, `prev`, `random` and cycles; grids; heaps as array plus mirrored tree; Card sizes as the maximum over the lifetime with a cap.
   - *Diffs:* per-Structure change Steps (for change jumps and animation); array cell matching by value when contents are rearranged; the sorted region (cells holding their final value and never changing again).
   - *Navigation:* step over, step out, their reverses, next/previous change of a Structure, run-to-line target.
   - *Call stub builder:* picks the default Entry function and maps type-hint text, then parameter names, to sample arguments (about 10 type patterns), leaving unknown ones as blocking placeholders.
   - Move analysis into the worker only if profiling shows it takes more than about 100 ms.
7. **App store (the main TypeScript test seam).** A pure reducer over app state plus a pure selector that produces the **Scene** for the current state. State includes the code, run status, loading progress, the Trace and its analysis, the current Step, play state and speed, the Selected Frame and hovered Frame, View choices and pin/hide state by identity key, and the stale flag. Actions include: code edited, run requested, run progress, Trace received, run failed or timed out, step forward/back, step over/out (both directions), jump to Step, play/pause/set speed, animation tick, change jump on a Card, run to line, select Frame, hover Frame, choose View, pin/hide Card, insert Call stub, choose Entry function, import share link. The Scene is a plain, serialisable description of what is drawn now: ordered Cards (identity key, title, View, Candidates, greyed or not, size) with their View-specific content (cells, nodes, edges, Labels, Chips, bands, read/write highlights, overlays, sorted region), the Value strip, the call stack with the Selected Frame, the recursion tree, the current line (absent when stale), stdout, and banners (error, truncation, stale, timeout, restarting, long share link).
8. **Share link codec.** Encodes code, View choices, pin/hide state and the current Step into the URL hash with `lz-string`, and decodes it back. Opening a link triggers a run and lands on the saved Step.
9. **UI components (React).** Draw the Scene and dispatch actions; no logic of their own. Editor (CodeMirror 6) with syntax-error markers, current-line highlight, gutter run-to-line, and the Call stub prompt; canvas of Cards with one renderer per View; Value strip; call stack panel; recursion tree; timeline controls and keyboard shortcuts; banners; gallery picker; share button. CSS transitions on elements keyed by Heap object ID (and by matched cell for arrays), 250 ms, shortened during play, skipped while scrubbing. Single-column layout with a fixed bottom bar on narrow screens, tap replacing hover, swipe to step. Dark mode via system preference.
10. **Gallery.** About 15 example programs (DESIGN.md §14), each with its expected outcome, used both as UI examples and as tests.
11. **Deployment.** Client-only SPA on Cloudflare Workers Static Assets, set up per Cloudflare's React + Vite Workers guide (Cloudflare Vite plugin, Wrangler configuration). GitHub Actions runs all test suites and deploys with `wrangler deploy` on the main branch only when they pass.

### Limits (flagged as deliberately generous; each must be covered by a test)

Code 300 lines / 15,000 characters; 20,000 Steps (after merging); 5 s wall clock; 200 items per collection; 500 Heap objects per Step; 200 characters per string; 20 MB per Trace; recursion limit 1,000; stdout 50 KB.

## Testing Decisions

- **What a good test is:** it drives one of the three seams below with realistic input and asserts only on what comes out of that seam (the Trace, the Scene, or the page). It never asserts on internal helpers, intermediate data structures or React component internals, so internals can be refactored freely.
- **Seam 1: tracer (pytest on CPython 3.14).** Input: code and limits. Output: the Trace. Covers static facts, syntax errors, blocked imports, Step kinds, same-line merging, hidden Frames, exception Steps and the `caught` flag, value encoding (tuples, big ints, NaN/inf, opaque values, self-references), stable identities and aliasing, deltas, serializer caps, the step cap, `input()`, stdout capture, built-in helpers and their shadowing.
- **Golden Trace fixtures.** A script runs every gallery program (and selected extra programs) through the tracer on CPython and saves the Traces as JSON fixtures. Fixtures are regenerated by the script, never edited by hand, and their diffs are reviewed.
- **Seam 2: app store (Vitest).** Input: a golden fixture loaded via the "Trace received" action, followed by a sequence of actions. Output: the Scene. Covers Structure grouping, identity keys and titles, detection and Candidates for every rule, Labels and Index bindings, read highlights, layouts, change Steps, cell matching and sorted region, navigation, Selected Frame behaviour, View choices and their persistence across re-runs, pin/hide, stale state, Call stub building, and share link round-trips. Every detection, grouping or layout rule gets at least one test here.
- **Seam 3: built app in a browser (Playwright, real Pyodide).** Only for what the first two seams can't reach:
  - Smoke tests: load the app, run a gallery example, step, check the drawn page, including the narrow mobile layout.
  - Parity: run a gallery program in Pyodide and compare its Trace to the CPython fixture.
  - Limits suite: one program just over each limit (20,001 Steps; `while True: pass`; `sum(range(10**12))`; recursion depth 1,001; a 201-item list; a Trace over 20 MB; over 50 KB of output; 301 lines), asserting status, truncation marker and banner, plus worker restart after a timeout.
- **Gallery programs are tests:** each asserts its expected Structures, Views and Labels at chosen Steps through seam 2.
- **Prior art:** none yet; the repo has no code. The first tests written in stage 1 establish the patterns for each seam.
- **CI:** GitHub Actions runs all three seams on every push; deployment depends on them passing.

## Out of Scope

- Graph Views and anything graph-related (adjacency drawing, graph layout).
- "+ Add view" (second Card for the same Structure) and linked highlighting between Cards.
- The LLM "explain this step" feature.
- Zoom and collapse for large structures.
- Full breakpoints (only run-to-line).
- A stdin box for `input()`.
- Package installs or imports beyond the allowed stdlib modules.
- A warm spare worker, Pyodide's interrupt buffer, COOP/COEP headers.
- `sys.monitoring` instead of `sys.settrace`.
- Dragging Cards.
- The full README (only setup, commands and status during development).
- Step-by-step animation of C-implemented calls (`sorted`, `list.sort`, `heapq.*`, `bisect.*`).

## Further Notes

- Tickets: `.scratch/v1/issues/01`–`28`, each with `Status` and `Blocked by` lines.

- Build order: stage 1 (core: tracer, TraceStore, worker and watchdog, scrubber and controls, Value strip, limits suite) → stage 2 (array family) → stage 3 (pointer structures, call stack, recursion tree) → stage 4 (heaps, sorting animation, DP, visited overlay). Stage 1 is three sessions: (1) tracer, pytest, fixtures script; (2) worker, TraceStore, limits suite; (3) scrubber UI and Value strip. One vertical slice per session, ending with all tests passing.
- The limits are knowingly generous. Check the recursion limit, timeout and Trace size cap against real Pyodide in the browser during stage 1, and adjust only together with their tests.
- Open items to settle during the build are listed in DESIGN.md §18 (comprehension line events in Python 3.14, exact static-facts shape and sample table, maximum Card size and mobile breakpoint, very wide recursion trees).
- The user must create the Cloudflare account, a Workers-scoped API token and the repository secrets before the first deploy.
- The user personally reviews the Trace format and detection rules, since interviewers will probe them.
