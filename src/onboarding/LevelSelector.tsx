import React from 'react'
import { LEVELS } from './levels'
import type { UserLevel } from '../types'

interface LevelSelectorProps {
  current: UserLevel
  onChange: (level: UserLevel) => void
  compact?: boolean   // mode compact pour la sidebar
}

// ─── Icônes SVG pour chaque niveau ───────────────────────────────
const LevelSVG: Record<UserLevel, React.FC<{ size?: number }>> = {
  beginner: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none">
      <circle cx="14" cy="14" r="10" stroke="currentColor" strokeWidth={1.5} fillOpacity={0} />
      <path d="M10 18 L14 10 L18 18" stroke="currentColor" strokeWidth={1.5}
        strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <line x1="11" y1="16" x2="17" y2="16" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" />
    </svg>
  ),
  l2: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none">
      <circle cx="14" cy="14" r="10" stroke="currentColor" strokeWidth={1.5} fillOpacity={0} />
      <path d="M10 18 Q10 13 14 13 Q18 13 18 10" stroke="currentColor" strokeWidth={1.5}
        strokeLinecap="round" fill="none" />
      <line x1="10" y1="18" x2="18" y2="18" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" />
    </svg>
  ),
  research: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none">
      <circle cx="14" cy="14" r="10" stroke="currentColor" strokeWidth={1.5} fillOpacity={0} />
      <path d="M9 10 Q12 10 14 14 Q16 18 19 18" stroke="currentColor" strokeWidth={1.5}
        strokeLinecap="round" fill="none" />
      <path d="M9 18 Q11 14 14 14 Q17 14 19 10" stroke="currentColor" strokeWidth={1.5}
        strokeLinecap="round" fill="none" opacity={0.5} />
    </svg>
  ),
}

// ─── Composant ───────────────────────────────────────────────────
export const LevelSelector: React.FC<LevelSelectorProps> = ({
  current,
  onChange,
  compact = false,
}) => {
  if (compact) {
    return (
      <div style={styles.compact}>
        {LEVELS.map((lvl) => {
          const Icon = LevelSVG[lvl.id]
          const active = current === lvl.id
          return (
            <button
              key={lvl.id}
              title={`${lvl.label} — ${lvl.description}`}
              onClick={() => onChange(lvl.id)}
              style={{
                ...styles.compactBtn,
                ...(active ? styles.compactBtnActive : {}),
              }}
            >
              <Icon size={18} />
            </button>
          )
        })}
      </div>
    )
  }

  return (
    <div style={styles.grid}>
      {LEVELS.map((lvl) => {
        const Icon = LevelSVG[lvl.id]
        const active = current === lvl.id
        return (
          <button
            key={lvl.id}
            onClick={() => onChange(lvl.id)}
            style={{
              ...styles.card,
              ...(active ? styles.cardActive : {}),
            }}
          >
            <div style={{ ...styles.iconWrap, color: active ? 'var(--text-accent)' : 'var(--text-secondary)' }}>
              <Icon size={28} />
            </div>
            <div style={styles.cardLabel}>{lvl.label}</div>
            <div style={styles.cardDesc}>{lvl.description}</div>
            {active && <div style={styles.activeDot} />}
          </button>
        )
      })}
    </div>
  )
}

// ─── Styles ──────────────────────────────────────────────────────
const styles: Record<string, React.CSSProperties> = {
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(3, 1fr)',
    gap: '8px',
  },
  card: {
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '6px',
    padding: '14px 10px',
    background: 'var(--surface-1)',
    border: '0.5px solid var(--border)',
    borderRadius: '10px',
    cursor: 'pointer',
    transition: 'all .15s',
    textAlign: 'center',
  },
  cardActive: {
    background: 'var(--bg-accent)',
    borderColor: 'var(--border-accent)',
  },
  iconWrap: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardLabel: {
    fontSize: '13px',
    fontWeight: 500,
    color: 'var(--text-primary)',
  },
  cardDesc: {
    fontSize: '11px',
    color: 'var(--text-secondary)',
    lineHeight: 1.4,
  },
  activeDot: {
    position: 'absolute',
    top: '8px',
    right: '8px',
    width: '6px',
    height: '6px',
    borderRadius: '50%',
    background: 'var(--text-accent)',
  },
  // Compact (sidebar)
  compact: {
    display: 'flex',
    gap: '4px',
    alignItems: 'center',
  },
  compactBtn: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '28px',
    height: '28px',
    borderRadius: '6px',
    border: '0.5px solid var(--border)',
    background: 'transparent',
    color: 'var(--text-secondary)',
    cursor: 'pointer',
    transition: 'all .15s',
  },
  compactBtnActive: {
    background: 'var(--bg-accent)',
    borderColor: 'var(--border-accent)',
    color: 'var(--text-accent)',
  },
}
