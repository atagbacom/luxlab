import type { SimComponent } from '../store/useSimStore'

// Rien de ce qui arrive d'un autre navigateur ou d'un fichier n'est cru sur parole.
export function cleanComponent(id: string, value: unknown): SimComponent | null {
  const c = value as Partial<SimComponent> | null
  if (!c || typeof c !== 'object' || typeof c.type !== 'string' || !/^[a-z0-9-]{1,30}$/.test(c.type)) return null
  if (!Number.isFinite(c.x) || !Number.isFinite(c.y) || typeof c.params !== 'object' || c.params === null) return null
  const params = Object.fromEntries(Object.entries(c.params).slice(0, 40).filter(([, v]) =>
    typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && v.length <= 60)))
  return { id, type: c.type, x: c.x!, y: c.y!, params }
}
