import { afterEach, expect, it, vi } from 'vitest'
import { loadLux, serializeLux } from './lux.js'

const state = { components: [{ id: 'a', type: 'lens', x: 10, y: 20, params: { focalLength: 50 } }] }
const file = (doc) => new File([JSON.stringify(doc)], 'essai.lux')

afterEach(() => vi.unstubAllGlobals())

it('relit un projet enregistré et signale une modification', async () => {
  const doc = await serializeLux(state)
  expect(doc.meta.hash).toMatch(/^sha256:/)
  expect((await loadLux(file(doc))).doc._hashWarning).toBeUndefined()
  doc.components[0].x = 99
  expect((await loadLux(file(doc))).doc._hashWarning).toBe(true)
})

it('enregistre et relit en http sur un réseau local, sans crypto.subtle', async () => {
  const signed = await serializeLux(state)
  vi.stubGlobal('crypto', {})
  const doc = await serializeLux(state)
  expect(doc.meta.hash).toBe('')
  expect((await loadLux(file(doc))).doc.components).toHaveLength(1)
  expect((await loadLux(file(signed))).doc.components).toHaveLength(1)
})
