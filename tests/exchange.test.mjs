import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { marketServer } from '../server.ts'
import {
  offer,
  quote,
  bounds,
  rank,
  counts,
  tickets,
  draw,
} from '../src/market.ts'
import {
  create,
  place,
  adjust,
  redeem,
  advance,
  speed,
  timeBudget,
  restoreLimits,
} from '../src/engine.ts'

test('five actual claims win, duplicate and expired keys rejected, replacement persists', async (t) => {
  const handler = marketServer(':memory:')
  const server = createServer((req, res) => handler(req, res, () => res.end()))
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const url = 'http://127.0.0.1:' + server.address().port + '/api/market'
  const clients = await Promise.all(
    Array.from({ length: 10 }, () => fetch(url)),
  )
  const cookies = clients.map((r) => r.headers.get('set-cookie').split(';')[0])
  const { items } = await clients[0].json()
  const key = items.find((v) => v.capacity === 5).key
  const join = (cookie) =>
    fetch(url + '/' + key, {
      method: 'POST',
      headers: { cookie, 'X-Pocket': 'join' },
    })
  assert.equal((await join(cookies[0])).status, 200)
  assert.equal((await join(cookies[0])).status, 409)
  const results = await Promise.all(cookies.slice(1).map(join))
  assert.equal(results.filter((r) => r.ok).length, 4)
  assert.equal((await join(cookies[1])).status, 409)
  const after = await (await fetch(url)).json()
  assert.equal(after.items.length, 10)
  assert(!after.items.some((v) => v.key === key))
})
test('four constraints, wealth penalty, safe exemption, three independent sets', () => {
  const s = create()
  s.shared = true
  const item = { ...offer(0, 'test'), p: 0.65, f: 0.5, time: 10, min: 20, m: 2 }
  const p = quote(item, rank(1e10))
  assert.equal(p.p, 0.5)
  assert.equal(quote({ ...item, f: 1 }, 9).p, 0.65)
  assert.deepEqual(bounds(p, 100), [20, 100])
  assert.deepEqual(bounds({ ...p, min: 1, max: 50 }, 100), [1, 50])
  assert.deepEqual(bounds({ ...p, max: 50 }, 100), [20, 50])
  assert.deepEqual(bounds({ ...p, ratio: 37 }, 99), [36, 36])
  assert(!place(s, p, 19))
  assert(place(s, p, 20))
  s.slots.push(null)
  assert(place(s, { ...p, id: 2, key: 'second' }, 20))
  assert.equal(s.slots[0].end, 9.5)
  const terms = adjust(p, counts(s))
  assert.equal(terms.p, 0.52)
  assert.equal(terms.m, 2.05)
  s.wallet = [0, 9]
  assert(redeem(s, 0, 0))
  assert.equal(s.slots[0].end, 8.5)
  assert.equal(s.slots[1].end, 9.5)
  assert(redeem(s, 0, 0))
  assert.equal(s.history.length, 0)
  assert.equal(s.wallet.length, 0)
  advance(s, 3.5)
  assert.equal(s.history.length, 2)
})
test('one pool of ten coupons, cap and no wasted use', () => {
  const s = create()
  const frequency = tickets.map(() => 0)
  for (let i = 0; i < 100; i++) {
    s.wallet = []
    frequency[draw(s, (i + 0.5) / 100)]++
  }
  assert.deepEqual(frequency, [5, 8, 12, 20, 20, 10, 12, 8, 4, 1])
  assert(!redeem(s, 0, 0))
  assert.equal(s.wallet.length, 1)
  s.wallet = Array(10).fill(1)
  assert.equal(draw(s), -1)
})

test('ad dismissal alone earns nothing, repeated grant signals resolve once', async () => {
  const { rewardedAd } = await import('../src/reward.ts')
  const events = {}
  const slot = { addService: () => slot }
  const service = {
    addEventListener: (name, fn) => (events[name] = fn),
    removeEventListener: (name) => delete events[name],
  }
  globalThis.window = {
    googletag: {
      cmd: { push: (fn) => fn() },
      enums: { OutOfPageFormat: { REWARDED: 1 } },
      defineOutOfPageSlot: () => slot,
      pubads: () => service,
      enableServices() {},
      display() {},
      destroySlots() {},
    },
  }
  globalThis.document = { getElementById: () => true }
  try {
    for (const granted of [false, true]) {
      const reward = rewardedAd()
      events.rewardedSlotReady({ slot, makeRewardedVisible: () => true })
      if (granted)
        for (let i = 0; i < 2; i++) events.rewardedSlotGranted({ slot })
      events.rewardedSlotClosed({ slot })
      assert.equal(await reward, granted)
      assert.deepEqual(events, {})
    }
  } finally {
    delete globalThis.window
    delete globalThis.document
  }
})

function hour() {
  const s = create()
  s.shared = true
  const p = quote({ ...offer(0, 'hour'), time: 60, min: 1 }, 0)
  assert(place(s, p, 50))
  s.wallet = [3, 2, 4] // 10, 5, 30 minutes
  return s
}

test('a 15-minute coupon total uses 9 reserved and 6 ordinary minutes across reloads', () => {
  const s = hour()
  assert.deepEqual(timeBudget(s, s.slots[0]), {
    manual: 30,
    wait: 21,
    reserved: 9,
    coupon: 39,
  })
  assert(redeem(s, 1, 0))
  assert.deepEqual(timeBudget(s, s.slots[0]), {
    manual: 30,
    wait: 21,
    reserved: 4,
    coupon: 34,
  })
  const copy = restoreLimits(JSON.parse(JSON.stringify(s)))
  assert(redeem(copy, 0, 0))
  assert.equal(timeBudget(copy, copy.slots[0]).manual, 24)
  speed(copy, 0, 30)
  assert.equal(copy.slots[0].end, 21)
  assert(!redeem(copy, 0, 0))
  assert.deepEqual(copy.wallet, [4])
})

test('manual and coupon order preserve the same wait after 20 minutes of play', () => {
  for (const first of [true, false]) {
    const s = hour()
    advance(s, 20)
    if (first) speed(s, 0, 30)
    assert(redeem(s, 2, 0))
    if (!first) speed(s, 0, 30)
    assert.equal(s.slots[0].end - s.now, 1)
    assert(!redeem(s, 0, 0))
    advance(s, 1)
    assert.equal(s.history.length, 1)
  }
})

test('after the wait, natural time spends ordinary minutes before the coupon reserve', () => {
  const s = hour()
  advance(s, 35)
  assert.deepEqual(timeBudget(s, s.slots[0]), {
    manual: 16,
    wait: 0,
    reserved: 9,
    coupon: 25,
  })
  speed(s, 0, 30)
  assert.equal(s.slots[0].end - s.now, 9)
  assert(redeem(s, 0, 0))
  assert.equal(s.history.length, 1)
})
