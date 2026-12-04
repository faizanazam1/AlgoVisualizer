// The limits suite in real Pyodide with the default limits (DESIGN.md sections 9 and 13; ticket 07).
// Each test asserts the outcome the controller reports.
import { expect, openRunner, test, type PageWindow } from './fixtures'

declare const window: PageWindow

const RECURSE = (depth: number) => `def f(n):\n    return 0 if n == 0 else 1 + f(n - 1)\nf(${depth})\n`

test.describe('safety limits in Pyodide (DESIGN.md section 9)', () => {
  test.beforeEach(async ({ page }) => {
    await openRunner(page)
  })

  test('a two-line endless loop stops at the 20,000-Step cap with a partial Trace', async ({ page }) => {
    const outcome = await page.evaluate(() => window.algoviz!.runner.run('while True:\n    pass\n'))
    expect(outcome.kind).toBe('trace')
    if (outcome.kind !== 'trace') return
    expect(outcome.trace.status).toBe('step_limit')
    expect(outcome.trace.steps).toHaveLength(20_000)
    expect(outcome.trace.error.type).toBe('StepLimit')
  })

  // Same-line merging (D30) folds every iteration of a one-line loop into one Step, so the Step cap never
  // fires; the 5 s watchdog stops it (D55).
  test('a one-line endless loop `while True: pass` is stopped by the watchdog (D55)', async ({ page }) => {
    const outcome = await page.evaluate(() => window.algoviz!.runner.run('while True: pass\n'))
    expect(outcome).toEqual({ kind: 'timeout' })
    await expect(page.getByTestId('python-status')).toHaveText('Ready', { timeout: 30_000 })
  })

  test('a C-level loop times out, the status goes restarting then ready, and a new run works', async ({ page }) => {
    await page.evaluate(() => {
      const phases: string[] = []
      ;(window as unknown as { phases: string[] }).phases = phases
      window.algoviz!.runner.subscribe((status) => {
        if (phases[phases.length - 1] !== status.phase) phases.push(status.phase)
      })
    })

    const outcome = await page.evaluate(() => window.algoviz!.runner.run('print(sum(range(10**12)))\n'))
    expect(outcome).toEqual({ kind: 'timeout' })
    await expect(page.getByTestId('python-status')).toHaveText('Ready', { timeout: 30_000 })

    const phases = await page.evaluate(() => (window as unknown as { phases: string[] }).phases)
    expect(phases).toEqual(['ready', 'running', 'restarting', 'ready'])

    const next = await page.evaluate(() => window.algoviz!.runner.run('x = 1\n'))
    expect(next.kind).toBe('trace')
    if (next.kind === 'trace') expect(next.trace.status).toBe('ok')
  })

  test('recursion depth 990 succeeds', async ({ page }) => {
    const outcome = await page.evaluate((code) => window.algoviz!.runner.run(code), RECURSE(990))
    expect(outcome.kind).toBe('trace')
    if (outcome.kind === 'trace') expect(outcome.trace.status).toBe('ok')
  })

  test('recursion depth 1,001 gives a RecursionError Step at the deepest Frame', async ({ page }) => {
    const outcome = await page.evaluate((code) => window.algoviz!.runner.run(code), RECURSE(1001))
    expect(outcome.kind).toBe('trace')
    if (outcome.kind !== 'trace') return
    expect(outcome.trace.status).toBe('error')
    expect(outcome.trace.error.type).toBe('RecursionError')
    const exceptions = outcome.trace.steps.filter((step: { event: string }) => step.event === 'exception')
    expect(exceptions).toHaveLength(1)
    expect(exceptions[0].exception).toEqual({ type: 'RecursionError', msg: 'maximum recursion depth exceeded', caught: false })
  })

  test('a Trace over 20 MB ends with size_limit', async ({ page }) => {
    // A 200-item list of 200-character strings is re-sent on every Step that changes it: about 41 KB per Step.
    const code = "data = ['x' * 200 for _ in range(200)]\nfor i in range(100000):\n    data[i % 200] = i\n"
    const summary = await page.evaluate(async (source) => {
      const outcome = await window.algoviz!.runner.run(source)
      if (outcome.kind !== 'trace') return { kind: outcome.kind }
      return {
        kind: 'trace',
        status: outcome.trace.status,
        steps: outcome.trace.steps.length,
        error: outcome.trace.error,
        bytes: JSON.stringify(outcome.trace).length,
      }
    }, code)
    expect(summary).toMatchObject({ kind: 'trace', status: 'size_limit', error: { type: 'TraceSizeLimit' } })
    if ('bytes' in summary) {
      expect(summary.bytes).toBeGreaterThan(19_000_000)
      expect(summary.bytes).toBeLessThan(20_100_000)
    }
  })

  test('printing over 50 KB keeps the first 50 KB and one truncation marker', async ({ page }) => {
    const code = "for i in range(60):\n    print('x' * 1000)\n"
    const outcome = await page.evaluate((source) => window.algoviz!.runner.run(source), code)
    expect(outcome.kind).toBe('trace')
    if (outcome.kind !== 'trace') return
    const stdout = outcome.trace.steps.map((step: { stdoutDelta?: string }) => step.stdoutDelta ?? '').join('')
    const marker = '\n[output truncated]'
    expect(stdout.endsWith(marker)).toBe(true)
    expect(stdout.split(marker)).toHaveLength(2)
    const kept = Buffer.byteLength(stdout.slice(0, -marker.length), 'utf8')
    expect(kept).toBeLessThanOrEqual(50_000)
    expect(kept).toBeGreaterThan(49_000)
  })

  test('301 lines are refused before running with code_too_large', async ({ page }) => {
    const outcome = await page.evaluate((code) => window.algoviz!.runner.run(code), 'x = 1\n'.repeat(301))
    expect(outcome.kind).toBe('trace')
    if (outcome.kind !== 'trace') return
    expect(outcome.trace.status).toBe('code_too_large')
    expect(outcome.trace.steps).toEqual([])
    expect(outcome.trace.error.msg).toBe('Code is 301 lines; the limit is 300.')
  })

  test('a 201-item list keeps 200 items and marks truncated: 1', async ({ page }) => {
    const outcome = await page.evaluate(
      (code) => window.algoviz!.runner.run(code),
      'data = list(range(201))\nprint(len(data))\n',
    )
    expect(outcome.kind).toBe('trace')
    if (outcome.kind !== 'trace') return
    const lists = outcome.trace.steps
      .flatMap((step: { heapDelta: Record<string, { t: string; items?: unknown[]; truncated?: number }> }) =>
        Object.values(step.heapDelta),
      )
      .filter((heap: { t: string }) => heap.t === 'list')
    expect(lists.length).toBeGreaterThan(0)
    const full = lists[lists.length - 1]
    expect(full.items).toHaveLength(200)
    expect(full.truncated).toBe(1)
  })

  // Exception messages are cut at 200 characters, with the count cut (ticket 35).
  test('an exception message over 200 characters is cut in the banner with the count cut', async ({ page }) => {
    await page.locator('.cm-content').click()
    await page.keyboard.press('Control+A')
    await page.keyboard.insertText("raise ValueError('x' * 1000)\n")
    await page.getByTestId('run').click()
    const banner = page.getByTestId('banner')
    await expect(banner).toHaveAttribute('data-kind', 'uncaught')
    const text = (await banner.textContent()) ?? ''
    expect(text.startsWith(`ValueError: ${'x'.repeat(200)}`)).toBe(true)
    expect(text).toContain('…+800 (line 1)')
    expect(text.length).toBeLessThan(260)
  })

  // Nested values past max_value_depth (100 levels) are cut, so a 2,000-level value does not hit Python's
  // recursion limit inside the trace callback (ticket 36). The run finishes and shows no error banner.
  test('a tuple nested 2,000 levels deep finishes without an error banner', async ({ page }) => {
    await page.locator('.cm-content').click()
    await page.keyboard.press('Control+A')
    await page.keyboard.insertText('t = ()\nfor i in range(2000): t = (t,)\nx = 1\n')
    await page.getByTestId('run').click()
    await expect(page.getByTestId('step-label')).toContainText('Step 1 of')
    await expect(page.getByTestId('banner')).toHaveCount(0)
  })

  test('a list nested 2,000 deep finishes with status ok and no error banner', async ({ page }) => {
    await page.locator('.cm-content').click()
    await page.keyboard.press('Control+A')
    await page.keyboard.insertText('t = []\nfor i in range(2000): t = [t]\nx = 1\n')
    await page.getByTestId('run').click()
    // The 2,000 lists take the UI a few seconds to draw, so the Step label is waited for longer than usual.
    await expect(page.getByTestId('step-label')).toContainText('Step 1 of', { timeout: 30_000 })
    await expect(page.getByTestId('banner')).toHaveCount(0)
    const outcome = await page.evaluate(() => window.algoviz!.runner.run('t = []\nfor i in range(2000): t = [t]\nx = 1\n'))
    expect(outcome.kind).toBe('trace')
    if (outcome.kind === 'trace') expect(outcome.trace.status).toBe('ok')
  })
})
