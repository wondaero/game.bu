import { createClient } from '@supabase/supabase-js'
import { batchUploads } from './syncPolicy'
import { session } from './session'
import { advance, type State } from './engine'
import type { Schedule, Submission } from './rush'

const oauthReturn = new URLSearchParams(location.search).has('code')
export let needsAge = false
const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const client =
  url && key ? createClient(url, key, { auth: { flowType: 'pkce' } }) : null
export const game = session()
export let owner = ''
let revision = ''
let status = ''
let tail = Promise.resolve()
let journal = ''
let conflict = false
let dirty = ''
export const hasConflict = () => conflict
export const syncStatus = () => status

function enqueue<T>(job: () => Promise<T>) {
  const result = tail.then(job)
  tail = result.then(
    () => {},
    () => {},
  )
  return result
}
const uploads = batchUploads(
  () => { if (dirty && !conflict) void upload() },
  () => document.visibilityState === 'visible',
)
export async function flush() {
  uploads.flush()
  await tail
  return !conflict && !dirty
}
function upload() {
  return enqueue(async () => {
    if (!client || conflict) return
    const raw = dirty
    if (!raw) return
    status = '저장 중…'
    try {
      const { data, error } = await client
        .from('pocket_backups')
        .update({ snapshot: JSON.parse(raw).snapshot })
        .eq('owner', owner)
        .eq('revision', revision)
        .select('revision')
        .maybeSingle()
      if (error) throw error
      if (!data) {
        conflict = true
        status = '다른 기기에서 저장했습니다. 서버 기록을 다시 불러오세요.'
        return
      }
      revision = data.revision
      const current = dirty
      dirty =
        current === raw
          ? ''
          : JSON.stringify({ revision, snapshot: JSON.parse(current).snapshot })
      if (localStorage.getItem(journal) === current) {
        if (dirty) localStorage.setItem(journal, dirty)
        else localStorage.removeItem(journal)
      }
      status = dirty ? '기기에 저장됨 · 동기화 대기' : '자동 저장됨'
    } catch {
      status = '저장 지연 · 재시도 중'
      uploads.schedule()
    }
  })
}
export function joinCloud(ticket: string, snapshot: State) {
  uploads.flush()
  return enqueue(async () => {
    if (!client || conflict || dirty) throw Error()
    const { data, error } = await client
      .rpc('pocket_market', { ticket, expected: revision, progress: snapshot })
      .abortSignal(AbortSignal.timeout(12000))
    if (error || !data?.revision) {
      if (error?.message === 'stale') conflict = true
      if (error?.message === 'closed' || error?.code === '23505')
        throw Error('closed')
      throw Error()
    }
    revision = data.revision
    status = '자동 저장됨'
    return data
  })
}

export let nickname = ''
export async function saveNickname(name: string) {
  if (!client || !owner) throw Error()
  const table = client.from('pocket_profiles')
  const query = nickname
    ? table.update({ nickname: name }).eq('owner', owner)
    : table.insert({ nickname: name })
  const { data, error } = await query.select('nickname').single()
  if (error?.code === '23505') return false
  if (error) throw error
  nickname = data.nickname
  return true
}

export async function startCloud() {
  if (!client) return
  const { data, error } = await client.auth.getSession()
  if (error) throw error
  owner = data.session?.user.id ?? ''
  client.auth.onAuthStateChange((event, s) => {
    if (event !== 'INITIAL_SESSION' && (s?.user.id ?? '') !== owner) {
      if (owner) game.pause(true)
      location.reload()
    }
  })
  const expires = Number(sessionStorage.getItem('bu.age.oauth'))
  sessionStorage.removeItem('bu.age.oauth')
  if (!owner) return
  if (data.session?.user.user_metadata?.age14 !== true) {
    if (oauthReturn && expires > Date.now() &&
        ['google', 'kakao'].includes(data.session?.user.app_metadata.provider ?? '')) {
      await confirmAge()
    } else {
      needsAge = true
      return
    }
  }
  // A withdrawal in another tab must not recreate this save on pagehide.
  window.addEventListener('storage', event => {
    if (event.key === 'pocket-account-' + owner && event.newValue === null) {
      game.pause(true)
      dirty = ''
    }
  })
  const profile = await client
    .from('pocket_profiles')
    .select('nickname')
    .eq('owner', owner)
    .maybeSingle()
  if (profile.error) throw profile.error
  nickname = profile.data?.nickname ?? ''
  if (!nickname) return
  const table = client.from('pocket_backups')
  const result = await table
    .select('snapshot,revision')
    .eq('owner', owner)
    .maybeSingle()
  if (result.error) throw result.error
  let row = result.data
  if (!row) {
    if (game.warning) throw Error()
    const created = await table
      .insert({ snapshot: game.state })
      .select('snapshot,revision')
      .single()
    if (created.error) throw created.error
    row = created.data
  }
  revision = row.revision
  journal = 'pocket-pending-' + owner
  const pending = JSON.parse(localStorage.getItem(journal) ?? 'null')
  if (pending && pending.revision !== revision) {
    // Keep interrupted writes for recovery, never overwrite a newer server version.
    localStorage.setItem(journal + '-' + Date.now(), JSON.stringify(pending))
    localStorage.removeItem(journal)
    status = '서버 기록을 불러왔습니다. 충돌한 사본은 이 기기에 보관했습니다.'
  }
  game.activate(
    owner,
    JSON.stringify(
      pending?.revision === revision ? pending.snapshot : row.snapshot,
    ),
    (batch) => {
      if (conflict) return
      dirty = JSON.stringify({ revision, snapshot: game.state })
      localStorage.setItem(journal, dirty)
      if (batch) {
        status = '기기에 저장됨 · 동기화 대기'
        uploads.schedule()
      } else uploads.flush()
    },
  )
  const rushKey = 'pocket-rush-' + owner
  const interrupted = JSON.parse(localStorage.getItem(rushKey) ?? 'null')
  if (interrupted && interrupted.expected === revision && !pending) {
    try {
      await rushRequest(interrupted.idx, interrupted)
    } catch (error) {
      if (!(error instanceof Error && ['expired', 'invalid click', 'limit'].includes(error.message))) throw error
      status = '미니게임 기록 만료 또는 검증 실패 · 이전 저장 유지'
      localStorage.removeItem(rushKey)
    }
  } else if (interrupted) localStorage.removeItem(rushKey)
  if (pending?.revision === revision) {
    dirty = JSON.stringify(pending)
    void upload()
  }
  // Resume failed uploads on return. Session.listen also checkpoints active games on exit.
  document.addEventListener('visibilitychange', uploads.flush)
  window.addEventListener('pagehide', uploads.flush)
  window.addEventListener('pageshow', uploads.flush)
  window.addEventListener('online', uploads.flush)
}

export async function confirmAge() {
  if (!client || !owner) throw Error()
  const { data, error } = await client.auth.updateUser({ data: { age14: true } })
  if (error || data.user?.id !== owner || data.user.user_metadata.age14 !== true) throw Error()
}

export async function withdrawAccount() {
  if (!client || !owner || !confirm(
    '정말 탈퇴할까요? 로그인 계정과 게임 기록이 영구 삭제되며 되돌릴 수 없습니다. 게임 ID는 이 브라우저에서 7일간 다시 가입할 수 없습니다.',
  )) return
  const { data, error } = await client.functions.invoke('game-withdraw', {
    body: { expected: owner, confirm: true },
  })
  if (error || data?.deleted !== true) throw Error()
  game.pause(true)
  dirty = ''
  const pending = 'pocket-pending-' + owner
  for (const name of Object.keys(localStorage)) {
    if (name === 'pocket-rush-' + owner || name === 'pocket-v1' || name === 'local-offers' || name === 'pocket-account-' + owner ||
        name === pending || name.startsWith(pending + '-')) localStorage.removeItem(name)
  }
  try {
    await client.auth.signOut({ scope: 'local' })
  } finally {
    // Auth may already reject the token after hard deletion.
    const storageKey = 'sb-' + new URL(url).hostname.split('.')[0] + '-auth-token'
    if (JSON.parse(localStorage.getItem(storageKey) || 'null')?.user?.id === owner)
      localStorage.removeItem(storageKey)
    location.replace('/')
  }
}

type RushResult = {
  revision: string; end: number; cut: number; elapsed: number
} & Partial<Schedule>

export function rememberRush(record: Submission) {
  localStorage.setItem('pocket-rush-' + owner, JSON.stringify(record))
}

export function rushRequest(idx: number, record?: Submission, renew = false) {
  return enqueue(async () => {
    if (!client || conflict || dirty) throw Error('sync')
    const { data, error } = await client.rpc('pocket_rush', {
      idx, expected: record?.expected ?? revision, session_id: record?.id ?? null,
      clicks: record?.clicks ?? [], renew,
    }).abortSignal(AbortSignal.timeout(12000))
    if (error || !data?.revision) {
      if (error?.message === 'stale') conflict = true
      throw Error(error?.message ?? 'network')
    }
    const result = data as RushResult
    revision = result.revision
    if (record) {
      const next = structuredClone(game.state)
      const slot = next.slots[idx]!
      slot.end = Math.max(next.now, result.end)
      slot.cut = result.cut
      advance(next, result.elapsed / 60000)
      const completed = next.serial !== game.state.serial || next.recover !== game.state.recover
      // A completed investment also changes cash/history outside the rush RPC.
      game.apply(next, completed && !result.id)
      localStorage.removeItem('pocket-rush-' + owner)
      status = '서버 정산 완료'
    }
    if (result.id && result.startMs && result.events && game.state.slots[idx]) {
      game.pause(true)
      return {
        schedule: { id: result.id, startMs: result.startMs, events: result.events },
        record: { id: result.id, idx, expected: revision, clicks: [] } as Submission,
      }
    }
    return null
  })
}
