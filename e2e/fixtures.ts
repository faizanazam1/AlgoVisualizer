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

// Ticket 79 (D106): the folded row holds the Cards that are neither active nor previous at this Step. A spec that checks such a
// Card opens the row first, with "View all" (ticket 84) (it reads "Show fewer" once every Card is drawn, so this is then a no-op). The
// choice stays for later Steps of the page.
export async function showAllCards(page: Page): Promise<void> {
  const row = page.getByTestId('folded-cards')
  if ((await row.count()) > 0 && (await row.getAttribute('aria-expanded')) === 'false') await row.click()
}

// Opens the app and waits until Pyodide and the tracer are loaded.
export async function openRunner(page: Page): Promise<void> {
  await page.goto('/')
  await expect(page.getByTestId('python-status')).toHaveText('Ready', { timeout: 60_000 })
}

// Ticket 53 (D75): every Card body on the page at the current Step has its content fit its box, unless the body is at the
// Card maximum (640 px wide or 320 px tall of content, plus the 16 px of padding), where it is allowed to scroll. One px of
// rounding is allowed. Returns how many Card bodies were checked, so a caller can see the test was not vacuous.
//
// Ticket 57 (D78): the check is per axis. A Card body scrolls on the axes its Card is clamped on (data-clamped-width and
// data-clamped-height, set by Canvas.tsx) and on no other. clientWidth and clientHeight leave out a real scrollbar, so this
// holds with classic scrollbars too.
export async function expectCardBodiesFit(page: Page, where: string): Promise<number> {
  // The page code is a string: the e2e project has no DOM types (as in mobile.spec.ts).
  const bodies = await page.evaluate(`(() => Array.from(document.querySelectorAll('[data-testid="card-body"]')).map((el) => {
    const card = el.closest('[data-testid="card"]')
    return {
      name: card ? card.getAttribute('data-view') + ' ' + card.getAttribute('data-key') : 'card',
      cw: el.clientWidth, sw: el.scrollWidth, ch: el.clientHeight, sh: el.scrollHeight,
      clampedWidth: el.getAttribute('data-clamped-width') === 'true',
      clampedHeight: el.getAttribute('data-clamped-height') === 'true',
    }
  }))()`) as { name: string; cw: number; sw: number; ch: number; sh: number; clampedWidth: boolean; clampedHeight: boolean }[]
  bodies.forEach((box, i) => {
    const label = `${where}: card ${i} (${box.name})`
    if (!box.clampedWidth) {
      expect.soft(box.sw, `${label} overflows its width`).toBeLessThanOrEqual(box.cw + 1)
    }
    if (!box.clampedHeight) {
      expect.soft(box.sh, `${label} overflows its height`).toBeLessThanOrEqual(box.ch + 1)
    }
  })
  return bodies.length
}

// The real scrollbar width of this browser, in CSS pixels: the same probe as src/ui/scrollbar.ts, run in the page (ticket 57).
export async function measureScrollbarSize(page: Page): Promise<number> {
  return page.evaluate(`(() => {
    const probe = document.createElement('div')
    probe.style.cssText = 'position:absolute;top:-9999px;left:-9999px;width:100px;height:100px;overflow:scroll;visibility:hidden'
    document.body.appendChild(probe)
    const size = probe.offsetWidth - probe.clientWidth
    probe.remove()
    return size
  })()`) as Promise<number>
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
