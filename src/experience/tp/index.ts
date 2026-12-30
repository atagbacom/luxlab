import type { ExperienceDef, LabComponent, StepControl, ValidationContext } from '../../types'

// ─── Trois TP d'optique complets ─────────────────────────────────
// Même démarche pour chacun : observer, prédire, mesurer, exploiter
// un graphe, conclure. 1 px du banc = 1 mm.

const find = (list: Array<{ type: string }>, type: string, index = 0) =>
  list.filter((c) => c.type === type)[index] as LabComponent | undefined

const gap = (list: LabComponent[], from: string, to: string) =>
  Math.round((find(list, to)?.x ?? 0) - (find(list, from)?.x ?? 0))

const param = (ctx: ValidationContext, type: string, key: string, index = 0) =>
  Number(find(ctx.components, type, index)?.params[key] ?? NaN)

// Déplace `moving` à la distance voulue de `fixed`.
const distance = (label: string, fixed: string, moving: string, min: number, max: number, sign = 1): StepControl => ({
  label, unit: 'mm', min, max, step: 10,
  read: (list) => sign * gap(list, fixed, moving),
  write: (list, v) => {
    const origin = find(list, fixed)
    const target = find(list, moving)
    return list.map((c) => (origin && c === target ? { ...c, x: origin.x + sign * v } : c))
  },
})

const paramControl = (label: string, unit: string, type: string, key: string, min: number, max: number, step: number, index = 0): StepControl => ({
  label, unit, min, max, step,
  read: (list) => Number(find(list, type, index)?.params[key] ?? min),
  write: (list, v) => {
    const target = find(list, type, index)
    return list.map((c) => (c === target ? { ...c, params: { ...c.params, [key]: v } } : c))
  },
})

const running = (...types: string[]): ExperienceDef['steps'][number]['validate'] => ({
  type: 'all',
  conditions: [{ type: 'simulation-running' }, ...types.map((componentType) => ({ type: 'component-exists' as const, componentType }))],
})

// ─── 1. Fentes de Young ──────────────────────────────────────────

const YOUNG = running('source', 'slit2', 'screen')
const screenDistance = distance('Distance fentes-écran D', 'slit2', 'screen', 100, 800)

export const TP_YOUNG: ExperienceDef = {
  id: 'tp-young',
  theme: 'Interférences et diffraction',
  title: 'Fentes de Young',
  level: 'Terminale · Licence 1',
  description: 'Mesurer la longueur d\'onde d\'un laser à partir des franges d\'interférence.',
  estimatedDuration: '45 min',
  objectives: [
    'Mesurer un interfrange avec précision',
    'Montrer que i est proportionnel à D',
    'Déterminer la longueur d\'onde du laser',
  ],
  theory: 'Deux fentes distantes de d, éclairées par une lumière de longueur d\'onde λ, donnent sur un écran placé à la distance D des franges espacées de i = λD/d.',
  components: [
    { id: 'tp-source', type: 'source', x: 60, y: 220, params: { wavelength: 632, intensity: 1, sourceType: 'parallel', beamDiameter: 40, polarization: 'none' } },
    { id: 'tp-fentes', type: 'slit2', x: 200, y: 220, params: { separation: 0.5, slitWidth: 0.1 } },
    { id: 'tp-ecran', type: 'screen', x: 500, y: 220, params: { height: 160, sensitivity: 1, detectorType: 'screen' } },
  ],
  steps: [
    {
      id: 1, title: 'Observer', view: 'canvas',
      instruction: 'Le montage est prêt : un laser, deux fentes séparées de d = 0,5 mm et un écran. Appuie sur Simuler et regarde l\'écran.',
      validate: YOUNG,
      onSuccess: 'Les franges apparaissent.', onError: 'Appuie sur Simuler pour allumer le laser.',
    },
    {
      id: 2, title: 'Prédire', instruction: 'Avant de mesurer, dis ce que tu penses.',
      validate: YOUNG,
      question: {
        kind: 'choice', prompt: 'Si on éloigne l\'écran des fentes, l\'écart entre les franges…',
        options: ['augmente', 'diminue', 'ne change pas'], expected: 'augmente',
      },
      onSuccess: 'C\'est noté. Les mesures vont trancher.', onError: 'Relance la simulation.',
    },
    {
      id: 3, title: 'Mesurer', view: 'results',
      instruction: 'Sur le profil, place les deux curseurs sur deux franges sombres éloignées, puis divise l\'écart par le nombre d\'interfranges. Change D et recommence.',
      hint: 'Mesurer 4 interfranges d\'un coup divise l\'erreur par 4.',
      controls: [screenDistance], validate: YOUNG,
      question: {
        kind: 'table', prompt: 'Interfrange pour chaque distance', minRows: 4,
        x: { label: 'D', unit: 'mm', read: screenDistance.read },
        y: { label: 'i', unit: 'mm' },
        theory: (D, ctx) => (param(ctx, 'source', 'wavelength') * 1e-6 * D) / param(ctx, 'slit2', 'separation'),
        tolerance: 0.08,
        plot: { xLabel: 'D (mm)', yLabel: 'i (mm)', x: (r) => r.x, y: (r) => r.y },
      },
      onSuccess: 'Les points s\'alignent : i est proportionnel à D.', onError: 'La simulation doit être active, avec la source, les fentes et l\'écran.',
    },
    {
      id: 4, title: 'Exploiter',
      instruction: 'La pente de la droite vaut λ/d. Calcule la longueur d\'onde du laser.',
      hint: 'λ = pente × d, avec d = 0,5 mm. Le résultat est en mm : multiplie par 1 000 000 pour l\'avoir en nm.',
      validate: YOUNG,
      question: {
        kind: 'number', prompt: 'Longueur d\'onde λ', unit: 'nm', tolerance: 0.06,
        expected: (ctx) => param(ctx, 'source', 'wavelength'),
      },
      onSuccess: 'Bravo : c\'est un laser rouge, étiqueté 632 nm.', onError: 'Relance la simulation.',
    },
    {
      id: 5, title: 'Conclure',
      instruction: 'Compare avec ta prédiction, puis donne une cause possible d\'écart avec la valeur de l\'étiquette.',
      validate: { type: 'component-exists', componentType: 'source' },
      question: { kind: 'text', prompt: 'Ta conclusion', minLength: 20 },
      onSuccess: 'TP terminé.', onError: 'Remets la source sur le banc.',
    },
  ],
}

// ─── 2. Loi de Malus ─────────────────────────────────────────────

const MALUS = running('source', 'polarizer', 'screen')
const analyser = paramControl('Angle de l\'analyseur', '°', 'polarizer', 'angle', 0, 90, 5, 1)

export const TP_MALUS: ExperienceDef = {
  id: 'tp-malus-guide',
  theme: 'Polarisation',
  title: 'Loi de Malus',
  level: 'Terminale · Licence 1',
  description: 'Établir la loi qui relie l\'intensité transmise à l\'angle entre deux polariseurs.',
  estimatedDuration: '30 min',
  objectives: ['Observer l\'extinction', 'Vérifier que I/I₁ = cos²(θ)', 'Utiliser la loi pour choisir un angle'],
  theory: 'Un premier polariseur donne une lumière polarisée d\'intensité I₁. Un second, tourné d\'un angle θ (l\'analyseur), laisse passer I = I₁·cos²(θ).',
  components: [
    { id: 'tp-source', type: 'source', x: 60, y: 220, params: { wavelength: 550, intensity: 1, sourceType: 'parallel', beamDiameter: 40, polarization: 'none' } },
    { id: 'tp-pol1', type: 'polarizer', x: 200, y: 220, params: { angle: 0, transmittance: 1 } },
    { id: 'tp-pol2', type: 'polarizer', x: 340, y: 220, params: { angle: 0, transmittance: 1 } },
    { id: 'tp-ecran', type: 'screen', x: 500, y: 220, params: { height: 120, sensitivity: 1, detectorType: 'photodiode' } },
  ],
  steps: [
    {
      id: 1, title: 'Observer', view: 'results',
      instruction: 'Lance la simulation, puis tourne l\'analyseur de 0° à 90° en regardant l\'intensité transmise I/I₁.',
      controls: [analyser], validate: MALUS,
      onSuccess: 'À 90°, plus rien ne passe : c\'est l\'extinction.', onError: 'Appuie sur Simuler.',
    },
    {
      id: 2, title: 'Prédire', instruction: 'Réponds sans régler l\'analyseur sur 45°.', validate: MALUS,
      question: {
        kind: 'choice', prompt: 'À 45°, quelle part de l\'intensité I₁ passe ?',
        options: ['un quart', 'la moitié', 'les trois quarts'], expected: 'la moitié',
      },
      onSuccess: 'C\'est noté.', onError: 'Relance la simulation.',
    },
    {
      id: 3, title: 'Mesurer', view: 'results',
      instruction: 'Relève I/I₁ pour au moins cinq angles, dont 0° et 90°.',
      controls: [analyser], validate: MALUS,
      question: {
        kind: 'table', prompt: 'Intensité pour chaque angle', minRows: 5,
        x: { label: 'θ', unit: '°', read: analyser.read },
        y: { label: 'I/I₁', unit: '' },
        theory: (deg) => Math.cos((deg * Math.PI) / 180) ** 2,
        tolerance: 0.05, floor: 0.02,
        plot: { xLabel: 'cos²(θ)', yLabel: 'I/I₁', x: (r) => Math.cos((r.x * Math.PI) / 180) ** 2, y: (r) => r.y },
      },
      onSuccess: 'Tracée en fonction de cos²(θ), l\'intensité donne une droite de pente 1.', onError: 'La simulation doit être active.',
    },
    {
      id: 4, title: 'Exploiter',
      instruction: 'Un photographe veut garder un quart de la lumière I₁.',
      hint: 'Cherche θ tel que cos²(θ) = 0,25, puis vérifie avec l\'analyseur.',
      controls: [analyser], validate: MALUS,
      question: { kind: 'number', prompt: 'Angle à choisir', unit: '°', expected: () => 60, tolerance: 0.02 },
      onSuccess: 'Exact : cos²(60°) = 0,25.', onError: 'Relance la simulation.',
    },
    {
      id: 5, title: 'Conclure', instruction: 'Énonce la loi de Malus avec tes mots et reviens sur ta prédiction à 45°.',
      validate: { type: 'component-exists', componentType: 'polarizer' },
      question: { kind: 'text', prompt: 'Ta conclusion', minLength: 20 },
      onSuccess: 'TP terminé.', onError: 'Remets les polariseurs sur le banc.',
    },
  ],
}

// ─── 3. Lentille convergente ─────────────────────────────────────

const LENS = running('source', 'lens')
const objectDistance = distance('Distance objet-lentille p', 'lens', 'source', 120, 400, -1)

export const TP_LENTILLE: ExperienceDef = {
  id: 'tp-lentille',
  theme: 'Lentilles et vision',
  title: 'Lentille convergente',
  level: 'Seconde · Première · Licence 1',
  description: 'Mesurer la distance focale d\'une lentille par la relation de conjugaison.',
  estimatedDuration: '40 min',
  objectives: ['Repérer une image réelle', 'Vérifier 1/p + 1/p′ = 1/f′', 'Déterminer la distance focale'],
  theory: 'Avec p la distance objet-lentille et p′ la distance lentille-image : 1/p + 1/p′ = 1/f′. En valeurs algébriques, OA = −p et OA′ = p′, soit 1/OA′ − 1/OA = 1/f′.',
  components: [
    // Un point lumineux dont le faisceau reste dans la lentille jusqu'à p = 400 mm :
    // la source « point » éclaire partout et presque aucun rayon ne la traverse.
    { id: 'tp-source', type: 'source', x: 60, y: 220, params: { wavelength: 550, intensity: 1, sourceType: 'conical', coneAngle: 4, beamDiameter: 0.001, polarization: 'none' } },
    { id: 'tp-lentille', type: 'lens', x: 360, y: 220, params: { focalLength: 100, diameter: 60, material: 'BK7', coating: 'none' } },
    { id: 'tp-ecran', type: 'screen', x: 510, y: 220, params: { height: 120, sensitivity: 1, detectorType: 'screen' } },
  ],
  steps: [
    {
      id: 1, title: 'Observer', view: 'canvas',
      instruction: 'Un point lumineux est à 300 mm de la lentille. Lance la simulation et repère où les rayons se croisent : c\'est l\'image.',
      validate: LENS, onSuccess: 'Les rayons se croisent sur l\'écran.', onError: 'Appuie sur Simuler.',
    },
    {
      id: 2, title: 'Prédire', instruction: 'Avant de déplacer le point lumineux, dis ce que tu penses.', validate: LENS,
      question: {
        kind: 'choice', prompt: 'Si on rapproche l\'objet de la lentille, l\'image…',
        options: ['s\'éloigne de la lentille', 'se rapproche de la lentille', 'ne bouge pas'], expected: 's\'éloigne de la lentille',
      },
      onSuccess: 'C\'est noté.', onError: 'Relance la simulation.',
    },
    {
      id: 3, title: 'Mesurer', view: 'results',
      instruction: 'Pour chaque position de l\'objet, relève la distance lentille-image p′ dans les résultats.',
      controls: [objectDistance], validate: LENS,
      question: {
        kind: 'table', prompt: 'Position de l\'image', minRows: 4,
        x: { label: 'p', unit: 'mm', read: objectDistance.read },
        y: { label: 'p′', unit: 'mm' },
        theory: (p, ctx) => 1 / (1 / param(ctx, 'lens', 'focalLength') - 1 / p),
        tolerance: 0.04,
        plot: { xLabel: '1/p (mm⁻¹)', yLabel: '1/p′ (mm⁻¹)', x: (r) => 1 / r.x, y: (r) => 1 / r.y },
      },
      onSuccess: 'Les points s\'alignent sur une droite de pente −1.', onError: 'La simulation doit être active, avec la source et la lentille.',
    },
    {
      id: 4, title: 'Exploiter',
      instruction: 'L\'ordonnée à l\'origine de la droite vaut 1/f′. Calcule la distance focale.',
      hint: 'f′ = 1 ÷ ordonnée à l\'origine.', validate: LENS,
      question: { kind: 'number', prompt: 'Distance focale f′', unit: 'mm', tolerance: 0.05, expected: (ctx) => param(ctx, 'lens', 'focalLength') },
      onSuccess: 'Exact : f′ = 100 mm, soit une vergence de 10 dioptries.', onError: 'Relance la simulation.',
    },
    {
      id: 5, title: 'Conclure', instruction: 'Reviens sur ta prédiction, puis explique ce qui se passerait pour un objet placé au foyer.',
      validate: { type: 'component-exists', componentType: 'lens' },
      question: { kind: 'text', prompt: 'Ta conclusion', minLength: 20 },
      onSuccess: 'TP terminé.', onError: 'Remets la lentille sur le banc.',
    },
  ],
}

export const TP_OPTIQUE: ExperienceDef[] = [TP_LENTILLE, TP_YOUNG, TP_MALUS]
