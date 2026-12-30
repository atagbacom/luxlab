import React, { useRef, useEffect } from 'react'
import type { FieldProfile1D } from '../engine/types'

// ─── Props ───────────────────────────────────────────────────────
interface FieldRendererProps {
  profiles:  FieldProfile1D[]
  canvasRef: React.RefObject<HTMLCanvasElement>
  zoom:      { x: number; y: number }
  pan:       { x: number; y: number }
  screenH?:  number   // hauteur de l'écran en px canvas
}

// ─── Couleur λ → RGB pour la teinte de la heatmap ────────────────
function wavelengthToRGB(wl: number): [number, number, number] {
  if (wl < 440) return [148, 0, 211]
  if (wl < 490) return [0, 0, 255]
  if (wl < 510) return [0, 255, 255]
  if (wl < 580) return [0, 255, 0]
  if (wl < 645) return [255, 255, 0]
  return [255, 0, 0]
}

// ─── Rendu du profil d'intensité sur le canvas ───────────────────
// Le champ E est rendu comme une heatmap verticale sur l'écran simulé.
// L'intensité I(y) = |E(y)|² est mappée en luminosité de la couleur λ.

export function renderFieldProfiles(
  ctx:      CanvasRenderingContext2D,
  profiles: FieldProfile1D[],
  zoom:     { x: number; y: number },
  pan:      { x: number; y: number },
  screenH:  number = 80
) {
  for (const profile of profiles) {
    const { samples, yMin, yMax, wavelength, planeX } = profile

    if (!samples?.length) continue

    // Coordonnées canvas de l'écran
    const screenX = planeX * zoom.x + pan.x
    const dispW   = 14   // largeur de l'affichage en px

    // Intensité max pour normalisation
    const maxI = samples.reduce(
      (m, s) => Math.max(m, s.re * s.re + s.im * s.im),
      1e-30
    )

    const [r, g, b] = wavelengthToRGB(wavelength)
    const N = samples.length

    // Fond noir pour faire ressortir les franges sombres
    ctx.fillStyle = 'rgba(0,0,0,0.75)'
    ctx.fillRect(
      screenX - dispW / 2,
      -screenH / 2,
      dispW,
      screenH
    )

    // Rendu pixel par pixel en hauteur
    for (let i = 0; i < N; i++) {
      const s      = samples[i]
      const I_norm = (s.re * s.re + s.im * s.im) / maxI
      const alpha  = Math.min(1, I_norm)

      // Coordonnée y : interpolation yMin→yMax → -screenH/2→screenH/2 (canvas)
      const t    = i / (N - 1)
      const yPx  = (-screenH / 2) + t * screenH
      const bandH = screenH / N + 0.5

      ctx.fillStyle   = `rgba(${r},${g},${b},${alpha})`
      ctx.globalAlpha = alpha
      ctx.fillRect(
        screenX - dispW / 2,
        yPx - bandH / 2,
        dispW,
        bandH + 0.5
      )
    }

    ctx.globalAlpha = 1

    // Annotation interfrange si calculée
    const interfrangeText = profile._interfrange
      ? `i=${(profile._interfrange * 1000).toFixed(1)}µm`
      : null

    if (interfrangeText) {
      ctx.font        = '9px monospace'
      ctx.fillStyle   = 'rgba(255,255,255,0.7)'
      ctx.globalAlpha = 0.8
      ctx.fillText(interfrangeText, screenX + 10, -screenH / 2 + 10)
      ctx.globalAlpha = 1
    }
  }
}

// ─── Composant React (overlay SVG ou canvas séparé) ──────────────
// Alternative légère : un canvas overlay dédié au champ E
// pour ne pas polluer le canvas principal

export const FieldOverlay: React.FC<FieldRendererProps> = ({
  profiles, canvasRef, zoom, pan, screenH = 80,
}) => {
  const overlayRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const overlay = overlayRef.current
    const main    = canvasRef.current
    if (!overlay || !main || !profiles.length) return

    overlay.width  = main.width
    overlay.height = main.height

    const ctx = overlay.getContext('2d')
    if (!ctx) return

    ctx.save()
    ctx.translate(pan.x, pan.y + main.height / 2)
    ctx.scale(zoom.x, zoom.y)

    ctx.clearRect(
      -pan.x / zoom.x,
      -(pan.y + main.height / 2) / zoom.y,
      main.width  / zoom.x,
      main.height / zoom.y
    )

    renderFieldProfiles(ctx, profiles, { x: 1, y: 1 }, { x: 0, y: 0 }, screenH)

    ctx.restore()
  }, [profiles, canvasRef, zoom, pan, screenH])

  return (
    <canvas
      ref={overlayRef}
      style={{
        position:       'absolute',
        inset:          0,
        pointerEvents:  'none',
        zIndex:         5,
      }}
    />
  )
}

// ─── Extension du type pour l'annotation interfrange ─────────────
declare module './types' {
  interface FieldProfile1D {
    _interfrange?: number
  }
}
