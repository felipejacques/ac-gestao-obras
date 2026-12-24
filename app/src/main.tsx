import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { iniciarAtualizacao } from './lib/atualizacao'

iniciarAtualizacao()
// pede ao navegador para não apagar os dados offline
navigator.storage?.persist?.()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
