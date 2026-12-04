// Graphs in the browser (DESIGN.md sections 6, 7 and 10; ticket 52): a BFS over an adjacency dict is drawn as a graph, with
// its arrows (a mutual pair is one line with no arrowheads), the BFS's current node as a Label on its vertex, and "View as"
// to the hash map and back. The spec steps until the Label is drawn, so it does not depend on exact Step numbers.
import { expect, openRunner, test } from './fixtures'
import type { Page } from '@playwright/test'

const BFS = [
  'graph = {0: [1, 2], 1: [2], 2: [0]}',
  '',
  '',
  'def bfs(graph, start):',
  '    seen = {start}',
  '    queue = [start]',
  '    order = []',
  '    while queue:',
  '        node = queue.pop(0)',
  '        order.append(node)',
  '        for nxt in graph[node]:',
  '            if nxt not in seen:',
  '                seen.add(nxt)',
  '                queue.append(nxt)',
  '    return order',
  '',
  '',
  'print(bfs(graph, 0))',
].join('\n')

// Steps forward until an element matching the CSS selector is drawn, or gives up after `limit` Steps.
async function stepUntilVisible(page: Page, selector: string, limit = 300): Promise<void> {
  for (let i = 0; i < limit && (await page.locator(selector).count()) === 0; i++) {
    await page.getByTestId('step-forward').click()
  }
}

test('a BFS over an adjacency dict is a graph: its arrows, its mutual pair, the current node as a Label, and View as', async ({ page }) => {
  await openRunner(page)
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+A')
  await page.keyboard.insertText(BFS)
  await page.getByTestId('run').click()
  await expect(page.getByTestId('step-label')).toHaveText(/Step 1 of/)
  const scrubber = page.getByTestId('scrubber')
  await scrubber.fill(await scrubber.getAttribute('max') ?? '0')

  // At the last Step the dict is still a module variable, so its graph is drawn with all its vertices and arrows: 0->1,
  // 1->2, and the pair 0 and 2, which is one mutual edge with no arrowheads.
  const graph = page.locator('[data-testid="card"][data-view="graph"]')
  await expect(graph).toHaveCount(1)
  await expect(graph.getByTestId('graph-vertex')).toHaveCount(3)
  await expect(graph.locator('[data-testid="graph-vertex"][data-vertex="0"]')).toHaveCount(1)
  await expect(graph.getByTestId('graph-edge')).toHaveCount(3)
  await expect(graph.locator('[data-testid="graph-edge"][data-mutual="true"]')).toHaveAttribute('data-edge', '0->2')
  await expect(graph.locator('[data-testid="graph-edge"]:not([data-mutual])')).toHaveCount(2)

  // Back at the start the BFS is running: the current node labels its vertex, and the Value strip leaves the name out.
  await scrubber.fill('0')
  await stepUntilVisible(page, '[data-testid="card"][data-view="graph"] [data-testid="node-label"]')
  await expect(graph.getByTestId('node-label')).toHaveText('node')
  await expect(graph.locator('[data-testid="graph-vertex"][data-labels="node"]')).toHaveCount(1)
  await expect(page.getByTestId('value-strip').locator('[data-testid="value-item"][data-name="node"]')).toHaveCount(0)

  // "View as" lists the hash map, and it can be chosen; the graph is then offered again.
  const key = await graph.getAttribute('data-key')
  const card = page.locator(`[data-testid="card"][data-key="${key}"]`)
  await card.getByTestId('view-select').selectOption('hashMap')
  await expect(card).toHaveAttribute('data-view', 'hashMap')
  await expect(page.locator('[data-testid="card"][data-view="graph"]')).toHaveCount(0)
  await card.getByTestId('view-select').selectOption('graph')
  await expect(card).toHaveAttribute('data-view', 'graph')
  await expect(card.getByTestId('graph-vertex')).not.toHaveCount(0)
})
