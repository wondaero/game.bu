import { stages } from './stages.ts'
import { config as c } from './config.ts'
import { catalog, unlocked, bounds, counts, effect, rank, tickets } from './market.ts'
const { market: M, levels: L } = c
export type Product = {
  id: number
  kind?: number
  lower?: boolean
  tags?: number[]
  max?: number
  ratio?: number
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
type Target = { sign: 1 | -1; cell: number; grade: number; expires: number }
type Board = { seed: number; next: number; targets: Target[] }
type Investment = {
  discount?: number
  board?: Board
  product: Product
  amount: number
  end: number
  started?: number
  couponMinutes?: number
  cut: number
}
type Result = {
  promotion?: string
  name: string
  amount: number
  paid: number
  success: boolean
  id: number
}
export type State = {
  seed: number
  wallet: number[]
  best: number
  shared?: boolean
  serial: number
  now: number
  cash: number
  failures: number
  recover: number
  next: number
  last: number
  market: Product[]
  slots: (Investment | null)[]
  wins?: number[]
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
    wallet: [],
    best: 0,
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
  s.slots[i] = {
    product: p,
    amount,
    end: s.now + p.time,
    started: s.now,
    cut: 0,
  }
  return true
}
function reconcile(s: State, old: number) {
  s.best = Math.max(s.best, rank(assets(s)))
  if (old !== tier(s) && !s.shared) refresh(s)
  if (
    !s.recover &&
    assets(s) < (s.shared ? 1 : Math.min(...s.market.map((p) => p.min)))
  ) {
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
    const sets = counts(s)
    s.slots.forEach((x, i) => {
      if (!x || x.end > s.now) return
      const { product: p, amount } = x,
        terms = adjust(p, sets),
        success = random(s) < terms.p
      const paid = Math.round(amount * (success ? terms.m : p.f))
      s.cash += paid
      let promotion
      if (p.kind !== undefined && success && stages[p.kind]) {
        const before = unlocked(s, p.kind)
        const wins = s.wins ??= Array(catalog.length).fill(0)
        wins[p.kind] = (wins[p.kind] ?? 0) + 1
        const after = unlocked(s, p.kind)
        if (after > before) promotion = 'Lv.' + after + ' · ' + stages[p.kind][after - 1]
      }
      if (!p.tags && p.level <= goals().length)
        s.xp[p.family][p.level - 1] += L.byCount ? 1 : amount
      s.history.unshift({ promotion, id: ++s.serial, name: p.name, amount, paid, success })
      s.history.splice(c.history)
      s.slots[i] = null
    })
    reconcile(s, old)
    if (s.now >= s.next) {
      if (!s.shared) refresh(s, false)
      s.next += M.period
    }
  } while (s.now < target)
}
const rules = c.click
// Active play pays down the protected wait first. Ordinary cuts cannot
// spend the unused coupon reserve, even once the wait has elapsed.
export function timeBudget(s: State, x: Investment) {
  const duration = x.product.time
  const left = Math.max(0, x.end - s.now)
  const elapsed = Math.max(0, s.now - (x.started ?? s.now))
  const wait = Math.min(left, Math.max(0, duration * 0.35 - elapsed))
  const clean = (minutes: number) => (minutes > 1e-9 ? minutes : 0)
  const coupon = clean(left - wait)
  const reserved = Math.min(
    coupon,
    clean(duration * 0.15 - (x.couponMinutes ?? 0)),
  )
  return { wait, reserved, coupon, manual: clean(coupon - reserved) }
}
export function remainingCut(s: State, x: Investment) {
  return x.product.limit ? timeBudget(s, x).manual : 0
}
function weightedIndex(b: Board, items: { weight: number }[]) {
  let roll = random(b) * items.reduce((n, item) => n + item.weight, 0)
  return items.findIndex((item) => (roll -= item.weight) < 0)
}
export function updateBoard(s: State, index: number) {
  const x = s.slots[index]
  if (!x || !remainingCut(s, x)) return
  // Independent stream keeps the investment outcome unaffected by the board.
  const b: Board = (x.board ??= {
    seed: s.seed ^ x.product.id ^ index,
    next: s.now,
    targets: [],
  })
  if (b.targets.length && b.targets[0].expires <= s.now) b.targets = []
  if (b.targets.length || s.now < b.next) return
  const size = rules.columns * rules.rows
  const first = Math.floor(random(b) * size)
  const second = (first + 1 + Math.floor(random(b) * (size - 1))) % size
  const grade = weightedIndex(b, rules.rewards)
  const expires = s.now + rules.rewards[grade].lifeMs / 60000
  const sign = random(b) < 0.5 ? 1 : -1
  b.targets = [
    { cell: first, grade, expires, sign },
    { cell: second, grade, expires, sign: sign === 1 ? -1 : 1 },
  ]
  const gap = rules.gaps[weightedIndex(b, rules.gaps)]
  b.next = s.now + (gap.min + random(b) * (gap.max - gap.min)) / 60
}

export function hit(s: State, index: number, target: Target) {
  const x = s.slots[index]
  if (
    !x?.board ||
    !x.board.targets.includes(target) ||
    target.expires <= s.now ||
    !remainingCut(s, x)
  )
    return 0
  const before = x.end
  if (
    !speed(s, index, (-target.sign * rules.rewards[target.grade].seconds) / 60)
  )
    return 0
  x.board.targets = []
  return before - x.end
}

export function speed(s: State, index: number, minutes: number) {
  if (
    !minutes ||
    !s.slots[index] ||
    (s.now - s.last) * 60000 < rules.intervalMs
  )
    return false
  s.last = s.now
  s.slots.forEach((x, i) => {
    if (!x || (!rules.all && index !== i) || !remainingCut(s, x)) return
    // A mistake can only undo manual savings, never elapsed auto time.
    const delta = Math.max(
      -x.cut * x.product.time,
      Math.min(minutes, remainingCut(s, x)),
    )
    x.end -= delta
    x.cut = Math.max(0, x.cut + delta / x.product.time)
  })
  return true
}

// Saved investments can outlive their market cards.
export function restoreLimits(s: State) {
  const maxGap = Math.max(...rules.gaps.map((gap) => gap.max)) / 60
  for (const slot of s.slots) {
    if (slot?.board) slot.board.next = Math.min(slot.board.next, s.now + maxGap)
  }
  if (c.click.disabled === 0) {
    for (const p of s.market) {
      p.limit = c.click.limit
    }
    for (const x of s.slots) {
      if (x?.board?.targets.some((t) => !t.sign)) delete x.board
      if (x) {
        x.product.limit = c.click.limit
        // Older saves tracked manual cuts but no start timestamp.
        x.started ??= Math.min(s.now, x.end - x.product.time * (1 - x.cut))
      }
    }
  }
  return s
}

export function adjust(p: Product, sets: number[]) {
  if (!p.tags) return p
  const [a, b, t] = p.tags
  const bonus = effect(a, sets[a]) + (t >= 13 ? effect(t, sets[t]) : 0)
  return {
    ...p,
    p: Math.min(1, p.p + effect(b, sets[b]) / 100),
    m: 1 + (p.m - 1) * (1 + bonus / 100),
  }
}
export function canPlace(s: State, p: Product, amount: number) {
  const [lo, hi] = bounds(p, s.cash)
  return (
    !!p.tags &&
    (p.kind === undefined || (Number.isInteger(p.level) && p.level >= 1 &&
      p.level <= unlocked(s, p.kind) && p.lower === (p.level < unlocked(s, p.kind)))) &&
    !s.recover &&
    s.slots.includes(null) &&
    Number.isSafeInteger(amount) &&
    amount >= lo &&
    amount <= hi
  )
}
// A settlement while waiting for the server must not increase a percentage order.
export function place(
  s: State,
  p: Product,
  amount: number,
  quotedCash = s.cash,
) {
  if (amount > s.cash || !canPlace({ ...s, cash: quotedCash }, p, amount))
    return false
  s.cash -= amount
  s.slots[s.slots.indexOf(null)] = {
    product: { ...p, limit: c.click.limit },
    amount,
    end: s.now + p.time,
    started: s.now,
    cut: 0,
  }
  // Only grant the incremental time discount on reaching a new set tier.
  const current = counts(s)
  for (const x of s.slots) {
    if (!x?.product.tags) continue
    const t = x.product.tags[2]
    if (t >= 13) continue
    const discount = effect(t, current[t])
    const prev = x.discount ?? 0
    if (discount > prev) {
      x.end -= Math.min(
        remainingCut(s, x),
        ((x.end - s.now) * (discount - prev)) / (100 - prev),
      )
      x.discount = discount
    }
  }
  return true
}
export function redeem(s: State, pos: number, slot: number) {
  const t = tickets[s.wallet[pos]]
  if (!t) return false
  let used = false
  s.slots.forEach((x, i) => {
    if (x && (t.all || slot === i)) {
      const minutes = Math.min(t.minutes, timeBudget(s, x).coupon)
      if (!minutes) return
      x.couponMinutes = (x.couponMinutes ?? 0) + minutes
      x.end = Math.max(s.now, x.end - minutes)
      used = true
    }
  })
  if (used) {
    s.wallet.splice(pos, 1)
    advance(s, 0)
  }
  return used
}
