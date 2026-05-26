import { wavelengthToCSS } from '../../../core/colorScience'

export function renderInterferenceOnScreen(ctx, components, results, scale, _pan) {
  const wr = results?.waveResults
  if (!wr?.youngProfile?.length) return

  const screen = components.find(c => c.type === 'screen')
  if (!screen) return

  const screenX = screen.x
  const screenY = screen.y
  const screenH = (screen.params?.height || 80)
  const wl      = results?.rays?.[0]?.wl
    || components.find(c => c.type==='source')?.params?.wavelength
    || 550

  // Largeur de l'affichage du profil
  const displayW = 14

  // Dessiner le profil d'intensité sur l'écran
  // Chaque ligne = un pixel vertical avec I → couleur
  const profile = wr.youngProfile
  const maxI    = Math.max(...profile.map(p => p.I ?? 0), 0.001)

  for (let i = 0; i < profile.length; i++) {
    const pt     = profile[i]
    const I_norm = (pt.I ?? 0) / maxI
    const yPx    = screenY + (pt.y / 12) * (screenH / 2)

    // Hauteur de chaque bande
    const bandH = screenH / profile.length + 0.5

    // Couleur : noir si I=0 (frange sombre), couleur λ si I=1
    // C'est là qu'on voit lumière + lumière = obscurité
    const alpha = Math.min(1, I_norm * 1.2)

    ctx.fillStyle  = wavelengthToCSS(wl)
    ctx.globalAlpha = alpha
    ctx.fillRect(screenX - displayW/2, yPx - bandH/2, displayW, bandH + 0.5)
  }
  ctx.globalAlpha = 1

  // Fond noir sous le profil pour faire ressortir les franges sombres
  // (dessiné avant le profil — voir l'ordre dans SimCanvas)
  ctx.fillStyle   = 'rgba(0,0,0,0.6)'
  ctx.globalAlpha = 0.6
  ctx.fillRect(screenX - displayW/2, screenY - screenH/2, displayW, screenH)
  ctx.globalAlpha = 1

  // Redessiner le profil par-dessus
  for (let i = 0; i < profile.length; i++) {
    const pt     = profile[i]
    const I_norm = (pt.I ?? 0) / maxI
    const yPx    = screenY + (pt.y / 12) * (screenH / 2)
    const bandH  = screenH / profile.length + 0.5

    ctx.fillStyle   = wavelengthToCSS(wl)
    ctx.globalAlpha = Math.min(1, I_norm)
    ctx.fillRect(screenX - displayW/2, yPx - bandH/2, displayW, bandH + 0.5)
  }
  ctx.globalAlpha = 1

  // Annotation interfrange
  if (wr.interfrange) {
    ctx.font        = `${8}px Courier New`
    ctx.fillStyle   = 'rgba(255,255,255,0.7)'
    ctx.globalAlpha = 0.8
    ctx.fillText(
      `i=${(wr.interfrange*1000).toFixed(1)}µm`,
      screenX + 10,
      screenY - screenH/2 + 10
    )
    ctx.globalAlpha = 1
  }
}