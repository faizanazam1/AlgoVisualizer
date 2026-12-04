# AlgoVisualizer

A browser-based DSA visualizer for your own Python code: run it once, then step forwards and backwards through the recorded run.

## Setup

Requirements: Node (LTS), [uv](https://docs.astral.sh/uv/), and Python 3.14 (uv installs it).

```sh
npm install
npx playwright install chromium

uv python install 3.14
uv venv tracer/.venv --python 3.14
uv pip install --python tracer/.venv -e "tracer[dev]"
```

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Start the app locally through the Cloudflare Worker dev server |
| `npm run build` | Type-check and build the app |
| `npm run preview` | Serve the production build locally |
| `npm test` | Vitest unit tests |
| `npm run test:e2e` | Playwright end-to-end tests (builds and previews the app) |
| `npm run test:py` | Tracer tests on Python 3.14 (Windows venv path) |
| `npm run deploy` | Deploy with `wrangler deploy` (needs Cloudflare credentials) |

On Linux/macOS, run the tracer tests with `tracer/.venv/bin/python -m pytest tracer`.

## Status

Stage 1 in progress: ticket 01 (scaffold) done. Design: [DESIGN.md](DESIGN.md).
