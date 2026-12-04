// The recursion tree panel (DESIGN.md sections 7 and 10; D61, D62; ticket 18). Drawn from the Scene only: a call on the
// active path selects its Frame when clicked; a closed call's "+N" opens its calls, and an open one's "−" closes them. When the
// tree grows or a call opens, the calls slide to their new places and the lines between them are redrawn each frame from
// the same in-between places (useMotion, ticket 61).
import type { Dispatch } from 'react'
import type { Action } from '../app/store'
import type { Point } from '../structures/motion'
import { CALL_HEIGHT, CALL_WIDTH, type CallNodeScene, type RecursionTreeScene } from '../structures/recursionTree'
import { useMotion } from './useMotion'

const TONE: Record<CallNodeScene['status'], string> = {
  active: 'border-2 border-sky-400/80 bg-sky-500/10 text-sky-50',
  returned: 'border border-emerald-500/40 bg-emerald-500/[0.07] text-neutral-100',
  // Dashed, and its status line says so: not colour alone.
  raised: 'border border-dashed border-red-500 bg-red-500/10 text-neutral-100',
}

const STATUS_TEXT: Record<CallNodeScene['status'], string> = {
  active: 'text-sky-300',
  returned: 'text-emerald-300',
  raised: 'text-red-300',
}

function statusLine(node: CallNodeScene): string {
  if (node.result !== null) return node.result
  return node.status === 'active' ? 'running' : 'raised'
}

function CallNodeView({ node, at, dispatch }: { node: CallNodeScene; at: Point; dispatch: Dispatch<Action> }) {
  return (
    <div
      data-testid="call-node"
      data-id={node.id}
      data-status={node.status}
      data-on-path={node.onPath ? 'true' : undefined}
      data-selected={node.selected ? 'true' : undefined}
      className="absolute"
      style={{ left: at.x, top: at.y, width: CALL_WIDTH, height: CALL_HEIGHT }}
    >
      <button
        type="button"
        data-testid="call-box"
        disabled={!node.onPath}
        title={`${node.text}${node.result === null ? '' : ` ${node.result}`}`}
        aria-label={node.onPath ? `Select ${node.text}` : node.text}
        aria-pressed={node.onPath ? node.selected : undefined}
        onClick={() => dispatch({ type: 'frameSelected', id: node.id })}
        className={`flex h-full w-full flex-col justify-center overflow-hidden rounded-lg px-2.5 text-left font-mono text-xs transition-colors enabled:hover:brightness-125 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-default ${TONE[node.status]} ${node.selected ? 'ring-2 ring-accent ring-offset-2 ring-offset-sunken' : ''}`}
      >
        <span className="truncate">{node.selected ? `▸ ${node.text}` : node.text}</span>
        <span className={`truncate font-sans text-[11px] ${STATUS_TEXT[node.status]}`}>{statusLine(node)}</span>
      </button>
      {node.open !== null && (
        <button
          type="button"
          data-testid="call-toggle"
          data-open={node.open ? 'true' : 'false'}
          aria-label={node.open ? `Hide the calls below ${node.text}` : `Show the ${node.hidden} calls below ${node.text}`}
          onClick={() => dispatch({ type: 'callToggled', id: node.id })}
          className="absolute -bottom-3 right-1.5 rounded-md border border-line bg-raised px-1.5 font-mono text-[11px] text-neutral-300 hover:border-neutral-500 hover:text-neutral-50"
        >
          {node.open ? '−' : `+${node.hidden} calls`}
        </button>
      )}
    </div>
  )
}

// The calls up to the current Step, drawn as a tree with the active path highlighted (ticket 18).
export function RecursionTreeView({ tree, dispatch }: { tree: RecursionTreeScene; dispatch: Dispatch<Action> }) {
  const at = useMotion(new Map(tree.nodes.map((node) => [node.id, { x: node.x, y: node.y }])))
  if (tree.calls === 0) return <p className="px-1 py-2 text-sm text-neutral-500">No calls yet.</p>
  return (
    <div data-testid="recursion-tree" className="relative" style={{ width: tree.width, height: tree.height }}>
      <svg width={tree.width} height={tree.height} aria-hidden="true" className="pointer-events-none absolute inset-0 text-neutral-600">
        {tree.edges.map((edge) => {
          const from = at.get(edge.from)!
          const to = at.get(edge.to)!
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
              strokeWidth={1.5}
            />
          )
        })}
      </svg>
      {tree.nodes.map((node) => (
        <CallNodeView key={node.id} node={node} at={at.get(node.id)!} dispatch={dispatch} />
      ))}
    </div>
  )
}

// The panel under the canvas: the calls so far, scrolled inside its box when the tree is wider or taller than it.
export function RecursionTreePanel({ tree, dispatch }: { tree: RecursionTreeScene; dispatch: Dispatch<Action> }) {
  return (
    <section aria-label="Recursion tree" data-no-swipe className="min-w-0 overflow-hidden rounded-2xl border border-line bg-panel">
      <h2 className="flex h-10 items-center gap-2.5 border-b border-line-soft px-4">
        <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-neutral-400">Recursion tree</span>
        {tree.calls > 0 && <span className="text-xs text-neutral-500">{`${tree.calls.toLocaleString('en-US')} ${tree.calls === 1 ? 'call' : 'calls'} so far`}</span>}
      </h2>
      <div className="algoviz-dots max-h-[32rem] overflow-auto px-4 py-4">
        <div className="mx-auto w-fit">
          <RecursionTreeView tree={tree} dispatch={dispatch} />
        </div>
      </div>
    </section>
  )
}
