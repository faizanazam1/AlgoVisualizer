// Gallery smoke tests (ticket 27): pick an example and it runs with its Card; picking one over unsaved edits asks first.
import { expect, openRunner, test } from './fixtures'

test('pick an example: it replaces the editor, runs, and its Card appears', async ({ page }) => {
  await openRunner(page)
  await page.getByTestId('gallery').selectOption('gallery_two_sum_ii')

  await expect(page.getByTestId('step-label')).toHaveText('Step 1 of 20')
  await expect(page.locator('.cm-line').first()).toHaveText('# gallery: 1 | Two Sum II | Two pointers')

  await page.getByTestId('step-forward').click()
  await page.getByTestId('step-forward').click()
  const card = page.getByTestId('card')
  await expect(card).toHaveCount(1)
  await expect(card).toHaveAttribute('data-view', 'array')
  await expect(page.getByTestId('card-title')).toHaveText('numbers')
  await expect(card.getByTestId('cell')).toHaveText(['2', '7', '11', '15'])
})

test('picking an example over unsaved edits asks first: cancel keeps the code, OK replaces it', async ({ page }) => {
  await openRunner(page)
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+A')
  await page.keyboard.insertText('mine = 1\n')

  page.once('dialog', (dialog) => {
    expect(dialog.message()).toContain('Your edits will be lost')
    void dialog.dismiss()
  })
  await page.getByTestId('gallery').selectOption('gallery_climbing_stairs')
  await expect(page.locator('.cm-content')).toContainText('mine = 1')
  await expect(page.getByTestId('step-label')).toHaveText('No Steps')

  page.once('dialog', (dialog) => void dialog.accept())
  await page.getByTestId('gallery').selectOption('gallery_climbing_stairs')
  await expect(page.locator('.cm-line').first()).toHaveText('# gallery: 14 | Climbing Stairs | One-dimensional DP')
  await expect(page.getByTestId('step-label')).toHaveText('Step 1 of 17')
})
