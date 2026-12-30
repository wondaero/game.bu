import { AgeGate } from './Age'
import { needsAge } from './cloud'
import { Install } from './Install'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './pocket.css'
import App from './Pocket.tsx'

import { Account, Nickname } from './Account'
import { Scene } from './Art'
import { startCloud, client, owner, nickname } from './cloud'

const root = createRoot(document.getElementById('root')!)
root.render(<main>게임을 불러오는 중…</main>)
startCloud()
  .then(() =>
    root.render(
      <StrictMode>
        {client && (!owner || !nickname) ? (
          <main className="welcome">
            <div className="card">
              <div className="hero">
                <Scene />
              </div>
              <div className="welcome-body">
                <h1>부: 100원으로 어디까지?</h1>
                <Install />
                {needsAge ? <AgeGate /> : owner ? <Nickname /> : <Account />}
              </div>
            </div>
          </main>
        ) : (
          <App />
        )}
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
