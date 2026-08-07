// ─── TouchAdapter.ts ─────────────────────────────────────────────
// Traduit les touch events en events canvas normalisés.
// Résout le blocage mobile total de la v1.

export interface CanvasPointerEvent {
  type:    'down' | 'move' | 'up' | 'cancel'
  x:       number   // coordonnées dans le repère canvas
  y:       number
  isDrag:  boolean
  isPinch: boolean
  scale?:  number   // facteur zoom pour pinch
  source:  'mouse' | 'touch'
}

type PointerHandler = (e: CanvasPointerEvent) => void

interface TouchAdapterOptions {
  element:       HTMLElement | HTMLCanvasElement
  onPointerDown: PointerHandler
  onPointerMove: PointerHandler
  onPointerUp:   PointerHandler
  onPinchZoom?:  (scale: number, centerX: number, centerY: number) => void
}

export class TouchAdapter {
  private el:      HTMLElement
  private opts:    TouchAdapterOptions
  private cleanup: Array<() => void> = []

  // Estado interno
  private isDown       = false
  private lastX        = 0
  private lastY        = 0
  private pinchStart   = 0   // distancia inicial entre dos dedos
  private isPinching   = false

  constructor(opts: TouchAdapterOptions) {
    this.el   = opts.element
    this.opts = opts
    this.mount()
  }

  // ─── Montage des listeners ────────────────────────────────────

  private mount() {
    // Mouse events (desktop)
    const onMouseDown = (e: MouseEvent) => this.handleDown(e.offsetX, e.offsetY, 'mouse')
    const onMouseMove = (e: MouseEvent) => this.handleMove(e.offsetX, e.offsetY, 'mouse')
    const onMouseUp   = ()              => this.handleUp('mouse')

    this.el.addEventListener('mousedown', onMouseDown)
    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('mouseup',   onMouseUp)

    // Touch events (mobile)
    const onTouchStart = (e: TouchEvent) => {
      e.preventDefault()   // évite le scroll page
      if (e.touches.length === 1) {
        const t = e.touches[0]
        const rect = this.el.getBoundingClientRect()
        this.handleDown(t.clientX - rect.left, t.clientY - rect.top, 'touch')
      } else if (e.touches.length === 2) {
        this.isPinching = true
        this.pinchStart = this.getPinchDistance(e.touches)
      }
    }

    const onTouchMove = (e: TouchEvent) => {
      e.preventDefault()
      if (this.isPinching && e.touches.length === 2) {
        const dist   = this.getPinchDistance(e.touches)
        const scale  = dist / (this.pinchStart || 1)
        const cx     = (e.touches[0].clientX + e.touches[1].clientX) / 2
        const cy     = (e.touches[0].clientY + e.touches[1].clientY) / 2
        const rect   = this.el.getBoundingClientRect()
        this.opts.onPinchZoom?.(scale, cx - rect.left, cy - rect.top)
        this.pinchStart = dist  // delta continu
      } else if (e.touches.length === 1 && !this.isPinching) {
        const t    = e.touches[0]
        const rect = this.el.getBoundingClientRect()
        this.handleMove(t.clientX - rect.left, t.clientY - rect.top, 'touch')
      }
    }

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length === 0) {
        this.isPinching  = false
        this.pinchStart  = 0
        this.handleUp('touch')
      } else if (e.touches.length === 1) {
        // Un doigt retiré après pinch — reset pinch, continue drag
        this.isPinching = false
        this.pinchStart = 0
      }
    }

    const onTouchCancel = () => {
      this.isPinching = false
      this.isDown     = false
    }

    this.el.addEventListener('touchstart',  onTouchStart,  { passive: false })
    this.el.addEventListener('touchmove',   onTouchMove,   { passive: false })
    this.el.addEventListener('touchend',    onTouchEnd,    { passive: false })
    this.el.addEventListener('touchcancel', onTouchCancel, { passive: false })

    // Cleanup registry
    this.cleanup.push(
      () => this.el.removeEventListener('mousedown',    onMouseDown),
      () => window.removeEventListener('mousemove',     onMouseMove),
      () => window.removeEventListener('mouseup',       onMouseUp),
      () => this.el.removeEventListener('touchstart',   onTouchStart),
      () => this.el.removeEventListener('touchmove',    onTouchMove),
      () => this.el.removeEventListener('touchend',     onTouchEnd),
      () => this.el.removeEventListener('touchcancel',  onTouchCancel),
    )
  }

  // ─── Handlers normalisés ──────────────────────────────────────

  private handleDown(x: number, y: number, source: 'mouse' | 'touch') {
    this.isDown = true
    this.lastX  = x
    this.lastY  = y
    this.opts.onPointerDown({ type:'down', x, y, isDrag:false, isPinch:false, source })
  }

  private handleMove(x: number, y: number, source: 'mouse' | 'touch') {
    if (!this.isDown) return
    const moved = Math.abs(x - this.lastX) + Math.abs(y - this.lastY) > 3
    this.opts.onPointerMove({
      type: 'move', x, y,
      isDrag:  moved,
      isPinch: this.isPinching,
      source,
    })
    this.lastX = x
    this.lastY = y
  }

  private handleUp(source: 'mouse' | 'touch') {
    if (!this.isDown) return
    this.isDown = false
    this.opts.onPointerUp({
      type: 'up', x: this.lastX, y: this.lastY,
      isDrag: false, isPinch: false, source,
    })
  }

  // ─── Utils ───────────────────────────────────────────────────

  private getPinchDistance(touches: TouchList): number {
    const dx = touches[0].clientX - touches[1].clientX
    const dy = touches[0].clientY - touches[1].clientY
    return Math.sqrt(dx * dx + dy * dy)
  }

  // ─── Démontage ───────────────────────────────────────────────

  destroy() {
    this.cleanup.forEach((fn) => fn())
    this.cleanup = []
  }
}

// ─── Hook React ──────────────────────────────────────────────────
import { useEffect, useRef } from 'react'

export function useTouchAdapter(
  canvasRef: React.RefObject<HTMLElement>,
  opts: Omit<TouchAdapterOptions, 'element'>
) {
  const adapterRef = useRef<TouchAdapter | null>(null)
  const optsRef    = useRef(opts)

  // FIX lint react-hooks/refs : muter un ref pendant le render est
  // interdit (render doit rester pur) — décalé dans un effet.
  useEffect(() => {
    optsRef.current = opts
  })

  useEffect(() => {
    const el = canvasRef.current
    if (!el) return

    adapterRef.current = new TouchAdapter({
      element:       el,
      onPointerDown: (e) => optsRef.current.onPointerDown(e),
      onPointerMove: (e) => optsRef.current.onPointerMove(e),
      onPointerUp:   (e) => optsRef.current.onPointerUp(e),
      onPinchZoom:   optsRef.current.onPinchZoom,
    })

    return () => {
      adapterRef.current?.destroy()
      adapterRef.current = null
    }
  }, [canvasRef])

  return adapterRef
}
