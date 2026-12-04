// Banners, the Value strip, the call stack and the output panel (DESIGN.md sections 5 and 10; ticket 08).
// Each draws its part of the Scene and nothing else.
import type { Dispatch } from 'react'
import type { Banner, CallStubScene, Scene } from '../app/scene'
import type { Action } from '../app/store'

const TONE: Record<Banner['tone'], string> = {
  info: 'border-sky-400 bg-sky-50 text-sky-900 dark:bg-sky-950 dark:text-sky-100',
  warning: 'border-amber-400 bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-100',
  error: 'border-red-500 bg-red-50 text-red-900 dark:bg-red-950 dark:text-red-100',
}

export function Banners({ banners }: { banners: Banner[] }) {
  if (banners.length === 0) return null
  return (
    <div role="status" className="flex flex-col gap-2">
      {banners.map((banner, i) => (
        <div
          key={`${banner.kind}-${i}`}
          data-testid="banner"
          data-kind={banner.kind}
          className={`rounded border-l-4 px-3 py-2 text-sm ${TONE[banner.tone]}`}
        >
          {banner.text}
        </div>
      ))}
    </div>
  )
}

export function ValueStrip({ values }: { values: Scene['values'] }) {
  return (
    <section aria-label="Values" data-testid="value-strip" className="rounded border border-neutral-300 p-3 dark:border-neutral-700">
      <h2 className="mb-1 text-xs font-semibold uppercase tracking-wide text-neutral-500">
        {values.frame === null ? 'Values' : `Values in ${values.frame}`}
      </h2>
      {values.items.length === 0 && values.objects.onCanvas.length === 0 && values.objects.hidden.length === 0 ? (
        <p className="text-sm text-neutral-500">No plain values yet.</p>
      ) : (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-sm">
          {values.items.map((item) => (
            <li key={item.name} data-testid="value-item" data-name={item.name}>
              <span className="text-neutral-600 dark:text-neutral-400">{item.name}</span> = <span>{item.text}</span>
            </li>
          ))}
        </ul>
      )}
      {values.objects.onCanvas.length > 0 && (
        <p className="mt-1 text-xs text-neutral-500" data-testid="strip-objects">
          On the canvas: {values.objects.onCanvas.join(', ')}
        </p>
      )}
      {values.objects.hidden.length > 0 && (
        <p className="mt-1 text-xs text-neutral-500" data-testid="strip-hidden-objects">
          On hidden Cards: {values.objects.hidden.join(', ')}
        </p>
      )}
    </section>
  )
}

// The call stack (ticket 18). A row selects its Frame when clicked, and previews its Labels while the pointer or focus is on
// it (D61). The Selected Frame is marked with aria-current.
export function CallStack({ rows, dispatch }: { rows: Scene['callStack']; dispatch: Dispatch<Action> }) {
  return (
    <section aria-label="Call stack" className="min-w-0 rounded border border-neutral-300 p-3 dark:border-neutral-700">
      <h2 className="mb-1 text-xs font-semibold uppercase tracking-wide text-neutral-500">Call stack</h2>
      <ol data-testid="call-stack" className="flex flex-col gap-1 font-mono text-sm">
        {rows.map((row) => (
          <li
            key={row.frameId}
            data-testid="call-row"
            data-previewed={row.previewed ? 'true' : undefined}
            aria-current={row.selected ? 'true' : undefined}
            className={row.selected ? 'font-semibold' : 'text-neutral-600 dark:text-neutral-400'}
          >
            <button
              type="button"
              data-testid="call-select"
              onClick={() => dispatch({ type: 'frameSelected', id: row.frameId })}
              onMouseEnter={() => dispatch({ type: 'frameHovered', id: row.frameId })}
              onMouseLeave={() => dispatch({ type: 'frameHovered', id: null })}
              onFocus={() => dispatch({ type: 'frameHovered', id: row.frameId })}
              onBlur={() => dispatch({ type: 'frameHovered', id: null })}
              className={`w-full rounded px-1 text-left hover:bg-neutral-200 dark:hover:bg-neutral-800 ${row.selected ? 'bg-indigo-100 dark:bg-indigo-950' : ''}`}
            >
              {row.text}
            </button>
          </li>
        ))}
      </ol>
      {rows.length === 0 && <p className="text-sm text-neutral-500">Not running.</p>}
    </section>
  )
}

export function Output({ text }: { text: string }) {
  return (
    <section aria-label="Output" className="rounded border border-neutral-300 p-3 dark:border-neutral-700">
      <h2 className="mb-1 text-xs font-semibold uppercase tracking-wide text-neutral-500">Output</h2>
      <pre data-testid="stdout" className="min-h-10 whitespace-pre-wrap font-mono text-sm">
        {text}
      </pre>
    </section>
  )
}

// The Call stub notice (ticket 10): says no function ran and offers the Entry function call. With several Entry
// candidates, a dropdown picks one (the first defined by default).
export function CallStubNotice({ stub, dispatch }: { stub: CallStubScene; dispatch: (action: Action) => void }) {
  return (
    <section aria-label="Call stub" data-testid="call-stub" className="flex flex-wrap items-center gap-2 rounded border border-sky-400 bg-sky-50 p-3 text-sm text-sky-900 dark:bg-sky-950 dark:text-sky-100">
      <span>{stub.message}</span>
      {stub.options.length > 1 && (
        <select
          data-testid="call-stub-entry"
          aria-label="Function to call"
          value={stub.chosen}
          onChange={(event) => dispatch({ type: 'chooseEntry', index: Number(event.target.value) })}
          className="rounded border border-sky-400 bg-white px-1 py-0.5 font-mono dark:bg-neutral-900"
        >
          {stub.options.map((option) => (
            <option key={option.index} value={option.index}>
              {option.label}
            </option>
          ))}
        </select>
      )}
      <button
        type="button"
        data-testid="insert-call-stub"
        onClick={() => dispatch({ type: 'insertCallStub' })}
        className="rounded bg-sky-600 px-3 py-1 font-medium text-white hover:bg-sky-700"
      >
        {stub.button}
      </button>
    </section>
  )
}
