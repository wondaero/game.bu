import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './pocket.css'
import App from './Pocket.tsx'

import { startCloud } from './cloud'

const root = createRoot(document.getElementById('root')!)
root.render(<main>게임을 불러오는 중…</main>)
startCloud()
  .then(() =>
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    ),
  )
  .catch(() =>
    root.render(
      <main>
        계정 저장을 불러오지 못했습니다.{' '}
        <button onClick={() => location.reload()}>다시 시도</button>
      </main>,
    ),
  )
