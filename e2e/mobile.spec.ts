// The phone layout, the dark-only theme and accessibility (DESIGN.md sections 10 and 18; ticket 28). The specs run at Playwright's
// Pixel 7 device (412 px wide, touch, a mobile user agent) with the system in dark mode, inside the one Chromium project.
import { devices, type Page } from '@playwright/test'
import { PYODIDE_BASE_URL } from '../src/runner/config'
import { expect, openRunner, showAllCards, test } from './fixtures'

test.use({ ...devices['Pixel 7'], colorScheme: 'dark' })

async function openExample(page: Page, id: string): Promise<void> {
  await openRunner(page)
  await page.getByTestId('gallery').selectOption(id)
  await expect(page.getByTestId('step-label')).toHaveText(/^Step 1 of \d+$/)
}

// A one-finger swipe by `dx` pixels, dispatched as touch events on `selector` (Playwright has no swipe gesture). The page
// code is a string: the e2e project has no DOM types.
async function swipe(page: Page, selector: string, dx: number): Promise<void> {
  await page.evaluate(`(() => {
    const element = document.querySelector(${JSON.stringify(selector)})
    const rect = element.getBoundingClientRect()
    const x = rect.left + rect.width / 2
    const y = rect.top + 12
    const point = (px) => new Touch({ identifier: 1, target: element, clientX: px, clientY: y })
    element.dispatchEvent(new TouchEvent('touchstart', { touches: [point(x)], changedTouches: [point(x)], bubbles: true }))
    element.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [point(x + ${dx})], bubbles: true }))
  })()`)
}

// A computed style of the first element matching `selector`, read in the page.
const styleOf = (page: Page, selector: string, property: string) =>
  page.evaluate(`getComputedStyle(document.querySelector(${JSON.stringify(selector)}))[${JSON.stringify(property)}]`)

test('below 768 px the page is one column, and the step bar is fixed to the bottom of the screen', async ({ page }) => {
  await openExample(page, 'gallery_two_sum_ii')
  const viewport = page.viewportSize()!
  expect(viewport.width).toBeLessThan(768)

  const bar = page.getByTestId('step-bar')
  await expect(bar).toBeVisible()
  expect(await styleOf(page, '[data-testid="step-bar"]', 'position')).toBe('fixed')
  const barBox = await bar.boundingBox()
  expect(barBox!.y + barBox!.height).toBeCloseTo(viewport.height, 0)

  // One column: the editor, the canvas and the Cards share a left edge, and the canvas takes the full width.
  const editor = await page.locator('.algoviz-editor').boundingBox()
  const canvas = await page.getByTestId('canvas').boundingBox()
  expect(Math.abs(canvas!.x - editor!.x)).toBeLessThan(2)
  expect(canvas!.width).toBeGreaterThan(viewport.width - 60)
})

test('the step bar steps by tap, and the step label follows', async ({ page }) => {
  await openExample(page, 'gallery_two_sum_ii')
  await expect(page.getByTestId('step-back')).toBeDisabled()
  await page.getByTestId('step-forward').tap()
  await expect(page.getByTestId('step-label')).toHaveText(/^Step 2 of \d+$/)
  await page.getByTestId('step-back').tap()
  await expect(page.getByTestId('step-label')).toHaveText(/^Step 1 of \d+$/)
})

test('a swipe left steps forward and a swipe right steps back, on the Value strip and the Cards', async ({ page }) => {
  await openExample(page, 'gallery_two_sum_ii')
  await page.getByTestId('step-forward').tap()
  await page.getByTestId('step-forward').tap()
  await expect(page.getByTestId('step-label')).toHaveText(/^Step 3 of \d+$/)

  await swipe(page, '[data-testid="value-strip"]', -120)
  await expect(page.getByTestId('step-label')).toHaveText(/^Step 4 of \d+$/)
  await swipe(page, '[data-testid="value-strip"]', 120)
  await expect(page.getByTestId('step-label')).toHaveText(/^Step 3 of \d+$/)

  // A short drag is a tap, not a step.
  await swipe(page, '[data-testid="value-strip"]', -20)
  await expect(page.getByTestId('step-label')).toHaveText(/^Step 3 of \d+$/)
})

test('a swipe that starts in the editor is left to the editor', async ({ page }) => {
  await openExample(page, 'gallery_two_sum_ii')
  await swipe(page, '.cm-editor', -160)
  await expect(page.getByTestId('step-label')).toHaveText(/^Step 1 of \d+$/)
})

test('the code panel collapses and opens again on a phone', async ({ page }) => {
  await openExample(page, 'gallery_two_sum_ii')
  const toggle = page.getByTestId('code-toggle')
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await toggle.tap()
  await expect(toggle).toHaveText('Show code')
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await expect(page.locator('.algoviz-editor')).toBeHidden()
  await toggle.tap()
  await expect(page.locator('.algoviz-editor')).toBeVisible()
})

test('a tap does what hover does: a Chip highlights its node on the tree Card, and tapping elsewhere clears it', async ({
  page,
}) => {
  await openRunner(page)
  await page.getByTestId('gallery').selectOption('gallery_level_order_bfs')
  await page.getByTestId('scrubber').fill('40')
  await expect(page.getByTestId('step-label')).toHaveText('Step 41 of 74')

  const queue = page.locator('[data-testid="card"][data-view="queue"]')
  const tree = page.locator('[data-testid="card"][data-view="binary"]')
  // The tree is folded at this Step (ticket 79): its Card is opened with the folded row before the Chip is tapped.
  await showAllCards(page)
  const chip = queue.getByTestId('chip').first()
  const nodeId = await chip.getAttribute('data-node')
  await chip.tap()
  const highlighted = tree.locator('[data-testid="tree-node"][data-highlight="true"]')
  await expect(highlighted).toHaveAttribute('data-id', nodeId!)

  await page.getByTestId('value-strip').locator('h2').tap()
  await expect(tree.locator('[data-testid="tree-node"][data-highlight="true"]')).toHaveCount(0)
})

// The binary tree program of fixtures/programs/structures_tree_binary.py: every node has a `parent`, which only shows as text.
const TREE_WITH_PARENTS = [
  'class Node:',
  '    def __init__(self, val, parent=None):',
  '        self.val = val',
  '        self.left = None',
  '        self.right = None',
  '        self.parent = parent',
  '',
  '',
  'root = Node(5)',
  'root.left = Node(3, root)',
  'root.right = Node(8, root)',
  '',
].join('\n')

async function runCode(page: Page, code: string): Promise<void> {
  await openRunner(page)
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+A')
  await page.keyboard.insertText(code)
  await page.getByTestId('run').click()
  await expect(page.getByTestId('step-label')).not.toHaveText('No Steps')
}

test('a tap on a tree node shows its parent, which is otherwise only a hover title', async ({ page }) => {
  await runCode(page, TREE_WITH_PARENTS)
  await page.getByTestId('scrubber').fill((await page.getByTestId('scrubber').getAttribute('max'))!)
  const tree = page.locator('[data-testid="card"][data-view="binary"]')
  const node = tree.locator('[data-testid="tree-node"]').filter({ hasText: '8' }).locator('[role="button"]')
  await node.tap()
  await expect(page.getByTestId('tree-detail')).toHaveText('8 (parent 5)')
})

// The page is dark only (ticket 58, D79): it is dark with the system in light mode too, and the editor has its own dark
// theme rather than an inverted light one.
test('the page is dark whatever the system scheme: the page, a Card and the editor are dark', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await openExample(page, 'gallery_two_sum_ii')
  await page.getByTestId('scrubber').fill((await page.getByTestId('scrubber').getAttribute('max'))!)
  await expect(page.getByTestId('card').first()).toBeVisible()
  expect(await page.evaluate('matchMedia("(prefers-color-scheme: dark)").matches')).toBe(false)
  expect(await page.evaluate('getComputedStyle(document.documentElement).colorScheme')).toBe('dark')
  // Relative luminance of a computed colour (rgb or oklch): near 0 is dark, near 1 is light.
  const luminance = (colour: string) => {
    const oklch = /^oklch\(([\d.]+)/.exec(colour)
    if (oklch) return Number(oklch[1]) ** 3
    const [r, g, b] = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)/.exec(colour)!.slice(1).map((v) => Number(v) / 255)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  expect(luminance((await styleOf(page, 'body', 'backgroundColor')) as string)).toBeLessThan(0.1)
  expect(luminance((await styleOf(page, '[data-testid="card"]', 'backgroundColor')) as string)).toBeLessThan(0.1)
  expect(luminance((await styleOf(page, '[data-testid="card-title"]', 'color')) as string)).toBeGreaterThan(0.6)
  expect(await styleOf(page, '.algoviz-editor .cm-editor', 'filter')).toBe('none')
  expect(luminance((await styleOf(page, '.algoviz-editor .cm-content', 'color')) as string)).toBeGreaterThan(0.6)
})

test('every control has an accessible name, and the step bar works from the keyboard', async ({ page }) => {
  await openExample(page, 'gallery_two_sum_ii')
  await expect(page.getByRole('button', { name: 'Run' })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Load an example program' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Step forward (→)' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Step back (←)' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Step over (Shift+→)' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Step out', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Play' })).toBeVisible()
  await expect(page.getByRole('slider', { name: 'Step scrubber' })).toBeVisible()
  await expect(page.getByRole('radiogroup', { name: 'Speed' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Share' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Hide code' })).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Python code' })).toBeVisible()

  const forward = page.getByRole('button', { name: 'Step forward (→)' })
  await forward.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('step-label')).toHaveText(/^Step 2 of \d+$/)
})

test('a tree node takes keyboard focus and shows its parent, as a hover would', async ({ page }) => {
  await runCode(page, TREE_WITH_PARENTS)
  await page.getByTestId('scrubber').fill((await page.getByTestId('scrubber').getAttribute('max'))!)
  const tree = page.locator('[data-testid="card"][data-view="binary"]')
  await tree.locator('[data-testid="tree-node"] [role="button"]').filter({ hasText: '8' }).focus()
  await expect(page.getByTestId('tree-detail')).toHaveText('8 (parent 5)')
  // The root has no parent, so its detail is its own text alone; the detail follows the focus.
  await tree.locator('[data-testid="tree-node"] [role="button"]').filter({ hasText: '5' }).focus()
  await expect(page.getByTestId('tree-detail')).toHaveText('5')
  // Focus leaves the tree: the detail goes.
  await page.getByTestId('step-back').focus()
  await expect(page.getByTestId('tree-detail')).toHaveCount(0)
})

// The header shows no status (ticket 75, D102): Run says Python is loading, and the hidden live region reads the stage.
test('Pyodide loading shows on Run and is read out on a phone', async ({ page }) => {
  let release!: () => void
  const gate = new Promise<void>((resolve) => (release = resolve))
  // Hold the Pyodide download until the test has looked at the loading state, then let the context route answer it.
  await page.route(`${PYODIDE_BASE_URL}**`, async (route) => {
    await gate
    await route.fallback()
  })
  await page.goto('/')
  await expect(page.getByTestId('run')).toHaveText('Loading Python…')
  await expect(page.getByTestId('python-status')).toHaveText('Loading Python…')
  await expect(page.getByTestId('python-status')).not.toBeInViewport()
  await expect(page.getByRole('progressbar', { name: 'Loading Python' })).toHaveCount(0)
  release()
  await expect(page.getByTestId('python-status')).toHaveText('Ready', { timeout: 60_000 })
  await expect(page.getByTestId('run')).toHaveText('Run')
})
