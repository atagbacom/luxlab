import { useEffect, useMemo, useState } from 'react'
import type { ComponentDef, ExperienceDef, TemplateDef } from '../../types'
import { OFFICIAL_TEMPLATES, OFFICIAL_TPS, useLibrary } from '../../catalog/useLibrary'
import { toExperience, toTemplate } from '../../catalog/pack'

// ─── Registry singleton (côté JS) ────────────────────────────────
// Charge tous les plugins officiels au démarrage et expose
// la liste des composants disponibles avec leurs métadonnées.
//
// FIX pont cassé : ce hook attendait un mod.default.register(api),
// une méthode que LuxPlugin n'a jamais eue — les plugins étaient
// donc importés (leur code s'exécutait) mais leur résultat était
// systématiquement jeté, et BUILTIN_COMPONENTS ci-dessous servait
// de source unique en pratique, malgré son propre commentaire disant
// être un simple filet de secours. On lit maintenant directement les
// getters de l'instance LuxPlugin (.components, .experiences) — pas
// de méthode register() à maintenir des deux côtés.

interface LuxPluginInstance {
    components?: ComponentDef[]
    experiences?: ExperienceDef[]
    templates?: TemplateDef[]
}

type PluginModule = {
    default?: LuxPluginInstance
}

// ─── Composants intégrés (fallback sans plugins) ──────────────────
// Si les plugins ne se chargent pas, ces définitions minimales
// permettent quand même de démarrer l'application.

const BUILTIN_COMPONENTS: ComponentDef[] = [
    {
        type: 'source', label: 'Source lumineuse', icon: 'source',
        category: 'Sources', level: 'beginner',
        pluginId: '@luxlab/geo-optics', moduleId: 'geo',
        defaultParams: { wavelength: 550, intensity: 1.0, sourceType: 'parallel', beamDiameter: 40 },
        paramsDef: [
            { key: 'wavelength', label: 'Longueur d\'onde (nm)', type: 'range', min: 380, max: 780, step: 1 },
            { key: 'intensity', label: 'Intensité (u.a.)', type: 'range', min: 0.1, max: 2.0, step: 0.1 },
            {
                key: 'sourceType', label: 'Type de source', type: 'select',
                options: ['parallel', 'point', 'gaussian', 'extended']
            },
            { key: 'beamDiameter', label: 'Diamètre faisceau (px)', type: 'range', min: 5, max: 120, step: 5 },
        ],
    },
    {
        type: 'lens', label: 'Lentille mince', icon: 'lens',
        category: 'Éléments optiques', level: 'beginner',
        pluginId: '@luxlab/geo-optics', moduleId: 'geo',
        defaultParams: { focalLength: 100, diameter: 60, material: 'BK7', coating: 'none' },
        paramsDef: [
            { key: 'focalLength', label: 'Distance focale f\' (mm)', type: 'range', min: -500, max: 500, step: 5 },
            { key: 'diameter', label: 'Diamètre (px)', type: 'range', min: 10, max: 120, step: 2 },
            {
                key: 'material', label: 'Matériau', type: 'select',
                options: ['BK7', 'Fused Silica', 'Sapphire', 'ZnSe', 'CaF2']
            },
        ],
    },
    {
        type: 'mirror', label: 'Miroir plan', icon: 'mirror',
        category: 'Éléments optiques', level: 'beginner',
        pluginId: '@luxlab/geo-optics', moduleId: 'geo',
        defaultParams: { angle: 45, height: 80, reflectivity: 0.95 },
        paramsDef: [
            { key: 'angle', label: 'Angle (°)', type: 'range', min: 0, max: 180, step: 1 },
            { key: 'height', label: 'Hauteur (px)', type: 'range', min: 10, max: 200, step: 5 },
            { key: 'reflectivity', label: 'Réflectivité', type: 'range', min: 0.1, max: 1.0, step: 0.05 },
        ],
    },
    {
        type: 'prism', label: 'Prisme', icon: 'prism',
        category: 'Éléments optiques', level: 'beginner',
        pluginId: '@luxlab/geo-optics', moduleId: 'geo',
        defaultParams: { apexAngle: 60, material: 'BK7', orientation: 0 },
        paramsDef: [
            { key: 'apexAngle', label: 'Angle au sommet (°)', type: 'range', min: 10, max: 90, step: 1 },
            {
                key: 'material', label: 'Matériau', type: 'select',
                options: ['BK7', 'Fused Silica', 'Sapphire', 'ZnSe', 'CaF2']
            },
            { key: 'orientation', label: 'Orientation (°)', type: 'range', min: -90, max: 90, step: 1 },
        ],
    },
    {
        type: 'screen', label: 'Écran / Détecteur', icon: 'screen',
        category: 'Détecteurs', level: 'beginner',
        pluginId: '@luxlab/geo-optics', moduleId: 'geo',
        defaultParams: { height: 80, sensitivity: 1.0, detectorType: 'screen' },
        paramsDef: [
            { key: 'height', label: 'Hauteur (px)', type: 'range', min: 20, max: 300, step: 5 },
            { key: 'sensitivity', label: 'Sensibilité', type: 'range', min: 0.1, max: 2.0, step: 0.1 },
            {
                key: 'detectorType', label: 'Type', type: 'select',
                options: ['screen', 'CCD', 'photodiode']
            },
        ],
    },
    {
        type: 'filter', label: 'Filtre spectral', icon: 'filter',
        category: 'Éléments optiques', level: 'beginner',
        pluginId: '@luxlab/geo-optics', moduleId: 'geo',
        defaultParams: { centerWL: 550, bandwidth: 50, transmittance: 0.9 },
        paramsDef: [
            { key: 'centerWL', label: 'λ central (nm)', type: 'range', min: 380, max: 780, step: 1 },
            { key: 'bandwidth', label: 'Bande passante (nm)', type: 'range', min: 1, max: 200, step: 1 },
            { key: 'transmittance', label: 'Transmittance max', type: 'range', min: 0.1, max: 1.0, step: 0.05 },
        ],
    },
    {
        type: 'blocker', label: 'Obstacle opaque', icon: 'blocker',
        category: 'Éléments optiques', level: 'beginner',
        pluginId: '@luxlab/geo-optics', moduleId: 'geo',
        defaultParams: { height: 60, width: 10 },
        paramsDef: [
            { key: 'height', label: 'Hauteur (px)', type: 'range', min: 5, max: 200, step: 5 },
            { key: 'width', label: 'Largeur (px)', type: 'range', min: 2, max: 40, step: 2 },
        ],
    },
    {
        type: 'slit2', label: 'Fentes de Young', icon: 'slit2',
        category: 'Interférences', level: 'beginner',
        pluginId: '@luxlab/wave-optics', moduleId: 'wave',
        defaultParams: { separation: 0.5, slitWidth: 0.1, screenDistance: 300 },
        paramsDef: [
            { key: 'separation', label: 'Séparation d (mm)', type: 'range', min: 0.05, max: 5, step: 0.05 },
            { key: 'slitWidth', label: 'Largeur fente a (mm)', type: 'range', min: 0.01, max: 1, step: 0.01 },
            { key: 'screenDistance', label: 'Distance écran D (mm)', type: 'range', min: 50, max: 2000, step: 10 },
        ],
    },
    {
        type: 'grating', label: 'Réseau de diffraction', icon: 'grating',
        category: 'Diffraction', level: 'l2',
        pluginId: '@luxlab/wave-optics', moduleId: 'wave',
        defaultParams: { spacing: 600, maxOrder: 3 },
        paramsDef: [
            { key: 'spacing', label: 'Traits/mm', type: 'range', min: 100, max: 3000, step: 50 },
            { key: 'maxOrder', label: 'Ordre max', type: 'range', min: 1, max: 5, step: 1 },
        ],
    },
    {
        type: 'polarizer', label: 'Polariseur', icon: 'polarizer',
        category: 'Polarisation', level: 'l2',
        pluginId: '@luxlab/wave-optics', moduleId: 'wave',
        defaultParams: { angle: 0, type: 'linear' },
        paramsDef: [
            { key: 'angle', label: 'Angle (°)', type: 'range', min: 0, max: 180, step: 1 },
            { key: 'type', label: 'Type', type: 'select', options: ['linear', 'circular_R', 'circular_L'] },
        ],
    },
    {
        type: 'spectrometer', label: 'Spectromètre', icon: 'spectrometer',
        category: 'Spectroscopie', level: 'l2',
        pluginId: '@luxlab/spectroscopy', moduleId: 'spectro',
        defaultParams: { element: 'Sodium', resolution: 1.0 },
        paramsDef: [
            {
                key: 'element', label: 'Élément référence', type: 'select',
                options: ['Sodium', 'Mercury', 'Helium', 'Hydrogen', 'Neon', 'Iron']
            },
            { key: 'resolution', label: 'Résolution (nm)', type: 'range', min: 0.1, max: 5, step: 0.1 },
        ],
    },
    {
        type: 'gamma-source', label: 'Source γ', icon: 'gamma-source',
        category: 'Sources nucléaires', level: 'research',
        pluginId: '@luxlab/nuclear', moduleId: 'nuclear',
        defaultParams: { isotope: 'Co-60', activity: 1e9, distance: 1.0 },
        paramsDef: [
            {
                key: 'isotope', label: 'Isotope', type: 'select',
                options: ['Co-60', 'Cs-137', 'I-131', 'Ra-226', 'Am-241', 'Tc-99m']
            },
            { key: 'activity', label: 'Activité (Bq)', type: 'number', min: 1e3, max: 1e12, step: 1e6 },
            { key: 'distance', label: 'Distance (m)', type: 'range', min: 0.1, max: 10, step: 0.1 },
        ],
    },
    {
        type: 'shield', label: 'Blindage', icon: 'shield',
        category: 'Protection', level: 'research',
        pluginId: '@luxlab/nuclear', moduleId: 'nuclear',
        defaultParams: { material: 'Plomb', thickness: 5 },
        paramsDef: [
            {
                key: 'material', label: 'Matériau', type: 'select',
                options: ['Plomb', 'Béton', 'Eau', 'Aluminium', 'Tissu']
            },
            { key: 'thickness', label: 'Épaisseur (cm)', type: 'range', min: 0.1, max: 50, step: 0.5 },
        ],
    },
    {
        type: 'fdtd-source', label: 'Source EM (FDTD)', icon: 'fdtd-source',
        category: 'Électromagnétisme', level: 'research',
        pluginId: '@luxlab/em', moduleId: 'em',
        defaultParams: { wavelength: 550, gridSize: 128, steps: 400, sourceX: 0.2, sourceY: 0.5 },
        paramsDef: [
            { key: 'wavelength', label: 'Longueur d\'onde (nm)', type: 'range', min: 380, max: 780, step: 5 },
            { key: 'gridSize', label: 'Taille grille', type: 'select', options: ['64', '128', '256'] },
            { key: 'steps', label: 'Pas de temps', type: 'range', min: 50, max: 800, step: 50 },
        ],
    },
]

// ─── Hook ─────────────────────────────────────────────────────────

interface RegistryState {
    componentDefs: ComponentDef[]
    experiences: ExperienceDef[]
    templates: TemplateDef[]
    loaded: boolean
}

export function useRegistry(): RegistryState {
    const [state, setState] = useState<RegistryState>({
        componentDefs: BUILTIN_COMPONENTS,
        experiences: OFFICIAL_TPS,
        templates: OFFICIAL_TEMPLATES,
        loaded: false,
    })

    useEffect(() => {
        let cancelled = false

        async function loadPlugins() {
            const extraComponents: ComponentDef[] = []
            const extraExperiences: ExperienceDef[] = []
            const extraTemplates: TemplateDef[] = []

            // Essai de chargement des plugins dynamiques
            // En prod, ces imports sont résolution par Vite code-splitting
            const pluginPaths = [
                () => import('../../plugins/@luxlab/geo-optics/index.js'),
                () => import('../../plugins/@luxlab/wave-optics/index.js'),
                () => import('../../plugins/@luxlab/nuclear/index.js'),
                () => import('../../plugins/@luxlab/quantum/index.js'),
                () => import('../../plugins/@luxlab/spectroscopy/index.js'),
                () => import('../../plugins/@luxlab/em/index.js'),
            ]

            for (const loadPlugin of pluginPaths) {
                try {
                    const mod = await loadPlugin() as PluginModule
                    const plugin = mod.default
                    if (plugin?.components) extraComponents.push(...plugin.components)
                    if (plugin?.experiences) extraExperiences.push(...plugin.experiences)
                    if (plugin?.templates) extraTemplates.push(...plugin.templates)
                } catch {
                    // Plugin absent ou erreur de chargement — ses composants restent
                    // couverts par BUILTIN_COMPONENTS (filet de secours), le reste continue.
                }
            }

            if (!cancelled) {
                setState({
                    componentDefs: extraComponents.length > 0
                        ? mergeComponents(BUILTIN_COMPONENTS, extraComponents)
                        : BUILTIN_COMPONENTS,
                    experiences: [...OFFICIAL_TPS, ...extraExperiences],
                    templates: [...OFFICIAL_TEMPLATES, ...extraTemplates],
                    loaded: true,
                })
            }
        }

        loadPlugins()
        return () => { cancelled = true }
    }, [])

    // Les TP et montages de l'utilisateur viennent en premier.
    const packs = useLibrary((s) => s.packs)
    return useMemo(() => ({
        ...state,
        experiences: [...packs.flatMap((p) => (p.luxlab === 'tp' ? [{ ...toExperience(p), theme: 'Mes TP' }] : [])), ...state.experiences],
        templates: [...packs.flatMap((p) => (p.luxlab === 'montage' ? [toTemplate(p)] : [])), ...state.templates],
    }), [state, packs])
}

// ─── Fusion sans doublons ─────────────────────────────────────────

function mergeComponents(base: ComponentDef[], extra: ComponentDef[]): ComponentDef[] {
    const byType = new Map<string, ComponentDef>()
    for (const c of [...base, ...extra]) byType.set(c.type, c)
    return [...byType.values()]
}
