// Share links (ticket 26; DESIGN.md section 11; D49): the codec round trip through the app store's import action, the
// landing on the saved Step, malformed and truncated links, and the long-link warning. Vitest only; the browser
// side is in e2e/share.spec.ts.
import { compressToEncodedURIComponent } from 'lz-string'
import { describe, expect, it } from 'vitest'
import { loadFixture } from '../testing/fixtures'
import { selectScene } from './scene'
import { checksumOf, decodeShare, LONG_LINK_CHARS, shareLinkOf, SHARE_ERROR_MESSAGE } from './shareLink'
import { initialState, reducer, type AppState } from './store'

const KEY = '<module>::stack'
const BEFORE = loadFixture('stale_views_before')

// Opens `hash` in a fresh store the way the hook does: the import action, then the run it starts.
function openLink(hash: string): AppState {
  const opening = decodeShare(hash)
  if (!opening.ok) throw new Error('the link did not decode')
  const imported = reducer(initialState(), { type: 'shareOpened', shared: opening.shared })
  const running = reducer(imported, { type: 'runRequested' })
  return reducer(running, { type: 'runFinished', outcome: { kind: 'trace', trace: BEFORE } })
}

// A state after a run of BEFORE, with a View and a pin chosen and the Step moved to `step`.
function chosenAt(step: number): AppState {
  let state = reducer(initialState(BEFORE.code), { type: 'runRequested' })
  state = reducer(state, { type: 'runFinished', outcome: { kind: 'trace', trace: BEFORE } })
  state = reducer(state, { type: 'cardViewChosen', key: KEY, view: 'array' })
  state = reducer(state, { type: 'cardPinToggled', key: KEY })
  return reducer(state, { type: 'jumpToStep', index: step })
}

// Text that compresses badly, so a link of it is long (about 0.9 characters per character of code).
function noise(length: number): string {
  let seed = 12345
  let out = ''
  for (let i = 0; i < length; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff
    out += String.fromCharCode(97 + (seed % 26))
  }
  return out
}

describe('share links round trip through the app store', () => {
  it('opens a link with the code, the saved choices, and the saved Step', () => {
    const state = chosenAt(6)
    const link = shareLinkOf(state)
    expect(link.hash.startsWith('#s=')).toBe(true)

    const opened = openLink(link.hash)
    expect(opened.code).toBe(BEFORE.code)
    expect(opened.loadedCode).toBe(BEFORE.code)
    expect(opened.cardPrefs).toEqual({ [KEY]: { view: 'array', pinned: true } })
    expect(opened.step).toBe(6)
    const scene = selectScene(opened)
    expect(scene.stale).toBe(false)
    expect(scene.step.label).toBe('Step 7 of ' + BEFORE.steps.length)
    expect(scene.canvas.cards.map((card) => [card.key, card.view, card.pinned])).toEqual([[KEY, 'array', true]])
    expect(scene.banners.map((banner) => banner.kind)).not.toContain('share_error')
  })

  it('lands on the last Step when the saved Step is past the end of the run', () => {
    const link = shareLinkOf({ code: BEFORE.code, cardPrefs: {}, step: 100000 })
    expect(openLink(link.hash).step).toBe(BEFORE.steps.length - 1)
  })

  it('encodes the same state to the same link, and keeps only the choices that are set', () => {
    const state = chosenAt(3)
    const first = shareLinkOf(state).hash
    expect(shareLinkOf({ ...state, cardPrefs: { ...state.cardPrefs } }).hash).toBe(first)
    const empty = { code: 'x = 1\n', cardPrefs: { [KEY]: {} }, step: 0 }
    expect(decodeShare(shareLinkOf(empty).hash)).toEqual({ ok: true, shared: { ...empty, cardPrefs: {} } })
  })

  it('carries a hidden Card and a View that is not a Candidate, as chosen', () => {
    const state = reducer(chosenAt(2), { type: 'cardHiddenToggled', key: KEY })
    const withHash = reducer(state, { type: 'cardViewChosen', key: '<module>::other', view: 'hashMap' })
    const opening = decodeShare(shareLinkOf(withHash).hash)
    expect(opening).toEqual({
      ok: true,
      shared: {
        code: BEFORE.code,
        step: 2,
        cardPrefs: { [KEY]: { view: 'array', pinned: true, hidden: true }, '<module>::other': { view: 'hashMap' } },
      },
    })
  })
})

describe('malformed and truncated share links', () => {
  const valid = shareLinkOf(chosenAt(4)).hash
  const packed = valid.slice('#s='.length)

  it('rejects anything that is not a share link', () => {
    for (const hash of ['', '#', '#s=', '#x=' + packed, '#s=!!!', '#s=' + packed.slice(0, 1) + '~']) {
      expect(decodeShare(hash)).toEqual({ ok: false })
    }
  })

  it('rejects every cut-off link, so nothing is loaded from a truncated link', () => {
    for (let cut = 1; cut < packed.length; cut++) {
      expect(decodeShare('#s=' + packed.slice(0, cut))).toEqual({ ok: false })
    }
  })

  it('rejects well-compressed text that is not a valid link', () => {
    const wrap = (value: unknown) => {
      const packed = compressToEncodedURIComponent(JSON.stringify(value))
      return `#s=${packed}.${checksumOf(packed)}`
    }
    const good = { format: 1, code: 'x = 1', choices: {}, step: 0 }
    expect(decodeShare(wrap(good))).toEqual({ ok: true, shared: { code: 'x = 1', cardPrefs: {}, step: 0 } })
    const bad: unknown[] = [
      'not an object',
      [1, 2],
      { ...good, format: 2 },
      { ...good, code: 3 },
      { ...good, step: -1 },
      { ...good, step: 1.5 },
      { ...good, choices: [] },
      // An unknown View name (`graph` is a View since ticket 52).
      { ...good, choices: { [KEY]: { view: 'hexagon' } } },
      { ...good, choices: { [KEY]: { pinned: 'yes' } } },
      { ...good, choices: { [KEY]: { hidden: 1 } } },
      { ...good, choices: { [KEY]: 'array' } },
      { format: 1, choices: {}, step: 0 },
    ]
    for (const value of bad) expect(decodeShare(wrap(value))).toEqual({ ok: false })
    expect(decodeShare(wrap('{"format": 1, "code": "x = 1",'))).toEqual({ ok: false })
    // A link whose checksum is damaged is rejected even though its text decodes.
    const damaged = valid.slice(0, -1) + (valid.endsWith('0') ? '1' : '0')
    expect(decodeShare(damaged)).toEqual({ ok: false })
  })

  it('shows a clear message and loads nothing in the store', () => {
    const state = reducer(initialState('x = 1\n'), { type: 'shareRejected' })
    expect(state.code).toBe('x = 1\n')
    expect(state.trace).toBeNull()
    expect(state.busy).toBe(false)
    const banner = selectScene(state).banners.find((b) => b.kind === 'share_error')
    expect(banner).toEqual({ kind: 'share_error', tone: 'error', text: SHARE_ERROR_MESSAGE })
    // The next run clears the message.
    expect(selectScene(reducer(state, { type: 'runRequested' })).banners.map((b) => b.kind)).not.toContain('share_error')
  })
})

describe('the long-link warning', () => {
  it('is not shown for a short link', () => {
    const state = chosenAt(1)
    expect(shareLinkOf(state).long).toBe(false)
    expect(selectScene(state).banners.map((b) => b.kind)).not.toContain('long_share_link')
  })

  it('is shown above about 8,000 characters', () => {
    const code = `text = "${noise(12000)}"\nprint(len(text))\n`
    const state = reducer(initialState(code), { type: 'runRequested' })
    const link = shareLinkOf({ code, cardPrefs: {}, step: 0 })
    expect(link.length).toBeGreaterThan(LONG_LINK_CHARS)
    expect(link.long).toBe(true)
    const banner = selectScene(state).banners.find((b) => b.kind === 'long_share_link')
    expect(banner?.tone).toBe('warning')
    expect(banner?.text).toContain(link.length.toLocaleString('en-US'))
  })
})
