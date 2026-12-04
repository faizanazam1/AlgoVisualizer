// The canvas: one Card per Structure, flowing vertically (DESIGN.md sections 5 and 10; ticket 11). Each Card has
// its View ("View as ▾" lists only the valid Candidates), pin and hide. The Cards are drawn from the Scene only.
import type { Dispatch } from 'react'
import { Fragment } from 'react'
import type { CanvasScene, CardScene, OverlayControl } from '../structures/cards'
import { TRANSITION_MS } from '../structures/layout'
import type { Action } from '../app/store'
import { scrollbarSize } from './scrollbar'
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

function CardView({ card, dispatch }: { card: CardScene; dispatch: Dispatch<Action> }) {
  return (
    <section
      data-testid="card"
      data-key={card.key}
      data-view={card.view}
      data-greyed={card.greyed ? 'true' : undefined}
      aria-label={`${card.title} card`}
      className="min-w-0 max-w-full rounded border border-neutral-400 bg-neutral-50 dark:border-neutral-600 dark:bg-neutral-950"
      style={{ opacity: card.greyed ? 0.45 : 1, transition: `opacity ${TRANSITION_MS}ms` }}
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-300 px-2 py-1 text-sm dark:border-neutral-700">
        <h3 data-testid="card-title" className="font-semibold">
          {card.title}
        </h3>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1 text-neutral-600 dark:text-neutral-400">
            View as ▾
            <select
              data-testid="view-select"
              value={card.view}
              disabled={card.views.length + card.added.length < 2}
              onChange={(event) =>
                dispatch({ type: 'cardViewChosen', key: card.key, view: event.target.value as CardScene['view'] })
              }
              className="rounded border border-neutral-400 bg-white px-1 text-sm dark:bg-neutral-900"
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
          </label>
          <button
            type="button"
            data-testid="card-change-back"
            title="Previous change of this Structure"
            disabled={!card.changes.back}
            onClick={() => dispatch({ type: 'changeJumped', key: card.key, direction: 'back' })}
            className="rounded border border-neutral-400 px-2 py-0.5 hover:bg-neutral-200 disabled:cursor-not-allowed disabled:opacity-40 dark:hover:bg-neutral-800"
          >
            ◀ change
          </button>
          <button
            type="button"
            data-testid="card-change-forward"
            title="Next change of this Structure"
            disabled={!card.changes.forward}
            onClick={() => dispatch({ type: 'changeJumped', key: card.key, direction: 'forward' })}
            className="rounded border border-neutral-400 px-2 py-0.5 hover:bg-neutral-200 disabled:cursor-not-allowed disabled:opacity-40 dark:hover:bg-neutral-800"
          >
            change ▶
          </button>
          {card.pinned && <span className="text-xs text-neutral-500">pinned</span>}
          <button
            type="button"
            aria-pressed={card.pinned}
            onClick={() => dispatch({ type: 'cardPinToggled', key: card.key })}
            className="rounded border border-neutral-400 px-2 py-0.5 hover:bg-neutral-200 dark:hover:bg-neutral-800"
          >
            {card.pinned ? 'Unpin' : 'Pin'}
          </button>
          <button
            type="button"
            onClick={() => dispatch({ type: 'cardHiddenToggled', key: card.key })}
            className="rounded border border-neutral-400 px-2 py-0.5 hover:bg-neutral-200 dark:hover:bg-neutral-800"
          >
            Hide
          </button>
        </div>
      </header>
      {card.warnings.map((text) => (
        <p key={text} data-testid="card-warning" className="border-b border-amber-300 px-2 py-1 text-xs text-amber-800 dark:border-amber-700 dark:text-amber-300">
          {text}
        </p>
      ))}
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
    </section>
  )
}

// A set, queue or stack drawn on a grid (ticket 22): its name, and its own View or the overlay (View as ▾).
function OverlayRow({ overlay, dispatch }: { overlay: OverlayControl; dispatch: Dispatch<Action> }) {
  return (
    <div data-testid="overlay-control" data-key={overlay.key} className="flex flex-wrap items-center gap-2 text-sm text-neutral-600 dark:text-neutral-400">
      <span>{overlay.title} is drawn on the grid above</span>
      <label className="flex items-center gap-1">
        View as ▾
        <select
          data-testid="overlay-view-select"
          value={overlay.view}
          onChange={(event) => dispatch({ type: 'cardViewChosen', key: overlay.key, view: event.target.value as OverlayControl['view'] })}
          className="rounded border border-neutral-400 bg-white px-1 text-sm dark:bg-neutral-900"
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

export function Canvas({ canvas, dispatch }: { canvas: CanvasScene; dispatch: Dispatch<Action> }) {
  if (canvas.cards.length === 0 && canvas.hidden.length === 0 && canvas.overlays.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        {canvas.notes.map((text) => (
          <p key={text} data-testid="magic-note" className="text-xs text-amber-800 dark:text-amber-300">
            {text}
          </p>
        ))}
        <p className="text-sm text-neutral-500">Structures appear here as the code builds them.</p>
      </div>
    )
  }
  const drawsArrays = canvas.cards.some((card) => card.body.kind === 'array')
  const drawsHeaps = canvas.cards.some((card) => card.body.kind === 'heap')
  return (
    <ChipHoverContext.Provider value={(id) => dispatch({ type: 'chipHovered', id })}>
      <div className="flex flex-col gap-3">
        {canvas.notes.map((text) => (
          <p key={text} data-testid="magic-note" className="text-xs text-amber-800 dark:text-amber-300">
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
          <p data-testid="sort-note" className="text-xs text-neutral-600 dark:text-neutral-400">
            Built-in sorts such as sorted() and list.sort() happen in one Step, so they are not animated. Shaded cells already hold
            their final value and never change again.
          </p>
        )}
        {drawsHeaps && (
          <p data-testid="heap-note" className="text-xs text-neutral-600 dark:text-neutral-400">
            heapq calls such as heappush and heappop happen in one Step, so a heap is drawn before and after each call, not while it
            runs.
          </p>
        )}
        {canvas.hidden.length > 0 && (
          <div data-testid="hidden-cards" className="flex flex-wrap items-center gap-2 text-sm text-neutral-600 dark:text-neutral-400">
            <span>Hidden:</span>
            {canvas.hidden.map((card) => (
              <button
                key={card.key}
                type="button"
                onClick={() => dispatch({ type: 'cardHiddenToggled', key: card.key })}
                className="rounded border border-neutral-400 px-2 py-0.5 hover:bg-neutral-200 dark:hover:bg-neutral-800"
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
