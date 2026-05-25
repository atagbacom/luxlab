import { create }          from 'zustand'
import { savePreferences } from '../core/persistence'

let prefTimer = null
function debouncedSavePrefs(state) {
  clearTimeout(prefTimer)
  prefTimer = setTimeout(() => {
    savePreferences({
      fidelity:         state.fidelity,
      sidebarOpen:      state.sidebarOpen,
      propsPanelOpen:   state.propsPanelOpen,
      resultsPanelOpen: state.resultsPanelOpen,
    })
  }, 500)
}

export const useAppStore = create((set, get) => ({

  sidebarOpen:      true,
  propsPanelOpen:   true,
  resultsPanelOpen: true,
  focusMode:        false,

  toggleSidebar: () => set(s => {
    const next = { sidebarOpen: !s.sidebarOpen }
    debouncedSavePrefs({ ...s, ...next })
    return next
  }),
  togglePropsPanel: () => set(s => {
    const next = { propsPanelOpen: !s.propsPanelOpen }
    debouncedSavePrefs({ ...s, ...next })
    return next
  }),
  toggleResultsPanel: () => set(s => {
    const next = { resultsPanelOpen: !s.resultsPanelOpen }
    debouncedSavePrefs({ ...s, ...next })
    return next
  }),
  toggleFocusMode: () => set(s => ({ focusMode: !s.focusMode })),

  zoom:    { x: 1.0, y: 1.0 },
  pan:  { x: 0, y: 0 },

  setZoom: (z) => set(s => ({
    zoom: {
      x: Math.min(Math.max(typeof z === 'number' ? z : z.x, 0.15), 5.0),
      y: Math.min(Math.max(typeof z === 'number' ? z : z.y, 0.15), 5.0),
    }
  })),
  setZoomX: (x) => set(s => ({ zoom: { ...s.zoom, x: Math.min(Math.max(x,0.15),5.0) }})),
  setZoomY: (y) => set(s => ({ zoom: { ...s.zoom, y: Math.min(Math.max(y,0.15),5.0) }})),
  setPan:  (p) => set({ pan: p }),

  selectedId:       null,
  setSelected:      (id) => set({ selectedId: id }),

  fidelity: 'standard',
  setFidelity: (f) => set(s => {
    const next = { fidelity: f }
    debouncedSavePrefs({ ...s, ...next })
    return next
  }),
    // Échelle physique : 1 unité = 1mm dans l'espace monde à zoom=1
  // À zoom=1, 1 pixel canvas = 1mm
  scale: 1.0,           // mm/px (modifiable dans Settings)
  setScale: (s) => set({ scale: Math.max(0.1, Math.min(10, s)) }),

  collabOpen:   false,
  toggleCollab: () => set(s => ({ collabOpen: !s.collabOpen })),

  // Paramètres de rendu (désactivables)
renderSettings: {
  hdr:          false,   // HDR + bloom (coûteux)
  bloom:        false,
  bloomStrength: 0.6,
  cie:          true,    // Conversion CIE (recommandé)
  glow:         true,    // Glow simple sur les rayons
  glowBlur:     4,
},
setRenderSettings: (patch) => set(s => ({
  renderSettings: { ...s.renderSettings, ...patch }
})),
}))