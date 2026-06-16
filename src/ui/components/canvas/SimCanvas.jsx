import { useRef, useEffect, useState, useCallback } from 'react'
import { useSimStore }     from '../../../store/useSimStore'
import { useAppStore }     from '../../../store/useAppStore'
import { registry }        from '../../../core/plugin-api'
import { useCollab }       from '../../../collaboration/useCollab'
import { renderInterferenceOnScreen } from './interferenceRenderer'
import { wavelengthToCSSFast } from '../../../core/colorScience'

const MODULE_COLORS = {
  '@luxlab/geo-optics':   '#e67e22',
  '@luxlab/wave-optics':  '#2980b9',
  '@luxlab/quantum':      '#8e44ad',
  '@luxlab/nuclear':      '#e74c3c',
  '@luxlab/spectroscopy': '#16a085',
  '@luxlab/em':           '#d35400',
}
function getModuleColor(m) { return MODULE_COLORS[m] || '#7f8c8d' }

export default function SimCanvas() {
  const canvasRef    = useRef(null)
  const containerRef = useRef(null)
  const [size, setSize] = useState({ w:1200, h:800 })

  const {
    components, addComponent, updateComponent,
    isRunning, results, setResults,
  } = useSimStore()

  const {
    zoom, setZoom, setZoomX, setZoomY,
    pan,  setPan,
    selectedId, setSelected,
    fidelity, renderSettings,
    scale,
  } = useAppStore()

  const { users, updateCursor, isConnected } = useCollab()

  const dragging    = useRef(null)
  const dragOffset  = useRef({ x:0, y:0 })
  const isPanning   = useRef(false)
  const panStart    = useRef({ mx:0, my:0, px:0, py:0 })

  // ─── Resize observer ─────────────────────────────────────────────
  useEffect(() => {
    const obs = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect
      setSize({ w: Math.round(width), h: Math.round(height) })
    })
    if (containerRef.current) obs.observe(containerRef.current)
    return () => obs.disconnect()
  }, [])

  // ─── Rendu canvas 2D ─────────────────────────────────────────────
  useEffect(() => {
    const cvs = canvasRef.current
    if (!cvs) return
    cvs.width  = size.w
    cvs.height = size.h
    const ctx  = cvs.getContext('2d')
    ctx.clearRect(0, 0, size.w, size.h)
    if (!isRunning || !results?.rays?.length) return

    ctx.save()
    ctx.translate(pan.x, pan.y)
    ctx.scale(zoom.x, zoom.y)        // ← zoom.x et zoom.y séparés

    const engines = registry.getAllEngines().filter(e => {
      try { return e.canHandle(components) } catch { return false }
    })
    for (const engine of engines) {
      try {
        engine.renderResult(ctx, results, {
          renderSettings: renderSettings || {
            cie:true, glow:true, hdr:false, bloom:false, glowBlur:4,
          },
          zoom,
        })
      } catch (err) {
        console.warn('[Canvas] renderResult:', err.message)
      }
    }

    if (results?.waveResults?.youngProfile) {
      try { renderInterferenceOnScreen(ctx, components, results, 1, { x:0,y:0 }) }
      catch {}
    }
    ctx.restore()

  // ← zoom.x zoom.y pan.x pan.y dans les dépendances (pas l'objet entier)
  }, [results, isRunning, size, zoom.x, zoom.y, pan.x, pan.y, components, renderSettings])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const handleTouchDrop = (e) => {
      const { comp, clientX, clientY } = e.detail
      const rect = container.getBoundingClientRect()
      const x = (clientX - rect.left  - pan.x) / zoom.x
      const y = (clientY - rect.top   - pan.y) / zoom.y
      addComponent(comp, x, y)

      // Feedback visuel
      navigator.vibrate?.(20)
    }

    container.addEventListener('luxlab:touch-drop', handleTouchDrop)
    return () => container.removeEventListener('luxlab:touch-drop', handleTouchDrop)

  }, [pan.x, pan.y, zoom.x, zoom.y, addComponent])

  // ─── Simulation ───────────────────────────────────────────────────
// Ajouter un compteur de run pour forcer le re-déclenchement
  const runCounter = useRef(0)

  useEffect(() => {
    if (!isRunning) return
    if (components.length === 0) { setResults({}); return }

    // Incrémenter le compteur à chaque lancement
    runCounter.current += 1
    const currentRun = runCounter.current
    let cancelled = false

    const run = async () => {
      const engines = registry.getAllEngines().filter(e => {
        try { return e.canHandle(components) } catch { return false }
      })
      if (engines.length === 0) {
        console.warn('[Canvas] Aucun moteur pour:', components.map(c=>c.type))
        return
      }

      const opts = {
        ...buildOptions(fidelity),
        canvasWidth:  size.w,
        canvasHeight: size.h,
        pan, zoom,
        scale: scale ?? 1.0,
      }

      try {
        let merged = {
          rays:[], intersections:[], images:[],
          waveResults:{}, quantumResults:{},
          nuclearResults:{}, spectroResults:{},
          emResults: null,   // ← AJOUTER
        }

        for (const engine of engines) {
          const r = await Promise.resolve(engine.run(components, opts))
          if (cancelled || runCounter.current !== currentRun) return

          merged.rays          = [...merged.rays,         ...(r.rays         ||[])]
          merged.intersections = [...merged.intersections,...(r.intersections||[])]
          merged.images        = [...merged.images,       ...(r.images       ||[])]
          if (r.waveResults)    Object.assign(merged.waveResults,    r.waveResults)
          if (r.quantumResults) Object.assign(merged.quantumResults, r.quantumResults)
          if (r.nuclearResults) Object.assign(merged.nuclearResults, r.nuclearResults)
          if (r.spectroResults) Object.assign(merged.spectroResults, r.spectroResults)
          if (r.emResults)      merged.emResults = r.emResults   // ← AJOUTER
          if (r.durationMs)     merged.durationMs = r.durationMs
        }

        if (!cancelled && runCounter.current === currentRun) {
          setResults(merged)
        }

      } catch (err) {
        if (!cancelled && err.message !== 'cancelled')
          console.warn('[Canvas] Moteur:', err.message)
      }
    }

    run()
    return () => { cancelled = true }

    // ← isRunning dans les deps : se relance quand on appuie ▶
  }, [components, isRunning, fidelity, scale, size.w, size.h])
  // ─── Drop souris depuis sidebar ───────────────────────────────────
  const handleDrop = useCallback((e) => {
    e.preventDefault()
    const raw = e.dataTransfer.getData('application/luxlab')
    if (!raw) return
    const def  = JSON.parse(raw)
    const rect = containerRef.current.getBoundingClientRect()
    const x    = (e.clientX - rect.left - pan.x) / zoom.x  // ← zoom.x
    const y    = (e.clientY - rect.top  - pan.y) / zoom.y  // ← zoom.y
    addComponent(def, x, y)
  }, [zoom.x, zoom.y, pan, addComponent])

  // ─── Drag composant souris ────────────────────────────────────────
  const startDrag = useCallback((e, id) => {
    e.stopPropagation()
    setSelected(id)
    const comp = useSimStore.getState().components.find(c => c.id === id)
    if (!comp) return
    dragging.current   = id
    dragOffset.current = {
      x: e.clientX - comp.x * zoom.x - pan.x,  // ← zoom.x
      y: e.clientY - comp.y * zoom.y - pan.y,  // ← zoom.y
    }
  }, [zoom.x, zoom.y, pan, setSelected])

  const handleMouseDown = useCallback((e) => {
    if (e.button === 1 || (e.button === 0 && e.altKey)) {
      isPanning.current = true
      panStart.current  = { mx:e.clientX, my:e.clientY, px:pan.x, py:pan.y }
    }
  }, [pan])

  const handleMouseMove = useCallback((e) => {
    if (dragging.current) {
      updateComponent(dragging.current, {
        x: Math.round((e.clientX - dragOffset.current.x - pan.x) / zoom.x), // ← zoom.x
        y: Math.round((e.clientY - dragOffset.current.y - pan.y) / zoom.y), // ← zoom.y
      })
      return
    }
    if (isPanning.current) {
      setPan({
        x: panStart.current.px + (e.clientX - panStart.current.mx),
        y: panStart.current.py + (e.clientY - panStart.current.my),
      })
      return
    }
    if (isConnected) {
      const rect = containerRef.current?.getBoundingClientRect()
      if (rect) updateCursor(e.clientX - rect.left, e.clientY - rect.top)
    }
  }, [zoom.x, zoom.y, pan, updateComponent, setPan, isConnected, updateCursor])

  const handleMouseUp = useCallback(() => {
    dragging.current  = null
    isPanning.current = false
  }, [])

  const handleWheel = useCallback((e) => {
    e.preventDefault()
    const delta = e.deltaY > 0 ? -0.08 : 0.08
    if (e.shiftKey) {
      setZoomX(zoom.x + delta)       // ← Shift = zoom horizontal
    } else if (e.ctrlKey) {
      setZoomY(zoom.y + delta)       // ← Ctrl = zoom vertical
    } else {
      setZoom(zoom.x + delta)        // ← symétrique
    }
  }, [zoom.x, zoom.y, setZoom, setZoomX, setZoomY])

  const handleKeyDown = useCallback((e) => {
    if ((e.key==='Delete'||e.key==='Backspace') && selectedId) {
      if (e.target.tagName !== 'INPUT') {
        useSimStore.getState().removeComponent(selectedId)
        setSelected(null)
      }
    }
  }, [selectedId, setSelected])

  // ─── Touch handlers ───────────────────────────────────────────────
  const handleTouchStart = useCallback((e) => {
    document.body.classList.add('luxlab-touch-dragging')
    if (window._luxlabTouchDrag) return
    const touch = e.touches[0]
    const el    = document.elementFromPoint(touch.clientX, touch.clientY)
    const g     = el?.closest('[data-comp-id]')
    if (g) {
      e.preventDefault()
      const id   = g.dataset.compId
      const comp = useSimStore.getState().components.find(c => c.id === id)
      if (!comp) return
      dragging.current   = id
      setSelected(id)
      dragOffset.current = {
        x: touch.clientX - comp.x * zoom.x - pan.x,
        y: touch.clientY - comp.y * zoom.y - pan.y,
      }
    }
  }, [zoom.x, zoom.y, pan, setSelected])

  useEffect(() => {
  const el = containerRef.current
  if (!el) return

  const onMove = (e) => {
    e.preventDefault()
    const touch = e.touches[0]
    if (dragging.current) {
      updateComponent(dragging.current, {
        x: Math.round((touch.clientX - dragOffset.current.x - pan.x) / zoom.x),
        y: Math.round((touch.clientY - dragOffset.current.y - pan.y) / zoom.y),
      })
      return
    }
    if (isConnected) {
      const rect = containerRef.current?.getBoundingClientRect()
      if (rect) updateCursor(touch.clientX - rect.left, touch.clientY - rect.top)
    }
  }

  el.addEventListener('touchmove', onMove, { passive: false })
  return () => el.removeEventListener('touchmove', onMove)
}, [pan.x, pan.y, zoom.x, zoom.y, updateComponent, isConnected, updateCursor])

  const handleTouchEnd = useCallback((e) => {
    document.body.classList.remove('luxlab-touch-dragging')
    const touch = e.changedTouches[0]
    dragging.current = null
    if (window._luxlabTouchDrag) {
      const comp = window._luxlabTouchDrag
      window._luxlabTouchDrag = null
      const rect = containerRef.current?.getBoundingClientRect()
      if (!rect) return
      if (
        touch.clientX >= rect.left && touch.clientX <= rect.right &&
        touch.clientY >= rect.top  && touch.clientY <= rect.bottom
      ) {
        addComponent(comp,
          (touch.clientX - rect.left - pan.x) / zoom.x,
          (touch.clientY - rect.top  - pan.y) / zoom.y,
        )
      }
    }
  }, [zoom.x, zoom.y, pan, addComponent])

  return (
    <div
      ref={containerRef}
      data-luxlab-canvas="true"
      tabIndex={0}
      onDrop={handleDrop}
      onDragOver={e => e.preventDefault()}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onWheel={handleWheel}
      onKeyDown={handleKeyDown}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onClick={() => setSelected(null)}
      style={{
        flex:       1,
        position:   'relative',
        overflow:   'hidden',
        background: 'var(--lb-bg)',
        outline:    'none',
        touchAction:'none',
      }}
    >
      {/* Grille — zoom.x pour horizontal, zoom.y pour vertical */}
      <GridBg zoom={zoom} pan={pan}/>

      {/* Canvas rayons */}
      <canvas ref={canvasRef} style={{
        position:'absolute', inset:0,
        pointerEvents:'none', width:'100%', height:'100%',
      }}/>

      {/* SVG composants */}
      <svg style={{
        position:'absolute', inset:0,
        width:'100%', height:'100%', overflow:'visible',
      }}>
        {/* ← scale(zoom.x, zoom.y) — les deux axes séparés */}
        <g transform={`translate(${pan.x},${pan.y}) scale(${zoom.x},${zoom.y})`}>
          {components.map(comp => {
            const def = registry.getComponentDef(comp.type)
            if (!def) return null
            return (
              <CompNode
                key={comp.id}
                comp={comp}
                def={def}
                selected={selectedId === comp.id}
                onMouseDown={e => startDrag(e, comp.id)}
              />
            )
          })}

          {/* Curseurs distants */}
          {users.map(u => u.cursor && (
            <g key={u.clientId}
              transform={`translate(${(u.cursor.x - pan.x)/zoom.x},${(u.cursor.y - pan.y)/zoom.y})`}
              style={{ pointerEvents:'none' }}
            >
              <path d="M0,0 L0,14 L4,10 L7,16 L9,15 L6.5,9 L11,9 Z"
                fill={u.color||'#2c3e50'} stroke="#fff"
                strokeWidth={0.8/zoom.x}/>
              <rect x={13/zoom.x} y={0}
                width={(u.name?.length*5.5+8)/zoom.x}
                height={14/zoom.y}
                rx={3/zoom.x} fill={u.color||'#2c3e50'}/>
              <text x={16/zoom.x} y={10/zoom.y}
                fontSize={8/Math.max(zoom.x,zoom.y)}
                fill="#fff" fontFamily="var(--font-ui)">
                {u.name}
              </text>
            </g>
          ))}
        </g>
      </svg>

      <CanvasToolbar zoom={zoom} setZoom={setZoom} setZoomX={setZoomX} setZoomY={setZoomY}/>
      {components.length === 0 && <EmptyHint/>}
      {components.length > 0 && (
        <StatusOverlay components={components} isRunning={isRunning} results={results}/>
      )}
    </div>
  )
}

// ─── CompNode ─────────────────────────────────────────────────────

function CompNode({ comp, def, selected, onMouseDown }) {
  const render  = def.render?.({ params:comp.params }) || {}
  const color   = getModuleColor(comp.moduleId)
  const scale   = useAppStore(s => s.scale) || 1.0

  const isLens   = render.shape === 'lens'
  const isScreen = render.shape === 'screen'
  const isMirror = render.shape === 'mirror'
  const isFilter = render.shape === 'filter'
  //const isSource = render.shape === 'source'

  // Dimensions proportionnelles à l'échelle physique
  const ry      = Math.max(8,  (comp.params?.diameter || 40) / scale / 2)
  const screenH = Math.max(12, (comp.params?.height   || 80) / scale / 2)

  return (
    <g
      data-comp-id={comp.id}
      transform={`translate(${comp.x},${comp.y})`}
      style={{ cursor:'grab', userSelect:'none' }}
      onMouseDown={(e) => { e.stopPropagation(); onMouseDown(e) }}
      onClick={e => e.stopPropagation()}
    >
      {selected && (
        <rect
          x={-28} y={-(Math.max(ry, screenH)+8)}
          width={56} height={(Math.max(ry, screenH)+8)*2}
          rx={8} fill="none"
          stroke={color} strokeWidth={1}
          strokeDasharray="4 3" opacity={0.5}
        />
      )}

      {isLens ? (
        <ellipse rx={10} ry={ry}
          fill={`${color}18`}
          stroke={selected ? color : `${color}99`}
          strokeWidth={selected?2:1.5}/>
      ) : isScreen || isFilter ? (
        <rect x={-5} y={-screenH} width={10} height={screenH*2} rx={2}
          fill={`${color}22`}
          stroke={selected ? color : `${color}99`}
          strokeWidth={selected?2:1.5}/>
      ) :  isMirror ? (
  <g transform={`rotate(${-(comp.params?.angle||45)})`}>
    {/* Corps du miroir */}
    <rect
      x={-3} y={-32} width={6} height={64} rx={2}
      fill={`${color}33`}
      stroke={selected ? color : `${color}88`}
      strokeWidth={selected?2:1.5}
    />
    {/* Surface réfléchissante — côté gauche (argent) */}
    <rect
      x={-3} y={-32} width={3} height={64}
      fill={
        comp.type === 'dichroic-mirror'
          ? `${wavelengthToCSSFast(comp.params?.cutoffWL||550)}88`
          : '#c0c0c080'
      }
    />
    {/* Hachures indication face réfléchissante */}
    {[-24,-16,-8,0,8,16,24].map(yy => (
      <line key={yy}
        x1={-3} y1={yy} x2={-8} y2={yy+5}
        stroke={`${color}66`} strokeWidth={1}
      />
    ))}
    {/* Flèche direction réflexion */}
    <path
      d="M 8,0 L 16,-8 M 8,0 L 16,8"
      stroke={color} strokeWidth={1.5}
      strokeLinecap="round" fill="none" opacity={0.5}
    />
  </g>
      ) : (
        <rect x={-20} y={-20} width={40} height={40} rx={6}
          fill={`${color}15`}
          stroke={selected ? color : `${color}88`}
          strokeWidth={selected?2:1.5}/>
      )}

      {/* Icône */}
      {!isLens && !isScreen && !isMirror && !isFilter && (
        <text x={0} y={6} textAnchor="middle" fontSize={16}
          fill={color} style={{ pointerEvents:'none' }}>
          {render.icon || def.icon}
        </text>
      )}

      {/* Label */}
      <text x={0}
        y={isLens ? ry+14 : isScreen || isFilter ? screenH+14 : 34}
        textAnchor="middle" fontSize={9} fill="var(--lb-muted)"
        style={{ pointerEvents:'none', fontFamily:'var(--font-mono)' }}>
        {comp.label}
      </text>

      {/* λ source */}
      {comp.type === 'source' && comp.params?.wavelength && (
        <text x={0}
          y={isLens||isScreen ? ry+24 : 44}
          textAnchor="middle" fontSize={8}
          fill={wlToHue(comp.params.wavelength)}
          style={{ pointerEvents:'none', fontFamily:'var(--font-mono)' }}>
          λ={comp.params.wavelength}nm
        </text>
      )}

      {/* f= lentille */}
      {comp.type === 'lens' && comp.params?.focalLength && (
        <text x={0} y={ry+24}
          textAnchor="middle" fontSize={8} fill="var(--lb-hint)"
          style={{ pointerEvents:'none', fontFamily:'var(--font-mono)' }}>
          f={comp.params.focalLength}mm
        </text>
      )}
    </g>
  )
}

// ─── Grille — supporte zoom X/Y indépendants ──────────────────────

function GridBg({ zoom, pan }) {
  const sx = 40 * zoom.x   // taille grille horizontal
  const sy = 40 * zoom.y   // taille grille vertical
  return (
    <div style={{
      position:        'absolute',
      inset:           0,
      backgroundImage: `
        linear-gradient(to right,  var(--lb-border) 1px, transparent 1px),
        linear-gradient(to bottom, var(--lb-border) 1px, transparent 1px)
      `,
      backgroundSize:     `${sx}px ${sy}px`,
      backgroundPosition: `${pan.x % sx}px ${pan.y % sy}px`,
      opacity:            0.7,
      pointerEvents:      'none',
    }}/>
  )
}

// ─── Toolbar — affiche zoom X et Y ───────────────────────────────

function CanvasToolbar({ zoom, setZoom, setZoomX, setZoomY }) {
  return (
    <div style={{
      position:'absolute', bottom:16, right:16,
      display:'flex', flexDirection:'column', gap:3,
      background:'var(--lb-surface)',
      border:'1px solid var(--lb-border)',
      borderRadius:8, padding:6,
      boxShadow:'0 2px 8px rgba(0,0,0,.08)',
    }}>
      {/* Zoom global */}
      {[
        { label:'+',  title:'Zoom avant',    fn:() => setZoom(zoom.x+0.1) },
        { label:'−',  title:'Zoom arrière',  fn:() => setZoom(zoom.x-0.1) },
        { label:'⌂',  title:'Réinitialiser', fn:() => setZoom(1.0)        },
      ].map(t => (
        <button key={t.label} onClick={t.fn} title={t.title} style={btnStyle}>
          {t.label}
        </button>
      ))}

      <div style={{ height:1, background:'var(--lb-border)', margin:'2px 0' }}/>

      {/* Zoom X/Y indépendants */}
      {[
        { label:'↔+', title:'Élargir (Shift+molette)',   fn:()=>setZoomX(zoom.x+0.1) },
        { label:'↔−', title:'Rétrécir (horizontal)',      fn:()=>setZoomX(zoom.x-0.1) },
        { label:'↕+', title:'Étirer (Ctrl+molette)',      fn:()=>setZoomY(zoom.y+0.1) },
        { label:'↕−', title:'Comprimer (vertical)',       fn:()=>setZoomY(zoom.y-0.1) },
      ].map(t => (
        <button key={t.label} onClick={t.fn} title={t.title}
          style={{ ...btnStyle, fontSize:10 }}>
          {t.label}
        </button>
      ))}

      {/* Indicateurs X/Y */}
      <div style={{
        textAlign:'center', fontSize:8,
        color:'var(--lb-hint)', fontFamily:'var(--font-mono)', marginTop:2,
        lineHeight:1.5,
      }}>
        X:{Math.round(zoom.x*100)}%<br/>
        Y:{Math.round(zoom.y*100)}%
      </div>
    </div>
  )
}

const btnStyle = {
  width:28, height:24, borderRadius:4,
  border:'1px solid var(--lb-border)',
  background:'transparent', color:'var(--lb-muted)',
  cursor:'pointer', fontSize:13,
  display:'flex', alignItems:'center', justifyContent:'center',
  fontFamily:'var(--font-mono)',
}

// ─── Hint vide ────────────────────────────────────────────────────

function EmptyHint() {
  return (
    <div style={{
      position:'absolute', top:'50%', left:'50%',
      transform:'translate(-50%,-50%)',
      textAlign:'center', color:'var(--lb-hint)', pointerEvents:'none',
    }}>
      <svg width={48} height={48} viewBox="0 0 100 100"
        style={{ opacity:.15, display:'block', margin:'0 auto 12px' }}>
        <rect x="10" y="10" width="25" height="25" fill="var(--lb-text)"/>
        <path d="M 35 22.5 L 77.5 22.5 L 77.5 65"
          fill="none" stroke="var(--lb-text)" strokeWidth="4" strokeLinecap="square"/>
        <path d="M 65 77.5 L 22.5 77.5 L 22.5 35"
          fill="none" stroke="var(--lb-text)" strokeWidth="4" strokeLinecap="square"/>
        <rect x="65" y="65" width="25" height="25" fill="var(--lb-text)"/>
      </svg>
      <div style={{ fontSize:13, color:'var(--lb-muted)' }}>
        Glisse un composant depuis la sidebar
      </div>
      <div style={{ fontSize:10, marginTop:6, fontFamily:'var(--font-mono)' }}>
        Alt+clic pour déplacer · Molette pour zoomer
      </div>
    </div>
  )
}

// ─── Status overlay ───────────────────────────────────────────────

function StatusOverlay({ components, isRunning, results }) {
  const src = components.find(c => c.type === 'source')
  return (
    <div style={{
      position:'absolute', bottom:16, left:16,
      background:'var(--lb-surface)',
      border:'1px solid var(--lb-border)',
      borderRadius:8, padding:'8px 12px',
      fontSize:10, fontFamily:'var(--font-mono)',
      boxShadow:'0 2px 8px rgba(0,0,0,.08)',
    }}>
      <div style={{
        color:        isRunning ? '#27ae60' : 'var(--lb-muted)',
        fontWeight:   600, marginBottom:4,
      }}>
        {isRunning ? '● Simulation active' : '○ En pause'}
      </div>
      {src?.params?.wavelength && (
        <div style={{ color:'var(--lb-muted)' }}>
          λ = {src.params.wavelength} nm
        </div>
      )}
      {results?.durationMs != null && (
        <div style={{ color:'var(--lb-hint)', marginTop:2 }}>
          {results.durationMs.toFixed(1)} ms
        </div>
      )}
    </div>
  )
}

// ─── Utils ───────────────────────────────────────────────────────

function buildOptions(fidelity) {
  const p = {
    fast:     { numRays:3,  rayLength:1200, aberrations:false },
    standard: { numRays:7,  rayLength:1200, aberrations:false },
    precise:  { numRays:15, rayLength:1200, aberrations:true  },
    max:      { numRays:31, rayLength:1200, aberrations:true  },
  }
  return p[fidelity] || p.standard
}

function wlToHue(wl) {
  if (!wl)     return 'var(--lb-text)'
  if (wl < 440) return '#8e44ad'
  if (wl < 490) return '#2980b9'
  if (wl < 510) return '#16a085'
  if (wl < 580) return '#27ae60'
  if (wl < 645) return '#f39c12'
  return '#e74c3c'
}