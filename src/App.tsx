import React, { Suspense, useEffect, useRef, useState } from 'react'

// ── Stores ───────────────────────────────────────────────────────
import { useSimStore } from './store/useSimStore'
import { useAppStore } from './store/useAppStore'
import { resumeExperience, useExperienceStore } from './experience/useExperienceStore'
import { allTps } from './catalog/useLibrary'
import { AtelierButton } from './catalog/Atelier'
import { useMeasureStore } from './canvas/useMeasureStore'

// ── Engine ───────────────────────────────────────────────────────
import { useSimulation } from './engine/useSimulation'
import { bridge } from './engine/UnifiedBridge'

// ── Onboarding ───────────────────────────────────────────────────
import { WelcomeScreen } from './onboarding/WelcomeScreen'
import { GuidedTour } from './onboarding/GuidedTour'

// ── UI principale ─────────────────────────────────────────────────
import { TopBar, TemplateGalleryButton } from './canvas/TopBar'
import { TpGallery } from './canvas/TpGallery'
import { SettingsButton } from './canvas/SettingsPanel'
import { ClassButton } from './classroom/ClassPanel'
import { useClassReporting } from './classroom/useClassStore'
import { StatusBar } from './canvas/StatusBar'
import { PixiCanvas } from './canvas/PixiCanvas'
import { PropsPanel } from './canvas/PropsPanel'
import { ExperiencePanel } from './experience/ExperiencePanel'

// ── Lazy ──────────────────────────────────────────────────────────
const Sidebar = React.lazy(() => import('./sidebar/Sidebar').then(m => ({ default: m.Sidebar })))
const ResultsPanel = React.lazy(() => import('./panels/ResultsPanel').then(m => ({ default: m.ResultsPanel })))

// ── Registry ──────────────────────────────────────────────────────
import { useRegistry } from './core/plugin-api/useRegistry'
import type { ComponentDef, ExperienceDef, UserLevel } from './types'

// ── Persistance session (autosave localStorage) ────────────────────
// @ts-expect-error — module JS historique, pas encore typé
import { saveSession, loadSession } from './core/persistence.js'

// ─── Types onglets mobile ─────────────────────────────────────────
type MobileTab = 'components' | 'canvas' | 'results'

const MOBILE_TABS: [MobileTab, string, string][] = [
  ['components', 'Composants', 'M3 3h6v6H3zM11 3h6v6h-6zM3 11h6v6H3zM11 11h6v6h-6z'],
  ['canvas', 'Banc', 'M2 2h16v16H2zM5 10h10M10 6v8'],
  ['results', 'Résultats', 'M3 15l4-6 4 3 4-7h2M3 17h14'],
]

// Cadre tout le montage dans la largeur disponible.
function fitView(components: { x: number; y: number }[], width: number, height: number) {
  if (components.length === 0) return null
  const xs = components.map(c => c.x), ys = components.map(c => c.y)
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const zoom = Math.min(1, (width - 60) / Math.max(x1 - x0, 1), (height - 40) / Math.max(y1 - y0, 1))
  return { zoom, pan: { x: width / 2 - ((x0 + x1) / 2) * zoom, y: height / 2 - ((y0 + y1) / 2) * zoom } }
}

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
  const [tpOpen, setTpOpen] = useState(false)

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
  useClassReporting()

  // ── Cadrage : au démarrage d'un TP, et sur téléphone dès que le
  // nombre de composants ou la place disponible change.
  const contentRef = useRef<HTMLDivElement>(null)
  const layoutKey = isMobile ? `${components.length}|${mobileTab}|${activeExperience?.id}` : activeExperience?.id
  useEffect(() => {
    if (!layoutKey) return
    let timer = 0
    const fit = (attempt: number) => {
      const box = contentRef.current?.getBoundingClientRect()
      // Sur grand écran, le panneau du TP couvre la droite du banc.
      const width = (box?.width ?? 0) - (isMobile ? 0 : 360)
      // Au chargement, la page n'a pas encore sa taille : on attend.
      if (!box || width < 120 || box.height < 80) {
        if (attempt < 50) timer = window.setTimeout(() => fit(attempt + 1), 100)
        return
      }
      const view = fitView(useSimStore.getState().components, width, box.height)
      if (view) { setZoom(view.zoom); setPan(view.pan) }
    }
    timer = window.setTimeout(() => fit(0), 60)
    return () => clearTimeout(timer)
  }, [layoutKey, isMobile, setZoom, setPan])

  const progress = useExperienceStore(s => s.progress)
  const wantedView = activeExperience?.steps[progress?.currentStepIndex ?? 0]?.view
  const [shownView, setShownView] = useState(wantedView)
  if (wantedView !== shownView) {
    setShownView(wantedView)
    if (wantedView) setMobileTab(wantedView)
  }

  const launchExperience = (def: ExperienceDef) => {
    startExperience(def)
    setMobileTab(def.steps[0]?.view ?? 'canvas')
  }

  // Un appui dans la liste pose le composant à droite du dernier.
  const pickComponent = (def: ComponentDef) => {
    const list = useSimStore.getState().components
    const last = list.reduce((a, c) => (c.x > a.x ? c : a), { x: -40, y: 220 })
    const id = useSimStore.getState().addComponent({ type: def.type, x: last.x + 120, y: last.y, params: { ...def.defaultParams } })
    useSimStore.getState().setSelected(id)
    setMobileTab('canvas')
  }
  const selectedId = useSimStore(s => s.selectedId)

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
    // Le TP d'abord : le montage de la session, réglages de l'élève compris, le remplace.
    resumeExperience(allTps())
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
      id: c.id, type: c.type, x: c.x, y: c.y,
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
          <span className="logo-mobile" style={styles.logoMobile}>LuxLab</span>
          <TemplateGalleryButton templates={templates} compact />
          <AtelierButton onStart={launchExperience} />
          <ClassButton style={{ minHeight: '40px', marginLeft: 'auto' }} />
          <button
            data-tour="simulate-btn"
            style={styles.simMobile}
            onClick={() => useSimStore.getState().toggleSim()}
          >
            {isRunning ? 'Éteindre' : 'Simuler'}
          </button>
          <SettingsButton size={40} />
        </div>

        <div ref={contentRef} style={styles.contentMobile}>
          <Suspense fallback={<Loader />}>
            {mobileTab === 'components' && (
              <Sidebar components={componentDefs} onPick={pickComponent} fullWidth />
            )}
            {mobileTab === 'canvas' && <PixiCanvas />}
            {mobileTab === 'results' && (
              <ResultsPanel components={components} results={resultsRecord} isRunning={isRunning} hideInterfrange={!!activeExperience} fullWidth />
            )}
          </Suspense>
        </div>

        {mobileTab === 'canvas' && selectedId && !activeExperience && (
          <div style={styles.sheetMobile}>
            <button style={styles.sheetClose} onClick={() => useSimStore.getState().setSelected(null)}>Fermer les réglages</button>
            <PropsPanel componentDefs={componentDefs} fullWidth />
          </div>
        )}
        {activeExperience && mobileTab !== 'components' && (
          <ExperiencePanel buildContext={buildValidationContext} docked />
        )}

        {tpOpen && <TpGallery experiences={experiences} onStart={launchExperience} onClose={() => setTpOpen(false)} />}
        <nav style={styles.tabBar}>
          <button style={{ ...styles.tabBtn, color: 'var(--text-secondary)' }} onClick={() => setTpOpen(true)}>
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true"><path d="M5 2h10v16H5zM8 6h4M8 10h4M8 14h2" /></svg>
            <span style={{ fontSize: '11px' }}>TP</span>
          </button>
          {MOBILE_TABS.map(([tab, label, icon]) => (
            <button
              key={tab}
              aria-current={mobileTab === tab ? 'page' : undefined}
              style={{ ...styles.tabBtn, ...(mobileTab === tab ? styles.tabBtnOn : {}), color: mobileTab === tab ? 'var(--text-accent)' : 'var(--text-secondary)' }}
              onClick={() => setMobileTab(tab)}
            >
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true"><path d={icon} /></svg>
              <span style={{ fontSize: '11px' }}>{label}</span>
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

      <TopBar componentDefs={componentDefs} templates={templates} experiences={experiences} onStartExperience={launchExperience} />

      <div style={styles.body}>
        {sidebarOpen && (
          <Suspense fallback={<Loader label="Composants…" />}>
            <Sidebar components={componentDefs} />
          </Suspense>
        )}

        {/* Canvas — useDragDrop est branché DANS PixiCanvas */}
        <div ref={contentRef} data-tour="canvas" style={styles.canvasWrap}>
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
                hideInterfrange={!!activeExperience}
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
  sheetMobile: { flexShrink: 0, maxHeight: '45dvh', overflowY: 'auto', borderTop: '1px solid var(--border-strong)', background: 'var(--surface-1)' },
  sheetClose: { width: '100%', minHeight: '44px', background: 'var(--surface-2)', border: 'none', color: 'var(--text-accent)', fontSize: '14px', cursor: 'pointer' },
  topMobile: { display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 10px', background: 'var(--surface-1)', borderBottom: '0.5px solid var(--border)', flexShrink: 0 },
  logoMobile: { fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)', letterSpacing: '-.02em' },
  simMobile: { minHeight: '40px', padding: '0 12px', background: 'var(--bg-accent)', border: 'none', borderRadius: '8px', color: 'var(--text-accent)', fontSize: '13px', fontWeight: 500, cursor: 'pointer' },
  contentMobile: { flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column', minHeight: 0 },
  tabBar: { display: 'flex', borderTop: '0.5px solid var(--border)', background: 'var(--surface-1)', flexShrink: 0, paddingBottom: 'env(safe-area-inset-bottom)' },
  tabBtn: { flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '3px', padding: '10px 0', background: 'none', border: 'none', cursor: 'pointer', minHeight: '56px' },
  tabBtnOn: { background: 'var(--bg-accent)' },
}

export default App