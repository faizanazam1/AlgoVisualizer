import { expect, test } from './fixtures'

test('placeholder page shows the heading', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'AlgoVisualizer' })).toBeVisible()
})
