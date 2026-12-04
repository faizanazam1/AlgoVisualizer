// `# viz:` comments in the browser (DESIGN.md sections 6 and 10; ticket 23): a forced View is drawn, a forced View that
// does not hold at every Step is ignored with a warning on its Card, and an unknown name gets a note, not a failure.
import { expect, openRunner, test } from './fixtures'

async function runCode(page: import('@playwright/test').Page, code: string) {
  await openRunner(page)
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+A')
  await page.keyboard.insertText(code)
  await page.getByTestId('run').click()
  await expect(page.getByTestId('step-label')).toHaveText(/Step 1 of/)
  const scrubber = page.getByTestId('scrubber')
  await scrubber.fill((await scrubber.getAttribute('max')) ?? '0')
}

test('a forced View is drawn; one that cannot hold at every Step is ignored, with a warning on the Card', async ({ page }) => {
  await runCode(page, 'nums = [3, 1, 2]  # viz: nums as set\nnums.append(4)\nq = [1]  # viz: q as queue\nq.append(2)\n')

  const nums = page.locator('[data-testid="card"][data-key="<module>::nums"]')
  await expect(nums).toHaveAttribute('data-view', 'array')
  await expect(nums.getByTestId('card-warning')).toHaveText(
    'Line 1: "# viz: nums as set" is ignored, because it does not hold at every Step of this Structure.',
  )

  const q = page.locator('[data-testid="card"][data-key="<module>::q"]')
  await expect(q).toHaveAttribute('data-view', 'queue')
  await expect(q.getByTestId('card-warning')).toHaveCount(0)
})

test('an unknown View word and an unknown variable are noted above the Cards, and the run is not stopped', async ({ page }) => {
  await runCode(page, 'nums = [3, 1, 2]  # viz: nums as banana\ncount = 3  # viz: count as array\nnums.append(count)\n')

  const notes = page.getByTestId('magic-note')
  await expect(notes).toHaveCount(2)
  await expect(notes.nth(0)).toHaveText('Line 1: "# viz: nums as banana" names no View this app knows ("banana"), so it is ignored.')
  await expect(notes.nth(1)).toHaveText(
    'Line 2: "# viz: count as array" names "count", which no Structure in this run holds, so it is ignored.',
  )
  await expect(page.locator('[data-testid="card"][data-key="<module>::nums"]')).toHaveAttribute('data-view', 'array')
  await expect(page.getByTestId('banner')).toHaveCount(0)
})
