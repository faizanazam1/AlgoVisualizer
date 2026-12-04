// The Python worker (DESIGN.md sections 3, 8; D2; ADR-0004). A module worker that loads Pyodide from the CDN,
// writes the tracer source into Pyodide's filesystem and runs user code under it. It never decides anything
// about the Trace: it only passes the tracer's JSON back (ADR-0003).
import type { PyodideAPI } from 'pyodide'
import { PYODIDE_BASE_URL, TRACER_PACKAGE } from './config'
import type { LimitOverrides, WorkerRequest, WorkerResponse } from './protocol'

// The tracer's Python source, bundled as text. Every module in the package, no tests.
const TRACER_FILES = import.meta.glob('../../tracer/algoviz_tracer/*.py', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

const PARENT_DIR = '/home/pyodide'
const PACKAGE_DIR = `${PARENT_DIR}/${TRACER_PACKAGE}`

// Defined once in Pyodide's globals. Returns the Trace as JSON text (ticket 07: one message for the finished Trace).
const HARNESS = `
import json as _json
import sys as _sys

if "${PARENT_DIR}" not in _sys.path:
    _sys.path.insert(0, "${PARENT_DIR}")

from algoviz_tracer import run as _run
from algoviz_tracer.limits import Limits as _Limits


def _algoviz_trace(code, limits_json, on_progress):
    limits = _Limits(**_json.loads(limits_json))
    return _json.dumps(_run(code, limits, on_progress), separators=(",", ":"))
`

const scope = self as unknown as {
  postMessage(message: WorkerResponse): void
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null
}

function post(message: WorkerResponse): void {
  scope.postMessage(message)
}

async function load(): Promise<PyodideAPI> {
  post({ type: 'stage', stage: 'loading-pyodide' })
  const { loadPyodide } = (await import(/* @vite-ignore */ `${PYODIDE_BASE_URL}pyodide.mjs`)) as typeof import('pyodide')
  const pyodide = await loadPyodide({ indexURL: PYODIDE_BASE_URL })

  post({ type: 'stage', stage: 'loading-tracer' })
  pyodide.FS.mkdirTree(PACKAGE_DIR)
  for (const [path, source] of Object.entries(TRACER_FILES)) {
    const name = path.slice(path.lastIndexOf('/') + 1)
    pyodide.FS.writeFile(`${PACKAGE_DIR}/${name}`, source)
  }
  pyodide.runPython(HARNESS)
  return pyodide
}

const loading = load()

loading.then(
  () => post({ type: 'ready' }),
  (error: unknown) => post({ type: 'failed', message: error instanceof Error ? error.message : String(error) }),
)

async function runCode(code: string, limits: LimitOverrides | undefined): Promise<void> {
  const pyodide = await loading
  const trace = pyodide.globals.get('_algoviz_trace')
  try {
    const traceJson = trace(code, JSON.stringify(limits ?? {}), (steps: number) => post({ type: 'progress', steps })) as string
    post({ type: 'done', traceJson })
  } catch (error) {
    post({ type: 'error', message: error instanceof Error ? error.message : String(error) })
  } finally {
    trace.destroy()
  }
}

scope.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const message = event.data
  if (message.type === 'run') void runCode(message.code, message.limits)
}
