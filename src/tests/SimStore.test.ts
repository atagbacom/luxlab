import { beforeEach, describe, expect, it } from 'vitest'
import { useSimStore } from '../store/useSimStore'

const result = { rays: [{}], images: [], durationMs: 1 } as unknown as Parameters<ReturnType<typeof useSimStore.getState>['setResults']>[0]
const s = () => useSimStore.getState()

describe('Allumer et éteindre la simulation', () => {
  beforeEach(() => { s().setSim(false); s().toggleSim(); s().setResults(result) })

  it('montre les rayons quand elle est allumée', () => expect(s().results).toBe(result))
  it('efface les rayons et les valeurs à l\'extinction', () => {
    s().toggleSim()
    expect(s()).toMatchObject({ isRunning: false, results: null })
  })
  it('ignore un calcul qui arrive après l\'extinction', () => {
    s().toggleSim(); s().setResults(result)
    expect(s().results).toBeNull()
  })
  it('s\'éteint quand on vide le banc', () => {
    s().clearComponents()
    expect(s().isRunning).toBe(false)
  })
})
