import { createClient } from '@supabase/supabase-js'
import { changePassword } from './password'
import { adUnit, rewardedAd } from './reward'
import { adjectives, nouns } from './words'
import { GameID } from './GameID'
import { useEffect, useState } from 'react'
import { type User } from '@supabase/supabase-js'
import {
  client,
  withdrawAccount,
  flush,
  syncStatus,
  game,
  nickname,
  saveNickname,
  owner,
} from './cloud'

import { AgeCheck } from './Age'

function rememberAge() {
  sessionStorage.setItem('bu.age.oauth', String(Date.now() + 15 * 60_000))
}

export function Account() {
  const [age, setAge] = useState(false)
  const [direct, setDirect] = useState(false)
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
      setMessage('처리하지 못했습니다. 연결을 확인하고 다시 시도해 주세요.')
    } finally {
      setBusy(false)
    }
  }
  async function oauth(provider: 'google' | 'kakao') {
    if (!client) return
    if (!user) {
      if (!age) return
      rememberAge()
    }
    const options = {
      redirectTo: location.origin + '/',
      // Supabase appends scopes to Kakao defaults. Set the OAuth scope directly.
      queryParams:
        provider === 'kakao' ? { scope: 'profile_nickname' } : undefined,
    }
    if (user && !(await flush())) {
      setMessage('저장 동기화 후 다시 연결해 주세요.')
      return
    }
    const result = user
      ? await client.auth.linkIdentity({ provider, options })
      : await client.auth.signInWithOAuth({ provider, options })
    if (result.error) throw result.error
  }
  const privacy = <a className="privacy-link" href="/privacy" target="_blank" rel="noopener">개인정보처리방침</a>
  if (direct && !user) return <><GameID back={() => setDirect(false)} />{privacy}</>
  return (
    <div className="account">
      <p>
        {user
          ? user.is_anonymous
            ? '게스트 계정 · 브라우저 데이터를 지우기 전에 계정을 연결하세요.'
            : user.email?.endsWith('@players.invalid')
              ? '게임 ID · ' + user.email.split('@')[0].toUpperCase()
              : '로그인됨 · ' + (user.email ?? user.app_metadata.provider)
          : '처음 로그인하면 이 기기의 진행 상황으로 시작합니다. 기존 계정은 서버 기록을 불러옵니다.'}
      </p>
      {user && !user.identities?.some(i => ['google','kakao'].includes(i.provider)) && (
        <p>체험 계정 · 플레이와 저장 가능<br />랭킹·결제·거래는 소셜 계정 연결이 필요합니다.</p>
      )}
      {!user && <AgeCheck checked={age} change={setAge} />}
      {(['kakao', 'google'] as const).map(provider => {
        const linked = user?.identities?.some(i => i.provider === provider)
        return <button key={provider} disabled={busy || linked || (!user && !age)}
          onClick={() => run(() => oauth(provider))}>
          {provider === 'kakao' ? '카카오' : 'Google'} {linked ? '연결됨' : user ? '연결' : '로그인'}
        </button>
      })}
      {user && <small>다른 게임 계정에서 이미 사용 중인 로그인 수단은 연결할 수 없습니다.</small>}
      {!user && (
        <button disabled={busy} onClick={() => setDirect(true)}>
          게임 ID 로그인 · 가입
        </button>
      )}
      {user && (
        <>
          <Nickname />
          {user.email?.endsWith('@players.invalid') && (
            <details key={user.id}>
              <summary>게임 ID 비밀번호 변경</summary>
              <form className="nickname" onSubmit={event => {
                event.preventDefault()
                const form = event.currentTarget
                const fields = new FormData(form)
                const email = user.email
                if (busy || !email) return
                void run(async () => {
                  game.sync()
                  game.save()
                  if (!await flush()) return setMessage('저장 동기화 후 다시 시도해 주세요.')
                  const isolated = createClient(
                    import.meta.env.VITE_SUPABASE_URL,
                    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
                    { auth: { persistSession: false, autoRefreshToken: false,
                      detectSessionInUrl: false, storageKey: crypto.randomUUID() } },
                  )
                  const error = await changePassword(isolated.auth, { id: user.id, email },
                    String(fields.get('current')), String(fields.get('password')), String(fields.get('repeat')))
                  form.reset()
                  if (error) return setMessage(error)
                  alert('비밀번호가 변경되었습니다. 새 비밀번호로 다시 로그인해 주세요.')
                  if (!client) return
                  const session = await client.auth.getSession()
                  if (session.data.session?.user.id !== user.id) return
                  const logout = await client.auth.signOut({ scope: 'local' })
                  if (logout.error) setMessage('변경 완료 · 직접 로그아웃해 주세요.')
                })
              }}>
                <small>변경 후 다시 로그인해야 합니다. 게임 ID를 먼저 보관해 주세요.</small>
                <label>현재 비밀번호<input required name="current" type="password" autoComplete="current-password" /></label>
                <label>새 비밀번호<input required name="password" type="password" autoComplete="new-password" /></label>
                <label>새 비밀번호 확인<input required name="repeat" type="password" autoComplete="new-password" /></label>
                <button disabled={busy} type="submit">변경 후 로그아웃</button>
              </form>
            </details>
          )}
          <p>
            {syncStatus() || '계정 기록 불러옴'} · 한 기기에서 플레이해 주세요.
            로그아웃하면 로그인 화면으로 돌아갑니다.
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
            <span className="logout-label">로그아웃</span>
          </button>
          <button disabled={busy} onClick={() => run(withdrawAccount)}>회원 탈퇴</button>
        </>
      )}
      <p role="status">{busy ? '처리 중…' : message}</p>
      {privacy}
    </div>
  )
}

export function Nickname() {
  const [base, number] = nickname.split('#')
  const [first, last] = base.split(' ')
  const [adj, setAdj] = useState(
    () => first || adjectives[Math.floor(Math.random() * adjectives.length)],
  )
  const [noun, setNoun] = useState(
    () => last || nouns[Math.floor(Math.random() * nouns.length)],
  )
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const name = adj + ' ' + noun
  const changed = name !== base
  const [earned, setEarned] = useState(false)
  const [watching, setWatching] = useState(false)
  const needsAd = !!nickname && !earned
  return (
    <form
      className="nickname"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!changed || busy || (needsAd && !adUnit)) return
        setBusy(true)
        const initial = !nickname
        try {
          if (needsAd) {
            setWatching(true)
            setMessage('')
            const granted = await rewardedAd()
            setWatching(false)
            if (!granted) {
              setMessage(
                '광고 보상이 확인되지 않아 닉네임을 변경하지 않았습니다.',
              )
              return
            }
            setEarned(true)
          }
          if (!(await saveNickname(name)))
            setMessage('같은 번호가 사용 중입니다. 다른 조합을 골라 주세요.')
          else if (initial) location.reload()
          else {
            setEarned(false)
            setMessage('닉네임을 변경했습니다.')
          }
        } catch {
          setMessage('처리하지 못했습니다. 다시 시도해 주세요.')
          setWatching(false)
        } finally {
          setBusy(false)
        }
      }}
    >
      <strong>닉네임을 골라 주세요</strong>
      <output className="name-preview">
        {name}
        {number && <small>#{number}</small>}
      </output>
      <div className="name-parts">
        <label>
          형용사
          <select
            value={adj}
            disabled={busy}
            onChange={(e) => {
              setAdj(e.target.value)
              setMessage('')
            }}
          >
            {adjectives.map((word) => (
              <option key={word}>{word}</option>
            ))}
          </select>
        </label>
        <label>
          명사
          <select
            value={noun}
            disabled={busy}
            onChange={(e) => {
              setNoun(e.target.value)
              setMessage('')
            }}
          >
            {nouns.map((word) => (
              <option key={word}>{word}</option>
            ))}
          </select>
        </label>
      </div>
      <small>
        {number
          ? '변경할 때마다 광고 1회를 시청합니다. 번호는 유지됩니다.'
          : '첫 설정은 무료입니다. 네 자리 번호가 자동으로 붙습니다.'}
      </small>
      <button
        className="yellow"
        disabled={!changed || busy || (needsAd && !adUnit)}
      >
        {watching
          ? '광고 확인 중…'
          : busy
            ? '저장 중…'
            : !nickname
              ? '게임 시작'
              : earned
                ? '닉네임 변경'
                : adUnit
                  ? '광고 보고 닉네임 변경'
                  : '광고 연결 준비 중'}
      </button>
      <div role="status">{message}</div>
      {owner && !nickname && (
        <button
          type="button"
          disabled={busy}
          onClick={() => client?.auth.signOut({ scope: 'local' })}
        >
          <span className="logout-label">로그아웃</span>
        </button>
      )}
    </form>
  )
}
