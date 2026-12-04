// The gallery's store and Scene rules (ticket 27): loading an example replaces the editor's code, the editor counts as
// holding edits once it differs from the last code the app loaded, and the menu is off while a run is in progress.
import { describe, expect, it } from 'vitest'
import { selectScene } from '../app/scene'
import { initialState, reducer } from '../app/store'
import { exampleById, EXAMPLES } from './gallery'

describe('loading a gallery example', () => {
  it('replaces the code, makes it the loaded code, and asks the editor to show it', () => {
    const example = exampleById('gallery_two_sum_ii')!
    const state = reducer(initialState(), { type: 'exampleLoaded', code: example.code })
    expect(state.code).toBe(example.code)
    expect(state.loadedCode).toBe(example.code)
    expect(state.codeReplacement).toEqual({ code: example.code, seq: 1 })
    expect(selectScene(state).gallery.dirty).toBe(false)
  })

  it('counts edits made after loading as unsaved, and typing the loaded code back as no edits', () => {
    const example = exampleById('gallery_two_sum_ii')!
    const loaded = reducer(initialState(), { type: 'exampleLoaded', code: example.code })
    const edited = reducer(loaded, { type: 'codeEdited', code: `${example.code}x = 1\n` })
    expect(selectScene(edited).gallery.dirty).toBe(true)
    expect(selectScene(reducer(edited, { type: 'codeEdited', code: example.code })).gallery.dirty).toBe(false)
  })

  it('a starting program is not an edit, so the first example loads without asking', () => {
    expect(selectScene(initialState()).gallery.dirty).toBe(false)
  })

  it('each load is a new replacement, so the editor applies it again', () => {
    const first = reducer(initialState(), { type: 'exampleLoaded', code: 'a = 1\n' })
    const second = reducer(first, { type: 'exampleLoaded', code: 'a = 1\n' })
    expect(second.codeReplacement?.seq).toBe(2)
  })

  it('the menu lists every example by its title and topic under its group, and is off while a run is in progress', () => {
    const scene = selectScene(initialState())
    const options = scene.gallery.groups.flatMap((group) => group.options)
    expect(options).toHaveLength(EXAMPLES.length)
    expect(scene.gallery.groups[0].group).toBe('Arrays & strings')
    expect(options[0]).toEqual({ id: 'gallery_two_sum_ii', label: 'Two Sum II (Two pointers)' })
    expect(scene.gallery.enabled).toBe(true)
    const busy = reducer(initialState(), { type: 'runRequested' })
    expect(selectScene(busy).gallery.enabled).toBe(false)
  })
})

// What the Examples box shows (ticket 59): the example the editor's code is exactly, else "Your code" (shown: null).
describe('the Examples box label', () => {
  const example = exampleById('gallery_two_sum_ii')!
  const shown = (state: ReturnType<typeof initialState>) => selectScene(state).gallery.shown

  it('shows "Your code" for the starting program', () => {
    expect(shown(initialState())).toBeNull()
  })

  it('shows the loaded example', () => {
    expect(shown(reducer(initialState(), { type: 'exampleLoaded', code: example.code }))).toBe('gallery_two_sum_ii')
  })

  it('shows "Your code" once the example is edited, and the example again when edited back to its exact text', () => {
    const loaded = reducer(initialState(), { type: 'exampleLoaded', code: example.code })
    const edited = reducer(loaded, { type: 'codeEdited', code: `${example.code}x = 1\n` })
    expect(shown(edited)).toBeNull()
    expect(shown(reducer(edited, { type: 'codeEdited', code: example.code }))).toBe('gallery_two_sum_ii')
  })

  it('shows an example typed or pasted in exactly, without it being loaded from the menu', () => {
    const pasted = reducer(initialState(), { type: 'codeEdited', code: exampleById('gallery_max_depth')!.code })
    expect(shown(pasted)).toBe('gallery_max_depth')
  })

  it('shows the example a share link holds, and "Your code" for a share link of other code', () => {
    const shared = (code: string) =>
      reducer(initialState(), { type: 'shareOpened', shared: { code, cardPrefs: {}, step: 0 } })
    expect(shown(shared(example.code))).toBe('gallery_two_sum_ii')
    expect(shown(shared('x = 1\n'))).toBeNull()
  })
})
