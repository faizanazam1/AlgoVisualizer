// Run button, step bar (step buttons, Play, scrubber, speed) and the Share button (DESIGN.md sections 10 and 11; tickets
// 08, 24, 26, 28 and 58). Draws the Scene and dispatches actions.
//
// On a phone (below the md breakpoint, 768 px; DESIGN.md section 18) the step bar is fixed to the bottom of the screen.
// From md to lg it is kept at the top of the visualization; from lg (1024 px) it sits under Output in the narrow left column
// (ticket 74), so there it stacks: the step buttons across the width, the step label and speed, then the scrubber. The same elements serve both layouts, so there is one
// set of controls and one set of test IDs.
import { useState, type CSSProperties, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Link2, Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import type { Scene } from '../app/scene'
import type { Action } from '../app/store'
import { SPEEDS } from '../app/timeline'
import { publishShareLink, SHARE_NOTE, type ShareOutcome } from './shareUrl'
import { BUTTON, ICON, PRIMARY } from './buttons'

// Writes the share link into the address bar and onto the clipboard, and says which happened.
export function ShareButton({ share }: { share: Scene['share'] }) {
  const [outcome, setOutcome] = useState<ShareOutcome | null>(null)
  return (
    <span className="relative inline-flex items-center">
      <button
        type="button"
        data-testid="share"
        title="Put this code, its View choices and the current Step into the address bar as a link"
        onClick={() => void publishShareLink(share.hash).then(setOutcome)}
        className={`${BUTTON} h-9`}
      >
        <Link2 aria-hidden="true" size={16} />
        Share
      </button>
      {outcome !== null && (
        <span
          data-testid="share-note"
          role="status"
          className="absolute right-0 top-full z-40 mt-2 whitespace-nowrap rounded-lg border border-line bg-raised px-3 py-1.5 text-xs text-neutral-200 shadow-lg"
        >
          {SHARE_NOTE[outcome]}
        </span>
      )}
    </span>
  )
}

export function RunButton({ run, onRun }: { run: Scene['run']; onRun: () => void }) {
  return (
    <button type="button" data-testid="run" disabled={!run.enabled} onClick={onRun} className={`${PRIMARY} h-9 shrink-0`}>
      <Play aria-hidden="true" size={15} fill="currentColor" />
      {run.label}
    </button>
  )
}

// Speed as a segmented control: one radio per speed (ticket 58).
function SpeedControl({ scene, dispatch }: { scene: Scene; dispatch: (action: Action) => void }) {
  const disabled = !scene.play.canPlay && !scene.play.playing
  return (
    <div
      role="radiogroup"
      aria-label="Speed"
      data-testid="speed"
      aria-disabled={disabled || undefined}
      className={`flex shrink-0 rounded-lg border border-line bg-raised p-0.5 text-xs ${disabled ? 'opacity-50' : ''}`}
    >
      {SPEEDS.map((speed) => {
        const chosen = scene.play.speed === speed
        return (
          <button
            key={speed}
            type="button"
            role="radio"
            aria-checked={chosen}
            disabled={disabled}
            onClick={() => dispatch({ type: 'speedChosen', speed })}
            className={`min-h-8 rounded-md px-2 tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed md:min-h-7 ${
              chosen ? 'bg-neutral-700/70 text-neutral-50' : 'text-neutral-400 hover:text-neutral-100'
            }`}
          >
            {speed}×
          </button>
        )
      })}
    </div>
  )
}

// The step bar: step buttons around Play, the step label, the scrubber and the speed. Every button is labelled by its
// title (aria-label).
export function Controls({ scene, dispatch }: { scene: Scene; dispatch: (action: Action) => void }) {
  const { controls, step } = scene
  const button = (testId: string, icon: ReactNode, title: string, enabled: boolean, action: Action) => (
    <button
      type="button"
      data-testid={testId}
      title={title}
      aria-label={title}
      disabled={!enabled}
      onClick={() => dispatch(action)}
      className={`${ICON} h-10 w-10 md:h-9 md:w-9`}
    >
      {icon}
    </button>
  )
  const max = Math.max(0, step.count - 1)
  const fill = max === 0 ? 0 : (step.index / max) * 100
  return (
    <div
      data-testid="step-bar"
      className="flex flex-col gap-2 p-3 md:flex-row md:flex-wrap md:items-center md:gap-x-4 md:gap-y-3 lg:flex-col lg:items-stretch lg:gap-y-2.5 max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-30 max-md:border-t max-md:border-line max-md:bg-panel/95 max-md:pb-4 max-md:shadow-[0_-12px_30px_-10px_rgb(0_0_0/0.7)] max-md:backdrop-blur"
    >
      <div className="flex items-center justify-between gap-0.5 rounded-xl border border-line bg-raised p-1 md:justify-start lg:justify-between">
        {button('step-out-back', <SkipBack aria-hidden="true" size={17} />, 'Step out, back', controls.outBack, { type: 'stepOut', direction: 'back' })}
        {button('step-over-back', <ChevronsLeft aria-hidden="true" size={19} />, 'Step over, back (Shift+←)', controls.overBack, { type: 'stepOver', direction: 'back' })}
        {button('step-back', <ChevronLeft aria-hidden="true" size={19} />, 'Step back (←)', controls.back, { type: 'stepBy', direction: 'back' })}
        <button
          type="button"
          data-testid="play"
          title={scene.play.playing ? 'Pause (Space)' : 'Play (Space)'}
          aria-label={scene.play.playing ? 'Pause' : 'Play'}
          aria-pressed={scene.play.playing}
          disabled={!scene.play.canPlay}
          onClick={() => dispatch({ type: 'playToggled' })}
          className="mx-1.5 grid h-11 w-11 shrink-0 place-items-center rounded-full bg-accent text-accent-ink shadow-[0_0_0_4px_rgb(2_119_182/0.25)] transition-colors hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:bg-neutral-700 disabled:text-neutral-400 disabled:shadow-none"
        >
          {scene.play.playing ? (
            <Pause aria-hidden="true" size={18} fill="currentColor" />
          ) : (
            <Play aria-hidden="true" size={18} fill="currentColor" className="translate-x-px" />
          )}
        </button>
        {button('step-forward', <ChevronRight aria-hidden="true" size={19} />, 'Step forward (→)', controls.forward, { type: 'stepBy', direction: 'forward' })}
        {button('step-over-forward', <ChevronsRight aria-hidden="true" size={19} />, 'Step over (Shift+→)', controls.overForward, { type: 'stepOver', direction: 'forward' })}
        {button('step-out-forward', <SkipForward aria-hidden="true" size={17} />, 'Step out', controls.outForward, { type: 'stepOut', direction: 'forward' })}
      </div>
      <div className="flex min-w-0 flex-1 items-center gap-3 md:min-w-72 lg:min-w-0 lg:flex-wrap lg:gap-y-2.5">
        <span data-testid="step-label" className="shrink-0 text-xs tabular-nums text-neutral-400 md:min-w-24 md:text-sm lg:mr-auto">
          {step.label}
        </span>
        <input
          type="range"
          data-testid="scrubber"
          aria-label="Step scrubber"
          min={0}
          max={max}
          value={step.index}
          disabled={step.count === 0}
          onChange={(event) => dispatch({ type: 'jumpToStep', index: Number(event.target.value) })}
          className="algoviz-scrubber min-h-1.5 w-full min-w-0 flex-1 lg:order-last lg:basis-full"
          style={{ '--fill': `${fill}%` } as CSSProperties}
        />
        <SpeedControl scene={scene} dispatch={dispatch} />
      </div>
    </div>
  )
}
