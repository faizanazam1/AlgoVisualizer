// The canvas: one Card per Structure, flowing vertically (DESIGN.md sections 5 and 10; ticket 11). Each Card has
// its View ("View as ▾" lists only the valid Candidates), pin and hide. The Cards are drawn from the Scene only.
import type { Dispatch } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, EyeOff, Pin } from 'lucide-react'
import { Fragment } from 'react'
import type { CardScene, OverlayControl } from '../structures/cards'
import type { FocusedCanvas, FoldedCards } from '../structures/focus'
import { TRANSITION_MS } from '../structures/layout'
import type { Action } from '../app/store'
import { scrollbarSize } from './scrollbar'
import { BUTTON, ICON, SELECT } from './buttons'
import { ChipHoverContext } from '../views/chipHover'
import { ArrayView } from '../views/ArrayView'
import { GridView } from '../views/GridView'
import { HashMapView } from '../views/HashMapView'
import { HeapView } from '../views/HeapView'
import { LinkedListView } from '../views/LinkedListView'
import { QueueView } from '../views/QueueView'
import { RawView } from '../views/RawView'
import { RecordView } from '../views/RecordView'
import { TreeView } from '../views/TreeView'
import { GraphView } from '../views/GraphView'
import { SetView } from '../views/SetView'
import { StackView } from '../views/StackView'

// The padding of the Card body (`p-2`, 8 px a side). The body's box is the content size plus this, so the content fits
// and does not scroll (ticket 53, D75).
const CARD_BODY_PADDING = 16 // 2 × the p-2 padding

const CHANGE_BUTTON =
  'inline-flex items-center gap-1 px-2 text-neutral-300 transition-colors hover:bg-neutral-800 hover:text-neutral-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:text-neutral-600 disabled:hover:bg-transparent'

// A Card body that scrolls on one axis gets the platform's scrollbar on that axis, so the other axis has room for its own
// scrollbar too (ticket 57, D78). The box adds that room only on the other axis; it is 0 where scrollbars overlay.
function bodyBox(card: CardScene): { width: number; height: number } {
  const scrollbar = scrollbarSize()
  return {
    width: card.size.width + CARD_BODY_PADDING + (card.clamped.height ? scrollbar : 0),
    height: card.size.height + CARD_BODY_PADDING + (card.clamped.width ? scrollbar : 0),
  }
}

// The body of a Card, drawn in its View (DESIGN.md section 7).
function BodyView({ body, highlight }: { body: CardScene['body']; highlight: number | null }) {
  switch (body.kind) {
    case 'array':
      return <ArrayView body={body} />
    case 'heap':
      return <HeapView body={body} />
    case 'stack':
      return <StackView body={body} />
    case 'queue':
      return <QueueView body={body} />
    case 'set':
      return <SetView body={body} />
    case 'hashMap':
      return <HashMapView body={body} />
    case 'linked':
      return <LinkedListView body={body} highlight={highlight} />
    case 'tree':
      return <TreeView body={body} highlight={highlight} />
    case 'graph':
      return <GraphView body={body} highlight={highlight} />
    case 'record':
      return <RecordView body={body} highlight={highlight} />
    case 'grid':
      return <GridView body={body} />
    case 'raw':
      return <RawView body={body} highlight={highlight} />
  }
}

// The Card header keeps one layout at every Step (ticket 58): the title truncates, and the controls keep their size whether
// they are enabled or not, so nothing wraps or shifts while scrubbing.
function CardView({ card, dispatch }: { card: CardScene; dispatch: Dispatch<Action> }) {
  return (
    <section
      data-testid="card"
      data-key={card.key}
      data-view={card.view}
      data-greyed={card.greyed ? 'true' : undefined}
      aria-label={`${card.title} card`}
      className="min-w-0 max-w-full overflow-hidden rounded-2xl border border-line bg-panel"
      style={{ opacity: card.greyed ? 0.45 : 1, transition: `opacity ${TRANSITION_MS}ms` }}
    >
      <header className="flex h-12 items-center gap-3 border-b border-line-soft pl-4 pr-2 text-sm">
        <h3 data-testid="card-title" className="min-w-0 flex-1 truncate font-mono text-[13.5px] font-semibold text-neutral-50" title={card.title}>
          {card.title}
        </h3>
        {card.pinned && (
          <span className="hidden shrink-0 rounded-full border border-accent/40 bg-accent/10 px-2 py-0.5 text-[11px] font-medium text-sky-200 sm:inline">
            Pinned
          </span>
        )}
        <div className="flex shrink-0 items-center gap-1.5">
          <label className="relative flex items-center">
            <span className="sr-only">View as</span>
            <span aria-hidden="true" className="pointer-events-none absolute left-2.5 text-[11px] text-neutral-500 max-sm:hidden">
              View
            </span>
            <select
              data-testid="view-select"
              value={card.view}
              disabled={card.views.length + card.added.length < 2}
              onChange={(event) =>
                dispatch({ type: 'cardViewChosen', key: card.key, view: event.target.value as CardScene['view'] })
              }
              className={`${SELECT} h-8 max-w-44 truncate pr-7 pl-2.5 text-xs sm:pl-11`}
            >
              {card.views.map((v) => (
                <option key={v.view} value={v.view}>
                  {v.label}
                </option>
              ))}
              {/* Views that are not Candidates (ticket 43; D74): drawn where they hold, with a warning where they do not. */}
              {card.added.length > 0 && (
                <optgroup label="+ Add view">
                  {card.added.map((v) => (
                    <option key={v.view} value={v.view}>
                      {v.label}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
            <ChevronDown aria-hidden="true" size={13} className="pointer-events-none absolute right-2 text-neutral-500" />
          </label>
          <div className="flex h-8 overflow-hidden rounded-lg border border-line bg-raised text-xs" role="group" aria-label="Jump to a change of this Structure">
            <button
              type="button"
              data-testid="card-change-back"
              title="Previous change of this Structure"
              disabled={!card.changes.back}
              onClick={() => dispatch({ type: 'changeJumped', key: card.key, direction: 'back' })}
              className={CHANGE_BUTTON}
            >
              <ChevronLeft aria-hidden="true" size={14} />
              <span className="max-sm:sr-only">change</span>
            </button>
            <span aria-hidden="true" className="w-px bg-line" />
            <button
              type="button"
              data-testid="card-change-forward"
              title="Next change of this Structure"
              disabled={!card.changes.forward}
              onClick={() => dispatch({ type: 'changeJumped', key: card.key, direction: 'forward' })}
              className={CHANGE_BUTTON}
            >
              <span className="max-sm:sr-only">change</span>
              <ChevronRight aria-hidden="true" size={14} />
            </button>
          </div>
          <button
            type="button"
            aria-pressed={card.pinned}
            aria-label={card.pinned ? 'Unpin' : 'Pin'}
            title={card.pinned ? 'Unpin this Card' : 'Pin this Card to the top'}
            onClick={() => dispatch({ type: 'cardPinToggled', key: card.key })}
            className={`${ICON} h-8 w-8 ${card.pinned ? 'text-sky-400 hover:text-sky-300' : ''}`}
          >
            {card.pinned ? <Pin aria-hidden="true" size={15} fill="currentColor" /> : <Pin aria-hidden="true" size={15} />}
          </button>
          <button
            type="button"
            aria-label="Hide"
            title="Hide this Card"
            onClick={() => dispatch({ type: 'cardHiddenToggled', key: card.key })}
            className={`${ICON} h-8 w-8`}
          >
            <EyeOff aria-hidden="true" size={15} />
          </button>
        </div>
      </header>
      {card.warnings.map((text) => (
        <p key={text} data-testid="card-warning" className="flex items-center gap-2 border-b border-amber-500/30 bg-amber-500/10 px-4 py-1.5 text-xs text-amber-200">
          {text}
        </p>
      ))}
      <div className="algoviz-dots flex justify-center overflow-hidden px-3 py-4">
        <div
          data-testid="card-body"
          data-no-swipe
          className="overflow-auto p-2"
          data-clamped-width={String(card.clamped.width)}
          data-clamped-height={String(card.clamped.height)}
          style={{
            ...bodyBox(card),
            maxWidth: '100%',
          }}
        >
          <BodyView body={card.body} highlight={card.highlight} />
        </div>
      </div>
    </section>
  )
}

// A set, queue or stack drawn on a grid (ticket 22): its name, and its own View or the overlay (View as ▾).
function OverlayRow({ overlay, dispatch }: { overlay: OverlayControl; dispatch: Dispatch<Action> }) {
  return (
    <div data-testid="overlay-control" data-key={overlay.key} className="-mt-1 flex flex-wrap items-center gap-2 px-1 text-xs text-neutral-400">
      <span>{overlay.title} is drawn on the grid above</span>
      <label className="flex items-center gap-1">
        View as ▾
        <select
          data-testid="overlay-view-select"
          value={overlay.view}
          onChange={(event) => dispatch({ type: 'cardViewChosen', key: overlay.key, view: event.target.value as OverlayControl['view'] })}
          className={`${SELECT} h-7 px-2 text-xs`}
        >
          {overlay.views.map((v) => (
            <option key={v.view} value={v.view}>
              {v.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}

// The Cards folded away at this Step (ticket 79, D106): "+ N more" with their titles, or "Show fewer" once every Card is drawn.
// The page draws it at the top of the visualization, beside the call stack toggle (ticket 80, D107), not the Canvas.
// The button flips the choice in the store (allCardsShown), which is not saved in share links.
export function FoldedRow({ folded, dispatch }: { folded: FoldedCards; dispatch: Dispatch<Action> }) {
  const titles = folded.cards.map((card) => card.title).join(', ')
  return (
    <button
      type="button"
      data-testid="folded-cards"
      aria-expanded={folded.open}
      title={folded.open ? undefined : titles}
      onClick={() => dispatch({ type: 'allCardsToggled' })}
      className={`${BUTTON} flex h-9 min-w-0 flex-1 basis-64 justify-start px-4 text-xs font-normal text-neutral-300 max-md:h-10`}
    >
      {folded.open ? (
        'Show fewer'
      ) : (
        <>
          <span className="shrink-0 font-medium text-neutral-200">+ {folded.cards.length} more</span>
          <span className="min-w-0 truncate text-neutral-500">{titles}</span>
        </>
      )}
    </button>
  )
}

export function Canvas({ canvas, dispatch }: { canvas: FocusedCanvas; dispatch: Dispatch<Action> }) {
  if (canvas.cards.length === 0 && canvas.hidden.length === 0 && canvas.overlays.length === 0 && canvas.folded === null) {
    return (
      <div className="flex flex-col gap-4">
        {canvas.notes.map((text) => (
          <p key={text} data-testid="magic-note" className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-200">
            {text}
          </p>
        ))}
        <div className="grid min-h-56 place-items-center rounded-2xl border border-dashed border-line bg-panel/50 px-6 text-center">
          <div>
            <p className="text-sm font-medium text-neutral-300">Structures appear here as the code builds them.</p>
            <p className="mt-1 text-xs text-neutral-500">Run the code, then step through it with the step bar or the arrow keys.</p>
          </div>
        </div>
      </div>
    )
  }
  const drawsArrays = canvas.cards.some((card) => card.body.kind === 'array')
  const drawsHeaps = canvas.cards.some((card) => card.body.kind === 'heap')
  return (
    <ChipHoverContext.Provider value={(id) => dispatch({ type: 'chipHovered', id })}>
      <div className="flex flex-col gap-4">
        {canvas.notes.map((text) => (
          <p key={text} data-testid="magic-note" className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-200">
            {text}
          </p>
        ))}
        {canvas.cards.map((card) => (
          <Fragment key={card.key}>
            <CardView card={card} dispatch={dispatch} />
            {canvas.overlays
              .filter((overlay) => overlay.onto === card.key)
              .map((overlay) => (
                <OverlayRow key={overlay.key} overlay={overlay} dispatch={dispatch} />
              ))}
          </Fragment>
        ))}
        {drawsArrays && (
          <p data-testid="sort-note" className="px-1 text-xs leading-relaxed text-neutral-500">
            Built-in sorts such as sorted() and list.sort() happen in one Step, so they are not animated. Shaded cells already hold
            their final value and never change again.
          </p>
        )}
        {drawsHeaps && (
          <p data-testid="heap-note" className="px-1 text-xs leading-relaxed text-neutral-500">
            heapq calls such as heappush and heappop happen in one Step, so a heap is drawn before and after each call, not while it
            runs.
          </p>
        )}
        {canvas.hidden.length > 0 && (
          <div data-testid="hidden-cards" className="flex flex-wrap items-center gap-2 px-1 text-xs text-neutral-400">
            <span>Hidden:</span>
            {canvas.hidden.map((card) => (
              <button
                key={card.key}
                type="button"
                onClick={() => dispatch({ type: 'cardHiddenToggled', key: card.key })}
                className={`${BUTTON} h-7 px-2.5 text-xs`}
              >
                Show {card.title}
              </button>
            ))}
          </div>
        )}
      </div>
    </ChipHoverContext.Provider>
  )
}
