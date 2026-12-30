import { describe, expect, it } from 'vitest'
import { TP_LENTILLE, TP_MALUS, TP_OPTIQUE, TP_YOUNG } from '../experience/tp'
import { ExperienceEngine } from '../experience/ExperienceEngine'
import { fitLine, parseNumber, plotPoints } from '../experience/answers'
import { conjugateImages } from '../engine/EngineOrchestrator'
import { propagateField } from '../engine/FieldPropagator'
import { resolveActiveFormulas } from '../panels/formulas'
import type { ExperienceDef, LabComponent, MeasureRow, StepAnswer, ValidationContext } from '../types'
import { resumeExperience, useExperienceStore } from '../experience/useExperienceStore'
import { useSimStore, type SimComponent } from '../store/useSimStore'

const ctx = (components: LabComponent[]): ValidationContext => ({ components, isRunning: true, measurements: [], scale: 1 })
const comma = (n: number, digits: number) => n.toPrecision(digits).replace('.', ',')

// Fait le TP comme un élève : règle le montage, lit la valeur donnée par
// le simulateur, l'arrondit, puis exploite la droite obtenue.
function play(tp: ExperienceDef, xs: number[], read: (c: LabComponent[]) => number, digits: number, exploit: (slope: number, intercept: number) => string) {
  const engine = new ExperienceEngine(tp)
  let bench = structuredClone(tp.components!)
  let rows: MeasureRow[] = []
  for (const step of tp.steps) {
    const q = step.question
    let answer: StepAnswer | undefined
    if (q?.kind === 'choice') answer = q.options[0]
    if (q?.kind === 'text') answer = 'Les mesures confirment la relation du cours.'
    if (q?.kind === 'table') {
      rows = xs.map((x) => {
        bench = step.controls![0].write(bench, x)
        expect(q.x.read(bench)).toBe(x)
        return { x, y: parseNumber(comma(read(bench), digits)) }
      })
      answer = rows
    }
    if (q?.kind === 'number') {
      const table = tp.steps.find((s) => s.question?.kind === 'table')!.question!
      if (table.kind !== 'table') throw new Error('tableau attendu')
      const fit = fitLine(plotPoints(table, rows))!
      answer = exploit(fit.slope, fit.intercept)
    }
    if (answer !== undefined) engine.setAnswer(step.id, answer)
    expect(engine.advance(ctx(bench)), `${tp.title} — ${step.title}`).toMatchObject({ advanced: true })
  }
  return engine.getProgress()
}

describe('Les trois TP se terminent avec les valeurs du simulateur', () => {
  it('Young : λ retrouvé depuis la pente', () => {
    const p = play(TP_YOUNG, [200, 300, 400, 600], (c) => propagateField(c).waveResults.interfrange!, 2, (slope) => comma(slope * 0.5 * 1e6, 3))
    expect(p.completed).toBe(true)
    expect(Math.abs(parseNumber(p.answers![4] as string) - 632)).toBeLessThan(20)
  })
  it('Malus', () => {
    expect(play(TP_MALUS, [0, 30, 45, 60, 90], (c) => propagateField(c).waveResults.malusFinal!, 4, () => '60').completed).toBe(true)
  })
  it('lentille : f′ retrouvée depuis l\'ordonnée à l\'origine', () => {
    expect(play(TP_LENTILLE, [150, 200, 300, 400], (c) => conjugateImages(c)[0].distance, 4, (_s, b) => comma(1 / b, 4)).completed).toBe(true)
  })
})

describe('Réponses fausses', () => {
  it('refuse une mesure aberrante et compte l\'essai raté', () => {
    const engine = new ExperienceEngine(TP_YOUNG, { currentStepIndex: 2 })
    engine.setAnswer(3, [200, 300, 400, 500].map((x) => ({ x, y: x === 400 ? 0.9 : (632e-6 * x) / 0.5 })))
    const r = engine.advance(ctx(TP_YOUNG.components!))
    expect(r).toMatchObject({ advanced: false })
    expect(r.message).toContain('1 mesure à refaire')
    expect(engine.getProgress().failedAttempts).toEqual({ 3: 1 })
  })
  it('accepte la virgule, refuse le vide', () => {
    expect(parseNumber(' 0,38 ')).toBe(0.38)
    expect(parseNumber('')).toBeNaN()
  })
})

describe('Contenu des TP', () => {
  it.each(TP_OPTIQUE.map((t) => [t.title, t] as const))('%s : prédiction, mesures, exploitation, conclusion', (_n, tp) => {
    expect(tp.steps.map((s) => s.question?.kind)).toEqual([undefined, 'choice', 'table', 'number', 'text'])
    for (const s of tp.steps) if (s.question?.kind === 'choice') expect(s.question.options).toContain(s.question.expected)
  })
})

describe('Images et formules', () => {
  const lens = { id: 'l', type: 'lens', x: 300, y: 220, params: { focalLength: 100 } }
  it('met l\'image d\'un faisceau parallèle au foyer', () => {
    const [img] = conjugateImages([{ id: 's', type: 'source', x: 0, y: 220, params: { sourceType: 'parallel' } }, lens])
    expect(img).toMatchObject({ x: 400, distance: 100, real: true })
  })
  it('donne une image virtuelle entre la lentille et son foyer', () => {
    const [img] = conjugateImages([{ id: 's', type: 'source', x: 250, y: 220, params: { sourceType: 'point' } }, lens])
    expect(img.real).toBe(false)
    expect(img.distance).toBeCloseTo(-100)
  })
  it('affiche la formule de Young avec la distance réelle du montage', () => {
    const c = TP_YOUNG.components!
    const [f] = resolveActiveFormulas(c, propagateField(c) as unknown as Record<string, unknown>)
    expect(f.variables.find((v) => v.symbol === 'D')!.value).toBe(300)
    expect(f.result.value).toBeCloseTo((632e-6 * 300) / 0.5, 2)
  })
})

it('TP lentille : tous les rayons traversent la lentille, à toute distance proposée', () => {
  const [source, lens] = ['source', 'lens'].map((type) => TP_LENTILLE.components!.find((c) => c.type === type)!)
  const farthest = Math.max(...TP_LENTILLE.steps.flatMap((s) => s.controls ?? []).map((c) => c.max))
  const spread = farthest * Math.tan((Number(source.params.coneAngle) * Math.PI) / 180)
  expect(farthest).toBe(400)
  expect(spread).toBeLessThan(Number(lens.params.diameter) / 2)
})

describe('Reprise après fermeture de l\'onglet', () => {
  it('rend l\'étape, les réponses et le montage de l\'élève', () => {
    localStorage.clear()
    const mine = [{ ...TP_YOUNG.components![0], id: 'a-moi' }] as SimComponent[]
    useSimStore.getState().loadComponents(mine)
    const store = useExperienceStore.getState()
    store.startExperience(TP_YOUNG)
    store.setAnswer(2, 'augmente')
    const kept = localStorage.getItem('luxlab:tp')!
    expect(JSON.parse(kept).progress.answers[2]).toBe('augmente')

    // Nouvel onglet : la mémoire est vide, le stockage est resté.
    useExperienceStore.setState({ activeExperience: null, engine: null, progress: null, savedComponents: null })
    localStorage.setItem('luxlab:tp', kept)
    resumeExperience(TP_OPTIQUE)
    expect(useExperienceStore.getState().progress?.answers?.[2]).toBe('augmente')
    useExperienceStore.getState().closeExperience()
    expect(useSimStore.getState().components.map((c) => c.id)).toEqual(['a-moi'])
    expect(localStorage.getItem('luxlab:tp')).toBeNull()
  })
  it('ignore un enregistrement abîmé', () => {
    localStorage.setItem('luxlab:tp', '{"progress":{"experienceId":"' + TP_YOUNG.id + '","currentStepIndex":99}}')
    resumeExperience(TP_OPTIQUE)
    localStorage.setItem('luxlab:tp', '{')
    resumeExperience(TP_OPTIQUE)
    expect(useExperienceStore.getState().activeExperience).toBeNull()
  })
})
