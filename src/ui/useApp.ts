// Connects the app store to React and to the runner (ticket 08). The reducer and the Scene are pure (src/app);
// this hook is the only place that starts a run, and it does so only when the Run button is enabled, or when an
// example from the gallery is loaded (ticket 27).
import { useCallback, useEffect, useMemo, useReducer } from 'react'
import { initialState, reducer } from '../app/store'
import { selectScene } from '../app/scene'
import { exampleById } from '../gallery/gallery'
import type { PythonRunner } from '../runner/controller'

export function useApp(runner: PythonRunner) {
  const [state, dispatch] = useReducer(reducer, undefined, () => initialState())
  useEffect(() => runner.subscribe((status) => dispatch({ type: 'runnerStatus', status })), [runner])
  const scene = useMemo(() => selectScene(state), [state])
  const enabled = scene.run.enabled
  const code = state.code

  // Hands `source` to the runner; the reducer refuses a run it cannot start, and the Run button is disabled then.
  const start = useCallback(
    (source: string) => {
      dispatch({ type: 'runRequested' })
      runner.run(source).then(
        (outcome) => dispatch({ type: 'runFinished', outcome }),
        (error: unknown) =>
          dispatch({
            type: 'runFinished',
            outcome: { kind: 'crash', message: error instanceof Error ? error.message : String(error) },
          }),
      )
    },
    [runner],
  )

  const run = useCallback(() => {
    if (!enabled) return
    start(code)
  }, [enabled, code, start])

  // Replaces the editor with a gallery example and runs it. The caller has already confirmed any unsaved edits.
  const loadExample = useCallback(
    (id: string) => {
      const example = exampleById(id)
      if (!example || !scene.gallery.enabled) return
      dispatch({ type: 'exampleLoaded', code: example.code })
      start(example.code)
    },
    [scene.gallery.enabled, start],
  )

  return { scene, dispatch, run, loadExample }
}
