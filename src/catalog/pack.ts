import { cleanComponent } from '../core/cleanComponent'
import { QUANTITIES, readings, type Quantity } from '../engine/readings'
import type { ExperienceDef, LabComponent, StepControl, TemplateDef, ValidationContext } from '../types'
import { compileFormula, type Env, type Formula } from './expr'

// ─── Format d'échange LuxLab, version 1 ──────────────────────────
// Un TP ou un montage est un fichier JSON : des textes, des composants et
// des formules. Rien n'y est exécuté, on peut donc l'ouvrir sans risque.
// Description complète : docs/FORMAT_TP.md

export interface MontagePack {
  luxlab: 'montage'; version: 1
  id: string; title: string; description: string; level: string; author: string
  tags: string[]
  components: LabComponent[]
}

export interface TpPack {
  luxlab: 'tp'; version: 1
  id: string; title: string; description: string; level: string; author: string
  theme: string; duration: string
  objectives: string[]
  course: string
  components: LabComponent[]
  // Ce que l'élève fait varier : un réglage d'un composant, ou la distance
  // entre deux composants (`to` se déplace).
  control: { label: string; unit: string; min: number; max: number; step: number }
    & ({ kind: 'param'; component: string; key: string } | { kind: 'distance'; from: string; to: string; moves?: 'from' | 'to' })
  // Ce qu'il relève, et la loi attendue en fonction de x.
  measure: Quantity
  table: { x: string; y: string; law: string; minRows: number; tolerance: number; floor?: number }
  plot: { xLabel: string; x: string; yLabel: string; y: string }
  text: {
    observe: string; measure: string; hint?: string
    predict: string; options: string[]; expected: number
    aligned: string
    exploit: string; exploitHint?: string; prompt: string; unit: string; answer: string; tolerance: number; success: string
    conclude: string
  }
}

export type Pack = MontagePack | TpPack

export const THEMES = ['Lentilles et vision', 'Interférences et diffraction', 'Polarisation', 'Couleurs et spectres']
export const COMPONENT_TYPES = ['source', 'lens', 'mirror', 'prism', 'screen', 'filter', 'blocker', 'dichroic-mirror',
  'slit2', 'grating', 'polarizer', 'beamsplitter', 'photon-source', 'spectrometer', 'spectral-filter']
export const MAX_PACK_BYTES = 40_000

// ─── Lecture prudente ────────────────────────────────────────────

export type Parsed = { pack: Pack; errors: [] } | { pack: null; errors: string[] }

export function parsePack(raw: unknown): Parsed {
  const errors: string[] = []
  const fail = (m: string) => { errors.push(m) }
  const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {})
  const src = obj(raw)
  const str = (o: Record<string, unknown>, key: string, name: string, max: number, required = true): string => {
    const v = typeof o[key] === 'string' ? (o[key] as string).trim() : ''
    if (required && !v) fail(`Il manque : ${name}.`)
    if (v.length > max) fail(`${name} : ${max} caractères au plus.`)
    return v
  }
  const nb = (o: Record<string, unknown>, key: string, name: string, min: number, max: number): number => {
    const v = o[key]
    if (typeof v !== 'number' || !(v >= min && v <= max)) { fail(`${name} : un nombre entre ${min} et ${max}.`); return min }
    return v
  }
  const list = (v: unknown, max: number, len: number) =>
    (Array.isArray(v) ? v : []).filter((t): t is string => typeof t === 'string' && t.trim() !== '').slice(0, max).map((t) => t.trim().slice(0, len))

  if (src.luxlab !== 'tp' && src.luxlab !== 'montage') return { pack: null, errors: ['Ce fichier n\'est ni un TP ni un montage LuxLab.'] }
  if (src.version !== 1) return { pack: null, errors: ['Ce fichier vient d\'une version plus récente de LuxLab. Mets LuxLab à jour.'] }

  const id = str(src, 'id', 'l\'identifiant', 60)
  if (id && !/^[a-z0-9][a-z0-9-]*$/.test(id)) fail('L\'identifiant n\'accepte que des minuscules, des chiffres et des tirets.')
  const base = {
    id, title: str(src, 'title', 'le titre', 80), description: str(src, 'description', 'la description', 300),
    level: str(src, 'level', 'le niveau', 60), author: str(src, 'author', 'l\'auteur', 60, false),
  }

  const components: LabComponent[] = []
  const rawParts = Array.isArray(src.components) ? src.components : []
  if (rawParts.length === 0) fail('Le montage est vide.')
  if (rawParts.length > 20) fail('Le montage dépasse 20 composants.')
  for (const part of rawParts.slice(0, 20)) {
    const partId = String(obj(part).id ?? '')
    const c = cleanComponent(partId, part)
    if (!c || !/^[a-z][a-z0-9_]{0,29}$/i.test(partId) || components.some((o) => o.id === partId)) { fail(`Composant illisible : « ${partId.slice(0, 30)} ».`); continue }
    if (!COMPONENT_TYPES.includes(c.type)) { fail(`Composant inconnu : « ${c.type} ».`); continue }
    components.push(c)
  }

  if (src.luxlab === 'montage') {
    if (errors.length) return { pack: null, errors }
    return { pack: { luxlab: 'montage', version: 1, ...base, tags: list(src.tags, 6, 24), components }, errors: [] }
  }

  // TP
  const control = obj(src.control), table = obj(src.table), plot = obj(src.plot), text = obj(src.text)
  const has = (cid: string) => components.some((c) => c.id === cid)
  const range = {
    label: str(control, 'label', 'le nom du réglage', 60), unit: str(control, 'unit', 'l\'unité du réglage', 10, false),
    min: nb(control, 'min', 'Minimum du réglage', -1e6, 1e6), max: nb(control, 'max', 'Maximum du réglage', -1e6, 1e6),
    step: nb(control, 'step', 'Pas du réglage', 1e-6, 1e6),
  }
  if (range.max <= range.min) fail('Le maximum du réglage doit dépasser le minimum.')
  let full: TpPack['control']
  if (control.kind === 'distance') {
    const from = String(control.from ?? ''), to = String(control.to ?? '')
    if (!has(from) || !has(to) || from === to) fail('Le réglage de distance doit relier deux composants du montage.')
    full = { ...range, kind: 'distance', from, to, moves: control.moves === 'from' ? 'from' : 'to' }
  } else {
    const component = String(control.component ?? ''), key = String(control.key ?? '')
    if (!has(component) || !/^[a-z]\w{0,29}$/i.test(key)) fail('Le réglage doit porter sur un composant du montage.')
    full = { ...range, kind: 'param', component, key }
  }
  const measure = String(src.measure ?? '')
  if (!Object.hasOwn(QUANTITIES, measure)) fail('La grandeur à mesurer n\'est pas reconnue.')

  const formula = (o: Record<string, unknown>, key: string, name: string) => {
    const s = str(o, key, name, 200)
    if (!s) return s
    try {
      const env = benchEnv(components)
      for (const m of s.matchAll(/([a-z]\w*)\.([a-z]\w*)/gi)) if (!has(m[1])) throw new Error(`le composant « ${m[1]} » n'existe pas`)
      for (const m of s.matchAll(/dist\(\s*(\w+)\s*,\s*(\w+)/g)) if (!has(m[1]) || !has(m[2])) throw new Error('dist cite un composant absent')
      compileFormula(s)({ ...env, x: 1, y: 1 })
    } catch (e) { fail(`Formule « ${name} » : ${(e as Error).message}.`) }
    return s
  }
  const options = list(text.options, 5, 80)
  if (options.length < 2) fail('La prédiction demande au moins deux réponses.')
  const expected = nb(text, 'expected', 'Réponse attendue de la prédiction', 0, Math.max(options.length - 1, 0))
  const theme = String(src.theme ?? '')

  const pack: TpPack = {
    luxlab: 'tp', version: 1, ...base,
    theme: THEMES.includes(theme) ? theme : 'Autres', duration: str(src, 'duration', 'la durée', 20),
    objectives: list(src.objectives, 6, 120), course: str(src, 'course', 'le rappel de cours', 1200),
    components, control: full, measure: measure as Quantity,
    table: {
      x: str(table, 'x', 'le symbole de la grandeur réglée', 12), y: str(table, 'y', 'le symbole de la grandeur mesurée', 12),
      law: formula(table, 'law', 'loi attendue'), minRows: Math.round(nb(table, 'minRows', 'Nombre de mesures', 3, 12)),
      tolerance: nb(table, 'tolerance', 'Tolérance des mesures', 0.002, 0.3),
      ...(typeof table.floor === 'number' && table.floor >= 0 ? { floor: table.floor } : {}),
    },
    plot: {
      xLabel: str(plot, 'xLabel', 'le titre de l\'axe horizontal', 40), x: formula(plot, 'x', 'axe horizontal'),
      yLabel: str(plot, 'yLabel', 'le titre de l\'axe vertical', 40), y: formula(plot, 'y', 'axe vertical'),
    },
    text: {
      observe: str(text, 'observe', 'la consigne d\'observation', 500), measure: str(text, 'measure', 'la consigne de mesure', 500),
      hint: str(text, 'hint', 'l\'indice', 300, false), predict: str(text, 'predict', 'la question de prédiction', 200), options, expected: Math.round(expected),
      aligned: str(text, 'aligned', 'le bilan des mesures', 200), exploit: str(text, 'exploit', 'la consigne d\'exploitation', 500),
      exploitHint: str(text, 'exploitHint', 'l\'indice de calcul', 300, false), prompt: str(text, 'prompt', 'la grandeur à calculer', 80),
      unit: str(text, 'unit', 'son unité', 16, false), answer: formula(text, 'answer', 'résultat attendu'),
      tolerance: nb(text, 'tolerance', 'Tolérance du résultat', 0.002, 0.3), success: str(text, 'success', 'le message de réussite', 200),
      conclude: str(text, 'conclude', 'la consigne de conclusion', 500),
    },
  }
  return errors.length ? { pack: null, errors } : { pack, errors: [] }
}

// ─── Du fichier au TP jouable ────────────────────────────────────

type Bench = Array<{ id: string; type: string; x?: number; y?: number; params: Record<string, unknown> }>

// Si l'élève a supprimé puis reposé un composant, son identifiant a
// changé : on retrouve celui de même type et de même rang.
function locator(original: LabComponent[]) {
  return <T extends { id: string; type: string }>(bench: T[], id: string): T | undefined => {
    const exact = bench.find((c) => c.id === id)
    if (exact) return exact
    const model = original.find((c) => c.id === id)
    if (!model) return undefined
    const rank = original.filter((c) => c.type === model.type).indexOf(model)
    return bench.filter((c) => c.type === model.type)[rank]
  }
}

function benchEnv(bench: Bench, original = bench as LabComponent[]): Env {
  const find = locator(original)
  return {
    param: (id, key) => Number(find(bench, id)?.params[key] ?? NaN),
    position: (id) => find(bench, id)?.x ?? NaN,
  }
}

const tidy = (v: number) => Number(v.toPrecision(6))

function toControl(pack: TpPack): StepControl {
  const c = pack.control
  const find = locator(pack.components)
  const { label, unit, min, max, step } = c
  if (c.kind === 'param') return {
    label, unit, min, max, step,
    read: (bench) => tidy(Number(find(bench, c.component)?.params[c.key] ?? min)),
    write: (bench, v) => { const t = find(bench, c.component); return bench.map((o) => (o === t ? { ...o, params: { ...o.params, [c.key]: v } } : o)) },
  }
  return {
    label, unit, min, max, step,
    read: (bench) => tidy(Math.abs((find(bench, c.to)?.x ?? 0) - (find(bench, c.from)?.x ?? 0))),
    write: (bench, v) => {
      const from = find(bench, c.from), to = find(bench, c.to)
      if (!from || !to) return bench
      const [fixed, moving] = c.moves === 'from' ? [to, from] : [from, to]
      const side = moving.x < fixed.x ? -1 : 1
      return bench.map((o) => (o === moving ? { ...o, x: fixed.x + side * v } : o))
    },
  }
}

export function toExperience(pack: TpPack): ExperienceDef {
  const control = toControl(pack)
  const at = (f: Formula, ctx: ValidationContext, x?: number) => f({ ...benchEnv(ctx.components, pack.components), x })
  const law = compileFormula(pack.table.law), answer = compileFormula(pack.text.answer)
  const px = compileFormula(pack.plot.x), py = compileFormula(pack.plot.y)
  const still = benchEnv(pack.components)
  const types = [...new Set(pack.components.map((c) => c.type))]
  const running = {
    type: 'all' as const,
    conditions: [{ type: 'simulation-running' as const }, ...types.map((componentType) => ({ type: 'component-exists' as const, componentType }))],
  }
  const t = pack.text
  const onError = 'La simulation doit être active, avec tous les composants du montage.'
  return {
    id: pack.id, title: pack.title, description: pack.description, level: pack.level, theme: pack.theme,
    estimatedDuration: pack.duration, objectives: pack.objectives, theory: pack.course, components: pack.components,
    steps: [
      { id: 1, title: 'Observer', view: 'canvas', instruction: t.observe, controls: [control], validate: running, onSuccess: 'Montage observé.', onError: 'Appuie sur Simuler.' },
      {
        id: 2, title: 'Prédire', instruction: 'Avant de mesurer, dis ce que tu penses.', validate: running, onSuccess: 'C\'est noté. Les mesures vont trancher.', onError,
        question: { kind: 'choice', prompt: t.predict, options: t.options, expected: t.options[t.expected] },
      },
      {
        id: 3, title: 'Mesurer', view: 'results', instruction: t.measure, hint: t.hint || undefined, controls: [control], validate: running, onSuccess: t.aligned, onError,
        question: {
          kind: 'table', prompt: QUANTITIES[pack.measure].label, minRows: pack.table.minRows,
          x: { label: pack.table.x, unit: control.unit, read: control.read },
          y: { label: pack.table.y, unit: QUANTITIES[pack.measure].unit },
          theory: (x, ctx) => at(law, ctx, x), tolerance: pack.table.tolerance, floor: pack.table.floor,
          plot: { xLabel: pack.plot.xLabel, yLabel: pack.plot.yLabel, x: (r) => px({ ...still, ...r }), y: (r) => py({ ...still, ...r }) },
        },
      },
      {
        id: 4, title: 'Exploiter', instruction: t.exploit, hint: t.exploitHint || undefined, controls: [control], validate: running, onSuccess: t.success, onError,
        question: { kind: 'number', prompt: t.prompt, unit: t.unit, tolerance: t.tolerance, expected: (ctx) => at(answer, ctx) },
      },
      {
        id: 5, title: 'Conclure', instruction: t.conclude, validate: { type: 'component-exists', componentType: types[0] },
        question: { kind: 'text', prompt: 'Ta conclusion', minLength: 20 }, onSuccess: 'TP terminé.', onError: 'Remets le montage sur le banc.',
      },
    ],
  }
}

export const toTemplate = (p: MontagePack, certified = false): TemplateDef =>
  ({ id: p.id, title: p.title, description: p.description, level: p.level, tags: p.tags, components: p.components, certified })

// ─── Contrôle par le simulateur ──────────────────────────────────
// Un TP dont la loi ne correspond pas à ce que l'élève verra est
// infaisable : on compare les deux sur toute la plage avant de l'accepter.

export interface Check { ok: boolean; message: string; rows: { x: number; y: number; law: number }[] }

export function checkTp(pack: TpPack, points = 5): Check {
  const control = toControl(pack)
  const law = compileFormula(pack.table.law)
  const rows: Check['rows'] = []
  let worst = 0
  const count = Math.floor((control.max - control.min) / control.step + 1e-9) + 1
  if (count < pack.table.minRows) return { ok: false, rows, message: `Le réglage n'offre que ${count} valeurs pour ${pack.table.minRows} mesures demandées.` }
  const n = Math.min(points, count)
  for (let i = 0; i < n; i++) {
    const x = tidy(control.min + Math.round((i * (count - 1)) / (n - 1)) * control.step)
    const bench = control.write(pack.components, x)
    const y = readings(bench)[pack.measure]
    const want = law({ ...benchEnv(bench, pack.components), x })
    if (y === undefined || !Number.isFinite(y)) return { ok: false, rows, message: `Pour ${pack.table.x} = ${x} ${control.unit}, le simulateur ne donne pas cette grandeur.` }
    if (!Number.isFinite(want)) return { ok: false, rows, message: `Pour ${pack.table.x} = ${x} ${control.unit}, la loi ne donne pas de nombre.` }
    rows.push({ x, y, law: want })
    const allowed = Math.max(pack.table.tolerance * Math.abs(want), pack.table.floor ?? 0, 1e-9)
    worst = Math.max(worst, Math.abs(y - want) / allowed)
  }
  const last = compileFormula(pack.text.answer)(benchEnv(pack.components))
  if (!Number.isFinite(last)) return { ok: false, rows, message: 'Le résultat attendu ne donne pas de nombre.' }
  // La moitié de la tolérance reste à l'élève pour ses erreurs de lecture.
  if (worst > 0.5) return { ok: false, rows, message: 'La loi et le simulateur ne s\'accordent pas assez. Vérifie la formule ou élargis la tolérance.' }
  return { ok: true, rows, message: 'La loi correspond au simulateur sur toute la plage.' }
}
