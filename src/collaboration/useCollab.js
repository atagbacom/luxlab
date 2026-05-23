/**
 * src/collaboration/useCollab.js
 *
 * Hook React pour la collaboration LAN
 * Utilise y-websocket via collabSession.js
 */

import { useState, useEffect, useRef, useCallback } from 'react'
import {
  joinSession,
  leaveSession,
  syncComponents,
  updateCursor,
  isInSession,
} from './collabSession'
import { useSimStore } from '../store/useSimStore'

export function useCollab() {
  const [status,    setStatus]    = useState('offline')
  const [users,     setUsers]     = useState([])
  const [roomId,    setRoomId]    = useState('')
  const [localUser, setLocalUser] = useState(null)

  const { components, setComponents } = useSimStore()

  // Anti-rebond pour éviter les boucles de sync
  const isSyncing    = useRef(false)
  const syncTimer    = useRef(null)

  // ─── Rejoindre ────────────────────────────────────────────────

  const join = useCallback((room, name) => {
    if (!room.trim() || !name.trim()) return

    const info = joinSession(room.trim(), name.trim(), {
      onComponentsChange: (comps) => {
        // Ignorer si on vient de sync nous-mêmes
        if (isSyncing.current) return
        isSyncing.current = true
        setComponents(comps)
        setTimeout(() => { isSyncing.current = false }, 100)
      },
      onUsersChange:  (u) => setUsers(u),
      onStatusChange: (s) => setStatus(s),
    })

    setRoomId(room.trim())
    setLocalUser(info)
  }, [setComponents])

  // ─── Quitter ──────────────────────────────────────────────────

  const leave = useCallback(() => {
    leaveSession()
    setStatus('offline')
    setUsers([])
    setRoomId('')
    setLocalUser(null)
  }, [])

  // ─── Sync locale → Yjs (debounce 200ms) ──────────────────────

  useEffect(() => {
    if (status !== 'connected' || !isInSession()) return

    // Ne pas sync si le changement vient de Yjs (évite la boucle)
    if (isSyncing.current) return

    clearTimeout(syncTimer.current)
    syncTimer.current = setTimeout(() => {
      isSyncing.current = true
      syncComponents(components)
      setTimeout(() => { isSyncing.current = false }, 100)
    }, 200)

    return () => clearTimeout(syncTimer.current)
  }, [components, status])

  // ─── Nettoyage au démontage ───────────────────────────────────

  useEffect(() => () => {
    clearTimeout(syncTimer.current)
    leaveSession()
  }, [])

  // ─── Mise à jour curseur ──────────────────────────────────────

  const updateCursorPos = useCallback((x, y) => {
    if (status === 'connected') updateCursor(x, y)
  }, [status])

  return {
    join,
    leave,
    status,
    users,
    roomId,
    localUser,
    isConnected:  status === 'connected',
    updateCursor: updateCursorPos,
  }
}