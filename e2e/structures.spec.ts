// Structures drawn as Cards in the browser (ticket 11): a list program gives an array Card named after its
// variable, and its cells change as the user steps.
import { expect, openRunner, test } from './fixtures'

test('a list program shows an array Card named after its variable, and the cells change on each step', async ({
  page,
}) => {
  await openRunner(page)
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+A')
  await page.keyboard.insertText('nums = [3, 1, 2]\nnums[0] = 5\n')
  await page.getByTestId('run').click()

  // Step 1 is before the list exists: no Card yet.
  await expect(page.getByTestId('step-label')).toHaveText('Step 1 of 3')
  await expect(page.getByTestId('card')).toHaveCount(0)

  await page.getByTestId('step-forward').click()
  const card = page.getByTestId('card')
  await expect(card).toHaveCount(1)
  await expect(card).toHaveAttribute('data-view', 'array')
  await expect(page.getByTestId('card-title')).toHaveText('nums')
  await expect(card.getByTestId('cell')).toHaveText(['3', '1', '2'])

  await page.getByTestId('step-forward').click()
  await expect(card.getByTestId('cell').first()).toHaveText('5')
  await expect(card.getByTestId('cell')).toHaveText(['5', '1', '2'])

  // Stepping back restores the earlier cells.
  await page.getByTestId('step-back').click()
  await expect(card.getByTestId('cell').first()).toHaveText('3')
})
