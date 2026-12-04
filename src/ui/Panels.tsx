// Banners, the Value strip, the call stack and the output panel (DESIGN.md sections 5 and 10; tickets 08 and 58).
// Each draws its part of the Scene and nothing else.
import type { Dispatch } from 'react'
import { AlertTriangle, Info, XCircle } from 'lucide-react'
import type { Banner, CallStubScene, Scene } from '../app/scene'
import type { Action } from '../app/store'
import { PANEL, PANEL_HEADING, SELECT } from './buttons'

const TONE: Record<Banner['tone'], string> = {
  info: 'border-sky-500/40 bg-sky-500/10 text-sky-100',
  warning: 'border-amber-500/40 bg-amber-500/10 text-amber-100',
  error: 'border-red-500/50 bg-red-500/10 text-red-100',
}

const TONE_ICON: Record<Banner['tone'], typeof Info> = { info: Info, warning: AlertTriangle, error: XCircle }

export function Banners({ banners }: { banners: Banner[] }) {
  if (banners.length === 0) return null
  return (
    <div role="status" className="flex flex-col gap-2">
      {banners.map((banner, i) => {
        const Icon = TONE_ICON[banner.tone]
        return (
          <div
            key={`${banner.kind}-${i}`}
            data-testid="banner"
            data-kind={banner.kind}
            className={`flex items-start gap-3 rounded-xl border px-4 py-2.5 text-sm ${TONE[banner.tone]}`}
          >
            <Icon aria-hidden="true" size={16} className="mt-0.5 shrink-0 opacity-80" />
            <span>{banner.text}</span>
          </div>
        )
      })}
    </div>
  )
}

// A panel's title row: the uppercase heading, an optional count beside it.
function PanelHeading({ title, count }: { title: string; count?: string }) {
  return (
    <h2 className="flex h-10 items-center gap-2.5 border-b border-line-soft px-4">
      <span className={PANEL_HEADING}>{title}</span>
      {count && <span className="text-xs font-normal text-neutral-500">{count}</span>}
    </h2>
  )
}

// The Value strip: the Selected Frame's plain values as small name = value chips (ticket 58). It sits in the step bar's
// panel, so it has no border of its own.
export function ValueStrip({ values }: { values: Scene['values'] }) {
  const empty = values.items.length === 0 && values.objects.onCanvas.length === 0 && values.objects.hidden.length === 0
  return (
    <section aria-label="Values" data-testid="value-strip" className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5">
      <h2 className={`${PANEL_HEADING} shrink-0`}>{values.frame === null ? 'Values' : `Values in ${values.frame}`}</h2>
      {empty ? (
        <p className="text-sm text-neutral-500">No plain values yet.</p>
      ) : (
        <ul className="flex min-w-0 flex-wrap gap-1.5 font-mono text-[13px]">
          {values.items.map((item) => (
            <li
              key={item.name}
              data-testid="value-item"
              data-name={item.name}
              className="max-w-full truncate rounded-md border border-line bg-raised px-2 py-0.5"
              title={`${item.name} = ${item.text}`}
            >
              <span className="text-neutral-400">{item.name}</span> <span className="text-neutral-500">=</span>{' '}
              <span className="text-neutral-100">{item.text}</span>
            </li>
          ))}
        </ul>
      )}
      {(values.objects.onCanvas.length > 0 || values.objects.hidden.length > 0) && (
        <div className="ml-auto flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-500">
          {values.objects.onCanvas.length > 0 && (
            <p data-testid="strip-objects">On the canvas: {values.objects.onCanvas.join(', ')}</p>
          )}
          {values.objects.hidden.length > 0 && (
            <p data-testid="strip-hidden-objects">On hidden Cards: {values.objects.hidden.join(', ')}</p>
          )}
        </div>
      )}
    </section>
  )
}

// The call stack (ticket 18). A row selects its Frame when clicked, and previews its Labels while the pointer or focus is on
// it (D61). The Selected Frame is marked with aria-current. Rows are listed innermost first, with their depth.
export function CallStack({ rows, dispatch, className = '' }: { rows: Scene['callStack']; dispatch: Dispatch<Action>; className?: string }) {
  return (
    <section aria-label="Call stack" className={`${PANEL} min-w-0 overflow-hidden ${className}`}>
      <PanelHeading title="Call stack" count={rows.length > 0 ? `${rows.length} ${rows.length === 1 ? 'frame' : 'frames'}` : undefined} />
      <ol data-testid="call-stack" className="flex max-h-72 flex-col gap-0.5 overflow-auto p-2 font-mono text-[12.5px]">
        {rows.map((row, i) => (
          <li
            key={row.frameId}
            data-testid="call-row"
            data-previewed={row.previewed ? 'true' : undefined}
            aria-current={row.selected ? 'true' : undefined}
            className={row.selected ? 'text-neutral-50' : 'text-neutral-400'}
          >
            <button
              type="button"
              data-testid="call-select"
              onClick={() => dispatch({ type: 'frameSelected', id: row.frameId })}
              onMouseEnter={() => dispatch({ type: 'frameHovered', id: row.frameId })}
              onMouseLeave={() => dispatch({ type: 'frameHovered', id: null })}
              onFocus={() => dispatch({ type: 'frameHovered', id: row.frameId })}
              onBlur={() => dispatch({ type: 'frameHovered', id: null })}
              className={`flex w-full min-w-0 items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                row.selected ? 'bg-accent/12 ring-1 ring-accent/40' : 'hover:bg-neutral-800/70'
              }`}
            >
              <span
                aria-hidden="true"
                className={`grid h-5 min-w-5 shrink-0 place-items-center rounded px-1 font-sans text-[10px] font-semibold ${
                  row.selected ? 'bg-accent text-accent-ink' : 'bg-raised text-neutral-500'
                }`}
              >
                {rows.length - 1 - i}
              </span>
              <span className="truncate" title={row.text}>
                {row.text}
              </span>
            </button>
          </li>
        ))}
      </ol>
      {rows.length === 0 && <p className="px-4 pb-3 text-sm text-neutral-500">Not running.</p>}
    </section>
  )
}

export function Output({ text, className = '' }: { text: string; className?: string }) {
  return (
    <section aria-label="Output" className={`${PANEL} min-w-0 overflow-hidden ${className}`}>
      <PanelHeading title="Output" />
      <pre data-testid="stdout" className="max-h-48 min-h-11 overflow-auto whitespace-pre-wrap px-4 py-2.5 font-mono text-[13px] text-neutral-200">
        {text}
      </pre>
    </section>
  )
}

// The Call stub notice (ticket 10): says no function ran and offers the Entry function call. With several Entry
// candidates, a dropdown picks one (the first defined by default).
export function CallStubNotice({ stub, dispatch }: { stub: CallStubScene; dispatch: (action: Action) => void }) {
  return (
    <section
      aria-label="Call stub"
      data-testid="call-stub"
      className="flex flex-wrap items-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/10 px-4 py-2.5 text-sm text-sky-100"
    >
      <span>{stub.message}</span>
      {stub.options.length > 1 && (
        <select
          data-testid="call-stub-entry"
          aria-label="Function to call"
          value={stub.chosen}
          onChange={(event) => dispatch({ type: 'chooseEntry', index: Number(event.target.value) })}
          className={`${SELECT} h-8 px-2 font-mono`}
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
        className="h-8 rounded-lg bg-accent px-3 font-semibold text-accent-ink hover:bg-sky-300"
      >
        {stub.button}
      </button>
    </section>
  )
}
