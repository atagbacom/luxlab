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

// ─── Singleton Pixi ───────────────────────────────────────────────
let _app: PIXI.Application | null = null

// backgroundColor est un nombre WebGL, pas une variable CSS — doit
// être fourni explicitement pour chaque thème (dark par défaut).
const THEME_BG = { dark: 0x0e0e0c, light: 0xf8f9fa } as const

async function getApp(canvas: HTMLCanvasElement): Promise<PIXI.Application> {
  if (_app?.renderer) return _app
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
  _app = app
  return app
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
  zoom: { x: number },
  pan: { x: number; y: number }
) {
  const key = `${Math.round(W)}x${Math.round(H)}|${zoom.x.toFixed(3)}|${pan.x.toFixed(1)},${pan.y.toFixed(1)}`
  if (key === _lastGridKey) return
  _lastGridKey = key

  container.removeChildren()

  const gridSize = 40 * zoom.x
  if (gridSize < 8) return

  const alpha = Math.min(0.18, zoom.x * 0.12)
  const g = new PIXI.Graphics()
  g.setStrokeStyle({ width: 0.5, color: 0x2e2e2b, alpha })

  const startX = (pan.x % gridSize) - gridSize
  for (let x = startX; x < W + gridSize; x += gridSize) {
    g.moveTo(x, 0); g.lineTo(x, H)
  }
  const startY = (pan.y % gridSize) - gridSize
  for (let y = startY; y < H + gridSize; y += gridSize) {
    g.moveTo(0, y); g.lineTo(W, y)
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

  const { components, results, selectedId, setSelected } = useSimStore()
  const { zoom, pan, setZoom, setPan, theme } = useAppStore()
  const { active: measureActive, addPoint } = useMeasureStore()

  const { ghost } = useDragDrop(wrapRef as React.RefObject<HTMLElement | null>)

  // ── Init Pixi une seule fois ──────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || readyRef.current) return

    getApp(canvas).then(app => {
      appRef.current = app
      layersRef.current = makeLayers(app.stage)
      readyRef.current = true
      app.renderer.render(app.stage)
      // Exposé pour l'export PNG/PDF (ExportPanel) — pas seulement
      // consommé en interne par ce composant.
      useSimStore.getState().setCanvasEl(canvas)
    })
    return () => useSimStore.getState().setCanvasEl(null)
  }, [])

  // ── Thème — le fond WebGL est un nombre, pas une variable CSS,
  // donc il ne suit pas [data-theme] tout seul comme le reste du chrome.
  useEffect(() => {
    if (appRef.current?.renderer) {
      appRef.current.renderer.background.color = THEME_BG[theme]
      doRender()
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
        doRender()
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

  // ── Interactions ──────────────────────────────────────────────
  // Unifiées souris + tactile via TouchAdapter (pinch zoom, pas de
  // scroll accidentel, un seul doigt pour drag) — la v1 était
  // inutilisable au tactile faute de ce pont.
  const onPointerDown = useCallback((e: CanvasPointerEvent) => {
    if (measureActive) return
    isDragging.current = true
    wasRealDrag.current = false
    dragStart.current = { x: e.x, y: e.y, panX: pan.x, panY: pan.y }
  }, [pan, measureActive])

  const onPointerMove = useCallback((e: CanvasPointerEvent) => {
    if (!isDragging.current) return
    if (e.isDrag) wasRealDrag.current = true
    setPan({
      x: dragStart.current.panX + e.x - dragStart.current.x,
      y: dragStart.current.panY + e.y - dragStart.current.y,
    })
  }, [setPan])

  const onPointerUp = useCallback((e: CanvasPointerEvent) => {
    const wasDrag = wasRealDrag.current
    isDragging.current = false
    if (wasDrag) return // pan réel, pas un tap/clic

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