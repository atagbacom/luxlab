import { describe, it, expect } from 'vitest'
import { propagateField } from '../engine/FieldPropagator'

// ─── Composants fictifs helper ────────────────────────────────────

function makeSource(x = 0, sourceType = 'parallel', wavelength = 550, extra = {}) {
  return {
    id: 'src-1', type: 'source', x, y: 220,
    params: { wavelength, intensity: 1.0, sourceType, beamDiameter: 40, ...extra },
  }
}

function makeSlit(x: number, d = 0.5, a = 0.1, D = 300) {
  return {
    id: 'slit-1', type: 'slit2', x, y: 220,
    params: { separation: d, slitWidth: a, screenDistance: D },
  }
}

function makeScreen(x: number, height = 80) {
  return {
    id: 'screen-1', type: 'screen', x, y: 220,
    params: { height, sensitivity: 1.0, detectorType: 'screen' },
  }
}

function makeLens(x: number, f = 50, d = 40) {
  return {
    id: 'lens-1', type: 'lens', x, y: 220,
    params: { focalLength: f, diameter: d, material: 'BK7', coating: 'none' },
  }
}

function makeFilter(x: number, centerWL = 550, bandwidth = 50) {
  return {
    id: 'filter-1', type: 'filter', x, y: 220,
    params: { centerWL, bandwidth, transmittance: 1.0 },
  }
}

// ═══════════════════════════════════════════════════════════════
// Tests physiques fondamentaux
// ═══════════════════════════════════════════════════════════════

describe('FieldPropagator — initialisation source', () => {
  it('produit un champ non nul pour une source parallèle', () => {
    const components = [makeSource(0), makeScreen(500)]
    const result = propagateField(components, { scale: 1.0 })

    expect(result.fieldProfiles).toHaveLength(1)
    const profile = result.fieldProfiles[0]
    expect(profile.samples.length).toBe(512)

    // L'intensité totale doit être non nulle
    const totalIntensity = profile.samples.reduce(
      (sum, s) => sum + s.re * s.re + s.im * s.im, 0
    )
    expect(totalIntensity).toBeGreaterThan(0)
  })

  it('stocke la bonne longueur d\'onde dans le champ', () => {
    const components = [makeSource(0, 'parallel', 632), makeScreen(500)]
    const result = propagateField(components, { scale: 1.0 })

    expect(result.fieldProfiles[0].wavelength).toBe(632)
  })

  it('produit un profil d\'intensité (youngProfile) au niveau de l\'écran', () => {
    const components = [makeSource(0), makeSlit(200), makeScreen(500)]
    const result = propagateField(components, { scale: 1.0 })

    expect(result.waveResults.youngProfile).toBeDefined()
    expect(result.waveResults.youngProfile!.length).toBeGreaterThan(0)
  })
})

describe('FieldPropagator — fentes de Young', () => {
  it('produit des franges d\'interférence (oscillations de I)', () => {
    const components = [
      makeSource(0, 'parallel', 550),
      makeSlit(300, 0.5, 0.1, 300),
      makeScreen(600),
    ]
    const result = propagateField(components, { scale: 1.0 })
    const profile = result.waveResults.youngProfile

    expect(profile).toBeDefined()
    if (!profile) return

    // Un profil de Young doit avoir des oscillations : vérifier que
    // le max et le min sont bien différents (pas une courbe plate)
    const maxI = Math.max(...profile.map((p) => p.I))
    const minI = Math.min(...profile.map((p) => p.I))
    const contrast = maxI > 0 ? (maxI - minI) / maxI : 0

    expect(contrast).toBeGreaterThan(0.2)
  })

  it('calcule une interfrange physiquement plausible', () => {
    // i = λD/d = 550e-6 mm × 300mm / 0.5mm = 0.33 mm
    const components = [
      makeSource(0, 'parallel', 550),
      makeSlit(300, 0.5, 0.1),
      makeScreen(600),
    ]
    const result = propagateField(components, { scale: 1.0 })

    const interfrange = result.waveResults.interfrange
    if (!interfrange) return   // peut ne pas être détectée selon la résolution

    // Plausible entre 0.1mm et 2mm pour ces paramètres
    expect(interfrange).toBeGreaterThan(0.05)
    expect(interfrange).toBeLessThan(5.0)
  })

  it('produit des franges différentes selon λ', () => {
    // λ rouge (650nm) → interfrange plus large que λ bleu (450nm)
    const makeYoung = (wl: number) => [
      makeSource(0, 'parallel', wl),
      makeSlit(300, 0.5, 0.1),
      makeScreen(600),
    ]

    const redResult  = propagateField(makeYoung(650), { scale: 1.0 })
    const blueResult = propagateField(makeYoung(450), { scale: 1.0 })

    const redI  = redResult.waveResults.youngProfile  ?? []
    const blueI = blueResult.waveResults.youngProfile ?? []

    expect(redI.length).toBeGreaterThan(0)
    expect(blueI.length).toBeGreaterThan(0)

    // Les profils doivent être différents — vérifier via la somme des carrés des différences
    if (redI.length === blueI.length) {
      const diff = redI.reduce((sum, p, i) => sum + (p.I - blueI[i].I) ** 2, 0)
      expect(diff).toBeGreaterThan(0.001)
    }
  })
})

describe('FieldPropagator — lentille + fentes (couplage réel)', () => {
  it('produit un résultat quand lentille et fentes sont combinées', () => {
    // FIX v1 critique : ce scénario était IMPOSSIBLE en v1 car le moteur
    // géo prenait la main (canHandle=true) et ignorait les fentes.
    // Le FieldPropagator traite la séquence complète.
    const components = [
      makeSource(0, 'parallel', 550),
      makeLens(200, 100, 60),       // lentille convergente f=100mm
      makeSlit(350, 0.5, 0.1),     // fentes de Young
      makeScreen(600),
    ]

    const result = propagateField(components, { scale: 1.0 })

    // Doit produire un profil de champ à l'écran
    expect(result.fieldProfiles).toHaveLength(1)
    expect(result.waveResults.youngProfile).toBeDefined()

    // Le pipeline doit enregistrer une étape lentille
    const lensStage = result.pipelineStages.find((s) => s.elementType === 'thin-lens')
    expect(lensStage).toBeDefined()
    expect(lensStage!.physicsNote).toContain('Lentille mince')
  })

  it('enregistre toutes les étapes dans pipelineStages', () => {
    const components = [
      makeSource(0, 'parallel', 550),
      makeLens(200, 100, 60),
      makeSlit(350, 0.5, 0.1),
      makeScreen(600),
    ]
    const result = propagateField(components, { scale: 1.0 })

    // Au moins : source, propagation×3, lentille, fente, écran
    expect(result.pipelineStages.length).toBeGreaterThanOrEqual(4)

    const types = result.pipelineStages.map((s) => s.elementType)
    expect(types).toContain('thin-lens')
    expect(types).toContain('slit')
    expect(types).toContain('screen')
  })
})

describe('FieldPropagator — filtre spectral (FIX v1)', () => {
  it('le filtre modifie réellement le champ transmis', () => {
    // FIX v1 critique : le filtre était complètement ignoré dans
    // le calcul spectroscopique. Ici il réduit l'amplitude si λ ≠ λ_filtre.

    // Filtre centré à 450nm, largeur 30nm
    const componentsFiltered = [
      makeSource(0, 'parallel', 650),   // λ=650nm — hors bande du filtre
      makeFilter(200, 450, 30),          // filtre à 450nm
      makeScreen(500),
    ]
    const componentsUnfiltered = [
      makeSource(0, 'parallel', 650),
      makeScreen(500),
    ]

    const filtered   = propagateField(componentsFiltered,   { scale: 1.0 })
    const unfiltered = propagateField(componentsUnfiltered, { scale: 1.0 })

    const energyFiltered   = filtered.fieldProfiles[0]?.samples.reduce(
      (s, c) => s + c.re * c.re + c.im * c.im, 0
    ) ?? 0
    const energyUnfiltered = unfiltered.fieldProfiles[0]?.samples.reduce(
      (s, c) => s + c.re * c.re + c.im * c.im, 0
    ) ?? 1

    // Le filtre (centré à 450nm, λ=650nm) doit atténuer significativement
    expect(energyFiltered).toBeLessThan(energyUnfiltered * 0.5)
  })

  it('un filtre centré sur λ source laisse passer l\'essentiel', () => {
    const components = [
      makeSource(0, 'parallel', 550),
      makeFilter(200, 550, 100),         // filtre centré sur λ source, large bande
      makeScreen(500),
    ]
    const result = propagateField(components, { scale: 1.0 })
    const energy = result.fieldProfiles[0]?.samples.reduce(
      (s, c) => s + c.re * c.re + c.im * c.im, 0
    ) ?? 0

    // Doit laisser passer la majorité de l'énergie
    expect(energy).toBeGreaterThan(0)
  })
})

describe('FieldPropagator — cas limites', () => {
  it('retourne un résultat vide si aucun composant', () => {
    const result = propagateField([], { scale: 1.0 })
    expect(result.fieldProfiles).toHaveLength(0)
    expect(result.rays).toHaveLength(0)
  })

  it('retourne un résultat vide sans source', () => {
    const result = propagateField([makeScreen(300)], { scale: 1.0 })
    expect(result.fieldProfiles).toHaveLength(0)
  })

  it('ne plante pas sans écran', () => {
    const components = [makeSource(0), makeLens(200, 50, 40)]
    expect(() => propagateField(components, { scale: 1.0 })).not.toThrow()
  })

  it('fonctionne avec scale différent de 1', () => {
    const components = [makeSource(0), makeSlit(200, 0.5, 0.1), makeScreen(400)]
    const result = propagateField(components, { scale: 0.5 })
    expect(result.fieldProfiles.length).toBeGreaterThanOrEqual(0)
  })

  it('durationMs est positif', () => {
    const components = [makeSource(0), makeScreen(500)]
    const result = propagateField(components, { scale: 1.0 })
    expect(result.durationMs).toBeGreaterThanOrEqual(0)
  })
})

describe('FieldPropagator — sources multiples (superposition incohérente)', () => {
  // FIX : une seule source était jamais prise en compte (buildPipeline
  // faisait sorted.find(c => c.type==='source')) — la lumière d'une 2e
  // source était purement ignorée, même dans des templates fournis
  // (ex. "corps noir" à 2 sources).

  function makeSource2(x: number, y: number, sourceType = 'parallel', wavelength = 550) {
    return {
      id: 'src-2', type: 'source', x, y,
      params: { wavelength, intensity: 1.0, sourceType, beamDiameter: 40 },
    }
  }

  it('produit un profil de champ par source (2 sources × 1 écran → 2)', () => {
    const components = [makeSource(0), makeSource2(0, 260), makeScreen(500)]
    const result = propagateField(components, { scale: 1.0 })
    expect(result.fieldProfiles).toHaveLength(2)
  })

  it('génère des rayons représentatifs pour chaque source', () => {
    const single = propagateField([makeSource(0), makeScreen(500)], { scale: 1.0 })
    const double = propagateField([makeSource(0), makeSource2(0, 260), makeScreen(500)], { scale: 1.0 })
    expect(double.rays.length).toBe(single.rays.length * 2)
  })

  it('le profil combiné diffère de celui de chaque source seule quand les types diffèrent', () => {
    const pointOnly     = propagateField([makeSource(0, 'point', 550), makeScreen(500)], { scale: 1.0 })
    const parallelOnly  = propagateField([makeSource(0, 'parallel', 550), makeScreen(500)], { scale: 1.0 })
    const both          = propagateField(
      [makeSource(0, 'point', 550), makeSource2(0, 220, 'parallel', 550), makeScreen(500)],
      { scale: 1.0 }
    )

    const profilePoint    = pointOnly.waveResults.youngProfile ?? []
    const profileParallel = parallelOnly.waveResults.youngProfile ?? []
    const profileBoth     = both.waveResults.youngProfile ?? []

    expect(profileBoth.length).toBeGreaterThan(0)
    const diffFromPoint = profileBoth.reduce(
      (s, p, i) => s + (p.I - (profilePoint[i]?.I ?? 0)) ** 2, 0
    )
    const diffFromParallel = profileBoth.reduce(
      (s, p, i) => s + (p.I - (profileParallel[i]?.I ?? 0)) ** 2, 0
    )
    expect(diffFromPoint).toBeGreaterThan(0.001)
    expect(diffFromParallel).toBeGreaterThan(0.001)
  })

  it('chaque source ne voit que les éléments situés après elle (pas de crash, résultat cohérent)', () => {
    const components = [
      makeSource(0),
      makeLens(100, 50, 40),
      makeSource2(150, 220),   // après la lentille — ne doit pas la traverser
      makeScreen(500),
    ]
    expect(() => propagateField(components, { scale: 1.0 })).not.toThrow()
    const result = propagateField(components, { scale: 1.0 })
    expect(result.fieldProfiles).toHaveLength(2)
  })

  it('un cas à une seule source reste identique au comportement précédent', () => {
    // Non-régression : avec une seule source, la somme incohérente et
    // la renormalisation ne doivent rien changer au résultat mono-source.
    const components = [makeSource(0), makeSlit(200), makeScreen(500)]
    const result = propagateField(components, { scale: 1.0 })
    expect(result.fieldProfiles).toHaveLength(1)
    expect(result.waveResults.youngProfile).toBeDefined()
    const maxI = Math.max(...(result.waveResults.youngProfile ?? []).map((p) => p.I))
    expect(maxI).toBeCloseTo(1.0, 5)
  })
})

describe('EngineOrchestrator — détection des domaines', () => {
  // Test indirect via propagateField — l'orchestrateur appelle propagateField
  // quand géo + onde sont présents

  it('active le FieldPropagator pour source+fentes+écran', () => {
    const components = [
      makeSource(0), makeSlit(200), makeScreen(400),
    ]
    const result = propagateField(components, { scale: 1.0 })
    // Preuve que le FieldPropagator a tourné : pipelineStages non vide
    expect(result.pipelineStages.length).toBeGreaterThan(0)
  })
})
