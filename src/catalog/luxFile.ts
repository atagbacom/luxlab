import { cleanComponent } from '../core/cleanComponent'
// @ts-expect-error — module JS historique
import { isAltered } from '../core/formats/lux.js'
import type { SimComponent } from '../store/useSimStore'
import { checkTp, parsePack, type Pack } from './pack'

// ─── Fichier .lux ────────────────────────────────────────────────
// Une seule extension pour tous les documents : le champ `luxlab` dit ce
// que le fichier contient. Un banc porte un numéro de format (« 1.0 »),
// les autres un nom : « tp », « montage » ou « collection ».
// Rien n'y est exécuté. Les extensions .luxpkg, elles, contiennent du code.

// Assez large pour relire toute sauvegarde : le navigateur garde environ
// 5 Mo de documents, soit moins de 20 Mo une fois mis en page.
export const MAX_ITEMS = 2000
export const MAX_FILE_BYTES = 20_000_000

export interface Collection { luxlab: 'collection'; version: 1; title: string; author?: string; items: Pack[] }

// `same` : déjà là, à l'identique. `replaces` : même identifiant, autre contenu.
export type Row = { title: string } & ({ state: 'new' | 'same' | 'replaces'; pack: Pack } | { state: 'refused'; reason: string })

export type Reading =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'packs'; title: string; rows: Row[] }
  | { kind: 'bench'; title: string; components: SimComponent[]; dropped: number; altered: boolean; zoom?: number; pan?: { x: number; y: number }; fidelity?: 'fast' | 'standard' | 'precise' | 'max' }

const FIDELITIES = ['fast', 'standard', 'precise', 'max'] as const
const error = (message: string): Reading => ({ kind: 'error', message })
const label = (v: unknown, fallback: string) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 80) : fallback)
const num = (v: unknown, min: number, max: number) => (typeof v === 'number' && v >= min && v <= max ? v : undefined)

function readPack(raw: unknown, known: Pack[]): Row {
  const title = label((raw as { title?: unknown } | null)?.title, 'Document sans titre')
  const r = parsePack(raw)
  if (!r.pack) return { title, state: 'refused', reason: r.errors.slice(0, 3).join(' ') }
  // Comparés après le même nettoyage : l'ordre des champs ne compte pas.
  const mine = known.find((p) => p.id === r.pack.id)
  if (mine && JSON.stringify(parsePack(mine).pack) === JSON.stringify(r.pack)) return { title, pack: r.pack, state: 'same' }
  if (r.pack.luxlab === 'tp') {
    const c = checkTp(r.pack)
    if (!c.ok) return { title, state: 'refused', reason: c.message }
  }
  return { title, pack: r.pack, state: mine ? 'replaces' : 'new' }
}

async function readBench(doc: Record<string, unknown>): Promise<Reading> {
  const raw = Array.isArray(doc.components) ? doc.components : null
  if (!raw) return error('Ce fichier ne contient pas de montage.')
  if (raw.length > 200) return error('Ce montage est trop grand : 200 composants au plus.')
  const components: SimComponent[] = []
  for (const part of raw) {
    const id = String((part as { id?: unknown } | null)?.id ?? '').slice(0, 80)
    const c = id && !components.some((o) => o.id === id) ? cleanComponent(id, part) : null
    if (c) components.push(c)
  }
  if (components.length === 0) return error(raw.length ? 'Aucun composant de ce fichier n\'est lisible.' : 'Ce fichier contient un banc vide.')
  const meta = (doc.meta ?? {}) as Record<string, unknown>
  const canvas = (doc.canvas ?? {}) as { zoom?: unknown; pan?: { x?: unknown; y?: unknown } }
  const [x, y] = [num(canvas.pan?.x, -1e5, 1e5), num(canvas.pan?.y, -1e5, 1e5)]
  const fidelity = (doc.settings as { fidelity?: unknown } | undefined)?.fidelity
  return {
    kind: 'bench', title: label(meta.title, 'Sans titre'), components, dropped: raw.length - components.length,
    altered: await isAltered(doc), zoom: num(canvas.zoom, 0.05, 20),
    pan: x !== undefined && y !== undefined ? { x, y } : undefined, fidelity: FIDELITIES.find((f) => f === fidelity),
  }
}

export async function readLux(text: string, known: Pack[]): Promise<Reading> {
  let doc: Record<string, unknown>
  try { doc = JSON.parse(text.replace(/^\uFEFF/, '')) } catch {
    return error(text.startsWith('PK')
      ? 'Ce fichier est une archive. Les extensions .luxpkg contiennent du code et ne s\'installent pas dans LuxLab.'
      : 'Ce fichier est abîmé, ou n\'est pas un fichier LuxLab.')
  }
  if (!doc || typeof doc !== 'object' || !doc.luxlab) return error('Ce fichier n\'est pas un fichier LuxLab.')
  if (doc.luxlab === 'tp' || doc.luxlab === 'montage') { const row = readPack(doc, known); return { kind: 'packs', title: row.title, rows: [row] } }
  if (doc.luxlab === 'collection') {
    if (doc.version !== 1) return error('Ce fichier vient d\'une version plus récente de LuxLab. Mets LuxLab à jour.')
    const items = Array.isArray(doc.items) ? doc.items : []
    if (items.length === 0) return error('Cette collection est vide.')
    if (items.length > MAX_ITEMS) return error(`Cette collection est trop grande : ${MAX_ITEMS} documents au plus.`)
    const seen = new Set<string>()
    const rows: Row[] = []
    let pause = performance.now()
    for (const item of items) {
      const row = readPack(item, known)
      if (row.state !== 'refused' && seen.has(row.pack.id)) rows.push({ title: row.title, state: 'refused', reason: 'Ce document est en double dans le fichier.' })
      else { rows.push(row); if (row.state !== 'refused') seen.add(row.pack.id) }
      // Certains TP sont longs à contrôler : on rend la main à l'écran.
      if (performance.now() - pause > 50) { await new Promise((next) => setTimeout(next)); pause = performance.now() }
    }
    return { kind: 'packs', title: label(doc.title, 'Collection'), rows }
  }
  if (/^1(\.\d+)*$/.test(String(doc.luxlab))) return readBench(doc)
  return error('Ce fichier vient d\'une version plus récente de LuxLab. Mets LuxLab à jour.')
}

export const makeCollection = (title: string, items: Pack[]): Collection =>
  ({ luxlab: 'collection', version: 1, title: title.trim().slice(0, 80) || 'Collection', items })

export const fileName = (title: string): string =>
  `${title.trim().replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'document'}.lux`

// Type neutre : avec « application/json », Android ajoute .json au nom.
export function saveAs(title: string, content: Pack | Collection): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(content, null, 2)], { type: 'application/octet-stream' }))
  const a = document.createElement('a')
  a.href = url; a.download = fileName(title)
  document.body.append(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
