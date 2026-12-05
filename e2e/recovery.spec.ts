// Recovering instead of a blank or silent page (ticket 76, D103): a tab opened before a deploy asks for files that are
// gone, and Python can fail to load.
import { PYODIDE_BASE_URL } from '../src/runner/config'
import { expect, test } from './fixtures'

test('a Python load failure shows a banner and Run offers to retry', async ({ page }) => {
  // Page routes run before the context route that serves Pyodide.
  await page.route(`${PYODIDE_BASE_URL}**`, (route) => route.abort())
  await page.goto('/')
  await expect(page.getByText(/^Python failed to load: .*Reload the page to try again\.$/)).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId('run')).toHaveText('Retry')
})

test('a missing code chunk reloads the page once, then shows a message and Reload instead of a blank page', async ({ page }) => {
  let editorRequests = 0
  await page.route(/\/assets\/Editor-[^/]+\.js$/, (route) => {
    editorRequests += 1
    return route.abort()
  })
  await page.goto('/')
  await expect(page.getByTestId('page-error')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId('page-reload')).toBeVisible()
  // The first failure reloaded the page; the second showed the message.
  expect(editorRequests).toBe(2)
})
