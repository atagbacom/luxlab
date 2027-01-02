// @ts-expect-error — module JS historique
import { saveLux } from '../core/formats/lux.js'
import { useAppStore } from '../store/useAppStore'
import { useSimStore } from '../store/useSimStore'

// Enregistre le banc affiché dans un fichier .lux.
export async function saveBench(): Promise<void> {
  const { components, fidelity, projectName } = useSimStore.getState()
  const { zoom, pan } = useAppStore.getState()
  await saveLux({ components, zoom: zoom.x, pan, fidelity }, { title: projectName })
}
