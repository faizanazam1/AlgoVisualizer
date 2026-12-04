// Trees and tries drawn in the browser (ticket 16): the gallery max-depth tree is one binary-tree Card with a box per node
// and an arrow per child, and the gallery trie is one trie Card whose edges carry their keys.
import { expect, openRunner, test } from './fixtures'

test('the max-depth tree is a binary-tree Card: five node boxes, four child arrows, and the root labelled', async ({ page }) => {
  await openRunner(page)
  await page.getByTestId('gallery').selectOption('gallery_max_depth')

  // Step 58 is `root = ...` finishing in <module>, with the whole tree built.
  await expect(page.getByTestId('step-label')).toHaveText(/Step 1 of/)
  await page.getByTestId('scrubber').fill('57')
  await expect(page.getByTestId('step-label')).toHaveText(/Step 58 of/)

  const card = page.getByTestId('card')
  await expect(card).toHaveCount(1)
  await expect(card).toHaveAttribute('data-view', 'binary')
  await expect(page.getByTestId('card-title')).toHaveText('root')

  const tree = card.getByTestId('tree')
  await expect(tree).toHaveAttribute('data-shape', 'binary')
  await expect(card.getByTestId('tree-node')).toHaveCount(5)
  await expect(card.getByTestId('tree-edge')).toHaveCount(4)
  // In-order position: 9, 3, 15, 20, 7, left to right; the root (3) is labelled with the variable that names it.
  await expect(card.locator('[data-testid="tree-node"][data-labels="root"]')).toContainText('3')
  await expect(card.getByTestId('node-label')).toHaveText(['root'])
})

test('the gallery trie is a trie Card captioned Trie, with each edge labelled by its key', async ({ page }) => {
  await openRunner(page)
  await page.getByTestId('gallery').selectOption('gallery_implement_trie')
  await expect(page.getByTestId('step-label')).toHaveText(/Step 1 of/)

  // Jump to the last Step, where both words are in the trie.
  const scrubber = page.getByTestId('scrubber')
  await scrubber.fill(await scrubber.getAttribute('max') ?? '0')

  const card = page.getByTestId('card')
  await expect(card).toHaveAttribute('data-view', 'trie')
  await expect(card.getByTestId('tree-caption')).toHaveText('Trie')
  await expect(card.getByTestId('tree-edge-label')).toHaveText(['c', 'a', 't', 'r'])
  await expect(card.getByTestId('tree-node')).toHaveCount(5)
})
