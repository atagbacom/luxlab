import { describe, it, expect } from 'vitest'
import { propagateField } from '../engine/FieldPropagator'

// Chaque résultat affiché est comparé à la formule du cours.

const source = (params: Record<string, unknown> = {}, x = 80) =>
  ({ id: 's', type: 'source', x, y: 220, params: { wavelength: 632, sourceType: 'parallel', beamDiameter: 40, ...params } })
const slits = (d: number, a: number, x = 280) => ({ id: 'f', type: 'slit2', x, y: 220, params: { separation: d, slitWidth: a } })
const screen = (x: number) => ({ id: 'e', type: 'screen', x, y: 220, params: { height: 160 } })
const polarizer = (angle: number, x: number, transmittance = 1) =>
  ({ id: `p${x}`, type: 'polarizer', x, y: 220, params: { angle, transmittance } })

const relative = (got: number, want: number) => Math.abs(got - want) / Math.abs(want)

describe('Fentes de Young : i = λD/d', () => {
  const cases: [number, number, number, number][] = []
  for (const wl of [420, 550, 632, 700]) for (const D of [150, 260, 600, 1000]) {
    for (const [d, a] of [[0.2, 0.04], [0.5, 0.1], [0.8, 0.1], [0.3, 0.1]]) cases.push([wl, D, d, a])
  }
  it.each(cases)('λ=%d nm, D=%d mm, d=%d mm, a=%d mm : écart < 2 %%', (wl, D, d, a) => {
    const r = propagateField([source({ wavelength: wl }), slits(d, a), screen(280 + D)])
    expect(relative(r.waveResults.interfrange!, (wl * 1e-6 * D) / d)).toBeLessThan(0.02)
  })

  it('suit le profil sinc²·cos² en champ lointain', () => {
    const [D, d, a] = [1000, 0.3, 0.05]
    const profile = propagateField([source(), slits(d, a), screen(280 + D)]).waveResults.youngProfile!
    const lD = 632e-6 * D
    const worst = Math.max(...profile.map(({ y, I }) => {
      const b = (Math.PI * a * y) / lD
      return Math.abs(I - (b === 0 ? 1 : (Math.sin(b) / b) ** 2) * Math.cos((Math.PI * d * y) / lD) ** 2)
    }))
    expect(worst).toBeLessThan(0.05)
  })

  it('ne montre qu\'un seul lobe central, sans réplique', () => {
    const profile = propagateField([source(), slits(0.5, 0.1), screen(540)]).waveResults.youngProfile!
    const edge = profile.filter((p) => Math.abs(p.y) > 1.7)
    expect(edge.length).toBeGreaterThan(0)
    expect(Math.max(...edge.map((p) => p.I))).toBeLessThan(0.1)
  })

  it('ne change pas quand on déplace la source le long de l\'axe', () => {
    const at = (x: number) => propagateField([source({}, x), slits(0.5, 0.1), screen(580)]).waveResults.interfrange!
    expect(relative(at(0), at(200))).toBeLessThan(0.02)
  })
})

describe('Lentille : le faisceau parallèle converge au foyer', () => {
  it('concentre la lumière dans une tache proche de λf/D', () => {
    const lens = { id: 'l', type: 'lens', x: 100, y: 220, params: { focalLength: 100, diameter: 40 } }
    const width = (x: number) => {
      const p = propagateField([source({}, 0), lens, polarizer(0, 110), screen(x)]).waveResults.youngProfile!
      const max = Math.max(...p.map((q) => q.I))
      return p.filter((q) => q.I > max / 2).length
    }
    expect(width(200)).toBeLessThan(width(150) / 10)
  })
})

describe('Loi de Malus : I = I₀·cos²(θ)', () => {
  it.each([0, 15, 30, 45, 60, 75, 90, 120, 180])('θ = %d°', (theta) => {
    const w = propagateField([source({ polarization: 'none' }), polarizer(0, 200), polarizer(theta, 300), screen(500)]).waveResults
    expect(w.malusFinal!).toBeCloseTo(Math.cos((theta * Math.PI) / 180) ** 2, 10)
    expect(w.transmission!).toBeCloseTo(0.5 * w.malusFinal!, 10)
  })
  it('un troisième polariseur à 45° rétablit de la lumière entre deux polariseurs croisés', () => {
    const w = propagateField([source({ polarization: 'none' }), polarizer(0, 200), polarizer(45, 250), polarizer(90, 300), screen(500)]).waveResults
    expect(w.malusFinal!).toBeCloseTo(0.25, 10)
  })
  it('éteint l\'écran quand les polariseurs sont croisés', () => {
    const p = propagateField([source(), polarizer(0, 200), polarizer(90, 300), screen(500)]).waveResults.youngProfile!
    expect(Math.max(...p.map((q) => q.I))).toBeLessThan(1e-9)
  })
})

describe('Réseau : d·sin(θ) = m·λ', () => {
  it('donne 19,3° pour l\'ordre 1 à 550 nm et 600 traits/mm', () => {
    const g = { id: 'g', type: 'grating', x: 300, y: 220, params: { spacing: 600, maxOrder: 3 } }
    const w = propagateField([source({ wavelength: 550 }), g, screen(500)]).waveResults
    expect(w.gratingMaxima!.find((m) => m.order === 1)!.angle).toBeCloseTo(19.27, 1)
    expect(w.youngProfile).toBeUndefined()
  })
})

describe('Obstacle', () => {
  it('coupe la lumière quand il est sur l\'axe', () => {
    const b = { id: 'b', type: 'blocker', x: 200, y: 220, params: { height: 60 } }
    const p = propagateField([source(), b, screen(500)]).waveResults.youngProfile!
    expect(Math.max(...p.map((q) => q.I))).toBe(0)
  })
})
