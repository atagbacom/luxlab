// ─── useSimulation.ts ────────────────────────────────────────────
// Hook de simulation — debounce 80ms, branchement sur orchestrateur.

import { useEffect, useRef, useCallback } from 'react'
import { orchestrator } from './EngineOrchestrator'
import { bridge } from './UnifiedBridge'
import { useSimStore } from '../store/useSimStore'
import { useAppStore } from '../store/useAppStore'

export function useSimulation() {
  // fidelity EST dans useSimStore
  const components = useSimStore(s => s.components)
  const isRunning = useSimStore(s => s.isRunning)
  const setResults = useSimStore(s => s.setResults)
  const fidelity = useSimStore(s => s.fidelity)
  const activeDomains = useAppStore(s => s.activeDomains)

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // ── Log WASM ready ────────────────────────────────────────────
  useEffect(() => {
    const offReady = bridge.on('ready', (data: unknown) => {
      const { version } = data as { version: string }
      console.log(`[LuxLab] Moteur WASM prêt — v${version}`)
    })
    const offError = bridge.on('error', (data: unknown) => {
      const { error } = data as { error: string }
      if (error !== 'cancelled') {
        console.warn('[LuxLab] Erreur moteur:', error)
      }
    })
    return () => { offReady(); offError() }
  }, [])

  // ── Lancer la simulation ──────────────────────────────────────
  const runSim = useCallback(async () => {
    if (!isRunning || components.length === 0) return

    const options = { ...buildOptions(fidelity), activeDomains }
    console.log('[LuxLab] runSim', { components: components.length, fidelity, options })

    try {
      const result = await orchestrator.run(components, options)
      console.log('[LuxLab] résultat', result)
      setResults(result as Parameters<typeof setResults>[0])
    } catch (err) {
      const msg = (err as Error).message
      if (msg !== 'cancelled') {
        console.warn('[LuxLab] Simulation échouée:', msg)
      }
    }
  }, [components, isRunning, fidelity, activeDomains, setResults])

  // ── Debounce 80ms ─────────────────────────────────────────────
  useEffect(() => {
    if (!isRunning) return
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(runSim, 80)
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [components, isRunning, runSim])

  const toggleSim = useCallback(() => {
    useSimStore.getState().toggleSim()
  }, [])

  return { toggleSim, runSim }
}

// ─── Options ─────────────────────────────────────────────────────

function buildOptions(fidelity: string) {
  const presets: Record<string, { numRays: number; scale: number }> = {
    fast: { numRays: 3, scale: 1 },
    standard: { numRays: 7, scale: 1 },
    precise: { numRays: 15, scale: 1 },
    max: { numRays: 31, scale: 1 },
  }
  return presets[fidelity] ?? presets.standard
}