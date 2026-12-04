// Editing after a run, re-running, and the View choice kept across the re-run (ticket 25; DESIGN.md section 10,
// D42), in the real page with Pyodide.
import type { Locator, Page } from '@playwright/test'
import { expect, openRunner, test } from './fixtures'

const PROGRAM = [
  'stack = []',
  'for n in [3, 1, 2]:',
  '    stack.append(n)',
  'stack.pop()',
  'print("left", len(stack))',
  '',
].join('\n')

const STALE_BANNER = 'Code changed. Run again to see the new Trace.'

async function runProgram(page: Page, code: string): Promise<void> {
  await openRunner(page)
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+A')
  await page.keyboard.insertText(code)
  await page.getByTestId('run').click()
  await expect(page.getByTestId('step-label')).toHaveText(/^Step 1 of \d+$/)
}

// Moves to the last Step with the keyboard (the page body has focus, so the arrow keys reach the page).
async function toLastStep(page: Page): Promise<void> {
  await page.getByRole('heading', { name: 'AlgoVisualizer' }).click()
  const label = await page.getByTestId('step-label').textContent()
  const count = Number(/of (\d+)$/.exec(label ?? '')?.[1] ?? 0)
  for (let i = 0; i < count; i++) await page.keyboard.press('ArrowRight')
  await expect(page.getByTestId('step-label')).toHaveText(`Step ${count} of ${count}`)
}

// Appends a line at the end of the editor, which is an edit after the run.
async function editAfterRun(page: Page): Promise<void> {
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+End')
  await page.keyboard.insertText('print("edited")\n')
}

const stackCard = (page: Page): Locator => page.getByTestId('card').filter({ hasText: 'stack' }).first()

test('an edit after a run shows the stale banner and removes the current-line mark, and a re-run clears it', async ({
  page,
}) => {
  await runProgram(page, PROGRAM)
  await toLastStep(page)
  await expect(page.getByTestId('banner').filter({ hasText: STALE_BANNER })).toHaveCount(0)
  await expect(page.locator('.algoviz-current')).toHaveCount(1)

  await editAfterRun(page)
  await expect(page.getByTestId('banner').filter({ hasText: STALE_BANNER })).toBeVisible()
  await expect(page.locator('.algoviz-current')).toHaveCount(0)

  // The stale Trace stays scrubbable: stepping back moves to the Step before the last.
  const last = await page.getByTestId('step-label').textContent()
  const count = Number(/of (\d+)$/.exec(last ?? '')?.[1])
  await page.getByTestId('step-back').click()
  await expect(page.getByTestId('step-label')).toHaveText(`Step ${count - 1} of ${count}`)
  await expect(page.getByTestId('banner').filter({ hasText: STALE_BANNER })).toBeVisible()

  await page.getByTestId('run').click()
  await expect(page.getByTestId('banner').filter({ hasText: STALE_BANNER })).toHaveCount(0)
  await expect(page.locator('.algoviz-current')).toHaveCount(1)
})

test('a View chosen before a re-run is still chosen after it', async ({ page }) => {
  await runProgram(page, PROGRAM)
  await toLastStep(page)
  await expect(stackCard(page)).toHaveAttribute('data-view', 'stack')
  await stackCard(page).getByTestId('view-select').selectOption('array')
  await expect(stackCard(page)).toHaveAttribute('data-view', 'array')

  await editAfterRun(page)
  await page.getByTestId('run').click()
  await expect(page.getByTestId('step-label')).toHaveText(/^Step 1 of \d+$/)
  await toLastStep(page)
  await expect(stackCard(page)).toHaveAttribute('data-view', 'array')
})
