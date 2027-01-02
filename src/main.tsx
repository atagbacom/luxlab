import React from 'react'
import { createRoot } from 'react-dom/client'
import './app/globals.css'
import { App } from './App'
import { watchOpenedFiles } from './catalog/useIncoming'
import { watchInstall } from './core/install'

// ─── Vérification environnement ───────────────────────────────────
// SharedArrayBuffer requis pour WASM multi-thread.
// Les headers COOP/COEP dans vercel.json l'activent en prod.
// En dev, vite.config.ts les ajoute automatiquement.

if (typeof SharedArrayBuffer === 'undefined') {
  console.warn(
    '[LuxLab] SharedArrayBuffer non disponible. ' +
    'Vérifier les headers COOP/COEP. ' +
    'Le moteur WASM tournera en mode fallback JS.'
  )
}

// ─── Montage ──────────────────────────────────────────────────────

const container = document.getElementById('root')
if (!container) throw new Error('[LuxLab] #root introuvable dans le DOM')

watchInstall()
watchOpenedFiles()

const root = createRoot(container)
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)

// ─── Hors connexion ───────────────────────────────────────────────
// Après une première visite, tout LuxLab reste disponible sans réseau.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => { /* l'application marche sans */ })
  })
}
