// The graph View (DESIGN.md sections 7 and 10; ticket 52): one circle per vertex, on the place it has in the layout worked out
// over the whole Trace (D16), and straight arrows between the circles in SVG. A mutual pair is one line with no arrowheads.
// A weight sits at the middle of its edge. Vertices that are not present at this Step are not drawn. The Labels of the
// Selected Frame sit above the vertex they point at, as for trees (ticket 16).
import { useId } from 'react'
import type { GraphBody } from '../structures/cards'
import { GRAPH_VERTEX_SIZE } from '../structures/graphLayout'
import { TRANSITION_MS } from '../structures/layout'

const TRANSITION = `transform ${TRANSITION_MS}ms`
const HALF = GRAPH_VERTEX_SIZE / 2

// `highlight` is the node the pointer is on in a Chip elsewhere (ticket 17): its vertex is drawn with a thick outline.
export function GraphView({ body, highlight }: { body: GraphBody; highlight: number | null }) {
  const markerId = `arrow-${useId().replace(/:/g, '')}`
  return (
    <div data-testid="graph" className="relative" style={{ width: body.width, height: body.height }}>
      <svg
        aria-hidden="true"
        width={body.width}
        height={body.height}
        className="absolute left-0 top-0 overflow-visible text-neutral-600 dark:text-neutral-400"
      >
        <defs>
          <marker id={markerId} viewBox="0 0 10 10" refX="10" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor" />
          </marker>
        </defs>
        {body.edges.map((edge) => (
          <path
            key={edge.id}
            data-testid="graph-edge"
            data-edge={edge.id}
            data-mutual={edge.mutual ? 'true' : undefined}
            d={edge.d}
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            markerEnd={edge.mutual ? undefined : `url(#${markerId})`}
          />
        ))}
      </svg>
      {body.edges.map((edge) =>
        edge.weight === null ? null : (
          <span
            key={`weight-${edge.id}`}
            data-testid="graph-weight"
            className="absolute rounded bg-white px-1 font-mono text-xs text-neutral-700 dark:bg-neutral-900 dark:text-neutral-300"
            style={{ left: edge.lx, top: edge.ly, transform: 'translate(-50%, -50%)' }}
          >
            {edge.weight}
          </span>
        ),
      )}
      {body.vertices.map((vertex) => (
        <div
          key={vertex.id}
          data-testid="graph-vertex"
          data-vertex={vertex.id}
          data-labels={vertex.labels.join(',') || undefined}
          data-highlight={vertex.node !== null && vertex.node === highlight ? 'true' : undefined}
          className="absolute left-0 top-0"
          style={{
            width: GRAPH_VERTEX_SIZE,
            transform: `translate(${vertex.x - HALF}px, ${vertex.y - HALF}px)`,
            transition: TRANSITION,
          }}
        >
          {vertex.labels.length > 0 && (
            <span
              data-testid="node-label"
              className="absolute left-0 w-full truncate text-center text-xs font-semibold text-indigo-700 dark:text-indigo-300"
              style={{ bottom: GRAPH_VERTEX_SIZE + 2 }}
            >
              {vertex.labels.join(', ')}
            </span>
          )}
          <div
            className="flex items-center justify-center overflow-hidden rounded-full border border-neutral-600 bg-white px-1 font-mono text-xs dark:bg-neutral-900"
            style={{
              width: GRAPH_VERTEX_SIZE,
              height: GRAPH_VERTEX_SIZE,
              outline: vertex.node !== null && vertex.node === highlight ? '3px solid #4f46e5' : undefined,
              outlineOffset: 2,
            }}
            title={vertex.text}
            aria-label={vertex.text}
          >
            <span className="truncate">{vertex.text}</span>
          </div>
        </div>
      ))}
    </div>
  )
}
