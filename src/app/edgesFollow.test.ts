// Edges and arrows follow their nodes while they move (ticket 61; DESIGN.md section 10). For every golden Trace, between
// every two Steps, a linked list's arrows, a tree's edges (and a trie edge's key) and a heap tree's edges are redrawn from
// the nodes' in-between places: at t = 0, 0.5 and 1 each one still starts on the edge of its first node's box and ends on
// the edge of its second's, and at t = 1 it is exactly the layout's drawing of the new Step.
import { describe, expect, it } from 'vitest'
import { fixtureNames, loadFixture, openTrace } from '../testing/fixtures'
import type { CardScene } from '../structures/cards'
import { linkedEdgePath, NODE_HEIGHT, NODE_WIDTH } from '../structures/linkedList'
import { TREE_NODE_HEIGHT, TREE_NODE_WIDTH, treeEdgeOf } from '../structures/tree'
import { HEAP_NODE_HEIGHT, HEAP_NODE_WIDTH, heapEdgePath } from '../structures/heap'
import { positionsAt, retarget, type Point } from '../structures/motion'
import { selectScene } from './scene'
import { reducer } from './store'
import { pathPoints } from '../testing/paths'

interface Box {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

// Whether a point is on the outline of a box (to within a hundredth of a pixel).
function onOutline([x, y]: readonly [number, number], box: Box): boolean {
  const e = 0.01
  const inside = x >= box.x - e && x <= box.x + box.width + e && y >= box.y - e && y <= box.y + box.height + e
  const deep = x > box.x + e && x < box.x + box.width - e && y > box.y + e && y < box.y + box.height - e
  return inside && !deep
}

// One drawing with moving nodes: where its nodes are, how big a node is, and its edges drawn from given node places.
interface Moving {
  readonly places: ReadonlyMap<number, Point>
  readonly size: { readonly width: number; readonly height: number }
  readonly edges: readonly { readonly from: number; readonly to: number; readonly d: string; readonly draw: (at: ReadonlyMap<number, Point>) => string }[]
}

function movingOf(card: CardScene): Moving[] {
  const body = card.body
  if (body.kind === 'linked') {
    return [
      {
        places: new Map(body.nodes.map((n) => [n.id, { x: n.x, y: n.y }])),
        size: { width: NODE_WIDTH, height: NODE_HEIGHT },
        edges: body.edges.map((e) => ({ ...e, draw: (at) => linkedEdgePath(e, at.get(e.from)!, at.get(e.to)!, body.room) })),
      },
    ]
  }
  if (body.kind === 'tree') {
    return [
      {
        places: new Map(body.nodes.map((n) => [n.id, { x: n.x, y: n.y }])),
        size: { width: TREE_NODE_WIDTH, height: TREE_NODE_HEIGHT },
        edges: body.edges.map((e) => ({
          ...e,
          draw: (at) => {
            const drawn = treeEdgeOf(at.get(e.from)!, at.get(e.to)!, body.strip)
            return `${drawn.d} @ ${drawn.lx} ${drawn.ly}`
          },
          d: `${e.d} @ ${e.lx} ${e.ly}`,
        })),
      },
    ]
  }
  if (body.kind === 'heap') {
    return body.trees.map((tree) => ({
      places: new Map(tree.nodes.map((n) => [n.index, { x: n.x, y: n.y }])),
      size: { width: HEAP_NODE_WIDTH, height: HEAP_NODE_HEIGHT },
      edges: tree.edges.map((e) => ({ ...e, draw: (at) => heapEdgePath(at.get(e.from)!, at.get(e.to)!) })),
    }))
  }
  return []
}

function scenes(fixture: string) {
  const start = openTrace(loadFixture(fixture))
  const store = start.trace!
  return Array.from({ length: store.length }, (_, k) => selectScene(reducer(start, { type: 'jumpToStep', index: k })))
}

describe('edges and arrows follow their nodes while animating (ticket 61)', () => {
  it.each(fixtureNames())('%s', (fixture) => {
    const all = scenes(fixture)
    for (let k = 1; k < all.length; k++) {
      const before = new Map(all[k - 1].canvas.cards.map((card) => [card.key, movingOf(card)]))
      for (const card of all[k].canvas.cards) {
        movingOf(card).forEach((now, i) => {
          const was = before.get(card.key)?.[i]
          const tween = retarget(retarget(null, was?.places ?? now.places, 0, 250), now.places, 1000, 250)
          for (const t of [0, 0.5, 1]) {
            const at = positionsAt(tween, 1000 + 250 * t)
            for (const edge of now.edges) {
              const drawn = edge.draw(at)
              const where = `${fixture} Step ${k} ${card.title} t=${t} edge ${edge.from}->${edge.to}: ${drawn}`
              if (t === 1) expect(drawn, where).toBe(edge.d)
              const points = pathPoints(drawn.split(' @ ')[0])
              const a = at.get(edge.from)!
              const b = at.get(edge.to)!
              expect(onOutline(points[0], { ...a, ...now.size }), `${where} leaves its node`).toBe(true)
              expect(onOutline(points[points.length - 1], { ...b, ...now.size }), `${where} reaches its node`).toBe(true)
            }
          }
        })
      }
    }
  })

  it('nodes do move in the linked-list, tree and heap fixtures, so the check above is not empty', () => {
    const movedIn = (fixture: string) => {
      const all = scenes(fixture)
      let moved = 0
      for (let k = 1; k < all.length; k++) {
        const before = new Map(all[k - 1].canvas.cards.map((card) => [card.key, movingOf(card)]))
        for (const card of all[k].canvas.cards) {
          movingOf(card).forEach((now, i) => {
            const was = before.get(card.key)?.[i]?.places
            if (was && [...now.places].some(([id, p]) => was.has(id) && (was.get(id)!.x !== p.x || was.get(id)!.y !== p.y))) moved += 1
          })
        }
      }
      return moved
    }
    const names = fixtureNames()
    const pick = (re: RegExp) => names.filter((name) => re.test(name))
    expect(pick(/reverse/).map(movedIn).reduce((a, b) => a + b, 0)).toBeGreaterThan(0)
    expect(pick(/heap|kth/).map(movedIn).reduce((a, b) => a + b, 0)).toBeGreaterThan(0)
  })
})
