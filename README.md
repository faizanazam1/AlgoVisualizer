# AlgoVisualizer

A browser-based DSA visualizer for your own Python code: run it once, then step forwards and backwards through the recorded run.

Live: https://algovisualizer.faizanazam5678.workers.dev (Cloudflare Workers Static Assets, deployed by CI from `main`).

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
| `npm run test:py` | Tracer tests on Python 3.14 (finds the venv on Windows, Linux or macOS) |
| `npm run fixtures` | Regenerate the golden Trace fixtures from `fixtures/programs` |
| `npm run deploy` | Deploy with `wrangler deploy` (needs Cloudflare credentials) |

## Deployment

The app is a static SPA on Cloudflare Workers Static Assets (`wrangler.jsonc`, Worker name `algovisualizer`). GitHub Actions runs every test suite on each push; on `main`, if they all pass, it builds and runs `wrangler deploy`. The deploy needs two repository secrets (Settings → Secrets and variables → Actions):

- `CLOUDFLARE_API_TOKEN`: an API token made from the "Edit Cloudflare Workers" template, limited to your account.
- `CLOUDFLARE_ACCOUNT_ID`: your Cloudflare account ID.

Without them the deploy job is skipped with a notice.

## Status

v1 and the v1.1 fixes are built, and CI deploys `main` to the live site above. Graph Views are in progress: their detection rule exists, and their drawing is next.
