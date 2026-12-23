import type { Product, State } from './engine.ts'

export const ranks = [
  '무일푼',
  '알바생',
  '사회초년생',
  '직장인',
  '사업가',
  '자산가',
  '재력가',
  '재벌',
  '대부호',
  '금융황제',
]
export const rank = (wealth: number) =>
  Math.max(0, Math.min(9, Math.floor(Math.log10(Math.max(1, wealth))) - 3))
export const penalty = (r: number) => [0, 2, 4, 6, 8, 10, 12, 15, 15, 15][r]
export const badges = [
  '🪙 소확행',
  '🍯 짭짤함',
  '💰 고소득',
  '💎 대박',
  '🚀 인생역전',
  '🎲 한탕주의',
  '🔥 불나방',
  '🎯 무난함',
  '🍀 행운아',
  '🛡️ 철밥통',
  '⚡ 번개',
  '🏃 단타',
  '⏳ 보통',
  '🐢 존버',
  '🗿 화석',
]
export function labels(p: Product) {
  const band = (v: number, limits: number[]) =>
    limits.filter((n) => v >= n).length
  return [
    band(p.m, [1.15, 1.5, 2, 5]),
    5 + band(p.p, [0.2, 0.45, 0.7, 0.9]),
    10 + band(p.time, [5, 30, 120, 360]),
  ]
}
export const counts = (s: State) =>
  badges.map(
    (_, i) => s.slots.filter((x) => x?.product.tags?.includes(i)).length,
  )
export function effect(i: number, n: number) {
  const stage = n >= 5 ? 3 : n >= 3 ? 2 : n >= 2 ? 1 : 0
  return i < 5
    ? [0, 5, 10, 20][stage]
    : i < 10
      ? [0, 2, 5, 10][stage]
      : i >= 13
        ? [0, 10, 20, 40][stage]
        : [0, 5, 10, 20][stage]
}
export const benefit = (i: number) =>
  i < 5 || i >= 13 ? '수익금 +' : i < 10 ? '성공률 +' : '시간 −'
export function quote(p: Product, r: number) {
  const chance = Math.max(
    0.01,
    Math.round(p.p * 100 - (p.f === 1 ? 0 : penalty(r))) / 100,
  )
  const tags = labels({ ...p, p: chance })
  return { ...p, p: chance, tags, name: tags.map((i) => badges[i]).join(' · ') }
}
export type Offer = Product & {
  key: string
  capacity: number
  taken: number
  joined: boolean
}
export const capacities = [0, 1, 3, 5, 10, 30, 5, 10, 30, 0]
export function offer(lane: number, key: string, random = Math.random): Offer {
  const pick = (n: number) => Math.floor(random() * n)
  const capacity = capacities[lane]
  const rare = capacity > 0 && capacity <= 5
  const time = [2, 4, 10, 20, 30, 60, 90, 120, 180, 360, 720][pick(11)]
  const p = lane === 0 ? 0.9 : (8 + pick(89)) / 100
  const f = lane === 0 || pick(5) === 0 ? 1 : (10 + pick(80)) / 100
  const profit =
    (1 - p) * (1 - f) +
    0.03 +
    Math.sqrt(time / 60) * (0.04 + random() * 0.16) * (rare ? 1.5 : 1)
  const m = 1 + Math.round((100 * profit) / p) / 100
  const kind = lane === 0 ? 0 : pick(4)
  const base = (2 + pick(89)) * 10 ** pick(lane > 5 ? 9 : 2)
  const min = lane === 0 ? 1 + pick(50) : kind === 0 || kind === 2 ? base : 1
  const max = kind === 1 || kind === 2 ? base * (2 + pick(9)) : undefined
  const ratio = kind === 3 ? 1 + pick(100) : undefined
  return {
    key,
    capacity,
    taken: 0,
    joined: false,
    id: lane + 1,
    level: 1,
    family: 0,
    name: '',
    min,
    max,
    ratio,
    time,
    p,
    m,
    f,
    limit: 0.5,
  }
}
export function bounds(p: Product, cash: number) {
  const fixed = p.ratio
    ? Math.max(1, Math.floor((cash * p.ratio) / 100))
    : undefined
  return [fixed ?? p.min, Math.min(cash, fixed ?? p.max ?? cash)]
}
export const tickets = [5, 8, 12, 20, 20, 10, 12, 8, 4, 1].map((weight, i) => ({
  weight,
  all: i >= 5,
  minutes: [1, 3, 5, 10, 30][i % 5],
}))
export function draw(s: State, roll = Math.random()) {
  if (s.wallet.length >= 10) return -1
  let n = Math.floor(roll * 100)
  const index = tickets.findIndex((t) => (n -= t.weight) < 0)
  if (index >= 0) s.wallet.push(index)
  return index
}
