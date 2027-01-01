// Catalog order. Success %, payout including principal, refund %, minutes,
// minimum, initial ceiling, industry and strongest season (spring = 0).
export const sectors = ['생활', '환경', '상상', '교육', '기술', '생명']
export const profiles = [
  [100,1.06,100,2,1,500,0,0],
  [87,1.24,50,10,5,3000,1,1],
  [96,1.15,80,5,1,1500,1,0],
  [92,1.19,60,8,5,2500,0,3],
  [46,2.35,20,30,50,50000,2,3],
  [68,1.65,35,20,25,20000,2,3],
  [78,1.44,45,18,20,12000,1,1],
  [98,1.09,90,4,1,800,0,3],
  [26,4.4,10,45,100,90000,2,2],
  [88,1.39,70,60,100,150000,0,2],
  [86,1.23,55,12,10,5000,3,3],
  [90,1.18,65,6,5,1800,3,0],
  [82,1.29,50,15,15,6500,3,1],
  [75,1.36,45,9,10,4000,3,2],
  [55,1.74,30,3,1,1000,3,0],
  [32,3.9,25,120,500,1000000,4,2],
  [64,1.85,40,40,50,80000,2,1],
  [38,2.96,10,25,50,60000,0,1],
  [93,1.15,75,4,1,1200,4,0],
  [25,5.5,20,180,1000,5000000,5,0],
  [33,3.85,25,90,500,800000,4,1],
  [18,7.5,15,240,2000,20000000,4,2],
  [12,13,10,360,5000,80000000,4,3],
  [8,22,5,720,10000,200000000,4,3],
  [72,1.57,45,30,50,40000,5,0],
  [42,2.8,30,75,250,500000,5,2],
  [57,2.04,35,35,75,70000,5,0],
  [49,2.45,25,50,100,200000,4,1],
] as const

const dayMs = 86400000
// 06:00 KST is 21:00 UTC on the preceding date.
export const issueDay = (ms: number) => Math.floor((ms + 10800000) / dayMs)
export const dateLabel = (day: number) => new Date(day * dayMs).toISOString().slice(0,10)
export const signed = (n: number) => (n > 0 ? '+' : '') + n + '%'

const specials = [
  '전국민 사흘 연휴', '올해의 발명상 시상식', '도시 전체가 무대가 된 밤',
  '전국 학교 합동 체험 주간', '우주 박람회 개막', '숲속 생명 축제',
]
const phases = [0, 5, 10, 5, 0, -5, -10, -5]
export function edition(day: number) {
  const month = new Date(day * dayMs).getUTCMonth()
  const season = Math.floor(((month + 10) % 12) / 3)
  const week = Math.floor(day / 7)
  const focus = week % sectors.length
  const special = day % 7 === 0 ? specials[focus] : ''
  const changes = profiles.map((profile, kind) => {
    const industry = profile[6]
    const cycle = phases[(Math.floor(day / 3) + industry * 3) % phases.length]
    const seasonal = [6,0,-4,0][(season - profile[7] + 4) % 4]
    const event = special && focus === industry ? 18 : 0
    return { kind, cycle, seasonal, event, news: 0, total: cycle + seasonal + event }
  })
  const stories = [12,-12,8,-8,day % 2 ? 15 : -15].map((impact, i) => {
    const news = Math.floor(day / 28) % 2 ? -impact : impact
    const kind = (day * 5 + i) * 11 % profiles.length
    changes[kind].news = news
    changes[kind].total += news
    return { kind, news }
  })
  return { day, changes, stories, special, focus, season: ['봄','여름','가을','겨울'][season] }
}
