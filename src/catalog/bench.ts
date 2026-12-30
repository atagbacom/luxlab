import type { LabComponent } from '../types'
import { COMPONENT_TYPES } from './pack'

const NAMES: Record<string, string> = {
  source: 'source', lens: 'lentille', mirror: 'miroir', prism: 'prisme', screen: 'ecran', filter: 'filtre', blocker: 'obstacle',
  'dichroic-mirror': 'dichroique', slit2: 'fentes', grating: 'reseau', polarizer: 'polariseur', beamsplitter: 'separateur',
  'photon-source': 'photons', spectrometer: 'spectro', 'spectral-filter': 'filtre',
}

// Donne aux composants du banc des noms lisibles dans une formule :
// lentille1, lentille2, ecran… de gauche à droite.
export function nameBench(bench: Array<{ type: string; x: number; y: number; params: Record<string, unknown> }>): LabComponent[] {
  const known = bench.filter((c) => COMPONENT_TYPES.includes(c.type)).sort((a, b) => a.x - b.x)
  const total = new Map<string, number>(), seen = new Map<string, number>()
  for (const c of known) total.set(NAMES[c.type], (total.get(NAMES[c.type]) ?? 0) + 1)
  return known.map((c) => {
    const name = NAMES[c.type]
    const rank = (seen.get(name) ?? 0) + 1
    seen.set(name, rank)
    return { id: total.get(name)! > 1 ? `${name}${rank}` : name, type: c.type, x: Math.round(c.x), y: Math.round(c.y), params: { ...c.params } }
  })
}
