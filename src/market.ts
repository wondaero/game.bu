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
    Math.round(p.p * 10000 - (p.f === 1 ? 0 : penalty(r) * 100)) / 10000,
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
export const capacities = [0, 1, 3, 5, 10, 30, 5, 10, 30, 0, 10, 10, 10, 10, 10, 5, 30, 3, 0, 5, 10, 3, 1, 1, 30, 5, 10, 0]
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
  return [fixed ?? p.min, Math.min(cash, fixed ?? p.max ?? (p.lower ? Math.floor(cash / 2) : cash))]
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

// Positions are persistent save IDs and shared market lanes. Append new items only.
export const businesses = [
  '돌멩이 판매 사업', '모기 퇴치 사업', '공기 판매 사업', '대신 잠자기 사업',
  '미래 예측 사업', '꿈 판매 사업', '구름 판매 사업', '잃어버린 양말 찾기 사업',
  '위조지폐 수수료 사업', '만능 환승 사업',
  '실전무술 눈싸움 학원', '실전무술 베개싸움 학원', '실전무술 물총싸움 학원',
  '실전무술 닭싸움 학원', '실전무술 가위바위보 학원',
  '정부 지원 연금술 사업', '무인 콘서트 사업', '비행기 암표 판매 사업', '스마트껌 판매 사업',
]
export const research = [
  '공룡 복원 연구', '투명인간 연구', '순간이동 연구', '무한동력 연구',
  '시간여행 연구', '동물 언어 번역 연구', '기억 삭제 연구', '사랑의 묘약 연구', '공중부양 연구',
]
export const catalog = [...businesses, ...research]

export function description(kind: number, level: number) {
  if (kind === 2) {
    if (level >= 18) return '은하계 공기 수출'
    if (level >= 15) return '오존층 분양·판매'
    if (level >= 10) return 'K-공기 해외 수출'
    return '동네 공기부터 전국의 맑은 공기까지 봉지에 담아 판매합니다.'
  }
  if (kind === 9) return '버스·지하철·택시·기차·비행기·배를 한 장의 교통카드로 환승합니다.'
  if (kind === 16) return '가수 없이 관객들의 떼창으로 완성하는 콘서트입니다.'
  return ''
}

export const maxLevel = 20
export const winsPerLevel = 3
export function unlocked(s: State, kind: number) {
  return Math.min(maxLevel, 1 + Math.floor((s.wins?.[kind] ?? 0) / winsPerLevel))
}

// Spread adjacent lanes across the random sequence, keeping a common market per round.
export function sharedOffer(round: number, lane: number) {
  let seed = Math.imul(round * capacities.length + lane, 0x9e3779b1)
  seed = Math.imul(seed ^ (seed >>> 16), 0x85ebca6b)
  seed ^= seed >>> 13
  return offer(lane, round + '-' + lane, () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
}

export function levelOffer(base: Offer, _round: number, s: State, r: number, selected?: number) {
  const kind = base.id - 1
  const top = unlocked(s, kind)
  const level = selected ?? top
  if (!Number.isInteger(level) || level < 1 || level > top) throw RangeError('잠긴 레벨')
  const lower = level < top
  // Preserve expected payout before applying wealth and lower-level penalties.
  const chance = Math.max(0.01, Math.round(base.p * 10000 * 0.9 ** (level - 1)) / 10000)
  const multiple = Math.round((base.f + (base.m - base.f) * base.p / chance) * 100) / 100
  const priced = quote({
    ...base, kind, level, lower, p: chance,
    m: lower ? (multiple - 1) / 2 + 1 : multiple,
    time: lower ? base.time * 2 : base.time,
    max: lower && base.max ? Math.floor(base.max / 2) : base.max,
    ratio: lower && base.ratio ? base.ratio / 2 : base.ratio,
  }, r)
  return { ...base, ...priced, kind, level, lower, top, name: catalog[kind] + ' Lv.' + level }
}
