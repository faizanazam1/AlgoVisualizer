// Run button, step buttons, scrubber, playback and the Share button (DESIGN.md sections 10 and 11; tickets 08, 24 and 26; ticket 28).
// Draws the Scene and dispatches actions.
//
// On a phone (below the md breakpoint, 768 px; DESIGN.md section 18) the step bar is fixed to the bottom of the screen: the
// step buttons, Play and the scrubber. Above that breakpoint it is the top of the right-hand column, as before. The same
// elements serve both layouts, so there is one set of controls and one set of test IDs.
import { useState } from 'react'
import type { Scene } from '../app/scene'
import type { Action } from '../app/store'
import { SPEEDS } from '../app/timeline'
import { publishShareLink, SHARE_NOTE, type ShareOutcome } from './shareUrl'

// Writes the share link into the address bar and onto the clipboard, and says which happened.
export function ShareButton({ share }: { share: Scene['share'] }) {
  const [outcome, setOutcome] = useState<ShareOutcome | null>(null)
  return (
    <>
      <button
        type="button"
        data-testid="share"
        title="Put this code, its View choices and the current Step into the address bar as a link"
        onClick={() => void publishShareLink(share.hash).then(setOutcome)}
        className="min-w-24 rounded border border-neutral-300 px-2 py-1 text-sm hover:bg-neutral-100 dark:border-neutral-600 dark:hover:bg-neutral-800"
      >
        Share
      </button>
      {outcome !== null && (
        <span data-testid="share-note" role="status" className="text-sm text-neutral-600 dark:text-neutral-400">
          {SHARE_NOTE[outcome]}
        </span>
      )}
    </>
  )
}

export function RunButton({ run, onRun }: { run: Scene['run']; onRun: () => void }) {
  return (
    <button
      type="button"
      data-testid="run"
      disabled={!run.enabled}
      onClick={onRun}
      className="rounded bg-emerald-600 px-4 py-1.5 font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-neutral-400 dark:disabled:bg-neutral-600"
    >
      {run.label}
    </button>
  )
}

// The step bar: step buttons, Play, the step label and the scrubber. Every button is labelled by its title (aria-label).
export function Controls({ scene, dispatch }: { scene: Scene; dispatch: (action: Action) => void }) {
  const { controls, step } = scene
  const button = (testId: string, label: string, title: string, enabled: boolean, action: Action) => (
    <button
      type="button"
      data-testid={testId}
      title={title}
      aria-label={title}
      disabled={!enabled}
      onClick={() => dispatch(action)}
      className="min-h-10 rounded border border-neutral-300 px-1.5 py-1 text-xs hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-40 md:min-h-0 md:px-2 md:text-sm dark:border-neutral-600 dark:hover:bg-neutral-800"
    >
      {label}
    </button>
  )
  return (
    <div
      data-testid="step-bar"
      className="flex flex-col gap-2 max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-30 max-md:border-t max-md:border-neutral-300 max-md:bg-white max-md:px-3 max-md:pt-2 max-md:pb-3 max-md:shadow-lg dark:max-md:border-neutral-700 dark:max-md:bg-neutral-950"
    >
      <div className="flex flex-wrap items-center gap-1 md:gap-2">
        {button('step-out-back', '◀ Out', 'Step out, back (Shift+←)', controls.outBack, { type: 'stepOut', direction: 'back' })}
        {button('step-over-back', '◀ Over', 'Step over, back (Shift+←)', controls.overBack, { type: 'stepOver', direction: 'back' })}
        {button('step-back', '◀ Step', 'Step back (←)', controls.back, { type: 'stepBy', direction: 'back' })}
        <span data-testid="step-label" className="min-w-0 text-center text-xs tabular-nums text-neutral-600 md:min-w-28 md:text-sm dark:text-neutral-400">
          {step.label}
        </span>
        {button('step-forward', 'Step ▶', 'Step forward (→)', controls.forward, { type: 'stepBy', direction: 'forward' })}
        {button('step-over-forward', 'Over ▶', 'Step over (Shift+→)', controls.overForward, { type: 'stepOver', direction: 'forward' })}
        {button('step-out-forward', 'Out ▶', 'Step out (Shift+→)', controls.outForward, { type: 'stepOut', direction: 'forward' })}
        <button
          type="button"
          data-testid="play"
          title={scene.play.playing ? 'Pause (Space)' : 'Play (Space)'}
          aria-label={scene.play.playing ? 'Pause' : 'Play'}
          aria-pressed={scene.play.playing}
          disabled={!scene.play.canPlay}
          onClick={() => dispatch({ type: 'playToggled' })}
          className="min-h-10 min-w-20 rounded border border-neutral-300 px-1.5 py-1 text-xs hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-40 md:min-h-0 md:px-2 md:text-sm dark:border-neutral-600 dark:hover:bg-neutral-800"
        >
          {scene.play.playing ? '❚❚ Pause' : '▶ Play'}
        </button>
      </div>
      <input
        type="range"
        data-testid="scrubber"
        aria-label="Step scrubber"
        min={0}
        max={Math.max(0, step.count - 1)}
        value={step.index}
        disabled={step.count === 0}
        onChange={(event) => dispatch({ type: 'jumpToStep', index: Number(event.target.value) })}
        className="min-h-8 w-full md:min-h-0"
      />
    </div>
  )
}

// Speed and Share: in the right-hand column on a desktop, and in the page flow above the canvas on a phone.
export function PlaybackRow({ scene, dispatch }: { scene: Scene; dispatch: (action: Action) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="flex items-center gap-1 text-sm text-neutral-600 dark:text-neutral-400">
        Speed
        <select
          data-testid="speed"
          value={scene.play.speed}
          disabled={!scene.play.canPlay && !scene.play.playing}
          onChange={(event) => dispatch({ type: 'speedChosen', speed: Number(event.target.value) })}
          className="rounded border border-neutral-400 bg-white px-1 text-sm dark:border-neutral-600 dark:bg-neutral-900"
        >
          {SPEEDS.map((speed) => (
            <option key={speed} value={speed}>
              {speed}×
            </option>
          ))}
        </select>
      </label>
      <ShareButton share={scene.share} />
    </div>
  )
}
