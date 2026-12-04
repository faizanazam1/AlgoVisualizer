// Runs the tracer's Python: the Windows venv, the POSIX venv, or `python` on PATH (CI).
// Usage: node scripts/python-launcher.mjs <python args...>   e.g. -m pytest tracer
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const candidates = [
  join(root, 'tracer', '.venv', 'Scripts', 'python.exe'),
  join(root, 'tracer', '.venv', 'bin', 'python'),
]
const python = candidates.find((path) => existsSync(path)) ?? 'python'

const result = spawnSync(python, process.argv.slice(2), { cwd: root, stdio: 'inherit' })
if (result.error) {
  console.error(`Could not run ${python}: ${result.error.message}`)
  process.exit(1)
}
process.exit(result.status ?? 1)
