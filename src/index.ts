// ─── Phase 2 — Pédagogie ─────────────────────────────────────────

// Canvas — outil de mesure
export { MeasureTool, MeasureToolButton } from './canvas/MeasureTool'
export { useMeasureStore } from './canvas/useMeasureStore'

// Panneaux résultats
export { ResultsPanel } from './panels/ResultsPanel'
export { FormulaPanel } from './panels/FormulaPanel'
export {
    YoungIntensityChart,
    DispersionChart,
    DecayChart,
    AttenuationChart,
} from './panels/charts'

// Formules
export { resolveActiveFormulas, FORMULA_BUILDERS } from './panels/formulas'

// ExperienceEngine
export { ExperienceEngine, createExperienceEngine, evaluateRule, checkFinalAssessment }
    from './experience/ExperienceEngine'
export { useExperienceStore } from './experience/useExperienceStore'
export { ExperiencePanel } from './experience/ExperiencePanel'
export * from './experience/validators'

// Export
export { ExportPanel } from './formats/ExportPanel'

// Types
export type {
    Measurement, MeasurePoint,
    FormulaDef, FormulaVariable,
    ValidationRule, ValidationContext,
    ExperienceDef, ExperienceStep,
    ExperienceProgress, FinalAssessment,
} from './types'
