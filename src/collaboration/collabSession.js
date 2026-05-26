/**
 * src/collaboration/collabSession.js
 *
 * Collaboration LAN via Yjs + y-websocket
 *
 * Migration depuis y-webrtc (qui nécessite un serveur de signaling externe)
 * vers y-websocket avec un serveur local léger.
 *
 * Architecture :
 * - Le serveur de signaling tourne en local sur le réseau LAN
 * - L'URL du serveur est configurable dans les Settings
 * - Fallback : si le serveur est indisponible, mode "local uniquement"
 *
 * Pour lancer le serveur de signaling :
 *   npx y-websocket-server --port 1234
 * ou
 *   node src/collaboration/server.js
 */

import * as Y             from 'yjs'
import { WebsocketProvider } from 'y-websocket'

// ─── Configuration ───────────────────────────────────────────────

// URL par défaut — le serveur local lancé par npm run dev
let SIGNALING_URL = localStorage.getItem('luxlab:collab-server')
  || `ws://${window.location.hostname}:4444`
  // ← utilise l'hostname actuel automatiquement

export function setSignalingURL(url) {
  SIGNALING_URL = url
  localStorage.setItem('luxlab:collab-server', url)
}

export function getSignalingURL() {
  return SIGNALING_URL
}

// ─── État de la session ──────────────────────────────────────────

let ydoc      = null
let provider  = null
let ycomps    = null
let callbacks = {
  onComponentsChange: null,
  onUsersChange:      null,
  onStatusChange:     null,
}

const CURSOR_COLORS = [
  '#2c3e50','#2980b9','#27ae60','#8e44ad',
  '#e67e22','#e74c3c','#16a085','#d35400',
]

function randomColor() {
  return CURSOR_COLORS[Math.floor(Math.random() * CURSOR_COLORS.length)]
}

// ─── Rejoindre une salle ─────────────────────────────────────────

export function joinSession(roomId, userName, onUpdate) {
  if (ydoc) leaveSession()

  callbacks = { ...callbacks, ...onUpdate }

  ydoc   = new Y.Doc()
  ycomps = ydoc.getArray('components')

  callbacks.onStatusChange?.('connecting')

  try {
    provider = new WebsocketProvider(SIGNALING_URL, roomId, ydoc, {
      connect: true,
    })

    // Connexion établie
    provider.on('status', ({ status }) => {
      if (status === 'connected') {
        callbacks.onStatusChange?.('connected')
        console.log('[Collab] Connecté au serveur :', SIGNALING_URL)
      } else if (status === 'disconnected') {
        callbacks.onStatusChange?.('disconnected')
      }
    })

    // Sync terminée
    provider.on('sync', (isSynced) => {
      if (isSynced) {
        console.log('[Collab] Synchronisation initiale terminée')
      }
    })

    // Erreur de connexion
    provider.ws?.addEventListener('error', (err) => {
      console.warn('[Collab] Erreur WebSocket:', err.message || 'connexion refusée')
      callbacks.onStatusChange?.('disconnected')
    })

  } catch (err) {
    console.warn('[Collab] Impossible de se connecter:', err.message)
    callbacks.onStatusChange?.('disconnected')

    // Créer un provider sans réseau (mode local)
    // Les modifications restent locales jusqu'à reconnexion
    provider = { awareness: createLocalAwareness(), connected: false }
  }

  // Awareness — présence utilisateur
  const color = randomColor()
  const clientId = ydoc.clientID

  if (provider.awareness) {
    provider.awareness.setLocalStateField('user', {
      name:   userName,
      color,
      cursor: null,
      active: true,
    })

    // Écouter les changements de présence
    provider.awareness.on('change', () => {
      const users = []
      provider.awareness.getStates().forEach((state, cid) => {
        if (state.user && cid !== clientId) {
          users.push({ clientId: cid, ...state.user })
        }
      })
      callbacks.onUsersChange?.(users)
    })
  }

  // Écouter les changements de composants
  ycomps.observe(() => {
    const comps = ycomps.toArray()
    callbacks.onComponentsChange?.(comps)
  })

  return { roomId, userName, color, clientId }
}

// ─── Synchroniser les composants ─────────────────────────────────

export function syncComponents(components) {
  if (!ydoc || !ycomps) return
  ydoc.transact(() => {
    ycomps.delete(0, ycomps.length)
    if (components.length > 0) {
      ycomps.push(components)
    }
  })
}

// ─── Mettre à jour le curseur ─────────────────────────────────────

export function updateCursor(x, y) {
  if (!provider?.awareness) return
  const current = provider.awareness.getLocalState()
  provider.awareness.setLocalStateField('user', {
    ...(current?.user || {}),
    cursor: { x, y, t: Date.now() },
  })
}

// ─── Quitter la session ───────────────────────────────────────────

export function leaveSession() {
  try { provider?.destroy() } catch {}
  try { ydoc?.destroy()     } catch {}
  ydoc = null; provider = null; ycomps = null
  console.log('[Collab] Session terminée')
}

// ─── Infos session ────────────────────────────────────────────────

export function getSessionInfo() {
  if (!provider) return null
  const users = []
  provider.awareness?.getStates().forEach((state, clientId) => {
    if (state.user) users.push({ clientId, ...state.user })
  })
  return {
    connected: provider.connected ?? false,
    userCount: users.length,
    users,
    signalingURL: SIGNALING_URL,
  }
}

export function isInSession() { return !!provider }

// ─── Awareness local (fallback sans serveur) ──────────────────────

function createLocalAwareness() {
  const states = new Map()
  const listeners = new Set()
  let localState = {}

  return {
    setLocalStateField: (key, value) => {
      localState = { ...localState, [key]: value }
      states.set(0, localState)
    },
    getLocalState: () => localState,
    getStates: () => states,
    on: (event, fn) => listeners.add(fn),
    off: (event, fn) => listeners.delete(fn),
  }
}