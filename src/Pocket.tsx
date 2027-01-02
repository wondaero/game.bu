import { edition, issueDay, signed } from './economy'
import { stages } from './stages'
import { Paper } from './Paper'
import { Install } from './Install'
import { Account } from './Account'
import { lazy, Suspense, useCallback, useEffect, useRef, useReducer, useState } from 'react'
import { config as c } from './config'
import {
  advance,
  assets,
  buy,
  adjust,
  canPlace,
  grant,
  place,
  redeem,
  price,
  remainingCut,
  timeBudget,
  updateBoard,
  hit,
  stats,
  type Product,
} from './engine'
import { useExchange } from './useExchange'
import { Guide, Wallet, Coupons } from './Exchange'
import {
  badges,
  bounds,
  counts,
  rank,
  ranks,
  penalty,
  businesses,
  description,
  levelOffer,
  maxLevel,
  winsPerLevel,
  type Offer,
} from './market'
import { game, owner, nickname, syncStatus, hasConflict } from './cloud'
import { Pixel, Scene } from './Art'
const money = (v: number) => v.toLocaleString('ko-KR') + '원'
function time(v: number) {
  const n = Math.max(0, Math.ceil(v))
  return (
    [n >= 60 ? Math.floor(n / 60) + '시간' : '', n % 60 ? (n % 60) + '분' : '']
      .join(' ')
      .trim() || '0분'
  )
}
const pct = (n: number) => +(100 * n).toFixed(2) + '%'
const condition = (p: Product) =>
  p.ratio
    ? '현금의 ' + p.ratio + '%'
    : p.max
      ? p.min === 1
        ? money(p.max) + ' 이하'
        : p.min.toLocaleString() + '~' + money(p.max)
      : money(p.min) + ' 이상'
const paths = {
  history: 'M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l4 2',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
  market: 'M3 10l2-7h14l2 7q-2 4-6 0-3 4-6 0-4 4-6 0M5 12v9h14v-9M10 21v-6h4v6',
  slots: 'M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v6H3zM14 15h7v6h-7z',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3',
  book: 'M12 6Q8 3 3 5v14q5-2 9 1 4-3 9-1V5q-5-2-9 1v14',
}
function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  )
}

const configured =
  import.meta.env.VITE_SUPABASE_URL &&
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
function Details({ p }: { p: Product }) {
  return (
    <>
      <div className="line">
        <span>투자 조건</span>
        <strong>{condition(p)}</strong>
      </div>
      <div className="line">
        <span>성공 확률</span>
        <strong>{pct(p.p)}</strong>
      </div>
      <div className="returns">
        <span>성공 ×{Number(p.m.toFixed(3))}</span>
        <span>실패 ×{p.f.toFixed(2)}</span>
      </div>
    </>
  )
}
const ServerRush = lazy(() => import('./ServerRush'))

export default function Pocket() {
  const [, render] = useReducer((x) => x + 1, 0)
  const [panel, open] = useState<string | Offer>('')
  const [query, search] = useState('')
  const [order, sortBy] = useState('기본순')
  const [category, filterBy] = useState('전체')
  const [selected, selectLevel] = useState<number>()
  const [amount, set] = useState('')
  const [seen, read] = useState(game.state.history[0]?.id ?? 0)
  const s = game.state
  const taps = useRef({ at: 0, count: 0 })
  function secret() {
    if (owner) return
    const now = performance.now()
    const t = taps.current
    t.count = now - t.at > c.tapGap ? 1 : t.count + 1
    t.at = now
    if (t.count >= c.taps) {
      open('개발자 패널')
      t.count = 0
    }
  }
  const results = s.history.filter((x) => x.id > seen)

  const active = s.slots.filter(Boolean).length
  const [slot, setSlot] = useState(0)
  const night = panel === '절전 모드'
  const rushExit = useRef<(() => void) | null>(null)
  const bindExit = useCallback((fn: (() => void) | null) => { rushExit.current = fn }, [])
  const [serverSlot, setServerSlot] = useState<number | null>(null)
  const finishRush = useCallback(() => {
    setServerSlot(null)
    open('')
  }, [])
  const exchange = useExchange(night || serverSlot !== null)
  const close = () => {
    if (rushExit.current) return rushExit.current()
    if (!exchange.busy) finishRush()
  }
  useEffect(() => game.listen(render, night ? 1000 : c.tickMs), [night])
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape' && !exchange.busy) {
        if (rushExit.current) rushExit.current()
        else finishRush()
      }
    }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  }, [exchange.busy, finishRush])
  if (hasConflict())
    return (
      <main>
        <aside>
          다른 기기에서 저장한 기록이 있습니다. 이 기기의 변경 사항은 서버에
          반영되지 않았습니다.
        </aside>
        <button onClick={() => location.reload()}>
          서버 기록 다시 불러오기
        </button>
      </main>
    )
  if (night) return <NightClock close={close} />
  function act(fn: () => void) {
    game.sync()
    fn()
    game.save()
    render()
  }

  const r = rank(assets(s))
  const sets = counts(s)
  const round = exchange.expires / 7200000 - 1
  const day = issueDay(exchange.now ?? 0)
  const issue = edition(day)
  const priceFor = (item: Offer, lv?: number) =>
    levelOffer(item, round, s, r, lv, issue.changes[item.id - 1].total)
  const listings = exchange.items
    .filter((x) => !x.joined)
    .map(x => priceFor(x))
  const visibleItems = listings.filter(item =>
    (category === '전체' || (item.kind < businesses.length ? '사업' : '연구') === category) &&
    (item.name + stages[item.kind][item.level - 1]).replaceAll(' ', '').toLowerCase()
      .includes(query.replaceAll(' ', '').toLowerCase()))
    .sort((a, b) => {
      switch (order) {
        case '성공률순': return b.p - a.p
        case '배수순': return b.m - a.m
        case '짧은 시간순': return a.time - b.time
        case '최소 금액순': return a.min - b.min
        case '호재순': return issue.changes[b.kind].total - issue.changes[a.kind].total
        default: return a.kind - b.kind
      }
    })
  const base = typeof panel === 'object'
    ? exchange.items.find(x => x.key === panel.key && !x.joined)
    : undefined
  const p = base ? priceFor(base, selected) : null
  const value = p?.ratio ? bounds(p, s.cash)[0] : +amount
  const unavailable = !p
    ? ''
    : bounds(p, s.cash)[1] < p.min
      ? '투자 한도가 최소 금액보다 작습니다'
    : exchange.busy
      ? '참여 중…'
      : !listings.some((x) => x.key === p.key)
        ? '마감된 상품입니다'
        : active === s.slots.length
          ? '빈 슬롯이 없습니다'
          : s.recover
            ? '복구 대기 중'
            : !canPlace(s, p, value)
              ? '투자 금액을 확인하세요'
              : ''
  return (
    <main>
      <header>
        <button className="brand" onClick={secret}>
          <Pixel n={6} />
          부: 100원으로 어디까지?
        </button>
        <nav>
          {configured && <button onClick={() => open('계정')}>계정</button>}
          <button onClick={() => open('뱃지 도감')}>
            <Icon name="book" />
            도감
          </button>
          <button onClick={() => open('투자 기록')}>
            <Icon name="history" />
            기록
          </button>
        </nav>
      </header>
      {game.warning && <aside>{game.warning}</aside>}
      <section
        className="hero"
        style={{
          background: [
            '#a6e2ff',
            '#b9f6da',
            '#c2edff',
            '#d7dbff',
            '#fed6b0',
            '#ffd5ea',
            '#e0caff',
            '#fae393',
            '#ffbe95',
            '#ffdc60',
          ][r],
        }}
      >
        <Scene rank={r} />
        {sets.some((n) => n >= 2) && (
          <div className="aura">
            {sets.map((n, i) =>
              n >= 2 ? <span key={i}>{badges[i].split(' ')[0]}</span> : null,
            )}
          </div>
        )}

        <div className="balance">
          <div className="caption">
            <Pixel n={6} />
            {nickname ? nickname + '님의' : ranks[r] + ' ·'} 보유 현금
          </div>
          <h1>{money(s.cash)}</h1>
          <div className="summary">
            <span>
              총자산 <b>{money(assets(s))}</b>
            </span>
            <span>
              파산 <b>{s.failures}회</b>
            </span>
          </div>
        </div>
      </section>
      <div className="perks">
        <button onClick={() => open('뱃지 도감')}>
          ★ {ranks[r]} · 위험 투자 최대 −{penalty(r)}%p
        </button>
        <button onClick={() => open('절전 모드')}>☾ 절전</button>
        <button onClick={() => open('시간 쿠폰')}>
          🎟 쿠폰 {s.wallet.length}/10
        </button>
      </div>
      {sets.some((n) => n >= 2) && (
        <div className="sets">
          세트 발동{' '}
          {sets.map((n, i) =>
            n >= 2 ? (
              <b key={i}>
                {badges[i]} ×{n}
              </b>
            ) : null,
          )}
        </div>
      )}
      {s.recover > 0 && (
        <aside>
          파산 · 화면을 켜 두면 {time(s.recover - s.now)} 후 {money(c.initial)}{' '}
          복구
        </aside>
      )}
      <section>
        <h2>
          <Icon name="slots" />
          투자 슬롯{' '}
          <small>
            {active}/{s.slots.length}
          </small>
          <button className="add" onClick={() => open('슬롯 구매')}>
            ＋ 슬롯 구매
          </button>
        </h2>
        <div className="slots">
          {s.slots.map((x, i) =>
            x ? (
              <article key={i}>
                <div className="line">
                  <b>
                    {x.product.name} · {money(x.amount)}
                  </b>
                  <strong>{time(x.end - s.now)} 남음</strong>
                </div>
                <progress
                  value={x.product.time - x.end + s.now}
                  max={x.product.time}
                />
                <button
                  className="yellow"
                  onClick={() => {
                    setSlot(i)
                    open('투자 상세')
                  }}
                >
                  투자 상세 ·{' '}
                  {remainingCut(s, x) > 0 ? (
                    <TimeLabel />
                  ) : x.product.limit ? (
                    '시간 조작 종료'
                  ) : (
                    '시간 조작 불가'
                  )}
                </button>
              </article>
            ) : (
              <button
                key={i}
                className="empty"
                onClick={() =>
                  document
                    .getElementById('market')
                    ?.scrollIntoView({ behavior: 'smooth' })
                }
              >
                <b>＋</b>시장에서 투자할 상품을 선택하세요
              </button>
            ),
          )}
        </div>
      </section>
      <section id="market">
        <h2>
          <Icon name="market" />
          투자 시장 <small>{visibleItems.length}</small>
          <span className="timer">
            <Icon name="clock" />
            {exchange.expires
              ? time(exchange.remaining ?? 0) + ' 후 교체'
              : '연결 중'}
          </span>
        </h2>
        {exchange.local && (
          <aside>개인 시장 · 로그인하면 공유 시장에 참여할 수 있습니다.</aside>
        )}
        {owner && (
          <div className="line">
            <strong>공유 시장</strong>
            <span>{syncStatus() || '계정 동기화됨'}</span>
          </div>
        )}
        {exchange.error && !panel && <aside>{exchange.error}</aside>}
        {exchange.expires > 0 && !listings.length && (
          <p>모두 참여했습니다. 다음 교체를 기다려 주세요.</p>
        )}
        {exchange.now !== undefined && <Paper day={day} />}
        <div className="market-tools">
          <input type="search" aria-label="상품 검색" placeholder="상품·성장 단계 검색"
            value={query} onChange={e => search(e.target.value)} />
          <select aria-label="상품 정렬" value={order} onChange={e => sortBy(e.target.value)}>
            {['기본순','성공률순','배수순','짧은 시간순','최소 금액순','호재순'].map(o =>
              <option key={o}>{o}</option>)}
          </select>
        </div>
        <div className="market-tabs" role="group" aria-label="상품 분류">
          {['전체', '사업', '연구'].map(label => (
            <button key={label} aria-pressed={label === category}
              onClick={() => filterBy(label)}>{label}</button>
          ))}
        </div>
        {!!listings.length && !visibleItems.length && <p>조건에 맞는 상품이 없습니다.</p>}
        <div className="grid">
          {visibleItems.map((item) => {
            const lock = bounds(item, s.cash)[0] > s.cash
            return (
              <button
                className="card"
                key={item.key}
                onClick={() => {
                  exchange.clear()
                  set(String(bounds(item, s.cash)[0]))
                  selectLevel(undefined)
                  open(item)
                }}
              >
                <strong>{item.name}</strong>
                <small className="stage">{stages[item.kind][item.level - 1]} · 순수익 {signed(issue.changes[item.kind].total)}</small>
                <div className="chips">
                  {item.tags.map((i) => (
                    <b
                      key={i}
                      className={
                        'kind' + Math.floor(i / 5) + (i === 4 ? ' jewel' : '')
                      }
                    >
                      {badges[i]}
                    </b>
                  ))}
                </div>
                <div className="places">
                  <strong>{time(item.time)}</strong>
                  <span>
                    {item.capacity
                      ? item.taken +
                        '/' +
                        item.capacity +
                        '명 · 잔여 ' +
                        (item.capacity - item.taken)
                      : '인원 무제한'}
                  </span>
                </div>
                <Details p={item} />
                <div className={'cta ' + (lock ? 'locked' : '')}>
                  {lock ? (
                    <>
                      <Icon name="lock" />
                      현금 부족
                    </>
                  ) : (
                    '투자하기'
                  )}
                </div>
              </button>
            )
          })}
        </div>
      </section>
      <footer>
        <Install />
        화면이 보이는 동안에만 시간이 흐릅니다.
        <br />
        <small>빌드 {import.meta.env.VITE_BUILD_ID}</small>
      </footer>
      {panel && (
        <div className="overlay" onClick={close}>
          <div
            className={panel === '투자 상세' ? 'sheet rush' : 'sheet'}
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <h2>
              {p ? p.name : typeof panel === 'object' ? '마감된 상품입니다' : panel}
              <button aria-label="닫기" onClick={close}>
                ✕
              </button>
            </h2>
            {panel === '계정' && <Account />}
            {panel === '투자 상세' && (serverSlot !== null
              ? <Suspense fallback={<p>시간 조작 준비 중…</p>}>
                  <ServerRush index={serverSlot} exit={bindExit} close={finishRush} leave={close} />
                </Suspense>
              : <Rush index={slot} close={close} begin={() => setServerSlot(slot)} />)}
            {p && base && (
              <>
                <label className="line">
                  투자 레벨
                  <select value={p.level} disabled={exchange.busy} onChange={e => {
                    const level = Number(e.target.value)
                    const next = priceFor(base, level)
                    selectLevel(level)
                    set(String(bounds(next, s.cash)[0]))
                  }}>
                    {Array.from({ length: p.top }, (_, i) => p.top - i).map(lv =>
                      <option key={lv} value={lv}>Lv.{lv}{lv === p.top ? ' · 최고' : ''}</option>)}
                  </select>
                </label>
                <p className="stage" key={p.level}>{stages[p.kind][p.level - 1]}</p>
                <p>오늘의 순수익 {signed(issue.changes[p.kind].total)} 반영 ·
                  경기 {signed(issue.changes[p.kind].cycle)} / 계절 {signed(issue.changes[p.kind].seasonal)} /
                  뉴스 {signed(issue.changes[p.kind].news)} / 특집 {signed(issue.changes[p.kind].event)}</p>
                {description(p.kind, p.level) && <p>{description(p.kind, p.level)}</p>}
                <small>{p.top === maxLevel ? '최대 레벨 달성' :
                  '다음 레벨까지 성공 ' + (winsPerLevel - (s.wins?.[p.kind] ?? 0) % winsPerLevel) + '회'}</small>
                {p.lower && <aside>하위 레벨 · 성공 순수익과 투자 한도는 절반, 시간은 2배입니다.</aside>}
                <div className="chips">{p.tags.map(i => <b key={i} className={'kind' + Math.floor(i / 5)}>{badges[i]}</b>)}</div>
                <p>
                  {p.capacity ? p.capacity + '명 한정' : '인원 무제한'} ·{' '}
                  {time(p.time)} ·{' '}
                  {p.limit ? '일반 50% · 쿠폰 포함 최대 65%' : '시간 조작 불가'}
                </p>
                <Details p={p} />
                <small>현재 최대 {money(bounds(p, s.cash)[1])}</small>
                {exchange.error && <aside>{exchange.error}</aside>}
                <details className="more">
                  <summary>뱃지별 세트 효과 보기</summary>
                  <Guide s={s} />
                </details>
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    game.sync()
                    if (
                      unavailable ||
                      !canPlace(s, p, value) ||
                      r !== rank(assets(s))
                    )
                      return
                    const quotedCash = s.cash
                    void exchange
                      .join(
                        p.key,
                        () => {
                          if (place(s, p, value, quotedCash)) {
                            game.save()
                            close()
                            window.scrollTo(0, 0)
                          }
                        },
                        (next) => place(next, p, value, quotedCash),
                      )
                      .then((ok) => {
                        if (ok) {
                          close()
                          window.scrollTo(0, 0)
                        }
                      })
                  }}
                >
                  <label htmlFor="amount">
                    투자 금액 (원) · 보유 {money(s.cash)}
                  </label>
                  <div className="line">
                    <input
                      id="amount"
                      inputMode="numeric"
                      readOnly={!!p.ratio}
                      value={p.ratio ? value : amount}
                      onChange={(e) => set(e.target.value.replace(/\D/g, ''))}
                    />
                    <button
                      type="button"
                      onClick={() => set(String(bounds(p, s.cash)[1]))}
                    >
                      최대
                    </button>
                  </div>
                  <button className="yellow" disabled={!!unavailable}>
                    {unavailable || money(value) + ' 투자하기'}
                  </button>
                </form>
              </>
            )}
            {panel === '슬롯 구매' && (
              <>
                <p>
                  동시에 투자할 수 있는 슬롯이 하나 늘어납니다. 구매 후 총자산이
                  투자 조건보다 적으면 파산합니다.
                </p>
                <button
                  className="yellow"
                  disabled={s.cash < price(s) || !!s.recover}
                  onClick={() =>
                    act(() => {
                      buy(s)
                      close()
                    })
                  }
                >
                  {money(price(s))} ·{' '}
                  {s.cash < price(s) ? '현금 부족' : '구매하기'}
                </button>
              </>
            )}
            {panel === '뱃지 도감' && <Guide s={s} />}
            {panel === '시간 쿠폰' && <Wallet s={s} save={game.save} />}
            {panel === '투자 기록' &&
              (s.history.length ? (
                s.history.map((x) => (
                  <p key={x.id} className="line">
                    {x.name} {money(x.amount)} {x.promotion}
                    <b>
                      {x.success ? '성공' : '실패'} · {money(x.paid)} 수령
                    </b>
                  </p>
                ))
              ) : (
                <p>아직 완료한 투자가 없습니다.</p>
              ))}
            {panel === '개발자 패널' && (
              <>
                <div className="tools">
                  {c.fast.map((v) => (
                    <button key={v} onClick={() => act(() => advance(s, v))}>
                      +{time(v)}
                    </button>
                  ))}
                  <button onClick={() => act(() => grant(s))}>
                    +{money(c.grant)}
                  </button>
                  <button
                    onClick={() => {
                      if (
                        confirm(
                          '투자, 보유 자산, 도감과 기록을 모두 지우고 처음부터 시작할까요?',
                        )
                      )
                        act(() => {
                          game.reset()
                          read(0)
                          close()
                        })
                    }}
                  >
                    저장 초기화
                  </button>
                </div>
                <p>상품 · 시간당 기대 수익 / 성장률 g</p>
                {listings.map((v) => (
                  <div key={v.id} className="line">
                    {v.name}
                    <b>
                      {pct(stats(v).r)} / {pct(stats(v).g)}
                    </b>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      )}
      {results.length > 0 && (
        <button
          className="toast"
          role="status"
          onClick={() => read(results[0].id)}
        >
          {results.map((x) => (
            <div key={x.id}>
              {x.promotion && <strong className="promotion">★ 성장! {x.promotion}</strong>}
              {x.name} {x.success ? '성공!' : '실패'} · {money(x.paid)} 수령　✕
            </div>
          ))}
        </button>
      )}
    </main>
  )
}

function duration(minutes: number) {
  const seconds = Math.round(Math.max(0, minutes) * 60)
  return (
    [
      seconds >= 60 ? time(Math.floor(seconds / 60)) : '',
      seconds % 60 ? (seconds % 60) + '초' : '',
    ]
      .filter(Boolean)
      .join(' ') || '0초'
  )
}

function change(saved: number) {
  return (saved > 0 ? '−' : saved < 0 ? '+' : '') + duration(Math.abs(saved))
}

function Rush({ index, close, begin }: { index: number; close: () => void; begin: () => void }) {
  const [playing, start] = useState(false)
  const [score, setScore] = useState({ total: 0, count: 0, last: 0 })
  const [, draw] = useReducer((n) => n + 1, 0)
  const s = game.state,
    x = s.slots[index],
    rules = c.click
  const available = !!x && remainingCut(s, x) > 0
  useEffect(() => {
    if (!playing || !available) return
    function tick() {
      if (document.visibilityState !== 'visible') return
      game.sync()
      updateBoard(game.state, index)
      draw()
    }
    tick()
    const timer = setInterval(tick, rules.frameMs)
    return () => clearInterval(timer)
  }, [playing, available, index, rules.frameMs])
  if (!x)
    return (
      <>
        <p>투자가 완료되었습니다.</p>
        <button className="yellow" onClick={close}>
          시장으로 돌아가기
        </button>
      </>
    )
  const p = x.product
  const budget = timeBudget(s, x)
  return (
    <>
      <div className="product">
        <div>
          <small>{money(x.amount)}</small>
          <h3>{p.name}</h3>
        </div>
      </div>
      <div className="line">
        <b>{duration(x.end - s.now)} 남음</b>
        <span>오토 1배속</span>
      </div>
      <progress max={p.time} value={Math.max(0, p.time - x.end + s.now)} />
      {!playing ? (
        <>
          <Details p={adjust(p, counts(s))} />
          <div className="line">
            <span>일반 단축</span>
            <b>{duration(budget.manual)}</b>
          </div>
          <div className="line">
            <span>필수 대기</span>
            <b>{duration(budget.wait)}</b>
          </div>
          <div className="line">
            <span>쿠폰 전용</span>
            <b>{duration(budget.reserved)}</b>
          </div>
          <Coupons
            slot={index}
            s={s}
            onTicket={(pos) => {
              game.sync()
              if (s.slots[index] === x && redeem(s, pos, index)) {
                game.save()
                draw()
              }
            }}
          />
          <p>
            {available
              ? '같은 색 두 버튼 중 −를 누르세요. +는 직접 줄인 시간을 되돌립니다.'
              : p.limit
                ? '시간 조작이 종료되었습니다.'
                : '시간 조작이 불가능한 상품입니다.'}
          </p>
          {available && (
            <>
              <p>
                쿠폰은 전용 시간부터 줄이고 남는 만큼 일반 단축에 적용됩니다.
              </p>
              {owner && <small>서버가 시작 시각과 5분간의 버튼 일정을 발급합니다. 5분마다 또는 나갈 때 선택한 칸과 클릭 시점을 서버에서 검증해 단축 시간을 확정합니다.</small>}
              <button className="yellow" onClick={() => owner ? begin() : start(true)}>
                <TimeLabel />
              </button>
            </>
          )}
        </>
      ) : (
        <>
          <div className="line">
            <b>이번 변화 {change(score.total)}</b>
            <span>{score.count}회 선택</span>
          </div>
          {available ? (
            <div
              className="field"
              style={{
                gridTemplateColumns: 'repeat(' + rules.columns + ',1fr)',
                gridTemplateRows: 'repeat(' + rules.rows + ',1fr)',
              }}
            >
              {x.board?.targets.map((t) => {
                const r = rules.rewards[t.grade]
                function collect() {
                  game.sync()
                  const saved = hit(s, index, t)
                  if (!x?.board?.targets.includes(t)) {
                    game.saveHit()
                    setScore((old) => ({
                      total: old.total + saved,
                      last: saved,
                      count: old.count + 1,
                    }))
                  }
                }
                return (
                  <button
                    key={t.expires + ':' + t.cell}
                    className={'orb grade' + t.grade}
                    style={{
                      gridColumn: (t.cell % rules.columns) + 1,
                      gridRow: Math.floor(t.cell / rules.columns) + 1,
                    }}
                    onPointerDown={(e) => {
                      if (e.button === 0) collect()
                    }}
                    onClick={(e) => {
                      if (e.detail === 0) collect()
                    }}
                  >
                    {t.sign === 1 ? '+' : '−'}
                    {duration(r.seconds / 60)}
                    <i
                      style={{
                        transform:
                          'scaleX(' +
                          Math.max(
                            0,
                            ((t.expires - s.now) * 60000) / r.lifeMs,
                          ) +
                          ')',
                      }}
                    />
                  </button>
                )
              })}
            </div>
          ) : (
            <p>시간 조작이 종료되었습니다. 오토로 계속 진행합니다.</p>
          )}
          <div className="line">
            <strong key={score.count} className="gain">
              {score.count ? change(score.last) : '−를 누르세요'}
            </strong>
            <span>한도 {duration(remainingCut(s, x))} 남음</span>
          </div>
          <button className="yellow" onClick={close}>
            나가기
          </button>
        </>
      )}
    </>
  )
}

function TimeLabel() {
  return (
    <span style={{ whiteSpace: 'nowrap' }}>
      <svg
        aria-hidden="true"
        width="25"
        height="22"
        viewBox="0 0 28 24"
        style={{ verticalAlign: 'middle' }}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="10" cy="10" r="8.5" fill="#fffdf4" />
        <path d="M10 5v5l3 2" fill="none" />
        <path
          d="M22 7a5 5 0 0 0-6 6l-6 6a2 2 0 0 0 3 3l6-6a5 5 0 0 0 7-6l-3.5 3-3-3Z"
          fill="#a6e2ff"
        />
      </svg>{' '}
      시간 조작
    </span>
  )
}

function NightClock({ close }: { close: () => void }) {
  const tap = useRef<number | null>(null)
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    let lock: WakeLockSentinel | undefined
    let disposed = false
    async function keepAwake() {
      if (document.hidden || !navigator.wakeLock || (lock && !lock.released))
        return
      try {
        const next = await navigator.wakeLock.request('screen')
        if (disposed) await next.release()
        else lock = next
      } catch {
        // The system can decline a wake lock in battery saver mode.
      }
    }
    void keepAwake()
    document.addEventListener('visibilitychange', keepAwake)
    return () => {
      disposed = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', keepAwake)
      void lock?.release()
    }
  }, [])
  const s = game.state
  const ends = s.slots.flatMap((x) => (x ? [x.end] : []))
  return (
    <button
      className="night-clock"
      aria-label="절전 모드 해제"
      onDoubleClick={close}
      onClick={(e) => {
        if (
          e.detail === 0 ||
          (tap.current !== null && e.timeStamp - tap.current < 400)
        )
          close()
        tap.current = e.timeStamp
      }}
    >
      <span
        style={{
          transform: 'translateY(' + ((now.getMinutes() % 5) - 2) * 2 + 'vh)',
        }}
      >
        <time>{now.toTimeString().slice(0, 5)}</time>
        {now.toLocaleDateString('ko-KR', {
          month: 'long',
          day: 'numeric',
          weekday: 'long',
        })}
        <p>
          {money(assets(s))} · 투자 {ends.length}/{s.slots.length}
        </p>
        {ends.length > 0 && (
          <p>다음 만기 {duration(Math.min(...ends) - s.now)}</p>
        )}
        <small className="tap-hint">화면을 두 번 탭하여 해제</small>
        <small className="click-hint">
          화면을 더블클릭하거나 Esc를 눌러 해제
        </small>
      </span>
    </button>
  )
}
