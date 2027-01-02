import { useSyncExternalStore } from 'react'

// ─── Installation de l'application ───────────────────────────────
// Chrome, Edge et Brave annoncent qu'une installation est possible et
// attendent un appui. Safari et Firefox ne l'annoncent jamais : on donne
// alors la marche à suivre.

interface InstallEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
export type InstallState = 'installed' | 'ready' | 'ios' | 'insecure' | 'manual'

let offer: InstallEvent | null = null
let done = false
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((f) => f())

// À appeler avant l'affichage : l'annonce arrive tôt et une seule fois.
export function watchInstall(): void {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e as InstallEvent; notify() })
  window.addEventListener('appinstalled', () => { done = true; offer = null; notify() })
}

export function installState(): InstallState {
  if (done || window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone) return 'installed'
  if (offer) return 'ready'
  if (!window.isSecureContext) return 'insecure'
  const ua = navigator.userAgent
  // L'iPad se présente comme un Mac, mais avec un écran tactile.
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios'
  return 'manual'
}

export async function install(): Promise<void> {
  const e = offer
  if (!e) return
  // Une annonce ne sert qu'une fois, que la personne accepte ou non.
  offer = null
  await e.prompt()
  if ((await e.userChoice).outcome === 'accepted') done = true
  notify()
}

export const useInstall = (): InstallState =>
  useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f) } }, installState)
