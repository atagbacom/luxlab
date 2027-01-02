import React, { useState } from 'react'
import { useSimStore, type SimComponent } from '../store/useSimStore'
import { useAppStore } from '../store/useAppStore'
import { MeasureToolButton } from '../canvas/MeasureTool'
import { ExportPanel } from '../formats/ExportPanel'
import { TemplateGallery } from './TemplateGallery'
import { TpGallery } from './TpGallery'
import { ClassButton } from '../classroom/ClassPanel'
import { AtelierButton } from '../catalog/Atelier'
// @ts-expect-error — module JS historique, pas encore typé (cf. plan-v1-final.md)
import { saveLux, openLuxFile } from '../core/formats/lux.js'
import type { PhysicsDomain, ComponentDef, ExperienceDef, TemplateDef } from '../types'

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
// Le zoom rapide (-/%/+) reste combiné (x et y ensemble — cas le plus
// courant). Le popover ci-dessous ajoute les axes indépendants que la
// v1 avait (horizontal seul, vertical seul) — setZoom() dans le store
// les supporte déjà, mais rien ne les exposait dans l'UI jusqu'ici.

const AxisZoomButton: React.FC<{
  label: string
  value: number
  onChange: (v: number) => void
}> = ({ label, value, onChange }) => (
  <div style={styles.axisZoomRow}>
    <span style={styles.axisZoomLabel}>{label}</span>
    <button style={styles.axisZoomBtn} onClick={() => onChange(Math.max(0.15, value * 0.8))}>−</button>
    <span style={styles.axisZoomValue}>{Math.round(value * 100)}%</span>
    <button style={styles.axisZoomBtn} onClick={() => onChange(Math.min(5, value * 1.25))}>+</button>
  </div>
)

const ZoomControls: React.FC = () => {
  const { zoom, setZoom, setPan } = useAppStore()
  const [open, setOpen] = useState(false)
  const pct = Math.round(zoom.x * 100)

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', position: 'relative' }}>
      <div style={styles.zoomGroup}>
        <button style={styles.iconBtn}
          title="Dézoomer (horizontal + vertical)"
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
          title="Zoomer (horizontal + vertical)"
          onClick={() => setZoom(Math.min(5, zoom.x * 1.25))}>
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <circle cx="6" cy="6" r="4" stroke="currentColor" strokeWidth="1.2" />
            <line x1="4" y1="6" x2="8" y2="6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
            <line x1="6" y1="4" x2="6" y2="8" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
            <line x1="9.5" y1="9.5" x2="12.5" y2="12.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      <button
        style={styles.iconBtn}
        title="Zoom horizontal / vertical indépendant"
        onClick={() => setOpen(v => !v)}
      >
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
          <rect x="2" y="4.5" width="10" height="5" rx="1" stroke="currentColor" strokeWidth="1.1" />
          <line x1="1" y1="7" x2="0.2" y2="7" stroke="currentColor" strokeWidth="1.1" />
          <line x1="13" y1="7" x2="13.8" y2="7" stroke="currentColor" strokeWidth="1.1" />
        </svg>
      </button>

      {open && (
        <div style={styles.domainPopover}>
          <div style={styles.domainPopoverTitle}>Zoom par axe</div>
          <AxisZoomButton label="Horizontal" value={zoom.x} onChange={(v) => setZoom({ x: v, y: zoom.y })} />
          <AxisZoomButton label="Vertical" value={zoom.y} onChange={(v) => setZoom({ x: zoom.x, y: v })} />
          <button
            style={{ ...styles.fileMenuItem, marginTop: '4px' }}
            onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }) }}
          >
            Réinitialiser
          </button>
        </div>
      )}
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
      title={isRunning ? 'Éteindre la lumière (Ctrl+Entrée)' : 'Lancer la simulation (Ctrl+Entrée)'}
      style={{
        ...styles.simBtn,
        ...(isRunning ? styles.simBtnActive : {}),
        ...(!hasComponents ? styles.simBtnDisabled : {}),
      }}
    >
      {isRunning ? (
        <>
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <rect x="2" y="2" width="8" height="8" rx="1" fill="currentColor" />
          </svg>
          Éteindre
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

// ─── Fichier — sauvegarder/ouvrir un projet .lux ──────────────────
// lux.js (sérialisation, hash, File System Access API) existait déjà
// complet mais n'était appelé nulle part — dépendait aussi du
// PluginRegistry.js mort (jamais peuplé par le vrai pont de plugins),
// nettoyé au passage.

const FileMenu: React.FC = () => {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const { components, loadComponents, projectName, setProjectName, fidelity, setFidelity } = useSimStore()
  const { zoom, pan, setZoom, setPan } = useAppStore()

  const handleSave = async () => {
    setBusy(true)
    try {
      const result = await saveLux(
        { components, zoom: zoom.x, pan, fidelity },
        { title: projectName }
      )
      if (result?.success) console.log(`[LuxLab] Projet sauvegardé : ${result.filename}`)
    } catch (err) {
      console.error('[LuxLab] Erreur sauvegarde .lux :', err)
    } finally {
      setBusy(false)
      setOpen(false)
    }
  }

  const handleOpen = async () => {
    setBusy(true)
    try {
      const result = await openLuxFile()
      if (!result) return
      const { doc } = result
      loadComponents((doc.components ?? []) as SimComponent[])
      if (doc.meta?.title) setProjectName(doc.meta.title)
      if (doc.canvas?.zoom) setZoom(doc.canvas.zoom)
      if (doc.canvas?.pan) setPan(doc.canvas.pan)
      if (doc.settings?.fidelity) setFidelity(doc.settings.fidelity)
    } catch (err) {
      console.error('[LuxLab] Erreur ouverture .lux :', err)
    } finally {
      setBusy(false)
      setOpen(false)
    }
  }

  return (
    <div style={{ position: 'relative' }}>
      <button
        style={styles.iconBtn}
        title="Fichier — sauvegarder / ouvrir un projet .lux"
        onClick={() => setOpen((v) => !v)}
      >
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
          <path d="M2 3.5C2 2.7 2.7 2 3.5 2H6l1.5 1.5h3C11.3 3.5 12 4.2 12 5v5.5c0 .8-.7 1.5-1.5 1.5h-7C2.7 12 2 11.3 2 10.5v-7Z"
            stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round" fill="none" />
        </svg>
      </button>
      {open && (
        <div style={styles.domainPopover}>
          <button style={styles.fileMenuItem} disabled={busy} onClick={handleSave}>
            Enregistrer (.lux)
          </button>
          <button style={styles.fileMenuItem} disabled={busy} onClick={handleOpen}>
            Ouvrir…
          </button>
        </div>
      )}
    </div>
  )
}

// ─── Galeries : TP et montages ────────────────────────────────────

const TpButton: React.FC<{ experiences: ExperienceDef[]; onStart: (def: ExperienceDef) => void }> = ({ experiences, onStart }) => {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button data-tour="tp-btn" style={{ ...styles.textBtn, ...styles.textBtnMain }} title="Travaux pratiques guidés" onClick={() => setOpen(true)}>TP</button>
      {open && <TpGallery experiences={experiences} onStart={onStart} onClose={() => setOpen(false)} />}
    </>
  )
}

export const TemplateGalleryButton: React.FC<{ templates: TemplateDef[]; compact?: boolean }> = ({ templates, compact }) => {
  const [open, setOpen] = useState(false)
  if (templates.length === 0) return null

  return (
    <>
      <button style={compact ? { ...styles.iconBtn, width: '40px', height: '40px', flexShrink: 0 } : styles.textBtn} aria-label="Montages" title="Galerie de montages prêts à l'emploi" onClick={() => setOpen(true)}>
        {compact ? (
          <svg width="18" height="18" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.1" aria-hidden="true">
            <path d="M1.5 1.5H6V6H1.5zM8 1.5h4.5V6H8zM1.5 8H6v4.5H1.5zM8 8h4.5v4.5H8z" />
          </svg>
        ) : 'Montages'}
      </button>
      {open && <TemplateGallery templates={templates} onClose={() => setOpen(false)} />}
    </>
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
  templates?: TemplateDef[]
  experiences?: ExperienceDef[]
  onStartExperience: (def: ExperienceDef) => void
}

export const TopBar: React.FC<TopBarProps> = ({ componentDefs = [], templates = [], experiences = [], onStartExperience }) => {
  return (
    <header style={styles.bar}>
      {/* Gauche : logo + nom projet */}
      <div style={styles.left}>
        <Logo />
        <div style={styles.divider} />
        <div className="bar-extra-2"><ProjectName /></div>
        <FileMenu />
        <TpButton experiences={experiences} onStart={onStartExperience} />
        <TemplateGalleryButton templates={templates} />
        <AtelierButton onStart={onStartExperience} style={{ minHeight: '28px', fontSize: '12px', padding: '0 10px' }} />
        <ClassButton style={{ minHeight: '28px', fontSize: '12px', padding: '0 10px' }} />
      </div>

      {/* Centre : contrôles simulation */}
      <div style={styles.center}>
        <FidelitySelect />
        <SimButton />
        <span className="bar-extra"><KeyHint keys="Ctrl+↵" /></span>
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
        <div className="bar-extra"><WasmBadge /></div>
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
  textBtn: {
    minHeight: '28px', padding: '0 10px', fontSize: '12px', cursor: 'pointer', whiteSpace: 'nowrap',
    background: 'transparent', border: '1px solid var(--border-strong)', borderRadius: '8px', color: 'var(--text-primary)',
  },
  textBtnMain: { background: 'var(--bg-accent)', borderColor: 'var(--text-accent)', color: 'var(--text-accent)', fontWeight: 600 },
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
  fileMenuItem: {
    display: 'block',
    width: '100%',
    textAlign: 'left',
    padding: '7px 10px',
    background: 'none',
    border: 'none',
    borderRadius: '6px',
    fontSize: '12px',
    color: 'var(--text-primary)',
    cursor: 'pointer',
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
  axisZoomRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    padding: '2px 0',
  },
  axisZoomLabel: {
    fontSize: '11px',
    color: 'var(--text-primary)',
    flex: 1,
  },
  axisZoomBtn: {
    width: '18px',
    height: '18px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'var(--surface-1)',
    border: '0.5px solid var(--border)',
    borderRadius: '4px',
    color: 'var(--text-secondary)',
    fontSize: '12px',
    cursor: 'pointer',
    padding: 0,
  },
  axisZoomValue: {
    fontSize: '11px',
    fontFamily: 'var(--font-mono, monospace)',
    color: 'var(--text-secondary)',
    minWidth: '32px',
    textAlign: 'center',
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
