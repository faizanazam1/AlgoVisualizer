// The step buttons name their keyboard shortcut in their titles (ticket 54). Each shortcut must be the one keyboardAction
// gives for that button's action, so a title cannot promise a key the page does not handle.
import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { selectScene } from '../app/scene'
import { initialState, type Action } from '../app/store'
import { Controls } from './Controls'
import { keyboardAction, type KeyPress } from './keyboard'

const ARROWS: Record<string, string> = { '←': 'ArrowLeft', '→': 'ArrowRight' }

// Each step button, the action it dispatches, and whether its title names a shortcut.
const STEP_BUTTONS: [testId: string, action: Action, shortcutOnTitle: boolean][] = [
  ['step-out-back', { type: 'stepOut', direction: 'back' }, false],
  ['step-over-back', { type: 'stepOver', direction: 'back' }, true],
  ['step-back', { type: 'stepBy', direction: 'back' }, true],
  ['step-forward', { type: 'stepBy', direction: 'forward' }, true],
  ['step-over-forward', { type: 'stepOver', direction: 'forward' }, true],
  ['step-out-forward', { type: 'stepOut', direction: 'forward' }, false],
]

function titleOf(markup: string, testId: string): string {
  const match = new RegExp(`data-testid="${testId}" title="([^"]*)"`).exec(markup)
  if (!match) throw new Error(`no button ${testId}`)
  return match[1]
}

// Reads "(Shift+←)" or "(→)" from a title and returns the key press it names.
function pressNamedBy(title: string): KeyPress | null {
  const match = /\((Shift\+)?([←→])\)/.exec(title)
  if (!match) return null
  return {
    key: ARROWS[match[2]],
    shiftKey: match[1] !== undefined,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
  }
}

describe('step button shortcuts', () => {
  const markup = renderToStaticMarkup(<Controls scene={selectScene(initialState())} dispatch={() => undefined} />)

  it.each(STEP_BUTTONS)('%s names the shortcut keyboardAction gives for its action', (testId, action, shortcutOnTitle) => {
    const press = pressNamedBy(titleOf(markup, testId))
    if (!shortcutOnTitle) {
      expect(press).toBeNull()
      return
    }
    expect(press).not.toBeNull()
    expect(keyboardAction(press!)).toEqual(action)
  })

  it('the Step out buttons name no shortcut, because the keyboard has none for them', () => {
    expect(titleOf(markup, 'step-out-back')).toBe('Step out, back')
    expect(titleOf(markup, 'step-out-forward')).toBe('Step out')
  })
})
