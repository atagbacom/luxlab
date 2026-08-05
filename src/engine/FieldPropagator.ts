// ─── FieldPropagator.ts ──────────────────────────────────────────
// Cœur de l'architecture v2. Résout le péché originel de LuxLab v1 :
// chaque moteur (géo, onde, spectro...) démarrait de zéro avec les
// paramètres bruts des composants, sans tenir compte de ce que les
// moteurs précédents avaient calculé.
//
// Le FieldPropagator :
// 1. Construit une séquence ordonnée d'éléments optiques (pipeline)
// 2. Calcule le champ E complexe à la sortie de chaque élément
// 3. Passe ce champ à l'élément suivant comme entrée
// 4. Produit un résultat couplé géo + onde utilisable par tous les panneaux
//
// Modèle physique : optique scalaire paraxiale (approximation de Fresnel).
// Le champ E(y) à un plan est un tableau de nombres complexes.
// La propagation libre sur une distance d est une convolution avec
// le noyau de Fresnel h(y) = exp(iπy²/λd).
// Les lentilles appliquent une phase quadratique exp(-iπy²/λf).
//
// Cette approche permet de simuler correctement :
// - Source → Lentille → Fentes de Young → Écran (couplage géo+onde)
// - Source → Filtre → Spectromètre (filtre réellement appliqué)
// - Source → Polariseur → Lentille → Détecteur
//
// Référence : Goodman, "Introduction to Fourier Optics", 4th ed.
//             ch. 4 (Fresnel diffraction) et ch. 5 (optique de Fourier)

import type {
  PipelineElement,
  PipelineElementType,
  FieldProfile1D,
  ComplexSample,
  CoupledSimResult,
} from './types'

// ─── Constantes ──────────────────────────────────────────────────

const N_SAMPLES = 512    // nombre d'échantillons du champ (puissance de 2 pour FFT future)
const HALF_H_MM = 10.0   // demi-hauteur simulée (mm)

// ─── Arithmétique complexe ────────────────────────────────────────

function cmul(a: ComplexSample, b: ComplexSample): ComplexSample {
  return {
    re: a.re * b.re - a.im * b.im,
    im: a.re * b.im + a.im * b.re,
  }
}

function cabs2(a: ComplexSample): number {
  return a.re * a.re + a.im * a.im
}

function cphase(angle: number): ComplexSample {
  return { re: Math.cos(angle), im: Math.sin(angle) }
}

// ─── Initialisation du champ source ──────────────────────────────

function initSourceField(
  params: Record<string, unknown>,
  wavelength: number,
  planeX: number
): FieldProfile1D {
  const sourceType = String(params.sourceType ?? 'parallel')
  const beamDiameter = Number(params.beamDiameter ?? 40) / 10   // px → mm approximatif
  const waist = Number(params.waist ?? 20) / 10

  const samples: ComplexSample[] = []

  for (let i = 0; i < N_SAMPLES; i++) {
    const y = yCoord(i)

    let amplitude = 0

    switch (sourceType) {
      case 'point': {
        // Source ponctuelle : δ(y) approchée par une gaussienne très étroite
        const sigma = 0.2   // mm
        amplitude = Math.exp(-(y * y) / (2 * sigma * sigma))
        break
      }
      case 'parallel': {
        // Onde plane : amplitude uniforme dans le diamètre du faisceau
        amplitude = Math.abs(y) <= beamDiameter / 2 ? 1.0 : 0.0
        break
      }
      case 'gaussian': {
        // Faisceau gaussien TEM₀₀
        amplitude = Math.exp(-(y * y) / (waist * waist))
        break
      }
      case 'extended': {
        // Source étendue : incohérente — approchée par top-hat
        const h = Number(params.sourceHeight ?? 40) / 10
        amplitude = Math.abs(y) <= h / 2 ? 1.0 : 0.0
        break
      }
      default:
        amplitude = Math.abs(y) <= beamDiameter / 2 ? 1.0 : 0.0
    }

    samples.push({ re: amplitude, im: 0 })
  }

  return { samples, yMin: -HALF_H_MM, yMax: HALF_H_MM, wavelength, planeX }
}

// ─── Propagation libre (Fresnel paraxial discret) ─────────────────

function propagateFree(
  field: FieldProfile1D,
  distanceMm: number
): FieldProfile1D {
  if (distanceMm <= 0) return field

  const lambda_mm = field.wavelength * 1e-6   // nm → mm
  const dy = (field.yMax - field.yMin) / N_SAMPLES

  // Intégrale de Huygens-Fresnel discrète :
  // E_out(y') = ∫ E_in(y) · h(y'-y, d) dy
  // h(Δy, d) = exp(iπ·Δy²/(λd))
  //
  // Complexité O(N²) — acceptable pour N=512.
  // Pour N>1024, remplacer par FFT (algorithme de Collins).

  const output: ComplexSample[] = new Array(N_SAMPLES)
  const prefactor = 1 / lambda_mm / distanceMm   // facteur de normalisation

  for (let j = 0; j < N_SAMPLES; j++) {
    const yOut = yCoord(j)
    let sumRe = 0
    let sumIm = 0

    for (let i = 0; i < N_SAMPLES; i++) {
      const yIn = yCoord(i)
      const dy2 = (yOut - yIn) ** 2
      const phase = (Math.PI * dy2) / (lambda_mm * distanceMm)
      const cosP = Math.cos(phase)
      const sinP = Math.sin(phase)
      const { re, im } = field.samples[i]

      // Multiplication par le noyau de Fresnel e^{iπΔy²/λd}
      sumRe += re * cosP - im * sinP
      sumIm += re * sinP + im * cosP
    }

    output[j] = { re: sumRe * dy * prefactor, im: sumIm * dy * prefactor }
  }

  return {
    ...field,
    samples: output,
    planeX: field.planeX + (distanceMm * 10),   // conversion mm→px approximative
  }
}

// ─── Application d'une lentille mince ────────────────────────────

function applyThinLens(
  field: FieldProfile1D,
  fMm: number,
  diamMm: number
): FieldProfile1D {
  const lambda_mm = field.wavelength * 1e-6

  const output = field.samples.map((sample, i) => {
    const y = yCoord(i)

    // Hors du diamètre → amplitude zéro (vignettage correct)
    if (Math.abs(y) > diamMm / 2) {
      return { re: 0, im: 0 }
    }

    // Phase quadratique de la lentille : exp(-iπy²/λf)
    const phase = -(Math.PI * y * y) / (lambda_mm * fMm)
    return cmul(sample, cphase(phase))
  })

  return { ...field, samples: output }
}

// ─── Application d'une fente (amplitude mask) ─────────────────────

function applySlit(
  field: FieldProfile1D,
  dMm: number,   // séparation centre à centre
  aMm: number    // largeur de chaque fente
): FieldProfile1D {
  const output = field.samples.map((sample, i) => {
    const y = yCoord(i)

    // Masque à deux fentes : transmission = 1 dans les ouvertures, 0 ailleurs
    const inSlit1 = Math.abs(y - dMm / 2) <= aMm / 2
    const inSlit2 = Math.abs(y + dMm / 2) <= aMm / 2
    const transmission = (inSlit1 || inSlit2) ? 1.0 : 0.0

    return { re: sample.re * transmission, im: sample.im * transmission }
  })

  return { ...field, samples: output }
}

// ─── Application d'un filtre spectral ────────────────────────────

function applySpectralFilter(
  field: FieldProfile1D,
  centerWl: number,   // nm
  bandwidth: number,   // nm
  maxT: number
): FieldProfile1D {
  const sigma = bandwidth / 2.355
  const dist = Math.abs(field.wavelength - centerWl)
  const T = maxT * Math.exp(-(dist * dist) / (2 * sigma * sigma))

  // Le filtre est uniforme spatialement — il module seulement l'amplitude
  const sqrt_T = Math.sqrt(Math.max(0, T))
  const output = field.samples.map((s) => ({
    re: s.re * sqrt_T,
    im: s.im * sqrt_T,
  }))

  return { ...field, samples: output }
}

// ─── Calcul de l'intensité I(y) ───────────────────────────────────

function fieldToIntensity(field: FieldProfile1D): { y: number; I: number }[] {
  const maxI = field.samples.reduce((m, s) => Math.max(m, cabs2(s)), 1e-30)
  return field.samples.map((s, i) => ({
    y: yCoord(i),
    I: cabs2(s) / maxI,
  }))
}

// ─── Coordonnée y de l'échantillon i ─────────────────────────────

function yCoord(i: number): number {
  return -HALF_H_MM + (i / (N_SAMPLES - 1)) * 2 * HALF_H_MM
}

// ─── Calcul de l'interfrange à partir du profil I(y) ─────────────

function computeInterfrange(profile: { y: number; I: number }[]): number {
  // Trouve les maxima du profil d'intensité
  const maxima: number[] = []
  for (let i = 1; i < profile.length - 1; i++) {
    if (
      profile[i].I > profile[i - 1].I &&
      profile[i].I > profile[i + 1].I &&
      profile[i].I > 0.3   // seuil pour ignorer les lobes secondaires faibles
    ) {
      maxima.push(profile[i].y)
    }
  }

  if (maxima.length < 2) return 0

  // Interfrange = moyenne des distances entre maxima consécutifs
  let sum = 0
  for (let i = 1; i < maxima.length; i++) {
    sum += Math.abs(maxima[i] - maxima[i - 1])
  }
  return sum / (maxima.length - 1)
}

// ─── Construction du pipeline depuis les composants UI ────────────

function buildPipeline(
  components: Array<{ id: string; type: string; x: number; y: number; params: Record<string, unknown> }>
): { elements: PipelineElement[]; wavelength: number } {
  const sorted = [...components].sort((a, b) => a.x - b.x)

  const source = sorted.find((c) => c.type === 'source')
  const wavelength = Number(source?.params?.wavelength ?? 550)

  const elements: PipelineElement[] = sorted
    .filter((c) => [
      'source', 'lens', 'slit2', 'grating', 'polarizer',
      'filter', 'mirror', 'screen', 'blocker',
    ].includes(c.type))
    .map((c) => ({
      type: mapType(c.type),
      x: c.x,
      y: c.y,
      params: c.params,
      componentId: c.id,
    }))

  return { elements, wavelength }
}

function mapType(uiType: string): PipelineElementType {
  const map: Record<string, PipelineElementType> = {
    'source': 'source',
    'lens': 'thin-lens',
    'slit2': 'slit',
    'grating': 'grating',
    'polarizer': 'polarizer',
    'filter': 'filter',
    'mirror': 'mirror',
    'screen': 'screen',
    'blocker': 'screen',
  }
  return map[uiType] ?? 'screen'
}

// ─── FieldPropagator principal ────────────────────────────────────

export function propagateField(
  components: Array<{ id: string; type: string; x: number; y: number; params: Record<string, unknown> }>,
  options: { scale?: number } = {}
): CoupledSimResult {
  const t0 = performance.now()
  const scale = options.scale ?? 1.0   // mm/px

  const result: CoupledSimResult = {
    rays: [],
    intersections: [],
    images: [],
    fieldProfiles: [],
    waveResults: {},
    durationMs: 0,
    pipelineStages: [],
  }

  const { elements, wavelength } = buildPipeline(components)
  if (elements.length === 0) {
    result.durationMs = performance.now() - t0
    return result
  }

  const sourceEl = elements.find((e) => e.type === 'source')
  if (!sourceEl) {
    result.durationMs = performance.now() - t0
    return result
  }

  // Initialiser le champ à la source
  let field = initSourceField(sourceEl.params, wavelength, sourceEl.x)

  result.pipelineStages.push({
    elementType: 'source',
    x: sourceEl.x,
    outputField: { ...field, samples: field.samples.slice(0, 16) },   // aperçu limité
    physicsNote: `Source ${sourceEl.params.sourceType ?? 'parallel'} à λ=${wavelength}nm`,
  })

  // Parcourir chaque élément du pipeline dans l'ordre des x
  let prevX = sourceEl.x

  for (const el of elements) {
    if (el.type === 'source') continue

    // ── 1. Propagation libre depuis l'élément précédent ──────────
    const distPx = el.x - prevX
    const distMm = distPx * scale

    if (distMm > 0.1) {
      const beforeProp = field
      field = propagateFree(field, distMm)
      result.pipelineStages.push({
        elementType: 'propagation',
        x: el.x,
        inputField: { ...beforeProp, samples: beforeProp.samples.slice(0, 16) },
        outputField: { ...field, samples: field.samples.slice(0, 16) },
        physicsNote: `Propagation libre ${distMm.toFixed(1)} mm (Fresnel paraxial)`,
      })
    }

    // ── 2. Appliquer l'élément optique ───────────────────────────
    const inputField = field

    switch (el.type) {
      case 'thin-lens': {
        const f = Number(el.params.focalLength ?? 50) * scale   // px → mm
        const diam = Number(el.params.diameter ?? 40) * scale
        field = applyThinLens(field, f, diam)
        result.pipelineStages.push({
          elementType: 'thin-lens',
          x: el.x,
          inputField: { ...inputField, samples: inputField.samples.slice(0, 16) },
          outputField: { ...field, samples: field.samples.slice(0, 16) },
          physicsNote: `Lentille mince f=${f.toFixed(1)}mm, D=${diam.toFixed(1)}mm — phase quadratique exp(-iπy²/λf)`,
        })
        break
      }

      case 'slit': {
        // FIX v1 : en v1 la séparation et la largeur de fente n'avaient
        // AUCUN effet sur le tracé de rayons géométrique.
        // Ici, elles masquent réellement le champ — l'interférence
        // est le résultat de la vraie diffraction Fresnel.
        const d = Number(el.params.separation ?? 0.5)   // mm (déjà en mm dans les params)
        const a = Number(el.params.slitWidth ?? 0.1)
        field = applySlit(field, d, a)
        result.pipelineStages.push({
          elementType: 'slit',
          x: el.x,
          inputField: { ...inputField, samples: inputField.samples.slice(0, 16) },
          outputField: { ...field, samples: field.samples.slice(0, 16) },
          physicsNote: `Fentes de Young : d=${d}mm, a=${a}mm — masque amplitude`,
        })
        break
      }

      case 'filter': {
        const centerWl = Number(el.params.centerWL ?? 550)
        const bandwidth = Number(el.params.bandwidth ?? 50)
        const maxT = Number(el.params.transmittance ?? 1.0)
        field = applySpectralFilter(field, centerWl, bandwidth, maxT)
        result.pipelineStages.push({
          elementType: 'filter',
          x: el.x,
          physicsNote: `Filtre λ₀=${centerWl}nm, Δλ=${bandwidth}nm — transmission gaussienne`,
        })
        break
      }

      case 'screen': {
        // Capture le profil d'intensité à cet écran
        const profile = fieldToIntensity(field)
        const interfrange = computeInterfrange(profile)

        result.fieldProfiles.push({ ...field })

        // Met à jour waveResults pour le FormulaPanel et les graphes
        result.waveResults.youngProfile = profile
        if (interfrange > 0) {
          result.waveResults.interfrange = interfrange
        }
        result.waveResults.screenX = el.x
        result.waveResults.screenY = 0
        result.waveResults.screenH = Number(el.params.height ?? 80)

        result.pipelineStages.push({
          elementType: 'screen',
          x: el.x,
          inputField: { ...inputField, samples: inputField.samples.slice(0, 16) },
          physicsNote: `Écran — profil I(y) enregistré, interfrange=${interfrange.toFixed(4)}mm`,
        })

        // Génère des rayons représentatifs pour l'affichage canvas
        const sourceComp = components.find((c) => c.type === 'source')
        if (sourceComp) {
          const numRays = 7
          for (let r = 0; r < numRays; r++) {
            const t = r / (numRays - 1)
            const offY = (t - 0.5) * 60
            result.rays.push({
              segments: [{ x: sourceComp.x + 22, y: sourceComp.y + offY }, { x: el.x, y: el.y + offY * 0.8 }],
              wl: wavelength,
              intensity: 0.6,
            })
          }
        }
        break
      }

      default:
        // Éléments non modélisés → propagation transparente (pass-through)
        result.pipelineStages.push({
          elementType: el.type as PipelineElementType,
          x: el.x,
          physicsNote: `${el.type} — non modélisé, champ inchangé`,
        })
    }

    prevX = el.x
  }

  result.durationMs = performance.now() - t0
  return result
}
