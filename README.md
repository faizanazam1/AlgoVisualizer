# AlgoVisualizer

**See your own Python code run, one step at a time.**

AlgoVisualizer is a free, in-browser visualizer for data structures and algorithms. Paste in a solution you wrote, press Run, and watch your arrays, linked lists, trees, heaps, grids and graphs drawn the way you'd sketch them on a whiteboard. Then step forwards and backwards through the run as slowly as you like.

**Try it now:** https://algovisualizer.faizanazam5678.workers.dev

No sign-up, no install, nothing to configure. Your code runs entirely in your browser and never leaves your machine.

## Why it exists

When you're learning DSA or grinding interview problems, the hard part usually isn't the syntax. It's keeping the picture in your head: where `slow` and `fast` are right now, which node `prev` points at after the third swap, which cells of the DP table this line just read. Print statements only get you so far.

Most step-through tools show you variables and boxes. AlgoVisualizer tries to show you the *shape* of what your code builds:

- A list of nodes with `next` pointers is drawn as a linked list, with arrows.
- Objects with `left` and `right` become a binary tree; a `children` dict becomes a trie.
- A list you only `append` to and `pop()` from is drawn as a stack; one you `popleft()` from is a queue.
- A list you pass to `heapq` is drawn as a heap, with the array and the tree side by side.
- A list of lists is a grid, and `dp[i-1][j]` lights up the cell it reads.
- A dict of neighbour lists is a graph, with your BFS's `visited` set and queue marked on its vertices.

Your variables appear as little tags on the cells and nodes they point at, so `lo`, `mid` and `hi` sit right on the array while a binary search narrows in.

## How to use it

1. **Open the site** and give Python a few seconds to load (the Run button says "Loading Python…" until it's ready; you can start typing meanwhile).
2. **Write or paste your code** in the editor, or pick one of the ready-made programs from the **Examples** box.
3. **Press Run.** Your program runs once from start to finish, and every step is recorded.
4. **Step through it.** Use the step bar or the keyboard and watch the drawings change.

If your code only defines a function and never calls it (the usual LeetCode shape), AlgoVisualizer notices and offers to insert a call for you, with sample arguments guessed from your type hints and parameter names. Anything it can't guess is left as a highlighted `___` for you to fill in.

### Moving through a run

| Control | What it does |
|---|---|
| ← / → | Step back / forward one line |
| Shift + ← / → | Step over: skip past a function call instead of going into it |
| Step out button | Run until the current function returns |
| Space | Play / pause, at speeds from 0.5× to 4× |
| Scrubber | Drag to jump anywhere in the run |
| Click a line number | Play forward until the program reaches that line |
| ◀ ▶ on a card | Jump to the previous / next step where that structure changed |

On a phone, swipe left or right to step. Because the whole run is recorded up front, going backwards is just as fast as going forwards. You can rewind past a bug as many times as you like.

### What you'll see

- **Cards.** Each data structure gets its own card, titled with the variable names that point at it. The cards your code is working with right now come first; everything else is tucked under **View all**. You can pin a card to keep it in view, or hide one you don't care about.
- **Highlights.** Cells that were just read and just written are outlined differently, slices like `nums[i:j]` show as a band, finished regions of a hand-written sort are shaded "sorted", and visited and queued cells or vertices are marked. A small legend explains whichever marks your run uses.
- **Animation.** Nodes slide to their new places when you reverse a list or rebalance a tree, and array cells slide when your sort swaps them, so you can follow what moved where.
- **Call stack and recursion tree.** Open the toggle above the cards to see every active function call, and the full tree of recursive calls. Click a frame to see the structures from that call's point of view.
- **Output.** Anything you `print` shows up in the Output panel, step by step.

### When it guesses wrong

AlgoVisualizer picks a drawing for each structure by looking at how your code uses it. If you'd rather see it differently, use **View as ▾** on the card to choose another view (say, a list as a plain array instead of a stack).

You can also say so in the code with a comment starting with "viz:" as shown in example:

```python
stack = [7, 8]       # viz: stack as array
seen = set()         # viz: seen as set
```

Your choices are remembered when you run again.

## Examples included

The Examples box has a small gallery of classic problems, grouped by topic:

- **Arrays & strings:** Two Sum II, binary search, longest substring without repeating characters
- **Stacks & queues:** valid parentheses, daily temperatures (monotonic stack)
- **Linked lists:** reverse a linked list, merge two sorted lists, linked list cycle
- **Trees:** max depth of a binary tree, level-order BFS, implement a trie
- **Heaps & sorting:** kth largest element, hand-written insertion sort
- **Graphs:** shortest path with BFS, course schedule (topological sort), clone graph
- **DP & grids:** climbing stairs, longest common subsequence, number of islands
- **Recursion:** Fibonacci with `lru_cache`

They're a good way to get a feel for what the tool draws before trying your own code.

## What works and what doesn't

**You can use:**

- Any plain Python 3.14: functions, classes, recursion, dataclasses, `class Solution` style code.
- Common standard library modules: `collections`, `heapq`, `math`, `functools`, `itertools`, `bisect`, `typing`, `dataclasses`.
- Built-in helpers `ListNode`, `TreeNode`, `build_list([1, 2, 3])` and `build_tree([3, 9, 20, None, None, 15, 7])`, so LeetCode-style code works as-is. Define your own class with the same name and yours is used instead.

**Limitations:**

- **No `input()`** and no package installs. Put your test values straight in the code.
- **Built-in functions are one step.** `sorted()`, `list.sort()`, `heapq` and `bisect` calls jump straight from before to after; to watch a sort happen, write the sort yourself.
- **Keep inputs small.** The drawings are meant for the sizes you'd use on a whiteboard. Big structures still work, but cards scroll and become hard to follow.
- **Generous but real limits**, to keep your browser responsive:

  | Limit | Value |
  |---|---|
  | Code size | 300 lines / 15,000 characters |
  | Steps recorded | 20,000 |
  | Run time | 5 seconds |
  | Items shown per collection | 200 |
  | Recursion depth | 1,000 calls |
  | Printed output | 50 KB |

  If your program hits one (an infinite loop, say), you still get to step through everything recorded up to that point, with a note saying why it stopped.

- **Graphs are recognised in common shapes:** adjacency dicts, adjacency lists, and node objects with a `neighbors` attribute. Edge lists and graph classes that wrap their adjacency dict aren't drawn as graphs yet.

## How it works

AlgoVisualizer runs real Python in your browser using [Pyodide](https://pyodide.org) (CPython compiled to WebAssembly), inside a background worker so the page never freezes.

1. **Record.** When you press Run, a small tracer written in Python watches your program line by line and records what it sees: the call stack, every variable, and every object in memory along with which objects point at which. It writes down facts only; it doesn't decide what anything *is*.
2. **Understand.** Once the run finishes, the TypeScript side looks at the whole recording at once and works out the structures: which objects belong together, whether something is a stack or a queue, a tree or a graph, and how to lay it out. Looking at the entire run (instead of one step at a time) is what keeps a structure from flickering between drawings halfway through.
3. **Replay.** The interface never runs your code again. Stepping, rewinding and scrubbing just move a pointer through the recording, which is why going backwards is instant.

A watchdog stops any run that goes past 5 seconds and quietly restarts Python, so an accidental `while True:` can't hang the tab.

## Running it locally

The live site is the easiest way to use it, but you can also run your own copy. You'll need [Node](https://nodejs.org) (LTS) and an internet connection, since Python (Pyodide) is loaded from a CDN when the app starts.

```sh
git clone https://github.com/faizanazam1/AlgoVisualizer.git
cd AlgoVisualizer
npm install
npm run dev
```

Then open the address it prints (usually http://localhost:5173). To serve the production build instead, run `npm run build` and then `npm run preview`.

### Running the tests

The tests also need [uv](https://docs.astral.sh/uv/) (which installs Python 3.14 for you) and Playwright's Chromium:

```sh
npx playwright install chromium

uv python install 3.14
uv venv tracer/.venv --python 3.14
uv pip install --python tracer/.venv -e "tracer[dev]"
```

| Command | What it does |
|---|---|
| `npm run dev` | Start the app locally |
| `npm run build` | Type-check and build the app |
| `npm run preview` | Serve the production build locally |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | Browser tests (Playwright) |
| `npm run test:py` | Tracer tests (pytest on Python 3.14) |
| `npm run fixtures` | Regenerate the recorded test runs in `fixtures/` |

Built with React, TypeScript, Vite, Tailwind, CodeMirror and Pyodide, and hosted as a static site on Cloudflare Workers.
