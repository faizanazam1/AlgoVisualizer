// The Selected Frame, the Frame preview and the recursion tree in the browser (DESIGN.md sections 5 and 10; D61, D62;
// ticket 18). The programs are the ones in fixtures/programs, typed into the editor; the specs scrub to the Steps they check.
import { expect, openRunner, test } from './fixtures'
import type { Page } from '@playwright/test'

async function runProgram(page: Page, code: string): Promise<void> {
  await openRunner(page)
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+A')
  await page.keyboard.insertText(code)
  await page.getByTestId('run').click()
  await expect(page.getByTestId('step-label')).not.toHaveText('No Steps')
}

const WALK = [
  'def walk(nums, i, total):',
  '    if i == len(nums):',
  '        return total',
  '    total = total + nums[i]',
  '    return walk(nums, i + 1, total)',
  '',
  '',
  'print(walk([4, 5, 6], 0, 0))',
  '',
].join('\n')

// The call-stack row of the Frame whose arguments include `i=<value>`.
const callRow = (page: Page, value: number) => page.getByTestId('call-row').filter({ hasText: `i=${value},` })

test('clicking a Frame in the call stack moves the Value strip and the Labels to that Frame', async ({ page }) => {
  await runProgram(page, WALK)
  // Step 14 (index 13): the innermost call is walk with i = 3, and the outermost is walk with i = 0.
  await page.getByTestId('scrubber').fill('13')
  await expect(page.getByTestId('step-label')).toHaveText('Step 14 of 18')
  const card = page.getByTestId('card').filter({ has: page.getByTestId('card-title').filter({ hasText: 'nums' }) })
  await expect(card.getByTestId('index-label')).toHaveText(['i'])
  await expect(page.getByTestId('value-strip')).toContainText('total = 15')
  await expect(callRow(page, 3)).toHaveAttribute('aria-current', 'true')

  await callRow(page, 0).getByTestId('call-select').click()
  await expect(callRow(page, 0)).toHaveAttribute('aria-current', 'true')
  await expect(page.getByTestId('value-strip')).toContainText('total = 4')
  await expect(page.getByTestId('value-strip')).not.toContainText('total = 15')
  // The Label moves to the first cell, where this Frame's i points: its centre is over that cell's centre.
  await expect(card.getByTestId('index-label')).toHaveText(['i'])
  await expect(card.getByTestId('cell').first()).toContainText('4')
  const [cell, label] = await Promise.all([card.getByTestId('cell').first().boundingBox(), card.getByTestId('index-label').boundingBox()])
  expect(Math.abs(cell!.x + cell!.width / 2 - (label!.x + label!.width / 2))).toBeLessThan(6)
})

// Moves the scrubber to the last Step of the Trace.
async function scrubToEnd(page: Page): Promise<void> {
  const text = (await page.getByTestId('step-label').textContent()) ?? ''
  const total = Number(/of ([\d,]+)/.exec(text)![1].replace(/,/g, ''))
  await page.getByTestId('scrubber').fill(String(total - 1))
}

test('hovering a Frame in the call stack previews its Labels faded, and leaving it restores them', async ({ page }) => {
  await runProgram(page, WALK)
  await page.getByTestId('scrubber').fill('13')
  await expect(page.getByTestId('step-label')).toHaveText('Step 14 of 18')
  const canvas = page.getByTestId('canvas')
  await expect(canvas).not.toHaveAttribute('data-preview', 'true')

  await callRow(page, 0).getByTestId('call-select').hover()
  await expect(canvas).toHaveAttribute('data-preview', 'true')
  await expect(canvas.getByTestId('index-label').first()).toHaveCSS('opacity', '0.4')
  // The preview changes only the Labels: the strip still shows the innermost Frame's total.
  await expect(page.getByTestId('value-strip')).toContainText('total = 15')

  await page.mouse.move(0, 0)
  await expect(canvas).not.toHaveAttribute('data-preview', 'true')
  await expect(canvas.getByTestId('index-label').first()).toHaveCSS('opacity', '1')
})

test('lru_cache hits are not drawn: fib(6) with a cache has seven calls in the recursion tree', async ({ page }) => {
  await runProgram(
    page,
    [
      'from functools import lru_cache',
      '',
      '',
      '@lru_cache(maxsize=None)',
      'def fib(n):',
      '    if n < 2:',
      '        return n',
      '    return fib(n - 1) + fib(n - 2)',
      '',
      '',
      'print(fib(6))',
      '',
    ].join('\n'),
  )
  await scrubToEnd(page)
  await expect(page.getByTestId('recursion-tree').getByTestId('call-node')).toHaveCount(7)
  // Every call that has returned shows its value, and the outermost call returned 8.
  await expect(page.getByTestId('recursion-tree').locator('[data-testid="call-node"][data-status="returned"]').filter({ hasText: '→ 8' })).toHaveCount(1)
})

test('naive Fibonacci at n = 20 stops at the Step cap, and its recursion tree stays small and readable (D62)', async ({ page }) => {
  await runProgram(
    page,
    ['def fib(n):', '    if n < 2:', '        return n', '    return fib(n - 1) + fib(n - 2)', '', '', 'print(fib(20))', ''].join('\n'),
  )
  await expect(page.getByTestId('banner').filter({ hasText: 'Stopped after 20,000 Steps' })).toHaveCount(1)
  await scrubToEnd(page)
  const count = await page.getByTestId('call-node').count()
  // Every call is in the model, but the drawing shows the active path and the shallowest finished calls, within the budget.
  expect(count).toBeGreaterThan(0)
  expect(count).toBeLessThan(120)
  await expect(page.getByTestId('recursion-tree').getByTestId('call-node').first()).toBeVisible()
  const closed = page.getByTestId('call-toggle').filter({ hasText: /^\+\d/ }).first()
  await expect(closed).toBeVisible()
  const before = count
  await closed.click()
  expect(await page.getByTestId('call-node').count()).toBeGreaterThan(before)
  // A call on the active path can be selected: the call stack follows it.
  const onPath = page.locator('[data-testid="call-node"][data-on-path="true"] [data-testid="call-box"]:not([disabled])').last()
  const call = (await onPath.getAttribute('aria-label'))!.replace('Select ', '')
  await onPath.click()
  await expect(page.locator('[data-testid="call-row"][aria-current="true"]')).toContainText(call)
})
