// The gallery menu (DESIGN.md section 14; ticket 27). A native select: keyboard and screen-reader friendly. The
// confirmation for unsaved edits is asked here, before the app is asked to load an example.
import { ChevronDown } from 'lucide-react'
import type { Scene } from '../app/scene'
import { SELECT } from './buttons'

export const DISCARD_MESSAGE = 'Replace your code with this example? Your edits will be lost.'

export function GalleryMenu({ gallery, onPick }: { gallery: Scene['gallery']; onPick: (id: string) => void }) {
  return (
    <span className="relative flex min-w-0 flex-1 items-center sm:max-w-sm">
    <select
      data-testid="gallery"
      aria-label="Load an example program"
      value=""
      disabled={!gallery.enabled}
      onChange={(event) => {
        const id = event.target.value
        if (!id) return
        if (gallery.dirty && !window.confirm(DISCARD_MESSAGE)) return
        onPick(id)
      }}
      className={`${SELECT} h-10 w-full min-w-0 truncate pl-3 pr-9 md:h-9`}
    >
      <option value="">Examples…</option>
      {gallery.options.map((option) => (
        <option key={option.id} value={option.id}>
          {option.label}
        </option>
      ))}
    </select>
      <ChevronDown aria-hidden="true" size={16} className="pointer-events-none absolute right-3 text-neutral-400" />
    </span>
  )
}
