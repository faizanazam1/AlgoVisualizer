// The Selected Frame, the Frame preview and the recursion tree in the browser (DESIGN.md sections 5 and 10; D61, D62;
// ticket 18). The call stack and the recursion tree sit behind a toggle beneath the Cards and start closed (ticket 78, D105),
// so each spec opens them first. The programs are the ones in fixtures/programs, typed into the editor; the specs scrub to
// the Steps they check.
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

// Opens the call stack and the recursion tree behind the toggle (ticket 78).
async function openFrames(page: Page): Promise<void> {
  await page.getByTestId('frames-toggle').click()
  await expect(page.getByTestId('frames-toggle')).toHaveAttribute('aria-expanded', 'true')
}

test('clicking a Frame in the call stack moves the Labels to that Frame', async ({ page }) => {
  await runProgram(page, WALK)
  await openFrames(page)
  // Step 14 (index 13): the innermost call is walk with i = 3, and the outermost is walk with i = 0.
  await page.getByTestId('scrubber').fill('13')
  await expect(page.getByTestId('step-label')).toHaveText('Step 14 of 18')
  const card = page.getByTestId('card').filter({ has: page.getByTestId('card-title').filter({ hasText: 'nums' }) })
  await expect(card.getByTestId('index-label')).toHaveText(['i'])
  await expect(callRow(page, 3)).toHaveAttribute('aria-current', 'true')

  await callRow(page, 0).getByTestId('call-select').click()
  await expect(callRow(page, 0)).toHaveAttribute('aria-current', 'true')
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
  await openFrames(page)
  const canvas = page.getByTestId('canvas')
  await expect(canvas).not.toHaveAttribute('data-preview', 'true')

  await callRow(page, 0).getByTestId('call-select').hover()
  await expect(canvas).toHaveAttribute('data-preview', 'true')
  await expect(canvas.getByTestId('index-label').first()).toHaveCSS('opacity', '0.4')

  await page.mouse.move(0, 0)
  await expect(canvas).not.toHaveAttribute('data-preview', 'true')
  await expect(canvas.getByTestId('index-label').first()).toHaveCSS('opacity', '1')
})

test('on load the call stack and the recursion tree are behind a toggle above the Cards (tickets 78 and 80, D105, D107)', async ({ page }) => {
  await openRunner(page)
  // Closed on load: no call stack and no recursion tree on the page.
  await expect(page.getByTestId('call-stack')).toHaveCount(0)
  await expect(page.getByTestId('recursion-tree')).toHaveCount(0)
  const toggle = page.getByTestId('frames-toggle')
  await expect(toggle).toHaveText('Show call stack and recursion tree')
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')

  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+A')
  await page.keyboard.insertText(WALK)
  await page.getByTestId('run').click()
  await expect(page.getByTestId('legend')).toBeVisible()

  // The toggle sits above the first Card (ticket 80, D107), at the last Step, where there are Cards.
  const scrubber = page.getByTestId('scrubber')
  await scrubber.fill((await scrubber.getAttribute('max'))!)
  await expect(page.getByTestId('card').first()).toBeVisible()
  const card = (await page.getByTestId('card').first().boundingBox())!
  const bar = (await toggle.boundingBox())!
  expect(card.y).toBeGreaterThan(bar.y + bar.height - 1)
  await expect(page.getByTestId('call-stack')).toHaveCount(0)

  // Opened, the call stack comes first under the toggle, then the recursion tree, then the Cards.
  await toggle.click()
  await expect(toggle).toHaveText('Hide call stack and recursion tree')
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  const stack = (await page.getByTestId('call-stack').boundingBox())!
  const tree = (await page.getByRole('region', { name: 'Recursion tree' }).boundingBox())!
  expect(stack.y).toBeGreaterThan(bar.y + bar.height - 1)
  expect(tree.y).toBeGreaterThan(stack.y + stack.height - 1)
  expect((await page.getByTestId('card').first().boundingBox())!.y).toBeGreaterThan(tree.y + tree.height - 1)

  await toggle.click()
  await expect(page.getByTestId('call-stack')).toHaveCount(0)
  await expect(page.getByTestId('recursion-tree')).toHaveCount(0)
})

// A call that passes the list on under another name: the Card is titled by the innermost Frame's variable.
const SHADOWED_NAMES = ['def inner(rest):', '    return rest[0]', '', '', 'def outer(nums):', '    return inner(nums)', '', '', 'print(outer([7, 8]))', ''].join('\n')

test('closing the call stack puts the Card titles back on the innermost Frame (ticket 78, D105)', async ({ page }) => {
  await openRunner(page)
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+A')
  await page.keyboard.insertText(SHADOWED_NAMES)
  await page.getByTestId('run').click()
  await expect(page.getByTestId('step-label')).not.toHaveText('No Steps')
  await openFrames(page)

  // Step until inner is the innermost call: the call stack then holds the module, outer and inner.
  for (let i = 0; i < 40 && (await page.getByTestId('call-row').count()) < 3; i++) await page.getByTestId('step-forward').click()
  await expect(page.getByTestId('call-row')).toHaveCount(3)
  await expect(page.getByTestId('card-title')).toHaveText(['rest'])

  await page.getByTestId('call-row').filter({ hasText: 'outer(' }).getByTestId('call-select').click()
  await expect(page.getByTestId('card-title')).toHaveText(['nums'])

  // Closing the panels clears the chosen Frame: the innermost Frame's name is back on the Card.
  await page.getByTestId('frames-toggle').click()
  await expect(page.getByTestId('frames-toggle')).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByTestId('card-title')).toHaveText(['rest'])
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
  await openFrames(page)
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
  await openFrames(page)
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
