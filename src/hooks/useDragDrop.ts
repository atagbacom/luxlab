// ─── useDragDrop.ts ──────────────────────────────────────────────
// Hooks et fonctions drag-and-drop uniquement.
// Le composant DragGhost est dans DragGhost.tsx (Fast Refresh).

import { useCallback, useEffect, useState } from 'react'
import { useSimStore } from '../store/useSimStore'
import { useAppStore } from '../store/useAppStore'
import type { ComponentDef } from '../types'

// ─── Ghost state ──────────────────────────────────────────────────

export interface GhostState {
  visible: boolean
  x: number
  y: number
  label: string
}

// ─── Variable globale du composant en cours de drag ───────────────
// Hors React pour éviter les re-renders pendant le drag.

let _draggedDef: ComponentDef | null = null

export function setDraggedComponent(def: ComponentDef | null) {
  _draggedDef = def
}

export function getDraggedComponent(): ComponentDef | null {
  return _draggedDef
}

// ─── Hook principal ───────────────────────────────────────────────

export function useDragDrop(
  canvasRef: React.RefObject<HTMLElement | null>
) {
  // addComponent ET setSelected viennent de useSimStore
  const addComponent = useSimStore(s => s.addComponent)
  const setSelected = useSimStore(s => s.setSelected)

  // zoom et pan viennent de useAppStore
  const zoom = useAppStore(s => s.zoom)
  const pan = useAppStore(s => s.pan)

  const [ghost, setGhost] = useState<GhostState>({
    visible: false, x: 0, y: 0, label: '',
  })

  // ── Convertir coordonnées écran → monde ──────────────────────
  const screenToWorld = useCallback((sx: number, sy: number) => ({
    x: (sx - pan.x) / zoom.x,
    y: (sy - pan.y) / zoom.y,
  }), [pan, zoom])

  // ── dragover : mettre à jour la position du ghost ─────────────
  const onDragOver = useCallback((e: DragEvent) => {
    if (!_draggedDef) return
    e.preventDefault()
    e.dataTransfer!.dropEffect = 'copy'
    const rect = canvasRef.current?.getBoundingClientRect()
    if (!rect) return
    setGhost({
      visible: true,
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      label: _draggedDef.label,
    })
  }, [canvasRef])

  const onDragLeave = useCallback(() => {
    setGhost(g => ({ ...g, visible: false }))
  }, [])

  // ── drop : ancrer le composant dans le store ──────────────────
  const onDrop = useCallback((e: DragEvent) => {
    e.preventDefault()
    setGhost(g => ({ ...g, visible: false }))

    if (!_draggedDef || !canvasRef.current) return

    const rect = canvasRef.current.getBoundingClientRect()
    const sx = e.clientX - rect.left
    const sy = e.clientY - rect.top
    const { x, y } = screenToWorld(sx, sy)

    const id = addComponent({
      type: _draggedDef.type,
      x: Math.round(x),
      y: Math.round(y),
      params: { ..._draggedDef.defaultParams },
    })

    setSelected(id)
    _draggedDef = null
  }, [canvasRef, screenToWorld, addComponent, setSelected])

  // ── touch drag (mobile) ───────────────────────────────────────
  const onTouchMove = useCallback((e: TouchEvent) => {
    if (!_draggedDef) return
    e.preventDefault()
    const touch = e.touches[0]
    const rect = canvasRef.current?.getBoundingClientRect()
    if (!rect) return
    setGhost({
      visible: true,
      x: touch.clientX - rect.left,
      y: touch.clientY - rect.top,
      label: _draggedDef.label,
    })
  }, [canvasRef])

  const onTouchEnd = useCallback((e: TouchEvent) => {
    setGhost(g => ({ ...g, visible: false }))
    if (!_draggedDef || !canvasRef.current) return

    const touch = e.changedTouches[0]
    const rect = canvasRef.current.getBoundingClientRect()
    const sx = touch.clientX - rect.left
    const sy = touch.clientY - rect.top

    if (sx < 0 || sy < 0 || sx > rect.width || sy > rect.height) {
      _draggedDef = null
      return
    }

    const { x, y } = screenToWorld(sx, sy)
    const id = addComponent({
      type: _draggedDef.type,
      x: Math.round(x),
      y: Math.round(y),
      params: { ..._draggedDef.defaultParams },
    })

    setSelected(id)
    _draggedDef = null
  }, [canvasRef, screenToWorld, addComponent, setSelected])

  // ── Monter les listeners sur l'élément canvas ─────────────────
  useEffect(() => {
    const el = canvasRef.current
    if (!el) return

    el.addEventListener('dragover', onDragOver)
    el.addEventListener('dragleave', onDragLeave)
    el.addEventListener('drop', onDrop)
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    el.addEventListener('touchend', onTouchEnd)

    return () => {
      el.removeEventListener('dragover', onDragOver)
      el.removeEventListener('dragleave', onDragLeave)
      el.removeEventListener('drop', onDrop)
      el.removeEventListener('touchmove', onTouchMove)
      el.removeEventListener('touchend', onTouchEnd)
    }
  }, [canvasRef, onDragOver, onDragLeave, onDrop, onTouchMove, onTouchEnd])

  return { ghost }
}