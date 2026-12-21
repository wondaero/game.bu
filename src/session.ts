import { config as c } from './config'
import {
  advance,
  assets,
  create,
  restoreLimits,
  type State,
  type Product,
} from './engine'
import { rank } from './market'
const key = 'pocket-v1'
export function session() {
  let warning = ''
  function load() {
    try {
      const raw = localStorage.getItem(key)
      if (raw) {
        const s: State = JSON.parse(raw)
        const nonnegative = (v: number) => Number.isFinite(v) && v >= 0
        const product = (p: Product) =>
          typeof p.name === 'string' &&
          c.families[p.family] &&
          [p.id, p.min, p.level, p.time, p.p, p.m, p.f].every(
            (v) => Number.isFinite(v) && v > 0,
          ) &&
          nonnegative(p.limit)
        if (
          [
            s.now,
            s.cash,
            s.failures,
            s.recover,
            s.seed,
            s.serial,
            s.next,
          ].every(nonnegative) &&
          Number.isFinite(s.last) &&
          s.next > s.now &&
          (!s.recover || s.recover > s.now) &&
          (s.wallet === undefined ||
            (Array.isArray(s.wallet) &&
              s.wallet.length <= 10 &&
              s.wallet.every(
                (n) => Number.isInteger(n) && n >= 0 && n < 10,
              ))) &&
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
          s.xp.length === c.families.length &&
          s.xp.every(
            (row) =>
              row.length === c.levels.amounts.length && row.every(nonnegative),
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
  function save() {
    if (warning) return
    try {
      localStorage.setItem(key, JSON.stringify(state))
      saved = performance.now()
    } catch {
      warning = '저장 실패 · 현재 화면에서만 진행됩니다.'
    }
  }
  function sync() {
    const now = performance.now()
    if (visible) advance(state, (now - stamp) / 60000)
    stamp = now
    if (now - saved >= c.saveMs) save()
  }
  function listen(render: () => void, interval = c.tickMs) {
    function visibility(on: boolean) {
      sync()
      visible = on
      save()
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
    get state() {
      return state
    },
    get warning() {
      return warning
    },
    sync,
    save,
    listen,
    reset() {
      warning = ''
      state = create()
      migrate()
      save()
    },
  }
}
