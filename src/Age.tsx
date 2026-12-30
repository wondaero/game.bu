import { useState } from 'react'
import { client, confirmAge, withdrawAccount } from './cloud'

export function AgeCheck({ checked, change }: { checked: boolean; change: (v: boolean) => void }) {
  return <div className="age-check">
    <label><input type="checkbox" checked={checked}
      onChange={e => change(e.target.checked)} /> 만 14세 이상입니다</label>
    <small>만 14세 미만은 가입하거나 이용할 수 없습니다.</small>
  </div>
}

export function AgeGate() {
  const [checked, change] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setError(false)
    try {
      await action()
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }
  return <div className="account">
    <AgeCheck checked={checked} change={change} />
    <button disabled={!checked || busy} onClick={() => run(async () => {
      await confirmAge()
      location.reload()
    })}>확인하고 계속</button>
    <button disabled={busy} onClick={() => client?.auth.signOut({ scope: 'local' })}>로그아웃</button>
    <button disabled={busy} onClick={() => run(withdrawAccount)}>회원 탈퇴</button>
    {error && <p role="alert">처리에 실패했습니다. 다시 시도해 주세요.</p>}
    <a className="privacy-link" href="/privacy" target="_blank" rel="noopener">개인정보처리방침</a>
  </div>
}
