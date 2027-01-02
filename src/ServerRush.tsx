import { useEffect, useRef, useState } from 'react'
import { flush, game, rememberRush, rushRequest } from './cloud'
import { type Pair, activePair, roundMs, rushClock } from './rush'
import { remainingCut, speed } from './engine'

type Exit = (handler: (() => void) | null) => void
type Round = NonNullable<Awaited<ReturnType<typeof rushRequest>>>

export default function ServerRush({ index, exit, close, leave }: {
  index: number; exit: Exit; close: () => void; leave: () => void
}) {
  const [frame, draw] = useState<{
    ms: number; seq: number; seconds: number; count: number; pair?: Pair
  }>()
  const [error, fail] = useState('')
  const [waiting, wait] = useState(true)
  const ref = useRef<{
    round: Round; elapsed: (now: number) => number; preview: typeof game.state
  } | null>(null)
  const busy = useRef(false)
  const leaving = useRef(false)
  const began = useRef(false)

  useEffect(() => {
    function done() {
      game.pause(false)
      exit(null)
      close()
    }
    async function send(renew: boolean) {
      if (busy.current) return
      busy.current = true
      wait(true)
      fail('')
      try {
        if (!ref.current) {
          game.sync()
          game.pause(true)
          if (!await flush()) throw Error('sync')
        }
        const next = await rushRequest(index, ref.current?.round.record, renew)
        if (!next) return done()
        ref.current = {
          round: next, elapsed: rushClock(next.schedule.startMs, performance.now()),
          preview: structuredClone(game.state),
        }
        rememberRush(next.record)
        if (leaving.current || document.hidden) {
          busy.current = false
          return void send(false)
        }
        draw(undefined)
        wait(false)
      } catch {
        leaving.current = true
        fail(ref.current ? '정산 확인 실패 · 다시 시도하거나 서버 기록을 불러와 주세요.'
          : '시작하지 못했습니다. 서버 연결과 저장 상태를 확인해 주세요.')
      } finally {
        busy.current = false
      }
    }
    function leave() {
      leaving.current = true
      if (!busy.current) {
        if (ref.current) void send(false)
        else done()
      }
    }
    exit(leave)
    if (!began.current) {
      began.current = true
      void send(false)
    }
    function hidden() { if (document.hidden) leave() }
    document.addEventListener('visibilitychange', hidden)
    window.addEventListener('pagehide', leave)
    const timer = setInterval(() => {
      const r = ref.current
      if (!r || busy.current || leaving.current || document.hidden) return
      const ms = r.elapsed(performance.now())
      r.preview.now = game.state.now + ms / 60000
      if (!remainingCut(r.preview, r.preview.slots[index]!)) leave()
      else if (ms >= roundMs) void send(true)
      else {
        const { clicks } = r.round.record
        const events = r.round.schedule.events
        const seq = activePair(events, ms, clicks.at(-1)?.seq ?? -1)
        const seconds = Math.round((game.state.slots[index]!.end-r.preview.slots[index]!.end)*60)
        draw({ms,seq,seconds,count:clicks.length,pair:events[seq]})
      }
    }, 25)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', hidden)
      window.removeEventListener('pagehide', leave)
      exit(null)
    }
  }, [index, exit, close])

  if (error) return <div role="alert"><p>{error}</p>
    <button onClick={leave}>{frame ? '정산 재시도' : '닫기'}</button>
    <button onClick={() => location.reload()}>서버 기록 불러오기</button></div>
  if (waiting || !frame) return <p role="status">서버와 동기화 중…</p>
  const {ms,seq,pair,seconds,count} = frame
  function collect(cell: number, timestamp: number) {
    const r = ref.current
    if (!r || !pair) return
    const { preview, elapsed, round: { record, schedule } } = r
    const slot = preview.slots[index]!
    const last = () => record.clicks.at(-1)?.seq ?? -1
    const at = elapsed(timestamp)
    if (busy.current || leaving.current || seq !== activePair(schedule.events, at, last())) return
    preview.now = game.state.now + at/60000
    if (!remainingCut(preview, slot) || !speed(preview,index,(cell===pair.minus?1:-1)*pair.seconds/60)) return
    record.clicks.push({seq,cell,at})
    try { rememberRush(record) } catch { leave() }
    draw({...frame!,pair:undefined,count:record.clicks.length})
  }
  return <>
    <div className="line"><b>예상 단축 {seconds}초</b><span>{count}회 선택</span></div>
    <p>다음 정산까지 {Math.max(0, Math.ceil((roundMs-ms)/1000))}초 · −를 누르세요.</p>
    <div className="field" style={{gridTemplateColumns:'repeat(3,1fr)',gridTemplateRows:'repeat(4,1fr)'}}>
      {pair && [pair.minus,pair.plus].map(cell =>
        <button key={seq+':'+cell} className={'orb grade'+pair.grade}
          style={{gridColumn:cell%3+1,gridRow:Math.floor(cell/3)+1}}
          onPointerDown={e=>{if(e.button===0)collect(cell,e.timeStamp)}}
          onClick={e=>{if(e.detail===0)collect(cell,e.timeStamp)}}>
          {cell===pair.minus?'−':'+'}{pair.seconds>=60?pair.seconds/60+'분':pair.seconds+'초'}
          <i style={{transform:'scaleX('+Math.max(0,(pair.at+pair.life-ms)/pair.life)+')'}} />
        </button>)}
    </div>
    <button className="yellow" onClick={leave}>정산하고 나가기</button>
  </>
}
