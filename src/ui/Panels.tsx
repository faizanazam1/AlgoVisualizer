// Banners, the Value strip, the call stack and the output panel (DESIGN.md sections 5 and 10; ticket 08).
// Each draws its part of the Scene and nothing else.
import type { Banner, Scene } from '../app/scene'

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
      {values.items.length === 0 && values.hiddenObjects === 0 ? (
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
      {values.hiddenObjects > 0 && (
        <p className="mt-1 text-xs text-neutral-500" data-testid="hidden-objects">
          {values.hiddenObjects} {values.hiddenObjects === 1 ? 'object is' : 'objects are'} drawn on the canvas.
        </p>
      )}
    </section>
  )
}

export function CallStack({ rows }: { rows: Scene['callStack'] }) {
  return (
    <section aria-label="Call stack" className="min-w-0 rounded border border-neutral-300 p-3 dark:border-neutral-700">
      <h2 className="mb-1 text-xs font-semibold uppercase tracking-wide text-neutral-500">Call stack</h2>
      <ol data-testid="call-stack" className="flex flex-col gap-1 font-mono text-sm">
        {rows.map((row) => (
          <li
            key={row.frameId}
            data-testid="call-row"
            aria-current={row.innermost ? 'true' : undefined}
            className={row.innermost ? 'font-semibold' : 'text-neutral-600 dark:text-neutral-400'}
          >
            {row.text}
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
