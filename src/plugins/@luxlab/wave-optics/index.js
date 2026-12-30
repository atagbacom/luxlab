import { LuxPlugin } from '../../../core/plugin-api/index.js'
import WaveResultsPanel from './WaveResultsPanel.jsx'

const plugin = new LuxPlugin({
  id:           '@luxlab/wave-optics',
  name:         'Optique Ondulatoire',
  version:      '1.0.0',
  author:       'LuxLab Team',
  license:      'free',
  description:  'Interférences, diffraction, polarisation.',
  dependencies: ['@luxlab/geo-optics'],
})

// ─── Composants ──────────────────────────────────────────────────

plugin.addComponent({
  type:     'slit2',
  label:    'Fentes de Young',
  icon:     '⫿',
  moduleId: '@luxlab/wave-optics',
  category: 'Interférences', level: 'beginner',
  defaultParams: {
    separation:     0.5,
    slitWidth:      0.1,
    screenDistance: 300,
  },
  paramsDef: [
    {
      key:'separation', label:'Séparation d (mm)',
      type:'range', min:0.05, max:5, step:0.05,
    },
    {
      key:'slitWidth', label:'Largeur fente a (mm)',
      type:'range', min:0.01, max:1, step:0.01,
    },
    {
      key:'screenDistance', label:'Distance écran D (mm)',
      type:'range', min:50, max:1000, step:10,
    },
  ],
  simulate: (params, ctx) => ({
    type:     'slit2',
    position: ctx?.position,
    d:        params.separation,
    a:        params.slitWidth,
    D:        params.screenDistance,
  }),
  render: () => ({ shape:'slit', color:'#2980b9' }),
})

plugin.addComponent({
  type:     'grating',
  label:    'Réseau de diffraction',
  icon:     '|||',
  moduleId: '@luxlab/wave-optics',
  category: 'Diffraction', level: 'l2',
  defaultParams: {
    spacing:    600,
    maxOrder:   3,
  },
  paramsDef: [
    {
      key:'spacing', label:'Pas (t/mm)',
      type:'range', min:100, max:3000, step:50,
    },
    {
      key:'maxOrder', label:'Ordre max affiché',
      type:'range', min:1, max:5, step:1,
    },
  ],
  simulate: (params, ctx) => ({
    type:    'grating',
    position: ctx?.position,
    d:       1e6 / params.spacing,
  }),
  render: () => ({ shape:'grating', color:'#2980b9' }),
})

plugin.addComponent({
  type:     'polarizer',
  label:    'Polariseur',
  icon:     '↕',
  moduleId: '@luxlab/wave-optics',
  category: 'Polarisation', level: 'beginner',
  defaultParams: {
    angle:         0,
    transmittance: 1.0,
  },
  paramsDef: [
    {
      key:'angle', label:'Angle (°)',
      type:'range', min:0, max:180, step:1,
    },
    {
      key:'transmittance', label:'Transmittance',
      type:'range', min:0, max:1, step:0.01,
    },
  ],
  simulate: (params, ctx) => ({
    type:    'polarizer',
    position: ctx?.position,
    theta:   params.angle,
    T:       params.transmittance,
  }),
  render: () => ({ shape:'rect', color:'#2980b9' }),
})

plugin.addComponent({
  type:     'beamsplitter',
  label:    'Séparateur de faisceau',
  icon:     '⊡',
  moduleId: '@luxlab/wave-optics',
  category: 'Interférences', level: 'l2',
  defaultParams: {
    ratio: 0.5,
  },
  paramsDef: [
    {
      key:'ratio', label:'Ratio R/T',
      type:'range', min:0.1, max:0.9, step:0.05,
    },
  ],
  simulate: (params, ctx) => ({
    type:    'beamsplitter',
    position: ctx?.position,
    R:       params.ratio,
    T:       1 - params.ratio,
  }),
  render: () => ({ shape:'rect', color:'#2980b9' }),
})

// ─── Panneau résultats ────────────────────────────────────────────

plugin.addPanel({
  id:        '@luxlab/wave-optics/results',
  title:     'Ondulatoire',
  icon:      '≈',
  position:  'right',
  component: WaveResultsPanel,
})

// ─── Templates ───────────────────────────────────────────────────

plugin.addTemplate({
  id:          'young-fringes',
  title:       'Fentes de Young',
  description: 'Franges d\'interférence. λ = 632 nm, d = 0.5 mm.',
  level:       'débutant',
  tags:        ['interférences', 'Young', 'franges'],
  certified:   true,
  components: [
    { id:'src-1',  type:'source', x:80,  y:220,
      params:{ wavelength:632, intensity:1.0, coherence:'high', polarization:'none' } },
    { id:'slit-1', type:'slit2',  x:280, y:220,
      params:{ separation:0.5, slitWidth:0.1, screenDistance:300 } },
    { id:'scr-1',  type:'screen', x:580, y:220,
      params:{ height:160, sensitivity:1.0, detectorType:'screen' } },
  ],
})

plugin.addTemplate({
  id:          'grating-spectrum',
  title:       'Réseau de diffraction',
  description: 'Diffraction d\'une source monochromatique. 600 t/mm.',
  level:       'intermédiaire',
  tags:        ['diffraction', 'réseau', 'spectre'],
  certified:   true,
  components: [
    { id:'src-1',  type:'source',  x:80,  y:220,
      params:{ wavelength:550, intensity:1.0, coherence:'high', polarization:'none' } },
    { id:'grat-1', type:'grating', x:300, y:220,
      params:{ spacing:600, maxOrder:3 } },
    { id:'scr-1',  type:'screen',  x:540, y:220,
      params:{ height:200, sensitivity:1.0, detectorType:'screen' } },
  ],
})

// Les TP guidés de Young et de Malus sont dans src/experience/tp/.

// ─── TP Loi de Malus ──────────────────────────────────────────────
plugin.addTemplate({
  id:          'tp-malus',
  title:       'TP — Loi de Malus',
  description: 'Deux polariseurs croisés. I = I₀·cos²(θ). Visualiser l\'extinction.',
  level:       'débutant',
  tags:        ['Malus','polarisation','polariseur','cosinus'],
  certified:   true,
  components: [
    {
      id:'src-1', type:'source', x:60, y:220,
      params:{
        wavelength:550, intensity:2.0,
        sourceType:'parallel',
        coherence:'high', polarization:'none',
        beamDiameter:40,
      },
    },
    {
      id:'pol-1', type:'polarizer', x:220, y:220,
      params:{ angle:0, transmittance:1.0 },
    },
    {
      id:'pol-2', type:'polarizer', x:380, y:220,
      params:{ angle:45, transmittance:1.0 },
    },
    {
      id:'screen-1', type:'screen', x:540, y:220,
      params:{ height:80, sensitivity:1.0, detectorType:'photodiode' },
    },
  ],
})

plugin.addI18n('fr', {
  'slit2.label':       'Fentes de Young',
  'grating.label':     'Réseau de diffraction',
  'polarizer.label':   'Polariseur',
  'separation.label':  'Séparation d (mm)',
  'screenDistance.label': 'Distance écran D (mm)',
})

plugin.addI18n('en', {
  'slit2.label':       'Double slit',
  'grating.label':     'Diffraction grating',
  'polarizer.label':   'Polarizer',
  'separation.label':  'Slit separation d (mm)',
  'screenDistance.label': 'Screen distance D (mm)',
})

export default plugin

