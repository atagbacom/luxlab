import { conjugateImages } from './conjugateImages'
import { propagateField } from './FieldPropagator'
import { prismDeviation } from './materials'
import { ATOMIC_SPECTRA } from '../plugins/@luxlab/spectroscopy/spectra'

// ─── Grandeurs mesurables ────────────────────────────────────────
// Ce qu'un TP peut demander de relever. La même lecture sert à
// l'affichage et au contrôle automatique d'un TP avant publication.

export const HC_EV_NM = 1239.84        // h·c, en eV·nm
export const WIEN_NM_K = 2.897772e6    // λmax·T, en nm·K
export const SODIUM_WORK_EV = 2.28

export const QUANTITIES = {
  'image.distance': { label: 'Distance lentille-image', unit: 'mm' },
  'image.magnification': { label: 'Grandissement', unit: '' },
  'fringe.spacing': { label: 'Interfrange (curseurs)', unit: 'mm' },
  'diffraction.width': { label: 'Largeur de la tache centrale (curseurs)', unit: 'mm' },
  'grating.angle': { label: 'Angle de l\'ordre 1 du réseau', unit: '°' },
  'malus.ratio': { label: 'Intensité transmise I/I₁', unit: '' },
  'prism.deviation': { label: 'Déviation du prisme', unit: '°' },
  'blackbody.peak': { label: 'Longueur d\'onde du maximum', unit: 'nm' },
  'photo.kinetic': { label: 'Énergie cinétique des électrons (sodium)', unit: 'eV' },
  'spectrum.line': { label: 'Longueur d\'onde de la raie choisie', unit: 'nm' },
} as const

export type Quantity = keyof typeof QUANTITIES
export type Readings = Partial<Record<Quantity, number>>

interface Part { id: string; type: string; x: number; y: number; params: Record<string, unknown> }

const num = (v: unknown, fallback: number) => (Number.isFinite(Number(v ?? fallback)) ? Number(v ?? fallback) : fallback)

// Lectures directes, sans calcul de champ : affichées dans les résultats.
export function directReadings(parts: Part[]): Readings {
  const out: Readings = {}
  const source = parts.find((c) => c.type === 'source')
  const prism = parts.find((c) => c.type === 'prism')
  if (source && prism) {
    const D = prismDeviation(String(prism.params.material ?? 'BK7'), num(prism.params.apexAngle, 60), num(source.params.wavelength, 550))
    if (D !== null) out['prism.deviation'] = D
  }
  if (source?.params.sourceType === 'blackbody') out['blackbody.peak'] = WIEN_NM_K / Math.max(num(source.params.temperature, 3000), 1)
  const photon = parts.find((c) => c.type === 'photon-source')
  if (photon) out['photo.kinetic'] = Math.max(0, HC_EV_NM / num(photon.params.wavelength, 700) - SODIUM_WORK_EV)
  // Raies de Balmer : `line` est le niveau de départ n (n → 2).
  const spectro = parts.find((c) => c.type === 'spectrometer')
  if (spectro?.params.line !== undefined) {
    const lines = ATOMIC_SPECTRA[String(spectro.params.element ?? 'Hydrogène')]
    const wl = lines?.[num(spectro.params.line, 3) - 3]?.wl
    if (wl) out['spectrum.line'] = wl
  }
  return out
}

export function readings(parts: Part[]): Readings {
  const out = directReadings(parts)
  const images = conjugateImages(parts)
  const image = images[images.length - 1]
  if (image) { out['image.distance'] = image.distance; out['image.magnification'] = image.magnification }
  if (parts.some((c) => ['slit2', 'grating', 'polarizer'].includes(c.type))) {
    const w = propagateField(parts).waveResults
    if (w.interfrange) out['fringe.spacing'] = w.interfrange
    if (w.malusFinal !== undefined) out['malus.ratio'] = w.malusFinal
    const first = w.gratingMaxima?.find((m) => m.order === 1)
    if (first) out['grating.angle'] = first.angle
    const slit = parts.find((c) => c.type === 'slit2')
    if (slit && num(slit.params.separation, 0.5) === 0 && w.youngProfile) out['diffraction.width'] = centralWidth(w.youngProfile)
  }
  return out
}

// Écart entre les deux premières extinctions de part et d'autre du centre.
function centralWidth(profile: { y: number; I: number }[]): number {
  const max = Math.max(...profile.map((p) => p.I))
  const mid = Math.round((profile.length - 1) / 2)
  const edge = (dir: 1 | -1) => {
    for (let i = mid + dir; i > 0 && i < profile.length - 1; i += dir) {
      if (profile[i].I < 0.1 * max && profile[i].I <= profile[i + dir].I) return profile[i].y
    }
    return NaN
  }
  return edge(1) - edge(-1)
}
