import { useRef, useEffect, useState } from 'react'

export default function EMPanel({ results, components, isRunning }) {
  const canvasRef = useRef(null)
  const emResult  = results?.emResults
  const [colormap, setColormap] = useState('plasma')

  useEffect(() => {
    const cvs = canvasRef.current
    if (!cvs || !emResult?.field) return

    const n   = emResult.grid_size
    const ctx = cvs.getContext('2d')
    cvs.width  = n
    cvs.height = n

    const img = ctx.createImageData(n, n)

    for (let i = 0; i < n*n; i++) {
      const v = emResult.field[i]   // -1 à +1

      let r, g, b
      if (colormap === 'plasma') {
        // Bleu négatif → blanc zéro → rouge positif
        if (v >= 0) {
          r = Math.round(v * 255)
          g = Math.round((1-v*v) * 80)
          b = Math.round((1-v) * 100)
        } else {
          r = Math.round((1+v)*50)
          g = Math.round((1-v*v)*80)
          b = Math.round(-v * 255)
        }
      } else {
        // Niveaux de gris
        const grey = Math.round((v + 1) / 2 * 255)
        r = g = b = grey
      }

      img.data[i*4]   = Math.min(255, Math.max(0, r))
      img.data[i*4+1] = Math.min(255, Math.max(0, g))
      img.data[i*4+2] = Math.min(255, Math.max(0, b))
      img.data[i*4+3] = 255
    }

    ctx.putImageData(img, 0, 0)

    // Dessiner la position de la source
    const src = components?.find(c => c.type === 'fdtd-source')
    if (src) {
      const sx = Math.floor((src.params?.sourceX || 0.2) * n)
      const sy = Math.floor((src.params?.sourceY || 0.5) * n)
      ctx.beginPath()
      ctx.arc(sx, sy, 2, 0, Math.PI*2)
      ctx.fillStyle = '#ffffff'
      ctx.fill()
    }

    // Obstacle
    const obs = components?.find(c => c.type === 'fdtd-obstacle')
    if (obs) {
      const x1 = Math.floor((obs.params?.x1||0.45)*n)
      const y1 = Math.floor((obs.params?.y1||0.2) *n)
      const x2 = Math.floor((obs.params?.x2||0.5) *n)
      const y2 = Math.floor((obs.params?.y2||0.8) *n)
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'
      ctx.lineWidth   = 1
      ctx.strokeRect(x1, y1, x2-x1, y2-y1)
    }

  }, [emResult, colormap, components])

  if (!isRunning && !emResult) return (
    <div style={{ padding:12, fontSize:10, color:'var(--lb-hint)', textAlign:'center' }}>
      Ajoute une source EM et lance la simulation
    </div>
  )

  if (isRunning && !emResult) {
    return (
      <div style={{ padding:12 }}>
        <div style={{
          display:'flex', alignItems:'center', gap:8,
          fontSize:10, color:'var(--lb-muted)',
        }}>
          {/* Spinner simple */}
          <div style={{
            width:12, height:12, borderRadius:'50%',
            border:'2px solid var(--lb-border)',
            borderTopColor:'var(--lb-text)',
            animation:'spin 1s linear infinite',
          }}/>
          Calcul FDTD en cours...
        </div>
        <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
      </div>
    )
  }

  return (
    <div style={{ padding:'10px 12px' }}>

      <div style={{ fontSize:9, letterSpacing:'.6px',
        color:'var(--lb-muted)', marginBottom:8 }}>
        CHAMP ÉLECTRIQUE Ez
      </div>

      {/* Grille FDTD */}
      <canvas
        ref={canvasRef}
        style={{
          width:        '100%',
          imageRendering:'pixelated',
          borderRadius: 4,
          display:      'block',
          marginBottom: 8,
          border:       '1px solid var(--lb-border)',
        }}
      />

      {/* Colormap */}
      <div style={{ display:'flex', gap:4, marginBottom:8 }}>
        {['plasma','gray'].map(cm => (
          <button key={cm} onClick={() => setColormap(cm)} style={{
            flex:1, padding:'3px 0', fontSize:9,
            border:'1px solid',
            borderColor: colormap===cm ? 'var(--lb-text)' : 'var(--lb-border)',
            background:  colormap===cm ? 'var(--lb-text)' : 'transparent',
            color:       colormap===cm ? '#fff' : 'var(--lb-muted)',
            borderRadius:3, cursor:'pointer', fontFamily:'var(--font-ui)',
          }}>
            {cm}
          </button>
        ))}
      </div>

      {/* Infos */}
      {emResult && (
        <div>
          {[
            ['Grille',       `${emResult.grid_size}×${emResult.grid_size}`],
            ['Durée calcul', `${emResult.duration_ms?.toFixed(1)} ms`],
            ['Max |Ez|',     emResult.max_val?.toExponential(2)],
          ].map(([k,v]) => (
            <div key={k} style={{
              display:'flex', justifyContent:'space-between',
              fontSize:10, marginBottom:3,
            }}>
              <span style={{ color:'var(--lb-muted)' }}>{k}</span>
              <span style={{ color:'var(--lb-text)',
                fontFamily:'var(--font-mono)', fontWeight:500 }}>
                {v}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Légende */}
      {colormap === 'plasma' && (
        <div style={{ marginTop:8 }}>
          <div style={{
            height:8, borderRadius:4,
            background:'linear-gradient(to right, #0000ff, #888888, #ff0000)',
            marginBottom:3,
          }}/>
          <div style={{ display:'flex', justifyContent:'space-between',
            fontSize:8, color:'var(--lb-hint)' }}>
            <span>Ez négatif</span>
            <span>0</span>
            <span>Ez positif</span>
          </div>
        </div>
      )}
    </div>
  )
}