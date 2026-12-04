// Card preferences in the app state, keyed by identity key (D38; ticket 11): the chosen View, pinned and hidden.
// They live in the reducer state, not in React, so they survive Step changes and re-runs that keep the key (D42).
import type { CardPrefs } from '../structures/cards'
import type { ViewId } from '../structures/detect'

export function withView(prefs: CardPrefs, key: string, view: ViewId): CardPrefs {
  return { ...prefs, [key]: { ...prefs[key], view } }
}

export function withPinToggled(prefs: CardPrefs, key: string): CardPrefs {
  const pref = prefs[key] ?? {}
  return { ...prefs, [key]: { ...pref, pinned: !pref.pinned } }
}

export function withHiddenToggled(prefs: CardPrefs, key: string): CardPrefs {
  const pref = prefs[key] ?? {}
  return { ...prefs, [key]: { ...pref, hidden: !pref.hidden } }
}
