import doc from '../../docs/FORMAT_TP.md?raw'
import { describe, expect, it } from 'vitest'
import { compileFormula } from '../catalog/expr'
import { MONTAGES } from '../catalog/montages'
import { checkTp, COMPONENT_TYPES, parsePack, THEMES, toExperience, type TpPack } from '../catalog/pack'
import { TP_PACKS } from '../catalog/tp'
import { QUANTITIES, readings } from '../engine/readings'
import { prismDeviation, refractiveIndex } from '../engine/materials'
import { tracingGroups } from '../engine/EngineOrchestrator'
import { ExperienceEngine } from '../experience/ExperienceEngine'
import { fitLine, parseNumber, plotPoints } from '../experience/answers'
import type { LineFit, MeasureRow, StepAnswer } from '../types'

const named = <T extends { title: string }>(list: T[]) => list.map((p) => [p.title, p] as const)
const comma = (n: number, digits: number) => n.toPrecision(digits).replace('.', ',')

// Ce que l'élève calcule à partir de SA droite, en suivant l'indice.
const EXPLOIT: Record<string, (f: LineFit) => number> = {
  'tp-grandissement': (f) => -1 / f.slope,
  'tp-loupe': (f) => 1 / f.intercept / 2,
  'tp-divergente': (f) => 1 / f.intercept,
  'tp-lentilles-accolees': (f) => 1 / f.intercept,
  'tp-oeil-myope': (f) => 20 - 1 / (f.intercept - 1 / 100),
  'tp-lunette': (f) => 200 + 1 / f.intercept,
  'tp-young-ecart': (f) => (f.slope / 400) * 1e6,
  'tp-young-couleur': (f) => (500 * 1e-6) / f.slope,
  'tp-diffraction': (f) => (f.slope / 1600) * 1e6,
  'tp-cheveu': (f) => ((2 * 0.000632) / f.slope) * 1000,
  'tp-reseau': (f) => f.slope * 1e6,
  'tp-trois-polariseurs': (f) => (f.slope > 0.2 ? 45 : NaN),
  'tp-prisme-indice': (f) => f.slope,
  'tp-dispersion': (f) => f.intercept,
  'tp-wien': (f) => (1e4 * f.slope) / 502,
  'tp-photoelectrique': (f) => -f.intercept,
  'tp-hydrogene': (f) => -f.slope,
}

describe('Les 17 TP du catalogue', () => {
  it('sont 17, uniques et rangés dans un thème', () => {
    expect(TP_PACKS).toHaveLength(17)
    expect(new Set(TP_PACKS.map((p) => p.id)).size).toBe(17)
    for (const p of TP_PACKS) expect(THEMES).toContain(p.theme)
  })
  it.each(named(TP_PACKS))('%s : format valide, loi conforme au simulateur', (_t, pack) => {
    expect(parsePack(JSON.parse(JSON.stringify(pack))).errors).toEqual([])
    const check = checkTp(pack, 12)
    expect(check.ok, `${check.message} ${JSON.stringify(check.rows)}`).toBe(true)
  })
  // Joue le TP comme un élève : lectures du simulateur arrondies, droite, calcul.
  it.each(named(TP_PACKS))('%s : se termine avec des mesures arrondies', (_t, pack) => {
    const tp = toExperience(pack)
    const engine = new ExperienceEngine(tp)
    let bench = structuredClone(tp.components!)
    let rows: MeasureRow[] = []
    for (const step of tp.steps) {
      const q = step.question
      let answer: StepAnswer | undefined
      if (q?.kind === 'choice') answer = q.options[q.options.length - 1]
      if (q?.kind === 'text') answer = 'Les mesures confirment la relation du cours.'
      if (q?.kind === 'table') {
        const c = step.controls![0]
        const count = Math.round((c.max - c.min) / c.step)
        const n = Math.max(q.minRows, 5)
        const xs = new Set(Array.from({ length: n }, (_, i) => Number((c.min + Math.round((i * count) / (n - 1)) * c.step).toPrecision(6))))
        const curseur = ['fringe.spacing', 'diffraction.width'].includes(pack.measure)
        rows = [...xs].map((x) => {
          bench = c.write(bench, x)
          expect(q.x.read(bench)).toBeCloseTo(x, 6)
          return { x, y: parseNumber(comma(readings(bench)[pack.measure]!, curseur ? 3 : 5)) }
        })
        answer = rows
        const fit = fitLine(plotPoints(q, rows))!
        const pts = plotPoints(q, rows)
        const spread = Math.max(...pts.map((p) => p.y)) - Math.min(...pts.map((p) => p.y))
        for (const p of pts) expect(Math.abs(fit.slope * p.x + fit.intercept - p.y), 'les points s\'alignent').toBeLessThan(0.03 * spread)
      }
      if (q?.kind === 'number') {
        const table = tp.steps[2].question!
        if (table.kind !== 'table') throw new Error('tableau attendu')
        answer = comma(EXPLOIT[pack.id](fitLine(plotPoints(table, rows))!), 5)
      }
      if (answer !== undefined) engine.setAnswer(step.id, answer)
      expect(engine.advance({ components: bench, isRunning: true, measurements: [], scale: 1 }), step.title).toMatchObject({ advanced: true })
    }
    expect(engine.getProgress().completed).toBe(true)
  })
})

describe('Les 20 montages', () => {
  it('sont 20 et uniques', () => expect(new Set(MONTAGES.map((m) => m.id)).size).toBe(20))
  it.each(named(MONTAGES))('%s : conforme au cours', (_t, m) => {
    expect(parsePack({ luxlab: 'montage', version: 1, author: 'LuxLab', ...m }).errors).toEqual([])
    const got = readings(m.components)[m.check.measure]
    expect(got).toBeDefined()
    expect(Math.abs(got! - m.check.value)).toBeLessThanOrEqual(Math.max(0.02 * Math.abs(m.check.value), 1e-6))
  })
})

describe('Formules', () => {
  const env = { x: 3, y: 2, param: () => 5, position: (id: string) => (id === 'a' ? 10 : 40) }
  it.each([['1 + 2*x^2', 19], ['-x^2', -9], ['2^-1', 0.5], ['sin(30)', 0.5], ['dist(a, b)/lentille.focale', 6], ['1.5e2 - (x + y)', 145], ['8/2/2', 2]])('%s', (s, v) =>
    expect(compileFormula(s)(env)).toBeCloseTo(v))
  it.each(['', '1 +', 'alert(1)', 'x; y', 'constructor(1)', '__proto__', 'x.constructor.constructor', '(1', 'x y', 'a'.repeat(300)])('refuse « %s »', (s) =>
    expect(() => compileFormula(s)).toThrow())
})

describe('Lecture d\'un fichier reçu', () => {
  const good = () => JSON.parse(JSON.stringify(TP_PACKS[0])) as TpPack & Record<string, unknown>
  const errorsOf = (change: (p: ReturnType<typeof good>) => void) => { const p = good(); change(p); return parsePack(p).errors.join(' ') }
  it('refuse ce qui n\'est pas un TP', () => {
    for (const v of [null, 3, 'x', [], {}, { luxlab: 'virus' }]) expect(parsePack(v).pack).toBeNull()
    expect(parsePack({ ...good(), version: 2 }).errors[0]).toContain('plus récente')
  })
  it('explique chaque problème en français', () => {
    expect(errorsOf((p) => { p.title = '' })).toContain('le titre')
    expect(errorsOf((p) => { p.components[0].type = 'bombe' })).toContain('Composant inconnu')
    expect(errorsOf((p) => { p.table.law = 'fetch(1)' })).toContain('loi attendue')
    expect(errorsOf((p) => { p.table.law = 'absent.focale * x' })).toContain('« absent » n\'existe pas')
    expect(errorsOf((p) => { p.control.max = 0 })).toContain('maximum')
    expect(errorsOf((p) => { p.components = [] })).toContain('vide')
  })
  it('retire les champs inconnus', () => {
    const p = parsePack({ ...good(), script: 'alert(1)' }).pack!
    expect(p).not.toHaveProperty('script')
  })
  it('détecte une loi fausse', () => {
    const p = good(); p.table.law = '-2 * lentille.focalLength / x'
    expect(checkTp(p)).toMatchObject({ ok: false })
  })
})

describe('Prisme', () => {
  it('indice du BK7 au doublet du sodium', () => expect(refractiveIndex('BK7', 589.3)).toBeCloseTo(1.5167, 3))
  it('déviation exacte à 60°, réflexion totale à 90°', () => {
    expect(prismDeviation('BK7', 60, 589.3)).toBeCloseTo(38.6, 0)
    expect(prismDeviation('BK7', 90, 589.3)).toBeNull()
  })
  it('donne au traceur l\'angle mince équivalent, couleur par couleur', () => {
    const s = (id: string, wavelength: number) => ({ id, type: 'source', x: 0, y: 0, params: { wavelength } })
    const groups = tracingGroups([s('b', 450), s('r', 650), { id: 'p', type: 'prism', x: 100, y: 0, params: { apexAngle: 60, material: 'BK7' } }])
    const dev = groups.map((g) => (refractiveIndex('BK7', Number(g[0].params.wavelength)) - 1) * Number(g[1].params.apexAngle))
    expect(dev[0]).toBeCloseTo(prismDeviation('BK7', 60, 450)!, 6)
    expect(dev[0]).toBeGreaterThan(dev[1])
  })
})

describe('Documentation du format', () => {
  it('donne un exemple accepté et faisable', () => {
    const { pack, errors } = parsePack(JSON.parse(doc.match(/```json\n([\s\S]*?)```/)![1]))
    expect(errors).toEqual([])
    expect(checkTp(pack as TpPack)).toMatchObject({ ok: true })
  })
  it('cite toutes les grandeurs et tous les composants', () => {
    for (const name of [...Object.keys(QUANTITIES), ...COMPONENT_TYPES, ...THEMES]) expect(doc).toContain(`\`${name}\``)
  })
})
