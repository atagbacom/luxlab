/**
 * @luxlab-example/chromatic-filter
 *
 * Plugin d'exemple LuxLab — Filtre chromatique avancé
 *
 * Démontre :
 * - Composant qui interagit avec des rayons existants
 * - Panel résultats personnalisé (React)
 * - Calcul physique : transmission dépendante de λ
 * - Profil de transmission affiché dans le panneau
 */

import { LuxPlugin } from '../../src/core/plugin-api/index.js'
import { wavelengthToCSS } from '../../src/core/colorScience.js'

// ─── Panel résultats ──────────────────────────────────────────────
// Un composant React simple qui affiche les résultats

function ChromaticPanel({ results, components }) {
  const fr = results?.filtreResults
  if (!fr) {
    return createElement('div', {
      style: { padding:12, fontSize:10, color:'var(--lb-hint)', textAlign:'center' }
    }, 'Ajoute un filtre chromatique et lance la simulation')
  }

  return createElement('div', { style: { padding:'10px 12px' } },
    createElement('div', {
      style: { fontSize:9, letterSpacing:'.6px',
        color:'var(--lb-muted)', marginBottom:8 }
    }, 'FILTRE CHROMATIQUE'),
    ...fr.transmissions.map(t =>
      createElement('div', {
        key: t.wl,
        style: {
          display:'flex', justifyContent:'space-between',
          padding:'3px 0', borderBottom:'1px solid var(--lb-border)',
          fontSize:10,
        }
      },
        createElement('div', { style: { display:'flex', gap:6, alignItems:'center' } },
          createElement('div', {
            style: {
              width:10, height:10, borderRadius:'50%',
              background: wavelengthToCSS(t.wl),
              boxShadow: `0 0 3px ${wavelengthToCSS(t.wl)}`,
            }
          }),
          createElement('span', { style:{ color:'var(--lb-muted)' } }, `${t.wl} nm`)
        ),
        createElement('span', {
          style: {
            fontFamily: 'var(--font-mono)',
            fontWeight: 600,
            color: t.transmitted > 0.5 ? '#27ae60' : '#e74c3c',
          }
        }, `${(t.transmitted * 100).toFixed(0)}%`)
      )
    ),
    fr.passedColors.length > 0 && createElement('div', {
      style: { marginTop:8, fontSize:9, color:'var(--lb-muted)' }
    }, `Couleurs transmises : ${fr.passedColors.join(', ')}`)
  )
}

// createElement nécessaire car pas de JSX dans les plugins packagés
const { createElement } = await import('react').catch(() => ({
  createElement: () => null
}))

// ─── Plugin ───────────────────────────────────────────────────────

const plugin = new LuxPlugin({
  id:           '@luxlab-example/chromatic-filter',
  name:         'Filtre chromatique avancé (exemple)',
  version:      '1.0.0',
  author:       'LuxLab Community',
  license:      'MIT',
  description:  'Filtre passe-bande avec profil de transmission gaussien. Exemple de plugin avec panel résultats.',
  dependencies: ['@luxlab/geo-optics'],
})

plugin.addComponent({
  type:     'chromatic-filter-adv',
  label:    'Filtre chromatique',
  icon:     '⬤',
  moduleId: '@luxlab-example/chromatic-filter',
  category: 'Filtres',
  defaultParams: {
    centerWL:      550,
    bandwidth:     50,
    transmittance: 1.0,
    filterType:    'bandpass',
  },
  paramsDef: [
    {
      key: 'filterType', label: 'Type de filtre',
      type: 'select',
      options: ['bandpass', 'bandstop', 'longpass', 'shortpass'],
    },
    {
      key: 'centerWL', label: 'λ centrale (nm)',
      type: 'range', min: 380, max: 780, step: 5,
    },
    {
      key: 'bandwidth', label: 'Bande passante (nm)',
      type: 'range', min: 10, max: 200, step: 5,
    },
    {
      key: 'transmittance', label: 'Transmittance max',
      type: 'range', min: 0, max: 1, step: 0.05,
    },
  ],
  simulate: (params) => ({
    type:          'chromatic-filter-adv',
    centerWL:      params.centerWL,
    bandwidth:     params.bandwidth,
    filterType:    params.filterType,
    transmittance: params.transmittance,
  }),
  render: (props) => {
    const wl  = props?.params?.centerWL || 550
    return { shape:'filter', color: wavelengthToCSS(wl), icon:'⬤' }
  },
})

plugin.addEngine({
  id:   '@luxlab-example/chromatic-filter/engine',
  name: 'Moteur Filtre Chromatique',

  canHandle: (components) =>
    components.some(c => c.type === 'chromatic-filter-adv'),

  run: (components, options) => {
    const result = {
      rays: [], intersections: [], images: [],
      filtreResults: null, durationMs: 0,
    }
    const t0 = performance.now()

    const source = components.find(c => c.type === 'source')
    const filter = components.find(c => c.type === 'chromatic-filter-adv')

    if (!source || !filter) { result.durationMs = 0; return result }

    const center    = filter.params?.centerWL     || 550
    const bw        = filter.params?.bandwidth    || 50
    const tMax      = filter.params?.transmittance || 1.0
    const filterType = filter.params?.filterType  || 'bandpass'
    const maxX      = options.canvasWidth || 1200

    // Calculer la transmittance pour une longueur d'onde
    const getT = (wl) => {
      const sigma = bw / 2.355
      const gauss = Math.exp(-(((wl - center) ** 2) / (2 * sigma * sigma)))
      switch (filterType) {
        case 'bandpass':  return tMax * gauss
        case 'bandstop':  return tMax * (1 - gauss)
        case 'longpass':  return tMax * (wl >= center ? 1 : gauss)
        case 'shortpass': return tMax * (wl <= center ? 1 : gauss)
        default:          return tMax * gauss
      }
    }

    // Générer des rayons pour chaque λ du spectre visible
    const testWLs = [405, 436, 487, 520, 546, 587, 623, 656, 694]
    const baseSpread = 50
    const raysPerWL  = Math.max(1, Math.floor((options.numRays || 7) / testWLs.length))

    for (const wl of testWLs) {
      const T = getT(wl)
      if (T < 0.02) continue  // bloqué

      for (let i = 0; i < raysPerWL; i++) {
        const t    = raysPerWL > 1 ? i / (raysPerWL - 1) : 0.5
        const offY = (t - 0.5) * baseSpread

        const segments = [
          { x: source.x + 22, y: source.y + offY },
        ]

        // Aller jusqu'au filtre
        if (filter.x > source.x + 22) {
          const yAtFilter = source.y + offY
          segments.push({ x: filter.x, y: yAtFilter })
          result.intersections.push({ x: filter.x, y: yAtFilter, type: 'refraction' })
          // Continuer après le filtre
          segments.push({ x: maxX, y: yAtFilter })
        } else {
          segments.push({ x: maxX, y: source.y + offY })
        }

        result.rays.push({ segments, wl, intensity: T })
      }
    }

    // Données pour le panel résultats
    const transmissions = testWLs.map(wl => ({
      wl,
      transmitted: getT(wl),
    }))

    const colorNames = {
      405: 'Violet', 436: 'Bleu', 487: 'Cyan',
      520: 'Vert clair', 546: 'Vert', 587: 'Jaune',
      623: 'Orange', 656: 'Rouge', 694: 'Rouge foncé',
    }

    result.filtreResults = {
      transmissions,
      passedColors: testWLs
        .filter(wl => getT(wl) > 0.5)
        .map(wl => colorNames[wl]),
      filterType,
      centerWL: center,
      bandwidth: bw,
    }

    result.durationMs = performance.now() - t0
    return result
  },

  renderResult: (ctx2d, result) => {
    if (!result?.rays) return
    for (const ray of result.rays) {
      const color = wavelengthToCSS(ray.wl)
      ctx2d.strokeStyle = color
      ctx2d.lineWidth   = 1.2
      ctx2d.globalAlpha = Math.min(0.95, 0.2 + (ray.intensity || 0) * 0.8)
      ctx2d.shadowColor = color
      ctx2d.shadowBlur  = 3
      ctx2d.beginPath()
      ray.segments.forEach((pt, i) =>
        i === 0 ? ctx2d.moveTo(pt.x, pt.y) : ctx2d.lineTo(pt.x, pt.y)
      )
      ctx2d.stroke()
    }
    ctx2d.shadowBlur = 0; ctx2d.globalAlpha = 1
  },
})

// Panneau résultats
plugin.addPanel({
  id:        '@luxlab-example/chromatic-filter/panel',
  title:     'Filtre chromatique',
  icon:      '⬤',
  position:  'right',
  component: ChromaticPanel,
})

plugin.addTemplate({
  id:          'chromatic-demo',
  title:       'Démo filtre chromatique',
  description: 'Source blanche + filtre passe-bande vert. Observe la sélection spectrale.',
  level:       'débutant',
  tags:        ['filtre', 'chromatique', 'spectral', 'couleur'],
  certified:   false,
  components: [
    {
      id: 'src-1', type: 'source', x: 80, y: 220,
      params: {
        wavelength: 550, intensity: 1.0,
        sourceType: 'polychromatic',
        beamDiameter: 60,
      },
    },
    {
      id: 'flt-1', type: 'chromatic-filter-adv', x: 300, y: 220,
      params: {
        centerWL: 550, bandwidth: 60,
        transmittance: 1.0, filterType: 'bandpass',
      },
    },
    {
      id: 'scr-1', type: 'screen', x: 500, y: 220,
      params: { height: 100, sensitivity: 1.0, detectorType: 'screen' },
    },
  ],
})

plugin.addI18n('fr', {
  'chromatic-filter-adv.label': 'Filtre chromatique',
  'filterType.label':           'Type de filtre',
  'bandwidth.label':            'Bande passante (nm)',
})

plugin.addI18n('en', {
  'chromatic-filter-adv.label': 'Chromatic filter',
  'filterType.label':           'Filter type',
  'bandwidth.label':            'Bandwidth (nm)',
})

plugin.onLoad(() => console.log('[chromatic-filter] Plugin chargé ✓'))

export default plugin