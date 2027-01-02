import React, { useEffect, useState } from 'react'
import { ParAtagba } from '../brand/Brand'
import { S } from '../classroom/dialogStyles'
import { install, useInstall, type InstallState } from '../core/install'
import { LEVELS } from '../onboarding/levels'
import { useAppStore } from '../store/useAppStore'
import { useSimStore } from '../store/useSimStore'

// ─── Réglages ────────────────────────────────────────────────────

const HELP: Record<Exclude<InstallState, 'ready'>, string> = {
  installed: 'LuxLab est installé sur cet appareil.',
  ios: 'Dans Safari, touche Partager, puis « Sur l\'écran d\'accueil ».',
  insecure: 'L\'adresse de la classe ne permet pas l\'installation. Ouvre https://luxlab.atagba.com avec Internet, puis installe LuxLab depuis ses réglages.',
  manual: 'Ouvre le menu du navigateur et choisis « Installer » ou « Ajouter à l\'écran d\'accueil ». Si ce choix n\'existe pas, essaie avec Chrome, Edge ou Brave.',
}

const Choice: React.FC<{ label: string; options: [string, string][]; value: string; onChange: (v: string) => void }> = ({ label, options, value, onChange }) => (
  <div role="group" aria-label={label} style={S.field}>
    <span>{label}</span>
    <div style={{ display: 'flex', gap: 8 }}>
      {options.map(([id, text]) => (
        <button key={id} aria-pressed={id === value} onClick={() => onChange(id)}
          style={{ ...S.secondary, flex: 1, padding: '0 6px', ...(id === value ? { background: 'var(--bg-accent)', borderColor: 'var(--text-accent)', color: 'var(--text-accent)' } : {}) }}>
          {text}
        </button>
      ))}
    </div>
  </div>
)

const Settings: React.FC<{ onClose: () => void; desktop: boolean }> = ({ onClose, desktop }) => {
  const { theme, toggleTheme, level, setLevel, wasmStatus, sidebarOpen, toggleSidebar, propsPanelOpen, togglePropsPanel, resultsPanelOpen, toggleResultsPanel } = useAppStore()
  const { fidelity, setFidelity } = useSimStore()
  const panels: [string, boolean, () => void][] = [['Composants', sidebarOpen, toggleSidebar], ['Propriétés', propsPanelOpen, togglePropsPanel], ['Résultats', resultsPanelOpen, toggleResultsPanel]]
  const state = useInstall()
  const [offline, setOffline] = useState(false)

  // Prêt quand tous les fichiers sont copiés sur l'appareil.
  useEffect(() => {
    navigator.serviceWorker?.getRegistration().then((r) => setOffline(!!r?.active)).catch(() => {})
  }, [])
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  return (
    <div style={S.backdrop} onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Réglages" style={{ ...S.dialog, width: 'min(440px, 100%)' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ ...S.head, alignItems: 'center' }}>
          <strong style={{ flex: 1, padding: '14px 18px' }}>Réglages</strong>
          <button style={{ ...S.close, minHeight: 48 }} aria-label="Fermer" onClick={onClose}>×</button>
        </div>
        <div style={S.body}>
          <div style={S.field}>
            <span>Application</span>
            {state === 'ready'
              ? <button style={S.primary} onClick={() => { void install() }}>Installer LuxLab</button>
              : <p style={state === 'installed' ? S.ok : S.note}>{HELP[state]}</p>}
            <p style={{ ...S.text, fontSize: 13, color: 'var(--text-secondary)' }}>
              {offline ? 'LuxLab est prêt à fonctionner sans connexion.' : 'LuxLab n\'est pas encore gardé sur cet appareil pour l\'usage sans connexion.'}
            </p>
          </div>
          <Choice label="Thème" value={theme} options={[['dark', 'Sombre'], ['light', 'Clair']]} onChange={(v) => { if (v !== theme) toggleTheme() }} />
          <Choice label="Niveau (composants et modules affichés)" value={level} options={LEVELS.map((l) => [l.id, l.label])} onChange={(v) => setLevel(v as typeof level)} />
          <Choice label="Nombre de rayons dessinés" value={fidelity} options={[['fast', '3'], ['standard', '7'], ['precise', '15'], ['max', '31']]} onChange={(v) => setFidelity(v as typeof fidelity)} />
          {desktop && (
            <div role="group" aria-label="Panneaux affichés" style={S.field}>
              <span>Panneaux affichés</span>
              <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                {panels.map(([label, on, toggle]) => (
                  <label key={label} style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 32 }}>
                    <input type="checkbox" checked={on} onChange={toggle} />{label}
                  </label>
                ))}
              </div>
            </div>
          )}
          {desktop && <button style={S.secondary} onClick={() => { useAppStore.setState({ tourCompleted: false }); onClose() }}>Revoir la visite guidée</button>}
          {wasmStatus === 'fallback' && <p style={S.warn}>Le moteur rapide est indisponible : les calculs sont plus lents.</p>}
          <ParAtagba />
        </div>
      </div>
    </div>
  )
}

export const SettingsButton: React.FC<{ size?: number; desktop?: boolean }> = ({ size = 28, desktop = false }) => {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button aria-label="Réglages" title="Réglages" className="settings-btn" onClick={() => setOpen(true)}
        style={{ width: size, height: size, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0, background: 'transparent', border: '0.5px solid var(--border)', borderRadius: 6, color: 'var(--text-secondary)', cursor: 'pointer' }}>
        <svg width={size * 0.55} height={size * 0.55} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" aria-hidden="true">
          <path d="M2 4h7M13 4h1M2 8h2M8 8h6M2 12h6M12 12h2" /><circle cx="11" cy="4" r="1.8" /><circle cx="6" cy="8" r="1.8" /><circle cx="10" cy="12" r="1.8" />
        </svg>
      </button>
      {open && <Settings onClose={() => setOpen(false)} desktop={desktop} />}
    </>
  )
}
