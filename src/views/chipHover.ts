// The hover link between Chips and the nodes they stand for (DESIGN.md section 5; ticket 17). A Chip reports the Heap id
// it stands for when the pointer or keyboard focus reaches it, and null when it leaves. The canvas provides the setter,
// which stores the id, so the Card holding that node draws it highlighted. Outside a canvas the setter does nothing.
import { createContext } from 'react'

export const ChipHoverContext = createContext<(id: number | null) => void>(() => {})
