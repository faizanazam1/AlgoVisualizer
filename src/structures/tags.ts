// Label tags (ticket 60, D83): each variable name a View draws on a node, a vertex or a cell is its own rounded tag, never
// cut off, and several names on one place stack. Pure numbers in CSS pixels; the Views draw tags with the same metrics
// (`TAG_CLASS`), so the layouts can reserve room for them and keep them off nodes and lines.

// A tag is one line of 11 px JetBrains Mono (0.6 em a character) with 4 px padding and a 1 px border on each side.
export const TAG_HEIGHT = 16
export const TAG_GAP = 2
const TAG_CHAR_WIDTH = 6.6
const TAG_PAD_X = 5

// The Tailwind classes of a tag, shared by every View so the drawn size matches tagWidth and TAG_HEIGHT.
export const TAG_CLASS =
  'block whitespace-nowrap rounded-md border border-indigo-400/60 bg-indigo-950 px-1 font-mono text-[11px] leading-[14px] font-semibold text-indigo-200'

// The width of the tag that shows `text`.
export function tagWidth(text: string): number {
  return Math.ceil(Array.from(text).length * TAG_CHAR_WIDTH) + 2 * TAG_PAD_X
}

// The height of a stack of `count` tags.
export function stackHeight(count: number): number {
  return count <= 0 ? 0 : count * TAG_HEIGHT + (count - 1) * TAG_GAP
}

// The room a Structure's tags need over the whole Trace (D26: Cards never resize while scrubbing): the most tags on one
// node at any Step, in any Frame that could be selected, and the widest tag among them.
export interface LabelRoom {
  readonly count: number
  readonly width: number
}

export const NO_ROOM: LabelRoom = { count: 0, width: 0 }

// The larger of two rooms in each dimension.
export function maxRoom(a: LabelRoom, b: LabelRoom): LabelRoom {
  return { count: Math.max(a.count, b.count), width: Math.max(a.width, b.width) }
}

// The room the tags in `names` take on one node.
export function roomOf(names: readonly string[]): LabelRoom {
  return { count: names.length, width: Math.max(0, ...names.map(tagWidth)) }
}

// A rectangle in a drawing's pixel space: where a tag (or a node, or an edge label) is drawn.
export interface Box {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}
