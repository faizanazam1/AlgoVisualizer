// Shared Playwright fixture (ticket 07). Every spec imports `test` and `expect` from here.
//
// The sandbox cannot reach cdn.jsdelivr.net, so requests for the pinned Pyodide URL are answered from
// node_modules/pyodide. The route is set on the browser context, so requests made by the page and by its
// dedicated Web Worker are both answered (checked in this Chromium; see DESIGN.md section 18).
import { test as base, expect, type BrowserContext, type Page } from '@playwright/test'
import { existsSync, readFileSync } from 'node:fs'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PYODIDE_BASE_URL } from '../src/runner/config'

const PYODIDE_DIR = fileURLToPath(new URL('../node_modules/pyodide', import.meta.url))
const CONTENT_TYPES: Record<string, string> = {
  '.wasm': 'application/wasm',
  '.mjs': 'text/javascript',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.zip': 'application/zip',
}

export async function routePyodide(context: BrowserContext): Promise<void> {
  await context.route(`${PYODIDE_BASE_URL}**`, (route) => {
    const relative = new URL(route.request().url()).pathname.slice(new URL(PYODIDE_BASE_URL).pathname.length)
    const file = resolve(PYODIDE_DIR, relative)
    if (!file.startsWith(PYODIDE_DIR + sep) || !existsSync(file)) {
      void route.fulfill({ status: 404, body: 'not found' })
      return
    }
    void route.fulfill({
      status: 200,
      contentType: CONTENT_TYPES[extname(file)] ?? 'application/octet-stream',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: readFileSync(file),
    })
  })
}

// Opens the app and waits until Pyodide and the tracer are loaded.
export async function openRunner(page: Page): Promise<void> {
  await page.goto('/')
  await expect(page.getByTestId('python-status')).toHaveText('Ready', { timeout: 60_000 })
}

export const test = base.extend({
  context: async ({ context }, use) => {
    await routePyodide(context)
    await use(context)
  },
})

export { expect }

// The page-side API the specs drive: window.algoviz, typed for the app in src/vite-env.d.ts. The e2e project
// has no DOM lib, so the shape is declared here; each spec declares `window` with it.
export interface PageStatus {
  phase: string
  steps: number
  message?: string
}

export interface PageRunner {
  run(code: string, limits?: Record<string, number>): Promise<PageOutcome>
  subscribe(listener: (status: PageStatus) => void): () => void
  getStatus(): PageStatus
}

export type PageOutcome =
  | { kind: 'trace'; trace: any } // the Trace as JSON from the page
  | { kind: 'timeout' }
  | { kind: 'crash'; message: string }

export interface PageWindow {
  algoviz?: { runner: PageRunner }
}
