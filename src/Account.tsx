import { useEffect, useState } from 'react'
import { createClient, type User } from '@supabase/supabase-js'
import type { session } from './session'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
const client =
  url && key ? createClient(url, key, { auth: { flowType: 'pkce' } }) : null
type Backup = { saved_at: string; revision: string }
export function Account({
  game,
  restored,
}: {
  game: ReturnType<typeof session>
  restored: () => void
}) {
  const [user, setUser] = useState<User | null>(null)
  const [backup, setBackup] = useState<Backup | null>()
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!client) return
    const { data } = client.auth.onAuthStateChange((_event, s) => {
      if (_event === "SIGNED_OUT") setBackup(undefined)
      setUser(s?.user ?? null)
    })
    return () => data.subscription.unsubscribe()
  }, [])
  const id = user?.id
  useEffect(() => {
    let active = true
    if (client && id) {
      void client
        .from('pocket_backups')
        .select('revision,saved_at')
        .eq('owner', id)
        .maybeSingle()
        .then(({ data, error }) => {
          if (!active) return
          if (error)
            setMessage('백업 조회 실패 · 네트워크 및 테이블 설정을 확인하세요.')
          else setBackup(data)
        })
    }
    return () => {
      active = false
    }
  }, [id])
  async function run(fn: () => Promise<void>) {
    setBusy(true)
    setMessage('')
    try {
      await fn()
    } catch {
      setMessage(
        '처리하지 못했습니다. 계정 창을 다시 열어 연결과 설정을 확인하세요.',
      )
    } finally {
      setBusy(false)
    }
  }
  async function oauth(provider: 'google' | 'kakao') {
    if (!client) return
    const options = {
      redirectTo: location.origin + '/',
      // Supabase appends scopes to Kakao defaults. Set the OAuth scope directly.
      queryParams:
        provider === 'kakao' ? { scope: 'profile_nickname' } : undefined,
    }
    const result = user?.is_anonymous
      ? await client.auth.linkIdentity({ provider, options })
      : await client.auth.signInWithOAuth({ provider, options })
    if (result.error) throw result.error
  }
  async function upload() {
    if (!client || !id || backup === undefined || game.warning) return
    if (
      !confirm(
        '이 기기의 현재 게임으로 계정 백업을 저장할까요? 이전 백업은 교체됩니다.',
      )
    )
      return
    game.sync()
    const snapshot = structuredClone(game.state)
    const table = client.from('pocket_backups')
    const query = backup
      ? table
          .update({ snapshot })
          .eq('owner', id)
          .eq('revision', backup.revision)
      : table.insert({ snapshot })
    const { data, error } = await query.select('revision,saved_at').single()
    if (error) throw error
    setBackup(data)
    setMessage('백업을 저장했습니다.')
  }
  async function download() {
    if (!client || !id || !backup) return
    const { data, error } = await client
      .from('pocket_backups')
      .select('snapshot')
      .eq('owner', id)
      .eq('revision', backup.revision)
      .single()
    if (error) throw error
    if (!confirm('현재 기기의 진행 상황을 계정 백업으로 교체할까요?')) return
    game.restore(JSON.stringify(data.snapshot))
    restored()
  }
  return (
    <div className="account">
      <p>
        {user
          ? user.is_anonymous
            ? '게스트 계정 · 브라우저 데이터를 지우기 전에 계정을 연결하세요.'
            : '로그인됨 · ' + (user.email ?? user.app_metadata.provider)
          : '로그인 후 이 기기의 게임을 직접 백업하거나 복원할 수 있습니다.'}
      </p>
      {(!user || user.is_anonymous) && (
        <>
          <button disabled={busy} onClick={() => run(() => oauth('kakao'))}>
            카카오 {user ? '연결' : '로그인'}
          </button>
          <button disabled={busy} onClick={() => run(() => oauth('google'))}>
            Google {user ? '연결' : '로그인'}
          </button>
        </>
      )}
      {!user && (
        <button
          disabled={busy}
          onClick={() =>
            run(async () => {
              if (!client) return
              const { error } = await client.auth.signInAnonymously()
              if (error) throw error
            })
          }
        >
          게스트 계정 만들기
        </button>
      )}
      {user && (
        <>
          <p>
            {backup === undefined
              ? '백업 상태 미확인'
              : backup
                ? '최근 백업 · ' +
                  new Date(backup.saved_at).toLocaleString('ko-KR')
                : '저장된 백업 없음'}
          </p>
          <button
            disabled={busy || backup === undefined || !!game.warning}
            onClick={() => run(upload)}
          >
            현재 게임 백업
          </button>
          <button disabled={busy || !backup} onClick={() => run(download)}>
            백업 불러오기
          </button>
          <p>
            로그아웃해도 이 기기의 게임은 유지됩니다. 저장은 수동이며 도시
            체험판은 제외됩니다.
          </p>
          <button
            disabled={busy}
            onClick={() =>
              run(async () => {
                if (
                  !client ||
                  (user.is_anonymous &&
                    !confirm(
                      '연결되지 않은 게스트 계정에는 다시 로그인할 수 없습니다. 로그아웃할까요?',
                    ))
                )
                  return
                const { error } = await client.auth.signOut({ scope: 'local' })
                if (error) throw error
              })
            }
          >
            로그아웃
          </button>
        </>
      )}
      <p role="status">{busy ? '처리 중…' : message}</p>
    </div>
  )
}
