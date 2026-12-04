// Card bodies do not clip their content (ticket 53, D75): every gallery program, at its first, middle and last Step, has each
// Card body's content fit its box (unless the Card is at its maximum size). Reads the program's first line from its file, so
// the editor can be checked to have changed before the Steps are read.
//
// Ticket 57 (D78): this spec runs with real scrollbars, which Playwright's headless Chromium hides by default. A Card body
// that is clamped on one axis scrolls on that axis, and gets room for the scrollbar on the other axis.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, expectCardBodiesFit, measureScrollbarSize, openRunner, test } from './fixtures'
import type { Page } from '@playwright/test'

test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } })

const PROGRAMS_DIR = fileURLToPath(new URL('../fixtures/programs/', import.meta.url))

// Picks an example, waits for its code and its Steps, and returns the number of Steps.
async function pickExample(page: Page, id: string): Promise<number> {
  const header = readFileSync(`${PROGRAMS_DIR}${id}.py`, 'utf8').split('\n')[0]
  await page.getByTestId('gallery').selectOption(id)
  await expect(page.locator('.cm-line').first()).toHaveText(header)
  const label = page.getByTestId('step-label')
  await expect(label).toHaveText(/^Step 1 of \d+$/)
  const total = Number((await label.textContent())?.match(/of (\d+)$/)?.[1])
  return total
}

// Moves to the 1-based Step `step` of `total` and waits until the scrubber shows it.
async function goToStep(page: Page, step: number, total: number): Promise<void> {
  await page.getByTestId('scrubber').fill(String(step - 1))
  await expect(page.getByTestId('step-label')).toHaveText(`Step ${step} of ${total}`)
}

test('every gallery program: each Card body fits its content at the first, middle and last Step', async ({ page }) => {
  test.setTimeout(600_000)
  // Below the lg breakpoint the canvas is one wide column. At desktop widths it is a narrow column beside the call stack
  // (about 300 px), and a Card body is capped to its column (maxWidth 100%), which is a layout matter, not a size.
  await page.setViewportSize({ width: 1000, height: 900 })
  await openRunner(page)
  page.on('dialog', (dialog) => void dialog.accept())
  const options = page.getByTestId('gallery').locator('option')
  const ids: string[] = []
  for (let i = 0; i < (await options.count()); i++) {
    const value = await options.nth(i).getAttribute('value')
    if (value) ids.push(value)
  }
  expect(ids.length).toBeGreaterThan(0)

  let checked = 0
  for (const id of ids) {
    const total = await pickExample(page, id)
    for (const step of [1, Math.ceil(total / 2), total]) {
      await goToStep(page, step, total)
      checked += await expectCardBodiesFit(page, `${id} at Step ${step} of ${total}`)
    }
  }
  expect(checked).toBeGreaterThan(0)
})

test('a real scrollbar is measured, and a Card over the height limit scrolls on its height only, with room for the vertical scrollbar (ticket 57)', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 900 })
  await openRunner(page)
  // 100 cells wrap at 14 a row: 8 rows of 64 px, taller than the 480 px maximum and narrower than 800 px (D80). The
  // gallery Trie served here while the limit was 320 px.
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+A')
  await page.keyboard.insertText('nums = list(range(100))\nprint(len(nums))\n')
  await page.getByTestId('run').click()
  const label = page.getByTestId('step-label')
  await expect(label).toHaveText(/^Step 1 of \d+$/)
  const total = Number((await label.textContent())?.match(/of (\d+)$/)?.[1])
  await goToStep(page, total, total)

  // Real scrollbars take room here: the probe is 0 only where they overlay, and this run is meant to have them.
  const scrollbar = await measureScrollbarSize(page)
  expect(scrollbar).toBeGreaterThan(0)

  // The list is taller than the maximum, and no wider than it: it scrolls on the height only.
  const body = page.getByTestId('card-body').first()
  await expect(body).toHaveAttribute('data-clamped-height', 'true')
  await expect(body).toHaveAttribute('data-clamped-width', 'false')
  const box = await body.evaluate((el) => ({ outer: el.offsetWidth, cw: el.clientWidth, sw: el.scrollWidth, sh: el.scrollHeight, ch: el.clientHeight }))
  // The vertical scrollbar sits inside the box's width (offsetWidth minus clientWidth), so the content keeps its full width
  // and does not scroll sideways.
  expect(box.outer - box.cw).toBe(scrollbar)
  expect(box.sw).toBeLessThanOrEqual(box.cw + 1)
  expect(box.sh).toBeGreaterThan(box.ch)
})
