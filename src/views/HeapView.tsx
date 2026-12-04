// The heap View (DESIGN.md sections 6, 7 and 10; ticket 19): the list drawn as an array, and under it the same items as a
// binary tree that mirrors it (item i's children at 2i+1 and 2i+2). Hovering a cell highlights its tree node, and hovering
// a node highlights its cell. The link is local to the heap; a Chip in a cell or node still reports to the canvas (ticket 17).
import { useState } from 'react'
import type { ArrayRow, HeapBody } from '../structures/cards'
import { HEAP_GAP, HEAP_NODE_HEIGHT, HEAP_NODE_WIDTH, heapEdgePath, type HeapTreeScene } from '../structures/heap'
import { ROW_GAP } from '../structures/layout'
import { ArrayRowView } from './ArrayView'
import { ChipView } from './ChipView'
import { useMotion } from './useMotion'

export function HeapView({ body }: { body: HeapBody }) {
  return (
    <div className="flex flex-col" style={{ gap: ROW_GAP }}>
      {body.rows.map((row, r) => (
        <HeapRowView key={row.id} row={row} tree={body.trees[r]} />
      ))}
    </div>
  )
}

function HeapRowView({ row, tree }: { row: ArrayRow; tree: HeapTreeScene }) {
  const [hovered, setHovered] = useState<number | null>(null)
  // A push or a pop reshapes the tree: nodes slide to their new places and edges are redrawn from them each frame (ticket 61).
  const at = useMotion(new Map(tree.nodes.map((node) => [node.index, { x: node.x, y: node.y }])))
  return (
    <div data-testid="heap" data-id={row.id} className="flex flex-col" style={{ gap: HEAP_GAP }}>
      <ArrayRowView row={row} hovered={hovered} onHover={setHovered} />
      <div data-testid="heap-tree" className="relative" style={{ width: tree.width, height: tree.height }}>
        <svg aria-hidden="true" width={tree.width} height={tree.height} className="absolute left-0 top-0 overflow-visible text-neutral-600 dark:text-neutral-400">
          {tree.edges.map((edge) => (
            <path
              key={`${edge.from}-${edge.to}`}
              data-testid="heap-edge"
              className="algoviz-scripted"
              d={heapEdgePath(at.get(edge.from)!, at.get(edge.to)!)}
              fill="none"
              stroke="currentColor"
              strokeWidth={1.5}
            />
          ))}
        </svg>
        {tree.nodes.map((node) => (
          <div
            key={node.index}
            data-testid="heap-node"
            data-index={node.index}
            data-hover={hovered === node.index ? 'true' : undefined}
            title={node.text}
            role="button"
            aria-label={`Heap item ${node.index}: ${node.text}`}
            tabIndex={0}
            onMouseEnter={() => setHovered(node.index)}
            onMouseLeave={() => setHovered(null)}
            onFocus={() => setHovered(node.index)}
            onBlur={() => setHovered(null)}
            className="algoviz-scripted absolute left-0 top-0 flex items-center justify-center overflow-hidden rounded-md border border-neutral-600 bg-white px-1 font-mono text-sm dark:bg-neutral-900"
            style={{
              width: HEAP_NODE_WIDTH,
              height: HEAP_NODE_HEIGHT,
              transform: `translate(${at.get(node.index)!.x}px, ${at.get(node.index)!.y}px)`,
              outline: hovered === node.index ? '3px solid #2563eb' : undefined,
              outlineOffset: 2,
            }}
          >
            {node.chipId !== null ? (
              <ChipView id={node.chipId} text={node.text} />
            ) : (
              <span className="truncate">{node.text}</span>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
