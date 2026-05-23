/**
 * @MON_ORG/MON_PLUGIN — Template LuxLab
 *
 * Instructions :
 * 1. Chercher/remplacer "MON_ORG" par ton organisation (ex: univ-dakar)
 * 2. Chercher/remplacer "MON_PLUGIN" par le nom de ton plugin (ex: tp-optique)
 * 3. Chercher/remplacer "MonComposant" par le nom de ton composant
 * 4. Chercher/remplacer "mon-composant" par le type (kebab-case, unique global)
 * 5. Modifier les paramètres, la physique, le rendu
 * 6. Supprimer les commentaires une fois compris
 */

// Si ton plugin est dans src/plugins/, utilise ce chemin :
import { LuxPlugin }      from '../../../core/plugin-api/index.js'
import { wavelengthToCSS } from '../../../core/colorScience.js'

// ── 1. Créer le plugin ────────────────────────────────────────────

const plugin = new LuxPlugin({
  id:           '@MON_ORG/MON_PLUGIN',    // UNIQUE dans tout LuxLab
  name:         'Mon Plugin',
  version:      '1.0.0',
  author:       'Mon Nom',
  license:      'MIT',
  description:  'Ce que fait mon plugin.',
  dependencies: ['@luxlab/geo-optics'],   // plugins requis
})

// ── 2. Composant ─────────────────────────────────────────────────

plugin.addComponent({
  // Identité
  type:     'mon-composant',              // UNIQUE dans tout LuxLab
  label:    'Mon Composant',
  icon:     '◉',                          // emoji visible dans la sidebar
  moduleId: '@MON_ORG/MON_PLUGIN',
  category: 'Mes composants',            // groupe dans la sidebar

  // Valeurs par défaut de tous les paramètres
  defaultParams: {
    monParam:  100,
    monChoix:  'option1',
    monBooleen: false,
  },

  // Contrôles UI (générés automatiquement dans Props Panel)
  paramsDef: [
    {
      key:   'monParam',
      label: 'Mon paramètre (unité)',
      type:  'range',
      min:   0, max: 200, step: 1,
    },
    {
      key:     'monChoix',
      label:   'Mon choix',
      type:    'select',
      options: ['option1', 'option2', 'option3'],
    },
    {
      key:   'monBooleen',
      label: 'Activer X',
      type:  'boolean',
    },
  ],

  // Données transmises au moteur (retourner ce que engine.run() attend)
  simulate: (params, ctx) => ({
    type:     'mon-composant',
    position: ctx?.position,
    valeur:   params.monParam,
  }),

  // Description du rendu SVG
  // shape : 'rect' | 'lens' | 'screen' | 'mirror' | 'filter' | 'source'
  render: () => ({
    shape: 'rect',
    color: '#8e44ad',
    icon:  '◉',
  }),
})

// ── 3. Moteur physique ────────────────────────────────────────────

plugin.addEngine({
  id:   '@MON_ORG/MON_PLUGIN/engine',
  name: 'Moteur Mon Plugin',

  // Retourne true si ce moteur peut gérer les composants actifs
  canHandle: (components) =>
    components.some(c => c.type === 'mon-composant'),

  // Calcul physique principal
  // Retourne un SimResult
  run: async (components, options) => {
    const result = {
      rays:         [],
      intersections:[],
      images:       [],
      waveResults:  {},    // pour optique ondulatoire
      durationMs:   0,
    }
    const t0 = performance.now()

    // Trouver les composants pertinents
    const source = components.find(c => c.type === 'source')
    const monComp = components.find(c => c.type === 'mon-composant')
    if (!source || !monComp) return result

    // ── Option A : utiliser le WASM si disponible ──────────────
    try {
      const { bridge } = await import('../../../core/SimulationBridge.js')
      if (bridge.isReady) {
        // Exemple : utiliser le ray tracer WASM
        const wasmResult = await bridge.runSimulation(components, options)
        wasmResult.durationMs = performance.now() - t0
        return wasmResult
      }
    } catch {
      // WASM non disponible → fallback JS
    }

    // ── Option B : calcul JS pur ───────────────────────────────
    const wl       = source.params?.wavelength || 550
    const maxX     = options.canvasWidth || 1200
    const numRays  = options.numRays || 7
    const spread   = 60

    for (let i = 0; i < numRays; i++) {
      const t    = numRays > 1 ? i / (numRays - 1) : 0.5
      const offY = (t - 0.5) * spread

      // Calculer les obstacles sur le chemin
      const obstacles = components
        .filter(c => ['lens','screen','blocker'].includes(c.type))
        .sort((a, b) => a.x - b.x)
        .filter(c => c.x > source.x)

      let x     = source.x + 22
      let y     = source.y + offY
      let angle = 0
      let alive = true
      const segments = [{ x, y }]

      for (const obs of obstacles) {
        if (!alive || obs.x <= x) continue
        const dx = obs.x - x
        y        = y + dx * Math.tan(angle)
        x        = obs.x
        segments.push({ x, y })

        if (obs.type === 'lens') {
          const f = obs.params?.focalLength || 50
          if (Math.abs(f) > 1e-10) angle -= (y - obs.y) / f
          result.intersections.push({ x, y, type:'refraction' })
        }
        if (obs.type === 'screen') {
          const h = (obs.params?.height || 80) * 0.4
          if (Math.abs(y - obs.y) <= h) {
            alive = false
            result.intersections.push({ x, y, type:'detection' })
          }
        }
      }

      if (alive) {
        segments.push({ x: maxX, y: y + (maxX - x) * Math.tan(angle) })
      }

      result.rays.push({ segments, wl, intensity: 1.0 })
    }

    result.durationMs = performance.now() - t0
    return result
  },

  // Dessin des résultats sur le canvas 2D
  renderResult: (ctx2d, result, options) => {
    const rs = options?.renderSettings || { cie:true, glow:true, glowBlur:4 }

    for (const ray of result.rays) {
      const color = rs.cie
        ? wavelengthToCSS(ray.wl)
        : `hsl(${((ray.wl-380)/400)*270},80%,50%)`

      ctx2d.strokeStyle = color
      ctx2d.lineWidth   = 1.3
      ctx2d.globalAlpha = 0.8

      if (rs.glow) {
        ctx2d.shadowColor = color
        ctx2d.shadowBlur  = rs.glowBlur || 4
      }

      ctx2d.beginPath()
      ray.segments.forEach((pt, i) =>
        i === 0 ? ctx2d.moveTo(pt.x, pt.y) : ctx2d.lineTo(pt.x, pt.y)
      )
      ctx2d.stroke()
    }
    ctx2d.shadowBlur  = 0
    ctx2d.globalAlpha = 1

    // Points d'intersection
    const colors = {
      refraction:'#2980b9', detection:'#27ae60', blocked:'#e74c3c',
    }
    for (const pt of (result.intersections || [])) {
      ctx2d.beginPath()
      ctx2d.arc(pt.x, pt.y, 3, 0, Math.PI * 2)
      ctx2d.fillStyle = colors[pt.type] || '#7f8c8d'
      ctx2d.fill()
    }
  },
})

// ── 4. Panel résultats (optionnel) ────────────────────────────────
// Commenter ce bloc si tu n'as pas de panel

// import MonPanel from './MonPanel.jsx'  // à créer séparément
//
// plugin.addPanel({
//   id:        '@MON_ORG/MON_PLUGIN/panel',
//   title:     'Mes Résultats',
//   icon:      '📊',
//   position:  'right',
//   component: MonPanel,
// })

// ── 5. Template (optionnel) ───────────────────────────────────────

plugin.addTemplate({
  id:          'mon-template',
  title:       'Mon Template',
  description: 'Description courte du montage.',
  level:       'débutant',           // débutant | intermédiaire | avancé
  tags:        ['optique', 'exemple'],
  certified:   false,
  components: [
    {
      id: 'src-1', type: 'source', x: 80, y: 220,
      params: {
        wavelength: 550, intensity: 1.0,
        sourceType: 'parallel', coherence: 'high',
      },
    },
    {
      id: 'comp-1', type: 'mon-composant', x: 280, y: 220,
      params: { monParam: 100, monChoix: 'option1', monBooleen: false },
    },
    {
      id: 'scr-1', type: 'screen', x: 480, y: 220,
      params: { height: 100, sensitivity: 1.0, detectorType: 'screen' },
    },
  ],
})

// ── 6. Expérience guidée (optionnel) ──────────────────────────────

plugin.addExperience({
  id:               'exp-mon-experience',
  title:            'Mon Expérience',
  description:      'Description pour la galerie.',
  estimatedDuration:'30min',
  objectives: [
    'Objectif 1',
    'Objectif 2',
  ],
  theory:
    'Texte de théorie affiché en haut du panneau guidé.',
  initialState: { components: [], settings: {} },
  steps: [
    {
      id:          1,
      title:       'Placer la source',
      instruction: 'Glisse une source lumineuse sur le canvas.',
      hint:        'Glisse "Source lumineuse" depuis la sidebar',
      validate:    { type:'component-exists', componentType:'source' },
      onSuccess:   'Source placée.',
      onError:     'Ajoute une source depuis la sidebar.',
    },
    {
      id:          2,
      title:       'Simuler',
      instruction: 'Lance la simulation.',
      hint:        'Clique sur ▶ Simuler',
      validate:    { type:'simulation-running' },
      onSuccess:   'Simulation lancée. Observe les résultats.',
      onError:     'Clique sur ▶ Simuler dans la barre haute.',
    },
  ],
  finalAssessment: null,   // mettre null si pas de question finale
  // ou :
  // finalAssessment: {
  //   question:  'Question numérique ?',
  //   type:      'numeric',
  //   answer:    42,
  //   tolerance: 2,
  //   unit:      'unité',
  //   hint:      'Indice pour trouver la réponse.',
  // },
})

// ── 7. Traductions ────────────────────────────────────────────────

plugin.addI18n('fr', {
  'mon-composant.label': 'Mon Composant',
  'monParam.label':      'Mon paramètre (unité)',
})

plugin.addI18n('en', {
  'mon-composant.label': 'My Component',
  'monParam.label':      'My parameter (unit)',
})

// ── 8. Hook au chargement ─────────────────────────────────────────

plugin.onLoad(() => {
  console.log('[@MON_ORG/MON_PLUGIN] Plugin chargé ✓')
})

// ── 9. Export ─────────────────────────────────────────────────────

export default plugin