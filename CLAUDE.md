# AlgoVisualizer

## Agent skills

### Issue tracker

Issues live as local markdown files under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix` (recorded as `Status:` lines). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Build

Read `DESIGN.md` before starting work; it is the source of truth for behaviour and lists every decision (D1–D52). Use the vocabulary in `GLOSSARY.md` in code, tests and commit messages.

### Current stage

Stage 1. Done: tickets 01 (scaffold, CI), 02 (tracer recording), 03 (static facts), 29 (Frame deltas, D54), 04 (tracer limits), 05 (golden fixtures and Trace types), 06 (Trace format review, done by Claude on the user's delegation), 07 (worker and watchdog, D55). Next: 08 (first runnable app), then 10, 11 and the rest in order. 09 is for the human (Cloudflare secrets). Work comes from the tickets in `.scratch/v1/issues/` (spec: `.scratch/v1/spec.md`): take the lowest-numbered ticket with `Status: ready-for-agent` whose `Blocked by` tickets are all done, and set its status to `done` when its acceptance criteria pass. Update this line at the end of each session.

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
