// Share links (ticket 26; DESIGN.md section 11; D49), in the real page with Pyodide: the Share button writes the
// link into the address bar, opening the link runs the code and lands on the saved Step with the saved View, and a
// cut-off link shows a message and loads nothing.
import type { Page } from '@playwright/test'
import { expect, openRunner, test } from './fixtures'

const PROGRAM = [
  'stack = []',
  'for n in [3, 1, 2]:',
  '    stack.append(n)',
  'stack.pop()',
  'print("left", len(stack))',
  '',
].join('\n')

async function runProgram(page: Page): Promise<void> {
  await openRunner(page)
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+A')
  await page.keyboard.insertText(PROGRAM)
  await page.getByTestId('run').click()
  await expect(page.getByTestId('step-label')).toHaveText(/^Step 1 of \d+$/)
}

test('Share writes the code, the View and the Step into the address bar, and the link reopens them', async ({
  page,
  context,
}) => {
  await runProgram(page)
  const count = Number(/of (\d+)$/.exec((await page.getByTestId('step-label').textContent()) ?? '')?.[1])
  // Step 5 (four steps forward), where the stack exists, with its View changed to an array.
  await page.getByRole('heading', { name: 'AlgoVisualizer' }).click()
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight')
  await expect(page.getByTestId('step-label')).toHaveText(`Step 5 of ${count}`)
  await page.getByTestId('view-select').selectOption('array')
  await expect(page.getByTestId('card')).toHaveAttribute('data-view', 'array')

  await page.getByTestId('share').click()
  await expect(page.getByTestId('share-note')).toBeVisible()
  await expect(page).toHaveURL(/#s=.+\..{8}$/)
  const link = page.url()

  // Another page (a fresh load, as the recipient would have) runs the code and lands on the same Step.
  const recipient = await context.newPage()
  await recipient.goto(link)
  await expect(recipient.getByTestId('python-status')).toHaveText('Ready', { timeout: 60_000 })
  await expect(recipient.getByTestId('step-label')).toHaveText(`Step 5 of ${count}`, { timeout: 60_000 })
  await expect(recipient.locator('.cm-content')).toContainText('stack.pop()')
  await expect(recipient.getByTestId('card')).toHaveAttribute('data-view', 'array')
  await expect(recipient.getByTestId('banner').filter({ hasText: 'malformed' })).toHaveCount(0)
  await recipient.close()
})

test('a cut-off share link shows a message and loads nothing', async ({ page, context }) => {
  await runProgram(page)
  await page.getByTestId('share').click()
  await expect(page).toHaveURL(/#s=/)
  const cut = page.url().slice(0, -3)

  const recipient = await context.newPage()
  await recipient.goto(cut)
  await expect(recipient.getByTestId('python-status')).toHaveText('Ready', { timeout: 60_000 })
  await expect(recipient.getByTestId('banner')).toHaveAttribute('data-kind', 'share_error')
  await expect(recipient.getByTestId('banner')).toContainText('malformed or was cut off')
  await expect(recipient.getByTestId('step-label')).toHaveText('No Steps')
  await expect(recipient.locator('.cm-content')).not.toContainText('stack.pop()')
  await recipient.close()
})
