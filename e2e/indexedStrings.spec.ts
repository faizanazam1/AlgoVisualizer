// Indexed strings drawn as array Cards in the browser (ticket 13): a string the code indexes gets a Card of its
// characters with Index Labels; a string it does not index stays in the Value strip; a rebinding updates the Card.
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

test('a string the code indexes is an array Card of its characters, with Labels; the string it does not index is in the strip', async ({ page }) => {
  await runProgram(
    page,
    [
      'def first_at_least(s, target):',
      '    lo = 0',
      '    hi = len(s)',
      '    while lo < hi:',
      '        mid = (lo + hi) // 2',
      '        if s[mid] < target:',
      '            lo = mid + 1',
      '        else:',
      '            hi = mid',
      '    return lo',
      '',
      '',
      'print(first_at_least("abcdefghij", "f"))',
      '',
    ].join('\n'),
  )
  await stepUntilVisible(page, '[data-testid="card"] [data-testid="cell"]')
  const card = page.getByTestId('card').filter({ has: page.getByTestId('card-title').filter({ hasText: /^s$/ }) })
  await expect(card).toHaveCount(1)
  await expect(card).toHaveAttribute('data-view', 'array')
  // The first cell is the first letter, and hi starts past the last one: a ghost cell with its Label.
  await expect(card.locator('[data-testid="cell"]').first()).toHaveText('a')
  await stepUntilVisible(page, '[data-testid="ghost-cell"]')
  await expect(card.locator('[data-testid="ghost-cell"]')).toHaveCount(1)
  await expect(card.getByTestId('index-label').filter({ hasText: /^hi$/ })).toHaveCount(1)
  // The string is in its Card, so it is not repeated in the Value strip; the string the code never indexes is.
  await expect(page.getByTestId('value-strip')).not.toContainText('s =')
  await expect(page.getByTestId('value-strip')).toContainText('target')
})

test('rebinding a string (s = s[1:]) updates its Card in place', async ({ page }) => {
  await runProgram(
    page,
    [
      'def drop_front(s):',
      '    i = 0',
      '    while i < 3:',
      '        if s[i] == "a":',
      '            s = s[1:]',
      '        i += 1',
      '    return s',
      '',
      '',
      'print(drop_front("banana"))',
      '',
    ].join('\n'),
  )
  const sCard = () => page.getByTestId('card').filter({ has: page.getByTestId('card-title').filter({ hasText: /^s$/ }) })
  const text = async () => (await sCard().locator('[data-testid="cell"]').allTextContents()).join('')
  await stepUntilVisible(page, '[data-testid="card"] [data-testid="cell"]')
  expect(await text()).toBe('banana')
  // Step until the string has been rebound: the same Card now holds the shorter text.
  for (let i = 0; i < 300 && (await text()) !== 'anana'; i++) await page.getByTestId('step-forward').click()
  expect(await text()).toBe('anana')
  await expect(sCard()).toHaveCount(1)
})
