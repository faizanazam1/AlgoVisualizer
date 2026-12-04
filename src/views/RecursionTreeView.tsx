// The recursion tree panel (DESIGN.md sections 7 and 10; D61, D62; ticket 18). Drawn from the Scene only: a call on the
// active path selects its Frame when clicked; a closed call's "+N" opens its calls, and an open one's "−" closes them.
import type { Dispatch } from 'react'
import type { Action } from '../app/store'
import { CALL_HEIGHT, CALL_WIDTH, type CallNodeScene, type RecursionTreeScene } from '../structures/recursionTree'

const TONE: Record<CallNodeScene['status'], string> = {
  active: 'border-2 border-blue-600 bg-blue-50 dark:bg-blue-950',
  returned: 'border-neutral-400 bg-white dark:bg-neutral-900',
  // Dashed, and its status line says so: not colour alone.
  raised: 'border-dashed border-red-600 bg-white dark:bg-neutral-900',
}

function statusLine(node: CallNodeScene): string {
  if (node.result !== null) return node.result
  return node.status === 'active' ? 'running' : 'raised'
}

function CallNodeView({ node, dispatch }: { node: CallNodeScene; dispatch: Dispatch<Action> }) {
  return (
    <div
      data-testid="call-node"
      data-id={node.id}
      data-status={node.status}
      data-on-path={node.onPath ? 'true' : undefined}
      data-selected={node.selected ? 'true' : undefined}
      className="absolute"
      style={{ left: node.x, top: node.y, width: CALL_WIDTH, height: CALL_HEIGHT }}
    >
      <button
        type="button"
        data-testid="call-box"
        disabled={!node.onPath}
        title={`${node.text}${node.result === null ? '' : ` ${node.result}`}`}
        aria-label={node.onPath ? `Select ${node.text}` : node.text}
        aria-pressed={node.onPath ? node.selected : undefined}
        onClick={() => dispatch({ type: 'frameSelected', id: node.id })}
        className={`flex h-full w-full flex-col justify-center overflow-hidden rounded px-2 text-left font-mono text-xs disabled:cursor-default ${TONE[node.status]} ${node.selected ? 'ring-2 ring-indigo-500' : ''}`}
      >
        <span className="truncate">{node.selected ? `▸ ${node.text}` : node.text}</span>
        <span className="truncate text-neutral-600 dark:text-neutral-400">{statusLine(node)}</span>
      </button>
      {node.open !== null && (
        <button
          type="button"
          data-testid="call-toggle"
          data-open={node.open ? 'true' : 'false'}
          aria-label={node.open ? `Hide the calls below ${node.text}` : `Show the ${node.hidden} calls below ${node.text}`}
          onClick={() => dispatch({ type: 'callToggled', id: node.id })}
          className="absolute -bottom-3 right-1 rounded border border-neutral-400 bg-white px-1 font-mono text-[11px] hover:bg-neutral-200 dark:bg-neutral-900 dark:hover:bg-neutral-800"
        >
          {node.open ? '−' : `+${node.hidden} calls`}
        </button>
      )}
    </div>
  )
}

// The calls up to the current Step, drawn as a tree with the active path highlighted (ticket 18).
export function RecursionTreeView({ tree, dispatch }: { tree: RecursionTreeScene; dispatch: Dispatch<Action> }) {
  if (tree.calls === 0) return <p className="text-sm text-neutral-500">No calls yet.</p>
  const byId = new Map(tree.nodes.map((node) => [node.id, node]))
  return (
    <div data-testid="recursion-tree" className="relative" style={{ width: tree.width, height: tree.height }}>
      <svg width={tree.width} height={tree.height} aria-hidden="true" className="pointer-events-none absolute inset-0 text-neutral-400">
        {tree.edges.map((edge) => {
          const from = byId.get(edge.from)!
          const to = byId.get(edge.to)!
          const x1 = from.x + CALL_WIDTH / 2
          const y1 = from.y + CALL_HEIGHT
          const x2 = to.x + CALL_WIDTH / 2
          const y2 = to.y
          const mid = (y1 + y2) / 2
          return (
            <path
              key={`${edge.from}-${edge.to}`}
              data-testid="call-edge"
              d={`M${x1} ${y1} C${x1} ${mid} ${x2} ${mid} ${x2} ${y2}`}
              fill="none"
              stroke="currentColor"
              strokeWidth={1}
            />
          )
        })}
      </svg>
      {tree.nodes.map((node) => (
        <CallNodeView key={node.id} node={node} dispatch={dispatch} />
      ))}
    </div>
  )
}

// The panel under the canvas: the calls so far, scrolled inside its box when the tree is wider or taller than it.
export function RecursionTreePanel({ tree, dispatch }: { tree: RecursionTreeScene; dispatch: Dispatch<Action> }) {
  return (
    <section aria-label="Recursion tree" data-no-swipe className="min-w-0 rounded border border-neutral-300 p-3 dark:border-neutral-700">
      <h2 className="mb-1 text-xs font-semibold uppercase tracking-wide text-neutral-500">
        Recursion tree{tree.calls > 0 ? ` (${tree.calls.toLocaleString('en-US')} calls so far)` : ''}
      </h2>
      <div className="max-h-[32rem] overflow-auto">
        <RecursionTreeView tree={tree} dispatch={dispatch} />
      </div>
    </section>
  )
}
