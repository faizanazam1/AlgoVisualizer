// Chips in the browser (DESIGN.md sections 5 and 10; ticket 17): the queue of tree nodes in the gallery's level-order BFS
// draws each node as a Chip, and hovering (or focusing) a Chip highlights its node on the tree's own Card.
import { expect, openRunner, showAllCards, test } from './fixtures'

test('hovering a queue Chip highlights its node on the tree Card, and leaving clears it', async ({ page }) => {
  await openRunner(page)
  await page.getByTestId('gallery').selectOption('gallery_level_order_bfs')
  // Step index 40 (Step 41): the queue holds several nodes.
  await page.getByTestId('scrubber').fill('40')
  await expect(page.getByTestId('step-label')).toHaveText('Step 41 of 74')

  // The tree is folded at this Step (ticket 79): its Card is opened with the folded row before the Chip is hovered.
  await showAllCards(page)
  const queue = page.locator('[data-testid="card"][data-view="queue"]')
  const tree = page.locator('[data-testid="card"][data-view="binary"]')
  const chips = queue.getByTestId('chip')
  await expect(chips.first()).toBeVisible()
  expect(await chips.count()).toBeGreaterThan(1)

  const first = chips.first()
  const nodeId = await first.getAttribute('data-node')
  const text = await first.textContent()
  await first.hover()
  const highlighted = tree.locator('[data-testid="tree-node"][data-highlight="true"]')
  await expect(highlighted).toHaveCount(1)
  await expect(highlighted).toHaveAttribute('data-id', nodeId!)
  await expect(highlighted).toContainText(text!)

  // No arrows between Cards: the queue's drawing has no SVG edges of its own (its header's icons are not drawings).
  await expect(queue.getByTestId('card-body').locator('svg path')).toHaveCount(0)

  await page.mouse.move(0, 0)
  await expect(tree.locator('[data-testid="tree-node"][data-highlight="true"]')).toHaveCount(0)
})

test('a Chip takes keyboard focus, and focusing it highlights the same node', async ({ page }) => {
  await openRunner(page)
  await page.getByTestId('gallery').selectOption('gallery_level_order_bfs')
  await page.getByTestId('scrubber').fill('40')
  await expect(page.getByTestId('step-label')).toHaveText('Step 41 of 74')

  await showAllCards(page)
  const chip = page.locator('[data-testid="card"][data-view="queue"]').getByTestId('chip').last()
  const nodeId = await chip.getAttribute('data-node')
  await chip.focus()
  await expect(page.locator('[data-testid="card"][data-view="binary"] [data-testid="tree-node"][data-highlight="true"]')).toHaveAttribute('data-id', nodeId!)
})
