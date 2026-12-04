// Connects the app store to React and to the runner (ticket 08). The reducer and the Scene are pure (src/app);
// this hook is the only place that starts a run, and it does so only when the Run button is enabled.
import { useCallback, useEffect, useMemo, useReducer } from 'react'
import { initialState, reducer } from '../app/store'
import { selectScene } from '../app/scene'
import type { PythonRunner } from '../runner/controller'

export function useApp(runner: PythonRunner) {
  const [state, dispatch] = useReducer(reducer, undefined, () => initialState())
  useEffect(() => runner.subscribe((status) => dispatch({ type: 'runnerStatus', status })), [runner])
  const scene = useMemo(() => selectScene(state), [state])
  const enabled = scene.run.enabled
  const code = state.code

  const run = useCallback(() => {
    if (!enabled) return
    dispatch({ type: 'runRequested' })
    runner.run(code).then(
      (outcome) => dispatch({ type: 'runFinished', outcome }),
      (error: unknown) =>
        dispatch({
          type: 'runFinished',
          outcome: { kind: 'crash', message: error instanceof Error ? error.message : String(error) },
        }),
    )
  }, [runner, code, enabled])

  return { scene, dispatch, run }
}
