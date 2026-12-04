# 01: Project scaffold and CI

Status: done
Blocked by: none
Stage: 1

## What to build

The empty project every later ticket builds on: a client-only React + TypeScript SPA set up for Cloudflare Workers Static Assets, a Python package for the tracer, and CI that runs every test suite.

## Acceptance criteria

- [x] React + TypeScript + Vite + Tailwind app created per Cloudflare's React + Vite Workers guide (Cloudflare Vite plugin, Wrangler configuration, `wrangler` as a dev dependency). Not Cloudflare Pages.
- [x] The app builds and shows a placeholder page locally through the Worker dev server.
- [x] Vitest configured, with one trivial passing test.
- [x] A Python package for the tracer, with pytest on CPython 3.14 and one trivial passing test.
- [x] Playwright installed as a dev dependency, with one trivial passing test against the built app.
- [ ] GitHub Actions workflow: on every push, run pytest, Vitest and Playwright. On the main branch, if all pass, run `wrangler deploy` using `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` secrets; skip the deploy step cleanly when the secrets are absent (they're added in ticket 09).
- [x] Minimal README: what the project is (one line), setup, commands, current status (D50).
- [x] No dependencies beyond those named in CLAUDE.md.

## References

DESIGN.md §12, §13; D15, D48, D50, D53; ADR-0004 (no COOP/COEP headers). Spec user stories 104–106.

## Comments

- 2026-12-04: Done. All suites pass locally. The GitHub Actions workflow has not run on GitHub yet (no remote). Verify on first push; deploy needs ticket 09.
