// Parity (ticket 07): every fixture program, run in real Pyodide, gives the same Trace as its CPython fixture.
import { readdirSync, readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseFixtureLimits } from '../src/runner/fixtureLimits'
import { expect, openRunner, test, type PageWindow } from './fixtures'

declare const window: PageWindow

const PROGRAMS = fileURLToPath(new URL('../fixtures/programs/', import.meta.url))
const TRACES = fileURLToPath(new URL('../fixtures/traces/', import.meta.url))
const NAMES = readdirSync(PROGRAMS)
  .filter((file) => file.endsWith('.py'))
  .map((file) => basename(file, '.py'))
  .sort()

test.describe('Pyodide matches the CPython fixtures', () => {
  for (const name of NAMES) {
    test(name, async ({ page }) => {
      const code = readFileSync(`${PROGRAMS}${name}.py`, 'utf8')
      const expected = JSON.parse(readFileSync(`${TRACES}${name}.json`, 'utf8'))
      const limits = parseFixtureLimits(code)
      await openRunner(page)
      const outcome = await page.evaluate(
        ([source, overrides]) => window.algoviz!.runner.run(source, overrides),
        [code, limits] as const,
      )
      expect(outcome.kind).toBe('trace')
      if (outcome.kind !== 'trace') return
      expect(outcome.trace).toStrictEqual(expected)
    })
  }
})

test('a run reports Steps-so-far to the page every 1,000 Steps', async ({ page }) => {
  await openRunner(page)
  await page.evaluate(() => {
    const seen: number[] = []
    ;(window as unknown as { seen: number[] }).seen = seen
    window.algoviz!.runner.subscribe((status) => {
      if (status.phase === 'running' && seen[seen.length - 1] !== status.steps) seen.push(status.steps)
    })
  })
  const outcome = await page.evaluate(() => window.algoviz!.runner.run('while True:\n    pass\n'))
  expect(outcome.kind).toBe('trace')
  const seen = await page.evaluate(() => (window as unknown as { seen: number[] }).seen)
  expect(seen).toEqual([0, ...Array.from({ length: 20 }, (_, i) => (i + 1) * 1000)])
})
