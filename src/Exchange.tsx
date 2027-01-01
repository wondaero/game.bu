import { adUnit, rewardedAd } from './reward'
import { useEffect, useState, useRef } from 'react'
import {
  badges,
  benefit,
  counts,
  draw,
  effect,
  penalty,
  ranks,
  tickets,
} from './market'
import { timeBudget, type State } from './engine'

export function Guide({ s }: { s: State }) {
  const sets = counts(s)
  return (
    <>
      <p>
        진행 중인 투자에서 같은 뱃지를 2 / 3 / 5개 모으면 해당 뱃지 상품에
        적용됩니다. 수익과 확률은 정산 시, 시간은 조합을 만들 때 남은 시간에
        적용됩니다.
      </p>
      {badges.map((b, i) => (
        <div className="guide" key={b}>
          <b>
            {b} ×{sets[i]}
          </b>
          <span>
            {benefit(i)}
            {[2, 3, 5].map((n) => effect(i, n)).join(' / ')}
            {i >= 5 && i < 10 ? '%p' : '%'}
          </span>
        </div>
      ))}
      <h3>최고 등급 · {ranks[s.best]}</h3>
      {ranks.map((v, i) => (
        <div className="guide" key={v}>
          {i <= s.best ? '★' : '☆'} {v}
          <span>
            {i ? (10 ** (i + 3)).toLocaleString('ko-KR') : 0}원 · 최대 −{penalty(i)}
            %p
          </span>
        </div>
      ))}
      <p>기본 성공률 60% 미만은 차감 폭도 비례해 줄어듭니다. 원금 보장 상품에는 등급에 따른 성공률 감소가 적용되지 않습니다.</p>
    </>
  )
}

const title = (i: number) =>
  (tickets[i].all ? '전체' : '단일') + ' ' + tickets[i].minutes + '분'
export function Wallet({ s, save }: { s: State; save: () => void }) {
  const [message, set] = useState('')
  const [watching, watch] = useState(false)
  const alive = useRef(true)
  const test = import.meta.env.DEV && !adUnit
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  async function play() {
    watch(true)
    set('')
    try {
      let earned = false
      if (test) {
        for (let n = 5; n > 0; n--) {
          set('테스트 광고 · ' + n + '초 남음')
          await new Promise((resolve) => setTimeout(resolve, 1000))
          if (!alive.current) return
          if (document.hidden) {
            set('시청 중단 · 미지급')
            return
          }
        }
        earned = true
      } else earned = await rewardedAd()
      if (!alive.current) return
      const i = earned ? draw(s) : -1
      set(i >= 0 ? '🎉 ' + title(i) + ' 쿠폰 획득!' : '지급된 쿠폰이 없습니다.')
      if (i >= 0) save()
    } catch {
      set('광고를 불러오지 못했습니다.')
    } finally {
      watch(false)
    }
  }
  return (
    <>
      <p>
        완료 시 무작위 1장 · 보관 {s.wallet.length}/10
        <br />
        투자 상세에서 사용하세요. 쿠폰 전용 15%부터 줄이고 일반 50%까지 사용할
        수 있습니다. 필수 대기 35%는 실제 플레이로만 줄어듭니다. 초과분은
        사라집니다.
      </p>
      <button
        className="yellow"
        disabled={watching || s.wallet.length >= 10 || (!test && !adUnit)}
        onClick={play}
      >
        {test
          ? '테스트 광고 보고 뽑기'
          : adUnit
            ? '광고 보고 뽑기'
            : '광고 연결 준비 중'}
      </button>
      <p role="status">{message}</p>
      {tickets.map((t, i) => (
        <div className="guide" key={i}>
          {title(i)} · {t.weight}%
          <b>{s.wallet.filter((v) => v === i).length}장</b>
        </div>
      ))}
    </>
  )
}
export function Coupons({
  s,
  slot,
  onTicket,
}: {
  s: State
  slot: number
  onTicket: (i: number) => void
}) {
  return (
    <div className="coupons">
      {tickets.map((t, i) => {
        const pos = s.wallet.indexOf(i)
        return pos < 0 ? null : (
          <button
            key={i}
            disabled={
              !s.slots.some(
                (x, j) =>
                  x && (t.all || j === slot) && timeBudget(s, x).coupon > 0,
              )
            }
            onClick={() => {
              if (
                confirm(
                  title(i) +
                    ' 단축 쿠폰을 사용할까요? 한도를 넘는 시간은 사라집니다.' +
                    (t.all ? ' 모든 투자에 적용됩니다.' : ''),
                )
              )
                onTicket(pos)
            }}
          >
            🎟 {title(i)} 사용
          </button>
        )
      })}
    </div>
  )
}
