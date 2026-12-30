// ─── engine/types.ts ─────────────────────────────────────────────
// Types partagés entre UnifiedBridge, FieldPropagator,
// EngineOrchestrator, ResultsPanel et les tests.

// ─── Champ électromagnétique complexe ────────────────────────────

export interface ComplexSample {
    re: number
    im: number
}

export interface FieldProfile1D {
    samples: ComplexSample[]
    yMin: number        // mm
    yMax: number        // mm
    wavelength: number        // nm
    planeX: number        // position x canvas (px)
    planeY?: number       // position y de l'écran sur le canvas (px)
    _interfrange?: number       // mm — annoté par FieldPropagator
}

// ─── Pipeline ────────────────────────────────────────────────────

export type PipelineElementType =
    | 'source'
    | 'propagation'
    | 'thin-lens'
    | 'slit'
    | 'grating'
    | 'polarizer'
    | 'filter'
    | 'mirror'
    | 'screen'
    | 'blocker'

export interface PipelineElement {
    type: PipelineElementType
    x: number
    y: number
    params: Record<string, unknown>
    componentId: string
}

export interface PipelineStage {
    elementType: PipelineElementType
    x: number
    inputField?: Pick<FieldProfile1D, 'samples'>
    outputField?: Pick<FieldProfile1D, 'samples'>
    physicsNote: string
}

// ─── Rayons géométriques ─────────────────────────────────────────

export interface RayPoint {
    x: number
    y: number
}

export interface RaySegment {
    segments: RayPoint[]
    wl: number      // nm
    intensity: number      // 0-1
    secondary?: boolean     // rayon réfléchi/transmis secondaire
}

export interface Intersection {
    x: number
    y: number
    type: 'refraction' | 'reflection' | 'dispersion' | 'detection' | 'detection-ccd'
        | 'detection-pd' | 'detection-eye' | 'blocked' | 'vignetting'
    intensity?: number     // intensité détectée (écran) — sensitivity déjà appliquée
}

export interface ConjugateImage {
    x: number
    y: number
    magnification: number
    real: boolean
    fromLens: string
    distance: number        // OA' : lentille → image (mm)
}

// ─── Résultats ondulatoires ───────────────────────────────────────

export interface YoungProfile {
    y: number
    I: number
}

export interface GratingMaximum {
    order: number
    angle: number   // degrés
}

export interface WaveResultsV2 {
    youngProfile?: YoungProfile[]
    interfrange?: number           // mm
    gratingMaxima?: GratingMaximum[]
    malusFinal?: number           // I/I₁ après le premier polariseur
    malusAngle?: number           // degrés
    transmission?: number         // intensité totale transmise par les polariseurs
    viewHalf?: number             // demi-hauteur observée sur l'écran (mm)
    michelsonProfile?: { path_diff: number; intensity: number; coherence: number }[]
    screenX?: number
    screenY?: number
    screenH?: number
}

// ─── Résultats nucléaires ─────────────────────────────────────────

export interface AttenuationPoint {
    x: number   // épaisseur cm
    i: number   // intensité relative 0-1
}

export interface DecayPoint {
    t: number   // temps (unité selon isotope)
    A: number   // activité relative 0-1
}

export interface NuclearResults {
    isotope: string
    energy_MeV: number
    doseRate_uSvh?: string
    remainingFraction?: string
    attenuationSteps?: Array<{
        material: string
        thickness: number
        transmittance: string
    }>
    attenuationProfile?: AttenuationPoint[]
    decayProfile?: DecayPoint[]
    hvl?: number   // cm
}

// ─── Résultats quantiques ─────────────────────────────────────────

export interface PhotoelectricMetal {
    name: string
    work_function_ev: number
    emitted: boolean
    kinetic_ev: string
}

export interface QuantumResults {
    photoelectric?: {
        photon_energy_ev: string
        wavelength_nm: number
        metals: PhotoelectricMetal[]
    }
    bell?: {
        measurements: Array<{ angle1: number; angle2: number; correlation: number }>
        chsh: number
        violates_bell: boolean
        max_quantum: number
        classical_limit: number
    }
    schrodinger?: {
        energy_levels: Array<{ n: number; energy_ev: number }>
        ground_ev: number
    }
}

// ─── Résultats spectroscopie ──────────────────────────────────────

export interface SpectralLine {
    wl_nm: number
    name: string
    intensity: number
}

export interface SpectroResults {
    element: string
    effectiveWavelength: number
    filteredByField: boolean
    lines?: SpectralLine[]
}

// ─── Résultats FDTD ───────────────────────────────────────────────

export interface EMResults {
    field: number[]   // Ez normalisé [-1, 1], taille grid_size²
    grid_size: number
    max_val: number
    duration_ms: number
    pml_width: number
}

// ─── Résultat couplé complet ──────────────────────────────────────
// Produit par EngineOrchestrator — consommé par ResultsPanel,
// FormulaPanel, FieldRenderer.

export interface CoupledSimResult {
    // Géométrique
    rays: RaySegment[]
    intersections: Intersection[]
    images: ConjugateImage[]

    // Ondulatoire / Fresnel
    fieldProfiles: FieldProfile1D[]
    waveResults: WaveResultsV2

    // Grandeurs lues directement sur le montage (cf. readings.ts)
    readings?: import('./readings').Readings

    // Domaines spécialisés
    nuclearResults?: NuclearResults
    quantumResults?: QuantumResults
    spectroResults?: SpectroResults
    emResults?: EMResults

    // Meta
    durationMs: number
    pipelineStages: PipelineStage[]
}

// ─── Options de simulation ────────────────────────────────────────

export interface SimOptions {
    numRays?: number
    scale?: number    // mm/px
    canvasWidth?: number
    canvasHeight?: number
    fidelity?: 'fast' | 'standard' | 'precise' | 'max'
}

// ─── Composant canvas (forme simplifiée pour le pipeline) ─────────

export interface PipelineComponent {
    id: string
    type: string
    x: number
    y: number
    params: Record<string, unknown>
}