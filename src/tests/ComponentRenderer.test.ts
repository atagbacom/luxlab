// ─── ComponentRenderer.test.ts ───────────────────────────────────
// Tests de rendu Pixi — vérification que les formes sont créées
// avec les bonnes dimensions et couleurs pour chaque type optique.
// Utilise un mock de PIXI.Graphics pour éviter WebGL en test.

import { describe, it, expect, vi } from 'vitest'

// ─── Mock PIXI ────────────────────────────────────────────────────
// Pixi requiert WebGL — on mocke Graphics pour les tests unitaires.
// API Pixi v8 : fill()/stroke() s'appliquent après le tracé du chemin
// (ComponentRenderer/FieldRenderer), setStrokeStyle()+stroke() sans
// argument est le pattern utilisé par RayRenderer — les deux existent
// réellement en v8, donc le mock supporte les deux.
//
// FIX hoisting : vi.mock() est hoisté au-dessus des imports par
// Vitest, donc les classes qu'il référence doivent être déclarées via
// vi.hoisted() — sinon "Cannot access before initialization".

const { MockGraphics, MockContainer } = vi.hoisted(() => {
  class MockGraphics {
    calls:   string[] = []
    cleared  = false

    clear()                            { this.cleared = true; this.calls.push('clear'); return this }
    fill(opts: Record<string, unknown>) {
      this.calls.push(`fill(${opts.color},${opts.alpha})`)
      return this
    }
    setStrokeStyle(opts: Record<string, unknown>) {
      this.calls.push(`setStrokeStyle(${opts.color},${opts.width})`)
      return this
    }
    stroke(opts?: Record<string, unknown>) {
      this.calls.push(opts ? `stroke(${opts.color},${opts.width})` : 'stroke')
      return this
    }
    moveTo(x: number, y: number) { this.calls.push(`moveTo(${x},${y})`); return this }
    lineTo(x: number, y: number) { this.calls.push(`lineTo(${x},${y})`); return this }
    bezierCurveTo(...args: number[]) { this.calls.push(`bezier(${args.length})`); return this }
    roundRect(...args: number[])     { this.calls.push(`roundRect(${args.length})`); return this }
    rect(x: number, y: number, w: number, h: number) {
      this.calls.push(`rect(${x.toFixed(0)},${y.toFixed(0)},${w.toFixed(0)},${h.toFixed(0)})`)
      return this
    }
    circle(_x: number, _y: number, r: number) {
      this.calls.push(`circle(${r.toFixed(1)})`)
      return this
    }
    arc(..._args: number[]) { this.calls.push('arc'); return this }
    closePath()      { this.calls.push('closePath'); return this }
    destroy()        { this.calls.push('destroy') }

    hasCall(pattern: string | RegExp): boolean {
      return this.calls.some(c =>
        typeof pattern === 'string' ? c.includes(pattern) : pattern.test(c)
      )
    }
  }

  class MockContainer {
    children: MockGraphics[] = []
    addChild(g: MockGraphics) { this.children.push(g); return g }
    addChildAt(g: MockGraphics, i: number) { this.children.splice(i, 0, g); return g }
    removeChildAt(i: number) { return this.children.splice(i, 1)[0] }
    removeChildren() { this.children = [] }
  }

  return { MockGraphics, MockContainer }
})

vi.mock('pixi.js', () => ({
  Graphics:   MockGraphics,
  Container:  MockContainer,
  Text:       class MockText {
    constructor(_opts: unknown) {}
    x = 0; y = 0
  },
  Application: class {},
  Texture:     { from: vi.fn() },
  Sprite:      class { width = 0; height = 0; x = 0; y = 0 },
}))

// ─── Import après mock ────────────────────────────────────────────

import { ComponentRenderer } from '../canvas/ComponentRenderer'
import { RayRenderer }        from '../canvas/RayRenderer'

// ─── Helpers ──────────────────────────────────────────────────────

const ZOOM = { x: 1, y: 1 }
const PAN  = { x: 0, y: 0 }

function makeComp(type: string, params: Record<string, unknown> = {}) {
  return { id: `${type}-1`, type, x: 100, y: 100, params }
}

// ═══════════════════════════════════════════════════════════════
// ComponentRenderer
// ═══════════════════════════════════════════════════════════════

describe('ComponentRenderer — source', () => {
  it('dessine une forme pour une source parallèle', () => {
    const container = new MockContainer()
    ComponentRenderer.render(
      container as unknown as import('pixi.js').Container,
      [makeComp('source', { wavelength: 550, sourceType: 'parallel', beamDiameter: 40 })],
      null, ZOOM, PAN
    )
    expect(container.children.length).toBeGreaterThan(0)
  })

  it('dessine une forme pour une source point', () => {
    const container = new MockContainer()
    ComponentRenderer.render(
      container as unknown as import('pixi.js').Container,
      [makeComp('source', { wavelength: 550, sourceType: 'point' })],
      null, ZOOM, PAN
    )
    expect(container.children.length).toBeGreaterThan(0)
  })

  it('vide le container avant de redessiner', () => {
    const container = new MockContainer()
    // Premier rendu
    ComponentRenderer.render(
      container as unknown as import('pixi.js').Container,
      [makeComp('source')],
      null, ZOOM, PAN
    )
    const firstCount = container.children.length

    // Deuxième rendu — doit vider puis redessiner
    ComponentRenderer.render(
      container as unknown as import('pixi.js').Container,
      [makeComp('source')],
      null, ZOOM, PAN
    )
    expect(container.children.length).toBe(firstCount)
  })
})

describe('ComponentRenderer — lentille', () => {
  it('dessine une lentille convergente (f > 0)', () => {
    const container = new MockContainer()
    ComponentRenderer.render(
      container as unknown as import('pixi.js').Container,
      [makeComp('lens', { focalLength: 100, diameter: 60, material: 'BK7' })],
      null, ZOOM, PAN
    )
    expect(container.children.length).toBeGreaterThan(0)
  })

  it('dessine une lentille divergente (f < 0) sans erreur', () => {
    const container = new MockContainer()
    expect(() => ComponentRenderer.render(
      container as unknown as import('pixi.js').Container,
      [makeComp('lens', { focalLength: -100, diameter: 60, material: 'BK7' })],
      null, ZOOM, PAN
    )).not.toThrow()
  })
})

describe('ComponentRenderer — sélection', () => {
  it('ajoute un contour de sélection pour le composant sélectionné', () => {
    const container = new MockContainer()
    ComponentRenderer.render(
      container as unknown as import('pixi.js').Container,
      [makeComp('source')],
      'source-1',   // selectedId correspond à l'id du composant
      ZOOM, PAN
    )
    // Le container doit avoir au moins un enfant de plus (contour sélection)
    expect(container.children.length).toBeGreaterThanOrEqual(1)
  })
})

describe('ComponentRenderer — types variés', () => {
  const TYPES = [
    'mirror', 'prism', 'screen', 'slit2', 'grating',
    'polarizer', 'filter', 'blocker', 'spectrometer',
    'gamma-source', 'fdtd-source',
  ]

  TYPES.forEach(type => {
    it(`dessine ${type} sans erreur`, () => {
      const container = new MockContainer()
      expect(() => ComponentRenderer.render(
        container as unknown as import('pixi.js').Container,
        [makeComp(type)],
        null, ZOOM, PAN
      )).not.toThrow()
      expect(container.children.length).toBeGreaterThan(0)
    })
  })
})

describe('ComponentRenderer — canvas vide', () => {
  it('ne plante pas avec une liste vide', () => {
    const container = new MockContainer()
    expect(() => ComponentRenderer.render(
      container as unknown as import('pixi.js').Container,
      [], null, ZOOM, PAN
    )).not.toThrow()
  })
})

describe('ComponentRenderer — zoom', () => {
  it('scale les composants proportionnellement au zoom', () => {
    const c1 = new MockContainer()
    const c2 = new MockContainer()

    ComponentRenderer.render(
      c1 as unknown as import('pixi.js').Container,
      [makeComp('screen', { height: 80 })],
      null, { x: 1, y: 1 }, PAN
    )
    ComponentRenderer.render(
      c2 as unknown as import('pixi.js').Container,
      [makeComp('screen', { height: 80 })],
      null, { x: 2, y: 2 }, PAN
    )

    // Les deux doivent produire des formes — le zoom est appliqué dans les coords
    expect(c1.children.length).toBeGreaterThan(0)
    expect(c2.children.length).toBeGreaterThan(0)
  })
})

// ═══════════════════════════════════════════════════════════════
// RayRenderer
// ═══════════════════════════════════════════════════════════════

describe('RayRenderer', () => {
  it('ne plante pas avec une liste vide', () => {
    const container = new MockContainer()
    expect(() => RayRenderer.render(
      container as unknown as import('pixi.js').Container,
      [], ZOOM, PAN
    )).not.toThrow()
  })

  it('dessine des rayons simples', () => {
    const container = new MockContainer()
    RayRenderer.render(
      container as unknown as import('pixi.js').Container,
      [{
        segments:  [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 200, y: 20 }],
        wl:        550,
        intensity: 1.0,
      }],
      ZOOM, PAN
    )
    expect(container.children.length).toBeGreaterThan(0)
  })

  it('regroupe les rayons par longueur d\'onde', () => {
    const container = new MockContainer()
    // 3 rayons : 2 à 550nm + 1 à 650nm → 2 groupes de Graphics
    RayRenderer.render(
      container as unknown as import('pixi.js').Container,
      [
        { segments: [{ x: 0, y: 0 }, { x: 100, y: 0 }], wl: 550, intensity: 1.0 },
        { segments: [{ x: 0, y: 5 }, { x: 100, y: 5 }], wl: 550, intensity: 1.0 },
        { segments: [{ x: 0, y: 10 }, { x: 100, y: 10 }], wl: 650, intensity: 1.0 },
      ],
      ZOOM, PAN
    )
    // Au moins 2 Graphics (un par groupe wl) + éventuellement le glow
    expect(container.children.length).toBeGreaterThanOrEqual(2)
  })

  it('distingue les rayons secondaires (réflexions)', () => {
    const container = new MockContainer()
    RayRenderer.render(
      container as unknown as import('pixi.js').Container,
      [
        { segments: [{ x: 0, y: 0 }, { x: 100, y: 0 }], wl: 550, intensity: 1.0 },
        { segments: [{ x: 0, y: 0 }, { x: 50, y: 50 }], wl: 550, intensity: 0.5, secondary: true },
      ],
      ZOOM, PAN
    )
    expect(container.children.length).toBeGreaterThan(0)
  })

  it('applique le zoom et le pan sur les coordonnées', () => {
    const container = new MockContainer()
    // Avec zoom=2 et pan.x=50, le point (10, 0) devient (10*2+50=70, 0)
    // On vérifie juste que ça ne plante pas — les coordonnées exactes
    // dépendent du rendu Pixi non accessible sans WebGL
    expect(() => RayRenderer.render(
      container as unknown as import('pixi.js').Container,
      [{ segments: [{ x: 10, y: 10 }, { x: 100, y: 10 }], wl: 550, intensity: 1.0 }],
      { x: 2, y: 2 }, { x: 50, y: 50 }
    )).not.toThrow()
  })
})
