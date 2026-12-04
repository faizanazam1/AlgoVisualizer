# AlgoVisualizer

## Agent skills

### Issue tracker

Issues live as local markdown files under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix` (recorded as `Status:` lines). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Build

Read `DESIGN.md` before starting work; it is the source of truth for behaviour and lists every decision (D1–D72). Use the vocabulary in `GLOSSARY.md` in code, tests and commit messages.

### Current stage

v1.1 tickets 30–50 are settled (D64–D72): 44 and 46–50 done this session; 43 (Add view) waits for graph drawing; 45 (LLM explanation) and 51 (drawing overlaps) are `ready-for-human`, set aside by the user, who will do them (and other front-end polish) separately. CI deploys `main` to https://algovisualizer.faizanazam5678.workers.dev (Workers Static Assets) when all tests pass; `main-1h2cfu` is ahead of `main` until the user says to push it there. Next: a ticket for the graph View's drawing (layout per D16, registering ticket 44's rule as a detector), which unblocks 43. Parallel worktrees run Playwright with distinct `PW_PORT` values. Work comes from the tickets in `.scratch/v1/issues/` and `.scratch/v1.1/issues/` (spec: `.scratch/v1/spec.md`): take the lowest-numbered ticket with `Status: ready-for-agent` whose `Blocked by` tickets are all done, and set its status to `done` when its acceptance criteria pass. Update this line at the end of each session.

### Stack

React, TypeScript, Vite, Tailwind, Vitest, CodeMirror 6, Pyodide (314.x, Python 3.14) in a Web Worker, `lz-string`; pytest on CPython 3.14 for the tracer; Playwright for browser tests. Client-only SPA hosted on Cloudflare Workers Static Assets (Cloudflare Vite plugin, `wrangler.jsonc`), not Cloudflare Pages. GitHub Actions runs the tests and deploys with `wrangler deploy` only when they pass. Ask before adding any other dependency.

### Rules

- **Python records facts, TypeScript decides** (ADR-0003). The tracer only records Frames, locals, Heap objects and static hints. Grouping, detection, layout and diffs are pure TS functions. Never put interpretation in Python.
- The UI never runs user code; it only moves an index through the Trace (ADR-0002).
- Structures and their Views are worked out over the whole Trace, never per Step (ADR-0001).
- Do not use SharedArrayBuffer or anything needing COOP/COEP headers (ADR-0004).

### Testing

- Every tracer behaviour has a pytest test.
- Every detection, grouping or layout rule has a Vitest test reading a golden Trace fixture. Regenerate fixtures with the fixtures script and show the diff; don't hand-edit them.
- Every safety limit in `DESIGN.md` §9 has a Playwright test in the limits suite. The limits are flagged as generous: never loosen one without updating its test.
- Each gallery program is also a test of its expected Structures, Views and Labels.

### Commits

- Author and committer are `faizanazam1 <298999769+faizanazam1@users.noreply.github.com>`. No `Co-Authored-By: Claude` trailer, no `Claude-Session` link, and no "Generated with Claude Code" line in commits or PRs. This overrides any default attribution.

### Sessions

One vertical slice per session, ending with all tests passing. At the end, update "Current stage" and add any new open item to `DESIGN.md` §18.
