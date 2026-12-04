// Connects the app store to React and to the runner (ticket 08). The reducer and the Scene are pure (src/app);
// this hook is the only place that starts a run, and it does so only when the Run button is enabled, or when an
// example from the gallery is loaded (ticket 27), or when the page is opened on a share link (ticket 26).
import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react'
import { initialState, reducer } from '../app/store'
import { selectScene } from '../app/scene'
import { decodeShare } from '../app/shareLink'
import { codeLimitMessage } from '../app/codeLimit'
import { placeholderMessage } from '../app/callStub'
import { stepIntervalMs, transitionMs, type Motion, type Speed } from '../app/timeline'
import { exampleById } from '../gallery/gallery'
import type { PythonRunner } from '../runner/controller'

// The Card transition duration for the current Step (ticket 24). A Step that arrives before the previous animation
// has ended jumps to the end state, so the duration is 0 then. Recomputed only when the Step or the motion changes.
function useTransitionMs(index: number, motion: Motion, speed: Speed): number {
  const last = useRef({ index: -1, motion, speed, endsAt: 0, ms: 0 })
  const prev = last.current
  if (prev.index === index && prev.motion === motion && prev.speed === speed) return prev.ms
  const ms = transitionMs(motion, speed, Date.now() < prev.endsAt)
  last.current = { index, motion, speed, endsAt: Date.now() + ms, ms }
  return ms
}

export function useApp(runner: PythonRunner) {
  const [state, dispatch] = useReducer(reducer, undefined, () => initialState())
  useEffect(() => runner.subscribe((status) => dispatch({ type: 'runnerStatus', status })), [runner])
  const scene = useMemo(() => selectScene(state), [state])
  const enabled = scene.run.enabled
  const code = state.code
  const { playing, speed, motion } = scene.play
  const index = scene.step.index
  const transitionMsNow = useTransitionMs(index, motion, speed)

  // Play (ticket 24): one tick per Step interval while playing. Each tick is a store action, so the timer only
  // schedules the next one; the reducer decides where playback stops.
  useEffect(() => {
    if (!playing) return
    const id = setTimeout(() => dispatch({ type: 'tick' }), stepIntervalMs(speed))
    return () => clearTimeout(id)
  }, [playing, speed, index])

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

  // A page opened on a share link (ticket 26) loads the link's code, applies its choices and runs it once. The
  // ref keeps React's development double-run of effects from starting a second run.
  const openedLink = useRef(false)
  useEffect(() => {
    if (openedLink.current || !window.location.hash.startsWith('#s=')) return
    openedLink.current = true
    const opening = decodeShare(window.location.hash)
    if (!opening.ok) {
      dispatch({ type: 'shareRejected' })
      return
    }
    dispatch({ type: 'shareOpened', shared: opening.shared })
    const { code } = opening.shared
    if (codeLimitMessage(code) === null && placeholderMessage(code) === null) start(code)
  }, [start])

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

  return { scene, dispatch, run, loadExample, transitionMs: transitionMsNow }
}
