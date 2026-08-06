import React, { useEffect, useRef } from 'react'
import type { UserLevel } from '../types'

interface WelcomeScreenProps {
  onStart: (level: UserLevel) => void
}

// ─── Animation canvas minimaliste — rayons qui traversent une lentille ─
const DemoCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const rafRef    = useRef<number>(0)
  const tRef      = useRef<number>(0)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const W = canvas.width  = 480
    const H = canvas.height = 180

    // Lentille convergente à x=240, f=60px
    const lx = 240
    const f  = 60

    // Source à x=120, y=H/2
    const sx = 120
    const sy = H / 2

    // 5 rayons parallèles
    const offsets = [-50, -25, 0, 25, 50]

    // Couleurs λ → hsl approximatif
    const colors = ['#c084fc', '#5b9bd5', '#7ecb8f', '#e6a84a', '#e05c5c']

    const draw = (t: number) => {
      ctx.clearRect(0, 0, W, H)

      // Fond
      ctx.fillStyle = '#0e0e0c'
      ctx.fillRect(0, 0, W, H)

      // Lentille
      ctx.save()
      ctx.strokeStyle = '#5b9bd5'
      ctx.lineWidth = 2
      ctx.globalAlpha = 0.8
      ctx.beginPath()
      ctx.moveTo(lx, H / 2 - 70)
      ctx.bezierCurveTo(lx + 18, H / 2 - 40, lx + 18, H / 2 + 40, lx, H / 2 + 70)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(lx, H / 2 - 70)
      ctx.bezierCurveTo(lx - 18, H / 2 - 40, lx - 18, H / 2 + 40, lx, H / 2 + 70)
      ctx.stroke()
      ctx.restore()

      // Écran
      ctx.save()
      ctx.strokeStyle = '#7ecb8f'
      ctx.lineWidth = 3
      ctx.globalAlpha = 0.6
      ctx.beginPath()
      ctx.moveTo(lx + f, H / 2 - 40)
      ctx.lineTo(lx + f, H / 2 + 40)
      ctx.stroke()
      ctx.restore()

      // Phase d'animation (0→1 en 2s)
      const phase = (Math.sin(t * 0.8) * 0.5 + 0.5)

      offsets.forEach((oy, i) => {
        const rayY  = sy + oy
        const color = colors[i]

        // Segment avant lentille
        const progress = Math.min(1, phase * 1.4)
        const x1end = sx + (lx - sx) * progress

        ctx.save()
        ctx.strokeStyle = color
        ctx.lineWidth = 1.5
        ctx.globalAlpha = 0.75
        ctx.shadowColor = color
        ctx.shadowBlur  = 6
        ctx.beginPath()
        ctx.moveTo(sx, rayY)
        ctx.lineTo(x1end, rayY)
        ctx.stroke()

        // Segment après lentille (convergeant vers f)
        if (progress >= 1) {
          const progress2 = Math.min(1, (phase - 0.7) * 3.3)
          const focalY    = sy   // converge vers l'axe
          const xFoc      = lx + f
          const x2end     = lx + (xFoc - lx) * progress2
          const y2end     = rayY + (focalY - rayY) * progress2

          ctx.beginPath()
          ctx.moveTo(lx, rayY)
          ctx.lineTo(x2end, y2end)
          ctx.stroke()
        }
        ctx.restore()
      })

      // Point focal animé
      if (phase > 0.9) {
        const alpha = (phase - 0.9) * 10
        ctx.save()
        ctx.fillStyle = '#fff'
        ctx.globalAlpha = alpha * 0.9
        ctx.shadowColor = '#fff'
        ctx.shadowBlur  = 12
        ctx.beginPath()
        ctx.arc(lx + f, sy, 3, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }
    }

    const loop = (ts: number) => {
      if (!tRef.current) tRef.current = ts
      const t = (ts - tRef.current) / 1000
      draw(t)
      rafRef.current = requestAnimationFrame(loop)
    }

    rafRef.current = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(rafRef.current)
  }, [])

  return (
    <canvas
      ref={canvasRef}
      style={{
        width: '100%',
        maxWidth: '480px',
        height: 'auto',
        borderRadius: '12px',
        border: '0.5px solid var(--border)',
      }}
    />
  )
}

// ─── WelcomeScreen ────────────────────────────────────────────────
// FIX : l'étape "Quel est ton niveau ?" demandait à l'utilisateur de
// s'auto-étiqueter (Débutant/Licence/Recherche, avec libellés scolaires)
// avant même d'avoir vu l'outil. Retirée — tout est visible par défaut
// (niveau 'research', le plus permissif), c'est le choix de domaine
// ci-dessous et la visite guidée qui orientent, pas une case à cocher
// sur soi-même. Le filtrage par niveau reste disponible en interne
// (Sidebar, LevelSelector) pour qui veut le réduire, mais n'est plus
// un préalable obligatoire.
export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({ onStart }) => {
  return (
    <div style={styles.overlay}>
      <div style={styles.modal}>

        {/* Logo + titre */}
        <div style={styles.header}>
          <div style={styles.logo}>
            <svg width="36" height="36" viewBox="0 0 36 36" fill="none">
              <circle cx="18" cy="18" r="16" stroke="#5b9bd5" strokeWidth="1.5" />
              <path d="M8 18 Q12 12 18 18 Q24 24 28 18"
                stroke="#5b9bd5" strokeWidth="2" fill="none" strokeLinecap="round" />
              <circle cx="18" cy="18" r="3" fill="#5b9bd5" />
            </svg>
          </div>
          <div>
            <div style={styles.title}>LuxLab</div>
            <div style={styles.tagline}>Simulateur de physique optique</div>
          </div>
        </div>

        {/* Animation démo */}
        <div style={styles.demoWrap}>
          <DemoCanvas />
          <div style={styles.demoCaption}>
            Glisse des composants → observe la lumière en temps réel
          </div>
        </div>

        {/* 3 points clés */}
        <div style={styles.features}>
          {[
            { icon: '◎', label: 'Optique géométrique', desc: 'Lentilles, miroirs, prismes' },
            { icon: '≈', label: 'Optique ondulatoire', desc: 'Interférences, diffraction' },
            { icon: 'ψ', label: 'Physique quantique', desc: 'Photons, Bell, Schrödinger' },
          ].map((f) => (
            <div key={f.icon} style={styles.feature}>
              <div style={styles.featureIcon}>{f.icon}</div>
              <div style={styles.featureLabel}>{f.label}</div>
              <div style={styles.featureDesc}>{f.desc}</div>
            </div>
          ))}
        </div>

        <button style={styles.btnPrimary} onClick={() => onStart('research' as UserLevel)}>
          Commencer
        </button>

      </div>
    </div>
  )
}

// ─── Styles ──────────────────────────────────────────────────────
const styles: Record<string, React.CSSProperties> = {
  overlay: {
    position: 'fixed',
    inset: 0,
    background: 'rgba(0,0,0,0.85)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
    padding: '1rem',
  },
  modal: {
    background: 'var(--surface-2)',
    border: '0.5px solid var(--border)',
    borderRadius: '16px',
    padding: '2rem',
    width: '100%',
    maxWidth: '520px',
    display: 'flex',
    flexDirection: 'column',
    gap: '1.25rem',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
  },
  logo: {
    flexShrink: 0,
  },
  title: {
    fontSize: '22px',
    fontWeight: 600,
    color: 'var(--text-primary)',
    letterSpacing: '-0.02em',
  },
  tagline: {
    fontSize: '13px',
    color: 'var(--text-secondary)',
    marginTop: '2px',
  },
  demoWrap: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '8px',
  },
  demoCaption: {
    fontSize: '12px',
    color: 'var(--text-secondary)',
    textAlign: 'center',
  },
  features: {
    display: 'grid',
    gridTemplateColumns: 'repeat(3,1fr)',
    gap: '8px',
  },
  feature: {
    background: 'var(--surface-1)',
    border: '0.5px solid var(--border)',
    borderRadius: '10px',
    padding: '12px 10px',
    textAlign: 'center',
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
  },
  featureIcon: {
    fontSize: '18px',
    color: 'var(--text-accent)',
  },
  featureLabel: {
    fontSize: '12px',
    fontWeight: 500,
    color: 'var(--text-primary)',
  },
  featureDesc: {
    fontSize: '11px',
    color: 'var(--text-secondary)',
  },
  btnPrimary: {
    padding: '10px 20px',
    background: 'var(--bg-accent)',
    border: 'none',
    borderRadius: '8px',
    color: 'var(--text-accent)',
    fontSize: '14px',
    fontWeight: 500,
    cursor: 'pointer',
    width: '100%',
    transition: 'opacity .15s',
  },
  btnSecondary: {
    padding: '10px 20px',
    background: 'transparent',
    border: '0.5px solid var(--border)',
    borderRadius: '8px',
    color: 'var(--text-secondary)',
    fontSize: '14px',
    cursor: 'pointer',
    transition: 'all .15s',
  },
  stepTitle: {
    fontSize: '16px',
    fontWeight: 500,
    color: 'var(--text-primary)',
  },
  stepSub: {
    fontSize: '12px',
    color: 'var(--text-secondary)',
    lineHeight: 1.6,
  },
  levelDetail: {
    fontSize: '12px',
    color: 'var(--text-secondary)',
    textAlign: 'center',
    padding: '6px',
    background: 'var(--surface-1)',
    borderRadius: '6px',
    border: '0.5px solid var(--border)',
  },
  row: {
    display: 'flex',
    gap: '8px',
  },
}
