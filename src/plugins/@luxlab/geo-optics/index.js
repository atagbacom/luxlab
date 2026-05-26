import { LuxPlugin }                        from '../../../core/plugin-api/index.js'
import GeoResultsPanel                      from './GeoResultsPanel.jsx'
import { wavelengthToCSS, wavelengthToCSSFast } from '../../../core/colorScience'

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
    parallel:'✦', point:'✸', conical:'▷', extended:'▬',
    gaussian:'⊙', fiber_output:'〜', polychromatic:'✺',
    led:'◉', spectral_lamp:'⚡', blackbody:'☀',
  }
  return icons[sourceType] || '✦'
}

// ─── Composants ──────────────────────────────────────────────────

plugin.addComponent({
  type:'source', label:'Source lumineuse', icon:'✦',
  moduleId:'@luxlab/geo-optics', category:'Sources',
  defaultParams: {
    wavelength:550, intensity:1.0, sourceType:'parallel',
    coherence:'high', polarization:'none', beamDiameter:60,
    coneAngle:10, sourceHeight:40, waist:20, divergence:0.5,
    numericalAperture:0.12, ledBandwidth:30,
    lampElement:'sodium', temperature:3000,
  },
  paramsDef: [
    { key:'sourceType',        label:'Type de source',         type:'select',
      options:['parallel','point','conical','extended','gaussian',
               'fiber_output','polychromatic','led','spectral_lamp','blackbody'] },
    { key:'wavelength',        label:"Longueur d'onde (nm)",   type:'range', min:380, max:780, step:1 },
    { key:'intensity',         label:'Intensité (W/m²)',       type:'range', min:0,   max:10,  step:0.1 },
    { key:'coherence',         label:'Cohérence',              type:'select', options:['high','medium','low'] },
    { key:'polarization',      label:'Polarisation',           type:'select', options:['none','linear','circular','elliptical'] },
    { key:'beamDiameter',      label:'Diamètre faisceau (px)', type:'range', min:5,   max:200, step:5 },
    { key:'sourceHeight',      label:'Hauteur source (px)',    type:'range', min:5,   max:200, step:5 },
    { key:'waist',             label:'Waist w₀ (px)',          type:'range', min:2,   max:100, step:1 },
    { key:'divergence',        label:'Divergence (°)',         type:'range', min:0,   max:20,  step:0.1 },
    { key:'numericalAperture', label:'Ouverture numérique',    type:'range', min:0.05,max:0.9, step:0.01 },
    { key:'ledBandwidth',      label:'Largeur bande LED (nm)', type:'range', min:5,   max:100, step:5 },
    { key:'lampElement',       label:'Élément (lampe)',        type:'select', options:['sodium','mercury','helium','hydrogen','neon'] },
    { key:'temperature',       label:'Température (K)',        type:'range', min:1000,max:10000,step:100 },
    { key:'coneAngle',         label:'Angle du cône (°)',      type:'range', min:1,   max:60,  step:1 },
  ],
  simulate: (params, ctx) => ({
    type:'ray-source', origin:ctx?.position,
    wl:params.wavelength, I:params.intensity, sourceType:params.sourceType,
  }),
  render: (props) => ({
    shape:'source', icon:sourceIcon(props?.params?.sourceType),
    color:'#e67e22', sourceType:props?.params?.sourceType,
  }),
})

plugin.addComponent({
  type:'lens', label:'Lentille mince', icon:'◎',
  moduleId:'@luxlab/geo-optics', category:'Éléments optiques',
  defaultParams: { focalLength:50, diameter:40, material:'BK7', coating:'none' },
  paramsDef: [
    { key:'focalLength', label:'Distance focale (mm)', type:'range', min:-500, max:500, step:1 },
    { key:'diameter',    label:'Diamètre (mm)',         type:'range', min:5,   max:200, step:1 },
    { key:'material',    label:'Matériau',              type:'select', options:['BK7','Fused Silica','Sapphire','ZnSe','CaF2'] },
    { key:'coating',     label:'Traitement AR',         type:'select', options:['none','VIS','NIR','BBAR'] },
  ],
  simulate: (params, ctx) => ({ type:'thin-lens', position:ctx?.position, f:params.focalLength, d:params.diameter }),
  render:   (props) => ({ shape:'lens', color:'#2980b9', height:(props?.params?.diameter||40)*0.8 }),
})

plugin.addComponent({
  type:'mirror', label:'Miroir plan', icon:'⌒',
  moduleId:'@luxlab/geo-optics', category:'Éléments optiques',
  defaultParams: { angle:45, reflectance:0.98, coating:'aluminium' },
  paramsDef: [
    { key:'angle',       label:'Angle (°)',    type:'range', min:0,   max:90,  step:0.5 },
    { key:'reflectance', label:'Réflectance',  type:'range', min:0.5, max:1.0, step:0.01 },
    { key:'coating',     label:'Revêtement',   type:'select', options:['aluminium','or','argent','diélectrique'] },
  ],
  simulate: (params, ctx) => ({ type:'mirror', position:ctx?.position, angle:params.angle, R:params.reflectance }),
  render: (props) => ({
  shape:      'mirror',
  color:      '#bdc3c7',
  angle:      props?.params?.angle || 45,
  coating:    props?.params?.coating || 'aluminium',
}),
})

plugin.addComponent({
  type:'prism', label:'Prisme', icon:'▽',
  moduleId:'@luxlab/geo-optics', category:'Éléments optiques',
  defaultParams: { apexAngle:60, material:'BK7', orientation:0 },
  paramsDef: [
    { key:'apexAngle',   label:'Angle sommet (°)', type:'range', min:10, max:90,  step:1 },
    { key:'material',    label:'Matériau',          type:'select', options:['BK7','Fused Silica','Sapphire','ZnSe','CaF2'] },
    { key:'orientation', label:'Orientation (°)',   type:'range', min:0,  max:360, step:1 },
  ],
  simulate: (params, ctx) => ({ type:'prism', position:ctx?.position, A:params.apexAngle, material:params.material }),
  render:   ()    => ({ shape:'triangle', color:'#8e44ad' }),
})

plugin.addComponent({
  type:'screen', label:'Écran / Détecteur', icon:'▪',
  moduleId:'@luxlab/geo-optics', category:'Détecteurs',
  defaultParams: { height:80, sensitivity:1.0, detectorType:'screen' },
  paramsDef: [
    { key:'height',       label:'Hauteur (mm)',  type:'range', min:10, max:300, step:5 },
    { key:'sensitivity',  label:'Sensibilité',   type:'range', min:0,  max:1,   step:0.1 },
    { key:'detectorType', label:'Type',          type:'select', options:['screen','CCD','photodiode','eye'] },
  ],
  simulate: (params, ctx) => ({ type:'screen', position:ctx?.position }),
  render:   (props) => ({ shape:'screen', color:'#16a085', height:(props?.params?.height||80)*0.8 }),
})

plugin.addComponent({
  type:'filter', label:'Filtre spectral', icon:'▨',
  moduleId:'@luxlab/geo-optics', category:'Éléments optiques',
  defaultParams: { centerWL:550, bandwidth:50, transmittance:1.0 },
  paramsDef: [
    { key:'centerWL',      label:'λ centrale (nm)',       type:'range', min:380, max:780, step:1 },
    { key:'bandwidth',     label:'Bande passante (nm)',   type:'range', min:5,   max:200, step:5 },
    { key:'transmittance', label:'Transmittance max',     type:'range', min:0,   max:1,   step:0.05 },
  ],
  simulate: (params, ctx) => ({ type:'filter', position:ctx?.position, centerWL:params.centerWL, bandwidth:params.bandwidth }),
  render:   (props)  => ({ shape:'filter', color:wavelengthToCSS(props?.params?.centerWL||550) }),
})

plugin.addComponent({
  type:'blocker', label:'Obstacle opaque', icon:'▬',
  moduleId:'@luxlab/geo-optics', category:'Éléments optiques',
  defaultParams: { shape:'rectangle', width:10, height:60, radius:30, angle:0, reflective:false, refractiveIndex:1.0 },
  paramsDef: [
    { key:'shape',            label:'Forme',           type:'select', options:['rectangle','circle','line'] },
    { key:'width',            label:'Largeur (px)',    type:'range', min:2,  max:200, step:2 },
    { key:'height',           label:'Hauteur (px)',    type:'range', min:2,  max:400, step:2 },
    { key:'radius',           label:'Rayon (px)',      type:'range', min:5,  max:200, step:5 },
    { key:'angle',            label:'Angle (°)',       type:'range', min:0,  max:180, step:1 },
    { key:'reflective',       label:'Réfléchissant',   type:'boolean' },
    { key:'refractiveIndex',  label:'Indice n',        type:'range', min:1,  max:4,   step:0.05 },
  ],
  simulate: (params, ctx) => ({
    type:'blocker', position:ctx?.position,
    shape:params.shape, width:params.width, height:params.height,
    radius:params.radius, angle:params.angle,
    reflective:params.reflective, refractiveIndex:params.refractiveIndex,
  }),
  render: () => ({ shape:'rect', color:'#2c3e50' }),
})

plugin.addComponent({
  type:'dichroic-mirror', label:'Miroir dichroïque', icon:'◈',
  moduleId:'@luxlab/geo-optics', category:'Éléments optiques',
  defaultParams: { cutoffWL:550, mode:'reflects-below', angle:45, sharpness:20 },
  paramsDef: [
    { key:'cutoffWL',  label:'λ de coupure (nm)',   type:'range', min:400, max:700, step:5 },
    { key:'mode',      label:'Comportement',         type:'select', options:['reflects-below','reflects-above','reflects-band','transmits-band'] },
    { key:'angle',     label:'Angle (°)',            type:'range', min:0, max:90, step:1 },
    { key:'sharpness', label:'Netteté du filtre',    type:'range', min:5, max:100, step:5 },
  ],
  simulate: (params, ctx) => ({
    type:'dichroic-mirror', position:ctx?.position,
    cutoffWL:params.cutoffWL, mode:params.mode, angle:params.angle,
  }),
render: (props) => ({
  shape:    'mirror',
  color:    wavelengthToCSSFast(props?.params?.cutoffWL || 550),
  angle:    props?.params?.angle || 45,
  dichroic: true,
  cutoffWL: props?.params?.cutoffWL || 550,
}),
})

// ─── Moteur physique ──────────────────────────────────────────────

plugin.addEngine({
  id:   '@luxlab/geo-optics/engine',
  name: 'Ray Tracer Géométrique (WASM)',

  canHandle: (components) =>
    components.some(c =>
      ['source','lens','mirror','prism','screen','blocker','filter','dichroic-mirror'].includes(c.type)
    ),

  run: async (components, options) => {
    try {
      const { bridge } = await import('../../../core/SimulationBridge.js')
      if (bridge.isReady) return await bridge.runSimulation(components, options)
    } catch { /* fallback */ }
    return runGeoJS(components, options)
  },

  renderResult: (ctx2d, result, options) => {
    if (!result?.rays) return
    const rs = options?.renderSettings || { cie:true, glow:true, hdr:false, glowBlur:4 }

    for (const ray of result.rays) {
      const color     = rs.cie ? wavelengthToCSS(ray.wl) : wavelengthToCSSFast(ray.wl)
      const intensity = ray.intensity ?? 1.0

      ctx2d.strokeStyle = color
      ctx2d.lineWidth   = ray.secondary ? 0.8 : 1.3
      ctx2d.globalAlpha = Math.min(0.9, 0.3 + intensity * 0.6)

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

    const ptColors = {
      refraction:'#2980b9', reflection:'#e67e22', dispersion:'#8e44ad',
      detection:'#27ae60', blocked:'#e74c3c',
    }
    for (const pt of (result.intersections || [])) {
      ctx2d.beginPath()
      ctx2d.arc(pt.x, pt.y, 3, 0, Math.PI*2)
      ctx2d.fillStyle = ptColors[pt.type] || '#7f8c8d'
      ctx2d.fill()
    }
    for (const img of (result.images || [])) {
      ctx2d.beginPath()
      ctx2d.arc(img.x, img.y, 5, 0, Math.PI*2)
      ctx2d.strokeStyle = img.real ? '#27ae60' : '#f39c12'
      ctx2d.lineWidth   = 1.5
      ctx2d.setLineDash(img.real ? [] : [4, 3])
      ctx2d.stroke()
      ctx2d.setLineDash([])
      ctx2d.fillStyle = '#7f8c8d'
      ctx2d.font      = '9px Courier New'
      ctx2d.fillText(`m=${img.magnification.toFixed(2)}`, img.x+8, img.y-5)
    }
  },
})

// ─── Panel, Templates, Expériences, i18n, Settings ───────────────

plugin.addPanel({
  id:'@luxlab/geo-optics/results', title:'Résultats', icon:'◎',
  position:'right', component:GeoResultsPanel,
})

plugin.addTemplate({
  id:'telescope-galileo', title:'Télescope de Galilée',
  description:'Système afocal. G = −f_obj / f_oeil.',
  level:'intermédiaire', tags:['télescope','afocal','lentilles'], certified:true,
  components:[
    { id:'src-1', type:'source', x:60,  y:220, params:{ wavelength:550, intensity:1.0, coherence:'low', polarization:'none', sourceType:'parallel' } },
    { id:'obj-1', type:'lens',   x:220, y:220, params:{ focalLength:200, diameter:80, material:'BK7', coating:'VIS' } },
    { id:'eye-1', type:'lens',   x:420, y:220, params:{ focalLength:25,  diameter:20, material:'BK7', coating:'none' } },
    { id:'scr-1', type:'screen', x:560, y:220, params:{ height:60, sensitivity:1.0, detectorType:'eye' } },
  ],
})

// ─── TP Fibre Optique ─────────────────────────────────────────────
plugin.addTemplate({
  id:          'tp-fibre-optique',
  title:       'TP — Fibre optique',
  description: 'Propagation guidée dans une fibre. Angle d\'acceptance et ouverture numérique.',
  level:       'intermédiaire',
  tags:        ['fibre','optique','ouverture numérique','guidage'],
  certified:   true,
  components: [
    {
      id:'src-1', type:'source', x:60, y:220,
      params:{
        wavelength:850, intensity:1.0,
        sourceType:'fiber_output',
        numericalAperture:0.22,
        coherence:'high', polarization:'none',
      },
    },
    {
      id:'lens-1', type:'lens', x:200, y:220,
      params:{ focalLength:20, diameter:30, material:'Fused Silica', coating:'NIR' },
    },
    {
      id:'blocker-1', type:'blocker', x:320, y:220,
      params:{
        shape:'rectangle', width:8, height:20,
        reflective:false, refractiveIndex:1.46,
        angle:0,
      },
    },
    {
      id:'lens-2', type:'lens', x:440, y:220,
      params:{ focalLength:20, diameter:30, material:'Fused Silica', coating:'NIR' },
    },
    {
      id:'screen-1', type:'screen', x:580, y:220,
      params:{ height:60, sensitivity:0.9, detectorType:'photodiode' },
    },
  ],
})

// ─── TP Lumière Blanche + Prisme ──────────────────────────────────
plugin.addTemplate({
  id:          'tp-dispersion-prismatique',
  title:       'TP — Dispersion prismatique',
  description: 'Décomposition de la lumière blanche par un prisme BK7. Spectre arc-en-ciel.',
  level:       'débutant',
  tags:        ['prisme','dispersion','lumière blanche','arc-en-ciel'],
  certified:   true,
  components: [
    {
      id:'src-1', type:'source', x:60, y:220,
      params:{
        wavelength:550, intensity:1.5,
        sourceType:'polychromatic',
        beamDiameter:30,
        coherence:'low',
      },
    },
    {
      id:'prism-1', type:'prism', x:260, y:220,
      params:{ apexAngle:60, material:'BK7', orientation:0 },
    },
    {
      id:'screen-1', type:'screen', x:500, y:300,
      params:{ height:200, sensitivity:1.0, detectorType:'screen' },
    },
  ],
})

// ─── TP Corps Noir ────────────────────────────────────────────────
plugin.addTemplate({
  id:          'tp-corps-noir',
  title:       'TP — Rayonnement du corps noir',
  description: 'Spectre thermique à 3000K vs 6000K. Influence de T sur la couleur.',
  level:       'intermédiaire',
  tags:        ['corps noir','Planck','température','spectre'],
  certified:   true,
  components: [
    {
      id:'src-1', type:'source', x:60, y:160,
      params:{
        wavelength:550, intensity:1.0,
        sourceType:'blackbody', temperature:3000,
        beamDiameter:40,
      },
    },
    {
      id:'src-2', type:'source', x:60, y:300,
      params:{
        wavelength:550, intensity:1.0,
        sourceType:'blackbody', temperature:6000,
        beamDiameter:40,
      },
    },
    {
      id:'prism-1', type:'prism', x:280, y:160,
      params:{ apexAngle:45, material:'BK7', orientation:0 },
    },
    {
      id:'prism-2', type:'prism', x:280, y:300,
      params:{ apexAngle:45, material:'BK7', orientation:0 },
    },
    {
      id:'screen-1', type:'screen', x:500, y:160,
      params:{ height:120, sensitivity:1.0, detectorType:'screen' },
    },
    {
      id:'screen-2', type:'screen', x:500, y:300,
      params:{ height:120, sensitivity:1.0, detectorType:'screen' },
    },
  ],
})

plugin.addTemplate({
  id:'simple-diverging', title:'Lentille divergente',
  description:'Image virtuelle — relation de conjugaison avec f < 0.',
  level:'débutant', tags:['lentille','divergente','image virtuelle'], certified:true,
  components:[
    { id:'src-1', type:'source', x:60,  y:220, params:{ wavelength:550, intensity:1.0, coherence:'high', polarization:'none', sourceType:'parallel' } },
    { id:'div-1', type:'lens',   x:300, y:220, params:{ focalLength:-80, diameter:50, material:'BK7', coating:'none' } },
    { id:'scr-1', type:'screen', x:500, y:220, params:{ height:100, sensitivity:1.0, detectorType:'screen' } },
  ],
})

plugin.addExperience({
  id:'exp-conjugate', title:"Relation conjuguée d'une lentille",
  description:"Vérifier la relation 1/OA' − 1/OA = 1/f' expérimentalement.",
  estimatedDuration:'60min',
  objectives:[
    "Vérifier la relation de conjugaison",
    "Mesurer la distance focale d'une lentille",
    "Tracer le graphe 1/OA' = f(1/OA)",
  ],
  theory:"La relation de conjugaison d'une lentille mince est : 1/OA' − 1/OA = 1/f'.\nO est le centre optique, A l'objet, A' l'image.",
  initialState:{ components:[], settings:{} },
  steps:[
    {
      id:1, title:'Placer une source lumineuse',
      instruction:'Place une source lumineuse sur le canvas.',
      hint:"Glisse 'Source lumineuse' depuis la sidebar",
      validate:{ type:'component-exists', componentType:'source' },
      onSuccess:'Source placée.', onError:'Ajoute une source lumineuse depuis la sidebar.',
    },
    {
      id:2, title:'Ajouter une lentille convergente',
      instruction:'Ajoute une lentille avec f > 0 (convergente).',
      hint:"Glisse 'Lentille mince' — vérifie que f > 0 dans le panneau propriétés",
      validate:{ type:'param-range', componentType:'lens', param:'focalLength', min:1, max:500 },
      onSuccess:'Lentille convergente placée.', onError:'La lentille doit avoir f > 0.',
    },
    {
      id:3, title:'Placer un écran et simuler',
      instruction:"Place un écran à droite de la lentille et lance la simulation.",
      hint:"Clique sur ▶ Simuler après avoir placé l'écran",
      validate:{ type:'all', conditions:[
        { type:'component-exists', componentType:'screen' },
        { type:'simulation-running' },
      ]},
      onSuccess:"Montage complet. Observe les images conjuguées dans le panneau résultats.",
      onError:"Il manque l'écran ou la simulation n'est pas lancée.",
    },
  ],
  finalAssessment:{
    question:"Pour f = 50 mm et OA = −200 mm, calcule OA' en mm.",
    type:'numeric', answer:66.7, tolerance:2.0, unit:'mm',
    hint:"Utilise 1/OA' = 1/f' + 1/OA",
  },
})

plugin.addExperience({
  id:               'exp-fibre-optique',
  title:            'Fibre optique — Ouverture numérique',
  description:      'Mesurer l\'angle d\'acceptance d\'une fibre par variation de l\'angle de la source.',
  estimatedDuration:'45min',
  objectives: [
    'Comprendre la notion d\'ouverture numérique (NA)',
    'Observer la propagation guidée dans la fibre',
    'Mesurer l\'angle d\'acceptance expérimentalement',
  ],
  theory:
    'Une fibre optique guide la lumière par réflexion totale interne. '
  + 'L\'ouverture numérique NA = n·sin(θ_max) définit l\'angle d\'acceptance. '
  + 'Seuls les rayons entrant dans le cône d\'acceptance sont guidés.',
  initialState: { components:[], settings:{} },
  steps: [
    {
      id:1, title:'Source fibre',
      instruction:'Glisse une source de type "fiber_output" sur le canvas.',
      hint:"Glisse 'Source lumineuse' → sourceType = 'fiber_output'",
      validate:{ type:'component-exists', componentType:'source' },
      onSuccess:'Source fibre placée.',
      onError:'Ajoute une source lumineuse avec type fiber_output.',
    },
    {
      id:2, title:'NA entre 0.1 et 0.3',
      instruction:'Configure l\'ouverture numérique entre 0.1 et 0.3.',
      hint:'Sélectionne la source → slider "Ouverture numérique" dans les propriétés',
      validate:{
        type:'param-range', componentType:'source',
        param:'numericalAperture', min:0.1, max:0.3,
      },
      onSuccess:'NA configurée. Le cône d\'acceptance est visible.',
      onError:'Règle NA entre 0.1 et 0.3.',
    },
    {
      id:3, title:'Lentille de collimation',
      instruction:'Ajoute une lentille convergente courte (f entre 10 et 30 mm).',
      hint:'Glisse "Lentille mince" → f entre 10 et 30 mm',
      validate:{
        type:'param-range', componentType:'lens',
        param:'focalLength', min:10, max:30,
      },
      onSuccess:'Lentille de collimation ajoutée.',
      onError:'Ajoute une lentille avec f entre 10 et 30 mm.',
    },
    {
      id:4, title:'Simuler et observer',
      instruction:'Lance la simulation et observe le faisceau collimaté.',
      validate:{ type:'simulation-running' },
      onSuccess:'Le faisceau divergent est collimté par la lentille.',
      onError:'Clique sur ▶ Simuler.',
    },
  ],
  finalAssessment:{
    question:'Pour NA = 0.22, quel est l\'angle d\'acceptance θ en degrés ? (sin⁻¹(NA))',
    type:'numeric', answer:12.7, tolerance:1.0, unit:'°',
    hint:'θ = arcsin(NA) = arcsin(0.22) ≈ 12.7°',
  },
})

plugin.addI18n('fr', {
  'source.label':'Source lumineuse', 'lens.label':'Lentille mince',
  'mirror.label':'Miroir plan', 'prism.label':'Prisme',
  'screen.label':'Écran / Détecteur', 'blocker.label':'Obstacle opaque',
  "wavelength.label":"Longueur d'onde (nm)", 'focalLength.label':'Distance focale (mm)',
})
plugin.addI18n('en', {
  'source.label':'Light source', 'lens.label':'Thin lens',
  'mirror.label':'Flat mirror', 'prism.label':'Prism',
  'screen.label':'Screen / Detector', 'blocker.label':'Opaque blocker',
  'wavelength.label':'Wavelength (nm)', 'focalLength.label':'Focal length (mm)',
})
plugin.addI18n('ar', {
  'source.label':'مصدر ضوئي', 'lens.label':'عدسة رقيقة',
  "wavelength.label":'الطول الموجي (نانومتر)', 'focalLength.label':'البعد البؤري (مم)',
})

plugin.addSettings([
  { key:'showConjugateImages',    label:'Afficher les images conjuguées',       type:'boolean', default:true },
  { key:'showIntersectionPoints', label:"Afficher les points d'intersection",   type:'boolean', default:true },
])

plugin.onLoad(() => console.log('[geo-optics] Plugin chargé'))

// ─── Moteur JS pur ────────────────────────────────────────────────
function runGeoJS(components, options = {}) {
  const result        = { rays:[], intersections:[], images:[], durationMs:0 }
  const secondaryRays = []
  const t0            = performance.now()

  // ← TOUTES les sources, pas juste la première
  const sources = components.filter(c => c.type === 'source')
  if (sources.length === 0) return result

  const scale   = options.scale || 1.0
  const numRays = options.numRays || 7

  const obstacles = components
    .filter(c => ['lens','mirror','prism','screen','blocker','filter','dichroic-mirror'].includes(c.type))
    .sort((a, b) => a.x - b.x)

  // ← Boucle sur chaque source
  for (const source of sources) {
    const sp         = source.params || {}
    const wl         = sp.wavelength    || 550
    const intensity  = sp.intensity     || 1.0
    const sourceType = sp.sourceType    || 'parallel'

    const raysToTrace = buildRays(source, sourceType, sp, numRays, wl, intensity)

    for (const { ox, oy, angle: initAngle, wl: rayWL, intensity: initIntensity } of raysToTrace) {
      let x          = ox
      let y          = oy
      let angle      = initAngle
      let rayI       = initIntensity   // ← let pour permettre la réassignation
      let alive      = true
      const segments = [{ x, y }]

    for (const obs of obstacles) {
      if (!alive) break
      if (obs.x <= x) continue

      const dx = obs.x - x
      y        = y + dx * Math.tan(angle)
      x        = obs.x
      segments.push({ x, y })

      switch (obs.type) {

        case 'lens': {
          const f       = obs.params?.focalLength || 50
          const diam    = obs.params?.diameter    || 40
          const mat     = obs.params?.material    || 'BK7'
          const n       = refractiveIndex(mat, rayWL)
          const nRef    = refractiveIndex(mat, 550)
          const fc      = Math.abs(f) > 1e-10 ? f*(nRef-1)/Math.max(n-1,1e-10) : f
          const halfD   = diam * 0.5

          if (Math.abs(y - obs.y) <= halfD) {
            const cosT = Math.cos(Math.abs(angle))
            const rs   = ((1-n*cosT)/(1+n*cosT))**2
            const rp   = ((n-cosT)  /(n+cosT))  **2
            const R    = (rs+rp)/2
            const T    = 1 - R

            if (Math.abs(fc) > 1e-10) angle -= (y - obs.y) / fc
            rayI *= T
            result.intersections.push({ x, y, type:'refraction' })

            if (R > 0.01 && rayI > 0.05) {
              secondaryRays.push({ ox:x, oy:y, angle:-angle, wl:rayWL, intensity:rayI*R })
            }
          }
          // Hors du diamètre → passe sans interaction
          break
        }

        case 'mirror': {
          const angleDeg = obs.params?.angle || 45
          const R        = obs.params?.reflectance || 0.98

          // Normale du miroir (perpendiculaire à sa surface)
          // Si le miroir est à 45°, sa normale est à 45° de l'axe X
          const normalAngle = angleDeg * Math.PI / 180
          const nx = Math.sin(normalAngle)   // composante X de la normale
          const ny = -Math.cos(normalAngle)  // composante Y

          // Angle du rayon incident
          const dx = Math.cos(angle)
          const dy = Math.sin(angle)

          // Réflexion : d_r = d - 2(d·n)n
          const dot   = dx*nx + dy*ny
          const rx    = dx - 2*dot*nx
          const ry    = dy - 2*dot*ny
          const reflectedAngle = Math.atan2(ry, rx)

          angle  = reflectedAngle
          rayI  *= R
          result.intersections.push({ x, y, type:'reflection' })
          break
        }

        case 'prism': {
          const mat  = obs.params?.material   || 'BK7'
          const apex = (obs.params?.apexAngle || 60)*Math.PI/180
          const n    = refractiveIndex(mat, rayWL)
          const nRef = refractiveIndex(mat, 550)
          angle += (n-nRef)*apex*3
          result.intersections.push({ x, y, type:'dispersion' })
          break
        }

        case 'filter': {
          const center = obs.params?.centerWL    || 550
          const bw     = obs.params?.bandwidth   || 50
          const sigma  = bw/2.355
          const T      = Math.exp(-((rayWL-center)**2)/(2*sigma*sigma))
          if (T < 0.05) {
            alive = false
            result.intersections.push({ x, y, type:'blocked' })
          } else {
            result.intersections.push({ x, y, type:'refraction' })
          }
          break
        }

        case 'screen': {
          const screenH      = (obs.params?.height      || 80)  / scale
          const sensitivity  = obs.params?.sensitivity  ?? 1.0
          const detectorType = obs.params?.detectorType || 'screen'

          if (Math.abs(y - obs.y) <= screenH / 2) {
            alive = false

            // La sensibilité réduit l'intensité détectée
            const detectedI = rayI * sensitivity

            // Type d'écran affecte la couleur du point de détection
            const detectionColor = {
              'screen':     'detection',
              'CCD':        'detection-ccd',
              'photodiode': 'detection-pd',
              'eye':        'detection-eye',
            }[detectorType] || 'detection'

            // On stocke l'intensité détectée pour l'affichage
            result.intersections.push({
              x, y,
              type:      detectionColor,
              intensity: detectedI,
              wl:        rayWL,
            })
          }
          break
        }

        case 'blocker': {
          const bShape  = obs.params?.shape          || 'rectangle'
          const blockerW = (obs.params?.width  || 10) / scale
          const blockerH = (obs.params?.height || 60) / scale
          const blockerR = (obs.params?.radius || 30) / scale
          const refle   = obs.params?.reflective      || false
          const nObs    = obs.params?.refractiveIndex  || 1.0
          const dyLoc   = y - obs.y

          const hit = bShape === 'circle'
            ? dyLoc*dyLoc <= blockerR*blockerR
            : Math.abs(dyLoc) <= blockerH/2

          if (hit) {
            if (refle) {
              angle = -angle
              result.intersections.push({ x, y, type:'reflection' })
            } else if (nObs > 1.01) {
              const sinT = Math.sin(angle)/nObs
              if (Math.abs(sinT)<=1) angle = Math.asin(sinT)
              result.intersections.push({ x, y, type:'refraction' })
            } else {
              alive = false
              result.intersections.push({ x, y, type:'blocked' })
            }
          }
          break
        }

        case 'dichroic-mirror': {
          const cutoff      = obs.params?.cutoffWL  || 550
          const mode        = obs.params?.mode      || 'reflects-below'
          const sharpness   = obs.params?.sharpness || 20
          const mirrorAngle = (obs.params?.angle    || 45)*Math.PI/180

          const sigmoid = (wl, c0, sh) => 1/(1+Math.exp(-(wl-c0)/(sh/4)))

          let T, R
          if (mode === 'reflects-below')  { T = sigmoid(rayWL,cutoff,sharpness); R = 1-T }
          else if (mode === 'reflects-above') { T = 1-sigmoid(rayWL,cutoff,sharpness); R = 1-T }
          else if (mode === 'reflects-band') {
            const d = Math.abs(rayWL-cutoff)
            R = Math.exp(-d*d/(2*sharpness*sharpness)); T = 1-R
          } else {
            const d = Math.abs(rayWL-cutoff)
            T = Math.exp(-d*d/(2*sharpness*sharpness)); R = 1-T
          }

          if (R > 0.5) {
            angle = 2*mirrorAngle - angle
            result.intersections.push({ x, y, type:'reflection' })
            if (T > 0.05) secondaryRays.push({ ox:x, oy:y, angle, wl:rayWL, intensity:rayI*T })
            rayI *= R
          } else {
            result.intersections.push({ x, y, type:'refraction' })
            if (R > 0.05) secondaryRays.push({ ox:x, oy:y, angle:2*mirrorAngle-angle, wl:rayWL, intensity:rayI*R })
            rayI *= T
          }
          break
        }
      }
    }

    // Terminer le rayon au bord visible
    if (alive) {
      const canvasW   = options.canvasWidth  || 1200
      const canvasH   = options.canvasHeight || 800
      const zx        = options.zoom?.x || 1
      const zy        = options.zoom?.y || 1
      const panX      = options.pan?.x  || 0
      const panY      = options.pan?.y  || 0
      const worldRight  = (canvasW - panX) / zx
      const worldTop    = (0       - panY) / zy
      const worldBottom = (canvasH - panY) / zy

      let endX = worldRight
      let endY = y + (worldRight-x)*Math.tan(angle)

      if (endY < worldTop) {
        endY = worldTop
        endX = Math.abs(Math.tan(angle))>1e-10 ? x+(worldTop-y)/Math.tan(angle) : x
      } else if (endY > worldBottom) {
        endY = worldBottom
        endX = Math.abs(Math.tan(angle))>1e-10 ? x+(worldBottom-y)/Math.tan(angle) : x
      }
      endX = Math.min(endX, worldRight)
      if (endX > x) segments.push({ x:endX, y:endY })
    }

    result.rays.push({ segments, wl:rayWL, intensity:rayI })
  }
}

  // Rayons réfléchis secondaires — APRÈS la boucle principale
  for (const sec of secondaryRays) {
    const canvasW = options.canvasWidth || 1200
    const endX    = canvasW
    const endY    = sec.oy + (endX-sec.ox)*Math.tan(sec.angle)
    result.rays.push({
      segments: [{ x:sec.ox, y:sec.oy }, { x:endX, y:endY }],
      wl: sec.wl, intensity: sec.intensity, secondary:true,
    })
  }
    // Images conjuguées — prendre la première source comme objet
  const lenses = obstacles.filter(c => c.type === 'lens')
  if (lenses.length > 0 && sources.length > 0) {
    let xObj = sources[0].x, yObj = sources[0].y

    for (const lens of lenses) {
      const f = lens.params?.focalLength||50
      const d = lens.x-xObj
      if (Math.abs(d)<1e-10 || Math.abs(d-f)<1e-10) continue
      const di = (d*f)/(d-f)
      const m  = -di/d
      result.images.push({
        x:lens.x+di, y:lens.y+m*(yObj-lens.y),
        magnification:m, real:di>0, fromLens:lens.id,
      })
      xObj = lens.x+di; yObj = lens.y+m*(yObj-lens.y)
    }
  }

  result.durationMs = performance.now()-t0
  return result
}


// ─── buildRays ────────────────────────────────────────────────────

function buildRays(source, sourceType, p, numRays, wl, intensity) {
  const ox = source.x+22, oy = source.y
  const rays = []

  switch (sourceType) {
    case 'point': {
      const spread = Math.PI*1.4
      for (let i=0;i<numRays;i++) {
        const angle = -spread/2+(i/Math.max(numRays-1,1))*spread
        rays.push({ ox, oy, angle, wl, intensity })
      }
      break
    }
    case 'conical': {
      const alpha = (p.coneAngle||15)*Math.PI/180
      const sp    = p.beamDiameter||40
      for (let i=0;i<numRays;i++) {
        const t = numRays>1?i/(numRays-1):0.5
        rays.push({ ox, oy:oy+(t-0.5)*sp, angle:(t-0.5)*alpha*2, wl, intensity })
      }
      break
    }
    case 'extended': {
      const h = p.sourceHeight||40
      for (let i=0;i<numRays;i++) {
        const t = numRays>1?i/(numRays-1):0.5
        rays.push({ ox, oy:oy+(t-0.5)*h, angle:0, wl, intensity })
      }
      break
    }
    case 'gaussian': {
      const w0=p.waist||20, divR=(p.divergence||0.5)*Math.PI/180
      for (let i=0;i<numRays;i++) {
        const t=numRays>1?i/(numRays-1):0.5, u=(t-0.5)*2.5
        const offY=u*w0
        rays.push({ ox, oy:oy+offY, angle:offY*divR/Math.max(w0,1),
          wl, intensity:intensity*Math.exp(-u*u) })
      }
      break
    }
    case 'fiber_output': {
      const NA=p.numericalAperture||0.12, thetaM=Math.asin(Math.min(NA,0.99))
      for (let i=0;i<numRays;i++) {
        const t=numRays>1?i/(numRays-1):0.5
        rays.push({ ox, oy, angle:-thetaM+t*thetaM*2, wl, intensity })
      }
      break
    }
    case 'polychromatic': {
      const wls=[405,436,487,546,587,623,694], sp=50
      const perWL=Math.max(1,Math.floor(numRays/wls.length))
      for (const w of wls) {
        for (let i=0;i<perWL;i++) {
          const t=perWL>1?i/(perWL-1):0.5
          rays.push({ ox, oy:oy+(t-0.5)*sp, angle:0, wl:w, intensity })
        }
      }
      break
    }
    case 'led': {
      const bw=p.ledBandwidth||30, sigma=bw/2.355
      const wls=Array.from({length:5},(_,i)=>wl+(i-2)*bw/2)
      const sp=p.beamDiameter||40
      for (const w of wls) {
        const relI=Math.exp(-((w-wl)**2)/(2*sigma*sigma))
        const n=Math.max(1,Math.floor(numRays/wls.length))
        for (let i=0;i<n;i++) {
          const t=n>1?i/(n-1):0.5
          rays.push({ ox, oy:oy+(t-0.5)*sp, angle:0, wl:w, intensity:intensity*relI })
        }
      }
      break
    }
    case 'spectral_lamp': {
      const lampLines = {
        sodium:  [{wl:589.0,I:1.0},{wl:589.6,I:0.98}],
        mercury: [{wl:404.7,I:0.35},{wl:435.8,I:1.0},{wl:546.1,I:0.85},{wl:578.0,I:0.6}],
        helium:  [{wl:447.1,I:0.45},{wl:501.6,I:0.55},{wl:587.6,I:1.0},{wl:667.8,I:0.7}],
        hydrogen:[{wl:656.3,I:1.0},{wl:486.1,I:0.56},{wl:434.0,I:0.30},{wl:410.2,I:0.16}],
        neon:    [{wl:585.2,I:0.7},{wl:614.3,I:0.85},{wl:640.2,I:1.0},{wl:692.9,I:0.55}],
      }
      const lines=lampLines[p.lampElement||'sodium']||lampLines.sodium
      for (const line of lines) {
        const n=Math.max(1,Math.floor(numRays/lines.length))
        for (let i=0;i<n;i++) {
          const t=n>1?i/(n-1):0.5
          rays.push({ ox, oy:oy+(t-0.5)*30, angle:0, wl:line.wl, intensity:intensity*line.I })
        }
      }
      break
    }
    case 'blackbody': {
      const T=p.temperature||3000
      const wls=[420,470,520,570,620,670,720]
      const sp=p.beamDiameter||50
      const planck=w=>{ const x=2898000/(T*w); return x>50?0:1/(Math.exp(x)-1+1e-10) }
      const maxP=Math.max(...wls.map(planck))
      const perW=Math.max(1,Math.floor(numRays/wls.length))
      for (const w of wls) {
        for (let i=0;i<perW;i++) {
          const t=perW>1?i/(perW-1):0.5
          rays.push({ ox, oy:oy+(t-0.5)*sp, angle:0, wl:w, intensity:intensity*planck(w)/maxP })
        }
      }
      break
    }
    default: {
      // parallel
      for (let i=0;i<numRays;i++) {
        const t=numRays>1?i/(numRays-1):0.5
        rays.push({ ox, oy:oy+(t-0.5)*(p.beamDiameter||60), angle:0, wl, intensity })
      }
    }
  }
  return rays
}

// ─── Indice de réfraction Cauchy (une seule définition) ───────────

function refractiveIndex(material, wl_nm) {
  const wl = wl_nm/1000
  const table = {
    'BK7':[1.5168,0.00420], 'Fused Silica':[1.4580,0.00354],
    'Sapphire':[1.7550,0.01080], 'ZnSe':[2.4360,0.09000], 'CaF2':[1.4260,0.00270],
  }
  const [a,b] = table[material] || [1.5168,0.00420]
  return a + b/(wl*wl)
}

export default plugin