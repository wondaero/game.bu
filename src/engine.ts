import { config as c } from './config.ts'
const { market: M, levels: L } = c
export type Product = {
  id: number
  family: number
  name: string
  level: number
  min: number
  time: number
  p: number
  m: number
  f: number
  limit: number
}
type Target = { cell: number; grade: number; expires: number }
type Board = { seed: number; next: number; targets: Target[] }
type Investment = {
  board?: Board
  product: Product
  amount: number
  end: number
  cut: number
}
type Result = {
  name: string
  amount: number
  paid: number
  success: boolean
  id: number
}
export type State = {
  seed: number
  serial: number
  now: number
  cash: number
  failures: number
  recover: number
  next: number
  last: number
  market: Product[]
  slots: (Investment | null)[]
  xp: number[][]
  history: Result[]
}
export function assets(s: State) {
  return s.slots.reduce((v, x) => v + (x?.amount ?? 0), s.cash)
}
export function tier(s: State) {
  return Math.max(
    0,
    c.tiers.findLastIndex((t) => assets(s) >= t.min),
  )
}
export function price(s: State) {
  return c.slots.first * c.slots.factor ** (s.slots.length - 1)
}
export const goals = () => (L.byCount ? L.counts : L.amounts)
export function level(s: State, i: number) {
  return 1 + goals().filter((v, j) => s.xp[i][j] >= v).length
}
export function stats({
  p,
  m,
  f,
  time,
}: Pick<Product, 'p' | 'm' | 'f' | 'time'>) {
  const t = time / 60
  return {
    r: (p * m + (1 - p) * f - 1) / t,
    g: Math.expm1((p * Math.log(m) + (1 - p) * Math.log(f)) / t),
  }
}
function random(s: { seed: number }) {
  s.seed = (Math.imul(s.seed, 1664525) + 1013904223) >>> 0
  return s.seed / 4294967296
}
function generate(s: State, i: number): Product {
  const current = tier(s),
    future = i >= M.size - M.future && current < c.tiers.length - 1
  const stage = i === 0 ? 0 : current + Number(future)
  const family = i === 0 ? 0 : s.serial % c.families.length
  const names = c.families[family]
  const top = level(s, family)
  const lv =
    i === 0
      ? 1
      : top === 1 || i < c.families.length
        ? top
        : 1 + Math.floor(random(s) * top)
  // Keep small investments available even after a family levels up.
  const min = c.tiers[stage].min * L.costs[lv - 1]
  const boost = i > 0 && i <= M.boosts
  const boundary = current === 0 ? M.size : M.size - M.future
  const trap = i >= boundary - M.traps && i < boundary
  const risk = stage > 0 && (trap || random(s) < c.tiers[stage].risk)
  const range = trap ? c.growth.trap : boost ? c.growth.boost : c.growth.normal
  const bonus = L.bonus * (lv - 1)
  const between = ([a, b]: number[]) => a + (b - a) * random(s)
  const percent = ([a, b]: number[]) =>
    Math.floor(a + random(s) * (b - a + 1)) / 100
  for (let n = 0; n < c.attempts; n++) {
    const time = c.minutes[Math.floor(random(s) * c.minutes.length)]
    const p = percent(c.probability),
      f = risk ? percent(c.loss) : 1
    const r = between(risk ? c.aggressive : c.safe) + bonus
    const m =
      Math.round((1 + ((r * time) / 60 - (1 - p) * (f - 1)) / p) * 100) / 100
    const { g } = stats({ p, m, f, time })
    if (g < range[0] + bonus || g > range[1] + bonus || (trap && m < c.lure))
      continue
    return {
      id: ++s.serial,
      family,
      name: names[1 + Math.floor(random(s) * (names.length - 1))],
      level: lv,
      min,
      time,
      p,
      m,
      f,
      limit: i !== 0 && random(s) < c.click.disabled ? 0 : c.click.limit,
    }
  }
  throw Error('상품 생성 범위를 확인하세요')
}
export function refresh(s: State, full = true) {
  const indices = Array.from({ length: M.size }, (_, i) => i)
  for (let n = 0; n < (full ? M.size : M.replace); n++) {
    const [i] = indices.splice(
      full ? 0 : Math.floor(random(s) * indices.length),
      1,
    )
    s.market[i] = generate(s, i)
  }
  if (full) s.next = s.now + M.period
}
export function create(seed = c.seed): State {
  const s: State = {
    seed,
    serial: 0,
    now: 0,
    cash: c.initial,
    failures: 0,
    recover: 0,
    next: 0,
    last: -1,
    market: [],
    slots: [null],
    xp: c.families.map(() => goals().map(() => 0)),
    history: [],
  }
  refresh(s)
  return s
}
export function locked(s: State, p: Product) {
  return (
    p.level > level(s, p.family) ||
    p.min >= (c.tiers[tier(s) + 1]?.min ?? Infinity)
  )
}
export function invest(s: State, id: number, amount: number) {
  const p = s.market.find((x) => x.id === id),
    i = s.slots.indexOf(null)
  if (
    !p ||
    locked(s, p) ||
    i < 0 ||
    s.recover ||
    !Number.isSafeInteger(amount) ||
    amount < p.min ||
    amount > s.cash
  )
    return false
  s.cash -= amount
  s.slots[i] = { product: p, amount, end: s.now + p.time, cut: 0 }
  return true
}
function reconcile(s: State, old: number) {
  if (old !== tier(s)) refresh(s)
  if (!s.recover && assets(s) < Math.min(...s.market.map((p) => p.min))) {
    s.failures++
    s.recover = s.now + c.recovery
  }
}
export function buy(s: State) {
  const cost = price(s),
    old = tier(s)
  if (s.cash < cost || s.recover) return
  s.cash -= cost
  s.slots.push(null)
  reconcile(s, old)
}
export function grant(s: State) {
  const old = tier(s)
  s.cash += c.grant
  s.recover = 0
  reconcile(s, old)
}
export function advance(s: State, minutes: number) {
  const target = s.now + minutes
  do {
    s.now = Math.min(
      target,
      s.next,
      s.recover || Infinity,
      ...s.slots.map((x) => x?.end ?? Infinity),
    )
    const old = tier(s)
    if (s.recover && s.recover <= s.now) {
      s.cash = c.initial
      s.recover = 0
    }
    s.slots.forEach((x, i) => {
      if (!x || x.end > s.now) return
      const { product: p, amount } = x,
        success = random(s) < p.p
      const paid = Math.round(amount * (success ? p.m : p.f))
      s.cash += paid
      if (p.level <= goals().length)
        s.xp[p.family][p.level - 1] += L.byCount ? 1 : amount
      s.history.unshift({ id: ++s.serial, name: p.name, amount, paid, success })
      s.history.splice(c.history)
      s.slots[i] = null
    })
    reconcile(s, old)
    if (s.now >= s.next) {
      refresh(s, false)
      s.next += M.period
    }
  } while (s.now < target)
}
const rules = c.click
export function updateBoard(s: State, index: number) {
  const x = s.slots[index]
  if (!x || x.cut >= x.product.limit) return
  // Separate random stream so tapping never changes investment odds.
  const b: Board = (x.board ??= {
    seed: s.seed ^ x.product.id ^ index,
    next: s.now,
    targets: [],
  })
  b.targets = b.targets.filter((t) => t.expires > s.now)
  if (s.now < b.next || b.targets.length >= rules.simultaneous) return
  const cells = Array.from(
    { length: rules.columns * rules.rows },
    (_, i) => i,
  ).filter((i) => !b.targets.some((t) => t.cell === i))
  if (!cells.length) return
  const cell = cells[Math.floor(random(b) * cells.length)]
  let roll = random(b) * rules.rewards.reduce((v, r) => v + r.weight, 0)
  const grade = rules.rewards.findIndex((r) => (roll -= r.weight) < 0)
  b.targets.push({
    cell,
    grade,
    expires: s.now + rules.rewards[grade].lifeMs / 60000,
  })
  const [min, max] = rules.gapMs
  b.next = s.now + (min + random(b) * (max - min)) / 60000
}

export function hit(s: State, index: number, target: Target) {
  const x = s.slots[index]
  if (
    !x?.board ||
    !x.board.targets.includes(target) ||
    target.expires <= s.now ||
    x.cut >= x.product.limit
  )
    return 0
  const before = x.end
  if (!speed(s, index, rules.rewards[target.grade].seconds / 60)) return 0
  x.board.targets = x.board.targets.filter((t) => t !== target)
  return before - x.end
}

export function speed(s: State, index: number, minutes: number) {
  if (!(minutes > 0)) return false
  if (!s.slots[index] || (s.now - s.last) * 60000 < c.click.intervalMs) return
  s.last = s.now
  s.slots.forEach((x, i) => {
    if (!x || (!c.click.all && index !== i)) return
    const cut = Math.min(x.product.limit, x.cut + minutes / x.product.time)
    x.end = Math.max(s.now, x.end - (cut - x.cut) * x.product.time)
    x.cut = cut
  })
  advance(s, 0)
  return true
}

// Saved investments can outlive their market cards.
export function restoreLimits(s: State) {
  if (c.click.disabled === 0) {
    for (const p of s.market) {
      if (p.limit === 0) p.limit = c.click.limit
    }
    for (const x of s.slots) {
      if (x?.product.limit === 0) x.product.limit = c.click.limit
    }
  }
  return s
}
