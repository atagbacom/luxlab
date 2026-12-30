import type { ExperienceDef, ExperienceProgress } from '../types'

// Ce que l'enseignant voit pour un élève et un TP : l'avancement, pas
// les réponses.
export interface Snapshot {
  name: string
  tp: string
  title: string
  step: number        // étapes validées
  total: number
  stepTitle: string   // étape en cours
  fails: number       // essais ratés sur l'étape en cours
  done: boolean
}

export interface ClassEntry extends Snapshot { student: string; at: number }

export function snapshot(tp: ExperienceDef, p: ExperienceProgress, name: string): Snapshot {
  const current = tp.steps[p.currentStepIndex]
  return {
    name: name.trim() || 'Sans nom', tp: tp.id, title: tp.title,
    step: p.completed ? tp.steps.length : p.currentStepIndex, total: tp.steps.length,
    stepTitle: p.completed ? '' : current?.title ?? '',
    fails: p.completed ? 0 : p.failedAttempts?.[current?.id ?? -1] ?? 0,
    done: p.completed,
  }
}

// ─── Code de résultat ────────────────────────────────────────────
// Remise sans serveur : l'élève envoie ce code par messagerie. La somme
// de contrôle détecte un copier-coller incomplet, pas une tricherie.

const checksum = (s: string) => {
  let h = 0x811c9dc5
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193)
  return (h >>> 0).toString(36)
}

export function encodeReceipt(s: Snapshot): string {
  const bytes = new TextEncoder().encode(JSON.stringify([s.name, s.tp, s.title, s.step, s.total, s.stepTitle, s.fails, s.done]))
  const body = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  return `LUX.${body}.${checksum(body)}`
}

export function decodeReceipts(text: string): { found: Snapshot[]; broken: number } {
  const found: Snapshot[] = []
  let broken = 0
  for (const [, body, sum] of text.matchAll(/LUX\.([\w-]+)(?:\.(\w+))?/g)) {
    try {
      if (checksum(body) !== sum) throw new Error('incomplet')
      const raw = atob(body.replace(/-/g, '+').replace(/_/g, '/'))
      const v = JSON.parse(new TextDecoder().decode(Uint8Array.from(raw, (c) => c.charCodeAt(0)))) as unknown[]
      const [name, tp, title, step, total, stepTitle, fails, done] = v
      if (typeof name !== 'string' || typeof tp !== 'string' || typeof title !== 'string' || typeof step !== 'number' || typeof total !== 'number') throw new Error('format')
      found.push({ name: name.slice(0, 40), tp, title: title.slice(0, 80), step, total, stepTitle: String(stepTitle).slice(0, 60), fails: Number(fails) || 0, done: done === true })
    } catch { broken++ }
  }
  return { found, broken }
}

// ─── Où la classe bloque ─────────────────────────────────────────

export function stuckSteps(entries: Snapshot[]): { title: string; step: string; count: number }[] {
  const groups = new Map<string, { title: string; step: string; count: number }>()
  for (const e of entries) {
    if (e.done) continue
    const key = `${e.tp}|${e.stepTitle}`
    const g = groups.get(key) ?? { title: e.title, step: e.stepTitle, count: 0 }
    g.count++
    groups.set(key, g)
  }
  return [...groups.values()].sort((a, b) => b.count - a.count)
}
