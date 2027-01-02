import { marketPollMs } from './syncPolicy'
import { client, game, owner, joinCloud } from './cloud'
import type { State } from './engine'
import { useEffect, useState, useRef } from 'react'
import { capacities, offer, sharedOffer, type Offer } from './market'
type Listing = {
  now?: number
  remaining?: number
  items: Offer[]
  expires: number
  local?: boolean
}
function shared(data: {
  round: number
  now: number
  lanes: Pick<Offer, 'capacity' | 'taken' | 'joined'>[]
}): Listing {
  const expires = (data.round + 1) * 7200000
  const items = data.lanes
    .map((lane, i) => {
      return { ...sharedOffer(data.round, i), ...lane }
    })
    .filter((x) => !x.capacity || x.taken < x.capacity)
  return { items, expires, now: data.now, remaining: (expires - data.now) / 60000 }
}
export function useExchange(paused = false) {
  const [data, update] = useState<Listing>({ items: [], expires: 0 })
  const [busy, setBusy] = useState(false)
  const [error, fail] = useState('')
  const version = useRef(0)
  const pending = useRef(false)
  async function request(key?: string) {
    const id = ++version.current
    if (owner && client) {
      const result = await client
        .rpc('pocket_market')
        .abortSignal(AbortSignal.timeout(8000))
      if (result.error) throw result.error
      if (id === version.current) {
        update(shared(result.data))
        fail((old) => (old.startsWith('시장 연결') ? '' : old))
      }
      return true
    }
    const response = await fetch('/api/market' + (key ? '/' + key : ''), {
      method: key ? 'POST' : 'GET',
      headers: { 'X-Pocket': 'join' },
      signal: AbortSignal.timeout(8000),
    })
    let result: Listing
    if (
      !key &&
      (response.status === 404 ||
        response.headers.get('content-type')?.includes('text/html'))
    ) {
      const expires = (Math.floor(Date.now() / 7200000) + 1) * 7200000
      const saved = JSON.parse(localStorage.getItem('local-offers') || 'null')
      result =
        saved?.expires === expires && saved.items?.length === capacities.length
          ? saved
          : {
              expires,
              local: true,
              items: capacities.map((_, i) => ({
                ...offer(i, String(i) + '-' + expires),
                capacity: 0,
              })),
            }
      localStorage.setItem('local-offers', JSON.stringify(result))
    } else {
      result = await response.json()
      if (!Array.isArray(result.items)) throw Error()
    }
    if (id === version.current) {
      update({ ...result, now: Date.now(), remaining: (result.expires - Date.now()) / 60000 })
      fail((old) => (old.startsWith('시장 연결') ? '' : old))
    }
    return response.ok
  }
  useEffect(() => {
    if (paused) return
    function poll() {
      if (!pending.current && document.visibilityState === 'visible')
        void request().catch(() => fail('시장 연결 지연 · 자동 재시도 중'))
    }
    poll()
    const timer = setInterval(poll, owner ? marketPollMs : 4000)
    document.addEventListener('visibilitychange', poll)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', poll)
    }
  }, [paused])
  async function join(
    key: string,
    commit: () => void,
    prepare: (state: State) => boolean,
  ) {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    fail('')
    try {
      if (owner) {
        version.current++
        const next = structuredClone(game.state)
        if (!prepare(next)) return fail('투자 조건을 다시 확인해 주세요.')
        game.pause(true)
        const result = await joinCloud(key, next)
        game.apply(next)
        update(shared(result))
        return true
      }
      if (data.local) {
        const saved: Listing = JSON.parse(localStorage.getItem('local-offers')!)
        const item = saved.items.find((v) => v.key === key)
        if (!item || item.joined || saved.expires <= Date.now())
          return fail('이미 참여했거나 교체된 상품입니다.')
        item.joined = true
        localStorage.setItem('local-offers', JSON.stringify(saved))
        update({ ...saved, now: Date.now(), remaining: data.remaining })
      } else if (!(await request(key)))
        return fail('이미 참여했거나 마감된 상품입니다.')
      commit()
    } catch (error) {
      if (error instanceof Error && error.message === 'closed') {
        // Capacity may have changed since the last poll.
        if (owner) void request().catch(() => fail('시장 연결 지연 · 자동 재시도 중'))
        return fail('이미 참여했거나 마감된 상품입니다.')
      }
      if (owner) {
        fail('투자 확인 실패 · 새로고침하여 서버 기록을 확인하세요.')
        return
      }
      fail('참여를 확인하지 못했습니다. 시장을 다시 확인해 주세요.')
    } finally {
      if (owner) game.pause(false)
      pending.current = false
      setBusy(false)
    }
  }
  return { ...data, join, busy, error, clear: () => fail('') }
}
