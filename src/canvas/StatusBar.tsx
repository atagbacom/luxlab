import React, { useEffect, useState } from 'react'
import { useSimStore } from '../store/useSimStore'
import { useAppStore } from '../store/useAppStore'
import { useMeasureStore } from '../canvas/useMeasureStore'

// ─── Hook coordonnées souris sur canvas ───────────────────────────

function useCanvasCoords(canvasRef: React.RefObject<HTMLElement | null>) {
  const { zoom, pan } = useAppStore()
  const [pos, setPos] = useState({ x: 0, y: 0 })

  useEffect(() => {
    const el = canvasRef.current
    if (!el) return

    const handler = (e: MouseEvent) => {
      const rect = el.getBoundingClientRect()
      const sx = e.clientX - rect.left
      const sy = e.clientY - rect.top
      setPos({
        x: Math.round((sx - pan.x) / zoom.x),
        y: Math.round((sy - pan.y) / zoom.y),
      })
    }

    el.addEventListener('mousemove', handler)
    return () => el.removeEventListener('mousemove', handler)
  }, [canvasRef, zoom, pan])

  return pos
}

// ─── StatusBar ────────────────────────────────────────────────────

interface StatusBarProps {
  canvasRef: React.RefObject<HTMLElement | null>
}

export const StatusBar: React.FC<StatusBarProps> = ({ canvasRef }) => {
  const { components, isRunning, results, fidelity } = useSimStore()
  const { level, scale } = useAppStore()
  const { measurements } = useMeasureStore()
  const pos = useCanvasCoords(canvasRef)

  const durationMs = results?.durationMs
  const rayCount = results?.rays.length ?? 0

  return (
    <footer style={styles.bar}>
      {/* Gauche : coordonnées + composants */}
      <div style={styles.group}>
        <span style={styles.item}>
          <span style={styles.muted}>x:</span>
          <span style={styles.mono}>{pos.x}</span>
          <span style={styles.muted}>y:</span>
          <span style={styles.mono}>{pos.y}</span>
        </span>
        <span style={styles.sep} />
        <span style={styles.item}>
          <span style={styles.mono}>{components.length}</span>
          <span style={styles.muted}> composant{components.length !== 1 ? 's' : ''}</span>
        </span>
        {measurements.length > 0 && (
          <>
            <span style={styles.sep} />
            <span style={{ ...styles.item, color: 'var(--text-success)' }}>
              <span style={styles.mono}>{measurements.length}</span>
              <span style={styles.muted}> mesure{measurements.length !== 1 ? 's' : ''}</span>
            </span>
          </>
        )}
      </div>

      {/* Centre : état simulation */}
      <div style={styles.group}>
        {isRunning && (
          <span style={styles.runningBadge}>
            <span style={styles.runningDot} />
            Simulation active
          </span>
        )}
        {durationMs !== undefined && (
          <span style={styles.item}>
            <span style={styles.muted}>{rayCount} rayons · </span>
            <span style={styles.mono}>{durationMs.toFixed(1)} ms</span>
          </span>
        )}
      </div>

      {/* Droite : fidélité + niveau + scale */}
      <div style={styles.group}>
        <span style={styles.item}>
          <span style={styles.muted}>Fidélité : </span>
          <span style={styles.mono}>{fidelity}</span>
        </span>
        <span style={styles.sep} />
        <span style={styles.item}>
          <span style={styles.muted}>1px = </span>
          <span style={styles.mono}>{scale} mm</span>
        </span>
        <span style={styles.sep} />
        <span style={{ ...styles.item, color: 'var(--text-accent)' }}>
          {level === 'beginner' ? 'Débutant' : level === 'l2' ? 'Licence' : 'Recherche'}
        </span>
      </div>
    </footer>
  )
}

// ─── Styles ──────────────────────────────────────────────────────

const styles: Record<string, React.CSSProperties> = {
  bar: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: '26px',
    padding: '0 12px',
    background: 'var(--surface-1)',
    borderTop: '0.5px solid var(--border)',
    flexShrink: 0,
    fontSize: '11px',
    gap: '8px',
  },
  group: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
  },
  item: {
    display: 'flex',
    alignItems: 'center',
    gap: '3px',
    color: 'var(--text-secondary)',
  },
  muted: {
    color: 'var(--text-secondary)',
    opacity: 0.6,
  },
  mono: {
    fontFamily: 'var(--font-mono, monospace)',
    color: 'var(--text-secondary)',
  },
  sep: {
    width: '1px',
    height: '12px',
    background: 'var(--border)',
  },
  runningBadge: {
    display: 'flex',
    alignItems: 'center',
    gap: '5px',
    color: 'var(--text-success)',
    fontSize: '11px',
  },
  runningDot: {
    width: '6px',
    height: '6px',
    borderRadius: '50%',
    background: 'var(--text-success)',
    animation: 'pulse 1.2s infinite',
  },
}
