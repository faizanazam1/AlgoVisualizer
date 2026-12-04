// The graph View (DESIGN.md sections 7 and 10; ticket 52): one circle per vertex, on the place it has in the layout worked out
// over the whole Trace (D16), and straight arrows between the circles in SVG. A mutual pair is one line with no arrowheads.
// A weight sits on a pill at the middle of its edge (a self-loop's at its far point, ticket 68), moved clear of other pills,
// vertices and tags (ticket 67). Vertices that are not present at this Step are not drawn. The Labels of the
// Selected Frame are tags on the side of the vertex away from the circle's centre, off the edges (ticket 60).
import { useId } from 'react'
import type { GraphBody } from '../structures/cards'
import { GRAPH_VERTEX_SIZE, graphTagBoxes } from '../structures/graphLayout'
import { TAG_CLASS } from '../structures/tags'
import { TRANSITION_MS } from '../structures/layout'

const TRANSITION = `transform ${TRANSITION_MS}ms`
const HALF = GRAPH_VERTEX_SIZE / 2

// `highlight` is the node the pointer is on in a Chip elsewhere (ticket 17): its vertex is drawn with a thick outline.
export function GraphView({ body, highlight }: { body: GraphBody; highlight: number | null }) {
  const markerId = `arrow-${useId().replace(/:/g, '')}`
  const exploredMarkerId = `${markerId}-explored`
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
          <marker id={exploredMarkerId} viewBox="0 0 10 10" refX="10" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 0 0 L 10 5 L 0 10 z" style={{ fill: 'var(--color-accent)' }} />
          </marker>
        </defs>
        {body.edges.map((edge) => (
          <path
            key={edge.id}
            data-testid="graph-edge"
            data-edge={edge.id}
            data-mutual={edge.mutual ? 'true' : undefined}
            data-explored={edge.explored ? 'true' : undefined}
            d={edge.d}
            fill="none"
            stroke={edge.explored ? undefined : 'currentColor'}
            style={edge.explored ? { stroke: 'var(--color-accent)' } : undefined}
            strokeWidth={edge.explored ? 2.5 : 1.5}
            markerEnd={edge.mutual ? undefined : `url(#${edge.explored ? exploredMarkerId : markerId})`}
          />
        ))}
      </svg>
      {body.edges.map((edge) =>
        edge.weight === null || edge.pill === null ? null : (
          <span
            key={`weight-${edge.id}`}
            data-testid="graph-weight"
            className="absolute box-border flex items-center justify-center whitespace-nowrap rounded-md border border-line bg-panel font-mono text-[11px] leading-none text-neutral-300"
            style={{ left: edge.pill.x, top: edge.pill.y, width: edge.pill.width, height: edge.pill.height }}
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
          {graphTagBoxes(vertex, vertex.labels).map((box, i) => (
            <span
              key={vertex.labels[i]}
              data-testid="node-label"
              className={`absolute ${TAG_CLASS}`}
              style={{ left: box.x - (vertex.x - HALF), top: box.y - (vertex.y - HALF) }}
            >
              {vertex.labels[i]}
            </span>
          ))}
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
