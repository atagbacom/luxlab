import { create } from 'zustand'
import type { CoupledSimResult } from '../engine/types'

// ─── Types ───────────────────────────────────────────────────────

export interface SimComponent {
  id:     string
  type:   string
  x:      number
  y:      number
  params: Record<string, unknown>
}

interface SimStore {
  // Composants sur le canvas
  components:  SimComponent[]
  addComponent:(c: Omit<SimComponent, 'id'>) => string
  updateComponent: (id: string, patch: Partial<SimComponent>) => void
  removeComponent: (id: string) => void
  clearComponents: () => void
  // Remplace tout le canvas — chargement d'un fichier .lux ou d'une
  // session sauvegardée (les composants ont déjà leur id, contrairement
  // à addComponent qui en génère un nouveau à chaque appel).
  loadComponents: (components: SimComponent[]) => void
  // Modifie le montage en gardant sélection et résultats affichés.
  editComponents: (components: SimComponent[]) => void

  // Sélection
  selectedId:  string | null
  setSelected: (id: string | null) => void

  // État simulation
  isRunning:   boolean
  toggleSim:   () => void
  setSim:      (v: boolean) => void

  // Fidélité
  fidelity:    'fast' | 'standard' | 'precise' | 'max'
  setFidelity: (f: 'fast' | 'standard' | 'precise' | 'max') => void

  // Résultats
  results:     CoupledSimResult | null
  setResults:  (r: CoupledSimResult) => void
  clearResults:() => void

  // Nom du projet
  projectName:  string
  setProjectName:(name: string) => void

  // Élément <canvas> réel — exposé pour l'export (PNG/PDF ont besoin
  // d'une capture d'écran), pas seulement pour PixiCanvas en interne.
  canvasEl:    HTMLCanvasElement | null
  setCanvasEl: (el: HTMLCanvasElement | null) => void
}

// ─── ID generator ─────────────────────────────────────────────────

let _counter = 0
function genId(type: string): string {
  return `${type}-${++_counter}-${Date.now().toString(36)}`
}

// ─── Store ──────────────────────────────────────────────────────────

export const useSimStore = create<SimStore>((set) => ({
  components:  [],
  selectedId:  null,
  isRunning:   false,
  fidelity:    'standard',
  results:     null,
  projectName: 'Simulation sans titre',
  canvasEl:    null,

  // ── Composants ──────────────────────────────────────────────────

  addComponent: (c) => {
    const id = genId(c.type)
    set(s => ({ components: [...s.components, { ...c, id }] }))
    return id
  },

  updateComponent: (id, patch) => {
    set(s => ({
      components: s.components.map(c =>
        c.id === id ? { ...c, ...patch,
          params: patch.params ? { ...c.params, ...patch.params } : c.params
        } : c
      ),
    }))
  },

  removeComponent: (id) => {
    set(s => ({
      components: s.components.filter(c => c.id !== id),
      selectedId: s.selectedId === id ? null : s.selectedId,
    }))
  },

  clearComponents: () => set({ components: [], selectedId: null, results: null, isRunning: false }),

  editComponents: (components) => set({ components }),

  loadComponents: (components) => set({ components, selectedId: null, results: null }),

  // ── Sélection ────────────────────────────────────────────────────

  setSelected: (id) => set({ selectedId: id }),

  // ── Simulation ───────────────────────────────────────────────────

  // Lumière éteinte : ni rayons, ni franges, ni valeurs à relever.
  toggleSim: () => set(s => ({ isRunning: !s.isRunning, results: null })),
  setSim:    (v) => set(s => ({ isRunning: v, results: v ? s.results : null })),

  setFidelity: (f) => set({ fidelity: f }),

  // ── Résultats ────────────────────────────────────────────────────

  // Un calcul encore en route à l'extinction ne doit pas rallumer le banc.
  setResults:   (r) => set(s => (s.isRunning ? { results: r } : s)),
  clearResults: ()  => set({ results: null }),

  // ── Projet ───────────────────────────────────────────────────────

  setProjectName: (name) => set({ projectName: name }),

  // ── Canvas ───────────────────────────────────────────────────────

  setCanvasEl: (el) => set({ canvasEl: el }),
}))
