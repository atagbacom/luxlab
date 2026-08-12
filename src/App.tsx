import React, { Suspense, useEffect, useState } from 'react'

// ── Stores ───────────────────────────────────────────────────────
import { useSimStore } from './store/useSimStore'
import { useAppStore } from './store/useAppStore'
import { useExperienceStore } from './experience/useExperienceStore'
import { useMeasureStore } from './canvas/useMeasureStore'

// ── Engine ───────────────────────────────────────────────────────
import { useSimulation } from './engine/useSimulation'
import { bridge } from './engine/UnifiedBridge'

// ── Onboarding ───────────────────────────────────────────────────
import { WelcomeScreen } from './onboarding/WelcomeScreen'
import { GuidedTour } from './onboarding/GuidedTour'

// ── UI principale ─────────────────────────────────────────────────
import { TopBar } from './canvas/TopBar'
import { StatusBar } from './canvas/StatusBar'
import { PixiCanvas } from './canvas/PixiCanvas'
import { PropsPanel } from './canvas/PropsPanel'
import { ExperiencePanel } from './experience/ExperiencePanel'

// ── Lazy ──────────────────────────────────────────────────────────
const Sidebar = React.lazy(() => import('./sidebar/Sidebar').then(m => ({ default: m.Sidebar })))
const ResultsPanel = React.lazy(() => import('./panels/ResultsPanel').then(m => ({ default: m.ResultsPanel })))

// ── Registry ──────────────────────────────────────────────────────
import { useRegistry } from './core/plugin-api/useRegistry'
import type { UserLevel } from './types'

// ── Persistance session (autosave localStorage) ────────────────────
// @ts-expect-error — module JS historique, pas encore typé
import { saveSession, loadSession } from './core/persistence.js'

// ─── Types onglets mobile ─────────────────────────────────────────
type MobileTab = 'components' | 'canvas' | 'results'

// ─── Loader Suspense ──────────────────────────────────────────────
const Loader: React.FC<{ label?: string }> = ({ label = 'Chargement…' }) => (
  <div style={{
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    width: '100%', height: '100%', fontSize: '12px', color: 'var(--text-secondary)'
  }}>
    {label}
  </div>
)

// ─── App ──────────────────────────────────────────────────────────
export const App: React.FC = () => {
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768)
  const [mobileTab, setMobileTab] = useState<MobileTab>('canvas')

  useEffect(() => {
    const h = () => setIsMobile(window.innerWidth < 768)
    window.addEventListener('resize', h)
    return () => window.removeEventListener('resize', h)
  }, [])

  // ── Stores ───────────────────────────────────────────────────
  const {
    welcomeSeen, tourCompleted,
    sidebarOpen, resultsPanelOpen, propsPanelOpen,
    setLevel, completeWelcome, completeTour, theme,
    zoom, pan, setZoom, setPan,
  } = useAppStore()

  const {
    components, results, isRunning,
    loadComponents, fidelity,
  } = useSimStore()
  const { activeExperience, startExperience } = useExperienceStore()
  const { measurements } = useMeasureStore()

  // ── Engine ───────────────────────────────────────────────────
  useSimulation()

  // ── Thème — data-theme sur <html> pilote les variables CSS ────
  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  // ── Session — autosave localStorage ────────────────────────────
  // FIX : useSimStore n'est pas persisté (contrairement à useAppStore).
  // Un simple F5 effaçait tout le canvas sans que rien ne le rattrape
  // — persistence.js existait déjà, jamais appelé nulle part.

  // Restauration une seule fois au montage, seulement si le canvas
  // est vide (ne doit jamais écraser le pré-remplissage de l'accueil).
  useEffect(() => {
    if (useSimStore.getState().components.length > 0) return
    const session = loadSession()
    if (!session?.components?.length) return
    loadComponents(session.components)
    if (session.zoom) setZoom(session.zoom)
    if (session.pan) setPan(session.pan)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Sauvegarde debounced à chaque changement de composants/vue.
  useEffect(() => {
    if (components.length === 0) return
    const t = setTimeout(() => {
      saveSession({ components, zoom: zoom.x, pan, fidelity })
    }, 500)
    return () => clearTimeout(t)
  }, [components, zoom, pan, fidelity])

  // ── Registry plugins ─────────────────────────────────────────
  const { componentDefs, experiences, templates } = useRegistry()

  // ── WASM status ───────────────────────────────────────────────
  useEffect(() => {
    const offReady = bridge.on('ready', (d: unknown) => {
      const { version } = d as { version: string }
      useAppStore.getState().setWasmStatus('ready', version)
    })
    const offStatus = bridge.on('status', (d: unknown) => {
      const { status, version } = d as {
        status: 'loading' | 'ready' | 'fallback' | 'error'
        version: string
      }
      useAppStore.getState().setWasmStatus(status, version)
    })
    return () => { offReady(); offStatus() }
  }, [])

  // ── Ctrl+Entrée ───────────────────────────────────────────────
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault()
        useSimStore.getState().toggleSim()
      }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])

  // ── Contexte validation TP ────────────────────────────────────
  const buildValidationContext = () => ({
    components: components.map(c => ({
      id: c.id, type: c.type,
      params: c.params as Record<string, unknown>,
    })),
    isRunning,
    measurements,
    scale: 1.0,
  })

  // ── Onboarding ───────────────────────────────────────────────
  if (!welcomeSeen) {
    return (
      <WelcomeScreen
        onStart={(lvl: UserLevel) => {
          setLevel(lvl)
          completeWelcome()
          // Le canvas ne doit jamais être vide au premier lancement —
          // une seule source, pas un TP entier pré-assigné par niveau.
          if (useSimStore.getState().components.length === 0) {
            useSimStore.getState().addComponent({
              type: 'source', x: 120, y: 300,
              params: { wavelength: 550, intensity: 1.0, sourceType: 'parallel' },
            })
          }
        }}
      />
    )
  }

  // ── Résultats castés proprement ───────────────────────────────
  const resultsRecord = (results as unknown as Record<string, unknown>) ?? {}

  // ── Layout mobile ─────────────────────────────────────────────
  if (isMobile) {
    return (
      <div style={styles.rootMobile}>
        <div style={styles.topMobile}>
          <span style={styles.logoMobile}>LuxLab</span>
          <button
            data-tour="simulate-btn"
            style={styles.simMobile}
            onClick={() => useSimStore.getState().toggleSim()}
          >
            {isRunning ? '⏸ Pause' : '▶ Simuler'}
          </button>
        </div>

        <div style={styles.contentMobile}>
          <Suspense fallback={<Loader />}>
            {mobileTab === 'components' && (
              <Sidebar components={componentDefs} experiences={experiences} onStartExperience={startExperience} onDragStart={() => { }} />
            )}
            {mobileTab === 'canvas' && <PixiCanvas />}
            {mobileTab === 'results' && (
              <ResultsPanel
                components={components}
                results={resultsRecord}
                isRunning={isRunning}
              />
            )}
          </Suspense>
        </div>

        <nav style={styles.tabBar}>
          {(['components', 'canvas', 'results'] as MobileTab[]).map(tab => (
            <button
              key={tab}
              style={{ ...styles.tabBtn, ...(mobileTab === tab ? styles.tabBtnOn : {}) }}
              onClick={() => setMobileTab(tab)}
            >
              <span style={{
                fontSize: '10px',
                color: mobileTab === tab ? 'var(--text-accent)' : 'var(--text-secondary)',
              }}>
                {tab === 'components' ? 'Composants' : tab === 'canvas' ? 'Canvas' : 'Résultats'}
              </span>
            </button>
          ))}
        </nav>
      </div>
    )
  }

  // ── Layout desktop ────────────────────────────────────────────
  return (
    <div style={styles.root}>
      {!tourCompleted && (
        <GuidedTour onComplete={completeTour} onSkip={completeTour} />
      )}

      <TopBar componentDefs={componentDefs} templates={templates} />

      <div style={styles.body}>
        {sidebarOpen && (
          <Suspense fallback={<Loader label="Composants…" />}>
            <Sidebar components={componentDefs} experiences={experiences} onStartExperience={startExperience} onDragStart={() => { }} />
          </Suspense>
        )}

        {/* Canvas — useDragDrop est branché DANS PixiCanvas */}
        <div data-tour="canvas" style={styles.canvasWrap}>
          <PixiCanvas />
          {activeExperience && (
            <ExperiencePanel buildContext={buildValidationContext} />
          )}
        </div>

        {propsPanelOpen && <PropsPanel componentDefs={componentDefs} />}

        {resultsPanelOpen && (
          <Suspense fallback={<Loader label="Résultats…" />}>
            <div data-tour="results-panel" style={styles.resultsWrap}>
              <ResultsPanel
                components={components}
                results={resultsRecord}
                isRunning={isRunning}
              />
            </div>
          </Suspense>
        )}
      </div>

      <StatusBar canvasRef={{ current: null }} />

      <style>{`@keyframes pulse{0%,100%{opacity:1}50%{opacity:.3}}`}</style>
    </div>
  )
}

// ─── Styles ──────────────────────────────────────────────────────
const styles: Record<string, React.CSSProperties> = {
  root: { display: 'flex', flexDirection: 'column', height: '100vh', background: 'var(--lb-bg)', overflow: 'hidden' },
  body: { display: 'flex', flex: 1, overflow: 'hidden', minHeight: 0 },
  canvasWrap: { flex: 1, position: 'relative', overflow: 'hidden', minWidth: 0 },
  resultsWrap: { flexShrink: 0 },
  rootMobile: { display: 'flex', flexDirection: 'column', height: '100dvh', background: 'var(--lb-bg)', overflow: 'hidden' },
  topMobile: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 14px', background: 'var(--surface-1)', borderBottom: '0.5px solid var(--border)', flexShrink: 0 },
  logoMobile: { fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)', letterSpacing: '-.02em' },
  simMobile: { padding: '7px 16px', background: 'var(--bg-accent)', border: 'none', borderRadius: '8px', color: 'var(--text-accent)', fontSize: '13px', fontWeight: 500, cursor: 'pointer' },
  contentMobile: { flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column', minHeight: 0 },
  tabBar: { display: 'flex', borderTop: '0.5px solid var(--border)', background: 'var(--surface-1)', flexShrink: 0, paddingBottom: 'env(safe-area-inset-bottom)' },
  tabBtn: { flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '3px', padding: '10px 0', background: 'none', border: 'none', cursor: 'pointer', minHeight: '56px' },
  tabBtnOn: { background: 'var(--bg-accent)' },
}

export default App