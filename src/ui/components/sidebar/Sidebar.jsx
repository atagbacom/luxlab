import { useState, useRef, useCallback, useEffect } from 'react'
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


// ─── Ghost element global ─────────────────────────────────────────
// Un seul ghost pour toute l'app, créé une fois
let ghostEl = null

function getGhost() {
  if (!ghostEl) {
    ghostEl = document.createElement('div')
    ghostEl.style.cssText = `
      position: fixed;
      pointer-events: none;
      z-index: 9999;
      background: var(--lb-surface, #fff);
      border: 1.5px solid #e67e22;
      border-radius: 8px;
      padding: 6px 10px;
      font-size: 11px;
      font-family: system-ui;
      color: var(--lb-text, #333);
      box-shadow: 0 4px 16px rgba(0,0,0,0.2);
      display: none;
      align-items: center;
      gap: 6px;
      white-space: nowrap;
      transform: translate(-50%, -50%);
    `
    document.body.appendChild(ghostEl)
  }
  return ghostEl
}

function showGhost(label, icon, x, y) {
  const g = getGhost()
  g.innerHTML = `<span style="font-size:14px">${icon}</span> ${label}`
  g.style.display = 'flex'
  g.style.left    = `${x}px`
  g.style.top     = `${y}px`
}

function moveGhost(x, y) {
  const g = getGhost()
  g.style.left = `${x}px`
  g.style.top  = `${y}px`
}

function hideGhost() {
  const g = getGhost()
  g.style.display = 'none'
}

// ─── CompItem ─────────────────────────────────────────────────────

function CompItem({ comp, color, onDragStart, compact, onTooltip }) {
  const [hover,    setHover]    = useState(false)
  const [touching, setTouching] = useState(false)
  const ref        = useRef(null)
  const touchTimer = useRef(null)
  const isDragging = useRef(false)

  // ── Attacher onTouchMove en non-passif directement sur le DOM ──
  // React attache les handlers touch en passif → preventDefault interdit
  // Solution : addEventListener natif avec { passive: false }
  useEffect(() => {
    const el = ref.current
    if (!el) return

    const onTouchMove = (e) => {
      if (!isDragging.current) {
        clearTimeout(touchTimer.current)
        return
      }
      e.preventDefault()   // ← maintenant autorisé (non-passif)
      const touch = e.touches[0]
      moveGhost(touch.clientX, touch.clientY)
      if (ref.current) ref.current.style.opacity = '0.4'
    }

    // { passive: false } ← clé du fix
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    return () => el.removeEventListener('touchmove', onTouchMove)
  }, [])  // ← [] car isDragging est une ref (stable)

  const handleTouchStart = useCallback((e) => {
    touchTimer.current = setTimeout(() => {
      isDragging.current = true
      setTouching(true)
      window._luxlabTouchDrag = comp
      const touch = e.touches[0]
      showGhost(comp.label, comp.icon, touch.clientX, touch.clientY)
      document.body.classList.add('luxlab-touch-dragging')
      navigator.vibrate?.(30)
    }, 80)
  }, [comp])

  // ← Plus de handleTouchMove ici, c'est géré par useEffect ci-dessus

  const handleTouchEnd = useCallback((e) => {
    clearTimeout(touchTimer.current)
    hideGhost()
    setTouching(false)
    document.body.classList.remove('luxlab-touch-dragging')
    if (ref.current) ref.current.style.opacity = '1'

    if (!isDragging.current) return
    isDragging.current = false

    const touch  = e.changedTouches[0]
    const canvas = document.querySelector('[data-luxlab-canvas]')
    if (!canvas) { window._luxlabTouchDrag = null; return }

    const rect      = canvas.getBoundingClientRect()
    const overCanvas =
      touch.clientX >= rect.left && touch.clientX <= rect.right &&
      touch.clientY >= rect.top  && touch.clientY <= rect.bottom

    if (overCanvas) {
      canvas.dispatchEvent(new CustomEvent('luxlab:touch-drop', {
        detail: { comp, clientX: touch.clientX, clientY: touch.clientY },
        bubbles: false,
      }))
    }
    window._luxlabTouchDrag = null
  }, [comp])

  const handleTouchCancel = useCallback(() => {
    clearTimeout(touchTimer.current)
    hideGhost()
    setTouching(false)
    isDragging.current = false
    window._luxlabTouchDrag = null
    document.body.classList.remove('luxlab-touch-dragging')
    if (ref.current) ref.current.style.opacity = '1'
  }, [])

  if (compact) {
    return (
      <div
        ref={ref}
        draggable
        onDragStart={e => onDragStart(e, comp)}
        onTouchStart={handleTouchStart}
        // ← pas de onTouchMove ici
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchCancel}
        onMouseEnter={() => {
          setHover(true)
          const rect = ref.current?.getBoundingClientRect()
          if (rect) onTooltip?.({ label:comp.label, y:rect.top+rect.height/2-12 })
        }}
        onMouseLeave={() => { setHover(false); onTooltip?.(null) }}
        title={comp.label}
        style={{
          width:36, height:32, borderRadius:6,
          cursor:'grab',
          display:'flex', alignItems:'center', justifyContent:'center',
          background:    hover||touching ? `${color}22` : 'transparent',
          border:        `1px solid ${hover||touching ? color+'55' : 'transparent'}`,
          marginBottom:  2, transition:'all .1s', fontSize:16,
          touchAction:   'none',
          userSelect:    'none', WebkitUserSelect:'none',
          transform:     touching ? 'scale(0.9)' : 'none',
        }}
      >
        {comp.icon}
      </div>
    )
  }

  return (
    <div
      ref={ref}
      draggable
      onDragStart={e => onDragStart(e, comp)}
      onTouchStart={handleTouchStart}
      // ← pas de onTouchMove ici
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchCancel}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display:'flex', alignItems:'center', gap:8,
        padding:'5px 8px', borderRadius:'var(--radius-md)',
        cursor:'grab',
        background:  hover||touching ? 'var(--lb-bg)' : 'transparent',
        border:      `1px solid ${hover||touching ? 'var(--lb-border)' : 'transparent'}`,
        marginBottom:2, transition:'all .1s',
        touchAction: 'none',
        userSelect:  'none', WebkitUserSelect:'none',
        transform:   touching ? 'scale(0.97)' : 'none',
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
        fontSize:11, fontFamily:'var(--font-ui)',
        color: hover ? 'var(--lb-text)' : '#555',
        whiteSpace:'nowrap',
      }}>
        {comp.label}
      </span>
    </div>
  )
}