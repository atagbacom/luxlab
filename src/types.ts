// ─── Mesures sur le canvas ────────────────────────────────────────

export interface MeasurePoint {
    x: number   // coordonnées canvas (px)
    y: number
}

export interface Measurement {
    id: string
    type: 'distance' | 'angle'
    points: MeasurePoint[]          // 2 points pour distance, 3 pour angle (sommet au milieu)
    valuePx: number                  // valeur brute en pixels
    valueMm: number                  // valeur convertie via scale physique
    valueDeg?: number                  // pour les angles
    label?: string                  // étiquette optionnelle posée par l'utilisateur
    createdAt: number
}

// ─── Formules contextuelles ───────────────────────────────────────

export interface FormulaVariable {
    symbol: string          // ex: "λ", "d", "D"
    value: number
    unit: string           // ex: "nm", "mm"
    label: string           // ex: "longueur d'onde"
}

export interface FormulaDef {
    id: string
    name: string                 // ex: "Interfrange de Young"
    latex: string                 // ex: "i = \\frac{\\lambda D}{d}"
    plainText: string                 // ex: "i = λD/d"
    variables: FormulaVariable[]
    result: {
        symbol: string
        value: number
        unit: string
    }
    appliesWhen: (componentTypes: string[]) => boolean   // condition d'affichage
}

// ─── ExperienceEngine — validation des TP guidés ─────────────────

export type ValidationRuleType =
    | 'component-exists'
    | 'param-range'
    | 'param-equals'
    | 'simulation-running'
    | 'measure-value'
    | 'component-count'
    | 'result-exists'
    | 'all'
    | 'any'

export interface ValidationRule {
    type: ValidationRuleType
    componentType?: string
    param?: string
    min?: number
    max?: number
    value?: unknown
    tolerance?: number
    conditions?: ValidationRule[]      // pour 'all' / 'any'
    measureType?: 'distance' | 'angle'
    expectedMm?: number
    expectedDeg?: number
    count?: number                     // pour 'component-count'
    countMin?: number
    countMax?: number
    resultKey?: string                 // pour 'result-exists'
}

// Réglage proposé dans le panneau du TP : l'élève n'a pas à chercher
// le composant sur le banc, ce qui compte surtout sur téléphone.
export interface StepControl {
    label: string
    unit: string
    min: number
    max: number
    step: number
    read: (components: LabComponent[]) => number
    write: (components: LabComponent[], value: number) => LabComponent[]
}

export interface LabComponent {
    id: string
    type: string
    x: number
    y: number
    params: Record<string, unknown>
}

export interface MeasureRow { x: number; y: number }

export interface LineFit { slope: number; intercept: number }

export type StepQuestion =
    // Prédiction : aucune réponse n'est refusée, elle sera relue à la fin.
    | { kind: 'choice'; prompt: string; options: string[]; expected: string }
    | { kind: 'text'; prompt: string; minLength: number }
    | {
        kind: 'number'; prompt: string; unit: string
        expected: (ctx: ValidationContext) => number
        tolerance: number                  // relative
    }
    | {
        kind: 'table'; prompt: string; minRows: number
        x: { label: string; unit: string; read: (components: LabComponent[]) => number }
        y: { label: string; unit: string }
        theory: (x: number, ctx: ValidationContext) => number
        tolerance: number                  // relative
        floor?: number                     // tolérance absolue minimale
        plot: {
            xLabel: string; yLabel: string
            x: (row: MeasureRow) => number; y: (row: MeasureRow) => number
        }
    }

export type StepAnswer = string | MeasureRow[]

export interface ExperienceStep {
    id: number
    title: string
    instruction: string
    hint?: string
    validate: ValidationRule
    onSuccess: string
    onError: string
    controls?: StepControl[]
    question?: StepQuestion
    view?: 'canvas' | 'results'            // onglet utile sur téléphone
}

export interface FinalAssessment {
    question: string
    type: 'numeric' | 'choice'
    answer: number | string
    tolerance?: number
    unit?: string
    hint?: string
}

export interface ExperienceDef {
    id: string
    title: string
    description: string
    estimatedDuration?: string
    objectives: string[]
    theory: string
    steps: ExperienceStep[]
    finalAssessment?: FinalAssessment
    pluginId?: string
    components?: LabComponent[]            // montage chargé au démarrage
    level?: string                         // public visé, affiché dans la liste
    theme?: string                         // regroupement dans la liste
}

export interface ExperienceProgress {
    experienceId: string
    currentStepIndex: number
    stepResults: Record<number, boolean>   // step.id -> validé ou non
    completed: boolean
    assessmentAnswer?: number | string
    assessmentCorrect?: boolean
    answers?: Record<number, StepAnswer>
    failedAttempts?: Record<number, number>   // step.id -> essais ratés
}

// ─── Templates (montages pré-configurés, déclarés par les plugins) ─

export interface TemplateComponent {
    id: string
    type: string
    x: number
    y: number
    params: Record<string, unknown>
}

export interface TemplateDef {
    id: string
    title: string
    description: string
    level: string           // vocabulaire libre plugin ('débutant', 'intermédiaire'…) — pas UserLevel
    tags: string[]
    certified?: boolean
    components: TemplateComponent[]
    pluginId?: string
}

// ─── Validation context (état courant passé aux validateurs) ─────

export interface ValidationContext {
    components: Array<{ id: string; type: string; x?: number; y?: number; params: Record<string, unknown> }>
    isRunning: boolean
    measurements: Measurement[]
    scale: number   // mm/px
}
// ─── Niveaux utilisateur ─────────────────────────────────────────
export type UserLevel = 'beginner' | 'l2' | 'research'

export interface LevelConfig {
    id: UserLevel
    label: string
    description: string
    icon: string
    categories: string[]   // catégories de composants visibles
}

// ─── Composant optique ───────────────────────────────────────────
export interface ComponentDef {
    type: string
    label: string
    icon: string
    category: string
    level: UserLevel        // niveau minimum requis
    pluginId: string
    moduleId: string
    defaultParams: Record<string, unknown>
    paramsDef: ParamDef[]
}

export interface ParamDef {
    key: string
    label: string
    type: 'range' | 'select' | 'boolean' | 'number' | 'color' | 'text'
    min?: number
    max?: number
    step?: number
    options?: string[]
}

// ─── Onboarding ──────────────────────────────────────────────────
export interface TourStep {
    id: string
    target: string          // sélecteur CSS de l'élément ciblé
    title: string
    body: string
    position: 'top' | 'bottom' | 'left' | 'right'
}

// ─── App state ───────────────────────────────────────────────────
export type PhysicsDomain = 'geo' | 'wave' | 'nuclear' | 'quantum' | 'spectro' | 'em'

export interface AppPreferences {
    level: UserLevel
    tourCompleted: boolean
    welcomeSeen: boolean
    sidebarOpen: boolean
    propsPanelOpen: boolean
    resultsPanelOpen: boolean
    activeDomains: Record<PhysicsDomain, boolean>
    theme: 'dark' | 'light'
}