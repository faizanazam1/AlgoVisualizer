// Linked lists drawn in the browser (ticket 15): the reverse-list gallery program is one linked-list Card, its nodes
// are boxes joined by arrows, and the variables that point at a node are Labels above it.
import { expect, openRunner, test } from './fixtures'

test('a reversed list is a linked-list Card whose nodes are labelled by the variables pointing at them', async ({ page }) => {
  await openRunner(page)
  await page.getByTestId('gallery').selectOption('gallery_reverse_linked_list')

  // The example runs as it loads and starts at Step 1. Step 19 (18 steps on) is `prev = head` inside reverse_list.
  await expect(page.getByTestId('step-label')).toHaveText(/Step 1 of/)
  for (let i = 0; i < 18; i++) await page.getByTestId('step-forward').click()
  await expect(page.getByTestId('step-label')).toHaveText(/Step 19 of/)

  const card = page.getByTestId('card')
  await expect(card).toHaveCount(1)
  await expect(card).toHaveAttribute('data-view', 'linked')
  // The title lists the Selected Frame's names that point at the list (D38).
  await expect(page.getByTestId('card-title')).toHaveText('head = prev = following')

  const linked = card.getByTestId('linked-list')
  await expect(linked).not.toHaveAttribute('data-doubly', 'true')
  await expect(card.getByTestId('node')).toHaveCount(3)
  // Nodes are in Heap order (the list's last node first): value 2 is labelled following, value 1 is head and prev.
  await expect(card.getByTestId('node-label')).toHaveText(['following', 'head', 'prev'])
  await expect(card.locator('[data-testid="node"][data-labels="head,prev"]')).toHaveText(/1/)
  // Only the link already reversed is drawn: value 2 points back to value 3.
  await expect(card.locator('[data-testid="link-edge"][data-kind="next"]')).toHaveCount(1)
})

test('hiding the list Card moves it to the hidden-Cards menu, which names it by the variables that refer to the list', async ({ page }) => {
  await openRunner(page)
  await page.getByTestId('gallery').selectOption('gallery_reverse_linked_list')
  await expect(page.getByTestId('step-label')).toHaveText(/Step 1 of/)
  for (let i = 0; i < 18; i++) await page.getByTestId('step-forward').click()
  await expect(page.getByTestId('step-label')).toHaveText(/Step 19 of/)

  await expect(page.getByTestId('card-title')).toHaveText(['head = prev = following'])
  await expect(page.getByTestId('hidden-cards')).toHaveCount(0)

  // Hiding the list's Card moves it to the hidden-Cards menu, under the same names (ticket 85, D112); choosing it there shows
  // the Card again.
  await page.getByTestId('card').getByRole('button', { name: 'Hide', exact: true }).click()
  await expect(page.getByTestId('card')).toHaveCount(0)
  await expect(page.getByTestId('hidden-cards').locator('option')).toHaveText(['Hidden (1)', 'head = prev = following'])
  await page.getByTestId('hidden-cards').selectOption({ label: 'head = prev = following' })
  await expect(page.getByTestId('card-title')).toHaveText(['head = prev = following'])
  await expect(page.getByTestId('hidden-cards')).toHaveCount(0)
})
