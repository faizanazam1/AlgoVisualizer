// Heaps in the browser (DESIGN.md sections 6, 7 and 10; ticket 19): a heapq list is drawn as its array and, under it, a
// mirrored tree. Hovering a cell rings its tree node and hovering a node rings its cell; the heapq note is shown.
import { expect, openRunner, test } from './fixtures'

test('the kth-largest heap is an array with its mirrored tree: hovering a cell or a node links the two', async ({ page }) => {
  await openRunner(page)
  await page.getByTestId('gallery').selectOption('gallery_kth_largest')
  // Wait for the run to land before reading the last Step.
  await expect(page.getByTestId('step-label')).toHaveText(/Step 1 of/)
  const scrubber = page.getByTestId('scrubber')
  await scrubber.fill(await scrubber.getAttribute('max') ?? '0')

  const heap = page.locator('[data-testid="card"][data-view="heap"]')
  await expect(heap).toHaveCount(1)
  await expect(heap.getByTestId('cell')).toHaveText(['5', '6'])
  await expect(heap.getByTestId('heap-node')).toHaveText(['5', '6'])
  await expect(heap.getByTestId('heap-edge')).toHaveCount(1)
  await expect(page.getByTestId('heap-note')).toContainText('heapq calls')

  await heap.getByTestId('cell').nth(1).hover()
  await expect(heap.locator('[data-testid="heap-node"][data-hover="true"]')).toHaveAttribute('data-index', '1')
  await expect(heap.locator('[data-testid="cell"][data-hover="true"]')).toHaveAttribute('data-index', '1')

  await heap.locator('[data-testid="heap-node"][data-index="0"]').hover()
  await expect(heap.locator('[data-testid="cell"][data-hover="true"]')).toHaveAttribute('data-index', '0')
  await expect(heap.locator('[data-testid="heap-node"][data-hover="true"]')).toHaveAttribute('data-index', '0')

  await page.mouse.move(0, 0)
  await expect(heap.locator('[data-hover="true"]')).toHaveCount(0)
})

test('a heap of tuples shows each (priority, item) inline in the array and in the tree', async ({ page }) => {
  await openRunner(page)
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+A')
  await page.keyboard.insertText('import heapq\ntasks = []\nheapq.heappush(tasks, (3, "write"))\nheapq.heappush(tasks, (1, "read"))\n')
  await page.getByTestId('run').click()
  await expect(page.getByTestId('step-label')).toHaveText(/Step 1 of/)
  const scrubber = page.getByTestId('scrubber')
  await scrubber.fill(await scrubber.getAttribute('max') ?? '0')

  const heap = page.locator('[data-testid="card"][data-view="heap"]')
  await expect(heap.getByTestId('cell')).toHaveText(["(1, 'read')", "(3, 'write')"])
  await expect(heap.getByTestId('heap-node')).toHaveText(["(1, 'read')", "(3, 'write')"])
})
