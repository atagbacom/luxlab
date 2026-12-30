import { describe, expect, it } from 'vitest'
import * as Y from 'yjs'
import { decodeReceipts, encodeReceipt, stuckSteps, type Snapshot } from '../classroom/progress'
import { cleanComponent, pushChanges, readComponents } from '../collaboration/collabP2P'

const snap = (over: Partial<Snapshot> = {}): Snapshot =>
  ({ name: 'Adjoa Hélène', tp: 'tp-young', title: 'Fentes de Young', step: 2, total: 5, stepTitle: 'Mesurer', fails: 1, done: false, ...over })

describe('Code de résultat', () => {
  it('se relit à l\'identique, accents compris, au milieu d\'un message', () => {
    const text = `Bonjour monsieur, voici : ${encodeReceipt(snap())} merci\n${encodeReceipt(snap({ name: 'Koffi', done: true }))}`
    expect(decodeReceipts(text)).toEqual({ found: [snap(), snap({ name: 'Koffi', done: true })], broken: 0 })
  })
  it('signale un code coupé', () => {
    expect(decodeReceipts(encodeReceipt(snap()).slice(0, -12))).toEqual({ found: [], broken: 1 })
  })
  it('repère l\'étape où la classe bloque', () => {
    expect(stuckSteps([snap(), snap(), snap({ stepTitle: 'Prédire' }), snap({ done: true })])[0]).toMatchObject({ step: 'Mesurer', count: 2 })
  })
})

describe('Banc partagé', () => {
  const lens = { id: 'l', type: 'lens', x: 100, y: 220, params: { focalLength: 50 } }
  const slit = { id: 'f', type: 'slit2', x: 200, y: 220, params: { separation: 0.5 } }

  it('garde les réglages simultanés de deux élèves', () => {
    const [a, b] = [new Y.Doc(), new Y.Doc()]
    pushChanges(a.getMap('components'), [lens, slit])
    Y.applyUpdate(b, Y.encodeStateAsUpdate(a))
    pushChanges(a.getMap('components'), [{ ...lens, params: { focalLength: 80 } }, slit])
    pushChanges(b.getMap('components'), [lens, { ...slit, x: 250 }])
    Y.applyUpdate(b, Y.encodeStateAsUpdate(a)); Y.applyUpdate(a, Y.encodeStateAsUpdate(b))
    const seen = readComponents(a.getMap('components'))
    expect(seen).toEqual(readComponents(b.getMap('components')))
    expect(seen).toEqual([{ ...lens, params: { focalLength: 80 } }, { ...slit, x: 250 }])
  })
  it('écarte un composant malformé', () => {
    expect(cleanComponent('x', { type: '<img>', x: 1, y: 1, params: {} })).toBeNull()
    expect(cleanComponent('x', { type: 'lens', x: 'a', y: 1, params: {} })).toBeNull()
    expect(cleanComponent('x', { type: 'lens', x: 1, y: 1, params: { a: { b: 1 }, f: 2 } })?.params).toEqual({ f: 2 })
  })
})
