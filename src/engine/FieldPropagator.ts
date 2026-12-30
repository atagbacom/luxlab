// ─── FieldPropagator.ts ──────────────────────────────────────────
// Optique scalaire paraxiale à une dimension (diffraction de Fresnel).
//
// Entre deux ouvertures (source, fentes, monture de lentille), espaces
// libres et lentilles sont réunis dans une matrice ABCD, puis le champ
// est propagé par l'intégrale de Collins :
//
//   E₂(y₂) = 1/√(λB) ∫ E₁(y₁) exp[iπ/(λB)·(A·y₁² − 2y₁y₂ + D·y₂²)] dy₁
//
// Le pas d'échantillonnage est choisi pour chaque intégrale à partir de
// la variation maximale de phase. Un pas fixe (20 mm / 512) créait des
// répliques des franges : 752 µm affichés au lieu de 329 µm.
//
// Références : Goodman, Introduction to Fourier Optics, ch. 4-5 ;
//              Collins, J. Opt. Soc. Am. 60, 1168 (1970).

import type {
  ComplexSample, CoupledSimResult, FieldProfile1D, PipelineElement, PipelineElementType,
} from './types'

type InputComponent = { id: string; type: string; x: number; y: number; params: Record<string, unknown> }

// Matrice de transfert paraxiale depuis la dernière ouverture.
interface Abcd { A: number; B: number; C: number; D: number }

interface Segment { lo: number; hi: number }

interface Plane {
  support: Segment[]          // zones transparentes (mm)
  half: number                // demi-largeur du support (mm)
  feature: number             // plus petite ouverture (mm), fixe la diffraction
  amplitude?: (y: number) => number   // source uniquement
  hop?: { from: Plane; m: Abcd; factor: number }
  need: number                // variation de phase à résoudre (mm⁻¹, × λ)
  y: number[]; w: number[]; re: number[]; im: number[]
}

interface ScreenView { half: number; n: number }

const DEFAULT_HALF_MM = 10
const DEFAULT_SAMPLES = 512
const MAX_SOURCE_SAMPLES = 3000
const MAX_SCREEN_SAMPLES = 4096
const MAX_DISPLAY_SAMPLES = 1024

const free = (m: Abcd, L: number): Abcd => ({ A: m.A + L * m.C, B: m.B + L * m.D, C: m.C, D: m.D })
const lens = (m: Abcd, f: number): Abcd => ({ A: m.A, B: m.B, C: m.C - m.A / f, D: m.D - m.B / f })
const IDENTITY: Abcd = { A: 1, B: 0, C: 0, D: 1 }

const num = (v: unknown, fallback: number): number => {
  const n = Number(v ?? fallback)
  return Number.isFinite(n) ? n : fallback
}

// ─── Source ──────────────────────────────────────────────────────

function sourcePlane(params: Record<string, unknown>): Plane {
  const beamHalf = Math.max(num(params.beamDiameter, 40) / 20, 0.05)
  const waist = Math.max(num(params.waist, 20) / 10, 0.05)
  let half = beamHalf
  let feature = 2 * beamHalf
  let amplitude: (y: number) => number = () => 1

  if (params.sourceType === 'point') {
    const sigma = 0.2
    half = 4 * sigma; feature = sigma
    amplitude = (y) => Math.exp(-(y * y) / (2 * sigma * sigma))
  } else if (params.sourceType === 'gaussian') {
    half = 3 * waist; feature = waist
    amplitude = (y) => Math.exp(-(y * y) / (waist * waist))
  } else if (params.sourceType === 'extended') {
    half = Math.max(num(params.sourceHeight, 40) / 20, 0.05); feature = 2 * half
  }
  return makePlane([{ lo: -half, hi: half }], feature, amplitude)
}

function makePlane(support: Segment[], feature: number, amplitude?: (y: number) => number): Plane {
  return {
    support, feature, amplitude, need: 0,
    half: Math.max(...support.map((s) => Math.max(Math.abs(s.lo), Math.abs(s.hi)))),
    y: [], w: [], re: [], im: [],
  }
}

// ─── Échantillonnage ─────────────────────────────────────────────

// Vitesse de variation de phase (à 2π/λ près) vue à l'entrée de l'intégrale.
const phaseRate = (m: Abcd, h1: number, h2: number): number =>
  (Math.abs(m.A) * h1 + h2) / Math.max(Math.abs(m.B), 1e-9)

// Même grandeur pour le champ qui arrive sur un plan.
const arrivalRate = (p: Plane): number => {
  if (!p.hop) return 0
  const { from, m } = p.hop
  return (Math.abs(m.D) * p.half + from.half) / Math.max(Math.abs(m.B), 1e-9)
}

const samplesFor = (p: Plane, rate: number, lambda: number): number =>
  Math.ceil((2 * p.half * 4 * rate) / lambda)

function buildGrid(p: Plane, lambda: number): void {
  const rate = p.need + arrivalRate(p)
  const step = lambda / (4 * Math.max(rate, 1e-9))
  for (const s of p.support) {
    const width = s.hi - s.lo
    const n = Math.min(MAX_SOURCE_SAMPLES, Math.max(p.hop ? 32 : 200, Math.ceil(width / step)))
    const dy = width / n
    for (let i = 0; i < n; i++) { p.y.push(s.lo + (i + 0.5) * dy); p.w.push(dy) }
  }
}

// ─── Propagation d'un plan vers des positions données ────────────

function fieldAt(p: Plane, y: number): ComplexSample {
  if (!p.support.some((s) => y >= s.lo && y <= s.hi)) return { re: 0, im: 0 }
  let lo = 0, hi = p.y.length - 1
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (p.y[mid] <= y) lo = mid; else hi = mid }
  const t = Math.min(1, Math.max(0, (y - p.y[lo]) / ((p.y[hi] - p.y[lo]) || 1)))
  return { re: p.re[lo] + t * (p.re[hi] - p.re[lo]), im: p.im[lo] + t * (p.im[hi] - p.im[lo]) }
}

function propagate(p: Plane, m: Abcd, ys: number[], factor: number, lambda: number): ComplexSample[] {
  const h2 = ys.reduce((a, y) => Math.max(a, Math.abs(y)), 0)
  const tooFast = samplesFor(p, phaseRate(m, p.half, h2) + arrivalRate(p), lambda) > MAX_SOURCE_SAMPLES

  // Nombre de Fresnel très grand : la diffraction est négligeable et
  // l'intégrale tend vers l'optique géométrique, E₂(y) = E₁(y/A)/√|A|.
  if (Math.abs(m.B) < 1e-6 || (tooFast && Math.abs(m.A) > 0.05)) {
    const g = factor / Math.sqrt(Math.abs(m.A) || 1)
    return ys.map((y) => {
      const e = fieldAt(p, y / m.A)
      const phi = (Math.PI * m.C * y * y) / (lambda * m.A)
      const c = Math.cos(phi) * g, s = Math.sin(phi) * g
      return { re: e.re * c - e.im * s, im: e.re * s + e.im * c }
    })
  }

  const k = Math.PI / (lambda * m.B)
  const g = factor / Math.sqrt(lambda * Math.abs(m.B))
  return ys.map((y2) => {
    let re = 0, im = 0
    for (let i = 0; i < p.y.length; i++) {
      const y1 = p.y[i]
      const phi = k * (m.A * y1 * y1 - 2 * y1 * y2 + m.D * y2 * y2)
      const c = Math.cos(phi) * p.w[i], s = Math.sin(phi) * p.w[i]
      re += p.re[i] * c - p.im[i] * s
      im += p.re[i] * s + p.im[i] * c
    }
    return { re: re * g, im: im * g }
  })
}

// ─── Interfrange mesuré sur le profil ────────────────────────────
// On mesure l'écart entre franges sombres : contrairement aux maxima,
// elles ne sont pas déplacées par l'enveloppe de diffraction. La mesure
// se limite à `limit`, zone où les lobes des deux fentes se recouvrent :
// au-delà, une seule fente éclaire l'écran et il n'y a plus de franges.

export function measureInterfrange(full: { y: number; I: number }[], limit = Infinity): number {
  const profile = full.filter((p) => Math.abs(p.y) <= limit)
  const max = profile.reduce((m, p) => Math.max(m, p.I), 0)
  if (max <= 0) return 0
  const bright: number[] = []
  for (let i = 1; i < profile.length - 1; i++) {
    if (profile[i].I > 0.1 * max && profile[i].I > profile[i - 1].I && profile[i].I >= profile[i + 1].I) bright.push(i)
  }
  const dark: number[] = []
  for (let b = 1; b < bright.length; b++) {
    let k = bright[b - 1]
    for (let i = bright[b - 1]; i <= bright[b]; i++) if (profile[i].I < profile[k].I) k = i
    if (profile[k].I > 0.5 * Math.min(profile[bright[b - 1]].I, profile[bright[b]].I)) continue
    const [l, c, r] = [profile[k - 1].I, profile[k].I, profile[k + 1].I]
    const curve = l - 2 * c + r
    const shift = curve > 0 ? Math.max(-1, Math.min(1, (l - r) / (2 * curve))) : 0
    dark.push(profile[k].y + shift * (profile[k + 1].y - profile[k].y))
  }
  if (dark.length < 2) return 0
  return (dark[dark.length - 1] - dark[0]) / (dark.length - 1)
}

// ─── Polarisation — loi de Malus ─────────────────────────────────

class Polarization {
  axis: number | null
  intensity = 1
  afterFirst: number | null = null
  lastAngle = 0
  count = 0

  constructor(source: Record<string, unknown>) {
    this.axis = source.polarization === 'linear' ? 0 : null
  }

  // Une lumière non polarisée (ou circulaire) perd la moitié de son
  // intensité au premier polariseur ; ensuite, I = I₀·cos²(θ).
  pass(params: Record<string, unknown>): void {
    const angle = num(params.angle, 0)
    const T = Math.min(1, Math.max(0, num(params.transmittance, 1)))
    if (this.axis === null) this.intensity *= 0.5 * T
    else {
      const diff = Math.abs(angle - this.axis) % 180
      this.lastAngle = Math.min(diff, 180 - diff)
      this.intensity *= Math.cos((this.lastAngle * Math.PI) / 180) ** 2 * T
    }
    this.axis = angle
    this.count++
    if (this.count === 1) this.afterFirst = this.intensity
  }

  get relative(): number {
    if (this.count < 2) return this.intensity
    return this.afterFirst ? this.intensity / this.afterFirst : 0
  }
}

// ─── Réseau — d·sin(θ) = m·λ ─────────────────────────────────────

export function gratingMaxima(wavelengthNm: number, params: Record<string, unknown>) {
  const pitchNm = 1e6 / Math.max(num(params.spacing, 600), 1)
  const maxOrder = Math.round(num(params.maxOrder, 3))
  const maxima: { order: number; angle: number }[] = []
  for (let order = -maxOrder; order <= maxOrder; order++) {
    const s = (order * wavelengthNm) / pitchNm
    if (Math.abs(s) <= 1) maxima.push({ order, angle: (Math.asin(s) * 180) / Math.PI })
  }
  return maxima
}

// ─── Lecture du montage ──────────────────────────────────────────

const TYPES: Record<string, PipelineElementType> = {
  source: 'source', lens: 'thin-lens', slit2: 'slit', grating: 'grating',
  polarizer: 'polarizer', filter: 'filter', mirror: 'mirror', screen: 'screen', blocker: 'blocker',
}

function readElements(components: InputComponent[]): PipelineElement[] {
  return [...components]
    .filter((c) => TYPES[c.type])
    .sort((a, b) => a.x - b.x)
    .map((c) => ({ type: TYPES[c.type], x: c.x, y: c.y, params: c.params, componentId: c.id }))
}

// Séparation nulle : une seule fente de largeur a.
function slitGeometry(params: Record<string, unknown>) {
  return { d: Math.max(num(params.separation, 0.5), 0), a: Math.max(num(params.slitWidth, 0.1), 0.001) }
}

// Fenêtre d'observation : le lobe central de diffraction, avec au moins
// seize points par interfrange.
function chooseView(d: number, a: number, m: Abcd, lambda: number): ScreenView {
  const B = Math.abs(m.B)
  const fringe = (lambda * B) / d
  const half = Math.min(15, (1.2 * lambda * B) / a + Math.abs(m.A) * (d + a))
  const n = Math.ceil((2 * half) / (fringe / 16))
  if (n > MAX_SCREEN_SAMPLES) return { half: (MAX_SCREEN_SAMPLES * fringe) / 32, n: MAX_SCREEN_SAMPLES }
  return { half, n: Math.max(n, DEFAULT_SAMPLES) }
}

// ─── Trajet d'une source ─────────────────────────────────────────

interface ScreenHit {
  el: PipelineElement; from: Plane; m: Abcd; factor: number; lambda: number
  slit: { d: number; a: number; x: number } | null; hasGrating: boolean
}

function tracePath(source: PipelineElement, elements: PipelineElement[], scale: number, lambda: number, result: CoupledSimResult) {
  let plane = sourcePlane(source.params)
  const planes = [plane]
  const hits: ScreenHit[] = []
  const pol = new Polarization(source.params)
  let m = IDENTITY, prevX = source.x, factor = 1, hasGrating = false
  let slit: ScreenHit['slit'] = null
  const note = (type: PipelineElementType, x: number, physicsNote: string) =>
    result.pipelineStages.push({ elementType: type, x, physicsNote })

  const cut = (next: Plane) => {
    next.hop = { from: plane, m, factor }
    planes.push(next); plane = next; m = IDENTITY; factor = 1
  }

  for (const el of elements) {
    const L = (el.x - prevX) * scale
    if (L > 0) { m = free(m, L); note('propagation', el.x, `Propagation libre ${L.toFixed(1)} mm (Fresnel paraxial)`) }
    prevX = el.x

    switch (el.type) {
      case 'thin-lens': {
        const f = num(el.params.focalLength, 50) * scale
        const diam = num(el.params.diameter, 40) * scale
        const extent = Math.abs(m.A) * plane.half + Math.abs(m.B) * ((1.5 * lambda) / plane.feature)
        if (extent > diam / 2) cut(makePlane([{ lo: -diam / 2, hi: diam / 2 }], diam))
        if (Math.abs(f) > 1e-6) m = lens(m, f)
        note('thin-lens', el.x, `Lentille mince f=${f.toFixed(1)}mm, D=${diam.toFixed(1)}mm`)
        break
      }
      case 'slit': {
        const { d, a } = slitGeometry(el.params)
        cut(makePlane(
          a >= d ? [{ lo: -(d + a) / 2, hi: (d + a) / 2 }]
            : [{ lo: -(d + a) / 2, hi: -(d - a) / 2 }, { lo: (d - a) / 2, hi: (d + a) / 2 }], a))
        slit = { d, a, x: el.x }
        note('slit', el.x, d === 0 ? `Fente unique : a=${a}mm` : `Fentes de Young : d=${d}mm, a=${a}mm`)
        break
      }
      case 'filter': {
        const sigma = Math.max(num(el.params.bandwidth, 50), 0.1) / 2.355
        const gap = num(source.params.wavelength, 550) - num(el.params.centerWL, 550)
        factor *= Math.sqrt(Math.max(0, num(el.params.transmittance, 1) * Math.exp(-(gap * gap) / (2 * sigma * sigma))))
        note('filter', el.x, 'Filtre spectral — transmission gaussienne')
        break
      }
      case 'polarizer':
        pol.pass(el.params)
        note('polarizer', el.x, `Polariseur à ${num(el.params.angle, 0)}° — loi de Malus`)
        break
      case 'blocker':
        if (Math.abs(el.y - source.y) < num(el.params.height, 60) / 2) factor = 0
        note('blocker', el.x, 'Obstacle opaque')
        break
      case 'grating':
        hasGrating = true
        result.waveResults.gratingMaxima ??= gratingMaxima(num(source.params.wavelength, 550), el.params)
        note('grating', el.x, 'Réseau — directions données par d·sin(θ) = m·λ')
        break
      case 'screen':
        hits.push({ el, from: plane, m, factor: factor * Math.sqrt(pol.intensity), lambda, slit, hasGrating })
        note('screen', el.x, 'Écran — profil I(y) enregistré')
        break
      default:
        note(el.type, el.x, `${el.type} — ignoré par le calcul ondulatoire`)
    }
  }

  if (pol.count > 0 && result.waveResults.malusFinal === undefined) {
    result.waveResults.malusFinal = pol.relative
    result.waveResults.malusAngle = pol.lastAngle
    result.waveResults.transmission = pol.intensity
  }
  return { planes, hits }
}

function solve(planes: Plane[], hits: ScreenHit[], views: Map<string, ScreenView>, lambda: number): void {
  for (const p of planes) if (p.hop) p.hop.from.need = Math.max(p.hop.from.need, phaseRate(p.hop.m, p.hop.from.half, p.half))
  for (const h of hits) h.from.need = Math.max(h.from.need, phaseRate(h.m, h.from.half, views.get(h.el.componentId)!.half))
  for (const p of planes) {
    buildGrid(p, lambda)
    if (p.hop) {
      const out = propagate(p.hop.from, p.hop.m, p.y, p.hop.factor, lambda)
      p.re = out.map((e) => e.re); p.im = out.map((e) => e.im)
    } else {
      p.re = p.y.map((y) => p.amplitude!(y)); p.im = p.y.map(() => 0)
    }
  }
}

// ─── Rayons affichés ─────────────────────────────────────────────
// Avant les fentes : faisceau parallèle. Après : un rayon par frange
// brillante, à l'échelle agrandie de la bande dessinée sur l'écran.

function drawRays(result: CoupledSimResult, source: PipelineElement, hit: ScreenHit, profile: { y: number; I: number }[], half: number) {
  const wl = num(source.params.wavelength, 550)
  const beam = Math.min(60, num(source.params.beamDiameter, 40))
  const stop = hit.slit?.x ?? hit.el.x
  for (let r = 0; r < 7; r++) {
    const y = source.y + (r / 6 - 0.5) * beam
    result.rays.push({ segments: [{ x: source.x + 22, y }, { x: stop, y }], wl, intensity: 0.6 })
  }
  if (!hit.slit) return
  const height = num(hit.el.params.height, 80)
  for (let i = 1; i < profile.length - 1; i++) {
    const p = profile[i]
    if (p.I < 0.2 || p.I <= profile[i - 1].I || p.I < profile[i + 1].I) continue
    result.rays.push({
      segments: [{ x: stop, y: source.y }, { x: hit.el.x, y: hit.el.y + (p.y / half) * (height / 2) }],
      wl, intensity: 0.6 * p.I, secondary: true,
    })
  }
}

// ─── Entrée principale ───────────────────────────────────────────

export function propagateField(components: InputComponent[], options: { scale?: number } = {}): CoupledSimResult {
  const t0 = performance.now()
  const scale = options.scale ?? 1   // mm/px
  const result: CoupledSimResult = {
    rays: [], intersections: [], images: [], fieldProfiles: [], waveResults: {}, durationMs: 0, pipelineStages: [],
  }
  const elements = readElements(components)
  const paths = elements.filter((e) => e.type === 'source').map((source) => {
    const lambda = num(source.params.wavelength, 550) * 1e-6
    result.pipelineStages.push({ elementType: 'source', x: source.x, physicsNote: `Source à λ=${num(source.params.wavelength, 550)}nm` })
    const downstream = elements.filter((e) => e.type !== 'source' && e.x > source.x)
    return { source, lambda, ...tracePath(source, downstream, scale, lambda, result) }
  })

  // Une même fenêtre par écran pour toutes les sources : leurs
  // intensités s'ajoutent point par point.
  const views = new Map<string, ScreenView>()
  for (const { hits, lambda } of paths) for (const h of hits) {
    const v = h.slit ? chooseView(h.slit.d, h.slit.a, h.m, lambda) : { half: DEFAULT_HALF_MM, n: DEFAULT_SAMPLES }
    const old = views.get(h.el.componentId)
    views.set(h.el.componentId, old ? { half: Math.max(old.half, v.half), n: Math.max(old.n, v.n) } : v)
  }

  // Deux sources distinctes n'ont pas de relation de phase : on somme
  // les intensités, jamais les amplitudes.
  const totals = new Map<string, { hit: ScreenHit; view: ScreenView; ys: number[]; sum: number[]; peak: number }>()
  for (const { source, lambda, planes, hits } of paths) {
    solve(planes, hits, views, lambda)
    for (const hit of hits) {
      const view = views.get(hit.el.componentId)!
      const ys = Array.from({ length: view.n }, (_, i) => -view.half + (2 * view.half * i) / (view.n - 1))
      const samples = propagate(hit.from, hit.m, ys, hit.factor, lambda)
      const I = samples.map((s) => s.re * s.re + s.im * s.im)
      const stride = Math.ceil(view.n / MAX_DISPLAY_SAMPLES)
      const profile: FieldProfile1D = {
        samples: stride > 1 ? samples.filter((_, i) => i % stride === 0) : samples,
        yMin: -view.half, yMax: view.half, wavelength: num(source.params.wavelength, 550),
        planeX: hit.el.x, planeY: hit.el.y,
      }
      result.fieldProfiles.push(profile)

      const total = totals.get(hit.el.componentId) ?? { hit, view, ys, sum: ys.map(() => 0), peak: 0 }
      I.forEach((v, i) => { total.sum[i] += v })
      totals.set(hit.el.componentId, total)

      const max = I.reduce((a, b) => Math.max(a, b), 1e-30)
      drawRays(result, source, hit, ys.map((y, i) => ({ y, I: I[i] / max })), view.half)
    }
  }

  // Le dernier écran alimente les résultats affichés.
  for (const { hit, view, ys, sum } of totals.values()) {
    const max = sum.reduce((a, b) => Math.max(a, b), 0)
    const level = result.waveResults.transmission ?? 1
    const profile = ys.map((y, i) => ({ y, I: max > 0 ? (sum[i] / max) * level : 0 }))
    delete result.waveResults.youngProfile
    delete result.waveResults.interfrange
    // Le réseau n'est pas inclus dans le champ : afficher ce profil
    // serait trompeur, seules les directions des ordres sont données.
    if (!hit.hasGrating) {
      const overlap = hit.slit
        ? Math.max(hit.lambda * Math.abs(hit.m.B) / hit.slit.a - Math.abs(hit.m.A) * hit.slit.d / 2, 0)
        : 0
      result.waveResults.youngProfile = profile
      const i = hit.slit ? measureInterfrange(profile, overlap) : 0
      if (i > 0) result.waveResults.interfrange = i
    }
    result.waveResults.screenX = hit.el.x
    result.waveResults.screenY = hit.el.y
    result.waveResults.screenH = num(hit.el.params.height, 80)
    result.waveResults.viewHalf = view.half
  }

  result.durationMs = performance.now() - t0
  return result
}
