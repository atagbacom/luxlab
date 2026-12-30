// ─── ComponentRenderer.ts ────────────────────────────────────────
// Rendu des composants optiques avec Pixi.js.
// FIX clignotement : les Graphics sont réutilisés par id composant,
// jamais détruits sauf si le composant est supprimé.
// FIX API Pixi v8 : fill()/stroke() s'appliquent après le tracé du
// chemin (plus de beginFill/endFill/lineStyle, retirés en v8).

import * as PIXI from 'pixi.js'

interface Component {
  id: string
  type: string
  x: number
  y: number
  params: Record<string, unknown>
}
type Zoom = { x: number; y: number }
type Pan = { x: number; y: number }

// ─── Cache Graphics par composant ────────────────────────────────
const _cache = new Map<string, PIXI.Graphics>()

function getOrCreate(id: string): PIXI.Graphics {
  if (_cache.has(id)) {
    const g = _cache.get(id)!
    g.clear()
    return g
  }
  const g = new PIXI.Graphics()
  _cache.set(id, g)
  return g
}

// ─── Couleur λ → hex ─────────────────────────────────────────────
function wlToHex(wl: number): number {
  if (wl < 440) return 0x8b5cf6
  if (wl < 490) return 0x3b82f6
  if (wl < 510) return 0x06b6d4
  if (wl < 580) return 0x22c55e
  if (wl < 645) return 0xeab308
  return 0xef4444
}

// ─── Dessineurs ──────────────────────────────────────────────────

function drawSource(g: PIXI.Graphics, cx: number, cy: number, zoom: Zoom, params: Record<string, unknown>) {
  const wl = Number(params.wavelength ?? 550)
  const type = String(params.sourceType ?? 'parallel')
  const r = 10 * zoom.x
  const color = wlToHex(wl)

  g.roundRect(cx - r * 1.5, cy - r, r * 3, r * 2, 4 * zoom.x)
  g.fill({ color, alpha: 0.18 })
  g.stroke({ width: 1.5, color, alpha: 0.9 })

  if (type === 'parallel') {
    for (const dy of [-r * 0.4, 0, r * 0.4]) {
      g.moveTo(cx + r * 1.5, cy + dy)
      g.lineTo(cx + r * 3.5, cy + dy)
    }
  } else {
    for (let a = -60; a <= 60; a += 30) {
      const rad = a * Math.PI / 180
      g.moveTo(cx + r * 1.5, cy)
      g.lineTo(cx + r * 1.5 + Math.cos(rad) * r * 2, cy + Math.sin(rad) * r * 2)
    }
  }
  g.stroke({ width: 1.2, color, alpha: 0.7 })

  g.circle(cx, cy, 3 * zoom.x)
  g.fill({ color, alpha: 0.9 })
}

function drawLens(g: PIXI.Graphics, cx: number, cy: number, zoom: Zoom, params: Record<string, unknown>) {
  const f = Number(params.focalLength ?? 50)
  const diam = Number(params.diameter ?? 40) * zoom.y
  const h = diam / 2
  const bulge = f > 0 ? Math.min(h * 0.45, 14 * zoom.x) : -Math.min(h * 0.45, 14 * zoom.x)

  g.moveTo(cx, cy - h)
  g.bezierCurveTo(cx - bulge, cy - h * 0.6, cx - bulge, cy + h * 0.6, cx, cy + h)
  g.bezierCurveTo(cx + bulge, cy + h * 0.6, cx + bulge, cy - h * 0.6, cx, cy - h)
  g.fill({ color: 0x5b9bd5, alpha: 0.12 })
  g.stroke({ width: 1.5, color: 0x5b9bd5, alpha: 0.9 })
}

function drawMirror(g: PIXI.Graphics, cx: number, cy: number, zoom: Zoom, params: Record<string, unknown>) {
  const angle = Number(params.angle ?? 45) * Math.PI / 180
  const h = 40 * zoom.y
  const cos = Math.cos(angle), sin = Math.sin(angle)
  g.moveTo(cx - sin * h, cy - cos * h)
  g.lineTo(cx + sin * h, cy + cos * h)
  g.stroke({ width: 2, color: 0xc8c6bf, alpha: 0.9 })
}

function drawPrism(g: PIXI.Graphics, cx: number, cy: number, zoom: Zoom) {
  const s = 28 * zoom.x
  g.moveTo(cx, cy - s)
  g.lineTo(cx - s, cy + s * 0.6)
  g.lineTo(cx + s, cy + s * 0.6)
  g.closePath()
  g.fill({ color: 0x8e44ad, alpha: 0.10 })
  g.stroke({ width: 1.5, color: 0x8e44ad, alpha: 0.85 })
}

function drawScreen(g: PIXI.Graphics, cx: number, cy: number, zoom: Zoom, params: Record<string, unknown>) {
  const h = Number(params.height ?? 80) * zoom.y / 2
  g.moveTo(cx, cy - h)
  g.lineTo(cx, cy + h)
  g.stroke({ width: 2.5, color: 0x7ecb8f, alpha: 0.9 })

  // Franges visuelles (fill seul, pas de contour)
  for (let i = 0; i < 7; i++) {
    const y = cy - h + (i / 6) * h * 2
    const alpha = i % 2 === 0 ? 0.5 : 0.1
    g.rect(cx - 6, y - h / 7 / 2, 12, h / 7)
    g.fill({ color: 0x7ecb8f, alpha })
  }
}

function drawSlit(g: PIXI.Graphics, cx: number, cy: number, zoom: Zoom, params: Record<string, unknown>) {
  const d = Number(params.separation ?? 0.5) * zoom.y * 8
  const a = Number(params.slitWidth ?? 0.1) * zoom.y * 8
  const h = 40 * zoom.y
  const hw = 3 * zoom.x

  g.rect(cx - hw, cy - h, hw * 2, h - d / 2 - a / 2)
  g.rect(cx - hw, cy - d / 2 + a / 2, hw * 2, d - a)
  g.rect(cx - hw, cy + d / 2 + a / 2, hw * 2, h - d / 2 - a / 2)
  g.fill({ color: 0x5b9bd5, alpha: 0.35 })
  g.stroke({ width: 1, color: 0x5b9bd5, alpha: 0.8 })
}

function drawFilter(g: PIXI.Graphics, cx: number, cy: number, zoom: Zoom, params: Record<string, unknown>) {
  const wl = Number(params.centerWL ?? 550)
  const color = wlToHex(wl)
  const h = 35 * zoom.y
  g.rect(cx - 4 * zoom.x, cy - h, 8 * zoom.x, h * 2)
  g.fill({ color, alpha: 0.22 })
  g.stroke({ width: 1.5, color, alpha: 0.9 })
}

function drawPolarizer(g: PIXI.Graphics, cx: number, cy: number, zoom: Zoom, params: Record<string, unknown>) {
  const angle = Number(params.angle ?? 0) * Math.PI / 180
  const h = 30 * zoom.y
  g.rect(cx - 4 * zoom.x, cy - h, 8 * zoom.x, h * 2)
  g.fill({ color: 0x5b9bd5, alpha: 0.1 })
  g.stroke({ width: 1.5, color: 0x5b9bd5, alpha: 0.85 })

  const cos = Math.cos(angle), sin = Math.sin(angle)
  g.moveTo(cx - cos * h * 0.7, cy - sin * h * 0.7)
  g.lineTo(cx + cos * h * 0.7, cy + sin * h * 0.7)
  g.stroke({ width: 1.5, color: 0x5b9bd5, alpha: 0.8 })
}

function drawBlocker(g: PIXI.Graphics, cx: number, cy: number, zoom: Zoom, params: Record<string, unknown>) {
  const w = Number(params.width ?? 10) * zoom.x / 2
  const h = Number(params.height ?? 60) * zoom.y / 2
  g.rect(cx - w, cy - h, w * 2, h * 2)
  g.fill({ color: 0x2c3e50, alpha: 0.9 })
  g.stroke({ width: 1, color: 0x5f5e5a, alpha: 0.6 })
}

function drawGeneric(g: PIXI.Graphics, cx: number, cy: number, zoom: Zoom) {
  g.roundRect(cx - 10 * zoom.x, cy - 10 * zoom.y, 20 * zoom.x, 20 * zoom.y, 4)
  g.fill({ color: 0x888780, alpha: 0.2 })
  g.stroke({ width: 1, color: 0x888780, alpha: 0.7 })
}

function drawGrating(g: PIXI.Graphics, cx: number, cy: number, zoom: Zoom) {
  const h = 35 * zoom.y, w = 4 * zoom.x
  g.rect(cx - w, cy - h, w * 2, h * 2)
  g.fill({ color: 0x5b9bd5, alpha: 0.12 })
  g.stroke({ width: 1.5, color: 0x5b9bd5, alpha: 0.9 })
  for (let i = 1; i < 14; i++) {
    const y = cy - h + (i / 14) * h * 2
    g.moveTo(cx - w, y)
    g.lineTo(cx + w, y)
  }
  g.stroke({ width: 1, color: 0x5b9bd5, alpha: 0.7 })
}

function drawBeamsplitter(g: PIXI.Graphics, cx: number, cy: number, zoom: Zoom) {
  const [w, h] = [18 * zoom.x, 18 * zoom.y]
  g.rect(cx - w, cy - h, w * 2, h * 2)
  g.fill({ color: 0x5b9bd5, alpha: 0.1 })
  g.moveTo(cx - w, cy + h)
  g.lineTo(cx + w, cy - h)
  g.stroke({ width: 1.5, color: 0x5b9bd5, alpha: 0.85 })
}

function drawSpectrometer(g: PIXI.Graphics, cx: number, cy: number, zoom: Zoom) {
  const [w, h] = [26 * zoom.x, 18 * zoom.y]
  g.roundRect(cx - w, cy - h, w * 2, h * 2, 4 * zoom.x)
  g.fill({ color: 0x888780, alpha: 0.2 })
  g.stroke({ width: 1.5, color: 0xb0afa8, alpha: 0.9 })
  const bands = [430, 480, 520, 580, 620, 660]
  bands.forEach((wl, i) => {
    g.rect(cx - w * 0.75 + (i * w * 1.5) / bands.length, cy - h * 0.55, (w * 1.5) / bands.length, h * 1.1)
    g.fill({ color: wlToHex(wl), alpha: 0.75 })
  })
}

// ─── ComponentRenderer ────────────────────────────────────────────
export class ComponentRenderer {
  static render(
    container: PIXI.Container,
    components: Component[],
    selectedId: string | null,
    zoom: Zoom,
    pan: Pan
  ) {
    // Retirer les enfants sans détruire les Graphics
    while (container.children.length > 0) container.removeChildAt(0)

    for (const comp of components) {
      const cx = comp.x * zoom.x + pan.x
      const cy = comp.y * zoom.y + pan.y
      const g = getOrCreate(comp.id)

      switch (comp.type) {
        case 'source': drawSource(g, cx, cy, zoom, comp.params); break
        case 'lens': drawLens(g, cx, cy, zoom, comp.params); break
        case 'mirror':
        case 'dichroic-mirror': drawMirror(g, cx, cy, zoom, comp.params); break
        case 'prism': drawPrism(g, cx, cy, zoom); break
        case 'screen': drawScreen(g, cx, cy, zoom, comp.params); break
        case 'slit2': drawSlit(g, cx, cy, zoom, comp.params); break
        case 'filter':
        case 'spectral-filter': drawFilter(g, cx, cy, zoom, comp.params); break
        case 'polarizer': drawPolarizer(g, cx, cy, zoom, comp.params); break
        case 'blocker': drawBlocker(g, cx, cy, zoom, comp.params); break
        case 'grating': drawGrating(g, cx, cy, zoom); break
        case 'beamsplitter': drawBeamsplitter(g, cx, cy, zoom); break
        case 'photon-source': drawSource(g, cx, cy, zoom, comp.params); break
        case 'spectrometer': drawSpectrometer(g, cx, cy, zoom); break
        default: drawGeneric(g, cx, cy, zoom); break
      }

      // Contour de sélection
      if (comp.id === selectedId) {
        const sel = new PIXI.Graphics()
        sel.circle(cx, cy, 24 * zoom.x)
        sel.stroke({ width: 1.5, color: 0x5b9bd5, alpha: 0.6 })
        container.addChild(sel)
      }

      container.addChild(g)
    }

    // Nettoyer le cache des composants supprimés
    const activeIds = new Set(components.map(c => c.id))
    for (const [id, g] of _cache) {
      if (!activeIds.has(id)) {
        g.destroy()
        _cache.delete(id)
      }
    }
  }
}
