// ─── collabP2P.ts ────────────────────────────────────────────────
// Remplace collabSession.js (y-websocket) de la v1.
//
// FIX v1 critique : y-websocket nécessite un serveur permanent
// (`npx y-websocket-server --port 4444`) absent de Vercel et non
// documenté pour un déploiement intranet. Le fallback silencieux
// créait une fausse impression de collaboration fonctionnelle.
//
// y-webrtc établit une connexion P2P directe entre navigateurs via
// WebRTC. Un serveur de signaling public (gratuit, partagé) sert
// uniquement à l'établissement initial de la connexion — aucune
// donnée de simulation ne transite par lui après la négociation.
// Fonctionne sur réseau local (LAN UNSTIM) sans accès internet pour
// le signaling si un serveur de signaling local est configuré.

import * as Y from 'yjs'
import { WebrtcProvider } from 'y-webrtc'

// ─── Configuration ────────────────────────────────────────────────

// Serveurs de signaling publics y-webrtc (gratuits, redondants).
// Utilisés uniquement pour la négociation WebRTC initiale —
// aucune donnée applicative n'y transite.
const DEFAULT_SIGNALING_SERVERS = [
    'wss://signaling.yjs.dev',
    'wss://y-webrtc-signaling-eu.herokuapp.com',
    'wss://y-webrtc-signaling-us.herokuapp.com',
]

function getSignalingServers(): string[] {
    const custom = localStorage.getItem('luxlab:signaling-servers')
    if (custom) {
        try {
            return JSON.parse(custom)
        } catch {
            // Ignore et utilise les défauts
        }
    }
    return DEFAULT_SIGNALING_SERVERS
}

export function setSignalingServers(servers: string[]) {
    localStorage.setItem('luxlab:signaling-servers', JSON.stringify(servers))
}

// ─── Types ─────────────────────────────────────────────────────────

export type CollabStatus = 'offline' | 'connecting' | 'connected' | 'disconnected'

export interface CollabUser {
    clientId: number
    name: string
    color: string
    cursor: { x: number; y: number; t: number } | null
}

interface CollabCallbacks {
    onComponentsChange?: (comps: unknown[]) => void
    onUsersChange?: (users: CollabUser[]) => void
    onStatusChange?: (status: CollabStatus) => void
}

// ─── État du module ──────────────────────────────────────────────

let ydoc: Y.Doc | null = null
let provider: WebrtcProvider | null = null
let ycomps: Y.Array<unknown> | null = null
let callbacks: CollabCallbacks = {}

const CURSOR_COLORS = [
    '#5b9bd5', '#7ecb8f', '#e6a84a', '#e05c5c',
    '#c084fc', '#5bc8e0', '#a8cb5b', '#e6789a',
]

function randomColor(): string {
    return CURSOR_COLORS[Math.floor(Math.random() * CURSOR_COLORS.length)]
}

// ─── Rejoindre une session ────────────────────────────────────────

export function joinSession(
    roomId: string,
    userName: string,
    onUpdate: CollabCallbacks
): { roomId: string; userName: string; color: string; clientId: number } {
    if (ydoc) leaveSession()

    callbacks = { ...callbacks, ...onUpdate }

    ydoc = new Y.Doc()
    ycomps = ydoc.getArray('components')

    callbacks.onStatusChange?.('connecting')

    // Préfixe la room pour éviter les collisions avec d'autres apps
    // utilisant les mêmes serveurs de signaling publics
    const namespacedRoom = `luxlab-v2:${roomId}`

    try {
        provider = new WebrtcProvider(namespacedRoom, ydoc, {
            signaling: getSignalingServers(),
            // Pas de mot de passe par défaut — la room ID fait office de secret partagé
            maxConns: 20,
            filterBcConns: true,
        })

        provider.on('synced', ({ synced }: { synced: boolean }) => {
            if (synced) {
                callbacks.onStatusChange?.('connected')
            }
        })

        // y-webrtc n'a pas d'event 'status' uniforme comme y-websocket —
        // on observe l'état des pairs connectés
        provider.on('peers', ({ webrtcPeers }: { webrtcPeers: string[] }) => {
            callbacks.onStatusChange?.(webrtcPeers.length > 0 ? 'connected' : 'connecting')
        })

    } catch (err) {
        console.warn('[Collab] Impossible d\'initialiser WebRTC:', err)
        callbacks.onStatusChange?.('disconnected')
    }

    // Awareness — présence utilisateur (curseur, nom, couleur)
    const color = randomColor()
    const clientId = ydoc.clientID

    if (provider?.awareness) {
        provider.awareness.setLocalStateField('user', {
            name: userName,
            color,
            cursor: null,
        })

        provider.awareness.on('change', () => {
            const users: CollabUser[] = []
            provider!.awareness.getStates().forEach((state, cid) => {
                if (state.user && cid !== clientId) {
                    users.push({ clientId: cid, ...state.user } as CollabUser)
                }
            })
            callbacks.onUsersChange?.(users)
        })
    }

    // Synchronisation des composants
    ycomps.observe(() => {
        callbacks.onComponentsChange?.(ycomps!.toArray())
    })

    return { roomId, userName, color, clientId }
}

// ─── Synchroniser les composants ─────────────────────────────────

export function syncComponents(components: unknown[]) {
    if (!ydoc || !ycomps) return
    ydoc.transact(() => {
        ycomps!.delete(0, ycomps!.length)
        if (components.length > 0) {
            ycomps!.push(components)
        }
    })
}

// ─── Mettre à jour le curseur ─────────────────────────────────────

export function updateCursor(x: number, y: number) {
    if (!provider?.awareness) return
    const current = provider.awareness.getLocalState()
    provider.awareness.setLocalStateField('user', {
        ...(current?.user || {}),
        cursor: { x, y, t: Date.now() },
    })
}

// ─── Récupérer les curseurs distants ──────────────────────────────
// NOUVEAU v2 : expose une API claire pour le rendu des curseurs,
// qui était présent côté logique en v1 mais jamais rendu visuellement.

export function getRemoteCursors(): Array<{ clientId: number; color: string; x: number; y: number }> {
    if (!provider?.awareness) return []

    const cursors: Array<{ clientId: number; color: string; x: number; y: number }> = []
    const localId = ydoc?.clientID

    provider.awareness.getStates().forEach((state, clientId) => {
        if (clientId === localId) return
        const user = state.user as CollabUser | undefined
        if (user?.cursor) {
            // Ignorer les curseurs trop anciens (> 5s, utilisateur probablement parti)
            if (Date.now() - user.cursor.t < 5000) {
                cursors.push({
                    clientId,
                    color: user.color,
                    x: user.cursor.x,
                    y: user.cursor.y,
                })
            }
        }
    })

    return cursors
}

// ─── Quitter la session ───────────────────────────────────────────

export function leaveSession() {
    try { provider?.destroy() } catch { /* ignore */ }
    try { ydoc?.destroy() } catch { /* ignore */ }
    ydoc = null
    provider = null
    ycomps = null
}

// ─── Infos session ────────────────────────────────────────────────

export function getSessionInfo() {
    if (!provider) return null

    const users: CollabUser[] = []
    provider.awareness?.getStates().forEach((state, clientId) => {
        if (state.user) users.push({ clientId, ...state.user } as CollabUser)
    })

    return {
        connected: provider.connected,
        userCount: users.length,
        users,
        signalingServers: getSignalingServers(),
        isP2P: true,   // toujours vrai en v2 — pas de serveur dédié
    }
}

export function isInSession(): boolean {
    return !!provider
}
