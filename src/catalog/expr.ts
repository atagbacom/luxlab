// ─── Formules des TP ─────────────────────────────────────────────
// Un TP partagé est un fichier de données : aucune de ses parties n'est
// exécutée comme du code. Les formules passent par ce petit interprète,
// qui ne connaît que les nombres et quelques fonctions.
//
//   laser.wavelength * 1e-6 * x / fentes.separation
//   2*asin(1.5167*sin(x/2)) - x          (angles en degrés)
//   dist(fentes, ecran)                  (distance sur le banc, en mm)

export interface Env {
  x?: number
  y?: number
  param: (id: string, key: string) => number
  position: (id: string) => number
}
export type Formula = (env: Env) => number

const RAD = Math.PI / 180
const FUNCTIONS: Record<string, (v: number) => number> = {
  sin: (v) => Math.sin(v * RAD), cos: (v) => Math.cos(v * RAD), tan: (v) => Math.tan(v * RAD),
  asin: (v) => Math.asin(v) / RAD, acos: (v) => Math.acos(v) / RAD, atan: (v) => Math.atan(v) / RAD,
  sqrt: Math.sqrt, ln: Math.log, exp: Math.exp, abs: Math.abs,
}
const TOKEN = /\s*(\d+(?:\.\d+)?(?:e[+-]?\d+)?|[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)?|[-+*/^(),])/iy
const MAX_LENGTH = 200

export function compileFormula(source: string): Formula {
  if (source.length > MAX_LENGTH) throw new Error(`formule trop longue (${MAX_LENGTH} caractères au plus)`)
  const tokens: string[] = []
  TOKEN.lastIndex = 0
  const text = source.trim()
  while (TOKEN.lastIndex < text.length) {
    const at = TOKEN.lastIndex
    const m = TOKEN.exec(text)
    if (!m) throw new Error(`« ${text.slice(at, at + 12)} » n'est pas compris`)
    tokens.push(m[1])
  }
  let i = 0
  const next = () => tokens[i++]
  const eat = (t: string) => { if (tokens[i] !== t) return false; i++; return true }
  const need = (t: string) => { if (!eat(t)) throw new Error(`il manque « ${t} »`) }

  const sum = (): Formula => {
    let a = product()
    for (;;) {
      const left = a
      if (eat('+')) { const b = product(); a = (e) => left(e) + b(e) }
      else if (eat('-')) { const b = product(); a = (e) => left(e) - b(e) }
      else return a
    }
  }
  const product = (): Formula => {
    let a = unary()
    for (;;) {
      const left = a
      if (eat('*')) { const b = unary(); a = (e) => left(e) * b(e) }
      else if (eat('/')) { const b = unary(); a = (e) => left(e) / b(e) }
      else return a
    }
  }
  const unary = (): Formula => {
    if (eat('-')) { const a = unary(); return (e) => -a(e) }
    const base = atom()
    if (!eat('^')) return base
    const power = unary()
    return (e) => base(e) ** power(e)
  }
  const atom = (): Formula => {
    const t = next()
    if (t === undefined) throw new Error('la formule est incomplète')
    if (t === '(') { const a = sum(); need(')'); return a }
    if (/^\d/.test(t)) { const v = Number(t); return () => v }
    if (t === 'x') return (e) => e.x ?? NaN
    if (t === 'y') return (e) => e.y ?? NaN
    if (t === 'pi') return () => Math.PI
    if (t === 'dist') {
      need('('); const a = next(); need(','); const b = next(); need(')')
      if (!/^[a-z]\w*$/i.test(a ?? '') || !/^[a-z]\w*$/i.test(b ?? '')) throw new Error('dist attend deux composants')
      return (e) => Math.abs(e.position(b) - e.position(a))
    }
    if (Object.hasOwn(FUNCTIONS, t)) { const f = FUNCTIONS[t]; need('('); const a = sum(); need(')'); return (e) => f(a(e)) }
    const [id, key] = t.split('.')
    if (key) return (e) => e.param(id, key)
    throw new Error(`« ${t} » n'est pas compris`)
  }
  const formula = sum()
  if (i < tokens.length) throw new Error(`« ${tokens[i]} » n'est pas attendu ici`)
  return formula
}
