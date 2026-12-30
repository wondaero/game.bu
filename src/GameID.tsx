import { AgeCheck } from './Age'
import { passwordError } from './password'
import { useState } from 'react'
import { client } from './cloud'

export function GameID({ back }: { back: () => void }) {
  const [age14, setAge] = useState(false)
  const [signup, setSignup] = useState(false)
  const [id, setId] = useState('')
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [issued, setIssued] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function submit() {
    if (!client || busy) return
    setMessage('')
    setBusy(true)
    try {
      if (signup && !issued) {
        if (!age14) return
        const invalid = passwordError(password, repeat)
        if (invalid) return setMessage(invalid)
        const device = localStorage.getItem('bu.signup.device') || crypto.randomUUID()
        localStorage.setItem('bu.signup.device', device)
        const { data, error } = await client.functions.invoke('game-register', {
          body: { password, device, age14 },
        })
        if (error?.context?.status === 429)
          return setMessage(
            '가입 한도에 도달했습니다. 통신사나 공용 Wi-Fi에서 IP를 공유하면 처음 가입해도 제한될 수 있습니다. 기존 ID나 카카오·Google로 로그인하거나 나중에 다시 시도해 주세요.',
          )
        if (error?.context?.status === 422)
          return setMessage('다른 비밀번호를 사용해 주세요.')
        if (error || !data?.id)
          return setMessage(
            '지금은 ID 발급이 어렵습니다. 잠시 후 다시 시도해 주세요.',
          )
        setId(data.id)
        setIssued(true)
        setRepeat('')
        return
      }
      const code = id.trim().toUpperCase()
      if (!/^BU-[A-F0-9]{8}-[A-F0-9]{4}-[A-F0-9]{4}$/.test(code))
        return setMessage('BU-로 시작하는 게임 ID를 확인해 주세요.')
      const { error } = await client.auth.signInWithPassword({
        email: code.toLowerCase() + '@players.invalid',
        password,
      })
      if (error) {
        setIssued(false)
        setSignup(false)
        setMessage(
          error.status === 429
            ? '잠시 후 다시 시도해 주세요.'
            : '게임 ID와 비밀번호를 확인해 주세요.',
        )
      }
    } catch {
      setMessage('연결을 확인한 뒤 다시 시도해 주세요.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <form
      className="nickname"
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      {issued ? (
        <>
          <strong>게임 ID가 발급되었습니다</strong>
          <input
            aria-label="발급된 게임 ID"
            value={id}
            readOnly
            onFocus={(e) => e.target.select()}
          />
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(id)
                setMessage('ID를 복사했습니다.')
              } catch {
                setMessage('ID를 직접 선택해 복사해 주세요.')
              }
            }}
          >
            ID 복사
          </button>
          <small>
            다른 기기에서 로그인할 때 필요합니다. ID와 비밀번호를 안전한 곳에
            보관해 주세요.
          </small>
        </>
      ) : (
        <>
          {signup ? (
            <>
              <strong>체험용 게임 ID 만들기</strong>
              <small>플레이와 저장이 가능합니다. 랭킹·결제·거래는 카카오 또는 구글 연결이 필요합니다.</small>
              <small>24시간 동안 브라우저당 1개, 같은 IP에서 5개까지 가입할 수 있습니다. 탈퇴한 브라우저에서는 7일 후 재가입할 수 있습니다.</small>
              <small>
                비밀번호를 등록하면 ID가 자동 발급됩니다. 이메일 없이 가입하므로
                분실 시 계정을 복구할 수 없습니다.
              </small>
            </>
          ) : (
            <label>
              게임 ID
              <input
                required
                autoComplete="username"
                placeholder="BU-XXXXXXXX-XXXX-XXXX"
                value={id}
                onChange={(e) => setId(e.target.value)}
              />
            </label>
          )}
          <label>
            비밀번호
            <input
              required
              type="password"
              placeholder={signup ? '10자 이상' : ''}
              autoComplete={signup ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {signup && (
            <label>
              비밀번호 확인
              <input
                type="password"
                required
                autoComplete="new-password"
                value={repeat}
                onChange={(e) => setRepeat(e.target.value)}
              />
            </label>
          )}
        </>
      )}
      {!signup && (
        <small>비밀번호를 잊으셨나요? 이미 연결한 카카오·Google로 로그인하면 기존 기록을 이용할 수 있습니다. 게임 ID만으로는 비밀번호를 재설정할 수 없습니다.</small>
      )}
      {signup && !issued && <AgeCheck checked={age14} change={setAge} />}
      <div role="status">{message}</div>
      <button type="submit" className="yellow" disabled={busy || (signup && !issued && !age14)}>
        {busy
          ? '처리 중…'
          : issued
            ? 'ID를 저장했습니다 · 계속'
            : signup
              ? 'ID 발급받기'
              : '게임 ID 로그인'}
      </button>
      {!issued && (
        <>
          <button
            disabled={busy}
            type="button"
            onClick={() => {
              setSignup(!signup)
              setPassword('')
              setRepeat('')
              setMessage('')
            }}
          >
            {signup ? '기존 ID로 로그인' : '새 게임 ID 만들기'}
          </button>
          <button type="button" disabled={busy} onClick={back}>
            돌아가기
          </button>
        </>
      )}
    </form>
  )
}
