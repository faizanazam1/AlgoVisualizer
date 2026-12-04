// The binary, n-ary and trie Views: one box per node, with edges drawn in SVG between them (DESIGN.md sections 7 and 10;
// ticket 16). Nodes are keyed by Heap object id and slide to their new place (useMotion); every edge, and a trie edge's key,
// is redrawn each frame from the same in-between places, so it stays on its nodes (ticket 61). A trie's edges carry their key
// as a label. A node's `parent` is not drawn; it shows on hover (the node's title). The Labels of the Selected Frame are tags
// stacked beside the node they point at, off every edge (ticket 60).
import { useState } from 'react'
import type { TreeBody } from '../structures/cards'
import { EDGE_LABEL_HEIGHT, TREE_NODE_HEIGHT, TREE_NODE_WIDTH, treeEdgeOf, treeTagBoxes } from '../structures/tree'
import { TAG_CLASS } from '../structures/tags'
import { useMotion } from './useMotion'

// `highlight` is the node the pointer is on in a Chip elsewhere (ticket 17): it is drawn with a thick outline.
export function TreeView({ body, highlight }: { body: TreeBody; highlight: number | null }) {
  // The node a tap or the keyboard has reached: its `parent` shows as text, since a tap has no hover (ticket 28).
  const [focused, setFocused] = useState<number | null>(null)
  const focusedNode = body.nodes.find((node) => node.id === focused) ?? null
  const at = useMotion(new Map(body.nodes.map((node) => [node.id, { x: node.x, y: node.y }])))
  const edges = body.edges.map((edge) => ({ ...edge, ...treeEdgeOf(at.get(edge.from)!, at.get(edge.to)!, body.strip) }))
  return (
    <div
      data-testid="tree"
      data-shape={body.shape}
      className="relative"
      style={{ width: body.width, height: body.height }}
    >
      <svg aria-hidden="true" width={body.width} height={body.height} className="absolute left-0 top-0 overflow-visible text-neutral-600 dark:text-neutral-400">
        {edges.map((edge) => (
          <path
            key={`${edge.from}-${edge.to}`}
            data-testid="tree-edge"
            className="algoviz-scripted"
            data-label={edge.label ?? undefined}
            d={edge.d}
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            strokeLinejoin="round"
          />
        ))}
      </svg>
      {edges.map((edge) =>
        edge.label === null ? null : (
          <span
            key={`label-${edge.from}-${edge.to}`}
            data-testid="tree-edge-label"
            className="algoviz-scripted absolute whitespace-nowrap rounded border border-neutral-600 bg-neutral-900 px-1 font-mono text-[11px] leading-[14px] text-neutral-300"
            style={{ left: edge.lx, top: edge.ly, height: EDGE_LABEL_HEIGHT, transform: 'translate(-50%, -50%)' }}
          >
            {edge.label}
          </span>
        ),
      )}
      {body.nodes.map((node) => (
        <div
          key={node.id}
          data-testid="tree-node"
          data-id={node.id}
          data-labels={node.labels.join(',') || undefined}
          data-highlight={node.id === highlight ? 'true' : undefined}
          className="algoviz-scripted absolute left-0 top-0"
          style={{ width: TREE_NODE_WIDTH, transform: `translate(${at.get(node.id)!.x}px, ${at.get(node.id)!.y}px)` }}
        >
          {treeTagBoxes(node, node.labels).map((box, i) => (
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
            style={{ width: TREE_NODE_WIDTH, height: TREE_NODE_HEIGHT, outline: node.id === highlight ? '3px solid #4f46e5' : undefined, outlineOffset: 2 }}
            title={node.title}
            tabIndex={0}
            role="button"
            aria-label={node.title}
            onFocus={() => setFocused(node.id)}
            onBlur={() => setFocused(null)}
          >
            <span className="truncate">{node.text}</span>
          </div>
        </div>
      ))}
      {focusedNode !== null && (
        <p
          data-testid="tree-detail"
          className="absolute right-0 top-0 max-w-48 rounded-md border border-neutral-400 bg-white/95 px-2 py-1 text-xs dark:border-neutral-600 dark:bg-neutral-900/95"
        >
          {focusedNode.title}
        </p>
      )}
      {body.caption !== null && (
        <span data-testid="tree-caption" className="absolute left-0 top-0 whitespace-nowrap text-xs leading-4 text-neutral-600 dark:text-neutral-400">
          {body.caption}
        </span>
      )}
    </div>
  )
}
