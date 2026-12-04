import { configDefaults, defineConfig } from 'vitest/config'

// Unit tests only. Playwright specs live in e2e/ and are excluded here.
export default defineConfig({
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    exclude: [...configDefaults.exclude, 'e2e/**', 'tracer/**'],
  },
})
