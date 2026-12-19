import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './pocket.css'
import App from './Pocket.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
