import { LuxPlugin } from '../../../core/plugin-api/index.js'
import GeoResultsPanel from './GeoResultsPanel.jsx'
import { wavelengthToCSS } from '../../../core/colorScience'

const plugin = new LuxPlugin({
  id:           '@luxlab/geo-optics',
  name:         'Optique Géométrique',
  version:      '1.0.0',
  author:       'LuxLab Team',
  license:      'free',
  description:  'Tracé de rayons, lentilles, miroirs, prismes. Loi de Snell-Descartes.',
  dependencies: [],
})
function sourceIcon(sourceType) {
  const icons = {
    parallel:      '✦',
    point:         '✸',
    conical:       '▷',
    extended:      '▬',
    gaussian:      '⊙',
    fiber_output:  '〜',
    polychromatic: '✺',
    led:           '◉',
    spectral_lamp: '⚡',
    blackbody:     '☀',
  }
  return icons[sourceType] || '✦'
}
// ─── Composants ──────────────────────────────────────────────────

plugin.addComponent({
  type:     'source',
  label:    'Source lumineuse',
  icon:     '✦',
  moduleId: '@luxlab/geo-optics',
  category: 'Sources',
  defaultParams: {
    wavelength:       550,
    intensity:        1.0,
    sourceType:       'parallel',
    coherence:        'high',
    polarization:     'none',
    beamDiameter:     60,
    // Paramètres selon sourceType
    coneAngle:        10,
    sourceHeight:     40,
    waist:            20,
    divergence:       0.5,
    numericalAperture:0.12,
    ledBandwidth:     30,
    lampElement:      'sodium',
    temperature:      3000,
  },
  paramsDef: [
    {
      key:'sourceType', label:'Type de source',
      type:'select',
      options:[
        'parallel',
        'point',
        'conical',
        'extended',
        'gaussian',
        'fiber_output',
        'polychromatic',
        'led',
        'spectral_lamp',
        'blackbody',
      ],
    },
    {
      key:'wavelength', label:'Longueur d\'onde (nm)',
      type:'range', min:380, max:780, step:1,
    },
    {
      key:'intensity', label:'Intensité (W/m²)',
      type:'range', min:0, max:10, step:0.1,
    },
    {
      key:'coherence', label:'Cohérence',
      type:'select', options:['high','medium','low'],
    },
    {
      key:'polarization', label:'Polarisation',
      type:'select', options:['none','linear','circular','elliptical'],
    },
    {
      key:'beamDiameter', label:'Diamètre faisceau (px)',
      type:'range', min:5, max:200, step:5,
    },
    // Params source étendue
    {
      key:'sourceHeight', label:'Hauteur source étendue (px)',
      type:'range', min:5, max:200, step:5,
    },
    // Params laser gaussien
    {
      key:'waist', label:'Waist w₀ (px)',
      type:'range', min:2, max:100, step:1,
    },
    {
      key:'divergence', label:'Divergence (°)',
      type:'range', min:0, max:20, step:0.1,
    },
    // Params fibre
    {
      key:'numericalAperture', label:'Ouverture numérique',
      type:'range', min:0.05, max:0.9, step:0.01,
    },
    // Params LED
    {
      key:'ledBandwidth', label:'Largeur bande LED (nm)',
      type:'range', min:5, max:100, step:5,
    },
    // Params lampe spectrale
    {
      key:'lampElement', label:'Élément (lampe spectrale)',
      type:'select',
      options:['sodium','mercury','helium','hydrogen','neon'],
    },
    // Params corps noir
    {
      key:'temperature', label:'Température (K)',
      type:'range', min:1000, max:10000, step:100,
    },
    // Params cône
    {
      key:'coneAngle', label:'Angle du cône (°)',
      type:'range', min:1, max:60, step:1,
    },
  ],
  simulate: (params, ctx) => ({
    type:       'ray-source',
    origin:     ctx?.position,
    wl:         params.wavelength,
    I:          params.intensity,
    sourceType: params.sourceType,
  }),
  render: (props) => ({
    shape:      'source',
    icon:       sourceIcon(props?.params?.sourceType),
    color:      '#e67e22',
    sourceType: props?.params?.sourceType,
  }),
})

plugin.addComponent({
  type:     'lens',
  label:    'Lentille mince',
  icon:     '◎',
  moduleId: '@luxlab/geo-optics',
  category: 'Éléments optiques',
  defaultParams: {
    focalLength:     50,
    diameter:        40,
    material:        'BK7',
    refractiveIndex: 1.52,
    coating:         'none',
  },
  paramsDef: [
    {
      key: 'focalLength', label: 'Distance focale (mm)',
      type: 'range', min: -500, max: 500, step: 1,
    },
    {
      key: 'diameter', label: 'Diamètre (mm)',
      type: 'range', min: 5, max: 200, step: 1,
    },
    {
      key: 'material', label: 'Matériau',
      type: 'select',
      options: ['BK7', 'Fused Silica', 'Sapphire', 'ZnSe', 'CaF2'],
    },
    {
      key: 'coating', label: 'Traitement AR',
      type: 'select', options: ['none', 'VIS', 'NIR', 'BBAR'],
    },
  ],
  simulate: (params, ctx) => ({
    type:     'thin-lens',
    position: ctx?.position,
    f:        params.focalLength,
    d:        params.diameter,
  }),
  render: (props) => {
  const h = (props?.params?.diameter || 40) * 0.8  // pixels proportionnels
  return { shape:'lens', color:'#2980b9', height: h }
},

})

plugin.addComponent({
  type:     'mirror',
  label:    'Miroir plan',
  icon:     '⌒',
  moduleId: '@luxlab/geo-optics',
  category: 'Éléments optiques',
  defaultParams: {
    angle:       45,
    reflectance: 0.98,
    coating:     'aluminium',
  },
  paramsDef: [
    {
      key: 'angle', label: 'Angle (°)',
      type: 'range', min: 0, max: 90, step: 0.5,
    },
    {
      key: 'reflectance', label: 'Réflectance',
      type: 'range', min: 0.5, max: 1.0, step: 0.01,
    },
    {
      key: 'coating', label: 'Revêtement',
      type: 'select', options: ['aluminium', 'or', 'argent', 'diélectrique'],
    },
  ],
  simulate: (params, ctx) => ({
    type:     'mirror',
    position: ctx?.position,
    angle:    params.angle,
    R:        params.reflectance,
  }),
  render: () => ({ shape: 'mirror', color: '#e67e22' }),
})

plugin.addComponent({
  type:     'prism',
  label:    'Prisme',
  icon:     '▽',
  moduleId: '@luxlab/geo-optics',
  category: 'Éléments optiques',
  defaultParams: {
    apexAngle:       60,
    material:        'BK7',
    refractiveIndex: 1.52,
    orientation:     0,
  },
  paramsDef: [
    {
      key: 'apexAngle', label: 'Angle sommet (°)',
      type: 'range', min: 10, max: 90, step: 1,
    },
    {
      key: 'material', label: 'Matériau',
      type: 'select',
      options: ['BK7', 'Fused Silica', 'Sapphire', 'ZnSe', 'CaF2'],
    },
    {
      key: 'orientation', label: 'Orientation (°)',
      type: 'range', min: 0, max: 360, step: 1,
    },
  ],
  simulate: (params, ctx) => ({
    type:     'prism',
    position: ctx?.position,
    A:        params.apexAngle,
    material: params.material,
  }),
  render: () => ({ shape: 'triangle', color: '#8e44ad' }),
})

plugin.addComponent({
  type:     'screen',
  label:    'Écran / Détecteur',
  icon:     '▪',
  moduleId: '@luxlab/geo-optics',
  category: 'Détecteurs',
  defaultParams: {
    height:      80,
    sensitivity: 1.0,
    detectorType: 'screen',
  },
  paramsDef: [
    {
      key: 'height', label: 'Hauteur (mm)',
      type: 'range', min: 10, max: 300, step: 5,
    },
    {
      key: 'sensitivity', label: 'Sensibilité',
      type: 'range', min: 0, max: 1, step: 0.1,
    },
    {
      key: 'detectorType', label: 'Type',
      type: 'select', options: ['screen', 'CCD', 'photodiode', 'eye'],
    },
  ],
  simulate: (params, ctx) => ({
    type:     'screen',
    position: ctx?.position,
  }),
render: (props) => {
  const h = (props?.params?.height || 80) * 0.8
  return { shape:'screen', color:'#16a085', height: h }
},
})
plugin.addComponent({
  type:     'filter',
  label:    'Filtre spectral',
  icon:     '▨',
  moduleId: '@luxlab/geo-optics',
  category: 'Éléments optiques',
  defaultParams: {
    centerWL:   550,
    bandwidth:  50,
    transmittance: 1.0,
  },
  paramsDef: [
    {
      key:'centerWL', label:'λ centrale (nm)',
      type:'range', min:380, max:780, step:1,
    },
    {
      key:'bandwidth', label:'Bande passante (nm)',
      type:'range', min:5, max:200, step:5,
    },
    {
      key:'transmittance', label:'Transmittance max',
      type:'range', min:0, max:1, step:0.05,
    },
  ],
  simulate: (params, ctx) => ({
    type:'filter', position:ctx?.position,
    centerWL:params.centerWL, bandwidth:params.bandwidth,
  }),
  render: (props) => ({
    shape: 'filter',
    color: wavelengthToCSS(props?.params?.centerWL || 550),
  }),
})
plugin.addComponent({
  type:     'blocker',
  label:    'Obstacle opaque',
  icon:     '▬',
  moduleId: '@luxlab/geo-optics',
  category: 'Éléments optiques',
  defaultParams: {
    height: 60,
    width:  5,
  },
  paramsDef: [
    {
      key: 'height', label: 'Hauteur (mm)',
      type: 'range', min: 5, max: 200, step: 5,
    },
  ],
  simulate: (params, ctx) => ({
    type:     'blocker',
    position: ctx?.position,
    height:   params.height,
  }),
  render: () => ({ shape: 'rect', color: '#2c3e50' }),
})

plugin.addComponent({
  type:     'dichroic-mirror',
  label:    'Miroir dichroïque',
  icon:     '◈',
  moduleId: '@luxlab/geo-optics',
  category: 'Éléments optiques',
  defaultParams: {
    cutoffWL:   550,
    mode:       'reflects-below',
    angle:      45,
    sharpness:  20,
  },
  paramsDef: [
    {
      key:'cutoffWL', label:'λ de coupure (nm)',
      type:'range', min:400, max:700, step:5,
    },
    {
      key:'mode', label:'Comportement',
      type:'select',
      options:[
        'reflects-below',
        'reflects-above',
        'reflects-band',
        'transmits-band',
      ],
    },
    {
      key:'angle', label:'Angle (°)',
      type:'range', min:0, max:90, step:1,
    },
    {
      key:'sharpness', label:'Netteté du filtre',
      type:'range', min:5, max:100, step:5,
    },
  ],
  simulate: (params, ctx) => ({
    type:'dichroic-mirror', position:ctx?.position,
    cutoffWL: params.cutoffWL, mode: params.mode,
    angle: params.angle,
  }),
  render: (props) => {
    // Couleur selon le mode
    const cutoff = props?.params?.cutoffWL || 550
    const col    = wavelengthToCSSFast(cutoff)
    return { shape:'mirror', color: col, icon:'◈' }
  },
})
// ─── Moteur physique ──────────────────────────────────────────────
plugin.addEngine({
  id:   '@luxlab/geo-optics/engine',
  name: 'Ray Tracer Géométrique (WASM)',

  canHandle: (components) =>
    components.some(c =>
      ['source','lens','mirror','prism','screen','blocker','filter'].includes(c.type)
    ),

  run: async (components, options) => {
    // Essayer le WASM d'abord, fallback JS si non disponible
    try {
      const { bridge } = await import('../../../core/SimulationBridge.js')
      if (bridge.isReady) {
        return await bridge.runSimulation(components, options)
      }
    } catch {
      // WASM non disponible, fallback JS
    }
    return runGeoJS(components, options)
  },

renderResult: (ctx2d, result, options) => {
  if (!result?.rays) return

  const rs = options?.renderSettings || {
    cie:true, glow:true, hdr:false
  }

  for (const ray of result.rays) {
    const color     = rs.cie
      ? wavelengthToCSS(ray.wl)
      : wavelengthToCSSFast(ray.wl)
    const intensity = ray.intensity ?? 1.0

    ctx2d.strokeStyle = color
    ctx2d.lineWidth   = ray.secondary ? 0.8 : 1.3   // plus fin pour le réfléchi
    ctx2d.globalAlpha = Math.min(0.9, 0.3 + intensity * 0.6)

    // Pointillés pour les rayons réfléchis secondaires
    if (ray.secondary) ctx2d.setLineDash([4, 3])

    if (rs.glow && !ray.secondary) {
      ctx2d.shadowColor = color
      ctx2d.shadowBlur  = rs.glowBlur ?? 4
    }

    ctx2d.beginPath()
    ray.segments.forEach((pt, i) =>
      i === 0 ? ctx2d.moveTo(pt.x, pt.y) : ctx2d.lineTo(pt.x, pt.y)
    )
    ctx2d.stroke()
    ctx2d.setLineDash([])
    ctx2d.shadowBlur  = 0
    ctx2d.globalAlpha = 1
  }


  // Points d'intersection
  const colors = {
    refraction:'#2980b9',
    reflection:'#e67e22',
    dispersion:'#8e44ad',
    detection: '#27ae60',
    blocked:   '#e74c3c',
  }
  for (const pt of (result.intersections || [])) {
    ctx2d.beginPath()
    ctx2d.arc(pt.x, pt.y, 3, 0, Math.PI * 2)
    ctx2d.fillStyle = colors[pt.type] || '#7f8c8d'
    ctx2d.fill()
  }

  // Images conjuguées
  for (const img of (result.images || [])) {
    ctx2d.beginPath()
    ctx2d.arc(img.x, img.y, 5, 0, Math.PI * 2)
    ctx2d.strokeStyle = img.real ? '#27ae60' : '#f39c12'
    ctx2d.lineWidth   = 1.5
    ctx2d.setLineDash(img.real ? [] : [4, 3])
    ctx2d.stroke()
    ctx2d.setLineDash([])
    ctx2d.fillStyle = '#7f8c8d'
    ctx2d.font      = '9px Courier New'
    ctx2d.fillText(
      `m=${img.magnification.toFixed(2)}`,
      img.x + 8, img.y - 5
    )
  }
},
})
// ─── Panneau résultats ────────────────────────────────────────────

plugin.addPanel({
  id:        '@luxlab/geo-optics/results',
  title:     'Résultats',
  icon:      '◎',
  position:  'right',
  component: GeoResultsPanel,
})

// ─── Templates ───────────────────────────────────────────────────

plugin.addTemplate({
  id:          'telescope-galileo',
  title:       'Télescope de Galilée',
  description: 'Système afocal. G = −f_obj / f_oeil.',
  level:       'intermédiaire',
  tags:        ['télescope', 'afocal', 'lentilles'],
  certified:   true,
  components: [
    { id:'src-1',  type:'source', x:60,  y:220,
      params:{ wavelength:550, intensity:1.0, coherence:'low', polarization:'none' } },
    { id:'obj-1',  type:'lens',   x:220, y:220,
      params:{ focalLength:200, diameter:80, material:'BK7', refractiveIndex:1.52, coating:'VIS' } },
    { id:'eye-1',  type:'lens',   x:420, y:220,
      params:{ focalLength:25,  diameter:20, material:'BK7', refractiveIndex:1.52, coating:'none' } },
    { id:'scr-1',  type:'screen', x:560, y:220,
      params:{ height:60, sensitivity:1.0, detectorType:'eye' } },
  ],
})

plugin.addTemplate({
  id:          'simple-diverging',
  title:       'Lentille divergente',
  description: 'Image virtuelle — relation de conjugaison avec f < 0.',
  level:       'débutant',
  tags:        ['lentille', 'divergente', 'image virtuelle'],
  certified:   true,
  components: [
    { id:'src-1',  type:'source', x:60,  y:220,
      params:{ wavelength:550, intensity:1.0, coherence:'high', polarization:'none' } },
    { id:'div-1',  type:'lens',   x:300, y:220,
      params:{ focalLength:-80, diameter:50, material:'BK7', refractiveIndex:1.52, coating:'none' } },
    { id:'scr-1',  type:'screen', x:500, y:220,
      params:{ height:100, sensitivity:1.0, detectorType:'screen' } },
  ],
})

// ─── Expériences ─────────────────────────────────────────────────

plugin.addExperience({
  id:               'exp-conjugate',
  title:            "Relation conjuguée d'une lentille",
  description:      "Vérifier la relation 1/OA' − 1/OA = 1/f' expérimentalement.",
  estimatedDuration:'60min',
  objectives: [
    "Vérifier la relation de conjugaison",
    "Mesurer la distance focale d'une lentille",
    "Tracer le graphe 1/OA' = f(1/OA)",
  ],
  theory: "La relation de conjugaison d'une lentille mince est : 1/OA' − 1/OA = 1/f'.\n" +
          "O est le centre optique, A l'objet, A' l'image.",
  initialState: { components: [], settings: {} },
  steps: [
    {
      id: 1,
      title: 'Placer une source lumineuse',
      instruction: 'Place une source lumineuse sur le canvas.',
      hint: "Glisse 'Source lumineuse' depuis la sidebar",
      validate: { type: 'component-exists', componentType: 'source' },
      onSuccess: 'Source placée.',
      onError:   'Ajoute une source lumineuse depuis la sidebar.',
    },
    {
      id: 2,
      title: 'Ajouter une lentille convergente',
      instruction: 'Ajoute une lentille avec f > 0 (convergente).',
      hint: "Glisse 'Lentille mince' — vérifie que f > 0 dans le panneau propriétés",
      validate: {
        type: 'param-range',
        componentType: 'lens',
        param: 'focalLength',
        min: 1, max: 500,
      },
      onSuccess: 'Lentille convergente placée.',
      onError:   'La lentille doit avoir une distance focale f > 0.',
    },
    {
      id: 3,
      title: 'Placer un écran et simuler',
      instruction: "Place un écran à droite de la lentille et lance la simulation.",
      hint: "Clique sur ▶ Simuler après avoir placé l'écran",
      validate: {
        type: 'all',
        conditions: [
          { type: 'component-exists', componentType: 'screen' },
          { type: 'simulation-running' },
        ],
      },
      onSuccess: "Montage complet. Observe les images conjuguées dans le panneau résultats.",
      onError:   "Il manque l'écran ou la simulation n'est pas lancée.",
    },
  ],
  finalAssessment: {
    question: "Pour f = 50 mm et OA = −200 mm, calcule OA' en mm.",
    type:      'numeric',
    answer:    66.7,
    tolerance: 2.0,
    unit:      'mm',
    hint:      "Utilise 1/OA' = 1/f' + 1/OA",
  },
})

// ─── i18n ─────────────────────────────────────────────────────────

plugin.addI18n('fr', {
  'source.label':          'Source lumineuse',
  'lens.label':            'Lentille mince',
  'mirror.label':          'Miroir plan',
  'prism.label':           'Prisme',
  'screen.label':          'Écran / Détecteur',
  'blocker.label':         'Obstacle opaque',
  'wavelength.label':      "Longueur d'onde (nm)",
  'focalLength.label':     'Distance focale (mm)',
  'refractiveIndex.label': 'Indice de réfraction',
})

plugin.addI18n('en', {
  'source.label':          'Light source',
  'lens.label':            'Thin lens',
  'mirror.label':          'Flat mirror',
  'prism.label':           'Prism',
  'screen.label':          'Screen / Detector',
  'blocker.label':         'Opaque blocker',
  'wavelength.label':      'Wavelength (nm)',
  'focalLength.label':     'Focal length (mm)',
  'refractiveIndex.label': 'Refractive index',
})

plugin.addI18n('ar', {
  'source.label':      'مصدر ضوئي',
  'lens.label':        'عدسة رقيقة',
  'wavelength.label':  'الطول الموجي (نانومتر)',
  'focalLength.label': 'البعد البؤري (مم)',
})

// ─── Settings ────────────────────────────────────────────────────

plugin.addSettings([
  {
    key:     'showConjugateImages',
    label:   'Afficher les images conjuguées',
    type:    'boolean',
    default: true,
  },
  {
    key:     'showIntersectionPoints',
    label:   "Afficher les points d'intersection",
    type:    'boolean',
    default: true,
  },
])

plugin.onLoad(() => {
  console.log('[geo-optics] Plugin chargé')
})
// ─── Moteur JS pur (fallback avant WASM) ─────────────────────────

function runGeoJS(components, options = {}) {
  const secondaryRays = []
  const result  = { rays:[], intersections:[], images:[], durationMs:0 }
  const t0      = performance.now()
  const source  = components.find(c => c.type === 'source')
  const scale = options.scale || 1.0  // passé depuis SimCanvas
  const diamPx = (obs.params?.diameter || 40) / scale
  if (!source)  return result
  if (Math.abs(y - obs.y) > diamPx / 2) {
    // Hors du diamètre physique → passe sans réfraction
  } else {
    // Dans l'ouverture → réfracter
    if (Math.abs(fc) > 1e-10) angle -= (y - obs.y) / fc
    result.intersections.push({ x, y, type:'refraction' })
  }
  // Écran — hauteur en mm → pixels
  const hPx = (obs.params?.height || 80) / scale
  if (Math.abs(y - obs.y) <= hPx / 2) {
    alive = false
    result.intersections.push({ x, y, type:'detection' })
  }

  const p          = source.params || {}
  const wl         = p.wavelength    || 550
  const intensity  = p.intensity     || 1.0
  const sourceType = p.sourceType    || 'parallel'
  const numRays    = options.numRays || 7
  const maxX       = options.rayLength || 1200
    // Blocker — dimensions en mm → pixels
  const wPx = (obs.params?.width  || 10) / scale
  const hPx = (obs.params?.height || 60) / scale
  const rPx = (obs.params?.radius || 30) / scale

  const obstacles = components
    .filter(c => ['lens','mirror','prism','screen','blocker','filter'].includes(c.type))
    .sort((a,b) => a.x - b.x)

  // ── Générer les rayons selon le type de source ──────────────────

  const raysToTrace = buildRays(source, sourceType, p, numRays, wl, intensity)

  for (const { ox, oy, angle: initAngle, wl: rayWL, intensity: rayI } of raysToTrace) {
    let x     = ox
    let y     = oy
    let angle = initAngle
    let alive = true
    const segments = [{ x, y }]

    for (const obs of obstacles) {
      if (!alive) break
      // Rayon continu hors repère de l'obstacle
      if (obs.x <= x) continue

      const dx = obs.x - x
      y        = y + dx * Math.tan(angle)
      x        = obs.x
      segments.push({ x, y })

      switch (obs.type) {

        case 'lens': {
          const f    = obs.params?.focalLength || 50
          const diam = obs.params?.diameter    || 40
          const mat  = obs.params?.material    || 'BK7'
          const n    = refractiveIndex(mat, rayWL)
          const nRef = refractiveIndex(mat, 550)
          const fc   = Math.abs(f) > 1e-10
            ? f * (nRef-1) / Math.max(n-1, 1e-10)
            : f

          if (Math.abs(y - obs.y) > diam * 0.5) {
            // Passe à côté — pas d'interaction
          } else {
            // Coefficients de Fresnel (approximation normale)
            const cosTheta = Math.cos(Math.abs(angle))
            const rs = ((1 - n*cosTheta) / (1 + n*cosTheta)) ** 2
            const rp = ((n - cosTheta)   / (n + cosTheta))   ** 2
            const R  = (rs + rp) / 2   // réflectance (0..1)
            const T  = 1 - R           // transmittance

            // Rayon transmis (réfracté) — continue avec l'intensité T
            if (Math.abs(fc) > 1e-10) angle -= (y - obs.y) / fc
            rayI = rayI * T
            result.intersections.push({ x, y, type:'refraction' })

            // Rayon réfléchi secondaire — si intensité significative
            if (R > 0.01 && rayI * R > 0.05) {
              secondaryRays.push({
                ox:        x,
                oy:        y,
                angle:     -angle,   // réflexion spéculaire
                wl:        rayWL,
                intensity: rayI * R,
              })
            }
          }
          break
        }

        case 'mirror': {
          const a = (obs.params?.angle || 45) * Math.PI / 180
          angle   = 2 * a - angle
          result.intersections.push({ x, y, type:'reflection' })
          break
        }

        case 'prism': {
          const mat  = obs.params?.material  || 'BK7'
          const apex = (obs.params?.apexAngle || 60) * Math.PI / 180
          const n    = refractiveIndex(mat, rayWL)
          const nRef = refractiveIndex(mat, 550)
          angle += (n - nRef) * apex * 3  // dispersion chromatique visible
          result.intersections.push({ x, y, type:'dispersion' })
          break
        }

        case 'filter': {
          const center = obs.params?.centerWL    || 550
          const bw     = obs.params?.bandwidth   || 50
          const sigma  = bw / 2.355
          const T = Math.exp(-((rayWL - center) ** 2) / (2 * sigma * sigma))
          if (T < 0.05) {
            alive = false
            result.intersections.push({ x, y, type:'blocked' })
          } else {
            result.intersections.push({ x, y, type:'refraction' })
          }
          break
        }

        case 'screen': {
          const h = (obs.params?.height || 80) * 0.5
          if (Math.abs(y - obs.y) <= h) {
            alive = false
            result.intersections.push({ x, y, type:'detection' })
          }
          // Hors de la hauteur → continue
          break
        }

        case 'blocker': {
          const shape = obs.params?.shape       || 'rectangle'
          const w     = obs.params?.width       || 10
          const h     = obs.params?.height      || 60
          const r     = obs.params?.radius      || 30
          const refle = obs.params?.reflective  || false
          const n_obs = obs.params?.refractiveIndex || 1.0

          const dy_loc = y - obs.y
          const hit = shape === 'circle'
            ? dy_loc*dy_loc <= r*r
            : shape === 'line'
              ? Math.abs(dy_loc) <= h/2
              : Math.abs(dy_loc) <= h/2   // rectangle

          if (hit) {
            if (refle) {
              angle = -angle
              result.intersections.push({ x, y, type:'reflection' })
            } else if (n_obs > 1.01) {
              const sinT = Math.sin(angle) / n_obs
              if (Math.abs(sinT) <= 1) angle = Math.asin(sinT)
              result.intersections.push({ x, y, type:'refraction' })
            } else {
              alive = false
              result.intersections.push({ x, y, type:'blocked' })
            }
          }
          break
        }
        case 'dichroic-mirror': {
          const cutoff    = obs.params?.cutoffWL  || 550
          const mode      = obs.params?.mode      || 'reflects-below'
          const sharpness = obs.params?.sharpness || 20
          const mirrorAngle = (obs.params?.angle  || 45) * Math.PI / 180

          // Calcul de la transmittance selon la longueur d'onde
          // Transition sigmoïde autour de la longueur d'onde de coupure
          const sigmoid = (wl, cutoff, sharp) => {
            return 1 / (1 + Math.exp(-(wl - cutoff) / (sharp/4)))
          }

          let T, R  // transmittance et réflectance

          switch (mode) {
            case 'reflects-below':
              // Réfléchit les λ < cutoff, transmet les λ > cutoff
              T = sigmoid(rayWL, cutoff, sharpness)
              R = 1 - T
              break
            case 'reflects-above':
              // Réfléchit les λ > cutoff, transmet les λ < cutoff
              T = 1 - sigmoid(rayWL, cutoff, sharpness)
              R = 1 - T
              break
            case 'reflects-band': {
              // Réfléchit une bande autour de cutoff
              const dist = Math.abs(rayWL - cutoff)
              R = Math.exp(-dist*dist / (2*sharpness*sharpness))
              T = 1 - R
              break
            }
            case 'transmits-band': {
              const dist = Math.abs(rayWL - cutoff)
              T = Math.exp(-dist*dist / (2*sharpness*sharpness))
              R = 1 - T
              break
            }
            default: T = 1; R = 0
          }

          if (R > 0.5) {
            // Le rayon est principalement réfléchi
            angle = 2 * mirrorAngle - angle
            result.intersections.push({ x, y, type:'reflection' })
            // Rayon transmis secondaire si T significatif
            if (T > 0.05) {
              secondaryRays.push({
                ox: x, oy: y, angle: angle,
                wl: rayWL, intensity: rayI * T,
              })
            }
            rayI *= R
          } else {
            // Le rayon est principalement transmis
            result.intersections.push({ x, y, type:'refraction' })
            // Rayon réfléchi secondaire si R significatif
            if (R > 0.05) {
              secondaryRays.push({
                ox: x, oy: y,
                angle: 2 * mirrorAngle - angle,
                wl: rayWL, intensity: rayI * R,
              })
            }
            rayI *= T
          }
          break
        }
      }
    }
    for (const sec of secondaryRays) {
      let sx    = sec.ox
      let sy    = sec.oy
      let sang  = sec.angle
      const segs = [{ x: sx, y: sy }]

      // Tracer le rayon réfléchi jusqu'au bord (sans interactions)
      const endX = (options.canvasWidth || 1200)
      const endY = sy + (endX - sx) * Math.tan(sang)
      segs.push({ x: endX, y: endY })

      result.rays.push({
        segments:  segs,
        wl:        sec.wl,
        intensity: sec.intensity,
        secondary: true,   // marqué pour un rendu légèrement différent
      })
    }
    // Terminer le rayon au bord visible (pas à l'infini)
    if (alive) {
      // Bord droit du canvas en coordonnées monde
      const canvasW = options.canvasWidth  || 1200
      const canvasH = options.canvasHeight || 800
      const z       = options.zoom         || { x:1, y:1 }
      const p       = options.pan          || { x:0, y:0 }

      // Coordonnées monde du bord droit visible
      const worldRight  = (canvasW - p.x) / z.x
      const worldTop    = (0      - p.y) / z.y
      const worldBottom = (canvasH - p.y) / z.y

      // Trouver l'intersection du rayon avec les bords
      let endX = worldRight
      let endY = y + (worldRight - x) * Math.tan(angle)

      // Vérifier si le rayon sort par le haut ou le bas avant le bord droit
      if (endY < worldTop) {
        endY = worldTop
        endX = Math.abs(Math.tan(angle)) > 1e-10
          ? x + (worldTop - y) / Math.tan(angle)
          : x
      } else if (endY > worldBottom) {
        endY = worldBottom
        endX = Math.abs(Math.tan(angle)) > 1e-10
          ? x + (worldBottom - y) / Math.tan(angle)
          : x
      }

      // S'assurer qu'on ne dépasse pas les bords
      endX = Math.min(endX, worldRight)
      endX = Math.max(endX, (0 - p.x) / z.x)

      if (endX > x) {
        segments.push({ x: endX, y: endY })
      }
    }

    result.rays.push({ segments, wl: rayWL, intensity: rayI })
  }

  // Images conjuguées
  const lenses = obstacles.filter(c => c.type === 'lens')
  if (lenses.length > 0) {
    let xObj = source.x, yObj = source.y
    for (const lens of lenses) {
      const f = lens.params?.focalLength || 50
      const d = lens.x - xObj
      if (Math.abs(d) < 1e-10 || Math.abs(d - f) < 1e-10) continue
      const di = (d * f) / (d - f)
      const m  = -di / d
      result.images.push({
        x:             lens.x + di,
        y:             lens.y + m * (yObj - lens.y),
        magnification: m,
        real:          di > 0,
        fromLens:      lens.id,
      })
      xObj = lens.x + di
      yObj = lens.y + m * (yObj - lens.y)
    }
  }

  result.durationMs = performance.now() - t0
  return result
}

// ─── Génère les rayons selon le type de source ────────────────────

function buildRays(source, sourceType, p, numRays, wl, intensity) {
  const ox = source.x + 22
  const oy = source.y
  const rays = []

  switch (sourceType) {

    case 'point': {
      // Rayons dans toutes les directions (360° divisé en numRays)
      const spread = Math.PI * 1.4   // ±70° de part et d'autre de l'axe
      for (let i = 0; i < numRays; i++) {
        const angle = -spread/2 + (i / Math.max(numRays-1,1)) * spread
        rays.push({ ox, oy, angle, wl, intensity })
      }
      break
    }

    case 'conical': {
      const alpha  = (p.coneAngle || 15) * Math.PI / 180
      const spread = p.beamDiameter || 40
      for (let i = 0; i < numRays; i++) {
        const t      = numRays > 1 ? i / (numRays-1) : 0.5
        const offY   = (t - 0.5) * spread
        const angle  = (t - 0.5) * alpha * 2
        rays.push({ ox, oy: oy + offY, angle, wl, intensity })
      }
      break
    }

    case 'extended': {
      // Chaque point de la source étendue émet un rayon horizontal
      const h = p.sourceHeight || 40
      for (let i = 0; i < numRays; i++) {
        const t    = numRays > 1 ? i / (numRays-1) : 0.5
        const offY = (t - 0.5) * h
        rays.push({ ox, oy: oy + offY, angle: 0, wl, intensity })
      }
      break
    }

    case 'gaussian': {
      const w0   = p.waist      || 20
      const divR = (p.divergence || 0.5) * Math.PI / 180
      for (let i = 0; i < numRays; i++) {
        const t    = numRays > 1 ? i / (numRays-1) : 0.5
        const u    = (t - 0.5) * 2.5  // -1.25 à +1.25 sigma
        const offY = u * w0
        // Profil gaussien → intensité variable
        const iRay = intensity * Math.exp(-u*u)
        const angle = offY * divR / Math.max(w0, 1)
        rays.push({ ox, oy: oy + offY, angle, wl, intensity: iRay })
      }
      break
    }

    case 'fiber_output': {
      const NA      = p.numericalAperture || 0.12
      const thetaM  = Math.asin(Math.min(NA, 0.99))
      for (let i = 0; i < numRays; i++) {
        const t     = numRays > 1 ? i / (numRays-1) : 0.5
        const angle = -thetaM + t * thetaM * 2
        rays.push({ ox, oy, angle, wl, intensity })
      }
      break
    }

    case 'polychromatic': {
      // 7 longueurs d'onde → spectre visible complet
      const wavelengths = [405, 436, 487, 546, 587, 623, 694]
      const spread      = 50
      const perWL       = Math.max(1, Math.floor(numRays / wavelengths.length))
      for (const w of wavelengths) {
        for (let i = 0; i < perWL; i++) {
          const t    = perWL > 1 ? i / (perWL-1) : 0.5
          const offY = (t - 0.5) * spread
          rays.push({ ox, oy: oy + offY, angle: 0, wl: w, intensity })
        }
      }
      break
    }

    case 'led': {
      // Spectre gaussien centré sur λ₀
      const bw      = p.ledBandwidth || 30
      const sigma   = bw / 2.355
      const wls     = Array.from({length:5}, (_,i) => wl + (i-2)*bw/2)
      const spread  = p.beamDiameter || 40
      for (const w of wls) {
        const relI = Math.exp(-((w - wl) ** 2) / (2 * sigma * sigma))
        const n    = Math.max(1, Math.floor(numRays / wls.length))
        for (let i = 0; i < n; i++) {
          const t    = n > 1 ? i/(n-1) : 0.5
          const offY = (t - 0.5) * spread
          rays.push({ ox, oy: oy+offY, angle:0, wl:w,
            intensity: intensity * relI })
        }
      }
      break
    }

    case 'spectral_lamp': {
      // Raies atomiques exactes
      const lampLines = {
        sodium:   [{ wl:589.0, I:1.0 }, { wl:589.6, I:0.98 }],
        mercury:  [{ wl:404.7, I:0.35},{ wl:435.8, I:1.0 },
                   { wl:546.1, I:0.85},{ wl:578.0, I:0.6 }],
        helium:   [{ wl:447.1, I:0.45},{ wl:501.6, I:0.55},
                   { wl:587.6, I:1.0 },{ wl:667.8, I:0.7 }],
        hydrogen: [{ wl:656.3, I:1.0 },{ wl:486.1, I:0.56},
                   { wl:434.0, I:0.30},{ wl:410.2, I:0.16}],
        neon:     [{ wl:585.2, I:0.7 },{ wl:614.3, I:0.85},
                   { wl:640.2, I:1.0 },{ wl:692.9, I:0.55}],
      }
      const lines  = lampLines[p.lampElement || 'sodium'] || lampLines.sodium
      const spread = 30
      for (const line of lines) {
        const n = Math.max(1, Math.floor(numRays / lines.length))
        for (let i = 0; i < n; i++) {
          const t    = n > 1 ? i/(n-1) : 0.5
          const offY = (t - 0.5) * spread
          rays.push({ ox, oy: oy+offY, angle:0,
            wl: line.wl, intensity: intensity * line.I })
        }
      }
      break
    }

    case 'blackbody': {
      // Loi de Planck → intensités relatives sur spectre visible
      const T    = p.temperature || 3000
      const wls  = [420, 470, 520, 570, 620, 670, 720]
      const spread = p.beamDiameter || 50
      const planck = (w) => {
        const x = 2898000 / (T * w)
        return x > 50 ? 0 : 1 / (Math.exp(x) - 1 + 1e-10)
      }
      const maxP = Math.max(...wls.map(planck))
      const perW = Math.max(1, Math.floor(numRays / wls.length))
      for (const w of wls) {
        const relI = planck(w) / maxP
        for (let i = 0; i < perW; i++) {
          const t    = perW > 1 ? i/(perW-1) : 0.5
          const offY = (t - 0.5) * spread
          rays.push({ ox, oy: oy+offY, angle:0,
            wl: w, intensity: intensity * relI })
        }
      }
      break
    }

    default:
      // Laser parallèle (parallel)
      for (let i = 0; i < numRays; i++) {
        const t    = numRays > 1 ? i / (numRays-1) : 0.5
        const offY = (t - 0.5) * (p.beamDiameter || 60)
        rays.push({ ox, oy: oy + offY, angle: 0, wl, intensity })
      }
  }

  return rays
}

// ─── Indice de réfraction Cauchy ─────────────────────────────────

function refractiveIndex(material, wl_nm) {
  const wl = wl_nm / 1000  // nm → µm
  const params = {
    'BK7':          [1.5168, 0.00420],
    'Fused Silica': [1.4580, 0.00354],
    'Sapphire':     [1.7550, 0.01080],
    'ZnSe':         [2.4360, 0.09000],
    'CaF2':         [1.4260, 0.00270],
  }
  const [a, b] = params[material] || [1.5168, 0.00420]
  return a + b / (wl * wl)
}

// Indice de réfraction Cauchy
function refractiveIndex(material, wl_nm) {
  const wl = wl_nm / 1000
  const params = {
    'BK7':          [1.5168, 0.00420],
    'Fused Silica': [1.4580, 0.00354],
    'Sapphire':     [1.7550, 0.01080],
    'ZnSe':         [2.4360, 0.09000],
    'CaF2':         [1.4260, 0.00270],
  }
  const [a, b] = params[material] || [1.5, 0.004]
  return a + b / (wl * wl)
}
export default plugin

