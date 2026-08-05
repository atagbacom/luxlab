// ─── validators/index.ts ─────────────────────────────────────────
// Validateurs pour ExperienceEngine.
// Chaque validateur reçoit une ValidationRule et un ValidationContext,
// retourne true si la condition est satisfaite.

// ─── Types (source unique : types.ts) ──────────────────────────────
// Ces types vivaient auparavant en double ici et dans types.ts, avec
// une divergence réelle ('component-count'/'result-exists' absents
// de types.ts) qui cassait le typage entre ExperienceEngine et les
// validateurs. types.ts est désormais la seule source.

export type {
    MeasurePoint,
    Measurement,
    ValidationContext,
    ValidationRuleType,
    ValidationRule,
} from '../../types'
import type { ValidationRule, ValidationRuleType, ValidationContext } from '../../types'

// ─── Validateur 1 — component-exists ─────────────────────────────
// Vérifie qu'au moins un composant du type donné est sur le canvas.

export function validateComponentExists(
    rule: ValidationRule,
    ctx: ValidationContext
): boolean {
    if (!rule.componentType) {
        console.warn('[Validator] component-exists : componentType manquant')
        return false
    }
    return ctx.components.some(c => c.type === rule.componentType)
}

// ─── Validateur 2 — param-range ──────────────────────────────────
// Vérifie qu'un paramètre numérique est dans [min, max].

export function validateParamRange(
    rule: ValidationRule,
    ctx: ValidationContext
): boolean {
    if (!rule.componentType || !rule.param) return false

    const comp = ctx.components.find(c => c.type === rule.componentType)
    if (!comp) return false

    const raw = comp.params[rule.param]
    if (typeof raw !== 'number') return false

    const min = rule.min ?? -Infinity
    const max = rule.max ?? Infinity
    return raw >= min && raw <= max
}

// ─── Validateur 3 — param-equals ─────────────────────────────────
// Vérifie qu'un paramètre est égal à une valeur, avec tolérance optionnelle.

export function validateParamEquals(
    rule: ValidationRule,
    ctx: ValidationContext
): boolean {
    if (!rule.componentType || !rule.param || rule.value === undefined) return false

    const comp = ctx.components.find(c => c.type === rule.componentType)
    if (!comp) return false

    const actual = comp.params[rule.param]

    if (typeof actual === 'number' && typeof rule.value === 'number') {
        const tol = rule.tolerance ?? 0
        return Math.abs(actual - rule.value) <= tol
    }

    // Comparaison string / boolean
    return String(actual) === String(rule.value)
}

// ─── Validateur 4 — simulation-running ───────────────────────────
// Vérifie que la simulation est active.

export function validateSimulationRunning(
    _rule: ValidationRule,
    ctx: ValidationContext
): boolean {
    return ctx.isRunning
}

// ─── Validateur 5 — measure-value ────────────────────────────────
// Vérifie qu'au moins une mesure canvas correspond à la valeur attendue.
// C'est le validateur clé pour les TP où l'étudiant doit mesurer physiquement.

export function validateMeasureValue(
    rule: ValidationRule,
    ctx: ValidationContext
): boolean {
    const matchType = rule.measureType ?? 'distance'
    const relevant = ctx.measurements.filter(m => m.type === matchType)
    if (relevant.length === 0) return false

    return relevant.some(m => {
        if (matchType === 'distance') {
            if (rule.expectedMm === undefined) return false
            const tol = rule.tolerance ?? 0.1   // tolérance relative 10% par défaut
            const rel = Math.abs(m.valueMm - rule.expectedMm) /
                Math.max(Math.abs(rule.expectedMm), 1e-9)
            return rel <= tol
        } else {
            // angle
            if (rule.expectedDeg === undefined) return false
            const tol = rule.tolerance ?? 5     // ±5° par défaut
            return Math.abs((m.valueDeg ?? 0) - rule.expectedDeg) <= tol
        }
    })
}

// ─── Validateur 6 — component-count ──────────────────────────────
// Vérifie le nombre de composants d'un type donné.
// Utile pour "place exactement 2 polariseurs" ou "au moins 3 éléments".

export function validateComponentCount(
    rule: ValidationRule,
    ctx: ValidationContext
): boolean {
    if (!rule.componentType) return false

    const n = ctx.components.filter(c => c.type === rule.componentType).length

    // Égalité exacte
    if (rule.count !== undefined) return n === rule.count

    // Plage
    const min = rule.countMin ?? 0
    const max = rule.countMax ?? Infinity
    return n >= min && n <= max
}

// ─── Validateur 7 — result-exists ────────────────────────────────
// Vérifie qu'un résultat de simulation existe sous une clé donnée.
// Permet des étapes du type "la simulation doit avoir produit des franges".
// Le contexte doit être enrichi avec results si ce validateur est utilisé.

export function validateResultExists(
    rule: ValidationRule,
    ctx: ValidationContext & { results?: Record<string, unknown> }
): boolean {
    if (!rule.resultKey) return false
    const results = ctx.results
    if (!results) return false

    // Support clé imbriquée "waveResults.youngProfile"
    const keys = rule.resultKey.split('.')
    let value: unknown = results

    for (const key of keys) {
        if (value === null || value === undefined || typeof value !== 'object') return false
        value = (value as Record<string, unknown>)[key]
    }

    // Array non vide
    if (Array.isArray(value)) return value.length > 0

    // Valeur truthy
    return value !== null && value !== undefined && value !== 0 && value !== ''
}

// ─── Combinateurs ─────────────────────────────────────────────────

export type EvaluateFn = (rule: ValidationRule, ctx: ValidationContext) => boolean

export function validateAll(
    rule: ValidationRule,
    ctx: ValidationContext,
    evaluate: EvaluateFn
): boolean {
    if (!rule.conditions?.length) return false
    return rule.conditions.every(cond => evaluate(cond, ctx))
}

export function validateAny(
    rule: ValidationRule,
    ctx: ValidationContext,
    evaluate: EvaluateFn
): boolean {
    if (!rule.conditions?.length) return false
    return rule.conditions.some(cond => evaluate(cond, ctx))
}

// ─── Registre des validateurs simples ────────────────────────────

export const SIMPLE_VALIDATORS: Record<
    Exclude<ValidationRuleType, 'all' | 'any'>,
    (rule: ValidationRule, ctx: ValidationContext) => boolean
> = {
    'component-exists': validateComponentExists,
    'param-range': validateParamRange,
    'param-equals': validateParamEquals,
    'simulation-running': validateSimulationRunning,
    'measure-value': validateMeasureValue,
    'component-count': validateComponentCount,
    'result-exists': validateResultExists as (rule: ValidationRule, ctx: ValidationContext) => boolean,
}

// ─── Fonction d'évaluation récursive ─────────────────────────────
// Exportée ici pour être utilisée dans ExperienceEngine sans dépendance circulaire.

export function evaluateRule(
    rule: ValidationRule,
    ctx: ValidationContext
): boolean {
    if (rule.type === 'all') return validateAll(rule, ctx, evaluateRule)
    if (rule.type === 'any') return validateAny(rule, ctx, evaluateRule)

    const validator = SIMPLE_VALIDATORS[rule.type]
    if (!validator) {
        console.warn(`[Validator] Type inconnu : "${rule.type}"`)
        return false
    }
    return validator(rule, ctx)
}