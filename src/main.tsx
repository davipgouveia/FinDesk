import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// PWA: service worker (instalável + shell offline). Só em produção.
// Atualização: quando uma versão nova assume o controle, recarrega uma
// única vez pra não ficar rodando código velho com cache novo.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const jaTinhaControlador = !!navigator.serviceWorker.controller
  let recarregando = false
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // Na primeira instalação não recarrega: só quando TROCA de versão.
    if (!jaTinhaControlador || recarregando) return
    recarregando = true
    window.location.reload()
  })

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((registro) => {
        // Procura versão nova ao abrir e de hora em hora com o app aberto.
        registro.update().catch(() => {})
        window.setInterval(() => registro.update().catch(() => {}), 60 * 60 * 1000)
      })
      .catch(() => {
        /* sem SW o app segue funcionando normalmente */
      })
  })
}
