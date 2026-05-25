import { LuxPlugin } from '../../../core/plugin-api/index.js'
import EMPanel       from './EMPanel.jsx'

const plugin = new LuxPlugin({
  id:          '@luxlab/em',
  name:        'Électromagnétisme (FDTD)',
  version:     '1.0.0',
  author:      'LuxLab Team',
  license:     'free',
  description: 'Simulation FDTD 2D des équations de Maxwell.',
  dependencies:['@luxlab/geo-optics'],
})

plugin.addComponent({
  type:     'fdtd-source',
  label:    'Source EM',
  icon:     '〜',
  moduleId: '@luxlab/em',
  category: 'Électromagnétisme',
  defaultParams: {
    wavelength: 550,
    gridSize:   128,
    steps:      400,
    sourceX:    0.2,
    sourceY:    0.5,
    waveform:   'sinusoidal',
  },
  paramsDef: [
    { key:'wavelength', label:'λ (nm)',   type:'range', min:380, max:780, step:10 },
    { key:'gridSize',   label:'Grille N', type:'select', options:['64','128','256'] },
    { key:'steps',      label:'Pas de temps', type:'range', min:100, max:1000, step:50 },
    { key:'waveform',   label:'Forme d\'onde', type:'select',
      options:['sinusoidal','gaussian','pulse'] },
    { key:'sourceX', label:'Position X (0-1)', type:'range', min:0.1, max:0.9, step:0.05 },
    { key:'sourceY', label:'Position Y (0-1)', type:'range', min:0.1, max:0.9, step:0.05 },
  ],
  simulate: (p) => ({
    type:'fdtd-source', wl:p.wavelength,
    gridSize:parseInt(p.gridSize)||128,
    steps:p.steps, sourceX:p.sourceX, sourceY:p.sourceY,
  }),
  render: () => ({ shape:'source', color:'#d35400', icon:'〜' }),
})

plugin.addComponent({
  type:     'fdtd-obstacle',
  label:    'Obstacle EM',
  icon:     '⬛',
  moduleId: '@luxlab/em',
  category: 'Électromagnétisme',
  defaultParams: {
    x1: 0.45, y1: 0.2, x2: 0.5, y2: 0.8,
    refractiveIndex: 1.5,
  },
  paramsDef: [
    { key:'x1', label:'X gauche (0-1)',  type:'range', min:0.1, max:0.9, step:0.05 },
    { key:'y1', label:'Y haut (0-1)',    type:'range', min:0.1, max:0.9, step:0.05 },
    { key:'x2', label:'X droit (0-1)',   type:'range', min:0.1, max:0.9, step:0.05 },
    { key:'y2', label:'Y bas (0-1)',     type:'range', min:0.1, max:0.9, step:0.05 },
    { key:'refractiveIndex', label:'Indice n',
      type:'range', min:1.0, max:4.0, step:0.1 },
  ],
  simulate: (p) => ({ type:'fdtd-obstacle', ...p }),
  render:   ()  => ({ shape:'rect', color:'#d35400', icon:'⬛' }),
})

plugin.addComponent({
  type:     'fdtd-detector',
  label:    'Détecteur EM',
  icon:     '▣',
  moduleId: '@luxlab/em',
  category: 'Électromagnétisme',
  defaultParams: { detX: 0.8, detY: 0.5 },
  paramsDef: [
    { key:'detX', label:'X (0-1)', type:'range', min:0.1, max:0.9, step:0.05 },
    { key:'detY', label:'Y (0-1)', type:'range', min:0.1, max:0.9, step:0.05 },
  ],
  simulate: (p) => ({ type:'fdtd-detector', x:p.detX, y:p.detY }),
  render:   ()  => ({ shape:'rect', color:'#d35400', icon:'▣' }),
})

plugin.addEngine({
  id:   '@luxlab/em/engine',
  name: 'Moteur FDTD',

  // Ne prend en charge QUE les composants EM — pas les composants geo
  canHandle: (components) =>
    components.some(c => c.type === 'fdtd-source')
    && !components.some(c => c.type === 'source'),
    // ← si source classique présente, laisser geo-optics gérer

  run: async (components, options) => {
    const result = {
      rays:[], intersections:[], images:[],
      emResults: null, durationMs:0,
    }

    const src = components.find(c => c.type === 'fdtd-source')
    if (!src) return result

    const obs = components.find(c => c.type === 'fdtd-obstacle')

    const params = {
      grid_size:  parseInt(src.params?.gridSize) || 128,
      wavelength: src.params?.wavelength || 550,
      steps:      src.params?.steps      || 400,
      source_x:   src.params?.sourceX    || 0.2,
      source_y:   src.params?.sourceY    || 0.5,
      obstacle:   obs ? {
        x1: obs.params?.x1 || 0.45,
        y1: obs.params?.y1 || 0.2,
        x2: obs.params?.x2 || 0.5,
        y2: obs.params?.y2 || 0.8,
        refractive_index: obs.params?.refractiveIndex || 1.5,
      } : null,
    }

    try {
      const { bridge } = await import('../../../core/SimulationBridge.js')
      if (bridge.isReady) {
        console.log('[EM] Lancement FDTD via WASM...')
        const fdtdResult = await bridge.runFDTD(params)
        console.log('[EM] FDTD terminé:', fdtdResult.duration_ms?.toFixed(1), 'ms')
        result.emResults  = fdtdResult
        result.durationMs = fdtdResult.duration_ms || 0
        return result
      }
    } catch (err) {
      console.warn('[EM] WASM échoué, fallback JS:', err.message)
    }

    // Fallback JS
    console.log('[EM] Fallback JS FDTD...')
    result.emResults  = runFDTDFallback(params)
    result.durationMs = result.emResults.duration_ms
    return result
  },

  renderResult: () => {},
})

plugin.addPanel({
  id:        '@luxlab/em/panel',
  title:     'FDTD EM',
  icon:      '〜',
  position:  'right',
  component: EMPanel,
})

plugin.addTemplate({
  id:          'fdtd-diffraction',
  title:       'Diffraction EM (FDTD)',
  description: 'Onde électromagnétique + obstacle diélectrique. FDTD 2D.',
  level:       'avancé',
  tags:        ['FDTD', 'Maxwell', 'diffraction', 'EM'],
  certified:   true,
  components: [
    { id:'fdtd-src-1', type:'fdtd-source',   x:80,  y:220,
      params:{ wavelength:550, gridSize:'128', steps:400,
               sourceX:0.15, sourceY:0.5, waveform:'sinusoidal' } },
    { id:'fdtd-obs-1', type:'fdtd-obstacle', x:280, y:220,
      params:{ x1:0.45, y1:0.25, x2:0.5, y2:0.75,
               refractiveIndex:1.5 } },
    { id:'fdtd-det-1', type:'fdtd-detector', x:480, y:220,
      params:{ detX:0.8, detY:0.5 } },
  ],
})

plugin.addI18n('fr', {
  'fdtd-source.label':   'Source EM',
  'fdtd-obstacle.label': 'Obstacle EM',
  'fdtd-detector.label': 'Détecteur EM',
})

export default plugin

// ─── Fallback FDTD JS ─────────────────────────────────────────────

function runFDTDFallback({ grid_size, wavelength, steps, source_x, source_y }) {
  const n  = Math.min(grid_size, 64)  // JS limité à petites grilles
  const t0 = performance.now()

  const ez = new Float32Array(n * n)
  const hx = new Float32Array(n * n)
  const hy = new Float32Array(n * n)
  const sc = 0.7

  const sx = Math.floor(source_x * n)
  const sy = Math.floor(source_y * n)
  const k  = 2 * Math.PI / (wavelength / 10)

  for (let t = 0; t < Math.min(steps, 200); t++) {
    for (let j = 0; j < n-1; j++) {
      for (let i = 0; i < n;   i++) {
        hx[j*n+i] -= sc * (ez[(j+1)*n+i] - ez[j*n+i])
      }
    }
    for (let j = 0; j < n;   j++) {
      for (let i = 0; i < n-1; i++) {
        hy[j*n+i] += sc * (ez[j*n+i+1] - ez[j*n+i])
      }
    }
    for (let j = 1; j < n-1; j++) {
      for (let i = 1; i < n-1; i++) {
        ez[j*n+i] += sc*(hy[j*n+i]-hy[j*n+i-1]-hx[j*n+i]+hx[(j-1)*n+i])
      }
    }
    if (sx<n && sy<n) {
      const env = t < 30 ? t/30 : 1
      ez[sy*n+sx] += Math.sin(k*t) * env
    }
    for (let j=0;j<n;j++) { ez[j*n]=ez[j*n+1]; ez[j*n+n-1]=ez[j*n+n-2] }
    for (let i=0;i<n;i++) { ez[i]=ez[n+i]; ez[(n-1)*n+i]=ez[(n-2)*n+i] }
  }

  const maxVal = Math.max(...ez.map(Math.abs), 1e-10)
  const field  = Array.from(ez).map(v => v / maxVal)

  return {
    field, grid_size: n, max_val: maxVal,
    duration_ms: performance.now() - t0,
  }
}