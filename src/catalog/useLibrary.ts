import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { TP_OPTIQUE } from '../experience/tp'
import type { ExperienceDef, TemplateDef } from '../types'
import { MONTAGES } from './montages'
import { parsePack, toExperience, toTemplate, type Pack } from './pack'
import { TP_PACKS } from './tp'

export const OFFICIAL_TPS: ExperienceDef[] = [...TP_OPTIQUE, ...TP_PACKS.map(toExperience)]
export const OFFICIAL_TEMPLATES: TemplateDef[] = MONTAGES.map((m) => toTemplate({ luxlab: 'montage', version: 1, author: 'LuxLab', ...m }, true))
const OFFICIAL_IDS = new Set([...OFFICIAL_TPS, ...OFFICIAL_TEMPLATES].map((p) => p.id))

// ─── Bibliothèque de l'appareil ──────────────────────────────────
// TP et montages créés ici, ouverts depuis un fichier ou pris au
// catalogue de l'école. Ils restent disponibles sans connexion.

interface Library {
  packs: Pack[]
  schoolKey: string
  add: (pack: Pack) => Pack
  remove: (id: string) => void
  setSchoolKey: (key: string) => void
}

export const useLibrary = create<Library>()(persist((set) => ({
  packs: [], schoolKey: '',
  add: (pack) => {
    const saved = OFFICIAL_IDS.has(pack.id) ? { ...pack, id: newId(pack.title) } : pack
    set((s) => ({ packs: [saved, ...s.packs.filter((p) => p.id !== saved.id)] }))
    return saved
  },
  remove: (id) => set((s) => ({ packs: s.packs.filter((p) => p.id !== id) })),
  setSchoolKey: (schoolKey) => set({ schoolKey }),
}), {
  name: 'luxlab:bibliotheque',
  // Un enregistrement abîmé ne doit pas empêcher LuxLab de démarrer.
  merge: (stored, current) => {
    const s = (stored ?? {}) as Partial<Library>
    return {
      ...current,
      schoolKey: typeof s.schoolKey === 'string' ? s.schoolKey : '',
      packs: (Array.isArray(s.packs) ? s.packs : []).flatMap((p) => { const r = parsePack(p); return r.pack ? [r.pack] : [] }),
    }
  },
}))

export function newId(title: string): string {
  const slug = title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)
  const tail = Array.from(crypto.getRandomValues(new Uint8Array(3)), (b) => b.toString(16).padStart(2, '0')).join('')
  return `${slug || 'document'}-${tail}`
}

export const allTps = (): ExperienceDef[] =>
  [...useLibrary.getState().packs.flatMap((p) => (p.luxlab === 'tp' ? [toExperience(p)] : [])), ...OFFICIAL_TPS]
