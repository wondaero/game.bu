import test from 'node:test'
import assert from 'node:assert/strict'
import { config as c } from '../src/config.ts'
import {
  create,
  restoreLimits,
  advance,
  assets,
  refresh,
  price,
  buy,
  speed,
  hit,
  updateBoard,
  level,
  invest,
  locked,
  stats,
} from '../src/engine.ts'
test('identical actions and seed, including time split across reloads', () => {
  const a = create(),
    b = create()
  for (const s of [a, b]) assert(invest(s, s.market[0].id, s.cash))
  advance(a, 720)
  advance(b, 15)
  const restored = JSON.parse(JSON.stringify(b))
  advance(restored, 705)
  assert.deepEqual(a, restored)
  assert.equal(a.history.length, 1)
})
test('all tiers, levels and seed samples meet rounded growth bands', () => {
  for (let seed = 1; seed <= 100; seed++) {
    const s = create(seed)
    for (const [stage, t] of c.tiers.entries()) {
      s.cash = t.min
      for (let lv = 1; lv <= 3; lv++) {
        s.xp = s.xp.map(() =>
          c.levels.amounts.map((n, i) => (i + 1 < lv ? n : 0)),
        )
        refresh(s)
        const boundary = stage === 0 ? 10 : 8
        s.market.forEach((p, i) => {
          const [lo, hi] =
            i === 1
              ? c.growth.boost
              : i === boundary - 1
                ? c.growth.trap
                : c.growth.normal
          const bonus = c.levels.bonus * (p.level - 1)
          const { g } = stats(p)
          assert(g >= lo + bonus && g <= hi + bonus)
          assert(p.f >= 0.3 && p.f <= 1)
          if (stage === 0 && !locked(s, p)) assert.equal(p.f, 1)
          assert.equal(locked(s, p), i >= 8 && stage < 3)
        })
      }
    }
  }
})
test('partial market replacement and expiration', () => {
  const s = create(),
    old = s.market.slice()
  advance(s, c.market.period)
  assert.equal(
    s.market.filter((p) => !old.includes(p)).length,
    c.market.replace,
  )
  assert(!invest(s, old.find((p) => !s.market.includes(p)).id, 100))
})
test('bankruptcy recovers once after visible time', () => {
  const s = create()
  s.cash = price(s)
  buy(s)
  assert.equal(s.failures, 1)
  advance(s, c.recovery - 0.01)
  assert.equal(s.cash, 0)
  advance(s, 0.01)
  assert.equal(s.cash, c.initial)
  assert.equal(s.recover, 0)
})
test('slot allocation, click throttle, scope, cap, and parallel settlement', () => {
  const s = create()
  s.cash = 900
  buy(s)
  const id = s.market[0].id
  assert(!invest(s, id, 99))
  assert(invest(s, id, 300))
  assert(!invest(s, id, 101))
  assert(invest(s, id, 100))
  assert.equal(assets(s), 400)
  speed(s, 0, 0.3)
  speed(s, 0, 0.3)
  assert.equal(s.slots[0].cut, 0.01)
  assert.equal(s.slots[1].cut, 0)
  c.click.all = true
  try {
    for (let i = 0; i < 100; i++) {
      advance(s, 0.01)
      speed(s, 1, 0.3)
    }
  } finally {
    c.click.all = false
  }
  assert(
    s.slots.every(
      (x) => Math.abs(x.end - 15) < 1e-9 && x.cut <= c.click.limit + 1e-9,
    ),
  )
  advance(s, 15)
  assert.equal(s.history.length, 2)
  assert.equal(
    s.cash,
    s.history.reduce((a, x) => a + x.paid, 0),
  )
})
test('completed principal including failed outcomes unlocks family levels', () => {
  const s = create()
  for (const amount of c.levels.amounts) {
    s.cash = amount
    refresh(s)
    for (
      let i = 0;
      i < 20 &&
      !s.market.some(
        (x) => x.family === 0 && x.level === level(s, 0) && !locked(s, x),
      );
      i++
    )
      refresh(s)
    const p = s.market.find(
      (x) => x.family === 0 && x.level === level(s, 0) && !locked(s, x),
    )
    assert(p)
    p.p = 0
    assert(invest(s, p.id, amount))
    assert.equal(level(s, 0), p.level)
    advance(s, p.time)
    assert.equal(level(s, 0), p.level + 1)
  }
})
test('random targets expire, cannot be reused, respect caps and leave other slots alone', () => {
  const s = create()
  s.cash = 900
  buy(s)
  const id = s.market[0].id
  invest(s, id, 100)
  invest(s, id, 100)
  const [a, b] = s.slots
  const seed = s.seed
  updateBoard(s, 0)
  const first = a.board.targets.find((t) => t.sign === -1)
  advance(s, first.expires - s.now)
  assert.equal(hit(s, 0, first), 0)
  advance(s, 1)
  updateBoard(s, 0)
  const target = a.board.targets.find((t) => t.sign === -1)
  const before = b.end
  assert(hit(s, 0, target) > 0)
  advance(s, 0.01)
  assert.equal(hit(s, 0, target), 0)
  assert.equal(b.end, before)
  assert.equal(seed, s.seed)
  advance(s, 1)
  updateBoard(s, 0)
  const rare = a.board.targets.find((t) => t.sign === -1)
  rare.grade = c.click.rewards.length - 1
  hit(s, 0, rare)
  assert(Math.abs(a.cut - 0.5) < 1e-9)
  assert(Math.abs(a.end - 15) < 1e-9)
})

test('30-minute target is valid at 299ms and expired at 300ms', () => {
  const weights = c.click.rewards.map((r) => r.weight)
  try {
    c.click.rewards.forEach((r) => (r.weight = Number(r.seconds === 1800)))
    for (const ms of [299, 300]) {
      const s = create()
      invest(s, s.market[0].id, 100)
      updateBoard(s, 0)
      const t = s.slots[0].board.targets.find((t) => t.sign === -1)
      assert.equal(t.expires, 300 / 60000)
      advance(s, ms / 60000)
      assert(Math.abs(hit(s, 0, t) - (ms === 299 ? 15 : 0)) < 1e-9)
    }
  } finally {
    c.click.rewards.forEach((r, i) => (r.weight = weights[i]))
  }
})

test('restore disabled investments without resetting time or cash', () => {
  const s = create()
  assert(s.market.every((p) => p.limit > 0))
  const p = s.market[0]
  p.time = 120
  p.limit = 0
  assert(invest(s, p.id, 100))
  advance(s, 5)
  const saved = restoreLimits(JSON.parse(JSON.stringify(s)))
  assert.equal(saved.market[0].limit, c.click.limit)
  assert.equal(saved.cash, 0)
  assert.equal(saved.slots[0].end - saved.now, 115)
  updateBoard(saved, 0)
  assert(
    hit(
      saved,
      0,
      saved.slots[0].board.targets.find((t) => t.sign === -1),
    ) > 0,
  )
})

test('paired signs share a reward and deadline, plus only undoes manual savings', () => {
  const s = create()
  invest(s, s.market[0].id, 100)
  const x = s.slots[0]
  const end = x.end
  speed(s, 0, 0.1)
  advance(s, 1)
  updateBoard(s, 0)
  const { targets, next } = x.board
  assert.equal(targets.length, 2)
  const [minus, plus] = targets.slice().sort((a, b) => a.sign - b.sign)
  assert.equal(minus.sign, -1)
  assert.equal(plus.sign, 1)
  assert.equal(minus.grade, plus.grade)
  assert.equal(minus.expires, plus.expires)
  assert.notEqual(minus.cell, plus.cell)
  assert(next - s.now >= 5 / 60 && next - s.now <= 30 / 60)
  assert(hit(s, 0, plus) < 0)
  assert.equal(x.end, end)
  assert.equal(x.board.targets.length, 0)
  advance(s, 0.01)
  assert.equal(hit(s, 0, minus), 0)
  updateBoard(s, 0)
  assert.equal(x.board.targets.length, 0)
})

test('time manipulation gaps stay within 5–30 seconds including older saves', () => {
  const s = create()
  invest(s, s.market[0].id, 100)
  updateBoard(s, 0)
  const board = s.slots[0].board
  board.next = s.now + 1
  restoreLimits(s)
  assert.equal(board.next - s.now, 0.5)
  for (let i = 0; i < 1000; i++) {
    board.targets = []
    board.next = s.now
    updateBoard(s, 0)
    const seconds = (board.next - s.now) * 60
    assert(seconds >= 5 && seconds <= 30)
  }
})
