import type { ConjugateImage } from './types'

// ─── Images conjuguées ────────────────────────────────────────────
// 1/OA' − 1/OA = 1/f'. Un faisceau parallèle équivaut à un objet à
// l'infini : son image est au foyer, sans grossissement défini.

const COLLIMATED = new Set(['parallel', 'gaussian', 'laser'])

export function conjugateImages(
  components: Array<{ id: string; type: string; x: number; y: number; params: Record<string, unknown> }>
): ConjugateImage[] {
  const images: ConjugateImage[] = []
  for (const source of components.filter(c => c.type === 'source')) {
    let atInfinity = COLLIMATED.has(String(source.params.sourceType ?? 'parallel'))
    let object = { x: source.x, y: source.y }
    const lenses = components.filter(c => c.type === 'lens' && c.x > source.x).sort((a, b) => a.x - b.x)
    for (const lens of lenses) {
      const f = Number(lens.params.focalLength ?? 50)
      const p = lens.x - object.x
      if (!atInfinity && Math.abs(p - f) < 1e-9) { atInfinity = true; continue }
      const distance = atInfinity ? f : (p * f) / (p - f)
      const magnification = atInfinity ? NaN : -distance / p
      const y = atInfinity ? lens.y : lens.y + magnification * (object.y - lens.y)
      object = { x: lens.x + distance, y }
      images.push({ ...object, magnification, real: distance > 0, fromLens: lens.id, distance })
      atInfinity = false
    }
  }
  return images
}
