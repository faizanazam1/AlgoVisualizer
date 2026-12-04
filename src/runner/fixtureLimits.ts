// Reads the `# fixture-limits:` first line that tracer/scripts/make_fixtures.py also reads (DESIGN.md section 13),
// so the browser parity test runs each program with the same limits as its CPython fixture.
import { LIMIT_KEYS, type LimitKey, type LimitOverrides } from './protocol'

export const FIXTURE_LIMITS_PREFIX = '# fixture-limits:'

export function parseFixtureLimits(code: string): LimitOverrides {
  const firstLine = (code.split('\n', 1)[0] ?? '').trim()
  if (!firstLine.startsWith(FIXTURE_LIMITS_PREFIX)) return {}
  const overrides: LimitOverrides = {}
  for (const part of firstLine.slice(FIXTURE_LIMITS_PREFIX.length).split(',')) {
    const [rawKey = '', rawValue, ...extra] = part.split('=')
    const key = rawKey.trim()
    if (rawValue === undefined || extra.length > 0 || !(LIMIT_KEYS as readonly string[]).includes(key)) {
      throw new Error(`bad fixture-limits entry ${JSON.stringify(part.trim())}: keys are ${LIMIT_KEYS.join(', ')}`)
    }
    const value = rawValue.trim()
    if (!/^-?\d+$/.test(value)) {
      throw new Error(`bad fixture-limits value ${JSON.stringify(value)} for ${key}: expected an integer`)
    }
    overrides[key as LimitKey] = Number(value)
  }
  return overrides
}
