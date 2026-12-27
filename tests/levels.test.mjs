import test from 'node:test'
import assert from 'node:assert/strict'
import { create, advance, place, canPlace } from '../src/engine.ts'
import { bounds, levelOffer, catalog, sharedOffer, unlocked, businesses, research, capacities, description } from '../src/market.ts'

const base = { ...sharedOffer(0, 0), min: 1, max: 101, m: 3, p: 1, time: 10 }
function state(wins) {
  const s = create()
  s.shared = true
  s.wins = catalog.map(() => wins)
  return s
}

test('lower level halves profit and cap once regardless of gap, keeping risk and refund', () => {
  for (const wins of [3, 57, 120]) {
    const s = state(wins)
    const p = levelOffer(base, 0, s, 0, 1)
    assert.deepEqual([p.m, p.max, p.time, p.p, p.f], [2, 50, 20, 1, 1])
    assert(!canPlace(s, p, 51))
    assert(place(s, p, 50))
    advance(s, 19)
    assert.equal(s.history.length, 0)
    advance(s, 1)
    assert.equal(s.history[0].paid, 100)
    assert.equal(s.wins[0], wins + 1)
  }
})

test('selection keeps original limits at highest level and rejects locked or stale orders', () => {
  const s = create()
  s.shared = true
  const p = levelOffer(base, 0, s, 0)
  assert.deepEqual([p.level, p.m, p.time, p.max], [1, 3, 10, 101])
  assert.throws(() => levelOffer(base, 0, s, 0, 2))
  for (let i = 0; i < 3; i++) {
    assert(place(s, p, 1))
    advance(s, 10)
  }
  assert.equal(unlocked(s, 0), 2)
  assert.equal(unlocked(s, 1), 1)
  assert(!canPlace(s, p, 1))
  const top = levelOffer(base, 0, s, 0)
  assert(top.m > p.m && top.p < p.p)
  assert.equal(top.time, 10)
  assert.equal(top.max, 101)
  assert.equal(unlocked(state(99), 0), 20)
})

test('ratio and uncapped offers halve limits and retain fractional multipliers', () => {
  const p = levelOffer({ ...base, max: undefined, m: 1.01 }, 0, state(9), 0, 1)
  assert.equal(p.m, 1.005)
  assert.deepEqual(bounds(p, 99), [1, 49])
  const fixed = levelOffer({ ...base, max: undefined, ratio: 37 }, 0, state(9), 0, 1)
  assert.deepEqual(bounds(fixed, 100), [18, 18])
})

test('shared rounds are reproducible, vary duration and include all 28 products', () => {
  const kinds = new Set()
  const s = create()
  for (let round = 250000; round < 250360; round++) {
    kinds.clear()
    const times = new Set()
    for (let i = 0; i < 28; i++) {
      const p = sharedOffer(round, i)
      assert.deepEqual(p, sharedOffer(round, i))
      kinds.add(levelOffer(p, round, s, 0).kind)
      times.add(p.time)
    }
    assert(times.size > 1)
    assert.equal(kinds.size, 28)
  }
})

test('catalog uses stable IDs and includes the air export and ozone milestones', () => {
  assert.equal(businesses.length, 19)
  assert.equal(research.length, 9)
  assert.equal(new Set(catalog).size, 28)
  assert.equal(capacities.length, catalog.length)
  assert.equal(businesses.filter(name => name.endsWith('학원')).length, 5)
  assert.match(description(2, 10), /K-공기/)
  assert.match(description(2, 15), /오존층/)
  const s = state(0)
  for (const [lane, name] of catalog.entries()) {
    for (const round of [100, 101]) {
      const item = levelOffer(sharedOffer(round, lane), round, s, 0)
      assert.equal(item.name, name + ' Lv.1')
      assert.equal(item.kind, lane)
    }
  }
})
