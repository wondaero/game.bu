import { useState } from 'react'
import { dateLabel, edition, sectors, signed } from './economy'
import { dailyStories } from './news'
import { catalog } from './market'

export function Paper({ day }: { day: number }) {
  const [ago, setAgo] = useState(0)
  const issue = edition(day - ago)
  const stories = dailyStories(issue.day)
  return (
    <details className="paper">
      <summary>
        <b>부일보</b> {dateLabel(day)} · 매일 오전 6시 발행
        <strong>{edition(day).special || dailyStories(day)[0].title}</strong>
      </summary>
      <div className="line">
        <button disabled={ago >= 6} onClick={() => setAgo(ago + 1)}>전날</button>
        <b>{dateLabel(issue.day)} · {issue.season}</b>
        <button disabled={!ago} onClick={() => setAgo(ago - 1)}>다음 날</button>
      </div>
      <small>가상 경제 뉴스 · 한국 시간 기준 · 신규 계약의 성공 순수익에 적용</small>
      {issue.special && <p className="special">주간 특집 · {issue.special} · {sectors[issue.focus]} 분야 +18%</p>}
      {stories.map(({kind, title, body, news}) =>
        <article key={kind}>
          <small>{catalog[kind]} · 뉴스 효과 {signed(news)}</small>
          <h3>{title}</h3>
          <p>{body}</p>
        </article>)}
      <details>
        <summary>상품별 경기와 최종 순수익 변동</summary>
        {issue.changes.map(({kind, cycle, total}) => (
          <p key={kind} className="line">{catalog[kind]}
            <span>{cycle > 0 ? '호황' : cycle < 0 ? '불황' : '보통'} · {signed(total)}</span>
          </p>
        ))}
      </details>
    </details>
  )
}
