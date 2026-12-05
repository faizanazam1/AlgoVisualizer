// Shared class names for the app's buttons and selects (ticket 58). Plain strings, so every control gets the same look
// and focus ring without a component library.

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'

// A bordered button on a raised surface: Share, Hide code, the hidden-Card list.
export const BUTTON = `inline-flex items-center justify-center gap-2 rounded-lg border border-line bg-raised px-3 text-sm font-medium text-neutral-200 transition-colors hover:border-neutral-600 hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40 ${FOCUS}`

// The one primary action: Run.
export const PRIMARY = `inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-4 text-sm font-semibold text-accent-ink shadow-[0_0_0_1px_rgb(2_119_182/0.5),0_6px_20px_-6px_rgb(2_119_182/0.7)] transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-neutral-700 disabled:text-neutral-400 disabled:shadow-none ${FOCUS}`

// A square icon-only button with no border: the step buttons, Pin, Hide.
export const ICON = `inline-grid place-items-center rounded-md text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-neutral-100 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-neutral-400 ${FOCUS}`

// A native select styled like the buttons; the chevron is drawn by the wrapper.
export const SELECT = `appearance-none rounded-lg border border-line bg-raised text-sm text-neutral-100 transition-colors hover:border-neutral-600 disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS}`

// The small uppercase heading of a panel.
export const PANEL_HEADING = 'text-[11px] font-semibold uppercase tracking-[0.08em] text-neutral-400'

// A panel: the code, the call stack, Output, the step bar, the recursion tree.
export const PANEL = 'rounded-2xl border border-line bg-panel'
