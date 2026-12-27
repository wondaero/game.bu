import { useEffect, useState } from 'react'

type InstallEvent = Event & { prompt(): Promise<unknown> }
let pending: InstallEvent | undefined
const standalone = matchMedia('(display-mode: standalone)')
const entry = 'script[type="module"][src]'
const current = document.querySelector<HTMLScriptElement>(entry)?.src
let updated = false
const notify = () => window.dispatchEvent(new Event('bu-install-state'))

async function checkVersion() {
  if (!current || updated || document.hidden || !navigator.onLine) return
  try {
    const response = await fetch('/', { cache: 'no-store', credentials: 'omit' })
    if (!response.ok || response.redirected) return
    const html = new DOMParser().parseFromString(await response.text(), 'text/html')
    const next = html.querySelector<HTMLScriptElement>(entry)?.src
    if (next && next !== current) {
      updated = true
      notify()
    }
  } catch {
    // Retry on the next foreground or online event.
  }
}

if (import.meta.env.PROD) {
  if ('serviceWorker' in navigator)
    navigator.serviceWorker.register('/sw.js').catch(() => console.warn('오프라인 안내를 등록하지 못했습니다.'))
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault()
    pending = event as InstallEvent
    notify()
  })
  window.addEventListener('appinstalled', () => {
    pending = undefined
    installed = true
    notify()
  })
  document.addEventListener('visibilitychange', checkVersion)
  window.addEventListener('online', checkVersion)
  setInterval(checkVersion, 30 * 60 * 1000)
}

let installed = standalone.matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone)

export function Install() {
  const [, refresh] = useState(0)
  useEffect(() => {
    const redraw = () => refresh(n => n + 1)
    const events = ['online', 'offline', 'bu-install-state']
    events.forEach(name => window.addEventListener(name, redraw))
    return () => events.forEach(name => window.removeEventListener(name, redraw))
  }, [])
  if (!import.meta.env.PROD) return null
  return (
    <div className="install">
      {!navigator.onLine ? (
        <p role="status">오프라인입니다. 연결 후 저장 상태를 확인해 주세요.</p>
      ) : updated && (
        <p role="status">새 버전이 있어요. 저장 완료 후 게임을 새로고침하세요.</p>
      )}
      {!installed && (pending ? (
        <button onClick={() => {
          const event = pending
          pending = undefined
          notify()
          void event?.prompt().catch(() => console.warn('브라우저 메뉴에서 설치해 주세요.'))
        }}>홈 화면에 부 설치</button>
      ) : (
        <details>
          <summary>홈 화면에 추가하는 방법</summary>
          iPhone은 Safari의 공유 메뉴에서 ‘홈 화면에 추가’를 선택하세요.
          Android는 Chrome 메뉴에서 ‘앱 설치’ 또는 ‘홈 화면에 추가’를 선택하세요.
        </details>
      ))}
    </div>
  )
}
