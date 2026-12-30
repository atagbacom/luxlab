import type { FormulaDef } from '../types'

// ─── Helper pour construire une formule à partir de variables courantes ──

interface ComponentSnapshot {
    type: string
    x?: number
    params: Record<string, unknown>
}

// ─── Young — interfrange ───────────────────────────────────────────

export function buildYoungFormula(
    components: ComponentSnapshot[],
    result: { interfrange?: number } | null
): FormulaDef | null {
    const source = components.find((c) => c.type === 'source')
    const slit = components.find((c) => c.type === 'slit2')
    const screen = components.find((c) => c.type === 'screen')
    if (!source || !slit || !screen || !result?.interfrange) return null

    const wl = Number(source.params.wavelength ?? 550)       // nm
    const d = Number(slit.params.separation ?? 0.5)         // mm
    const D = (screen.x ?? 0) - (slit.x ?? 0)                // mm (1 px = 1 mm)
    const i = result.interfrange                             // mm

    return {
        id: 'young-interfrange',
        name: 'Interfrange de Young',
        latex: 'i = \\dfrac{\\lambda D}{d}',
        plainText: 'i = λD / d',
        variables: [
            { symbol: 'λ', value: wl, unit: 'nm', label: "longueur d'onde" },
            { symbol: 'D', value: D, unit: 'mm', label: 'distance écran' },
            { symbol: 'd', value: d, unit: 'mm', label: 'séparation fentes' },
        ],
        result: { symbol: 'i', value: i, unit: 'mm' },
        appliesWhen: (types) => types.includes('source') && types.includes('slit2'),
    }
}

// ─── Malus — loi de transmission ──────────────────────────────────

export function buildMalusFormula(
    components: ComponentSnapshot[],
    result: { malusFinal?: number; malusAngle?: number } | null
): FormulaDef | null {
    const polarizers = components.filter((c) => c.type === 'polarizer')
    if (polarizers.length !== 2 || result?.malusFinal === undefined) return null

    const deltaTheta = result.malusAngle ?? 0

    return {
        id: 'malus-law',
        name: 'Loi de Malus',
        latex: 'I = I_0 \\cos^2(\\theta)',
        plainText: 'I/I₁ = cos²(θ)',
        variables: [
            { symbol: 'θ', value: deltaTheta, unit: '°', label: 'angle relatif' },
        ],
        result: { symbol: 'I/I₁', value: result.malusFinal, unit: '' },
        appliesWhen: (types) =>
            types.filter((t) => t === 'polarizer').length >= 2,
    }
}

// ─── Réseau de diffraction ─────────────────────────────────────────

export function buildGratingFormula(
    components: ComponentSnapshot[],
    result: { gratingMaxima?: { order: number; angle: number }[] } | null
): FormulaDef | null {
    const source = components.find((c) => c.type === 'source')
    const grating = components.find((c) => c.type === 'grating')
    if (!source || !grating || !result?.gratingMaxima?.length) return null

    const wl = Number(source.params.wavelength ?? 550)
    const spacing = Number(grating.params.spacing ?? 600)   // traits/mm
    const d_nm = 1e6 / spacing                             // nm par trait

    // Premier ordre non nul pour illustration
    const firstOrder = result.gratingMaxima.find((m) => m.order === 1)

    return {
        id: 'grating-maxima',
        name: 'Réseau de diffraction',
        latex: 'd \\sin\\theta_m = m\\lambda',
        plainText: 'd · sin(θₘ) = m · λ',
        variables: [
            { symbol: 'd', value: d_nm, unit: 'nm', label: 'pas du réseau' },
            { symbol: 'λ', value: wl, unit: 'nm', label: "longueur d'onde" },
            { symbol: 'm', value: 1, unit: '', label: 'ordre' },
        ],
        result: {
            symbol: 'θ₁',
            value: firstOrder?.angle ?? 0,
            unit: '°',
        },
        appliesWhen: (types) => types.includes('source') && types.includes('grating'),
    }
}

// ─── Lentille — relation de conjugaison ───────────────────────────

export function buildLensFormula(
    components: ComponentSnapshot[],
    result: { images?: { distance: number }[] } | null
): FormulaDef | null {
    const lens = components.find((c) => c.type === 'lens')
    const image = result?.images?.[0]
    if (!lens || !image) return null

    const f = Number(lens.params.focalLength ?? 50)

    return {
        id: 'lens-conjugation',
        name: 'Relation de conjugaison',
        latex: '\\dfrac{1}{\\overline{OA\'}} - \\dfrac{1}{\\overline{OA}} = \\dfrac{1}{f\'}',
        plainText: "1/OA' − 1/OA = 1/f'",
        variables: [
            { symbol: "f'", value: f, unit: 'mm', label: 'distance focale' },
        ],
        result: {
            symbol: "OA'",
            value: image.distance,
            unit: 'mm',
        },
        appliesWhen: (types) => types.includes('lens'),
    }
}

// ─── Bell — corrélation quantique ──────────────────────────────────

export function buildBellFormula(
    components: ComponentSnapshot[],
    result: { measurements?: { correlation: number }[]; chsh?: number } | null
): FormulaDef | null {
    const hasEntangled = components.some((c) => c.type === 'entangled-source')
    if (!hasEntangled || !result?.chsh) return null

    return {
        id: 'bell-chsh',
        name: 'Paramètre CHSH de Bell',
        latex: 'S = |C(a,b) - C(a,b\') + C(a\',b) + C(a\',b\')|',
        plainText: "S = |C(a,b) − C(a,b') + C(a',b) + C(a',b')|",
        variables: [
            { symbol: 'limite classique', value: 2.0, unit: '', label: 'borne de Bell' },
            { symbol: 'limite quantique', value: 2 * Math.SQRT2, unit: '', label: 'borne de Tsirelson' },
        ],
        result: { symbol: 'S', value: result.chsh, unit: '' },
        appliesWhen: (types) => types.includes('entangled-source'),
    }
}

// ─── Atténuation nucléaire ──────────────────────────────────────────

export function buildAttenuationFormula(
    components: ComponentSnapshot[],
    result: { hvl?: number; mu?: number } | null
): FormulaDef | null {
    const source = components.find((c) => c.type === 'gamma-source')
    const shield = components.find((c) => c.type === 'shield')
    if (!source || !shield || !result?.hvl) return null

    return {
        id: 'attenuation-hvl',
        name: 'Couche de demi-atténuation',
        latex: 'I = I_0 \\, e^{-\\mu x} \\quad \\Rightarrow \\quad CDA = \\dfrac{\\ln 2}{\\mu}',
        plainText: 'I = I₀·e^(−μx)  →  CDA = ln(2)/μ',
        variables: [
            { symbol: 'μ', value: result.mu ?? 0, unit: 'cm⁻¹', label: 'coeff. atténuation' },
        ],
        result: { symbol: 'CDA', value: result.hvl, unit: 'cm' },
        appliesWhen: (types) => types.includes('gamma-source') && types.includes('shield'),
    }
}

// ─── Registre central de toutes les formules ──────────────────────

export type FormulaBuilder = (
    components: ComponentSnapshot[],
    result: unknown
) => FormulaDef | null

export const FORMULA_BUILDERS: FormulaBuilder[] = [
    buildYoungFormula as FormulaBuilder,
    buildMalusFormula as FormulaBuilder,
    buildGratingFormula as FormulaBuilder,
    buildLensFormula as FormulaBuilder,
    buildBellFormula as FormulaBuilder,
    buildAttenuationFormula as FormulaBuilder,
]

// ─── Résolution : trouve toutes les formules applicables ──────────

export function resolveActiveFormulas(
    components: ComponentSnapshot[],
    results: Record<string, unknown>
): FormulaDef[] {
    const formulas: FormulaDef[] = []

    // Les résultats sont rangés par domaine ; les formules les lisent à plat.
    const flat = {
        ...results,
        ...(results.waveResults as object | undefined),
        ...(results.nuclearResults as object | undefined),
        ...((results.quantumResults as { bell?: object } | undefined)?.bell),
    }

    for (const builder of FORMULA_BUILDERS) {
        try {
            // Chaque builder sait extraire ce dont il a besoin depuis `results`
            const formula = builder(components, flat)
            if (formula) formulas.push(formula)
        } catch {
            // Un builder qui échoue n'empêche pas les autres de s'afficher
            continue
        }
    }

    return formulas
}
