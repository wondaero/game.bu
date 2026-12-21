import { useEffect, useState, useRef } from 'react'
import { capacities, offer, type Offer } from './market'
type Listing = {
  remaining?: number
  items: Offer[]
  expires: number
  local?: boolean
}
export function useExchange(paused = false) {
  const [data, update] = useState<Listing>({ items: [], expires: 0 })
  const [busy, setBusy] = useState(false)
  const [error, fail] = useState('')
  const version = useRef(0)
  const pending = useRef(false)
  async function request(key?: string) {
    const id = ++version.current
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
        saved?.expires === expires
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
      update({ ...result, remaining: (result.expires - Date.now()) / 60000 })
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
    const timer = setInterval(poll, 4000)
    document.addEventListener('visibilitychange', poll)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', poll)
    }
  }, [paused])
  async function join(key: string, commit: () => void) {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    fail('')
    try {
      if (data.local) {
        const saved: Listing = JSON.parse(localStorage.getItem('local-offers')!)
        const item = saved.items.find((v) => v.key === key)
        if (!item || item.joined || saved.expires <= Date.now())
          return fail('이미 참여했거나 교체된 상품입니다.')
        item.joined = true
        localStorage.setItem('local-offers', JSON.stringify(saved))
        update({ ...saved, remaining: data.remaining })
      } else if (!(await request(key)))
        return fail('이미 참여했거나 마감된 상품입니다.')
      commit()
    } catch {
      fail('참여를 확인하지 못했습니다. 시장을 다시 확인해 주세요.')
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  return { ...data, join, busy, error, clear: () => fail('') }
}
