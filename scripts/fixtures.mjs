// Regenerates fixtures/ from fixtures/programs/ with the tracer's Python (see tracer/scripts/make_fixtures.py).
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const launcher = join(root, 'scripts', 'python-launcher.mjs')
const result = spawnSync(process.execPath, [launcher, join('tracer', 'scripts', 'make_fixtures.py')], {
  cwd: root,
  stdio: 'inherit',
})
process.exit(result.status ?? 1)
