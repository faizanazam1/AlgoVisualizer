// Smoke test for the first runnable app (ticket 08): type a program, run it, step with the buttons and the
// keyboard, and see the Value strip, the output and the current line change.
import { expect, openRunner, test } from './fixtures'

const PROGRAM = ['count = 1', 'count = count + 1', 'print("count is", count)', 'count = count * 10', ''].join('\n')

const valueOf = (page: import('@playwright/test').Page, name: string) =>
  page.locator(`[data-testid="value-item"][data-name="${name}"]`)

test('load, type a program, run, step with buttons and keys, and see the values change', async ({ page }) => {
  await openRunner(page)

  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+A')
  await page.keyboard.insertText(PROGRAM)

  await page.getByTestId('run').click()
  await expect(page.getByTestId('step-label')).toHaveText('Step 1 of 5')
  await expect(page.locator('.cm-line.algoviz-current')).toHaveText('count = 1')

  await page.getByTestId('step-forward').click()
  await expect(valueOf(page, 'count')).toContainText('1')
  await expect(page.locator('.cm-line.algoviz-current')).toHaveText('count = count + 1')

  // Keyboard: the focus is on a button, not in the editor, so ArrowRight steps.
  await page.keyboard.press('ArrowRight')
  await expect(valueOf(page, 'count')).toContainText('2')
  await expect(page.getByTestId('step-label')).toHaveText('Step 3 of 5')

  await page.keyboard.press('ArrowRight')
  await expect(page.getByTestId('stdout')).toHaveText('count is 2')

  await page.keyboard.press('ArrowRight')
  await expect(valueOf(page, 'count')).toContainText('20')

  // Step back with the keyboard from the last Step.
  await page.keyboard.press('ArrowLeft')
  await expect(valueOf(page, 'count')).toContainText('2')
  await expect(page.getByTestId('step-forward')).toBeEnabled()
})

test('code over the limit disables Run with the message', async ({ page }) => {
  await openRunner(page)
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+A')
  await page.keyboard.insertText('x = 1\n'.repeat(301))
  await expect(page.getByTestId('run')).toBeDisabled()
  await expect(page.getByTestId('banner')).toHaveText('Code is 301 lines; the limit is 300.')
})

test('a syntax error is marked at its line; an uncaught exception is underlined on its line in the last Step', async ({
  page,
}) => {
  await openRunner(page)
  const editor = page.locator('.cm-content')
  await editor.click()
  await page.keyboard.press('Control+A')
  await page.keyboard.insertText('x = 1\nprint(\n')
  await page.getByTestId('run').click()
  await expect(page.locator('.cm-line.algoviz-syntax')).toHaveText('print(')
  await expect(page.getByTestId('banner')).toContainText('SyntaxError')

  await editor.click()
  await page.keyboard.press('Control+A')
  await page.keyboard.insertText('x = 0\ny = 1 // x\n')
  await page.getByTestId('run').click()
  await expect(page.getByTestId('step-label')).toHaveText('Step 1 of 3')
  for (let i = 0; i < 5 && (await page.getByTestId('step-forward').isEnabled()); i++) {
    await page.getByTestId('step-forward').click()
  }
  await expect(page.locator('.cm-line.algoviz-uncaught')).toHaveText('y = 1 // x')
  await expect(page.getByTestId('banner')).toHaveAttribute('data-kind', 'uncaught')
  await expect(page.getByTestId('banner')).toContainText('ZeroDivisionError: division by zero (line 2)')
})
