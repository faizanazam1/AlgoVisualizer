// The linked-list View: one box per node, chains as rows, and arrows drawn in SVG over the nodes (DESIGN.md sections 7
// and 10; ticket 15). A `next` arrow is solid, a `prev` arrow dashed, and the extra arrows (`random` and other links)
// dashed and bowed further, so the kinds differ by line style, not only colour. Nodes are keyed by Heap object id and
// slide to their new place (useMotion), and every arrow is redrawn each frame from the same in-between places, so it stays
// on its nodes (ticket 61); the Labels of the Selected Frame are tags stacked above the node they point at, moving with it,
// and curved arrows keep to the lanes between columns and the room above the tags (ticket 60). A list handle (a wrapper
// object holding the chain) is not a node: its caption shows above the chain, and its attributes are tags (ticket 77).
import type { LinkedBody } from '../structures/cards'
import type { LinkKind } from '../structures/linkedList'
import { linkedEdgePath, linkedTagBoxes, NODE_HEIGHT, NODE_WIDTH } from '../structures/linkedList'
import { TAG_CLASS } from '../structures/tags'
import { useMotion } from './useMotion'

const EDGE_STYLE: Readonly<Record<LinkKind, { stroke: string; dash?: string }>> = {
  next: { stroke: 'currentColor' },
  prev: { stroke: '#2563eb', dash: '5 3' },
  random: { stroke: '#7c3aed', dash: '2 3' },
  other: { stroke: '#7c3aed', dash: '2 3' },
}

// `highlight` is the node the pointer is on in a Chip elsewhere (ticket 17): it is drawn with a thick outline.
export function LinkedListView({ body, highlight }: { body: LinkedBody; highlight: number | null }) {
  const at = useMotion(new Map(body.nodes.map((node) => [node.id, { x: node.x, y: node.y }])))
  return (
    <div
      data-testid="linked-list"
      data-doubly={body.doubly ? 'true' : undefined}
      className="relative"
      style={{ width: body.width, height: body.height }}
    >
      <svg aria-hidden="true" width={body.width} height={body.height} className="absolute left-0 top-0 overflow-visible text-neutral-600 dark:text-neutral-400">
        <defs>
          <marker id="linked-arrowhead" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
            <path d="M0,0 L8,4 L0,8 z" fill="currentColor" />
          </marker>
        </defs>
        {body.edges.map((edge) => (
          <path
            key={`${edge.from}-${edge.to}-${edge.kind}`}
            data-testid="link-edge"
            className="algoviz-scripted"
            data-kind={edge.kind}
            d={linkedEdgePath(edge, at.get(edge.from)!, at.get(edge.to)!, body.room)}
            fill="none"
            stroke={EDGE_STYLE[edge.kind].stroke}
            strokeWidth={1.5}
            strokeLinejoin="round"
            strokeDasharray={EDGE_STYLE[edge.kind].dash}
            markerEnd="url(#linked-arrowhead)"
          />
        ))}
      </svg>
      {body.nodes.map((node) => (
        <div
          key={node.id}
          data-testid="node"
          data-id={node.id}
          data-labels={node.labels.join(',') || undefined}
          data-highlight={node.id === highlight ? 'true' : undefined}
          className="algoviz-scripted absolute left-0 top-0"
          style={{ width: NODE_WIDTH, transform: `translate(${at.get(node.id)!.x}px, ${at.get(node.id)!.y}px)` }}
        >
          {linkedTagBoxes(node, node.labels).map((box, i) => (
            <span
              key={node.labels[i]}
              data-testid="node-label"
              className={`absolute ${TAG_CLASS}`}
              style={{ left: box.x - node.x, top: box.y - node.y }}
            >
              {node.labels[i]}
            </span>
          ))}
          <div
            className="flex items-center justify-center overflow-hidden rounded-md border border-neutral-600 bg-white px-1 font-mono text-sm dark:bg-neutral-900"
            style={{ width: NODE_WIDTH, height: NODE_HEIGHT, outline: node.id === highlight ? '3px solid #4f46e5' : undefined, outlineOffset: 2 }}
            title={node.text}
          >
            <span className="truncate">{node.text}</span>
          </div>
        </div>
      ))}
      {body.caption !== null && (
        <span data-testid="linked-caption" className="absolute left-0 top-0 whitespace-nowrap text-xs leading-4 text-neutral-600 dark:text-neutral-400">
          {body.caption}
        </span>
      )}
    </div>
  )
}
