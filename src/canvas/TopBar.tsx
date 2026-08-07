import React, { useState } from 'react'
import { useSimStore } from '../store/useSimStore'
import { useAppStore } from '../store/useAppStore'
import { MeasureToolButton } from '../canvas/MeasureTool'
import { ExportPanel } from '../formats/ExportPanel'
import type { PhysicsDomain, ComponentDef } from '../types'

// ─── Logo LuxLab ─────────────────────────────────────────────────

const Logo: React.FC = () => (
  <div style={styles.logo}>
    <svg width="22" height="22" viewBox="0 0 22 22" fill="none">
      <circle cx="11" cy="11" r="9" stroke="#5b9bd5" strokeWidth="1.4" />
      <path d="M5 11 Q8 7 11 11 Q14 15 17 11"
        stroke="#5b9bd5" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      <circle cx="11" cy="11" r="2.5" fill="#5b9bd5" />
    </svg>
    <span style={styles.logoText}>LuxLab</span>
  </div>
)

// ─── Badge WASM status ────────────────────────────────────────────

const WasmBadge: React.FC = () => {
  const { wasmStatus, wasmVersion } = useAppStore()

  const cfg = {
    loading: { label: 'Moteur…', color: 'var(--text-secondary)', bg: 'var(--surface-2)' },
    ready: { label: `WASM ${wasmVersion}`, color: 'var(--text-success)', bg: 'var(--bg-success)' },
    fallback: { label: 'JS (dégradé)', color: 'var(--text-warning)', bg: 'var(--bg-warning)' },
    error: { label: 'Moteur erreur', color: 'var(--text-danger)', bg: 'var(--bg-danger)' },
  }[wasmStatus]

  return (
    <div
      title={
        wasmStatus === 'fallback'
          ? 'Le moteur WASM est indisponible. Les calculs tournent en JavaScript (résultats identiques, performances réduites).'
          : wasmStatus === 'ready'
            ? `Moteur physique WASM actif — v${wasmVersion}`
            : undefined
      }
      style={{ ...styles.badge, background: cfg.bg, color: cfg.color }}
    >
      <div style={{
        ...styles.badgeDot,
        background: cfg.color,
        animation: wasmStatus === 'loading' ? 'pulse 1.2s infinite' : 'none',
      }} />
      {cfg.label}
    </div>
  )
}

// ─── Sélecteur fidélité ────────────────────────────────────────────

const FidelitySelect: React.FC = () => {
  const { fidelity, setFidelity } = useSimStore()

  return (
    <select
      value={fidelity}
      onChange={e => setFidelity(e.target.value as typeof fidelity)}
      title="Fidélité de simulation"
      style={styles.select}
    >
      <option value="fast">Rapide (3 rayons)</option>
      <option value="standard">Standard (7 rayons)</option>
      <option value="precise">Précis (15 rayons)</option>
      <option value="max">Maximum (31 rayons)</option>
    </select>
  )
}

// ─── Contrôles zoom ───────────────────────────────────────────────

const ZoomControls: React.FC = () => {
  const { zoom, setZoom, setPan } = useAppStore()
  const pct = Math.round(zoom.x * 100)

  return (
    <div style={styles.zoomGroup}>
      <button style={styles.iconBtn}
        title="Dézoomer"
        onClick={() => setZoom(Math.max(0.15, zoom.x * 0.8))}>
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
          <circle cx="6" cy="6" r="4" stroke="currentColor" strokeWidth="1.2" />
          <line x1="4" y1="6" x2="8" y2="6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          <line x1="9.5" y1="9.5" x2="12.5" y2="12.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      </button>

      <span
        style={styles.zoomLabel}
        title="Cliquer pour réinitialiser le zoom"
        onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }) }}
      >
        {pct}%
      </span>

      <button style={styles.iconBtn}
        title="Zoomer"
        onClick={() => setZoom(Math.min(5, zoom.x * 1.25))}>
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
          <circle cx="6" cy="6" r="4" stroke="currentColor" strokeWidth="1.2" />
          <line x1="4" y1="6" x2="8" y2="6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          <line x1="6" y1="4" x2="6" y2="8" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          <line x1="9.5" y1="9.5" x2="12.5" y2="12.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  )
}

// ─── Nom du projet éditable ───────────────────────────────────────

const ProjectName: React.FC = () => {
  const { projectName, setProjectName } = useSimStore()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(projectName)

  const commit = () => {
    setProjectName(draft.trim() || 'Simulation sans titre')
    setEditing(false)
  }

  if (editing) {
    return (
      <input
        autoFocus
        value={draft}
        onChange={e => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setEditing(false) }}
        style={styles.nameInput}
      />
    )
  }

  return (
    <span
      style={styles.projectName}
      title="Cliquer pour renommer"
      onClick={() => { setDraft(projectName); setEditing(true) }}
    >
      {projectName}
    </span>
  )
}

// ─── Bouton Simuler ───────────────────────────────────────────────

const SimButton: React.FC = () => {
  const { isRunning, toggleSim, components } = useSimStore()
  const hasComponents = components.length > 0

  return (
    <button
      data-tour="simulate-btn"
      disabled={!hasComponents}
      onClick={toggleSim}
      title={isRunning ? 'Arrêter la simulation (Ctrl+Entrée)' : 'Lancer la simulation (Ctrl+Entrée)'}
      style={{
        ...styles.simBtn,
        ...(isRunning ? styles.simBtnActive : {}),
        ...(!hasComponents ? styles.simBtnDisabled : {}),
      }}
    >
      {isRunning ? (
        <>
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <rect x="2" y="2" width="3" height="8" rx="1" fill="currentColor" />
            <rect x="7" y="2" width="3" height="8" rx="1" fill="currentColor" />
          </svg>
          Pause
        </>
      ) : (
        <>
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <path d="M3 2 L10 6 L3 10 Z" fill="currentColor" />
          </svg>
          Simuler
        </>
      )}
    </button>
  )
}

// ─── Bouton effacer le canvas ─────────────────────────────────────

const ClearButton: React.FC = () => {
  const { clearComponents, components } = useSimStore()
  const [confirm, setConfirm] = useState(false)

  if (!components.length) return null

  if (confirm) {
    return (
      <div style={styles.confirmRow}>
        <span style={styles.confirmText}>Effacer tout ?</span>
        <button style={styles.confirmYes} onClick={() => { clearComponents(); setConfirm(false) }}>Oui</button>
        <button style={styles.confirmNo} onClick={() => setConfirm(false)}>Non</button>
      </div>
    )
  }

  return (
    <button
      style={styles.iconBtn}
      title="Effacer le canvas"
      onClick={() => setConfirm(true)}
    >
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
        <path d="M2 4h10M5 4V2.5a.5.5 0 01.5-.5h3a.5.5 0 01.5.5V4M3 4l.8 7.2a.5.5 0 00.5.3h5.4a.5.5 0 00.5-.3L11 4"
          stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      </svg>
    </button>
  )
}

// ─── Domaines physiques actifs ────────────────────────────────────
// Isoler un phénomène (ex. garder la géométrie sans l'interférence
// des fentes) ou alléger le calcul — couplé par défaut, jamais
// l'inverse. cf. EngineOrchestrator.applyActiveDomains.

const DOMAIN_LABELS: Record<PhysicsDomain, string> = {
  geo: 'Géométrique', wave: 'Ondulatoire', nuclear: 'Nucléaire',
  quantum: 'Quantique', spectro: 'Spectroscopie', em: 'Électromagnétique',
}

const DomainToggle: React.FC = () => {
  const { activeDomains, toggleDomain } = useAppStore()
  const [open, setOpen] = useState(false)
  const activeCount = Object.values(activeDomains).filter(Boolean).length
  const totalCount = Object.keys(activeDomains).length

  return (
    <div style={{ position: 'relative' }}>
      <button
        style={styles.iconBtn}
        title="Domaines physiques actifs — désactiver pour isoler un phénomène"
        onClick={() => setOpen((v) => !v)}
      >
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
          <circle cx="5" cy="5" r="3" stroke="currentColor" strokeWidth="1.2" />
          <circle cx="9.5" cy="9" r="3" stroke="currentColor" strokeWidth="1.2" />
        </svg>
      </button>
      {open && (
        <div style={styles.domainPopover}>
          <div style={styles.domainPopoverTitle}>
            Domaines actifs ({activeCount}/{totalCount})
          </div>
          {(Object.keys(DOMAIN_LABELS) as PhysicsDomain[]).map((d) => (
            <label key={d} style={styles.domainRow}>
              <input
                type="checkbox"
                checked={activeDomains[d]}
                onChange={() => toggleDomain(d)}
              />
              {DOMAIN_LABELS[d]}
            </label>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── Thème clair/sombre ───────────────────────────────────────────

const ThemeToggle: React.FC = () => {
  const { theme, toggleTheme } = useAppStore()
  const isLight = theme === 'light'

  return (
    <button
      style={styles.iconBtn}
      title={isLight ? 'Passer en thème sombre' : 'Passer en thème clair'}
      onClick={toggleTheme}
    >
      {isLight ? (
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
          <circle cx="7" cy="7" r="3" stroke="currentColor" strokeWidth="1.2" />
          <path d="M7 1v1.5M7 11.5V13M1 7h1.5M11.5 7H13M2.8 2.8l1 1M10.2 10.2l1 1M11.2 2.8l-1 1M3.8 10.2l-1 1"
            stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      ) : (
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
          <path d="M11.5 8.5A5 5 0 116 1.6a4 4 0 105.5 6.9z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
      )}
    </button>
  )
}

// ─── Export PNG/PDF/CSV ───────────────────────────────────────────
// ExportPanel existait déjà (PNG/PDF avec image canvas/CSV) mais
// n'était importé nulle part dans l'app — orpheline depuis la Phase 2.

const ExportButton: React.FC<{ componentDefs: ComponentDef[] }> = ({ componentDefs }) => {
  const [open, setOpen] = useState(false)
  const { components, results, projectName, canvasEl } = useSimStore()

  const labeledComponents = components.map(c => ({
    type: c.type,
    label: componentDefs.find(d => d.type === c.type)?.label ?? c.type,
    params: c.params,
  }))

  return (
    <div style={{ position: 'relative' }}>
      <button
        style={styles.iconBtn}
        title="Exporter (PNG / PDF / CSV)"
        onClick={() => setOpen((v) => !v)}
      >
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
          <path d="M7 1v8M4 6l3 3 3-3M2 11h10" stroke="currentColor" strokeWidth="1.2"
            strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </svg>
      </button>
      {open && (
        <div style={styles.exportPopover}>
          <ExportPanel
            canvasRef={{ current: canvasEl }}
            components={labeledComponents}
            results={(results as unknown as Record<string, unknown>) ?? {}}
            projectName={projectName}
          />
        </div>
      )}
    </div>
  )
}

// ─── Raccourcis clavier (affichage) ──────────────────────────────

const KeyHint: React.FC<{ keys: string }> = ({ keys }) => (
  <kbd style={styles.kbd}>{keys}</kbd>
)

// ─── TopBar complète ──────────────────────────────────────────────

interface TopBarProps {
  componentDefs?: ComponentDef[]
}

export const TopBar: React.FC<TopBarProps> = ({ componentDefs = [] }) => {
  return (
    <header style={styles.bar}>
      {/* Gauche : logo + nom projet */}
      <div style={styles.left}>
        <Logo />
        <div style={styles.divider} />
        <ProjectName />
      </div>

      {/* Centre : contrôles simulation */}
      <div style={styles.center}>
        <FidelitySelect />
        <SimButton />
        <KeyHint keys="Ctrl+↵" />
      </div>

      {/* Droite : outils + zoom + status */}
      <div style={styles.right}>
        <MeasureToolButton />
        <DomainToggle />
        <div style={styles.divider} />
        <ZoomControls />
        <div style={styles.divider} />
        <ClearButton />
        <ExportButton componentDefs={componentDefs} />
        <div style={styles.divider} />
        <ThemeToggle />
        <WasmBadge />
      </div>
    </header>
  )
}

// ─── Styles ──────────────────────────────────────────────────────

const styles: Record<string, React.CSSProperties> = {
  bar: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: '44px',
    padding: '0 12px',
    background: 'var(--surface-1)',
    borderBottom: '0.5px solid var(--border)',
    flexShrink: 0,
    gap: '8px',
  },
  left: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    minWidth: 0,
    flex: '0 0 auto',
  },
  center: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    flex: '0 0 auto',
  },
  right: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    flex: '0 0 auto',
  },
  logo: {
    display: 'flex',
    alignItems: 'center',
    gap: '7px',
    flexShrink: 0,
  },
  logoText: {
    fontSize: '15px',
    fontWeight: 600,
    color: 'var(--text-primary)',
    letterSpacing: '-0.02em',
  },
  projectName: {
    fontSize: '13px',
    color: 'var(--text-secondary)',
    cursor: 'pointer',
    maxWidth: '160px',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    padding: '2px 4px',
    borderRadius: '4px',
    transition: 'all .15s',
  },
  nameInput: {
    fontSize: '13px',
    color: 'var(--text-primary)',
    background: 'var(--surface-2)',
    border: '0.5px solid var(--border-accent)',
    borderRadius: '5px',
    padding: '2px 7px',
    outline: 'none',
    width: '160px',
  },
  divider: {
    width: '1px',
    height: '18px',
    background: 'var(--border)',
    flexShrink: 0,
  },
  simBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    padding: '6px 14px',
    background: 'var(--bg-accent)',
    border: 'none',
    borderRadius: '7px',
    color: 'var(--text-accent)',
    fontSize: '13px',
    fontWeight: 500,
    cursor: 'pointer',
    transition: 'all .15s',
  },
  simBtnActive: {
    background: 'var(--bg-warning)',
    color: 'var(--text-warning)',
  },
  simBtnDisabled: {
    opacity: 0.4,
    cursor: 'not-allowed',
  },
  select: {
    padding: '4px 8px',
    background: 'var(--surface-2)',
    border: '0.5px solid var(--border)',
    borderRadius: '6px',
    color: 'var(--text-secondary)',
    fontSize: '12px',
    outline: 'none',
    cursor: 'pointer',
  },
  zoomGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: '4px',
  },
  zoomLabel: {
    fontSize: '12px',
    fontFamily: 'var(--font-mono, monospace)',
    color: 'var(--text-secondary)',
    minWidth: '38px',
    textAlign: 'center',
    cursor: 'pointer',
    padding: '2px 4px',
    borderRadius: '4px',
  },
  iconBtn: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '28px',
    height: '28px',
    background: 'transparent',
    border: '0.5px solid var(--border)',
    borderRadius: '6px',
    color: 'var(--text-secondary)',
    cursor: 'pointer',
    transition: 'all .15s',
  },
  badge: {
    display: 'flex',
    alignItems: 'center',
    gap: '5px',
    padding: '3px 8px',
    borderRadius: '8px',
    border: '0.5px solid var(--border)',
    fontSize: '11px',
    cursor: 'default',
    userSelect: 'none',
    flexShrink: 0,
  },
  exportPopover: {
    position: 'absolute',
    top: '34px',
    right: 0,
    background: 'var(--surface-2)',
    border: '0.5px solid var(--border)',
    borderRadius: '8px',
    width: '220px',
    zIndex: 200,
    boxShadow: '0 4px 16px rgba(0,0,0,0.3)',
  },
  domainPopover: {
    position: 'absolute',
    top: '34px',
    right: 0,
    background: 'var(--surface-2)',
    border: '0.5px solid var(--border)',
    borderRadius: '8px',
    padding: '8px',
    width: '180px',
    zIndex: 200,
    boxShadow: '0 4px 16px rgba(0,0,0,0.3)',
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
  },
  domainPopoverTitle: {
    fontSize: '10px',
    color: 'var(--text-secondary)',
    textTransform: 'uppercase',
    letterSpacing: '0.03em',
    marginBottom: '2px',
  },
  domainRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    fontSize: '12px',
    color: 'var(--text-primary)',
    cursor: 'pointer',
    padding: '3px 2px',
  },
  badgeDot: {
    width: '6px',
    height: '6px',
    borderRadius: '50%',
    flexShrink: 0,
  },
  kbd: {
    fontSize: '10px',
    padding: '2px 5px',
    background: 'var(--surface-2)',
    border: '0.5px solid var(--border)',
    borderRadius: '4px',
    color: 'var(--text-secondary)',
    fontFamily: 'var(--font-mono, monospace)',
  },
  confirmRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '5px',
  },
  confirmText: {
    fontSize: '12px',
    color: 'var(--text-danger)',
  },
  confirmYes: {
    padding: '3px 8px',
    fontSize: '11px',
    background: 'var(--bg-danger)',
    border: 'none',
    borderRadius: '5px',
    color: 'var(--text-danger)',
    cursor: 'pointer',
  },
  confirmNo: {
    padding: '3px 8px',
    fontSize: '11px',
    background: 'transparent',
    border: '0.5px solid var(--border)',
    borderRadius: '5px',
    color: 'var(--text-secondary)',
    cursor: 'pointer',
  },
}
