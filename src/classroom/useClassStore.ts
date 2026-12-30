import { useEffect } from 'react'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { useExperienceStore } from '../experience/useExperienceStore'
import { snapshot, type ClassEntry, type Snapshot } from './progress'

// Le suivi en direct passe par le serveur de classe (`npm run classe`),
// lancé sur l'ordinateur de l'enseignant. Sans lui, l'élève remet un code.

interface ClassStore {
  name: string
  group: string
  student: string
  joined: { code: string; label: string } | null
  teaching: { code: string; key: string; label: string } | null
  imported: ClassEntry[]
  setIdentity: (p: { name?: string; group?: string }) => void
  setJoined: (j: ClassStore['joined']) => void
  setTeaching: (t: ClassStore['teaching']) => void
  importEntries: (list: Snapshot[]) => void
  clearImported: () => void
}

const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('')

export const useClassStore = create<ClassStore>()(persist((set) => ({
  name: '', group: '', student: newId(), joined: null, teaching: null, imported: [],
  setIdentity: (p) => set(p),
  setJoined: (joined) => set({ joined }),
  setTeaching: (teaching) => set({ teaching }),
  importEntries: (list) => set((s) => {
    const byKey = new Map(s.imported.map((e) => [`${e.student}|${e.tp}`, e]))
    for (const e of list) byKey.set(`${e.name}|${e.tp}`, { ...e, student: e.name, at: Date.now() })
    return { imported: [...byKey.values()] }
  }),
  clearImported: () => set({ imported: [] }),
}), { name: 'luxlab:classe' }))

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`/api${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...init?.headers } })
  if (!r.headers.get('content-type')?.includes('json')) throw new Error('Pas de serveur de classe à cette adresse.')
  const body = await r.json() as T & { error?: string }
  if (!r.ok) throw new Error(body.error ?? 'Le serveur de classe a refusé la demande.')
  return body
}

let serverCheck: Promise<boolean> | null = null
export const hasClassServer = (): Promise<boolean> =>
  serverCheck ??= api<{ luxlab?: boolean }>('/ping').then((r) => r.luxlab === true).catch(() => false)

// Envoie l'avancement à chaque changement, et réessaie si le réseau coupe.
export function useClassReporting(): void {
  const tp = useExperienceStore((s) => s.activeExperience)
  const progress = useExperienceStore((s) => s.progress)
  const { joined, name, student } = useClassStore()

  useEffect(() => {
    if (!tp || !progress || !joined) return
    let retry: ReturnType<typeof setTimeout>
    let stopped = false
    const send = () => {
      api(`/classes/${joined.code}/progress`, { method: 'POST', body: JSON.stringify({ student, ...snapshot(tp, progress, name) }) })
        .catch(() => { if (!stopped) retry = setTimeout(send, 8000) })
    }
    retry = setTimeout(send, 400)
    return () => { stopped = true; clearTimeout(retry) }
  }, [tp, progress, joined, name, student])
}
