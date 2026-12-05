// Play, speeds, Space, run to line from the gutter, change jumps and the animation timing (ticket 24), in the real
// page with Pyodide.
import { expect, openRunner, test } from './fixtures'

const PROGRAM = [
  'nums = [3, 1]',
  'total = 0',
  'for n in nums:',
  '    total = total + n',
  'nums.append(9)',
  'print("total", total)',
  '',
].join('\n')

async function runProgram(page: import('@playwright/test').Page): Promise<void> {
  await openRunner(page)
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+A')
  await page.keyboard.insertText(PROGRAM)
  await page.getByTestId('run').click()
  await expect(page.getByTestId('step-label')).toHaveText(/^Step 1 of \d+$/)
}

// Focus the page body (not a button or the editor), so Space reaches the page's key handler.
async function focusPage(page: import('@playwright/test').Page): Promise<void> {
  await page.getByRole('heading', { name: 'AlgoVisualizer' }).click()
}

const canvasStyle = (page: import('@playwright/test').Page) => page.getByTestId('canvas').getAttribute('style')

test('Play advances Steps, Pause stops them, and the speed menu offers 0.5×, 1×, 2× and 4×', async ({ page }) => {
  await runProgram(page)
  await expect(page.getByTestId('speed').getByRole('radio')).toHaveText(['0.5×', '1×', '2×', '4×'])

  await page.getByTestId('play').click()
  await expect(page.getByTestId('play')).toHaveAccessibleName('Pause')
  await expect(page.getByTestId('step-label')).not.toHaveText('Step 1 of ' + (await stepCount(page)))
  // Played Steps animate for 80% of the Step interval (571 ms at 1×, ticket 83).
  await expect.poll(() => canvasStyle(page)).toContain('--algoviz-ms: 571ms')

  await page.getByTestId('play').click()
  await expect(page.getByTestId('play')).toHaveAccessibleName('Play')
  const paused = await page.getByTestId('step-label').textContent()
  await page.waitForTimeout(700)
  await expect(page.getByTestId('step-label')).toHaveText(paused!)
})

test('Space toggles play when the page has focus, and playing to the end stops there', async ({ page }) => {
  await runProgram(page)
  await page.getByTestId('speed').getByRole('radio', { name: '4×' }).click()
  await focusPage(page)
  await page.keyboard.press(' ')
  await expect(page.getByTestId('play')).toHaveAccessibleName('Pause')
  await expect(page.getByTestId('play')).toHaveAccessibleName('Play', { timeout: 15_000 })
  const count = await stepCount(page)
  await expect(page.getByTestId('step-label')).toHaveText(`Step ${count} of ${count}`)
})

test('a click on a line number plays to that line and stops on it', async ({ page }) => {
  await runProgram(page)
  await page.getByTestId('speed').getByRole('radio', { name: '4×' }).click()
  await page.locator('.cm-lineNumbers .cm-gutterElement', { hasText: /^5$/ }).click()
  await expect(page.locator('.cm-line.algoviz-current')).toHaveText('nums.append(9)', { timeout: 15_000 })
  await expect(page.getByTestId('play')).toHaveAccessibleName('Play')
})

test('dragging the scrubber jumps without animating; a step animates for 357 ms (ticket 83)', async ({ page }) => {
  await runProgram(page)
  await page.getByTestId('step-forward').click()
  await expect.poll(() => canvasStyle(page)).toContain('--algoviz-ms: 357ms')
  await page.getByTestId('scrubber').fill('2')
  await expect.poll(() => canvasStyle(page)).toContain('--algoviz-ms: 0ms')
})

test('the change buttons on a Card jump to the Steps where that Structure changed', async ({ page }) => {
  await runProgram(page)
  // Step 2 (line 2): the list exists from here, and it first appears at this Step.
  await page.getByTestId('step-forward').click()
  const card = page.locator('[data-testid="card"][data-key="<module>::nums"]')
  await expect(card).toBeVisible()
  await expect(card.getByTestId('card-change-back')).toBeDisabled()
  // The list is appended to at line 5; the Step after it (line 6) is the next change.
  await card.getByTestId('card-change-forward').click()
  await expect(page.locator('.cm-line.algoviz-current')).toHaveText('print("total", total)')
  await expect(card.getByTestId('card-change-forward')).toBeDisabled()
  await card.getByTestId('card-change-back').click()
  await expect(page.locator('.cm-line.algoviz-current')).toHaveText('total = 0')
})

// The number of Steps, read from the step label ("Step k of n").
async function stepCount(page: import('@playwright/test').Page): Promise<number> {
  const text = (await page.getByTestId('step-label').textContent()) ?? ''
  return Number(text.split(' of ')[1])
}
