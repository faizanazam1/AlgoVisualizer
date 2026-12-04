// A caught RecursionError through a hidden lambda ends tracing early; the page says so (ticket 47).
// Not a DESIGN.md section 9 limit, so it lives outside the limits suite.
import { expect, openRunner, test } from './fixtures'

const LAMBDA_PROGRAM = [
  'f = lambda n: f(n - 1) + 1 if n else 0',
  'try:',
  '    x = f(5000)',
  'except RecursionError:',
  '    pass',
  'y = 2',
  '',
].join('\n')

test.describe('tracing stopped after a caught RecursionError', () => {
  test.beforeEach(async ({ page }) => {
    await openRunner(page)
  })

  test('the lambda program shows the tracing-stopped banner naming line 3', async ({ page }) => {
    await page.locator('.cm-content').click()
    await page.keyboard.press('Control+A')
    await page.keyboard.insertText(LAMBDA_PROGRAM)
    await page.getByTestId('run').click()
    const banner = page.getByTestId('banner')
    await expect(banner).toHaveAttribute('data-kind', 'tracing_stopped')
    await expect(banner).toHaveText(
      'Recording stopped at line 3 after a RecursionError was caught. The code after it ran, but no more Steps were recorded.',
    )
    await expect(page.getByTestId('banner')).toHaveCount(1)
  })
})
