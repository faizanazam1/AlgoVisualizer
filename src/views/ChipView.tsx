// A Chip: a node drawn inside another Card (DESIGN.md sections 5 and 10; ticket 17). It shows the node's value, and while
// it is hovered or focused the node is highlighted on its own Card (the Card's `highlight`, see chipHover.ts). The state
// is a colour and a thick outline, and the Chip is a focusable element, so the link does not rely on colour alone.
import { useContext } from 'react'
import { ChipHoverContext } from './chipHover'

export function ChipView({ id, text }: { id: number; text: string }) {
  const hover = useContext(ChipHoverContext)
  return (
    <span
      data-testid="chip"
      data-node={id}
      tabIndex={0}
      title={`Node ${text}: highlights it on its own Card`}
      onMouseEnter={() => hover(id)}
      onMouseLeave={() => hover(null)}
      onFocus={() => hover(id)}
      onBlur={() => hover(null)}
      className="inline-flex shrink-0 items-center rounded-md border border-indigo-500 bg-indigo-50 px-1 font-mono text-xs text-indigo-900 focus:outline-2 focus:outline-indigo-600 dark:border-indigo-400 dark:bg-indigo-950 dark:text-indigo-100"
    >
      {text}
    </span>
  )
}
