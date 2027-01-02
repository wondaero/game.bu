import { config as c } from './config'
import {
  advance,
  assets,
  create,
  restoreLimits,
  type State,
  type Product,
} from './engine'
import { catalog, rank } from './market'

function decode(raw: string) {
  const s: State = JSON.parse(raw)
  // Keep earned levels in their original slots and initialize only the eight new slots.
  if (Array.isArray(s.wins) && s.wins.length === 20)
    s.wins.push(...Array(catalog.length - 20).fill(0))
  const nonnegative = (v: number) => Number.isFinite(v) && v >= 0
  const product = (p: Product) =>
    typeof p.name === 'string' &&
    c.families[p.family] &&
    [p.id, p.min, p.level, p.time, p.p, p.m, p.f].every(
      (v) => Number.isFinite(v) && v > 0,
    ) &&
    nonnegative(p.limit)
  if (
    [s.now, s.cash, s.failures, s.recover, s.seed, s.serial, s.next].every(
      nonnegative,
    ) &&
    Number.isFinite(s.last) &&
    s.next > s.now &&
    s.slots.length <= 32 &&
    (!s.recover || s.recover > s.now) &&
    (s.wallet === undefined ||
      (Array.isArray(s.wallet) &&
        s.wallet.length <= 10 &&
        s.wallet.every((n) => Number.isInteger(n) && n >= 0 && n < 10))) &&
    s.market.length === c.market.size &&
    s.market.every(product) &&
    s.slots.length &&
    s.slots.every(
      (x) =>
        x === null ||
        (product(x.product) &&
          nonnegative(x.cut) &&
          nonnegative(x.amount) &&
          Number.isFinite(x.end) &&
          x.end >= s.now),
    ) &&
    (s.wins === undefined || (Array.isArray(s.wins) && s.wins.length === catalog.length &&
      s.wins.every(n => Number.isSafeInteger(n) && n >= 0))) &&
    s.xp.length === c.families.length &&
    s.xp.every(
      (row) => row.length === c.levels.amounts.length && row.every(nonnegative),
    ) &&
    s.history.every(
      (x) =>
        typeof x.name === 'string' &&
        nonnegative(x.amount) &&
        nonnegative(x.paid),
    )
  )
    return restoreLimits(s)
  throw Error()
}
export function session() {
  let key = 'pocket-v1'
  let changed: ((batch: boolean) => void) | undefined
  let paused = false
  let lastNotified = ''
  let checkpoint = performance.now()
  let warning = ''
  function load() {
    try {
      const raw = localStorage.getItem(key)
      if (raw) {
        return decode(raw)
      }
    } catch {
      warning =
        '저장을 불러올 수 없어 임시 모드로 시작했습니다. 초기화하면 다시 저장합니다.'
    }
    return create()
  }
  let state = load(),
    stamp = performance.now(),
    visible = document.visibilityState === 'visible',
    saved = stamp
  function migrate() {
    state.shared = true
    state.wallet ??= []
    state.best = Math.max(state.best ?? 0, rank(assets(state)))
  }
  migrate()
  function save(notify = true, batch = false) {
    if (warning || paused) return
    try {
      const raw = JSON.stringify(state)
      localStorage.setItem(key, raw)
      saved = performance.now()
      if (notify && changed && raw !== lastNotified) {
        checkpoint = saved
        changed(batch)
        lastNotified = raw
      }
    } catch {
      warning = '저장 실패 · 현재 화면에서만 진행됩니다.'
    }
  }
  function sync() {
    const now = performance.now()
    const serial = state.serial,
      recover = state.recover
    if (visible && !paused) advance(state, (now - stamp) / 60000)
    stamp = now
    if (serial !== state.serial || recover !== state.recover) save()
    else if (now - saved >= c.saveMs)
      save(
        now - checkpoint >= 30000 &&
          (!!state.recover || state.slots.some(Boolean)),
      )
  }
  function listen(render: () => void, interval = c.tickMs) {
    function visibility(on: boolean) {
      sync()
      const leaving = visible && !on
      visible = on
      save(leaving && (!!state.recover || state.slots.some(Boolean)))
      render()
    }
    const change = () => visibility(document.visibilityState === 'visible')
    const hide = () => visibility(false)
    const timer = setInterval(() => {
      if (visible) {
        sync()
        render()
      }
    }, interval)
    document.addEventListener('visibilitychange', change)
    window.addEventListener('pagehide', hide)
    window.addEventListener('pageshow', change)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', change)
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('pageshow', change)
    }
  }
  return {
    pause(on: boolean) {
      paused = on
    },
    apply(next: State, notify = false) {
      state = next
      if (!notify) lastNotified = JSON.stringify(next)
      paused = false
      stamp = performance.now()
      save(notify)
    },
    activate(owner: string, raw: string, notify: (batch: boolean) => void) {
      key = 'pocket-account-' + owner
      this.restore(raw)
      lastNotified = raw
      changed = notify
    },
    get state() {
      return state
    },
    get warning() {
      return warning
    },
    sync,
    save,
    saveHit: () => save(true, true),
    listen,
    restore(raw: string) {
      const next = decode(raw)
      localStorage.setItem(key, raw)
      state = next
      warning = ''
      stamp = performance.now()
      migrate()
      save()
    },
    reset() {
      warning = ''
      state = create()
      migrate()
      save()
    },
  }
}
