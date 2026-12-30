import type { LineFit, MeasureRow, StepAnswer, StepQuestion, ValidationContext } from '../types'

type TableQuestion = Extract<StepQuestion, { kind: 'table' }>

// Les élèves francophones tapent « 0,38 ».
export const parseNumber = (text: string): number =>
  text.trim() === '' ? NaN : Number(text.trim().replace(/\s/g, '').replace(',', '.'))

export function isRowPlausible(q: TableQuestion, row: MeasureRow, ctx: ValidationContext): boolean {
  const want = q.theory(row.x, ctx)
  return Math.abs(row.y - want) <= Math.max(q.tolerance * Math.abs(want), q.floor ?? 0)
}

export function fitLine(points: { x: number; y: number }[]): LineFit | null {
  const n = points.length
  if (n < 2) return null
  const mx = points.reduce((s, p) => s + p.x, 0) / n
  const my = points.reduce((s, p) => s + p.y, 0) / n
  const sxx = points.reduce((s, p) => s + (p.x - mx) ** 2, 0)
  if (sxx < 1e-15) return null
  const slope = points.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0) / sxx
  return { slope, intercept: my - slope * mx }
}

export const plotPoints = (q: TableQuestion, rows: MeasureRow[]) =>
  rows.map((r) => ({ x: q.plot.x(r), y: q.plot.y(r) })).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y))

export function checkAnswer(q: StepQuestion, answer: StepAnswer | undefined, ctx: ValidationContext): { valid: boolean; message: string } {
  const no = (message: string) => ({ valid: false, message })
  switch (q.kind) {
    case 'choice':
      return answer ? { valid: true, message: '' } : no('Choisis une réponse. Une prédiction fausse n\'est pas pénalisée.')
    case 'text':
      return typeof answer === 'string' && answer.trim().length >= q.minLength
        ? { valid: true, message: '' } : no('Écris une ou deux phrases avec tes mots.')
    case 'number': {
      const value = parseNumber(typeof answer === 'string' ? answer : '')
      if (Number.isNaN(value)) return no('Entre un nombre.')
      const want = q.expected(ctx)
      return Math.abs(value - want) <= q.tolerance * Math.abs(want)
        ? { valid: true, message: '' }
        : no('Ce résultat ne correspond pas à ton montage. Vérifie ton calcul et les unités.')
    }
    case 'table': {
      const rows = Array.isArray(answer) ? answer : []
      if (rows.length < q.minRows) return no(`Il faut au moins ${q.minRows} mesures. Tu en as ${rows.length}.`)
      const wrong = rows.filter((r) => !isRowPlausible(q, r, ctx)).length
      return wrong === 0 ? { valid: true, message: '' }
        : no(`${wrong} mesure${wrong > 1 ? 's' : ''} à refaire (marquée${wrong > 1 ? 's' : ''} en orange).`)
    }
  }
}
