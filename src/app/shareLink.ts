// Share links (ticket 26; DESIGN.md section 11; D49). The code, the View, pin and hide choices (by identity key,
// D38) and the current Step go into the URL hash, compressed with lz-string. No server is involved.
// Pure: no window, clipboard or React here. The hook opens links and the Share button writes them.
import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string'
import type { CardPref, CardPrefs } from '../structures/cards'
import { VIEW_LABEL, type ViewId } from '../structures/detect'

// The hash is `#s=<lz-string>.<checksum>`. Inside is JSON: { format, code, choices, step }, where `choices` holds only
// the Cards with a View, pin or hide choice, keyed by identity key. The checksum (FNV-1a of the packed text, 8 hex
// digits) catches a link cut short: lz-string alone decodes a link missing its last character to the same content.
const PREFIX = '#s='
const SEPARATOR = '.'
const FORMAT = 1

// Links longer than this may be cut off by chat apps (ticket 26; DESIGN.md section 11).
export const LONG_LINK_CHARS = 8000

export const SHARE_ERROR_MESSAGE = 'This share link is malformed or was cut off, so nothing was loaded.'

export interface SharedState {
  readonly code: string
  readonly cardPrefs: CardPrefs
  readonly step: number
}

export type ShareOpening = { readonly ok: true; readonly shared: SharedState } | { readonly ok: false }

export interface ShareLink {
  // The URL hash, starting with "#s=".
  readonly hash: string
  readonly length: number
  readonly long: boolean
}

// The last link made, so a Scene built for an unchanged state does not compress the code again.
let memo: { key: string; link: ShareLink } | null = null

// The share link for the state's code, Card choices and Step (the Step is recorded as the index the user is on).
export function shareLinkOf(state: SharedState): ShareLink {
  const key = JSON.stringify([state.code, state.cardPrefs, state.step])
  if (memo?.key === key) return memo.link
  const packed = compressToEncodedURIComponent(JSON.stringify(payloadOf(state)))
  const hash = PREFIX + packed + SEPARATOR + checksumOf(packed)
  const link = { hash, length: hash.length, long: hash.length > LONG_LINK_CHARS }
  memo = { key, link }
  return link
}

// FNV-1a, 32 bits, as 8 hex digits. Only detects truncation and damage, not tampering: links are not secret.
export function checksumOf(text: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

function payloadOf(state: SharedState) {
  const choices: Record<string, CardPref> = {}
  for (const [key, pref] of Object.entries(state.cardPrefs)) {
    const kept: { view?: ViewId; pinned?: true; hidden?: true } = {}
    if (pref.view !== undefined) kept.view = pref.view
    if (pref.pinned) kept.pinned = true
    if (pref.hidden) kept.hidden = true
    if (Object.keys(kept).length > 0) choices[key] = kept
  }
  return { format: FORMAT, code: state.code, choices, step: state.step }
}

// Opens a link (the URL hash). Anything that is not a complete, well-formed link is rejected as a whole.
export function decodeShare(hash: string): ShareOpening {
  if (!hash.startsWith(PREFIX)) return { ok: false }
  const body = hash.slice(PREFIX.length)
  const dot = body.lastIndexOf(SEPARATOR)
  if (dot < 0) return { ok: false }
  const packed = body.slice(0, dot)
  if (body.slice(dot + 1) !== checksumOf(packed)) return { ok: false }
  let text: string | null
  try {
    text = decompressFromEncodedURIComponent(packed)
  } catch {
    return { ok: false }
  }
  if (!text) return { ok: false }
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { ok: false }
  }
  const shared = sharedFrom(data)
  return shared === null ? { ok: false } : { ok: true, shared }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function sharedFrom(data: unknown): SharedState | null {
  if (!isRecord(data) || data.format !== FORMAT) return null
  const { code, choices, step } = data
  if (typeof code !== 'string') return null
  if (typeof step !== 'number' || !Number.isSafeInteger(step) || step < 0) return null
  if (!isRecord(choices)) return null
  const cardPrefs: Record<string, CardPref> = {}
  for (const [key, value] of Object.entries(choices)) {
    if (!isRecord(value)) return null
    const pref: { view?: ViewId; pinned?: boolean; hidden?: boolean } = {}
    if (value.view !== undefined) {
      if (typeof value.view !== 'string' || !Object.hasOwn(VIEW_LABEL, value.view)) return null
      pref.view = value.view as ViewId
    }
    if (value.pinned !== undefined) {
      if (typeof value.pinned !== 'boolean') return null
      pref.pinned = value.pinned
    }
    if (value.hidden !== undefined) {
      if (typeof value.hidden !== 'boolean') return null
      pref.hidden = value.hidden
    }
    cardPrefs[key] = pref
  }
  return { code, cardPrefs, step }
}
