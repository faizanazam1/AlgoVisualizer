// The graph View (DESIGN.md sections 7 and 10; ticket 52): one circle per vertex, on the place it has in the layout worked out
// over the whole Trace (D16), and straight arrows between the circles in SVG. A mutual pair is one line with no arrowheads.
// A weight sits on a pill at the middle of its edge (a self-loop's at its far point, ticket 68), moved clear of other pills,
// vertices and tags (ticket 67). Vertices that are not present at this Step are not drawn. The Labels of the
// Selected Frame are tags on the side of the vertex away from the circle's centre, off the edges (ticket 60).
// A visited vertex (a set or dict of the graph's vertices, ticket 64) has the grid's visited fill; a queued one the grid's dotted queued border as a ring
// 3 px outside its circle. Both are marks beside the colour (D18).
import { useId } from 'react'
import type { GraphBody } from '../structures/cards'
import { GRAPH_VERTEX_SIZE, graphTagBoxes } from '../structures/graphLayout'
import { TAG_CLASS } from '../structures/tags'
import { TRANSITION_MS } from '../structures/layout'
import { READ_OUTLINE, WRITE_OUTLINE } from './ArrayView'
import { QUEUED_BORDER, VISITED_FILL } from './GridView'

const TRANSITION = `transform ${TRANSITION_MS}ms`
const HALF = GRAPH_VERTEX_SIZE / 2
// The stroke of a written edge and vertex: the red of WRITE_OUTLINE (ticket 65). A written edge is also 2 px wide, so the
// write is not colour alone (D18).
const WRITE_COLOR = '#dc2626'
const WRITE_WIDTH = 2
const NORMAL_WIDTH = 1.5
// The queued ring: 2 px thick, its inner edge 3 px outside the circle (ticket 64), dotted like the grid's queued cells and the legend's sample.
const QUEUED_RING = QUEUED_BORDER
const QUEUED_RING_OUTSET = 5

// `highlight` is the node the pointer is on in a Chip elsewhere (ticket 17): its vertex is drawn with a thick outline.
export function GraphView({ body, highlight }: { body: GraphBody; highlight: number | null }) {
  const markerId = `arrow-${useId().replace(/:/g, '')}`
  const writeMarkerId = `${markerId}-write`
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
          <marker id={writeMarkerId} viewBox="0 0 10 10" refX="10" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 0 0 L 10 5 L 0 10 z" fill={WRITE_COLOR} />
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
            data-changed={edge.written ? 'write' : undefined}
            data-explored={edge.explored ? 'true' : undefined}
            d={edge.d}
            fill="none"
            // The explored edge (ticket 66) takes the accent over the write colour (ticket 65): it is where the loop is now.
            stroke={edge.explored ? undefined : edge.written ? WRITE_COLOR : 'currentColor'}
            style={edge.explored ? { stroke: 'var(--color-accent)' } : undefined}
            strokeWidth={edge.explored ? 2.5 : edge.written ? WRITE_WIDTH : NORMAL_WIDTH}
            markerEnd={edge.mutual ? undefined : `url(#${edge.explored ? exploredMarkerId : edge.written ? writeMarkerId : markerId})`}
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
          data-changed={vertex.written ? 'write' : undefined}
          data-read={vertex.read ? 'true' : undefined}
          data-visited={vertex.visited ? 'true' : undefined}
          data-queued={vertex.queued ? 'true' : undefined}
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
          {vertex.queued && (
            <span
              data-testid="graph-queued-ring"
              aria-hidden="true"
              className="absolute rounded-full"
              style={{
                left: -QUEUED_RING_OUTSET,
                top: -QUEUED_RING_OUTSET,
                width: GRAPH_VERTEX_SIZE + 2 * QUEUED_RING_OUTSET,
                height: GRAPH_VERTEX_SIZE + 2 * QUEUED_RING_OUTSET,
                border: QUEUED_RING,
                boxSizing: 'border-box',
              }}
            />
          )}
          <div
            className="flex items-center justify-center overflow-hidden rounded-full border border-neutral-600 bg-white px-1 font-mono text-xs dark:bg-neutral-900"
            style={{
              width: GRAPH_VERTEX_SIZE,
              height: GRAPH_VERTEX_SIZE,
              // The write and read outlines are the array cells' (ticket 65); the pointer's highlight (ticket 17) shows when neither.
              borderColor: vertex.written ? WRITE_COLOR : undefined,
              outline: vertex.written
                ? WRITE_OUTLINE
                : vertex.read
                  ? READ_OUTLINE
                  : vertex.node !== null && vertex.node === highlight
                    ? '3px solid #4f46e5'
                    : undefined,
              outlineOffset: 2,
              backgroundImage: vertex.visited ? VISITED_FILL : undefined,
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
