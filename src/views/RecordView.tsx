// The record View: one table per instance, its attributes as rows (DESIGN.md sections 7 and 10; ticket 16). A value that is a
// container is drawn inline as a mini View (InlineView). Sizes are fixed per row (structures/record.ts), so a Card does not
// change size while the user scrubs.
import type { RecordBody } from '../structures/cards'
import { RECORD_GAP, RECORD_ROW_HEIGHT, RECORD_WIDTH } from '../structures/record'
import { InlineView } from './InlineView'

// `highlight` is the node the pointer is on in a Chip elsewhere (ticket 17): its table gets a thick outline.
export function RecordView({ body, highlight }: { body: RecordBody; highlight: number | null }) {
  return (
    <div className="flex flex-col" style={{ gap: RECORD_GAP, width: RECORD_WIDTH }}>
      {body.tables.map((table) => (
        <table
          key={table.id}
          data-testid="record"
          data-id={table.id}
          data-highlight={table.id === highlight ? 'true' : undefined}
          className="w-full table-fixed border-collapse text-sm"
          style={table.id === highlight ? { outline: '3px solid #4f46e5', outlineOffset: 2 } : undefined}
        >
          <caption className="sr-only">{table.cls}</caption>
          <thead>
            <tr style={{ height: RECORD_ROW_HEIGHT }} className="border-b border-neutral-400 text-left dark:border-neutral-600">
              <th colSpan={2} className="px-1 font-semibold">
                {table.cls}
              </th>
            </tr>
          </thead>
          <tbody>
            {table.rows.length === 0 && (
              <tr style={{ height: RECORD_ROW_HEIGHT }}>
                <td colSpan={2} className="px-1 text-neutral-500">
                  no attributes
                </td>
              </tr>
            )}
            {table.rows.map((row) => (
              <tr key={row.name} data-testid="record-row" data-name={row.name} style={{ height: RECORD_ROW_HEIGHT }}>
                <th scope="row" className="w-28 truncate px-1 text-left font-mono font-normal text-neutral-700 dark:text-neutral-300">
                  {row.name}
                </th>
                <td className="overflow-x-auto px-1">
                  <InlineView value={row.value} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ))}
    </div>
  )
}
