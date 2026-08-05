import { describe, it, expect, beforeEach } from 'vitest'
import { useMeasureStore } from '../canvas/useMeasureStore'

// ─── Reset du store entre chaque test ─────────────────────────────
beforeEach(() => {
  useMeasureStore.getState().clearAll()
  useMeasureStore.setState({ active: false, mode: 'distance', scale: 1.0 })
})

describe('useMeasureStore — distance', () => {
  it('crée une mesure après deux points', () => {
    const store = useMeasureStore.getState()
    store.setScale(1.0)
    store.addPoint({ x: 0, y: 0 })
    store.addPoint({ x: 3, y: 4 })   // distance = 5px

    const { measurements } = useMeasureStore.getState()
    expect(measurements).toHaveLength(1)
    expect(measurements[0].type).toBe('distance')
    expect(measurements[0].valuePx).toBeCloseTo(5, 4)
  })

  it('convertit correctement px → mm avec scale = 0.5 mm/px', () => {
    const store = useMeasureStore.getState()
    store.setScale(0.5)
    store.addPoint({ x: 0, y: 0 })
    store.addPoint({ x: 10, y: 0 })   // 10px × 0.5 = 5mm

    const { measurements } = useMeasureStore.getState()
    expect(measurements[0].valueMm).toBeCloseTo(5.0, 5)
  })

  it('recalcule valueMm quand le scale change', () => {
    const store = useMeasureStore.getState()
    store.setScale(1.0)
    store.addPoint({ x: 0, y: 0 })
    store.addPoint({ x: 10, y: 0 })   // 10px × 1.0 = 10mm

    expect(useMeasureStore.getState().measurements[0].valueMm).toBeCloseTo(10.0)

    useMeasureStore.getState().setScale(2.0)   // 10px × 2.0 = 20mm
    expect(useMeasureStore.getState().measurements[0].valueMm).toBeCloseTo(20.0)
  })

  it('nettoie les points pending après une mesure complète', () => {
    const store = useMeasureStore.getState()
    store.addPoint({ x: 0, y: 0 })
    store.addPoint({ x: 5, y: 5 })

    expect(useMeasureStore.getState().pendingPoints).toHaveLength(0)
  })

  it('annule les points pending avec cancelPending', () => {
    const store = useMeasureStore.getState()
    store.addPoint({ x: 0, y: 0 })
    expect(useMeasureStore.getState().pendingPoints).toHaveLength(1)

    store.cancelPending()
    expect(useMeasureStore.getState().pendingPoints).toHaveLength(0)
  })

  it('peut supprimer une mesure par id', () => {
    const store = useMeasureStore.getState()
    store.addPoint({ x: 0, y: 0 })
    store.addPoint({ x: 5, y: 0 })

    const id = useMeasureStore.getState().measurements[0].id
    useMeasureStore.getState().removeMeasurement(id)

    expect(useMeasureStore.getState().measurements).toHaveLength(0)
  })

  it('peut ajouter un label à une mesure', () => {
    const store = useMeasureStore.getState()
    store.addPoint({ x: 0, y: 0 })
    store.addPoint({ x: 5, y: 0 })

    const id = useMeasureStore.getState().measurements[0].id
    useMeasureStore.getState().setLabel(id, 'Interfrange')

    expect(useMeasureStore.getState().measurements[0].label).toBe('Interfrange')
  })
})

describe('useMeasureStore — angle', () => {
  beforeEach(() => {
    useMeasureStore.setState({ mode: 'angle' })
  })

  it('crée une mesure d\'angle après trois points', () => {
    const store = useMeasureStore.getState()
    // Triangle rectangle : p1=(1,0), sommet=(0,0), p2=(0,1) → angle 90°
    store.addPoint({ x: 1, y: 0 })    // p1
    store.addPoint({ x: 0, y: 0 })    // sommet
    store.addPoint({ x: 0, y: 1 })    // p2

    const { measurements } = useMeasureStore.getState()
    expect(measurements).toHaveLength(1)
    expect(measurements[0].type).toBe('angle')
    expect(measurements[0].valueDeg).toBeCloseTo(90, 1)
  })

  it('mesure un angle de 45°', () => {
    const store = useMeasureStore.getState()
    // p1=(1,0), sommet=(0,0), p2=(1,1) → angle 45°
    store.addPoint({ x: 1, y: 0 })
    store.addPoint({ x: 0, y: 0 })
    store.addPoint({ x: 1, y: 1 })

    const { measurements } = useMeasureStore.getState()
    expect(measurements[0].valueDeg).toBeCloseTo(45, 1)
  })

  it('n\'accumule pas 3 points en mode distance', () => {
    useMeasureStore.setState({ mode: 'distance' })
    const store = useMeasureStore.getState()

    store.addPoint({ x: 0, y: 0 })
    store.addPoint({ x: 5, y: 0 })    // mesure créée ici

    // Le 3e point commence une nouvelle mesure
    store.addPoint({ x: 1, y: 1 })
    expect(useMeasureStore.getState().pendingPoints).toHaveLength(1)
    expect(useMeasureStore.getState().measurements).toHaveLength(1)
  })
})

describe('useMeasureStore — clearAll', () => {
  it('efface toutes les mesures et les points pending', () => {
    const store = useMeasureStore.getState()
    store.addPoint({ x: 0, y: 0 })
    store.addPoint({ x: 10, y: 0 })
    store.addPoint({ x: 5, y: 0 })   // point pending

    store.clearAll()
    expect(useMeasureStore.getState().measurements).toHaveLength(0)
    expect(useMeasureStore.getState().pendingPoints).toHaveLength(0)
  })
})
