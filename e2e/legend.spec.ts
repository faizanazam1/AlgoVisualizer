// The legend in the browser (ticket 62): absent before a run, then under the recursion tree with the marks of the Trace,
// and it collapses and opens again.
import { expect, openRunner, test } from './fixtures'

test('the legend appears after a run with the marks of the Trace, and can be collapsed', async ({ page }) => {
  await openRunner(page)
  await expect(page.getByTestId('legend')).toHaveCount(0)

  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+A')
  await page.keyboard.insertText(
    ['nums = [3, 1, 2]', 'for i in range(1, len(nums)):', '    j = i', '    while j > 0 and nums[j - 1] > nums[j]:', '        nums[j - 1], nums[j] = nums[j], nums[j - 1]', '        j -= 1', ''].join(
      '\n',
    ),
  )
  await page.getByTestId('run').click()
  await expect(page.getByTestId('step-label')).not.toHaveText('No Steps')

  const legend = page.getByTestId('legend')
  await expect(legend).toBeVisible()
  const marks = legend.getByTestId('legend-mark')
  await expect(marks.first()).toHaveAttribute('data-mark', 'current')
  await expect(legend.locator('[data-mark="write"]')).toBeVisible()
  await expect(legend.locator('[data-mark="sorted"]')).toBeVisible()
  await expect(legend.locator('[data-mark="queued"]')).toHaveCount(0)

  // It sits under the recursion tree panel, which is behind the toggle beneath the Cards (ticket 78).
  await page.getByTestId('frames-toggle').click()
  const tree = await page.getByRole('region', { name: 'Recursion tree' }).boundingBox()
  const box = await legend.boundingBox()
  expect(box!.y).toBeGreaterThan(tree!.y + tree!.height - 1)

  const toggle = page.getByTestId('legend-toggle')
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await expect(marks.first()).toBeHidden()
  await toggle.click()
  await expect(marks.first()).toBeVisible()
})
