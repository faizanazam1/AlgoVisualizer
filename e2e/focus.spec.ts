// The folded Cards and the hidden-Cards menu in the browser (tickets 84 and 85, D111, D112): "View all" names no Structures and
// draws the folded Cards under the active and previous ones; a hidden Card is shown again from the menu beside it, in its place.
import { expect, openRunner, test } from './fixtures'
import type { Page } from '@playwright/test'

// Four lists made one after another, then `a` changed: at the last Step `a` is active, so the folded Cards come after it.
const FOUR = ['a = [1, 2]', 'b = [3, 4]', 'c = [5, 6]', 'd = [7, 8]', 'a.append(9)', 'print(a)', ''].join('\n')

async function runToEnd(page: Page): Promise<void> {
  await openRunner(page)
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+A')
  await page.keyboard.insertText(FOUR)
  await page.getByTestId('run').click()
  await expect(page.getByTestId('step-label')).not.toHaveText('No Steps')
  const scrubber = page.getByTestId('scrubber')
  await scrubber.fill((await scrubber.getAttribute('max'))!)
}

const titles = (page: Page) => page.getByTestId('card-title').allTextContents()

test('"View all" names no Structures and draws the folded Cards under the active and previous ones (ticket 84)', async ({ page }) => {
  await runToEnd(page)
  const row = page.getByTestId('folded-cards')
  await expect(row).toHaveText('View all')
  await expect(page.getByTestId('card')).toHaveCount(2)
  const focused = await titles(page)
  expect(focused).toContain('a')

  await row.click()
  await expect(row).toHaveText('Show fewer')
  await expect(page.getByTestId('card')).toHaveCount(4)
  const all = await titles(page)
  // The two focused Cards stay first, in the same order; the others are added below them.
  expect(all.slice(0, 2)).toEqual(focused)
  expect([...all].sort()).toEqual(['a', 'b', 'c', 'd'])

  await row.click()
  await expect(row).toHaveText('View all')
  expect(await titles(page)).toEqual(focused)
})

test('a hidden Card is listed in the menu beside "View all" and comes back to its place when chosen (ticket 85)', async ({ page }) => {
  await runToEnd(page)
  await expect(page.getByTestId('hidden-cards')).toHaveCount(0)
  const focused = await titles(page)

  // Hiding the active Card `a`: it leaves the Cards, and the menu lists it.
  const active = page.getByTestId('card').filter({ has: page.getByTestId('card-title').filter({ hasText: /^a$/ }) })
  await active.getByRole('button', { name: 'Hide', exact: true }).click()
  await expect(page.getByTestId('card-title').filter({ hasText: /^a$/ })).toHaveCount(0)
  const menu = page.getByTestId('hidden-cards')
  await expect(menu.locator('option')).toHaveText(['Hidden (1)', 'a'])
  // The menu sits on the row of "View all", above the Cards.
  const [menuBox, rowBox, cardBox] = await Promise.all([menu.boundingBox(), page.getByTestId('folded-cards').boundingBox(), page.getByTestId('card').first().boundingBox()])
  expect(Math.abs(menuBox!.y - rowBox!.y)).toBeLessThan(4)
  expect(cardBox!.y).toBeGreaterThan(menuBox!.y + menuBox!.height - 1)

  // Chosen again, `a` is still the active Card at this Step, so it is drawn where it was; the menu goes away.
  await menu.selectOption({ label: 'a' })
  await expect(page.getByTestId('hidden-cards')).toHaveCount(0)
  expect(await titles(page)).toEqual(focused)
})

test('a hidden Card that is neither active nor previous goes back to the folded Cards (ticket 85)', async ({ page }) => {
  await runToEnd(page)
  const focused = await titles(page)
  await page.getByTestId('folded-cards').click()
  const folded = (await titles(page)).slice(2)
  const other = folded[0]
  const card = page.getByTestId('card').filter({ has: page.getByTestId('card-title').filter({ hasText: new RegExp(`^${other}$`) }) })
  await card.getByRole('button', { name: 'Hide', exact: true }).click()
  await page.getByTestId('folded-cards').click()
  await expect(page.getByTestId('folded-cards')).toHaveText('View all')
  expect(await titles(page)).toEqual(focused)

  await page.getByTestId('hidden-cards').selectOption({ label: other })
  // Shown again, it is folded: the two drawn Cards are the same, and "View all" draws it below them.
  expect(await titles(page)).toEqual(focused)
  await page.getByTestId('folded-cards').click()
  expect((await titles(page)).slice(2)).toContain(other)
})
