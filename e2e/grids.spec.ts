// Grids (ticket 21) and the visited overlay (ticket 22) in the browser: a list of lists is a grid with ragged rows, its
// row and column Labels, and its read and written cells are outlined differently. A set or queue of pairs on a grid is
// drawn on its cells, and the View choice brings the set back as its own Card.
import type { Page } from '@playwright/test'
import { expect, openRunner, test } from './fixtures'

// Types the code, runs it, and steps forward until the label says Step `step` (Step 1 is before the first line runs,
// so Step n is after the first n - 1 lines).
async function runAndStepTo(page: Page, code: string, step: number): Promise<void> {
  await openRunner(page)
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+A')
  await page.keyboard.insertText(code)
  await page.getByTestId('run').click()
  await expect(page.getByTestId('step-label')).toHaveText(/^Step 1 of \d+$/)
  for (let i = 1; i < step; i++) await page.getByTestId('step-forward').click()
  await expect(page.getByTestId('step-label')).toHaveText(new RegExp(`^Step ${step} of \\d+$`))
}

test('a list of lists is a grid with ragged rows; r and c label the row and column, and the read cell is outlined', async ({ page }) => {
  await runAndStepTo(page, 'grid = [[1, 2], [3, 4, 5]]\nr = 1\nc = 2\nx = grid[r][c]\n', 4)
  const grid = page.locator('[data-testid="card"][data-key="<module>::grid"]')
  await expect(grid).toHaveAttribute('data-view', 'grid')
  await expect(grid.getByTestId('grid-cell')).toHaveCount(5)
  await expect(grid.locator('[data-testid="grid-cell"][data-row="0"]')).toHaveCount(2)
  await expect(grid.locator('[data-testid="grid-cell"][data-row="1"]')).toHaveCount(3)
  await expect(grid.locator('[data-row="1"][data-col="2"]')).toHaveAttribute('data-read', 'true')
  await expect(grid.locator('[data-row="0"][data-col="0"]')).not.toHaveAttribute('data-read', 'true')
  await expect(grid.getByTestId('grid-row-label')).toHaveText('r')
  await expect(grid.getByTestId('grid-col-label')).toHaveText('c')
})

test('a cell written by the code is marked as written, not as read', async ({ page }) => {
  await runAndStepTo(page, 'grid = [[1, 2], [3, 4, 5]]\ngrid[1][2] = 9\ndone = 1\n', 3)
  const grid = page.locator('[data-testid="card"][data-key="<module>::grid"]')
  await expect(grid.locator('[data-row="1"][data-col="2"]')).toHaveAttribute('data-written', 'true')
  await expect(grid.locator('[data-row="1"][data-col="1"]')).not.toHaveAttribute('data-written', 'true')
})

test('a set of pairs on a grid is shaded on the grid, not drawn as a Card; View as brings it back as a Set Card', async ({ page }) => {
  // Step 4 is the line `n = len(seen)`, after (0, 0) has been added.
  await runAndStepTo(page, 'grid = [[1, 1], [0, 1]]\nseen = set()\nseen.add((0, 0))\nn = len(seen)\n', 4)
  const grid = page.locator('[data-testid="card"][data-key="<module>::grid"]')
  await expect(page.locator('[data-testid="card"]')).toHaveCount(1)
  await expect(grid.locator('[data-row="0"][data-col="0"]')).toHaveAttribute('data-visited', 'true')
  await expect(grid.locator('[data-row="1"][data-col="0"]')).not.toHaveAttribute('data-visited', 'true')

  const control = page.getByTestId('overlay-control')
  await expect(control).toHaveCount(1)
  await expect(control.getByTestId('overlay-view-select')).toHaveValue('overlay')
  await control.getByTestId('overlay-view-select').selectOption('set')

  await expect(page.locator('[data-testid="card"][data-key="<module>::seen"]')).toHaveAttribute('data-view', 'set')
  await expect(grid.locator('[data-row="0"][data-col="0"]')).not.toHaveAttribute('data-visited', 'true')
  await expect(page.getByTestId('overlay-control')).toHaveCount(0)
})

test('a queue of pairs on a grid is numbered by its place in the queue, and the visited set is shaded at the same time', async ({ page }) => {
  // Step 5 is the line `n = len(queue)`, after the queue and the set both exist.
  await runAndStepTo(page, 'from collections import deque\ngrid = [[1, 1], [0, 1]]\nqueue = deque([(0, 0)])\nseen = {(0, 0)}\nn = len(queue)\n', 5)
  const cell = page.locator('[data-testid="card"][data-key="<module>::grid"] [data-row="0"][data-col="0"]')
  await expect(cell).toHaveAttribute('data-queued', '1')
  await expect(cell).toHaveAttribute('data-visited', 'true')
  await expect(cell.getByTestId('grid-overlay-order')).toHaveText('1')
  await expect(page.getByTestId('overlay-control')).toHaveCount(2)
})
