// The legend (DESIGN.md section 10; ticket 62): a compact, collapsible panel under the recursion tree that names the marks
// this Trace draws. Each entry has a sample drawn with the mark's own style (the Views' constants and the editor's
// current-line style), so colour is never the only signal (D18). No marks, no legend.
import { useState, type CSSProperties } from 'react'
import { ChevronDown } from 'lucide-react'
import type { LegendMark } from '../structures/legend'
import { BAND_EDGE, READ_OUTLINE, SORTED_EDGE, WRITE_OUTLINE } from '../views/ArrayView'
import { QUEUED_BORDER, VISITED_FILL } from '../views/GridView'
import { PANEL, PANEL_HEADING } from './buttons'

const TEXT: Record<LegendMark, { name: string; hint: string }> = {
  current: { name: 'Current line', hint: 'runs next' },
  read: { name: 'Read', hint: 'on this line' },
  write: { name: 'Written', hint: 'at this Step' },
  band: { name: 'Slice', hint: 'arr[i:j]' },
  sorted: { name: 'Sorted', hint: 'final value' },
  visited: { name: 'Visited', hint: 'in the set' },
  queued: { name: 'Queued', hint: 'in order' },
}

// A cell like the array and grid Views draw, at a smaller size.
const CELL = 'relative block h-6 w-6 shrink-0 rounded-md border border-neutral-600 bg-neutral-900'

function Sample({ mark }: { mark: LegendMark }) {
  if (mark === 'current') {
    // The editor's current line (index.css, .algoviz-current): a tinted line with an accent edge on the left.
    return (
      <span
        className="block h-4 w-8 shrink-0 rounded-sm"
        style={{ backgroundColor: 'rgb(56 189 248 / 0.13)', boxShadow: 'inset 2px 0 0 var(--color-accent)' }}
      />
    )
  }
  const style: Record<Exclude<LegendMark, 'current'>, CSSProperties> = {
    read: { outline: READ_OUTLINE, outlineOffset: 2 },
    write: { outline: WRITE_OUTLINE, outlineOffset: 2 },
    band: { boxShadow: BAND_EDGE },
    sorted: { boxShadow: SORTED_EDGE },
    visited: { backgroundImage: VISITED_FILL },
    queued: { border: QUEUED_BORDER },
  }
  return (
    <span className={`${CELL} ${mark === 'sorted' ? 'bg-emerald-900' : ''}`} style={style[mark]}>
      {mark === 'queued' && (
        <span className="absolute -right-1 -top-1 rounded-full bg-violet-700 px-1 text-[9px] leading-3 text-white">1</span>
      )}
    </span>
  )
}

export function Legend({ marks }: { marks: readonly LegendMark[] }) {
  const [open, setOpen] = useState(true)
  if (marks.length === 0) return null
  return (
    <section aria-label="Legend" data-testid="legend" className={`${PANEL} min-w-0 overflow-hidden`}>
      <h2>
        <button
          type="button"
          data-testid="legend-toggle"
          aria-expanded={open}
          aria-controls="legend-marks"
          onClick={() => setOpen((value) => !value)}
          className="flex h-10 w-full items-center gap-2 px-4 text-left hover:bg-neutral-900/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
        >
          <span className={PANEL_HEADING}>Legend</span>
          <ChevronDown aria-hidden="true" size={14} className={`text-neutral-500 transition-transform ${open ? '' : '-rotate-90'}`} />
        </button>
      </h2>
      <ul
        id="legend-marks"
        // On a phone the entries sit in two columns, each hint under its name; from sm they flow in rows.
        className={`${open ? 'grid sm:flex' : 'hidden'} grid-cols-2 gap-x-4 gap-y-3 border-t border-line-soft px-4 py-3 sm:flex-wrap sm:gap-x-5`}
      >
        {marks.map((mark) => (
          <li key={mark} data-testid="legend-mark" data-mark={mark} className="flex items-center gap-2.5 text-xs">
            <span className="grid w-8 place-items-center">
              <Sample mark={mark} />
            </span>
            <span className="flex min-w-0 flex-col sm:flex-row sm:gap-2.5">
              <span className="text-neutral-200">{TEXT[mark].name}</span>
              <span className="text-neutral-500">{TEXT[mark].hint}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
