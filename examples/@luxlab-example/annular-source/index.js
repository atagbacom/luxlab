/**
 * @luxlab-example/annular-source
 *
 * Plugin d'exemple LuxLab — Source annulaire
 * Le plugin le plus simple possible qui soit complet.
 *
 * Installe : Plugins → Installer depuis fichier → annular-source.luxpkg
 * Code source : https://github.com/angeawalabj/luxlab/tree/main/examples/plugins/annular-source
 */

import { LuxPlugin } from '../../src/core/plugin-api/index.js'
import { wavelengthToCSS } from '../../src/core/colorScience.js'

// ─── 1. Créer le plugin ──────────────────────────────────────────

const plugin = new LuxPlugin({
  id:           '@luxlab-example/annular-source',
  name:         'Source annulaire (exemple)',
  version:      '1.0.0',
  author:       'LuxLab Community',
  license:      'MIT',
  description:  'Source lumineuse annulaire. Exemple minimal de plugin LuxLab.',
  dependencies: ['@luxlab/geo-optics'],  // nécessite geo-optics pour le moteur de base
})

// ─── 2. Déclarer un composant ────────────────────────────────────

plugin.addComponent({
  // Identité — type DOIT être unique dans tout LuxLab
  type:     'annular-source',
  label:    'Source annulaire',
  icon:     '◎',
  moduleId: '@luxlab-example/annular-source',
  category: 'Sources spéciales',

  // Paramètres par défaut
  defaultParams: {
    wavelength:   532,   // nm — vert laser
    intensity:    1.0,   // 0–10
    innerRadius:  20,    // px — rayon intérieur de la couronne
    outerRadius:  40,    // px — rayon extérieur
    numRays:      12,    // nombre de rayons émis
  },

  // Définition des contrôles UI
  // Le Props Panel est généré automatiquement depuis ce tableau
  paramsDef: [
    {
      key: 'wavelength', label: 'Longueur d\'onde (nm)',
      type: 'range', min: 380, max: 780, step: 1,
    },
    {
      key: 'intensity', label: 'Intensité',
      type: 'range', min: 0, max: 10, step: 0.1,
    },
    {
      key: 'innerRadius', label: 'Rayon intérieur (px)',
      type: 'range', min: 0, max: 150, step: 5,
    },
    {
      key: 'outerRadius', label: 'Rayon extérieur (px)',
      type: 'range', min: 5, max: 200, step: 5,
    },
    {
      key: 'numRays', label: 'Nombre de rayons',
      type: 'range', min: 4, max: 32, step: 4,
    },
  ],

  // Données transmises au moteur (optionnel)
  simulate: (params, ctx) => ({
    type:        'annular-source',
    position:    ctx?.position,
    wl:          params.wavelength,
    innerRadius: params.innerRadius,
    outerRadius: params.outerRadius,
  }),

  // Description du rendu SVG sur le canvas
  render: (props) => ({
    shape:  'annular',
    color:  '#e67e22',
    inner:  props?.params?.innerRadius || 20,
    outer:  props?.params?.outerRadius || 40,
  }),
})

// ─── 3. Déclarer un moteur physique ─────────────────────────────

plugin.addEngine({
  id:   '@luxlab-example/annular-source/engine',
  name: 'Moteur Annulaire',

  // Indique si ce moteur peut gérer la liste de composants actuelle
  canHandle: (components) =>
    components.some(c => c.type === 'annular-source'),

  // Calcul physique — retourne un SimResult
  run: (components, options) => {
    const result = {
      rays: [], intersections: [], images: [], durationMs: 0,
    }
    const t0 = performance.now()

    const source = components.find(c => c.type === 'annular-source')
    if (!source) return result

    const wl          = source.params?.wavelength   || 532
    const intensity   = source.params?.intensity    || 1.0
    const innerRadius = source.params?.innerRadius  || 20
    const outerRadius = source.params?.outerRadius  || 40
    const numRays     = source.params?.numRays      || 12
    const maxX        = options.canvasWidth || 1200

    // Rayon moyen de la couronne
    const r = (innerRadius + outerRadius) / 2

    // Obstacles sur le chemin (lentilles, écrans, etc.)
    const obstacles = components
      .filter(c => ['lens','screen','blocker','mirror'].includes(c.type))
      .sort((a, b) => a.x - b.x)
      .filter(c => c.x > source.x)

    for (let i = 0; i < numRays; i++) {
      const angle   = (i / numRays) * 2 * Math.PI
      const offsetY = r * Math.sin(angle)
      // Légère convergence vers l'axe (0 = parallèle, positif = convergent)
      const aimAngle = -Math.sin(angle) * 0.04

      let x    = source.x + 25
      let y    = source.y + offsetY
      let ang  = aimAngle
      let alive = true
      const segments = [{ x, y }]

      for (const obs of obstacles) {
        if (!alive || obs.x <= x) continue
        const dx = obs.x - x
        y        = y + dx * Math.tan(ang)
        x        = obs.x
        segments.push({ x, y })

        if (obs.type === 'lens') {
          const f = obs.params?.focalLength || 50
          if (Math.abs(f) > 1e-10) ang -= (y - obs.y) / f
          result.intersections.push({ x, y, type: 'refraction' })
        }
        if (obs.type === 'screen') {
          const h = (obs.params?.height || 80) * 0.4
          if (Math.abs(y - obs.y) <= h) {
            alive = false
            result.intersections.push({ x, y, type: 'detection' })
          }
        }
        if (obs.type === 'mirror') {
          const a = (obs.params?.angle || 45) * Math.PI / 180
          ang = 2 * a - ang
          result.intersections.push({ x, y, type: 'reflection' })
        }
      }

      if (alive) {
        segments.push({ x: maxX, y: y + (maxX - x) * Math.tan(ang) })
      }

      result.rays.push({ segments, wl, intensity })
    }

    result.durationMs = performance.now() - t0
    return result
  },

  // Dessin des rayons sur le canvas 2D
  renderResult: (ctx2d, result) => {
    if (!result?.rays) return

    for (const ray of result.rays) {
      const color     = wavelengthToCSS(ray.wl)
      const intensity = ray.intensity ?? 1.0

      ctx2d.strokeStyle = color
      ctx2d.lineWidth   = 1.2
      ctx2d.globalAlpha = Math.min(0.9, 0.3 + intensity * 0.6)
      ctx2d.shadowColor = color
      ctx2d.shadowBlur  = 4

      ctx2d.beginPath()
      ray.segments.forEach((pt, i) =>
        i === 0 ? ctx2d.moveTo(pt.x, pt.y) : ctx2d.lineTo(pt.x, pt.y)
      )
      ctx2d.stroke()
    }

    ctx2d.shadowBlur  = 0
    ctx2d.globalAlpha = 1

    // Points de détection
    for (const pt of (result.intersections || [])) {
      if (pt.type !== 'detection') continue
      ctx2d.beginPath()
      ctx2d.arc(pt.x, pt.y, 3, 0, Math.PI * 2)
      ctx2d.fillStyle = '#27ae60'
      ctx2d.fill()
    }
  },
})

// ─── 4. Ajouter un template ───────────────────────────────────────

plugin.addTemplate({
  id:          'annular-with-lens',
  title:       'Source annulaire + lentille',
  description: 'Illumination annulaire convergente. Améliore la profondeur de champ.',
  level:       'intermédiaire',
  tags:        ['annulaire', 'microscopie', 'profondeur de champ'],
  certified:   false,
  components: [
    {
      id: 'src-1', type: 'annular-source', x: 80, y: 220,
      params: {
        wavelength: 532, intensity: 1.0,
        innerRadius: 20, outerRadius: 40, numRays: 12,
      },
    },
    {
      id: 'lens-1', type: 'lens', x: 300, y: 220,
      params: { focalLength: 80, diameter: 100, material: 'BK7' },
    },
    {
      id: 'screen-1', type: 'screen', x: 500, y: 220,
      params: { height: 120, sensitivity: 1.0, detectorType: 'screen' },
    },
  ],
})

// ─── 5. Ajouter une expérience guidée ─────────────────────────────

plugin.addExperience({
  id:               'exp-annular-intro',
  title:            'Source annulaire — introduction',
  description:      'Explorer les propriétés d\'une source annulaire en microscopie.',
  estimatedDuration:'20min',
  objectives: [
    'Comprendre la géométrie d\'une source annulaire',
    'Observer l\'effet du rayon sur le faisceau',
    'Comparer avec une source ponctuelle classique',
  ],
  theory:
    'Une source annulaire émet depuis un anneau de rayons.'
    + ' Elle améliore la résolution latérale en microscopie car'
    + ' les rayons obliques réduisent la profondeur de champ.',
  initialState: { components: [], settings: {} },
  steps: [
    {
      id: 1,
      title: 'Placer la source',
      instruction: 'Glisse une source annulaire sur le canvas.',
      hint: 'Cherche "Source annulaire" dans la sidebar, section Sources spéciales',
      validate: { type: 'component-exists', componentType: 'annular-source' },
      onSuccess: 'Source annulaire placée.',
      onError:   'Ajoute une source annulaire depuis la sidebar.',
    },
    {
      id: 2,
      title: 'Ajouter une lentille',
      instruction: 'Ajoute une lentille convergente (f > 0).',
      hint: 'Glisse "Lentille mince" → régle f > 0 dans les propriétés',
      validate: {
        type: 'param-range', componentType: 'lens',
        param: 'focalLength', min: 1, max: 500,
      },
      onSuccess: 'Lentille convergente ajoutée.',
      onError:   'Ajoute une lentille avec f > 0.',
    },
    {
      id: 3,
      title: 'Lancer la simulation',
      instruction: 'Lance la simulation et observe le faisceau annulaire.',
      hint: 'Clique sur ▶ Simuler',
      validate: { type: 'simulation-running' },
      onSuccess: 'Observe les rayons annulaires converger vers la lentille.',
      onError:   'Clique sur ▶ Simuler dans la barre haute.',
    },
    {
      id: 4,
      title: 'Augmenter le rayon intérieur',
      instruction: 'Règle le rayon intérieur à au moins 30px.',
      hint: 'Sélectionne la source → slider "Rayon intérieur" dans le panneau propriétés',
      validate: {
        type: 'param-range', componentType: 'annular-source',
        param: 'innerRadius', min: 30, max: 200,
      },
      onSuccess: 'Les rayons sont plus obliques — la profondeur de champ diminue.',
      onError:   'Règle le rayon intérieur à 30px ou plus.',
    },
  ],
  finalAssessment: {
    question:  'Pour numRays=12, combien de rayons sees-tu sur le canvas ?',
    type:      'numeric',
    answer:    12,
    tolerance: 0,
    unit:      'rayons',
    hint:      'Compte les lignes sur le canvas.',
  },
})

// ─── 6. Traductions ───────────────────────────────────────────────

plugin.addI18n('fr', {
  'annular-source.label': 'Source annulaire',
  'innerRadius.label':    'Rayon intérieur (px)',
  'outerRadius.label':    'Rayon extérieur (px)',
  'numRays.label':        'Nombre de rayons',
})

plugin.addI18n('en', {
  'annular-source.label': 'Annular source',
  'innerRadius.label':    'Inner radius (px)',
  'outerRadius.label':    'Outer radius (px)',
  'numRays.label':        'Number of rays',
})

// ─── 7. Hooks ─────────────────────────────────────────────────────

plugin.onLoad(() => {
  console.log('[annular-source] Plugin chargé ✓')
})

// ─── 8. Export ───────────────────────────────────────────────────

export default plugin