// ─── RayRenderer.ts ──────────────────────────────────────────────
// Rendu des rayons lumineux avec Pixi.js.
// FIX clignotement : un seul Graphics réutilisé par couleur λ,
// jamais détruit entre les frames.

import * as PIXI from 'pixi.js'

interface RayPoint { x: number; y: number }
interface RaySegment { segments: RayPoint[]; wl: number; intensity?: number; secondary?: boolean }
type Zoom = { x: number; y: number }
type Pan = { x: number; y: number }

// ─── Couleur λ → hex ─────────────────────────────────────────────
function wlToHex(wl: number): number {
  let r = 0, g = 0, b = 0
  if (wl >= 380 && wl < 440) { r = -(wl - 440) / 60; g = 0; b = 1 }
  else if (wl < 490) { r = 0; g = (wl - 440) / 50; b = 1 }
  else if (wl < 510) { r = 0; g = 1; b = -(wl - 510) / 20 }
  else if (wl < 580) { r = (wl - 510) / 70; g = 1; b = 0 }
  else if (wl < 645) { r = 1; g = -(wl - 645) / 65; b = 0 }
  else if (wl <= 780) { r = 1; g = 0; b = 0 }

  const f = wl < 420 ? 0.3 + 0.7 * (wl - 380) / 40
    : wl > 700 ? 0.3 + 0.7 * (780 - wl) / 80
      : 1.0
  r = Math.pow(Math.max(0, r * f), 0.8)
  g = Math.pow(Math.max(0, g * f), 0.8)
  b = Math.pow(Math.max(0, b * f), 0.8)
  return (Math.round(r * 255) << 16) | (Math.round(g * 255) << 8) | Math.round(b * 255)
}

// ─── Pool de Graphics réutilisables ──────────────────────────────
// On ne détruit jamais un Graphics — on l'efface (.clear()) et
// on le réutilise. Cela évite la destruction/recréation du contexte WebGL.

const _pool: PIXI.Graphics[] = []
let _inUse = 0

function acquireGraphics(): PIXI.Graphics {
  if (_inUse < _pool.length) {
    const g = _pool[_inUse++]
    g.clear()
    return g
  }
  const g = new PIXI.Graphics()
  _pool.push(g)
  _inUse++
  return g
}

function releaseAll() {
  _inUse = 0
}

// ─── RayRenderer ─────────────────────────────────────────────────
export class RayRenderer {
  static render(
    container: PIXI.Container,
    rays: RaySegment[],
    zoom: Zoom,
    pan: Pan
  ) {
    // Retirer les enfants du container SANS les détruire
    while (container.children.length > 0) {
      container.removeChildAt(0)
    }
    releaseAll()

    if (!rays?.length) return

    // Grouper par λ (arrondi à 5nm) pour minimiser les Graphics
    const byWl = new Map<number, { primary: RaySegment[]; secondary: RaySegment[] }>()
    for (const ray of rays) {
      const key = Math.round(ray.wl / 5) * 5
      if (!byWl.has(key)) byWl.set(key, { primary: [], secondary: [] })
      const group = byWl.get(key)!
      if (ray.secondary) group.secondary.push(ray)
      else group.primary.push(ray)
    }

    for (const [wl, { primary, secondary }] of byWl) {
      const color = wlToHex(wl)

      // Rayons primaires
      if (primary.length) {
        const g = acquireGraphics()
        g.setStrokeStyle({ width: 1.5, color, alpha: 0.80 })
        for (const ray of primary) {
          if (!ray.segments?.length) continue
          const [f, ...rest] = ray.segments
          g.moveTo(f.x * zoom.x + pan.x, f.y * zoom.y + pan.y)
          for (const s of rest) {
            g.lineTo(s.x * zoom.x + pan.x, s.y * zoom.y + pan.y)
          }
        }
        g.stroke()
        container.addChild(g)
      }

      // Rayons secondaires (réflexions/transmissions)
      if (secondary.length) {
        const gs = acquireGraphics()
        gs.setStrokeStyle({ width: 1, color, alpha: 0.40 })
        for (const ray of secondary) {
          if (!ray.segments?.length) continue
          const [f, ...rest] = ray.segments
          gs.moveTo(f.x * zoom.x + pan.x, f.y * zoom.y + pan.y)
          for (const s of rest) {
            gs.lineTo(s.x * zoom.x + pan.x, s.y * zoom.y + pan.y)
          }
        }
        gs.stroke()
        container.addChild(gs)
      }
    }

    // Halo glow pour les petites scènes
    if (rays.length <= 20) {
      const glow = acquireGraphics()
      for (const ray of rays) {
        if (!ray.segments?.length) continue
        glow.setStrokeStyle({ width: 5, color: wlToHex(ray.wl), alpha: 0.06 })
        const [f, ...rest] = ray.segments
        glow.moveTo(f.x * zoom.x + pan.x, f.y * zoom.y + pan.y)
        for (const s of rest) {
          glow.lineTo(s.x * zoom.x + pan.x, s.y * zoom.y + pan.y)
        }
        glow.stroke()
      }
      container.addChildAt(glow, 0)
    }
  }
}