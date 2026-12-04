// "+ Add view" (ticket 43; D74) in the browser: a dict that later gets a string key is offered an Array under "+ Add view". The
// Array draws the cells where the keys are ints, and warns and draws the raw value after the string key is added. Hash map
// brings the Card back as it was, and the warning goes.
import type { Page } from '@playwright/test'
import { expect, openRunner, test } from './fixtures'

const CODE = "d = {}\nd[0] = 'a'\nd[1] = 'b'\nd['k'] = 'c'\nprint(len(d))\n"
const WARNING = '"Array" does not fit this Structure at every Step: those Steps show the raw value.'

// Types the code, runs it, and steps forward until the label says Step `step` (Step 1 is before the first line runs,
// so Step n is after the first n - 1 lines).
async function runAndStepTo(page: Page, code: string, step: number): Promise<void> {
  await openRunner(page)
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+A')
  await page.keyboard.insertText(code)
  await page.getByTestId('run').click()
  await expect(page.getByTestId('step-label')).toHaveText(/^Step 1 of \d+$/)
  for (let i = 1; i < step; i++) await page.getByTestId('step-forward').click()
  await expect(page.getByTestId('step-label')).toHaveText(new RegExp(`^Step ${step} of \\d+$`))
}

test('a dict that gets a string key offers Array under + Add view; Array draws its int keys, then the raw value with a warning', async ({ page }) => {
  // Step 4 is the line `d['k'] = 'c'`, before it runs: the dict has the int keys only.
  await runAndStepTo(page, CODE, 4)
  const card = page.locator('[data-testid="card"][data-key="<module>::d"]')
  const picker = card.getByTestId('view-select')
  await expect(picker.locator('optgroup[label="+ Add view"] option')).toHaveText(['Array', 'Grid'])
  await expect(card).toHaveAttribute('data-view', 'hashMap')

  await picker.selectOption('array')
  await expect(card).toHaveAttribute('data-view', 'array')
  await expect(card.locator('[data-testid="array-row"] [data-testid="cell"]')).toHaveCount(2)
  await expect(card.getByTestId('card-warning')).toHaveText(WARNING)

  // Step 5 is after the string key has been added: the Array does not hold there, so the raw value is drawn.
  await page.getByTestId('step-forward').click()
  await expect(page.getByTestId('step-label')).toHaveText(/^Step 5 of \d+$/)
  await expect(card).toHaveAttribute('data-view', 'array')
  await expect(card.getByTestId('raw-block')).toHaveCount(1)
  await expect(card.getByTestId('card-warning')).toHaveText(WARNING)
})

test('choosing Hash map again brings back the hash map and drops the warning', async ({ page }) => {
  await runAndStepTo(page, CODE, 5)
  const card = page.locator('[data-testid="card"][data-key="<module>::d"]')
  await card.getByTestId('view-select').selectOption('array')
  await expect(card.getByTestId('card-warning')).toHaveText(WARNING)

  await card.getByTestId('view-select').selectOption('hashMap')
  await expect(card).toHaveAttribute('data-view', 'hashMap')
  await expect(card.getByTestId('hash-map')).toHaveCount(1)
  await expect(card.getByTestId('card-warning')).toHaveCount(0)
})
