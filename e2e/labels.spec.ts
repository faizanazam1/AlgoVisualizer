// Index Labels, read and write highlights and the ghost cell on array Cards in the browser (ticket 12). The specs
// step until the highlight they check is drawn, so they do not depend on exact Step numbers.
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

test('two pointers: Labels sit under the cells they index, and the cells the line reads are outlined', async ({ page }) => {
  await runProgram(
    page,
    [
      'def two_sum(numbers, target):',
      '    left = 0',
      '    right = len(numbers) - 1',
      '    while left < right:',
      '        total = numbers[left] + numbers[right]',
      '        if total == target:',
      '            return [left + 1, right + 1]',
      '        if total < target:',
      '            left += 1',
      '        else:',
      '            right -= 1',
      '    return []',
      '',
      '',
      'print(two_sum([2, 7, 11, 15], 9))',
      '',
    ].join('\n'),
  )
  await stepUntilVisible(page, '[data-testid="index-label"]')
  const card = page.getByTestId('card').filter({ has: page.getByTestId('card-title').filter({ hasText: 'numbers' }) })
  await expect(card).toHaveCount(1)
  await expect(card.getByTestId('index-label').filter({ hasText: /^left$/ })).toHaveCount(1)

  // On the line that reads both pointers, the cells they point at are outlined as reads.
  await stepUntilVisible(page, '[data-testid="cell"][data-read="true"]')
  const reads = card.locator('[data-testid="cell"][data-read="true"]')
  await expect(reads).toHaveCount(2)
  await expect(reads.first()).toHaveCSS('outline-style', 'solid')
  // The pointers are Labels, so they are not repeated in the Value strip.
  await expect(page.getByTestId('value-strip')).not.toContainText('left')
})

test('a ghost cell sits just past the end when an index equals the length, labelled with its name', async ({ page }) => {
  await runProgram(
    page,
    [
      'def search(nums, target):',
      '    lo, hi = 0, len(nums)',
      '    while lo < hi:',
      '        if nums[lo + (hi - lo) // 2] < target:',
      '            lo = lo + (hi - lo) // 2 + 1',
      '        else:',
      '            hi = lo + (hi - lo) // 2',
      '    return lo',
      '',
      '',
      'print(search([1, 3, 5, 7], 8))',
      '',
    ].join('\n'),
  )
  await stepUntilVisible(page, '[data-testid="ghost-cell"]')
  const card = page.getByTestId('card').filter({ has: page.getByTestId('card-title').filter({ hasText: 'nums' }) })
  await expect(card.getByTestId('ghost-cell')).toHaveCount(1)
  await expect(card.getByTestId('ghost-cell')).toHaveCSS('border-style', 'dashed')
  await expect(card.getByTestId('index-label').filter({ hasText: /^hi$/ })).toHaveCount(1)
})

test('a written cell and a read cell differ by outline style, not only by colour', async ({ page }) => {
  await runProgram(
    page,
    ['nums = [1, 1, 1, 1]', 'for i in range(1, len(nums)):', '    nums[i] = nums[i - 1] + 1', 'print(nums)', ''].join('\n'),
  )
  await stepUntilVisible(page, '[data-testid="cell"][data-written="true"]')
  const card = page.getByTestId('card').filter({ has: page.getByTestId('card-title').filter({ hasText: 'nums' }) })
  await expect(card.locator('[data-testid="cell"][data-written="true"]')).toHaveCount(1)
  await expect(card.locator('[data-testid="cell"][data-written="true"]')).toHaveCSS('outline-style', 'dashed')

  // The next iteration reads the cell just written: read cells are outlined solid.
  await stepUntilVisible(page, '[data-testid="cell"][data-read="true"]')
  await expect(card.locator('[data-testid="cell"][data-read="true"]').first()).toHaveCSS('outline-style', 'solid')
})
