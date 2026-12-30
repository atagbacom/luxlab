// ─── EngineOrchestrator.ts ───────────────────────────────────────
// Orchestrateur v2 — séquence les moteurs selon les domaines détectés.
// FIX : attend que le bridge WASM soit prêt avant d'appeler runSimulation.

import { propagateField } from './FieldPropagator'
import { bridge } from './UnifiedBridge'
import { conjugateImages } from './conjugateImages'
import { directReadings, HC_EV_NM } from './readings'
import { prismDeviation, refractiveIndex } from './materials'
import { ATOMIC_SPECTRA } from '../plugins/@luxlab/spectroscopy/spectra'
import type { CoupledSimResult, FieldProfile1D, EMResults } from './types'
import type { PhysicsDomain } from '../types'

// ─── Détection des domaines physiques ────────────────────────────

interface DomainMap {
  hasGeo: boolean
  hasWave: boolean
  hasNuclear: boolean
  hasQuantum: boolean
  hasSpectro: boolean
  hasEM: boolean
  needsCoupling: boolean
}

function detectDomains(components: Array<{ type: string }>): DomainMap {
  const types = new Set(components.map(c => c.type))

  const hasGeo = ['source', 'lens', 'mirror', 'prism', 'screen', 'filter', 'blocker', 'dichroic-mirror']
    .some(t => types.has(t))
  const hasWave = ['slit2', 'grating', 'polarizer', 'beamsplitter']
    .some(t => types.has(t))

  return {
    hasGeo,
    hasWave,
    hasNuclear: ['gamma-source', 'shield', 'dosimeter'].some(t => types.has(t)),
    hasQuantum: ['photon-source', 'entangled-source', 'qdetector', 'qbeamsplitter'].some(t => types.has(t)),
    hasSpectro: ['spectrometer', 'spectral-filter'].some(t => types.has(t)),
    hasEM: ['fdtd-source', 'fdtd-obstacle', 'fdtd-detector'].some(t => types.has(t)),
    needsCoupling: hasGeo && hasWave,
  }
}

// Intersecte les domaines détectés avec ceux activés par l'utilisateur.
// Un domaine désactivé n'est jamais "réactivé de force" par la présence
// d'un composant — c'est un choix explicite de l'utilisateur, pas un
// bug d'architecture à corriger (cf. Phase 4 : la coupure silencieuse
// non voulue, elle, reste interdite).
function applyActiveDomains(
  domains: DomainMap,
  active?: Partial<Record<PhysicsDomain, boolean>>
): DomainMap {
  if (!active) return domains
  const hasGeo = domains.hasGeo && (active.geo ?? true)
  const hasWave = domains.hasWave && (active.wave ?? true)
  return {
    hasGeo,
    hasWave,
    hasNuclear: domains.hasNuclear && (active.nuclear ?? true),
    hasQuantum: domains.hasQuantum && (active.quantum ?? true),
    hasSpectro: domains.hasSpectro && (active.spectro ?? true),
    hasEM: domains.hasEM && (active.em ?? true),
    needsCoupling: hasGeo && hasWave,
  }
}

// ─── Options ─────────────────────────────────────────────────────

export interface OrchestratorOptions {
  numRays?: number
  scale?: number
  canvasWidth?: number
  fidelity?: 'fast' | 'standard' | 'precise' | 'max'
  // Domaines désactivés par l'utilisateur — pour isoler un phénomène
  // (ex. garder la géométrie sans l'interférence des fentes) ou
  // alléger le calcul. Absent d'une clé = domaine actif (comportement
  // couplé par défaut, inchangé si l'appelant ne passe rien).
  activeDomains?: Partial<Record<PhysicsDomain, boolean>>
}

// ─── Résultat vide par défaut ─────────────────────────────────────

function emptyResult(): CoupledSimResult {
  return {
    rays: [],
    intersections: [],
    images: [],
    fieldProfiles: [],
    waveResults: {},
    durationMs: 0,
    pipelineStages: [],
  }
}

export { conjugateImages }

// Le traceur WASM dévie de (n − 1)·A, exact pour un prisme mince
// seulement : 31° au lieu de 39° pour un prisme de 60°. On lui donne donc
// l'angle mince équivalent, qui dépend de λ : une source à la fois.
type Bench = Array<{ id: string; type: string; x: number; y: number; params: Record<string, unknown> }>

export function tracingGroups(components: Bench): Bench[] {
  const sources = components.filter((c) => c.type === 'source')
  if (sources.length === 0 || !components.some((c) => c.type === 'prism')) return [components]
  return sources.map((source) => {
    const wl = Number(source.params.wavelength ?? 550)
    return components.filter((c) => c.type !== 'source' || c === source).map((c) => {
      if (c.type !== 'prism') return c
      const material = String(c.params.material ?? 'BK7')
      const D = prismDeviation(material, Number(c.params.apexAngle ?? 60), wl)
      return D === null ? c : { ...c, params: { ...c.params, apexAngle: D / (refractiveIndex(material, wl) - 1) } }
    })
  })
}

// ─── Orchestrateur ────────────────────────────────────────────────

export class EngineOrchestrator {

  async run(
    components: Array<{
      id: string; type: string; x: number; y: number
      params: Record<string, unknown>
    }>,
    options: OrchestratorOptions = {}
  ): Promise<CoupledSimResult> {

    if (components.length === 0) return emptyResult()

    const t0 = performance.now()
    const domains = applyActiveDomains(detectDomains(components), options.activeDomains)
    const scale = options.scale ?? 1.0
    const result = emptyResult()

    // ── Couplage géo + onde → FieldPropagator (Fresnel) ─────────
    if (domains.needsCoupling) {
      const coupled = propagateField(components, { scale })
      Object.assign(result, coupled)

      result.pipelineStages.unshift({
        elementType: 'propagation',
        x: 0,
        physicsNote: 'FieldPropagator — couplage géo+onde Fresnel paraxial',
      })

      // Sans fentes, le trajet des rayons reste celui de l'optique
      // géométrique (lentilles, miroirs), polariseurs et réseau compris.
      if (!components.some(c => c.type === 'slit2')) {
        await this.#traceGeometry(components, options, result)
      }
    }

    // ── Géo seul → tracé de rayons WASM ─────────────────────────
    else if (domains.hasGeo && !domains.hasWave) {
      await this.#traceGeometry(components, options, result)
    }

    // ── Onde seule → FieldPropagator ─────────────────────────────
    else if (domains.hasWave && !domains.hasGeo) {
      const waveResult = propagateField(components, { scale })
      result.waveResults = waveResult.waveResults
      result.fieldProfiles = waveResult.fieldProfiles
      result.pipelineStages = waveResult.pipelineStages
      result.rays = waveResult.rays
    }

    // ── Domaines spécialisés indépendants ────────────────────────

    if (domains.hasNuclear && bridge.isReady) {
      try {
        const nr = await this.#runNuclear(components)
        if (nr) result.nuclearResults = nr
      } catch { /* dégradé silencieux */ }
    }

    if (domains.hasQuantum) {
      const qr = this.#runQuantum(components)
      if (qr) result.quantumResults = qr
    }

    if (domains.hasSpectro) {
      const sr = this.#runSpectro(components, result.fieldProfiles)
      if (sr) result.spectroResults = sr
    }

    if (domains.hasEM && bridge.isReady) {
      try {
        const er = await this.#runFDTD(components)
        if (er) result.emResults = er
      } catch { /* dégradé silencieux */ }
    }

    result.readings = directReadings(components)
    result.durationMs = performance.now() - t0
    return result
  }

  // ─── Tracé de rayons géométrique (WASM, sinon JavaScript) ────────
  async #traceGeometry(
    components: Array<{ id: string; type: string; x: number; y: number; params: Record<string, unknown> }>,
    options: OrchestratorOptions,
    result: CoupledSimResult
  ) {
    result.rays = []
    result.images = conjugateImages(components)
    // Générer des rayons de démonstration immédiatement (fallback visuel)
    // pendant que le WASM se charge ou si il échoue
    this.#generateDemoRays(components, result)

    // Puis tenter le vrai tracé WASM
    if (bridge.isReady) {
      try {
        const rays: CoupledSimResult['rays'] = []
        const intersections: CoupledSimResult['intersections'] = []
        for (const group of tracingGroups(components)) {
          const geoResult = await bridge.runSimulation(group, {
            numRays: options.numRays ?? 7,
            rayLength: options.canvasWidth ?? 1200,
            aberrations: options.fidelity === 'precise' || options.fidelity === 'max',
          }) as CoupledSimResult
          rays.push(...(geoResult?.rays ?? []))
          intersections.push(...(geoResult?.intersections ?? []))
        }
        if (rays.length > 0) { result.rays = rays; result.intersections = intersections }
      } catch (err) {
        console.warn('[Orchestrator] Ray tracer WASM échoué:', (err as Error).message)
        // Les rayons de démo restent affichés
      }
    } else {
      // WASM pas prêt (ou fallback permanent, ex. SharedArrayBuffer
      // absent) — vrai tracé de rayons en JS plutôt que les rayons
      // de démo seuls. FIX : avant, rien ne remplaçait la démo tant
      // que le WASM restait indisponible.
      // Import dynamique : garde geo-optics/index.js dans son propre
      // chunk code-splitté (déjà importé dynamiquement par
      // useRegistry.ts) — un import statique en tête de fichier
      // l'aurait forcé dans le bundle principal pour tout le monde.
      try {
        // @ts-expect-error — module JS historique, pas encore typé
        const { runGeoJS } = await import('../plugins/@luxlab/geo-optics/index.js')
        const jsResult = runGeoJS(components, {
          numRays: options.numRays ?? 7,
          scale: options.scale ?? 1,
        }) as CoupledSimResult
        if (jsResult?.rays?.length > 0) {
          result.rays = jsResult.rays
          result.intersections = jsResult.intersections ?? []
        }
      } catch (err) {
        console.warn('[Orchestrator] Fallback JS échoué:', (err as Error).message)
      }
    }
  }

  // ─── Rayons de démonstration (rendu immédiat sans WASM) ──────────
  // Génère des rayons simples pour que l'utilisateur voit quelque chose
  // pendant que le WASM se charge ou si la géométrie est simple.

  #generateDemoRays(
    components: Array<{ type: string; x: number; y: number; params: Record<string, unknown> }>,
    result: CoupledSimResult
  ) {
    // Toutes les sources, pas juste la première — sinon ce fan-out
    // provisoire (affiché avant que le vrai résultat WASM/JS arrive)
    // masque une 2e source pendant tout le temps de calcul, ce qui
    // ressemble à "une seule source à la fois" même une fois le
    // moteur réel corrigé (cf. raytracer.rs).
    const sources = components.filter(c => c.type === 'source')
    if (sources.length === 0) return

    const screen = components.find(c => c.type === 'screen')
    const numRays = 7

    for (const source of sources) {
      const wl = Number(source.params.wavelength ?? 550)
      const endX = screen?.x ?? (source.x + 400)

      for (let r = 0; r < numRays; r++) {
        const t = r / (numRays - 1)
        const offY = (t - 0.5) * 50   // éventail de rayons

        // Ligne droite, sans déviation : aucune physique n'a encore
        // tourné (WASM pas prêt / résultat pas encore arrivé). FIX :
        // avant, chaque rayon était artificiellement courbé pour finir
        // pile sur l'écran, quels que soient les lentilles/miroirs/
        // prismes entre les deux — donnant l'impression trompeuse que
        // tout "convergeait" vers l'écran de force. Mieux vaut ne rien
        // simuler que simuler une physique fausse.
        result.rays.push({
          segments: [
            { x: source.x + 20, y: source.y + offY },
            { x: endX, y: source.y + offY },
          ],
          wl,
          intensity: 0.75,
        })
      }
    }
  }

  // ─── Nucléaire ────────────────────────────────────────────────
  async #runNuclear(
    components: Array<{ type: string; params: Record<string, unknown> }>
  ) {
    const src = components.find(c => c.type === 'gamma-source')
    if (!src) return null

    const iso = String(src.params.isotope ?? 'Co-60')
    const activity = Number(src.params.activity ?? 1e9)
    const distance = Number(src.params.distance ?? 1.0)

    const energies: Record<string, number> = {
      'Co-60': 1.25, 'Cs-137': 0.662, 'I-131': 0.364,
      'Ra-226': 4.87, 'Am-241': 5.486, 'Tc-99m': 0.140,
    }
    const energy = energies[iso] ?? 1.0

    const dose = await bridge.computeDose({
      activity_bq: activity,
      energy_mev: energy,
      distance_m: distance,
      tissue_coeff: 1.0,
    }) as { dose_rate_usvh: number }

    return {
      isotope: iso,
      energy_MeV: energy,
      doseRate_uSvh: dose.dose_rate_usvh?.toFixed(3),
    }
  }

  // ─── Quantique ────────────────────────────────────────────────
  #runQuantum(
    components: Array<{ type: string; params: Record<string, unknown> }>
  ) {
    const src = components.find(c =>
      c.type === 'photon-source' || c.type === 'entangled-source'
    )
    if (!src) return null

    const wl = Number(src.params.wavelength ?? 700)
    const E = HC_EV_NM / wl

    return {
      photoelectric: {
        photon_energy_ev: E.toFixed(3),
        wavelength_nm: wl,
        metals: [
          { name: 'Sodium', work_function_ev: 2.28, emitted: E > 2.28, kinetic_ev: Math.max(0, E - 2.28).toFixed(3) },
          { name: 'Zinc', work_function_ev: 4.33, emitted: E > 4.33, kinetic_ev: Math.max(0, E - 4.33).toFixed(3) },
          { name: 'Platine', work_function_ev: 5.65, emitted: E > 5.65, kinetic_ev: Math.max(0, E - 5.65).toFixed(3) },
        ],
      },
    }
  }

  // ─── Spectroscopie ────────────────────────────────────────────
  #runSpectro(
    components: Array<{ type: string; params: Record<string, unknown> }>,
    fieldProfiles: FieldProfile1D[]
  ) {
    const spec = components.find(c => c.type === 'spectrometer')
    if (!spec) return null

    const element = String(spec.params.element ?? 'Sodium')
    const effectiveWl = fieldProfiles.length > 0
      ? fieldProfiles[0].wavelength
      : Number(components.find(c => c.type === 'source')?.params?.wavelength ?? 550)

    const lines = ATOMIC_SPECTRA[element]
      ?.map((l) => ({ wl_nm: l.wl, name: l.name, intensity: l.I }))
    return { element, effectiveWavelength: effectiveWl, filteredByField: fieldProfiles.length > 0, lines }
  }

  // ─── FDTD ─────────────────────────────────────────────────────
  async #runFDTD(
    components: Array<{ type: string; params: Record<string, unknown> }>
  ) {
    const src = components.find(c => c.type === 'fdtd-source')
    if (!src) return null

    const obs = components.find(c => c.type === 'fdtd-obstacle')
    return bridge.runFDTD({
      grid_size: parseInt(String(src.params.gridSize ?? 128)),
      wavelength: Number(src.params.wavelength ?? 550),
      steps: Number(src.params.steps ?? 400),
      source_x: Number(src.params.sourceX ?? 0.2),
      source_y: Number(src.params.sourceY ?? 0.5),
      obstacle: obs ? {
        x1: Number(obs.params.x1 ?? 0.45),
        y1: Number(obs.params.y1 ?? 0.2),
        x2: Number(obs.params.x2 ?? 0.5),
        y2: Number(obs.params.y2 ?? 0.8),
        refractive_index: Number(obs.params.refractiveIndex ?? 1.5),
      } : undefined,
    }) as Promise<EMResults>
  }
}

// ─── Singleton ───────────────────────────────────────────────────
export const orchestrator = new EngineOrchestrator()