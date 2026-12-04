// The hash map View: one table of key and value rows per dict, in the dict's insertion order (DESIGN.md sections 6
// and 7; D35; ticket 14). A value that is a container is drawn inline as a mini View (InlineView).
import type { HashMapBody } from '../structures/cards'
import { HASH_GAP, HASH_KEY_WIDTH, HASH_VALUE_WIDTH, ITEM_GAP, ITEM_HEIGHT } from '../structures/containers'
import { ROW_GAP } from '../structures/layout'
import { InlineView } from './InlineView'

export function HashMapView({ body }: { body: HashMapBody }) {
  return (
    <div className="flex flex-col" style={{ gap: ROW_GAP }}>
      {body.maps.map((map) => (
        <div
          key={map.id}
          data-testid="hash-map"
          data-id={map.id}
          className="flex flex-col"
          style={{ gap: ITEM_GAP, width: HASH_KEY_WIDTH + HASH_GAP + HASH_VALUE_WIDTH }}
        >
          {map.entries.length === 0 && (
            <div className="flex items-center justify-center rounded-md border border-dashed border-neutral-400 text-sm text-neutral-500" style={{ height: ITEM_HEIGHT }}>
              empty
            </div>
          )}
          {map.entries.map((entry, i) => (
            <div key={i} data-testid="hash-row" className="flex items-center" style={{ gap: HASH_GAP }}>
              <span
                data-testid="hash-key"
                className="flex items-center justify-center overflow-hidden rounded-md border border-neutral-400 bg-neutral-100 px-1 font-mono text-sm dark:border-neutral-600 dark:bg-neutral-800"
                style={{ width: HASH_KEY_WIDTH, height: ITEM_HEIGHT }}
              >
                <span className="truncate">{entry.key}</span>
              </span>
              <span
                data-testid="hash-value"
                className="flex items-center overflow-x-auto rounded-md border border-neutral-400 bg-white px-2 dark:border-neutral-600 dark:bg-neutral-900"
                style={{ width: HASH_VALUE_WIDTH, height: ITEM_HEIGHT }}
              >
                <InlineView value={entry.value} />
              </span>
            </div>
          ))}
          {map.more > 0 && <div className="text-xs text-neutral-500">…+{map.more} not shown</div>}
        </div>
      ))}
    </div>
  )
}
