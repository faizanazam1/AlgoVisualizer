// Graphs in the browser (DESIGN.md sections 6, 7 and 10; ticket 52): a BFS over an adjacency dict is drawn as a graph, with
// its arrows (a mutual pair is one line with no arrowheads), the BFS's current node as a Label on its vertex, and "View as"
// to the hash map and back. The spec steps until the Label is drawn, so it does not depend on exact Step numbers.
import { expect, expectCardBodiesFit, openRunner, showAllCards, test } from './fixtures'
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

// Ticket 79 (D106): while a BFS works on its own containers the graph (a parameter it only reads) is folded away, so these
// specs open the folded row at the last Step, where it is there, and go back to the first Step with every Card drawn.
async function openAllCards(page: Page): Promise<void> {
  const scrubber = page.getByTestId('scrubber')
  await scrubber.fill((await scrubber.getAttribute('max')) ?? '0')
  await showAllCards(page)
  await scrubber.fill('0')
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
  await showAllCards(page)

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

test('the BFS over an adjacency dict: each Card body fits its content at the first, middle and last Step (ticket 53, D75)', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 900 }) // one wide canvas column; see cardOverflow.spec.ts
  await openRunner(page)
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+A')
  await page.keyboard.insertText(BFS)
  await page.getByTestId('run').click()
  const label = page.getByTestId('step-label')
  await expect(label).toHaveText(/^Step 1 of \d+$/)
  const total = Number((await label.textContent())?.match(/of (\d+)$/)?.[1])
  for (const step of [1, Math.ceil(total / 2), total]) {
    await page.getByTestId('scrubber').fill(String(step - 1))
    await expect(label).toHaveText(`Step ${step} of ${total}`)
    const checked = await expectCardBodiesFit(page, `BFS at Step ${step} of ${total}`)
    if (step === total) expect(checked).toBeGreaterThan(0)
  }
})

// A graph that gains an edge: the edge is the one written at that Step, and no other edge is (ticket 65).
const ADD_EDGE = ['graph = {0: [1], 1: [], 2: []}', 'graph[1].append(2)', 'print(graph)'].join('\n')

test('the edge a step adds is drawn in the write style, and the edge already there is not', async ({ page }) => {
  await openRunner(page)
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+A')
  await page.keyboard.insertText(ADD_EDGE)
  await page.getByTestId('run').click()
  await expect(page.getByTestId('step-label')).toHaveText(/Step 1 of/)
  await page.getByTestId('scrubber').fill('0')

  // The first Step drawn with a written edge is the one after `graph[1].append(2)`: the edge 1->2 is new there.
  await stepUntilVisible(page, '[data-testid="card"][data-view="graph"] [data-testid="graph-edge"][data-changed="write"]')
  const graph = page.locator('[data-testid="card"][data-view="graph"]')
  await expect(graph.locator('[data-testid="graph-edge"][data-edge="1->2"]')).toHaveAttribute('data-changed', 'write')
  await expect(graph.locator('[data-testid="graph-edge"][data-changed="write"]')).toHaveCount(1)
  await expect(graph.locator('[data-testid="graph-edge"][data-edge="0->1"]')).not.toHaveAttribute('data-changed', 'write')
})

// Course Schedule's graph has no cycle and no mutual edge, so it is drawn in layers: every arrow points down (ticket 69).
test('Course Schedule is drawn in layers, every arrow pointing down', async ({ page }) => {
  await openRunner(page)
  await page.getByTestId('gallery').selectOption('gallery_course_schedule')
  await page.getByTestId('run').click()
  const label = page.getByTestId('step-label')
  await expect(label).toHaveText(/^Step 1 of \d+$/)
  const total = Number((await label.textContent())?.match(/of (\d+)$/)?.[1])
  // The scrubber can be filled before the run's first render settles; fill again until the last Step shows.
  await expect(async () => {
    await page.getByTestId('scrubber').fill(String(total - 1))
    await expect(label).toHaveText(`Step ${total} of ${total}`, { timeout: 1000 })
  }).toPass()
  await showAllCards(page)

  const graph = page.locator('[data-testid="card"][data-view="graph"]').first()
  const centres = new Map<string, number>()
  for (const vertex of await graph.locator('[data-testid="graph-vertex"]').all()) {
    const box = await vertex.boundingBox()
    centres.set((await vertex.getAttribute('data-vertex'))!, box!.y + box!.height / 2)
  }
  const ids = await graph.locator('[data-testid="graph-edge"]').evaluateAll((edges) => edges.map((e) => e.getAttribute('data-edge')!))
  expect(ids.length).toBeGreaterThan(0)
  for (const id of ids) {
    const [from, to] = id.split('->')
    expect(centres.get(to)!, `${id} points down`).toBeGreaterThan(centres.get(from)!)
  }
})

// Ticket 64: the BFS of the gallery's Shortest Path marks its graph's vertices. dist (a hash map of vertices) marks them
// visited, the queue marks them queued, and both Cards stay. The legend lists both marks.
test('the BFS over a graph marks visited and queued vertices, keeps dist and queue as Cards, and the legend lists both', async ({ page }) => {
  await openRunner(page)
  await page.getByTestId('gallery').selectOption('gallery_shortest_path_bfs')
  await expect(page.getByTestId('step-label')).toHaveText(/^Step 1 of \d+$/)

  await openAllCards(page)
  // The graph is drawn from Step 5 on. Steps forward until one vertex is queued and another is visited but not queued
  // (Step 33 in this program).
  const graph = page.locator('[data-testid="card"][data-view="graph"]')
  const queued = graph.locator('[data-testid="graph-vertex"][data-queued="true"]')
  const visitedOnly = graph.locator('[data-testid="graph-vertex"][data-visited="true"]:not([data-queued])')
  for (let i = 0; i < 300 && ((await queued.count()) === 0 || (await visitedOnly.count()) === 0); i++) {
    await page.getByTestId('step-forward').click()
  }
  await expect(graph).toHaveCount(1)
  await expect(queued).not.toHaveCount(0)
  await expect(visitedOnly).not.toHaveCount(0)

  // The queued vertex has its dotted ring; the visited vertex has the grid's visited fill, which is a pattern as well as a colour.
  await expect(graph.getByTestId('graph-queued-ring')).toHaveCount(await queued.count())
  await expect(visitedOnly.locator('div.rounded-full').first()).toHaveCSS('background-image', /repeating-linear-gradient/)

  // dist and queue keep their own Cards, with their own Views.
  await expect(page.locator('[data-testid="card"][data-key="shortest_path::dist"]')).toHaveAttribute('data-view', 'hashMap')
  await expect(page.locator('[data-testid="card"][data-key="shortest_path::queue"]')).toHaveAttribute('data-view', 'queue')

  const legend = page.getByTestId('legend')
  await expect(legend.locator('[data-mark="visited"]')).toBeVisible()
  await expect(legend.locator('[data-mark="queued"]')).toBeVisible()
})

// Ticket 66: the edge a BFS loop is walking along is drawn in the accent colour and thicker, on the neighbour loop's body.
test('the edge a BFS loop is walking along is the one explored edge: one accent edge inside the neighbour loop', async ({ page }) => {
  await openRunner(page)
  await page.getByTestId('gallery').selectOption('gallery_shortest_path_bfs')
  await expect(page.getByTestId('step-label')).toHaveText(/^Step 1 of \d+$/)
  await openAllCards(page)
  await stepUntilVisible(page, '[data-explored="true"]')
  await expect(page.locator('[data-testid="card"][data-view="graph"] [data-explored="true"]')).toHaveCount(1)
  await expect(page.locator('[data-explored="true"]')).toHaveCount(1)
})
