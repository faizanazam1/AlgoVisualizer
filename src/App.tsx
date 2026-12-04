import { useCallback, useSyncExternalStore } from 'react'
import { type PythonRunner, statusLabel } from './runner/controller'

// Minimal page wiring for ticket 07; the real UI is ticket 08.
export default function App({ runner }: { runner: PythonRunner }) {
  const subscribe = useCallback((onChange: () => void) => runner.subscribe(onChange), [runner])
  const status = useSyncExternalStore(subscribe, () => runner.getStatus())
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-2 p-6">
      <h1 className="text-3xl font-semibold">AlgoVisualizer</h1>
      <p className="text-neutral-600">Under construction.</p>
      <p data-testid="python-status" className="text-sm text-neutral-500">
        {statusLabel(status)}
      </p>
    </main>
  )
}
