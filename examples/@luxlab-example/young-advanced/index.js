/**
 * @luxlab-example/young-advanced
 *
 * Plugin d'exemple LuxLab — Fentes de Young avancées
 *
 * Démontre :
 * - Utilisation du moteur WASM via bridge.computeYoung()
 * - Fallback JS si WASM non disponible
 * - Panel résultats avec graphe Canvas2D
 * - Expérience guidée complète avec question finale numérique
 * - Multiple types de validation dans les étapes
 */

import { LuxPlugin } from '../../../core/plugin-api/index.js'
import { wavelengthToCSS } from '../../../core/colorScience.js'

// ─── Panel résultats ──────────────────────────────────────────────
// Note : dans un .luxpkg standalone, utiliser React via window.React
// En développement local (dans src/plugins/), importer normalement

let React
try {
  React = (await import('react'))
} catch {
  React = window.React
}

const { useRef, useEffect, useState } = React

function YoungAdvPanel({ results, components, isRunning }) {
  const canvasRef = useRef(null)
  const wr        = results?.waveResults

  useEffect(() => {
    const cvs = canvasRef.current
    if (!cvs) return

    const ctx = cvs.getContext('2d')
    const W   = cvs.width
    const H   = cvs.height

    ctx.clearRect(0, 0, W, H)
    ctx.fillStyle = '#0a0a0f'
    ctx.fillRect(0, 0, W, H)

    if (!wr?.youngProfile?.length) return

    const source = components?.find(c => c.type === 'source')
    const wl     = source?.params?.wavelength || 550
    const color  = wavelengthToCSS(wl)

    // Profil d'intensité
    const profile = wr.youngProfile

    // Remplissage coloré sous la courbe
    ctx.beginPath()
    profile.forEach((pt, i) => {
      const x = (i / (profile.length - 1)) * W
      const y = H - Math.max(0, pt.I ?? pt.i ?? 0) * (H - 4) - 2
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
    })
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath()
    ctx.fillStyle = `${color}22`
    ctx.fill()

    // Ligne du profil
    ctx.beginPath()
    ctx.strokeStyle = color
    ctx.lineWidth   = 1.5
    ctx.shadowColor = color
    ctx.shadowBlur  = 4
    profile.forEach((pt, i) => {
      const x = (i / (profile.length - 1)) * W
      const y = H - Math.max(0, pt.I ?? pt.i ?? 0) * (H - 4) - 2
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
    })
    ctx.stroke()
    ctx.shadowBlur = 0

    // Axes
    ctx.strokeStyle = '#333'
    ctx.lineWidth   = 0.5
    ctx.beginPath()
    ctx.moveTo(W/2, 0); ctx.lineTo(W/2, H)
    ctx.moveTo(0, H/2); ctx.lineTo(W, H/2)
    ctx.stroke()

    // Labels
    ctx.fillStyle = '#555'
    ctx.font      = '8px Courier New'
    ctx.fillText('-y', 2, H - 2)
    ctx.fillText('+y', W - 14, H - 2)
    ctx.fillText('I', 2, 10)

  }, [wr, components])

  if (!isRunning && !wr) {
    return React.createElement('div', {
      style: { padding:12, fontSize:10, color:'var(--lb-hint)', textAlign:'center' }
    }, 'Ajoute une source + fentes de Young et lance la simulation')
  }

  return React.createElement('div', { style: { padding:'10px 12px' } },
    React.createElement('div', {
      style: { fontSize:9, letterSpacing:'.6px', color:'var(--lb-muted)', marginBottom:8 }
    }, 'PROFIL D\'INTENSITÉ — YOUNG'),

    React.createElement('canvas', {
      ref:   canvasRef,
      width: 186,
      height:80,
      style: { width:'100%', borderRadius:4, display:'block', marginBottom:10,
               border:'1px solid var(--lb-border)', background:'#0a0a0f' }
    }),

    wr?.interfrange && React.createElement('div', {
      style: { display:'flex', justifyContent:'space-between',
        fontSize:10, marginBottom:4 }
    },
      React.createElement('span', { style:{ color:'var(--lb-muted)' } }, 'Interfrange i'),
      React.createElement('span', { style:{ color:'var(--lb-text)',
        fontFamily:'var(--font-mono)', fontWeight:600 } },
        `${(wr.interfrange * 1000).toFixed(3)} µm`
      )
    ),

    wr?.youngProfile && React.createElement('div', {
      style: { display:'flex', justifyContent:'space-between',
        fontSize:10, marginBottom:4 }
    },
      React.createElement('span', { style:{ color:'var(--lb-muted)' } }, 'Points calculés'),
      React.createElement('span', { style:{ color:'var(--lb-text)',
        fontFamily:'var(--font-mono)' } }, wr.youngProfile.length)
    ),

    wr?.maxOrder?.length && React.createElement('div', {
      style: { marginTop:8 }
    },
      React.createElement('div', {
        style: { fontSize:9, color:'var(--lb-muted)', marginBottom:6,
          letterSpacing:'.5px' }
      }, 'MAXIMA (angles en °)'),
      ...wr.maxOrder.slice(0, 5).map((angle, i) =>
        React.createElement('div', {
          key: i,
          style: { display:'flex', justifyContent:'space-between',
            fontSize:9, padding:'2px 0', borderBottom:'1px solid var(--lb-border)' }
        },
          React.createElement('span', { style:{ color:'var(--lb-muted)' } },
            `Ordre ${i - Math.floor(wr.maxOrder.length/2)}`),
          React.createElement('span', { style:{ color:'var(--lb-text)',
            fontFamily:'var(--font-mono)' } }, `${angle?.toFixed(3)}°`)
        )
      )
    )
  )
}

// ─── Plugin ───────────────────────────────────────────────────────

const plugin = new LuxPlugin({
  id:           '@luxlab-example/young-advanced',
  name:         'Young avancé (exemple WASM)',
  version:      '1.0.0',
  author:       'LuxLab Community',
  license:      'MIT',
  description:  'Fentes de Young avec moteur WASM et profil d\'intensité coloré. Exemple d\'utilisation du bridge.',
  dependencies: ['@luxlab/geo-optics', '@luxlab/wave-optics'],
})

// Réutilise les composants existants — ce plugin n'en ajoute pas de nouveau
// Il ajoute seulement un panel et des templates

plugin.addEngine({
  id:   '@luxlab-example/young-advanced/engine',
  name: 'Young Avancé (WASM)',

  canHandle: (components) =>
    components.some(c => c.type === 'slit2') &&
    components.some(c => c.type === 'source'),

  run: async (components, options) => {
    const result = {
      rays:[], intersections:[], images:[],
      waveResults:{}, durationMs:0,
    }

    const source = components.find(c => c.type === 'source')
    const slit   = components.find(c => c.type === 'slit2')
    if (!source || !slit) return result

    const wl = source.params?.wavelength || 550

    // ── Essayer le WASM d'abord ──────────────────────────────────
    try {
      const { bridge } = await import('../../../core/SimulationBridge.js')

      if (bridge.isReady) {
        const youngResult = await bridge.computeYoung({
          wavelength:      wl,
          slit_separation: slit.params?.separation     || 0.5,
          slit_width:      slit.params?.slitWidth      || 0.1,
          screen_distance: slit.params?.screenDistance || 300,
          half_height:     12,
          steps:           600,   // plus de résolution que le défaut
        })

        result.waveResults.youngProfile = youngResult.profile
          .map(p => ({ y: p.y, I: p.i }))
        result.waveResults.interfrange  = youngResult.interfrange
        result.waveResults.maxOrder     = youngResult.max_order

        console.log('[young-advanced] ✓ WASM utilisé')
        return result
      }
    } catch (err) {
      console.warn('[young-advanced] WASM non disponible, fallback JS:', err.message)
    }

    // ── Fallback JS ───────────────────────────────────────────────
    result.waveResults = computeYoungJS({
      wl,
      d:     slit.params?.separation     || 0.5,
      a:     slit.params?.slitWidth      || 0.1,
      D:     slit.params?.screenDistance || 300,
      steps: 400,
    })

    console.log('[young-advanced] ✓ Fallback JS utilisé')
    return result
  },

  renderResult: () => {},  // rendu dans YoungAdvPanel
})

plugin.addPanel({
  id:        '@luxlab-example/young-advanced/panel',
  title:     'Young avancé',
  icon:      '≈',
  position:  'right',
  component: YoungAdvPanel,
})

plugin.addTemplate({
  id:          'young-adv-green',
  title:       'Young — Laser vert 532nm',
  description: 'Fentes de Young classiques avec laser Nd:YAG 532nm. Profil haute résolution.',
  level:       'débutant',
  tags:        ['Young', 'interférences', 'laser', 'vert'],
  certified:   false,
  components: [
    {
      id: 'src-1', type: 'source', x: 80, y: 220,
      params: {
        wavelength: 532, intensity: 1.0,
        sourceType: 'parallel', coherence: 'high',
        polarization: 'none', beamDiameter: 50,
      },
    },
    {
      id: 'slit-1', type: 'slit2', x: 300, y: 220,
      params: { separation: 0.5, slitWidth: 0.1, screenDistance: 300 },
    },
    {
      id: 'scr-1', type: 'screen', x: 540, y: 220,
      params: { height: 160, sensitivity: 1.0, detectorType: 'screen' },
    },
  ],
})

plugin.addTemplate({
  id:          'young-adv-comparison',
  title:       'Young — Comparaison rouge / bleu',
  description: 'Deux fentes de Young avec λ différentes. Observer l\'effect sur l\'interfrange.',
  level:       'intermédiaire',
  tags:        ['Young', 'λ', 'comparaison', 'interfrange'],
  certified:   false,
  components: [
    {
      id: 'src-1', type: 'source', x: 80, y: 160,
      params: {
        wavelength: 650, intensity: 1.0,
        sourceType: 'parallel', coherence: 'high',
        beamDiameter: 40,
      },
    },
    {
      id: 'slit-1', type: 'slit2', x: 300, y: 160,
      params: { separation: 0.5, slitWidth: 0.1, screenDistance: 300 },
    },
    {
      id: 'src-2', type: 'source', x: 80, y: 300,
      params: {
        wavelength: 450, intensity: 1.0,
        sourceType: 'parallel', coherence: 'high',
        beamDiameter: 40,
      },
    },
    {
      id: 'slit-2', type: 'slit2', x: 300, y: 300,
      params: { separation: 0.5, slitWidth: 0.1, screenDistance: 300 },
    },
    {
      id: 'scr-1', type: 'screen', x: 540, y: 220,
      params: { height: 200, sensitivity: 1.0, detectorType: 'screen' },
    },
  ],
})

plugin.addExperience({
  id:               'exp-young-wasm',
  title:            'Mesure de λ par les fentes de Young (WASM)',
  description:      'Déterminer la longueur d\'onde d\'un laser par la mesure de l\'interfrange. Calcul WASM haute résolution.',
  estimatedDuration:'60min',
  objectives: [
    'Observer les franges d\'interférence haute résolution',
    'Mesurer l\'interfrange i dans le profil',
    'Calculer λ = i·d/D',
    'Vérifier l\'influence de d sur i',
    'Valider par calcul numérique',
  ],
  theory:
    'Deux fentes séparées de d (mm), éclairées par une source cohérente'
    + ' de longueur d\'onde λ (nm), produisent sur un écran à distance D (mm)'
    + ' des franges d\'interfrange i = λD/d (en mm).'
    + ' Le profil d\'intensité suit I(y) = sinc²(β)·cos²(δ)'
    + ' où β = πa·sinθ/λ et δ = πd·sinθ/λ.',
  initialState: { components: [], settings: {} },
  steps: [
    {
      id:          1,
      title:       'Source laser rouge',
      instruction: 'Place une source laser rouge (λ entre 620 et 660 nm).',
      hint:        'Glisse "Source lumineuse" → type "parallel" → règle λ entre 620 et 660 nm',
      validate: {
        type: 'param-range', componentType: 'source',
        param: 'wavelength', min: 620, max: 660,
      },
      onSuccess: 'Source laser rouge configurée (λ ~ 650 nm).',
      onError:   'La longueur d\'onde doit être entre 620 et 660 nm.',
    },
    {
      id:          2,
      title:       'Cohérence élevée',
      instruction: 'Assure-toi que la cohérence de la source est réglée sur "high".',
      hint:        'Sélectionne la source → paramètre "cohérence" = "high"',
      validate: {
        type: 'all',
        conditions: [
          { type: 'component-exists', componentType: 'source' },
        ],
      },
      onSuccess: 'Cohérence élevée — nécessaire pour les interférences.',
      onError:   'La source doit exister.',
    },
    {
      id:          3,
      title:       'Fentes de Young (d = 0.5 mm)',
      instruction: 'Ajoute les fentes de Young avec d = 0.5 mm.',
      hint:        'Glisse "Fentes de Young" → règle la séparation à 0.5 mm',
      validate: {
        type: 'param-range', componentType: 'slit2',
        param: 'separation', min: 0.45, max: 0.55,
      },
      onSuccess: 'Fentes à d = 0.5 mm.',
      onError:   'La séparation doit être de 0.5 mm (±0.05).',
    },
    {
      id:          4,
      title:       'Écran à D = 300 mm',
      instruction: 'Règle la distance écran à 300 mm dans les fentes.',
      hint:        'Sélectionne les fentes → paramètre "Distance écran D" = 300',
      validate: {
        type: 'param-range', componentType: 'slit2',
        param: 'screenDistance', min: 280, max: 320,
      },
      onSuccess: 'Distance D = 300 mm configurée.',
      onError:   'Règle D entre 280 et 320 mm.',
    },
    {
      id:          5,
      title:       'Ajouter un écran + simuler',
      instruction: 'Ajoute un écran détecteur et lance la simulation.',
      hint:        'Glisse "Écran / Détecteur" puis ▶ Simuler',
      validate: {
        type: 'all',
        conditions: [
          { type: 'component-exists',  componentType: 'screen' },
          { type: 'simulation-running' },
        ],
      },
      onSuccess: 'Parfait ! Observe le profil dans le panneau "Young avancé".',
      onError:   'Il manque l\'écran ou la simulation n\'est pas lancée.',
    },
    {
      id:          6,
      title:       'Influence de d sur i',
      instruction: 'Change d à 1.0 mm. L\'interfrange doit diminuer de moitié.',
      hint:        'Sélectionne les fentes → séparation = 1.0 mm',
      validate: {
        type: 'param-range', componentType: 'slit2',
        param: 'separation', min: 0.9, max: 1.1,
      },
      onSuccess: 'L\'interfrange est bien divisé par 2 (i ∝ 1/d).',
      onError:   'Règle la séparation à 1.0 mm.',
    },
  ],
  finalAssessment: {
    question:
      'Pour λ = 650 nm, d = 0.5 mm, D = 300 mm, calcule l\'interfrange i en µm.'
      + ' Formule : i = λD/d',
    type:      'numeric',
    answer:    390,
    tolerance: 20,
    unit:      'µm',
    hint:      'i = 650 × 300 / 0.5 = 390 000 nm = 390 µm',
  },
})

plugin.addI18n('fr', {
  'young-advanced.panel.title': 'Young avancé',
  'young-advanced.theory':      'Profil I(y) = sinc²(β)·cos²(δ)',
})

plugin.addI18n('en', {
  'young-advanced.panel.title': 'Advanced Young',
  'young-advanced.theory':      'Profile I(y) = sinc²(β)·cos²(δ)',
})

plugin.onLoad(() => {
  console.log('[young-advanced] Plugin chargé ✓ (utilise bridge.computeYoung())')
})

export default plugin

// ─── Fallback JS ─────────────────────────────────────────────────

function computeYoungJS({ wl, d, a, D, steps = 400 }) {
  const lambda   = wl * 1e-6   // nm → mm
  const halfH    = 12
  const profile  = []
  const maxOrder = []

  for (let i = 0; i <= steps; i++) {
    const y     = -halfH + (i / steps) * halfH * 2
    const dist  = Math.sqrt(y*y + D*D)
    const sinT  = y / dist

    const beta  = lambda > 0 ? Math.PI * a * sinT / lambda : 0
    const delta = lambda > 0 ? Math.PI * d * sinT / lambda : 0

    const diff  = Math.abs(beta) < 1e-10 ? 1 : (Math.sin(beta)/beta)**2
    const inter = Math.cos(delta)**2

    profile.push({ y, I: diff * inter })
  }

  const interfrange = lambda > 0 ? lambda * D / d : 0

  for (let m = -3; m <= 3; m++) {
    const sinT = m * lambda / d
    if (Math.abs(sinT) <= 1) {
      maxOrder.push(Math.asin(sinT) * 180 / Math.PI)
    }
  }

  return { youngProfile: profile, interfrange, maxOrder }
}