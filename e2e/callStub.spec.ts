// The Call stub in real Pyodide (ticket 10): paste code that never calls its function, Run, insert the offered
// call, Run again and see a value. Also: an unknown argument is highlighted and blocks Run until filled.
import { expect, openRunner, test, type PageWindow } from './fixtures'
import type { Page } from '@playwright/test'

declare const window: PageWindow

const TWO_SUM = [
  'from typing import List',
  '',
  '',
  'def two_sum(nums: List[int], target: int) -> List[int]:',
  '    seen = {}',
  '    for i, n in enumerate(nums):',
  '        if target - n in seen:',
  '            return [seen[target - n], i]',
  '        seen[n] = i',
  '    return []',
  '',
].join('\n')

async function typeCode(page: Page, code: string): Promise<void> {
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+A')
  await page.keyboard.insertText(code)
}

// Steps forward to the last Step, so the output printed by the call is shown.
async function stepToEnd(page: Page): Promise<void> {
  for (let i = 0; i < 500 && (await page.getByTestId('step-forward').isEnabled()); i++) {
    await page.getByTestId('step-forward').click()
  }
}

test('code that never calls its function: offer the call, insert it, run it and see a value', async ({ page }) => {
  await openRunner(page)
  await typeCode(page, TWO_SUM)

  await page.getByTestId('run').click()
  await expect(page.getByTestId('call-stub')).toContainText('None of your functions were called.')

  await page.getByTestId('insert-call-stub').click()
  await expect(page.locator('.cm-content')).toContainText('print(two_sum([2, 7, 11, 15], 9))')
  // The stub is ordinary editable code now: the offer is gone and the Trace is stale until the next run.
  await expect(page.getByTestId('call-stub')).toHaveCount(0)

  await page.getByTestId('run').click()
  await expect(page.getByTestId('call-stub')).toHaveCount(0)
  await stepToEnd(page)
  await expect(page.getByTestId('stdout')).toHaveText('[0, 1]')
})

test('an unknown argument is highlighted and blocks Run until it is filled', async ({ page }) => {
  await openRunner(page)
  await typeCode(page, 'def count_islands(matrix):\n    return len(matrix)\n')

  await page.getByTestId('run').click()
  await page.getByTestId('insert-call-stub').click()

  await expect(page.locator('.cm-content .algoviz-placeholder')).toHaveText('___')
  await expect(page.getByTestId('run')).toBeDisabled()
  await expect(page.locator('[data-kind="placeholder"]')).toHaveText('Fill in the highlighted arguments')

  // Replace the placeholder (the last three characters before the closing parenthesis of the stub).
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+End')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Backspace')
  await page.keyboard.insertText('[[1]]')

  await expect(page.getByTestId('run')).toBeEnabled()
  await page.getByTestId('run').click()
  await stepToEnd(page)
  await expect(page.getByTestId('stdout')).toHaveText('1')
})
