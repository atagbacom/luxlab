// ─── collabP2P.ts ────────────────────────────────────────────────
// Plusieurs élèves sur le même banc. Les données passent directement
// d'un navigateur à l'autre (WebRTC) ; le serveur de classe ne sert qu'à
// les mettre en relation. Les serveurs publics de y-webrtc ne répondent
// plus : ils ne sont plus utilisés.

import { create } from 'zustand'
import * as Y from 'yjs'
import { WebrtcProvider } from 'y-webrtc'
import { useSimStore, type SimComponent } from '../store/useSimStore'

export interface Mate { id: number; name: string; color: string }

interface CollabState {
  room: string | null
  mates: Mate[]          // les autres participants
  connected: boolean
}

export const useCollab = create<CollabState>(() => ({ room: null, mates: [], connected: false }))

const COLORS = ['#5b9bd5', '#7ecb8f', '#e6a84a', '#e05c5c', '#c084fc', '#5bc8e0', '#a8cb5b', '#e6789a']
const MAX_COMPONENTS = 60

let stop: (() => void) | null = null

export const signalingUrl = () =>
  `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/signaling`

// Rien de ce qui arrive d'un autre navigateur n'est cru sur parole.
export function cleanComponent(id: string, value: unknown): SimComponent | null {
  const c = value as Partial<SimComponent> | null
  if (!c || typeof c !== 'object' || typeof c.type !== 'string' || !/^[a-z0-9-]{1,30}$/.test(c.type)) return null
  if (!Number.isFinite(c.x) || !Number.isFinite(c.y) || typeof c.params !== 'object' || c.params === null) return null
  const params = Object.fromEntries(Object.entries(c.params).slice(0, 40).filter(([, v]) =>
    typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && v.length <= 60)))
  return { id, type: c.type, x: c.x!, y: c.y!, params }
}

// Écrit seulement ce qui a changé : deux élèves peuvent régler deux
// composants différents au même moment sans s'écraser.
export function pushChanges(map: Y.Map<unknown>, components: SimComponent[]): void {
  const keep = new Set(components.map((c) => c.id))
  for (const id of map.keys()) if (!keep.has(id)) map.delete(id)
  for (const { id, ...rest } of components) {
    if (JSON.stringify(map.get(id)) !== JSON.stringify(rest)) map.set(id, structuredClone(rest))
  }
}

export function readComponents(map: Y.Map<unknown>): SimComponent[] {
  return [...map.entries()].slice(0, MAX_COMPONENTS)
    .map(([id, v]) => cleanComponent(id, v)).filter((c): c is SimComponent => c !== null)
    .sort((a, b) => a.x - b.x || a.id.localeCompare(b.id))
}

export function joinRoom(room: string, name: string, host: boolean): void {
  leaveRoom()
  const doc = new Y.Doc()
  const map = doc.getMap<unknown>('components')
  const provider = new WebrtcProvider(`luxlab:${room}`, doc, { signaling: [signalingUrl()], maxConns: 12 })
  let applying = false
  // Un invité reçoit d'abord le banc de l'hôte ; il n'envoie rien avant.
  let ready = host

  const pull = (_e: unknown, tr: Y.Transaction) => {
    if (tr.local) return
    ready = true
    applying = true
    const { selectedId } = useSimStore.getState()
    const components = readComponents(map)
    useSimStore.setState({ components, selectedId: components.some((c) => c.id === selectedId) ? selectedId : null })
    applying = false
  }
  const presence = () => {
    const mates: Mate[] = []
    provider.awareness.getStates().forEach((state, id) => {
      const user = state.user as { name?: unknown; color?: unknown } | undefined
      if (id === doc.clientID || typeof user?.name !== 'string') return
      const color = COLORS.includes(String(user.color)) ? String(user.color) : COLORS[0]
      mates.push({ id, name: user.name.slice(0, 40), color })
    })
    useCollab.setState({ mates, connected: mates.length > 0 })
  }

  map.observe(pull)
  provider.awareness.on('change', presence)
  provider.awareness.setLocalStateField('user', { name: name.trim() || 'Invité', color: COLORS[doc.clientID % COLORS.length] })
  if (host) doc.transact(() => pushChanges(map, useSimStore.getState().components))
  const unsubscribe = useSimStore.subscribe((s, prev) => {
    if (applying || !ready || s.components === prev.components) return
    doc.transact(() => pushChanges(map, s.components))
  })
  useCollab.setState({ room, mates: [], connected: false })

  stop = () => {
    unsubscribe()
    provider.awareness.off('change', presence)
    provider.destroy()
    doc.destroy()
    useCollab.setState({ room: null, mates: [], connected: false })
  }
}

export function leaveRoom(): void {
  stop?.()
  stop = null
}
