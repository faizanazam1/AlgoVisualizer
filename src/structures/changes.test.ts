// The Steps where each Structure changed (ticket 24). Read from golden Trace fixtures.
import { describe, expect, it } from 'vitest'
import { loadFixture } from '../testing/fixtures'
import { TraceStore } from '../trace/traceStore'
import { changeTarget, structureChanges } from './changes'
import { canvasAt } from './cards'

const KEY = 'check_brackets::stack'

describe('structureChanges', () => {
  it('lists the Steps where a Structure first appears or one of its objects changes', () => {
    const changes = structureChanges(new TraceStore(loadFixture('containers_stack')))
    expect(changes.get(KEY)).toEqual([6, 9, 12, 17, 22])
    expect(changes.get('queue_named_stack::out')).toEqual([37, 39, 41])
  })

  it('has no changes for a Structure that never changes after its first Step', () => {
    const changes = structureChanges(new TraceStore(loadFixture('structures_lifetime')))
    expect(changes.get('<module>::arr')).toEqual([2, 3, 4, 6])
  })
})

describe('changeTarget', () => {
  const store = new TraceStore(loadFixture('containers_stack'))

  it('finds the nearest change before or after a Step, and null past either end', () => {
    expect(changeTarget(store, KEY, 10, 'forward')).toBe(12)
    expect(changeTarget(store, KEY, 10, 'back')).toBe(9)
    expect(changeTarget(store, KEY, 12, 'forward')).toBe(17)
    expect(changeTarget(store, KEY, 22, 'forward')).toBeNull()
    expect(changeTarget(store, KEY, 6, 'back')).toBeNull()
  })

  it('is null for an unknown Structure', () => {
    expect(changeTarget(store, 'nope::nothing', 3, 'forward')).toBeNull()
  })
})

describe('canvasAt change flags', () => {
  it('tells each Card whether it changed before or after the Step', () => {
    const store = new TraceStore(loadFixture('containers_stack'))
    const flags = (k: number) => canvasAt(store, k, {}).cards.find((card) => card.key === KEY)?.changes
    expect(flags(6)).toEqual({ back: false, forward: true })
    expect(flags(12)).toEqual({ back: true, forward: true })
    expect(flags(22)).toEqual({ back: true, forward: false })
  })
})
