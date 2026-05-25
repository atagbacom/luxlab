import { useState, useEffect } from 'react'
import { useSimStore }          from '../../store/useSimStore'
import { useAppStore }          from '../../store/useAppStore'
import { registry }             from '../../core/plugin-api'

export default function StatusBar() {
  const { components, isRunning, results } = useSimStore()
  const { zoom, fidelity }                 = useAppStore()
  const [saveStatus, setSaveStatus]        = useState('saved')
  const [bridgeReady, setBridgeReady]      = useState(false)

  // Indicateur autosave
  useEffect(() => {
    setSaveStatus('saving')
    const t = setTimeout(() => setSaveStatus('saved'), 1000)
    return () => clearTimeout(t)
  }, [components])

  // Vérifier si le WASM est prêt
  useEffect(() => {
    import('../../core/SimulationBridge.js').then(({ bridge }) => {
      setBridgeReady(bridge.isReady)
      bridge.on?.('ready', () => setBridgeReady(true))
    }).catch(() => {})
  }, [])

  // Zoom — sécurisé (zoom peut être un objet ou un nombre)
  const zx = typeof zoom === 'object' ? zoom.x : zoom
  const zy = typeof zoom === 'object' ? zoom.y : zoom
  const zoomLabel = Math.abs(zx - zy) < 0.01
    ? `${Math.round(zx * 100)}%`
    : `${Math.round(zx * 100)}%×${Math.round(zy * 100)}%`

  // Durée simulation
  const durationMs = results?.durationMs

  return (
    <footer style={{
      height:      28,
      background:  'var(--lb-surface)',
      borderTop:   '1px solid var(--lb-border)',
      display:     'flex',
      alignItems:  'center',
      padding:     '0 12px',
      gap:         0,
      fontSize:    10,
      color:       'var(--lb-muted)',
      fontFamily:  'var(--font-mono)',
      flexShrink:  0,
      userSelect:  'none',
      overflowX:   'auto',
    }}>

      {/* Simulation */}
      <Chip
        dot={isRunning ? '#27ae60' : 'var(--lb-border-md)'}
        text={isRunning ? 'Simulation' : 'En pause'}
        accent={isRunning}
      />

      <Sep/>

      {/* Composants */}
      <Chip text={`${components.length} obj.`}/>

      <Sep/>

      {/* Zoom */}
      <Chip text={`Zoom ${zoomLabel}`}/>

      <Sep/>

      {/* Fidélité */}
      <Chip text={fidelity}/>

      {/* Durée si disponible */}
      {durationMs != null && isRunning && (
        <>
          <Sep/>
          <Chip text={`${durationMs.toFixed(1)}ms`}/>
        </>
      )}

      {/* Spacer */}
      <div style={{ flex:1 }}/>

      {/* WASM */}
      <Chip
        dot={bridgeReady ? '#27ae60' : '#f39c12'}
        text={bridgeReady ? 'WASM' : 'JS fallback'}
      />

      <Sep/>

      {/* Autosave */}
      <Chip
        dot={saveStatus === 'saved' ? '#27ae60' : '#f39c12'}
        text={saveStatus === 'saved' ? 'Sauvegardé' : 'Sauvegarde...'}
      />

      <Sep/>

      {/* Plugins */}
      <Chip text={`${registry.getAll().length} plugins`}/>

      <Sep/>

      {/* Offline */}
      <Chip dot="#27ae60" text="Offline OK"/>
    </footer>
  )
}

function Chip({ dot, text, accent }) {
  return (
    <div style={{
      display:    'flex',
      alignItems: 'center',
      gap:        5,
      padding:    '0 8px',
      height:     '100%',
      color:      accent ? 'var(--lb-text)' : 'var(--lb-muted)',
      fontWeight: accent ? 600 : 400,
      whiteSpace: 'nowrap',
    }}>
      {dot && (
        <div style={{
          width:8, height:8, borderRadius:'50%',
          background:dot, flexShrink:0,
        }}/>
      )}
      {text}
    </div>
  )
}

function Sep() {
  return (
    <div style={{
      width:1, height:14,
      background:'var(--lb-border)',
      flexShrink:0,
    }}/>
  )
}