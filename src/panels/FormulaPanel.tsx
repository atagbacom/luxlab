import React, { useMemo } from 'react'
import { resolveActiveFormulas } from './formulas'
import type { FormulaDef } from '../types'

// ─── Props ───────────────────────────────────────────────────────
interface FormulaPanelProps {
  components: Array<{ type: string; params: Record<string, unknown> }>
  results:    Record<string, unknown>   // résultats bruts de simulation (waveResults, etc.)
}

// ─── Formate une valeur numérique selon son unité ─────────────────
function formatValue(value: number, unit: string): string {
  if (unit === 'mm') {
    if (Math.abs(value) < 0.001) return `${(value * 1e6).toFixed(1)} nm`
    if (Math.abs(value) < 1)     return `${(value * 1000).toFixed(1)} µm`
    return `${value.toFixed(3)} mm`
  }
  if (unit === 'nm') return `${value.toFixed(1)} nm`
  if (unit === '°')  return `${value.toFixed(2)}°`
  if (unit === 'cm⁻¹') return `${value.toFixed(4)} cm⁻¹`
  if (unit === 'cm') return `${value.toFixed(3)} cm`
  if (unit === '')   return value.toFixed(4)
  return `${value.toFixed(3)} ${unit}`
}

// ─── Carte d'une formule individuelle ──────────────────────────────
const FormulaCard: React.FC<{ formula: FormulaDef }> = ({ formula }) => {
  return (
    <div style={styles.card}>
      <div style={styles.cardHeader}>
        <span style={styles.cardTitle}>{formula.name}</span>
      </div>

      {/* Formule en notation symbolique */}
      <div style={styles.formulaDisplay}>
        {formula.plainText}
      </div>

      {/* Variables avec valeurs courantes */}
      <div style={styles.variablesGrid}>
        {formula.variables.map((v) => (
          <div key={v.symbol} style={styles.variableRow}>
            <span style={styles.varSymbol}>{v.symbol}</span>
            <span style={styles.varEquals}>=</span>
            <span style={styles.varValue}>{formatValue(v.value, v.unit)}</span>
            <span style={styles.varLabel}>{v.label}</span>
          </div>
        ))}
      </div>

      {/* Résultat mis en évidence */}
      <div style={styles.resultRow}>
        <span style={styles.resultSymbol}>{formula.result.symbol}</span>
        <span style={styles.varEquals}>=</span>
        <span style={styles.resultValue}>
          {formatValue(formula.result.value, formula.result.unit)}
        </span>
      </div>

      {/* Calcul détaillé — substitution complète */}
      <div style={styles.substitution}>
        {formula.result.symbol} = {formula.plainText.split('=')[1]?.trim() ?? ''}
        {' '}avec{' '}
        {formula.variables.map((v, i) => (
          <span key={v.symbol}>
            {i > 0 && ', '}
            {v.symbol}={formatValue(v.value, v.unit)}
          </span>
        ))}
      </div>
    </div>
  )
}

// ─── Composant principal ──────────────────────────────────────────
export const FormulaPanel: React.FC<FormulaPanelProps> = ({ components, results }) => {
  const formulas = useMemo(
    () => resolveActiveFormulas(components, results),
    [components, results]
  )

  if (formulas.length === 0) {
    return (
      <div style={styles.empty}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" style={{ opacity: 0.4 }}>
          <path d="M5 19 L19 5 M8 19 L19 8" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
        <span style={styles.emptyText}>
          Aucune formule disponible pour ce montage.
          Lance la simulation pour voir la physique en action.
        </span>
      </div>
    )
  }

  return (
    <div style={styles.wrap}>
      <div style={styles.header}>
        <span style={styles.headerTitle}>Formules</span>
        <span style={styles.headerCount}>{formulas.length}</span>
      </div>
      <div style={styles.list}>
        {formulas.map((f) => (
          <FormulaCard key={f.id} formula={f} />
        ))}
      </div>
    </div>
  )
}

// ─── Styles ──────────────────────────────────────────────────────
const styles: Record<string, React.CSSProperties> = {
  wrap: {
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    padding: '10px 12px',
    borderBottom: '0.5px solid var(--border)',
  },
  headerTitle: {
    fontSize: '12px',
    fontWeight: 500,
    color: 'var(--text-secondary)',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
  },
  headerCount: {
    fontSize: '10px',
    background: 'var(--bg-accent)',
    color: 'var(--text-accent)',
    borderRadius: '8px',
    padding: '1px 6px',
  },
  list: {
    flex: 1,
    overflowY: 'auto',
    padding: '10px',
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  },
  card: {
    background: 'var(--surface-1)',
    border: '0.5px solid var(--border)',
    borderRadius: '10px',
    padding: '12px',
  },
  cardHeader: {
    marginBottom: '8px',
  },
  cardTitle: {
    fontSize: '12px',
    fontWeight: 500,
    color: 'var(--text-primary)',
  },
  formulaDisplay: {
    fontFamily: 'var(--font-mono, monospace)',
    fontSize: '15px',
    color: 'var(--text-accent)',
    textAlign: 'center',
    padding: '10px',
    background: 'var(--surface-2)',
    borderRadius: '8px',
    marginBottom: '10px',
    letterSpacing: '0.02em',
  },
  variablesGrid: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
    marginBottom: '8px',
  },
  variableRow: {
    display: 'flex',
    alignItems: 'baseline',
    gap: '6px',
    fontSize: '12px',
  },
  varSymbol: {
    fontFamily: 'var(--font-mono, monospace)',
    color: 'var(--text-primary)',
    fontWeight: 500,
    minWidth: '20px',
  },
  varEquals: {
    color: 'var(--text-secondary)',
  },
  varValue: {
    fontFamily: 'var(--font-mono, monospace)',
    color: 'var(--text-success)',
    fontWeight: 500,
  },
  varLabel: {
    color: 'var(--text-secondary)',
    fontSize: '11px',
    marginLeft: 'auto',
  },
  resultRow: {
    display: 'flex',
    alignItems: 'baseline',
    gap: '6px',
    padding: '8px 10px',
    background: 'var(--bg-accent)',
    borderRadius: '7px',
    marginBottom: '8px',
  },
  resultSymbol: {
    fontFamily: 'var(--font-mono, monospace)',
    color: 'var(--text-accent)',
    fontWeight: 600,
    fontSize: '13px',
  },
  resultValue: {
    fontFamily: 'var(--font-mono, monospace)',
    color: 'var(--text-accent)',
    fontWeight: 600,
    fontSize: '14px',
  },
  substitution: {
    fontSize: '11px',
    color: 'var(--text-secondary)',
    fontStyle: 'italic',
    lineHeight: 1.5,
  },
  empty: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    padding: '40px 20px',
    textAlign: 'center',
    color: 'var(--text-secondary)',
  },
  emptyText: {
    fontSize: '12px',
    lineHeight: 1.6,
  },
}
