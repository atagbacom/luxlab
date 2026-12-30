import { create } from 'zustand'
import type { Measurement, MeasurePoint } from '../types'

// ─── Génère un id court unique ────────────────────────────────────
const genId = () => `m-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`

interface MeasureStore {
    // Mode actif — détermine si les clics canvas posent des points de mesure
    active: boolean
    mode: 'distance' | 'angle'
    pendingPoints: MeasurePoint[]    // points en cours de pose (avant validation)

    // Mesures complétées
    measurements: Measurement[]

    // Scale physique mm/px — vient de useAppStore mais dupliqué ici
    // pour permettre un recalcul immédiat sans dépendance circulaire
    scale: number

    // Actions
    toggleActive: () => void
    setMode: (mode: 'distance' | 'angle') => void
    addPoint: (point: MeasurePoint) => void
    cancelPending: () => void
    removeMeasurement: (id: string) => void
    clearAll: () => void
    setLabel: (id: string, label: string) => void
    setScale: (scale: number) => void
}

// ─── Calculs géométriques ──────────────────────────────────────────

function distancePx(p1: MeasurePoint, p2: MeasurePoint): number {
    const dx = p2.x - p1.x
    const dy = p2.y - p1.y
    return Math.sqrt(dx * dx + dy * dy)
}

function anglePx(p1: MeasurePoint, vertex: MeasurePoint, p2: MeasurePoint): number {
    const v1x = p1.x - vertex.x
    const v1y = p1.y - vertex.y
    const v2x = p2.x - vertex.x
    const v2y = p2.y - vertex.y

    const dot = v1x * v2x + v1y * v2y
    const mag1 = Math.sqrt(v1x * v1x + v1y * v1y)
    const mag2 = Math.sqrt(v2x * v2x + v2y * v2y)

    if (mag1 === 0 || mag2 === 0) return 0

    const cosAngle = Math.max(-1, Math.min(1, dot / (mag1 * mag2)))
    return Math.acos(cosAngle) * (180 / Math.PI)
}

// ─── Store ──────────────────────────────────────────────────────────

export const useMeasureStore = create<MeasureStore>((set, get) => ({
    active: false,
    mode: 'distance',
    pendingPoints: [],
    measurements: [],
    scale: 1.0,   // mm/px par défaut — synchronisé depuis useAppStore

    toggleActive: () => set((s) => ({
        active: !s.active,
        pendingPoints: [],   // reset les points en cours quand on désactive
    })),

    setMode: (mode) => set({ mode, pendingPoints: [] }),

    addPoint: (point) => {
        const { mode, pendingPoints, scale } = get()
        const needed = mode === 'distance' ? 2 : 3
        const next = [...pendingPoints, point]

        if (next.length < needed) {
            set({ pendingPoints: next })
            return
        }

        // Mesure complète — créer l'objet Measurement
        if (mode === 'distance') {
            const [p1, p2] = next
            const valuePx = distancePx(p1, p2)
            const measurement: Measurement = {
                id: genId(),
                type: 'distance',
                points: next,
                valuePx,
                valueMm: valuePx * scale,
                createdAt: Date.now(),
            }
            set((s) => ({
                measurements: [...s.measurements, measurement],
                pendingPoints: [],
            }))
        } else {
            // angle : p1, vertex (milieu), p2
            const [p1, vertex, p2] = next
            const valueDeg = anglePx(p1, vertex, p2)
            const measurement: Measurement = {
                id: genId(),
                type: 'angle',
                points: next,
                valuePx: 0,
                valueMm: 0,
                valueDeg,
                createdAt: Date.now(),
            }
            set((s) => ({
                measurements: [...s.measurements, measurement],
                pendingPoints: [],
            }))
        }
    },

    cancelPending: () => set({ pendingPoints: [] }),

    removeMeasurement: (id) => set((s) => ({
        measurements: s.measurements.filter((m) => m.id !== id),
    })),

    clearAll: () => set({ measurements: [], pendingPoints: [] }),

    setLabel: (id, label) => set((s) => ({
        measurements: s.measurements.map((m) =>
            m.id === id ? { ...m, label } : m
        ),
    })),

    setScale: (scale) => set((s) => ({
        scale,
        // Recalculer toutes les mesures de distance existantes avec le nouveau scale
        measurements: s.measurements.map((m) =>
            m.type === 'distance' ? { ...m, valueMm: m.valuePx * scale } : m
        ),
    })),
}))
