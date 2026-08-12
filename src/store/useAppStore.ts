import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { UserLevel, AppPreferences, PhysicsDomain } from '../types'

interface AppStore extends AppPreferences {
    // Actions niveau
    setLevel: (level: UserLevel) => void
    scale: number
    setScale: (s: number) => void

    // Couplage physique — désactiver un domaine pour isoler un
    // phénomène (ex. garder la géométrie sans l'interférence des
    // fentes) ou alléger le calcul. Couplé par défaut = physique
    // correcte ; jamais l'inverse par défaut.
    toggleDomain: (domain: PhysicsDomain) => void

    // Thème — palette v1 reprise pour le clair, sombre par défaut.
    toggleTheme: () => void
    // Actions onboarding
    completeTour: () => void
    completeWelcome: () => void
    resetOnboarding: () => void

    // Actions panneaux
    toggleSidebar: () => void
    togglePropsPanel: () => void
    toggleResultsPanel: () => void

    // Zoom / pan canvas
    zoom: { x: number; y: number }
    pan: { x: number; y: number }
    setZoom: (z: number | { x: number; y: number }) => void
    setPan: (p: { x: number; y: number }) => void

    // Sélection
    selectedId: string | null
    setSelected: (id: string | null) => void

    // WASM status — fix v1 : l'utilisateur sait ce qui tourne
    wasmStatus: 'loading' | 'ready' | 'fallback' | 'error'
    wasmVersion: string
    setWasmStatus: (s: 'loading' | 'ready' | 'fallback' | 'error', version?: string) => void
}

const DEFAULTS: AppPreferences = {
    level: 'beginner',
    tourCompleted: false,
    welcomeSeen: false,
    sidebarOpen: true,
    propsPanelOpen: true,
    resultsPanelOpen: true,
    activeDomains: {
        geo: true, wave: true, nuclear: true,
        quantum: true, spectro: true, em: true,
    },
    theme: 'dark',
}

export const useAppStore = create<AppStore>()(
    persist(
        (set) => ({
            ...DEFAULTS,

            // Niveau
            setLevel: (level) => set({ level }),

            // Couplage physique
            toggleDomain: (domain) => set((s) => ({
                activeDomains: { ...s.activeDomains, [domain]: !s.activeDomains[domain] },
            })),

            // Thème
            toggleTheme: () => set((s) => ({ theme: s.theme === 'dark' ? 'light' : 'dark' })),

            scale: 1.0,
            setScale: (s) => set({ scale: s }),
            // Onboarding
            completeTour: () => set({ tourCompleted: true }),
            completeWelcome: () => set({ welcomeSeen: true }),
            resetOnboarding: () => set({ tourCompleted: false, welcomeSeen: false }),

            // Panneaux
            toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
            togglePropsPanel: () => set((s) => ({ propsPanelOpen: !s.propsPanelOpen })),
            toggleResultsPanel: () => set((s) => ({ resultsPanelOpen: !s.resultsPanelOpen })),

            // Canvas
            zoom: { x: 1, y: 1 },
            pan: { x: 0, y: 0 },
            // Un nombre = zoom combiné (x et y ensemble, cas le plus courant :
            // molette, boutons +/-). Un {x,y} = zoom horizontal/vertical
            // indépendant (v1 l'avait, v2 l'écrasait en un seul axe en
            // prenant Math.min(z.x, z.y) pour les deux — aucun moyen
            // d'étirer un seul axe n'était donc jamais réellement atteignable).
            setZoom: (z) => set(() => {
                const clamp = (v: number) => Math.min(Math.max(v, 0.15), 5.0)
                if (typeof z === 'number') {
                    const clamped = clamp(z)
                    return { zoom: { x: clamped, y: clamped } }
                }
                return { zoom: { x: clamp(z.x), y: clamp(z.y) } }
            }),
            setPan: (p) => set({ pan: p }),

            // Sélection
            selectedId: null,
            setSelected: (id) => set({ selectedId: id }),

            // WASM
            wasmStatus: 'loading',
            wasmVersion: '',
            setWasmStatus: (wasmStatus, wasmVersion = '') =>
                set({ wasmStatus, wasmVersion }),
        }),
        {
            name: 'luxlab:app-prefs',
            partialize: (s) => ({
                level: s.level,
                tourCompleted: s.tourCompleted,
                welcomeSeen: s.welcomeSeen,
                sidebarOpen: s.sidebarOpen,
                propsPanelOpen: s.propsPanelOpen,
                resultsPanelOpen: s.resultsPanelOpen,
                activeDomains: s.activeDomains,
                theme: s.theme,
            }),
        }
    )
)
