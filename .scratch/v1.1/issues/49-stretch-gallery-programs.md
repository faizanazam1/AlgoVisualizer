# 49: The two stretch gallery programs

Status: ready-for-agent
Blocked by: none
Stage: v1.1

## What to build

§14 lists two stretch entries: `lru_cache` Fibonacci, and an LRU cache (a doubly linked list plus the record View). Ticket 27 left them out "until their Views exist". Both now exist: the recursion tree treats `lru_cache` hits as no call (D62, fixture `recursion_lru_cache`), and doubly linked lists and records are built (tickets 15, 16).

One catch: an `LRUCache` instance that holds its head and tail nodes is a record that holds a node, which ticket 40 keeps as one Structure. So the LRU cache is drawn as one record Card with the nodes inside it, not as a doubly linked list Card next to a record. The dict of key → node is its own Card with Chips.

## Decision needed

- Option 1 (recommended): add `lru_cache` Fibonacci only, as gallery 16. It shows the recursion tree with cache hits missing, which is the point of the entry.
- Option 2: add both. The LRU cache's program comment says that the list is drawn inside the record, and its test asserts what is drawn today.
- Option 3: add neither.

## Acceptance criteria (for option 1)

- [ ] `fixtures/programs/gallery_lru_fibonacci.py` with a `# gallery:` first line, its golden Trace from `npm run fixtures`, and an entry in the menu (`gallery.test.ts` checks the lists match).
- [ ] Its test asserts the recursion tree's calls (one per distinct argument) and the return value.
- [ ] `npm test` and Playwright pass.

## References

DESIGN.md §14 (stretch entries), §18 (ticket 27), D62, ticket 40. `src/gallery/gallery.ts`, `src/gallery/gallery.test.ts`.

## Decision

User (2026-12-04): option 1, `lru_cache` Fibonacci only, as gallery 16. Status set to ready-for-agent.

`fixtures/programs/gallery_lru_fibonacci.py`: first line `# gallery: 16 | Fibonacci with lru_cache | Memoized recursion`, then `from functools import lru_cache`, a decorated `fib(n)` (`if n < 2: return n`, else `return fib(n - 1) + fib(n - 2)`), and `print(fib(10))`, with a short comment that cache hits are not calls, so they do not appear in the recursion tree. Generate its Trace with `npm run fixtures`. Its test in `src/gallery/gallery.test.ts` asserts that the recursion tree has exactly one call per distinct argument (11 calls, `fib(10)` down to `fib(0)`) and that the last Step's stdout is `55`. Update any count of gallery entries in Vitest or Playwright.
