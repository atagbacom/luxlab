import React, { useMemo } from 'react'
import { useSimStore } from '../store/useSimStore'
import type { ComponentDef, ParamDef } from '../types'

// ─── Formatage des valeurs pour l'affichage ───────────────────────

function formatParam(value: unknown, param: ParamDef): string {
  if (typeof value === 'number') {
    if (param.step && param.step < 0.1) return value.toFixed(2)
    return String(Math.round(value * 100) / 100)
  }
  return String(value ?? '')
}

// ─── Couleur par type de composant ───────────────────────────────

const TYPE_COLORS: Record<string, string> = {
  source: '#e6a84a',
  lens: '#5b9bd5',
  mirror: '#a8a69f',
  prism: '#8e44ad',
  screen: '#7ecb8f',
  slit2: '#5b9bd5',
  grating: '#5b9bd5',
  polarizer: '#5b9bd5',
  filter: '#7ecb8f',
  blocker: '#5f5e5a',
  spectrometer: '#16a085',
  'gamma-source': '#e05c5c',
  shield: '#e05c5c',
  dosimeter: '#e05c5c',
}

// ─── Composant Slider param ───────────────────────────────────────

const ParamSlider: React.FC<{
  param: ParamDef
  value: unknown
  onChange: (key: string, value: unknown) => void
}> = ({ param, value, onChange }) => {
  const numVal = typeof value === 'number' ? value : Number(value ?? param.min ?? 0)
  // FIX : le badge numérique s'affichait pour TOUS les types de param,
  // y compris select/boolean (valeur textuelle, ex. "BK7") — Number()
  // d'une chaîne non numérique donne NaN, affiché tel quel à l'écran.
  const showNumericBadge = param.type === 'range' || param.type === 'number'

  return (
    <div style={styles.paramRow}>
      <div style={styles.paramHeader}>
        <label style={styles.paramLabel}>{param.label}</label>
        {showNumericBadge && (
          <span style={styles.paramValue}>{formatParam(numVal, param)}</span>
        )}
      </div>

      {param.type === 'range' && (
        <input
          type="range"
          min={param.min}
          max={param.max}
          step={param.step ?? 1}
          value={numVal}
          onChange={e => onChange(param.key, Number(e.target.value))}
          style={styles.slider}
        />
      )}

      {param.type === 'number' && (
        <input
          type="number"
          min={param.min}
          max={param.max}
          step={param.step ?? 1}
          value={numVal}
          onChange={e => onChange(param.key, Number(e.target.value))}
          style={styles.numberInput}
        />
      )}

      {param.type === 'select' && (
        <select
          value={String(value ?? '')}
          onChange={e => onChange(param.key, e.target.value)}
          style={styles.select}
        >
          {param.options?.map(opt => (
            <option key={opt} value={opt}>{opt}</option>
          ))}
        </select>
      )}

      {param.type === 'boolean' && (
        <div style={styles.toggleRow}>
          <button
            style={{
              ...styles.toggle,
              ...(value ? styles.toggleOn : {}),
            }}
            onClick={() => onChange(param.key, !value)}
          >
            {value ? 'Activé' : 'Désactivé'}
          </button>
        </div>
      )}

      {param.type === 'color' && (
        <input
          type="color"
          value={String(value ?? '#ffffff')}
          onChange={e => onChange(param.key, e.target.value)}
          style={styles.colorInput}
        />
      )}
    </div>
  )
}

// ─── Formule contextuelle inline ──────────────────────────────────
// Affiche la formule principale du composant sélectionné directement
// dans le PropsPanel — sans avoir à basculer sur l'onglet Formules.

const InlineFormula: React.FC<{
  type: string
  params: Record<string, unknown>
  wavelength: number
}> = ({ type, params, wavelength }) => {
  const hint = useMemo(() => {
    switch (type) {
      case 'lens': {
        const f = Number(params.focalLength ?? 50)
        return { formula: "1/OA' − 1/OA = 1/f'", note: `f' = ${f} mm` }
      }
      case 'slit2': {
        const d = Number(params.separation ?? 0.5)
        const D = Number(params.screenDistance ?? 300)
        const i = (wavelength * 1e-6 * D / d).toFixed(3)
        return { formula: 'i = λD/d', note: `≈ ${i} mm (λ = ${wavelength} nm)` }
      }
      case 'polarizer': {
        const a = Number(params.angle ?? 0)
        return { formula: 'I = I₀·cos²(θ)', note: `θ = ${a}°` }
      }
      case 'prism': {
        const A = Number(params.apexAngle ?? 60)
        return { formula: 'δ = (n−1)·A', note: `A = ${A}°` }
      }
      case 'source': {
        const wl = Number(params.wavelength ?? 550)
        const E = (1240 / wl).toFixed(2)
        return { formula: 'E = hc/λ', note: `E = ${E} eV` }
      }
      default:
        return null
    }
  }, [type, params, wavelength])

  if (!hint) return null

  return (
    <div style={styles.inlineFormula}>
      <div style={styles.formulaText}>{hint.formula}</div>
      <div style={styles.formulaNote}>{hint.note}</div>
    </div>
  )
}

// ─── PropsPanel ──────────────────────────────────────────────────

interface PropsPanelProps {
  componentDefs: ComponentDef[]
  fullWidth?: boolean
}

export const PropsPanel: React.FC<PropsPanelProps> = ({ componentDefs, fullWidth = false }) => {
  const panel = fullWidth ? { ...styles.panel, width: '100%', borderLeft: 'none' } : styles.panel
  const { components, selectedId, updateComponent, removeComponent } = useSimStore()

  const selected = useMemo(
    () => components.find(c => c.id === selectedId) ?? null,
    [components, selectedId]
  )

  const def = useMemo(
    () => componentDefs.find(d => d.type === selected?.type) ?? null,
    [componentDefs, selected]
  )

  const color = selected ? (TYPE_COLORS[selected.type] ?? '#888780') : '#888780'

  // La distance fentes-écran est celle du montage : la régler déplace
  // l'écran, pour que le curseur et le dessin disent la même chose.
  const screen = selected?.type === 'slit2'
    ? components.filter(c => c.type === 'screen' && c.x > selected.x).sort((a, b) => a.x - b.x)[0]
    : undefined
  const params = selected && screen
    ? { ...selected.params, screenDistance: Math.round(screen.x - selected.x) }
    : selected?.params ?? {}
  const wavelength = Number(components.find(c => c.type === 'source')?.params.wavelength ?? 550)

  const handleChange = (key: string, value: unknown) => {
    if (!selectedId) return
    if (key === 'screenDistance' && selected && screen) {
      updateComponent(screen.id, { x: selected.x + Number(value) })
      return
    }
    updateComponent(selectedId, { params: { [key]: value } })
  }

  // ── Rien de sélectionné ──────────────────────────────────────
  if (!selected || !def) {
    return (
      <aside style={panel}>
        <div style={styles.empty}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" opacity={0.3}>
            <rect x="3" y="3" width="18" height="18" rx="3"
              stroke="currentColor" strokeWidth="1.5" />
            <line x1="9" y1="9" x2="15" y2="15"
              stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="15" y1="9" x2="9" y2="15"
              stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <span style={styles.emptyText}>
            Clique sur un composant<br />pour éditer ses propriétés
          </span>
        </div>
      </aside>
    )
  }

  return (
    <aside style={panel}>
      {/* En-tête */}
      <div style={{ ...styles.header, borderColor: color + '40' }}>
        <div style={{ ...styles.typeTag, background: color + '20', color }}>
          {def.label}
        </div>
        <button
          style={styles.deleteBtn}
          title="Supprimer le composant"
          onClick={() => removeComponent(selectedId!)}
        >
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <path d="M2 4h10M5 4V2.5a.5.5 0 01.5-.5h3a.5.5 0 01.5.5V4M6 7v4M8 7v4"
              stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
            <path d="M3 4l.8 7.2a.5.5 0 00.5.3h5.4a.5.5 0 00.5-.3L11 4"
              stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      {/* Formule contextuelle */}
      <InlineFormula type={selected.type} params={params} wavelength={wavelength} />

      {/* Position */}
      <div style={styles.section}>
        <div style={styles.sectionTitle}>Position</div>
        <div style={styles.posRow}>
          <div style={styles.posField}>
            <label style={styles.posLabel}>X</label>
            <input
              type="number"
              value={Math.round(selected.x)}
              onChange={e => updateComponent(selectedId!, { x: Number(e.target.value) })}
              style={styles.posInput}
            />
          </div>
          <div style={styles.posField}>
            <label style={styles.posLabel}>Y</label>
            <input
              type="number"
              value={Math.round(selected.y)}
              onChange={e => updateComponent(selectedId!, { y: Number(e.target.value) })}
              style={styles.posInput}
            />
          </div>
        </div>
      </div>

      {/* Paramètres physiques */}
      {def.paramsDef.length > 0 && (
        <div style={styles.section}>
          <div style={styles.sectionTitle}>Paramètres</div>
          <div style={styles.params}>
            {def.paramsDef.map(param => (
              <ParamSlider
                key={param.key}
                param={param}
                value={params[param.key] ?? param.min ?? 0}
                onChange={handleChange}
              />
            ))}
          </div>
        </div>
      )}
    </aside>
  )
}

// ─── Styles ──────────────────────────────────────────────────────

const styles: Record<string, React.CSSProperties> = {
  panel: {
    width: '220px',
    minWidth: '220px',
    height: '100%',
    display: 'flex',
    flexDirection: 'column',
    background: 'var(--surface-1)',
    borderLeft: '0.5px solid var(--border)',
    overflowY: 'auto',
  },
  empty: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '10px',
    height: '100%',
    padding: '20px',
    textAlign: 'center',
    color: 'var(--text-secondary)',
  },
  emptyText: {
    fontSize: '12px',
    lineHeight: 1.6,
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '10px 12px',
    borderBottom: '0.5px solid var(--border)',
  },
  typeTag: {
    fontSize: '12px',
    fontWeight: 500,
    padding: '3px 8px',
    borderRadius: '6px',
  },
  deleteBtn: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '24px',
    height: '24px',
    background: 'none',
    border: 'none',
    color: 'var(--text-secondary)',
    cursor: 'pointer',
    borderRadius: '5px',
    transition: 'all .15s',
  },
  inlineFormula: {
    margin: '8px 12px 0',
    padding: '8px 10px',
    background: 'var(--bg-accent)',
    borderRadius: '8px',
  },
  formulaText: {
    fontFamily: 'var(--font-mono, monospace)',
    fontSize: '13px',
    color: 'var(--text-accent)',
    fontWeight: 500,
  },
  formulaNote: {
    fontSize: '11px',
    color: 'var(--text-secondary)',
    marginTop: '2px',
  },
  section: {
    padding: '10px 12px',
    borderBottom: '0.5px solid var(--border)',
  },
  sectionTitle: {
    fontSize: '11px',
    fontWeight: 500,
    color: 'var(--text-secondary)',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
    marginBottom: '8px',
  },
  params: {
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
  },
  paramRow: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
  },
  paramHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  paramLabel: {
    fontSize: '11px',
    color: 'var(--text-secondary)',
  },
  paramValue: {
    fontSize: '11px',
    fontFamily: 'var(--font-mono, monospace)',
    color: 'var(--text-primary)',
  },
  slider: {
    width: '100%',
    accentColor: 'var(--text-accent)',
  },
  numberInput: {
    width: '100%',
    padding: '4px 8px',
    background: 'var(--surface-2)',
    border: '0.5px solid var(--border)',
    borderRadius: '5px',
    color: 'var(--text-primary)',
    fontSize: '12px',
    outline: 'none',
  },
  select: {
    width: '100%',
    padding: '4px 8px',
    background: 'var(--surface-2)',
    border: '0.5px solid var(--border)',
    borderRadius: '5px',
    color: 'var(--text-primary)',
    fontSize: '12px',
    outline: 'none',
  },
  toggleRow: {
    display: 'flex',
  },
  toggle: {
    padding: '4px 12px',
    background: 'var(--surface-2)',
    border: '0.5px solid var(--border)',
    borderRadius: '5px',
    color: 'var(--text-secondary)',
    fontSize: '11px',
    cursor: 'pointer',
  },
  toggleOn: {
    background: 'var(--bg-accent)',
    color: 'var(--text-accent)',
    borderColor: 'var(--border-accent)',
  },
  colorInput: {
    width: '100%',
    height: '28px',
    padding: '2px',
    background: 'var(--surface-2)',
    border: '0.5px solid var(--border)',
    borderRadius: '5px',
    cursor: 'pointer',
  },
  posRow: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '6px',
  },
  posField: {
    display: 'flex',
    flexDirection: 'column',
    gap: '3px',
  },
  posLabel: {
    fontSize: '10px',
    color: 'var(--text-secondary)',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
  },
  posInput: {
    padding: '4px 6px',
    background: 'var(--surface-2)',
    border: '0.5px solid var(--border)',
    borderRadius: '5px',
    color: 'var(--text-primary)',
    fontSize: '12px',
    outline: 'none',
    width: '100%',
  },
}
