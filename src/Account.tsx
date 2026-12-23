import { useEffect, useState } from 'react'
import { type User } from '@supabase/supabase-js'
import { client, flush, syncStatus, game } from './cloud'

export function Account() {
  const [user, setUser] = useState<User | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!client) return
    const { data } = client.auth.onAuthStateChange((_event, s) => {
      setUser(s?.user ?? null)
    })
    return () => data.subscription.unsubscribe()
  }, [])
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
  return (
    <div className="account">
      <p>
        {user
          ? user.is_anonymous
            ? '게스트 계정 · 브라우저 데이터를 지우기 전에 계정을 연결하세요.'
            : '로그인됨 · ' + (user.email ?? user.app_metadata.provider)
          : '처음 로그인하면 이 기기의 진행 상황으로 시작합니다. 기존 계정은 서버 기록을 불러옵니다.'}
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
            {syncStatus() || '계정 기록 불러옴'} · 한 기기에서 플레이해 주세요.
            로그아웃하면 개인 게임으로 돌아갑니다.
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
                game.sync()
                game.save()
                if (
                  !(await flush()) &&
                  !confirm(
                    '동기화되지 않은 진행 상황이 있습니다. 로그아웃할까요?',
                  )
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
