import { describe, expect, it } from 'vitest'
import old from './fixtures/ancien.lux?raw'
import { fileName, makeCollection, MAX_ITEMS, readLux, type Reading } from '../catalog/luxFile'
import { MONTAGES } from '../catalog/montages'
import type { MontagePack, Pack } from '../catalog/pack'
import { TP_PACKS } from '../catalog/tp'
// @ts-expect-error — module JS historique
import { serializeLux } from '../core/formats/lux.js'

const { check: _check, ...first } = MONTAGES[0]
const montage: MontagePack = { luxlab: 'montage', version: 1, author: 'Test', ...first }
const read = (v: unknown, known: Pack[] = []) => readLux(JSON.stringify(v), known)
const states = (r: Reading) => (r.kind === 'packs' ? r.rows.map((x) => x.state) : r)

describe('Banc .lux', () => {
  it('ouvre un fichier écrit par l\'ancienne version', async () => {
    expect(await readLux(old, [])).toMatchObject({
      kind: 'bench', title: 'Ma lentille', dropped: 0, altered: false, zoom: 0.8, pan: { x: 10, y: 5 }, fidelity: 'precise',
      components: [{ type: 'source', x: 80 }, { type: 'lens', params: { focalLength: 100 } }, { type: 'screen' }],
    })
  })
  it('relit ce que LuxLab enregistre', async () => {
    const components = [{ id: 'a', type: 'lens', x: 10, y: 20, params: { focalLength: 50 } }]
    expect(await read(await serializeLux({ components, zoom: 1, pan: { x: 0, y: 0 } }, { title: 'T' }))).toMatchObject({ kind: 'bench', components, altered: false })
  })
  it('signale un fichier modifié à la main', async () =>
    expect(await readLux(old.replace('"focalLength": 100', '"focalLength": 120'), [])).toMatchObject({ kind: 'bench', altered: true }))
  it('laisse de côté les composants illisibles', async () =>
    expect(await read({ luxlab: '1.0', meta: {}, components: [{ id: 'a', type: 'lens', x: 1, y: 1, params: {} }, { id: 'b', type: '<b>', x: 1, y: 1, params: {} }, null] }))
      .toMatchObject({ kind: 'bench', dropped: 2 }))
})

describe('TP, montages et collections', () => {
  it('reconnaît un TP et un montage seuls', async () => {
    expect(states(await read(TP_PACKS[0]))).toEqual(['new'])
    expect(states(await read(montage))).toEqual(['new'])
  })
  it('fait l\'aller-retour d\'une collection complète', async () => {
    const r = await read(makeCollection('Tout', [...TP_PACKS, montage]))
    expect(r).toMatchObject({ kind: 'packs', title: 'Tout' })
    expect(states(r)).toEqual(Array(TP_PACKS.length + 1).fill('new'))
  })
  it('distingue ce qu\'on a déjà de ce qui remplacerait', async () => {
    const r = await read(makeCollection('C', [montage, TP_PACKS[0]]), [{ ...montage, title: 'Mon autre version' }, TP_PACKS[0]])
    expect(states(r)).toEqual(['replaces', 'same'])
  })
  it('garde les bons documents quand un autre est mauvais ou en double', async () =>
    expect(states(await read({ luxlab: 'collection', version: 1, title: 'C', items: [montage, { luxlab: 'tp', title: 'X' }, montage, 3] })))
      .toEqual(['new', 'refused', 'refused', 'refused']))
})

it('relit une sauvegarde de plusieurs centaines de documents', async () => {
  const quick = TP_PACKS.slice(0, 6)
  const many = Array.from({ length: 400 }, (_, i) => ({ ...quick[i % quick.length], id: `doc-${i}` }))
  expect(states(await read(makeCollection('Sauvegarde', many)))).toEqual(Array(400).fill('new'))
})

describe('Fichiers refusés', () => {
  it.each([
    ['texte', 'bonjour', /abîmé/], ['archive', 'PK\u0003\u0004', /luxpkg/], ['autre JSON', '{"a":1}', /pas un fichier LuxLab/], ['null', 'null', /pas un fichier/],
    ['version future', '{"luxlab":"2.0","components":[]}', /plus récente/], ['collection future', '{"luxlab":"collection","version":2,"items":[1]}', /plus récente/],
    ['collection vide', '{"luxlab":"collection","version":1}', /vide/], ['banc vide', '{"luxlab":"1.0","components":[]}', /vide/],
    ['trop de documents', JSON.stringify({ luxlab: 'collection', version: 1, items: Array(MAX_ITEMS + 1).fill(1) }), /trop grande/],
  ])('%s', async (_n, text, why) => expect(await readLux(text, [])).toMatchObject({ kind: 'error', message: expect.stringMatching(why) }))
})

it('donne un nom de fichier sûr', () => {
  expect(fileName('Optique : Terminale / été')).toBe('Optique_Terminale_été.lux')
  expect(fileName('///')).toBe('document.lux')
})
