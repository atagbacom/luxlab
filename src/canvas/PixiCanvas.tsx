import React, { useEffect, useRef, useCallback } from 'react'
import * as PIXI from 'pixi.js'
import { useSimStore } from '../store/useSimStore'
import { useAppStore } from '../store/useAppStore'
import { useMeasureStore } from './useMeasureStore'
import { ComponentRenderer } from './ComponentRenderer'
import { RayRenderer } from './RayRenderer'
import { FieldRenderer } from './FieldRenderer'
import { MeasureTool } from './MeasureTool'
import { useDragDrop } from '../hooks/useDragDrop'
import { DragGhost } from '../hooks/DragGhost'
import { useTouchAdapter, type CanvasPointerEvent } from './TouchAdapter'
import type { CoupledSimResult } from '../engine/types'

// backgroundColor est un nombre WebGL, pas une variable CSS — doit
// être fourni explicitement pour chaque thème (dark par défaut).
const THEME_BG = { dark: 0x0e0e0c, light: 0xf8f9fa } as const

// ─── App Pixi mise en cache PAR élément <canvas> ─────────────────
// Un singleton global (`let _app`) réutilisait la même app Pixi même
// quand React recréait un tout nouveau <canvas> (changement d'onglet
// sur mobile, qui démonte PixiCanvas entièrement — voir App.tsx) : le
// nouveau canvas visible restait alors orphelin, jamais rendu tant
// qu'aucun état ne changeait (symptôme : "le canvas disparaît").
// Indexer par canvas règle ça — et absorbe aussi gratuitement le
// double-montage de StrictMode en dev, puisque React réutilise le
// même nœud <canvas> entre le montage fantôme et le vrai montage.
interface AppEntry { app: PIXI.Application; layers: Layers }
const appsByCanvas = new WeakMap<HTMLCanvasElement, Promise<AppEntry>>()
const refCounts = new WeakMap<HTMLCanvasElement, number>()

function getApp(canvas: HTMLCanvasElement): Promise<AppEntry> {
  let pending = appsByCanvas.get(canvas)
  if (!pending) {
    pending = (async () => {
      const app = new PIXI.Application()
      await app.init({
        canvas,
        width: canvas.clientWidth || 800,
        height: canvas.clientHeight || 600,
        backgroundColor: THEME_BG[useAppStore.getState().theme],
        antialias: true,
        resolution: window.devicePixelRatio || 1,
        autoDensity: true,
        preference: 'webgl',
      })
      return { app, layers: makeLayers(app.stage) }
    })()
    appsByCanvas.set(canvas, pending)
  }
  refCounts.set(canvas, (refCounts.get(canvas) ?? 0) + 1)
  return pending
}

// Détruit l'app UNIQUEMENT si personne ne l'a réclamée entre-temps —
// le délai d'un micro-tick laisse le second montage de StrictMode
// (synchrone, juste après le démontage fantôme) reprendre le compteur
// avant que la destruction ne s'exécute pour de vrai.
function releaseApp(canvas: HTMLCanvasElement): void {
  const count = (refCounts.get(canvas) ?? 1) - 1
  refCounts.set(canvas, count)
  if (count > 0) return
  queueMicrotask(() => {
    if ((refCounts.get(canvas) ?? 0) > 0) return
    const pending = appsByCanvas.get(canvas)
    appsByCanvas.delete(canvas)
    pending?.then(({ app }) => app.destroy(true, { children: true }))
  })
}

// ─── Layers fixes ────────────────────────────────────────────────
interface Layers {
  grid: PIXI.Container
  field: PIXI.Container
  rays: PIXI.Container
  components: PIXI.Container
}

function makeLayers(stage: PIXI.Container): Layers {
  const grid = new PIXI.Container()
  const field = new PIXI.Container()
  const rays = new PIXI.Container()
  const components = new PIXI.Container()
  stage.addChild(grid, field, rays, components)
  return { grid, field, rays, components }
}

// ─── Grille — redessinée seulement si zoom/pan change ────────────
let _lastGridKey = ''

function drawGrid(
  container: PIXI.Container,
  W: number, H: number,
  zoom: { x: number; y: number },
  pan: { x: number; y: number }
) {
  const key = `${Math.round(W)}x${Math.round(H)}|${zoom.x.toFixed(3)},${zoom.y.toFixed(3)}|${pan.x.toFixed(1)},${pan.y.toFixed(1)}`
  if (key === _lastGridKey) return
  _lastGridKey = key

  container.removeChildren()

  // Espacement séparé par axe — sinon un zoom vertical indépendant du
  // zoom horizontal désaligne la grille des composants qu'elle est
  // censée aider à positionner (comp.x*zoom.x, comp.y*zoom.y ailleurs).
  const gridSizeX = 40 * zoom.x
  const gridSizeY = 40 * zoom.y
  if (gridSizeX < 8 && gridSizeY < 8) return

  const alpha = Math.min(0.18, Math.max(zoom.x, zoom.y) * 0.12)
  const g = new PIXI.Graphics()
  g.setStrokeStyle({ width: 0.5, color: 0x2e2e2b, alpha })

  if (gridSizeX >= 8) {
    const startX = (pan.x % gridSizeX) - gridSizeX
    for (let x = startX; x < W + gridSizeX; x += gridSizeX) {
      g.moveTo(x, 0); g.lineTo(x, H)
    }
  }
  if (gridSizeY >= 8) {
    const startY = (pan.y % gridSizeY) - gridSizeY
    for (let y = startY; y < H + gridSizeY; y += gridSizeY) {
      g.moveTo(0, y); g.lineTo(W, y)
    }
  }
  g.stroke()

  const axis = new PIXI.Graphics()
  axis.setStrokeStyle({ width: 1, color: 0x3e3e3b, alpha: 0.35 })
  axis.moveTo(0, H / 2 + pan.y)
  axis.lineTo(W, H / 2 + pan.y)
  axis.stroke()

  container.addChild(g, axis)
}

// ─── PixiCanvas ───────────────────────────────────────────────────
export const PixiCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const appRef = useRef<PIXI.Application | null>(null)
  const layersRef = useRef<Layers | null>(null)
  const readyRef = useRef(false)
  const isDragging = useRef(false)
  const dragStart = useRef({ x: 0, y: 0, panX: 0, panY: 0 })
  const wasRealDrag = useRef(false) // distingue tap/clic de pan (souris ET tactile)
  // Composant individuel déplacé après avoir été posé — capacité de la
  // v1 qui n'existait nulle part dans ce moteur (seuls pan de vue et
  // sélection étaient branchés sur pointerDown/Up).
  const draggedComponentId = useRef<string | null>(null)
  const componentDragStart = useRef({ x: 0, y: 0, compX: 0, compY: 0 })
  // Toujours la dernière version de doRender — l'init Pixi ci-dessous
  // est async (getApp().then()) et ne doit pas figer une closure
  // périmée si l'état (ex. restauration de session) change pendant
  // que Pixi termine de démarrer.
  const doRenderRef = useRef<() => void>(() => { })

  const { components, results, selectedId, setSelected, updateComponent } = useSimStore()
  const { zoom, pan, setZoom, setPan, theme } = useAppStore()
  const { active: measureActive, addPoint } = useMeasureStore()

  const { ghost } = useDragDrop(wrapRef as React.RefObject<HTMLElement | null>)

  // ── Init Pixi une seule fois ──────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || readyRef.current) return

    getApp(canvas).then(({ app, layers }) => {
      appRef.current = app
      layersRef.current = layers
      readyRef.current = true
      // FIX course avec les données déjà là au moment où Pixi devient
      // prêt (ex. restauration de session au montage, cf. App.tsx) :
      // un rendu brut du stage vide ici, sans repasser par doRender(),
      // peinturait un canvas vide même si le store avait déjà les bons
      // composants — rien ne redéclenchait le rendu ensuite tant
      // qu'aucun état ne changeait plus après coup. doRenderRef (pas
      // doRender directement) pour ne jamais rejouer une closure figée
      // au moment du montage.
      doRenderRef.current()
      // Exposé pour l'export PNG/PDF (ExportPanel) — pas seulement
      // consommé en interne par ce composant.
      useSimStore.getState().setCanvasEl(canvas)
    })
    return () => {
      readyRef.current = false
      appRef.current = null
      layersRef.current = null
      useSimStore.getState().setCanvasEl(null)
      releaseApp(canvas)
    }
    // doRender volontairement absent des deps (même convention que
    // l'effet resize plus bas) : il est lu via closure au moment de
    // l'appel, pas besoin de relancer l'init Pixi quand il change.
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Thème — le fond WebGL est un nombre, pas une variable CSS,
  // donc il ne suit pas [data-theme] tout seul comme le reste du chrome.
  useEffect(() => {
    if (appRef.current?.renderer) {
      appRef.current.renderer.background.color = THEME_BG[theme]
      doRenderRef.current()
    }
  }, [theme])

  // ── Resize ────────────────────────────────────────────────────
  useEffect(() => {
    const wrap = wrapRef.current
    if (!wrap) return
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      if (appRef.current?.renderer) {
        appRef.current.renderer.resize(width, height)
        // La référence, pas doRender : cet effet ne tourne qu'au montage et
        // redessinerait sinon le banc vide du tout premier affichage.
        doRenderRef.current()
      }
    })
    ro.observe(wrap)
    return () => ro.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ── Rendu déclenché par les données, pas par RAF ──────────────
  const doRender = useCallback(() => {
    const app = appRef.current
    const layers = layersRef.current
    if (!app || !layers || !readyRef.current) return

    const W = app.screen.width
    const H = app.screen.height

    drawGrid(layers.grid, W, H, zoom, pan)

    ComponentRenderer.render(layers.components, components, selectedId, zoom, pan)

    const sim = results as CoupledSimResult | null
    if (sim?.rays?.length) {
      RayRenderer.render(layers.rays, sim.rays, zoom, pan)
    } else {
      layers.rays.removeChildren()
    }

    if (sim?.fieldProfiles?.length) {
      const screenH = Number(
        components.find(c => c.type === 'screen')?.params?.height ?? 80
      )
      FieldRenderer.renderPixi(layers.field, sim.fieldProfiles, zoom, pan, screenH)
    } else {
      layers.field.removeChildren()
    }

    app.renderer.render(app.stage)
  }, [components, results, selectedId, zoom, pan])

  // Re-render à chaque changement de données
  useEffect(() => {
    doRender()
  }, [doRender])

  // Garde doRenderRef à jour pour l'effet d'init Pixi (async) ci-dessus.
  useEffect(() => {
    doRenderRef.current = doRender
  }, [doRender])

  // ── Interactions ──────────────────────────────────────────────
  // Unifiées souris + tactile via TouchAdapter (pinch zoom, pas de
  // scroll accidentel, un seul doigt pour drag) — la v1 était
  // inutilisable au tactile faute de ce pont.
  const onPointerDown = useCallback((e: CanvasPointerEvent) => {
    // FIX outil de mesure : ce reset doit arriver AVANT le early-return
    // measureActive, sinon wasRealDrag reste bloqué à sa dernière valeur
    // (true dès le premier pan de vue) et onPointerUp prend alors pour
    // toujours la branche "pan réel" — plus aucun addPoint de mesure
    // n'est jamais appelé après le tout premier pan de la session.
    wasRealDrag.current = false
    if (measureActive) return

    // Un composant déjà posé sous le curseur se déplace lui, pas la vue.
    const wx = (e.x - pan.x) / zoom.x
    const wy = (e.y - pan.y) / zoom.y
    const hit = components.find(c => {
      const dx = c.x - wx, dy = c.y - wy
      return Math.sqrt(dx * dx + dy * dy) < 24
    })

    if (hit) {
      draggedComponentId.current = hit.id
      componentDragStart.current = { x: e.x, y: e.y, compX: hit.x, compY: hit.y }
      isDragging.current = true
      return
    }

    draggedComponentId.current = null
    isDragging.current = true
    dragStart.current = { x: e.x, y: e.y, panX: pan.x, panY: pan.y }
  }, [pan, zoom, components, measureActive])

  const onPointerMove = useCallback((e: CanvasPointerEvent) => {
    if (!isDragging.current) return
    if (e.isDrag) wasRealDrag.current = true

    if (draggedComponentId.current) {
      const dx = (e.x - componentDragStart.current.x) / zoom.x
      const dy = (e.y - componentDragStart.current.y) / zoom.y
      updateComponent(draggedComponentId.current, {
        x: componentDragStart.current.compX + dx,
        y: componentDragStart.current.compY + dy,
      })
      return
    }

    setPan({
      x: dragStart.current.panX + e.x - dragStart.current.x,
      y: dragStart.current.panY + e.y - dragStart.current.y,
    })
  }, [setPan, zoom, updateComponent])

  const onPointerUp = useCallback((e: CanvasPointerEvent) => {
    const wasDrag = wasRealDrag.current
    const draggedId = draggedComponentId.current
    isDragging.current = false
    draggedComponentId.current = null

    if (wasDrag) {
      // Un composant déplacé reste sélectionné (feedback + PropsPanel à jour).
      if (draggedId) setSelected(draggedId)
      return
    }

    // Tap/clic — sélection ou pose d'un point de mesure
    if (measureActive) {
      addPoint({ x: (e.x - pan.x) / zoom.x, y: (e.y - pan.y) / zoom.y })
      return
    }
    const wx = (e.x - pan.x) / zoom.x
    const wy = (e.y - pan.y) / zoom.y
    const hit = components.find(c => {
      const dx = c.x - wx, dy = c.y - wy
      return Math.sqrt(dx * dx + dy * dy) < 24
    })
    setSelected(hit?.id ?? null)
  }, [measureActive, components, pan, zoom, setSelected, addPoint])

  const onPinchZoom = useCallback((scale: number) => {
    setZoom(zoom.x * scale)
  }, [zoom, setZoom])

  useTouchAdapter(canvasRef as React.RefObject<HTMLElement>, {
    onPointerDown, onPointerMove, onPointerUp, onPinchZoom,
  })

  const onWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault()
    const factor = e.deltaY > 0 ? 0.9 : 1.1
    const newZoom = Math.min(Math.max(zoom.x * factor, 0.15), 5.0)
    setZoom(newZoom)
  }, [zoom, setZoom])

  return (
    <div ref={wrapRef} data-tour="canvas" style={styles.wrap}>
      <canvas
        ref={canvasRef}
        style={styles.canvas}
        onWheel={onWheel}
      />
      <DragGhost ghost={ghost} />
      <MeasureTool
        canvasRef={canvasRef as React.RefObject<HTMLElement>}
        scale={1.0}
        zoom={zoom}
        pan={pan}
      />
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  wrap: {
    flex: 1,
    position: 'relative',
    overflow: 'hidden',
    background: 'var(--lb-bg)',
  },
  canvas: {
    display: 'block',
    width: '100%',
    height: '100%',
    touchAction: 'none',
  },
}