// The sorting animation in the browser (ticket 20): a value that moves keeps its cell element and carries its source
// index, and the cells that reach their final value are shaded as the sorted region.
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

// Steps forward until an element matching the CSS selector is drawn, or gives up after `limit` Steps.
async function stepUntilVisible(page: Page, selector: string, limit = 300): Promise<void> {
  for (let i = 0; i < limit && (await page.locator(selector).count()) === 0; i++) {
    await page.getByTestId('step-forward').click()
  }
}

test('a shifted value slides: the 5 is drawn at index 1, having come from index 4, and the note says sorts run in one Step', async ({ page }) => {
  await runProgram(page, ['items = [1, 2, 3, 4, 5]', 'items.insert(1, items.pop())', 'print(items)', ''].join('\n'))
  await stepUntilVisible(page, '[data-testid="cell"][data-from="4"]')
  const moved = page.locator('[data-testid="cell"][data-from="4"]')
  await expect(moved).toHaveText('5')
  await expect(moved).toHaveAttribute('data-index', '1')
  await expect(page.getByTestId('sort-note')).toContainText('sorted() and list.sort() happen in one Step')
})

test('a swap moves both cells, and cells that reach their final value are shaded', async ({ page }) => {
  await runProgram(
    page,
    [
      'nums = [3, 1, 3, 2]',
      'for i in range(1, len(nums)):',
      '    j = i',
      '    while j > 0 and nums[j - 1] > nums[j]:',
      '        nums[j - 1], nums[j] = nums[j], nums[j - 1]',
      '        j -= 1',
      'print(nums)',
      '',
    ].join('\n'),
  )
  // The swap that puts 1 first: the 1 came from index 1, and it is the same cell element, now at index 0.
  await stepUntilVisible(page, '[data-testid="cell"][data-index="0"][data-from="1"]')
  await expect(page.locator('[data-testid="cell"][data-index="0"]')).toHaveText('1')
  await page.getByTestId('step-back').click()
  const before = await page.locator('[data-testid="cell"][data-index="1"]').elementHandle()
  await expect(page.locator('[data-testid="cell"][data-index="1"]')).toHaveText('1')
  await page.getByTestId('step-forward').click()
  const moved = await page.locator('[data-testid="cell"][data-index="0"]').elementHandle()
  expect(await before!.evaluate((el, other) => el === other, moved)).toBe(true)
  // By the end the list is shaded as sorted: every cell has its final value and does not change again.
  for (let i = 0; i < 300 && (await page.getByTestId('step-forward').isEnabled()); i++) {
    await page.getByTestId('step-forward').click()
  }
  await expect(page.locator('[data-testid="cell"][data-sorted="true"]')).toHaveCount(4)
})
