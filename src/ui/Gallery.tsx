// The gallery menu (DESIGN.md section 14; ticket 27). A native select: keyboard and screen-reader friendly. The
// confirmation for unsaved edits is asked here, before the app is asked to load an example.
import type { Scene } from '../app/scene'

export const DISCARD_MESSAGE = 'Replace your code with this example? Your edits will be lost.'

export function GalleryMenu({ gallery, onPick }: { gallery: Scene['gallery']; onPick: (id: string) => void }) {
  return (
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
      className="min-h-10 min-w-0 max-w-full rounded border border-neutral-400 bg-white px-2 py-1.5 text-sm disabled:cursor-not-allowed disabled:opacity-50 md:min-h-0 dark:border-neutral-600 dark:bg-neutral-900"
    >
      <option value="">Examples…</option>
      {gallery.options.map((option) => (
        <option key={option.id} value={option.id}>
          {option.label}
        </option>
      ))}
    </select>
  )
}
