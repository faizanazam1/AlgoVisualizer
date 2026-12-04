// Detection: ranked Candidates per Structure (DESIGN.md section 6, D9, D34; ticket 11).
//
// A detector proposes one View and says, for the members of a Structure at one Step, whether that View fits.
// A Candidate is offered only if its detector holds at every Step of the Structure's lifetime (D25), so the
// View never changes while the user scrubs. Candidates are ranked by tier, then by the order below.
//
// The D34 priority order is `# viz:` comment > static usage > runtime shape > name hints > default > fallback.
// Only the `magic` tier (a `# viz:` comment naming a variable the Structure is bound to) and the `default`
// (array) and `fallback` (raw value) tiers are implemented; the others are added with their Views.
import type { HeapObj } from '../trace/types'

export type ViewId = 'array' | 'raw'

export type Tier = 'magic' | 'static' | 'runtime' | 'name' | 'default' | 'fallback'

const TIER_ORDER: readonly Tier[] = ['magic', 'static', 'runtime', 'name', 'default', 'fallback']

export const VIEW_LABEL: Readonly<Record<ViewId, string>> = {
  array: 'Array',
  raw: 'Raw value',
}

export interface Candidate {
  readonly view: ViewId
  readonly tier: Tier
}

export interface Detector {
  readonly view: ViewId
  readonly tier: Tier
  // Whether this View fits the members present at one Step (the Structure's Heap objects, ascending by id).
  holds(members: readonly HeapObj[]): boolean
}

// Order matters: it is the tie-break after the tier.
export const DETECTORS: readonly Detector[] = [
  // A list of lists is an array of lists here; the grid View takes over those once it exists.
  { view: 'array', tier: 'default', holds: (members) => members.length > 0 && members.every((m) => m.t === 'list') },
  { view: 'raw', tier: 'fallback', holds: () => true },
]

// The View a `# viz: <var> as <view>` comment names, if it is one this app has (the author's words, DESIGN.md section 4).
export function viewNamed(text: string): ViewId | null {
  const words = text.trim().toLowerCase().replace(/\s+/g, ' ')
  if (words === 'array') return 'array'
  if (words === 'raw' || words === 'raw value') return 'raw'
  return null
}

// Ranks the Candidates that hold at every Step: `valid[i]` says whether DETECTORS[i] held throughout the lifetime.
// `magicViews` are the Views a `# viz:` comment asks for on this Structure's variables.
export function rankCandidates(valid: readonly boolean[], magicViews: ReadonlySet<ViewId>): Candidate[] {
  const ranked: { candidate: Candidate; order: number }[] = []
  DETECTORS.forEach((detector, order) => {
    if (!valid[order]) return
    const tier = magicViews.has(detector.view) ? 'magic' : detector.tier
    ranked.push({ candidate: { view: detector.view, tier }, order })
  })
  ranked.sort((a, b) => TIER_ORDER.indexOf(a.candidate.tier) - TIER_ORDER.indexOf(b.candidate.tier) || a.order - b.order)
  return ranked.map((r) => r.candidate)
}
