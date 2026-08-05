import * as PIXI from 'pixi.js'
import type { FieldProfile1D } from '../engine/types'

type Zoom = { x: number; y: number }
type Pan  = { x: number; y: number }

// ─── Couleur λ → [R,G,B] (0-255) ─────────────────────────────────

function wlToRGB(wl: number): [number, number, number] {
  if (wl < 440) return [139,  92, 246]
  if (wl < 490) return [ 59, 130, 246]
  if (wl < 510) return [  6, 182, 212]
  if (wl < 580) return [ 34, 197,  94]
  if (wl < 645) return [234, 179,   8]
  return [239,  68,  68]
}

// ─── FieldRenderer ────────────────────────────────────────────────

export class FieldRenderer {

  // Rendu Pixi via PIXI.Graphics (rectangles colorés)
  // Pour N=512 échantillons, c'est plus rapide que des pixels individuels.
  static renderPixi(
    container:    PIXI.Container,
    profiles:     FieldProfile1D[],
    zoom:         Zoom,
    pan:          Pan,
    screenH:      number = 80
  ) {
    container.removeChildren()

    for (const profile of profiles) {
      const { samples, wavelength, planeX } = profile
      if (!samples?.length) continue

      const [r, g, b] = wlToRGB(wavelength)
      const N         = samples.length
      const dispW     = 14                            // largeur affichage px
      const screenPxH = screenH * zoom.y             // hauteur en px canvas
      const bandH     = screenPxH / N + 0.5

      const sx = planeX * zoom.x + pan.x
      const sy = pan.y                                // axe optique = centre canvas

      // Fond noir
      const bg = new PIXI.Graphics()
      bg.beginFill(0x000000, 0.75)
      bg.rect(sx - dispW / 2, sy - screenPxH / 2, dispW, screenPxH)
      bg.endFill()
      container.addChild(bg)

      // Intensité max pour normalisation
      const maxI = samples.reduce(
        (m, s) => Math.max(m, s.re * s.re + s.im * s.im),
        1e-30
      )

      // Chaque bande d'intensité
      const fg = new PIXI.Graphics()

      for (let i = 0; i < N; i++) {
        const s      = samples[i]
        const I_norm = Math.min(1, (s.re * s.re + s.im * s.im) / maxI)
        const t      = i / (N - 1)
        const yPx    = sy - screenPxH / 2 + t * screenPxH

        if (I_norm < 0.01) continue   // sauter les bandes quasi-noires

        fg.beginFill(
          (Math.round(r * I_norm) << 16) |
          (Math.round(g * I_norm) << 8)  |
           Math.round(b * I_norm),
          Math.min(0.95, I_norm)
        )
        fg.rect(sx - dispW / 2, yPx - bandH / 2, dispW, bandH + 0.5)
        fg.endFill()
      }

      container.addChild(fg)

      // Bord de l'écran
      const border = new PIXI.Graphics()
      border.moveTo(sx, sy - screenPxH / 2)
      border.lineTo(sx, sy + screenPxH / 2)
      border.stroke({ width: 1, color: 0x7ecb8f, alpha: 0.5 })
      container.addChild(border)
    }
  }

  // Rendu via RenderTexture (haute performance pour grilles FDTD)
  // Utilisé pour les résultats FDTD 128×128 ou 256×256
  static renderFDTDTexture(
    app:       PIXI.Application,
    container: PIXI.Container,
    field:     number[],         // champ Ez normalisé [-1, 1]
    gridSize:  number,
    zoom:      Zoom,
    pan:       Pan
  ) {
    container.removeChildren()

    // Créer un ImageData et le convertir en Texture Pixi
    const canvas2d = document.createElement('canvas')
    canvas2d.width  = gridSize
    canvas2d.height = gridSize

    const ctx = canvas2d.getContext('2d')!
    const img = ctx.createImageData(gridSize, gridSize)

    for (let j = 0; j < gridSize; j++) {
      for (let i = 0; i < gridSize; i++) {
        const idx    = (j * gridSize + i) * 4
        const val    = field[j * gridSize + i]  // normalisé [-1, 1]
        const abs    = Math.abs(val)

        // Colormap bi-couleur : positif → rouge chaud, négatif → bleu froid
        if (val >= 0) {
          img.data[idx]     = Math.round(abs * 255)      // R
          img.data[idx + 1] = Math.round(abs * 80)       // G
          img.data[idx + 2] = 0                           // B
        } else {
          img.data[idx]     = 0                           // R
          img.data[idx + 1] = Math.round(abs * 80)       // G
          img.data[idx + 2] = Math.round(abs * 255)      // B
        }
        img.data[idx + 3] = Math.round(abs * 200 + 10)  // Alpha
      }
    }

    ctx.putImageData(img, 0, 0)

    const texture = PIXI.Texture.from(canvas2d)
    const sprite  = new PIXI.Sprite(texture)

    // Positionner et scaler la grille FDTD sur le canvas
    // FIX : la taille doit suivre le zoom comme les autres éléments
    // du canvas (rayons, composants) — sinon la heatmap reste figée
    // pendant que le reste de la scène zoome.
    const baseSize = Math.min(app.screen.width, app.screen.height) * 0.6
    sprite.width  = baseSize * zoom.x
    sprite.height = baseSize * zoom.y
    sprite.x      = pan.x - sprite.width / 2
    sprite.y      = pan.y - sprite.height / 2

    container.addChild(sprite)
  }
}
