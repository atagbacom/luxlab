import { useState, useEffect, useRef, useCallback } from 'react'
import { registry } from '../../../core/plugin-api'

const MODULE_COLORS = {
  '@luxlab/geo-optics':   '#e67e22',
  '@luxlab/wave-optics':  '#2980b9',
  '@luxlab/quantum':      '#8e44ad',
  '@luxlab/nuclear':      '#e74c3c',
  '@luxlab/spectroscopy': '#16a085',
  '@luxlab/em':           '#d35400',
}

function getColor(moduleId) {
  return MODULE_COLORS[moduleId] || '#7f8c8d'
}

export default function Sidebar() {
  const [allComps, setAllComps] = useState(registry.getAllComponents())
  const [compact,  setCompact]  = useState(true)   // ← compact par défaut
  const [open,     setOpen]     = useState({})
  const [tooltip,  setTooltip]  = useState(null)   // { label, x, y }

  useEffect(() => {
    const unsub = registry.onChange(() => setAllComps(registry.getAllComponents()))
    return unsub
  }, [])

  const byModule = allComps.reduce((acc, comp) => {
    const mod = comp.moduleId
    if (!acc[mod]) acc[mod] = {}
    const cat = comp.category || 'Général'
    if (!acc[mod][cat]) acc[mod][cat] = []
    acc[mod][cat].push(comp)
    return acc
  }, {})

  const toggleModule = (mod) =>
    setOpen(o => ({ ...o, [mod]: !(o[mod] ?? true) }))

  const handleDragStart = (e, comp) => {
    e.dataTransfer.setData('application/luxlab',
      JSON.stringify({ type:comp.type, pluginId:comp.pluginId }))
    e.dataTransfer.effectAllowed = 'copy'
  }

  const getPluginLabel = (moduleId) => {
    const p = registry.get(moduleId)
    const name = p?.name || moduleId.split('/').pop()
    // Abréger si trop long
    const abbr = {
      'Optique Géométrique':  'GEO',
      'Optique Ondulatoire':  'WAVE',
      'Optique Quantique':    'QTM',
      'Physique Nucléaire':   'NUC',
      'Spectroscopie':        'SPEC',
      'Électromagnétisme (FDTD)': 'EM',
    }
    return compact ? (abbr[name] || name.slice(0,4).toUpperCase()) : name
  }

  return (
    <aside style={{
      width:         compact ? 52 : 190,
      background:    'var(--lb-surface)',
      borderRight:   '1px solid var(--lb-border)',
      display:       'flex',
      flexDirection: 'column',
      flexShrink:    0,
      transition:    'width .2s ease',
      overflowY:     'auto',
      overflowX:     'hidden',
      position:      'relative',
    }}>

      {/* Bouton toggle compact/étendu */}
      <button
        onClick={() => setCompact(v => !v)}
        title={compact ? 'Étendre la sidebar' : 'Réduire la sidebar'}
        style={{
          width:          '100%',
          padding:        '8px 0',
          background:     'transparent',
          border:         'none',
          borderBottom:   '1px solid var(--lb-border)',
          cursor:         'pointer',
          fontSize:       12,
          color:          'var(--lb-muted)',
          display:        'flex',
          alignItems:     'center',
          justifyContent: compact ? 'center' : 'flex-end',
          paddingRight:   compact ? 0 : 10,
          flexShrink:     0,
        }}
      >
        {compact ? '›' : '‹'}
      </button>

      {/* Modules */}
      {Object.entries(byModule).map(([moduleId, categories]) => {
        const color  = getColor(moduleId)
        const isOpen = open[moduleId] !== false

        return (
          <div key={moduleId} style={{ borderBottom:'1px solid var(--lb-border)' }}>

            {/* En-tête module */}
            <div
              onClick={() => toggleModule(moduleId)}
              title={!compact ? undefined : registry.get(moduleId)?.name}
              style={{
                display:    'flex',
                alignItems: 'center',
                gap:        6,
                padding:    compact ? '7px 0' : '7px 10px',
                cursor:     'pointer',
                userSelect: 'none',
                justifyContent: compact ? 'center' : 'flex-start',
              }}
            >
              <div style={{
                width:8, height:8, borderRadius:'50%',
                background:color, flexShrink:0,
              }}/>
              {!compact && (
                <>
                  <span style={{
                    fontSize:9, fontWeight:600, color:'var(--lb-muted)',
                    letterSpacing:'.6px', textTransform:'uppercase', flex:1,
                    whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis',
                  }}>
                    {getPluginLabel(moduleId)}
                  </span>
                  <span style={{ fontSize:9, color:'var(--lb-hint)' }}>
                    {isOpen ? '▾' : '▸'}
                  </span>
                </>
              )}
            </div>

            {/* Composants */}
            {isOpen && (
              <div style={{ padding: compact ? '2px 4px 6px' : '2px 6px 8px' }}>
                {Object.values(categories).flat().map(comp => (
                  <CompItem
                    key={comp.type}
                    comp={comp}
                    color={color}
                    compact={compact}
                    onDragStart={handleDragStart}
                    onTooltip={setTooltip}
                  />
                ))}
              </div>
            )}
          </div>
        )
      })}

      {/* Compteur en bas */}
      {!compact && (
        <div style={{
          marginTop:'auto', padding:'8px 12px',
          borderTop:'1px solid var(--lb-border)',
          fontSize:9, color:'var(--lb-hint)',
          fontFamily:'var(--font-mono)',
        }}>
          {registry.getAll().length} plugin(s) · {allComps.length} comp.
        </div>
      )}

      {/* Tooltip en mode compact */}
      {compact && tooltip && (
        <div style={{
          position:   'fixed',
          left:       58,
          top:        tooltip.y,
          background: 'var(--lb-text)',
          color:      '#fff',
          padding:    '4px 8px',
          borderRadius:4,
          fontSize:   11,
          fontFamily: 'var(--font-ui)',
          pointerEvents:'none',
          zIndex:     200,
          whiteSpace: 'nowrap',
          boxShadow:  '0 2px 8px rgba(0,0,0,.2)',
        }}>
          {tooltip.label}
        </div>
      )}
    </aside>
  )
}

// ─── CompItem ─────────────────────────────────────────────────────

function CompItem({ comp, color, compact, onDragStart, onTooltip }) {
  const [hover,  setHover]  = useState(false)
  const touchTimer = useRef(null)
  const ref        = useRef(null)

  const handleMouseEnter = (e) => {
    setHover(true)
    if (compact) {
      const rect = ref.current?.getBoundingClientRect()
      if (rect) onTooltip({ label: comp.label, y: rect.top + rect.height/2 - 12 })
    }
  }
  const handleMouseLeave = () => {
    setHover(false)
    onTooltip(null)
  }

  const handleTouchStart = useCallback((e) => {
    e.stopPropagation()
    touchTimer.current = setTimeout(() => {
      window._luxlabTouchDrag = comp
      if (ref.current) {
        ref.current.style.opacity   = '0.5'
        ref.current.style.transform = 'scale(0.9)'
      }
    }, 100)
  }, [comp])

  const handleTouchEnd = useCallback((e) => {
    clearTimeout(touchTimer.current)
    if (ref.current) {
      ref.current.style.opacity   = '1'
      ref.current.style.transform = 'none'
    }
    setTimeout(() => { window._luxlabTouchDrag = null }, 500)
  }, [])

  const handleTouchMove = useCallback(() => {
    clearTimeout(touchTimer.current)
  }, [])

  if (compact) {
    // Mode icône seul
    return (
      <div
        ref={ref}
        draggable
        onDragStart={e => onDragStart(e, comp)}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        title={comp.label}
        style={{
          width:        36,
          height:       32,
          borderRadius: 6,
          cursor:       'grab',
          display:      'flex',
          alignItems:   'center',
          justifyContent:'center',
          background:   hover ? `${color}18` : 'transparent',
          border:       `1px solid ${hover ? color+'44' : 'transparent'}`,
          marginBottom: 2,
          transition:   'all .1s',
          fontSize:     16,
          touchAction:  'none',
          userSelect:   'none',
        }}
      >
        {comp.icon}
      </div>
    )
  }

  // Mode étendu
  return (
    <div
      ref={ref}
      draggable
      onDragStart={e => onDragStart(e, comp)}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display:      'flex',
        alignItems:   'center',
        gap:          8,
        padding:      '5px 8px',
        borderRadius: 'var(--radius-md)',
        cursor:       'grab',
        background:   hover ? 'var(--lb-bg)' : 'transparent',
        border:       `1px solid ${hover ? 'var(--lb-border)' : 'transparent'}`,
        marginBottom: 2,
        transition:   'all .1s',
        touchAction:  'none',
        userSelect:   'none',
      }}
    >
      <div style={{
        width:18, height:18, borderRadius:3,
        background:`${color}18`, border:`1px solid ${color}44`,
        display:'flex', alignItems:'center', justifyContent:'center',
        fontSize:11, color, flexShrink:0,
      }}>
        {comp.icon}
      </div>
      <span style={{
        fontSize:11,
        color: hover ? 'var(--lb-text)' : '#555',
        fontFamily:'var(--font-ui)',
        whiteSpace:'nowrap',
      }}>
        {comp.label}
      </span>
    </div>
  )
}