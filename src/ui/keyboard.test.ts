import { describe, expect, it } from 'vitest'
import { keyboardAction, type KeyPress } from './keyboard'

const press = (key: string, extra: Partial<KeyPress> = {}): KeyPress => ({
  key,
  shiftKey: false,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  ...extra,
})

describe('keyboardAction', () => {
  it('arrows step one Step, and Shift+arrows step over', () => {
    expect(keyboardAction(press('ArrowLeft'))).toEqual({ type: 'stepBy', direction: 'back' })
    expect(keyboardAction(press('ArrowRight'))).toEqual({ type: 'stepBy', direction: 'forward' })
    expect(keyboardAction(press('ArrowLeft', { shiftKey: true }))).toEqual({ type: 'stepOver', direction: 'back' })
    expect(keyboardAction(press('ArrowRight', { shiftKey: true }))).toEqual({ type: 'stepOver', direction: 'forward' })
  })

  it('Space toggles play, and other keys do nothing', () => {
    expect(keyboardAction(press(' '))).toEqual({ type: 'playToggled' })
    expect(keyboardAction(press(' ', { shiftKey: true }))).toBeNull()
    expect(keyboardAction(press('a'))).toBeNull()
    expect(keyboardAction(press('ArrowUp'))).toBeNull()
  })

  it('leaves browser and system shortcuts alone', () => {
    expect(keyboardAction(press('ArrowLeft', { altKey: true }))).toBeNull()
    expect(keyboardAction(press('ArrowRight', { metaKey: true }))).toBeNull()
    expect(keyboardAction(press('ArrowRight', { ctrlKey: true }))).toBeNull()
  })
})
