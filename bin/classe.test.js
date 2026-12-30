// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { WebSocket } from 'ws'
import { createClassServer } from './classe.js'

const snap = { name: 'Adjoa Hélène', tp: 'tp-young', title: 'Fentes de Young', step: 2, total: 5, stepTitle: 'Mesurer', fails: 1, done: false }

describe('Serveur de classe', () => {
  let server, base, code, key
  const student = 'a'.repeat(24)
  const call = (path, method = 'GET', body, headers = {}) =>
    fetch(base + path, { method, headers, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) })
  const teacher = () => ({ 'x-cle-enseignant': key })

  beforeAll(async () => {
    server = createClassServer({ dist: `${process.cwd()}/public` })
    await new Promise((ok) => { server.listen(0, '127.0.0.1', ok) })
    base = `http://127.0.0.1:${server.address().port}`
    ;({ code, key } = await (await call('/api/classes', 'POST', { label: 'Terminale D' })).json())
  })
  afterAll(() => server.stop())

  it('donne le nom de la classe à l\'élève, jamais la liste', async () => {
    expect(await (await call(`/api/classes/${code}`)).json()).toEqual({ label: 'Terminale D' })
  })
  it('refuse une mauvaise clé enseignant', async () => {
    expect((await call(`/api/classes/${code}`, 'GET', undefined, { 'x-cle-enseignant': 'x' })).status).toBe(403)
    expect((await call(`/api/classes/${code}`, 'DELETE')).status).toBe(403)
  })
  it('enregistre l\'avancement, et un TP terminé le reste', async () => {
    await call(`/api/classes/${code}/progress`, 'POST', { student, ...snap, step: 5, done: true })
    await call(`/api/classes/${code}/progress`, 'POST', { student, ...snap, step: 0 })
    const { entries } = await (await call(`/api/classes/${code}`, 'GET', undefined, teacher())).json()
    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatchObject({ name: 'Adjoa Hélène', done: true, step: 5 })
  })
  it('refuse les données illisibles ou trop longues', async () => {
    expect((await call(`/api/classes/${code}/progress`, 'POST', { student: 'x' })).status).toBe(400)
    expect((await call(`/api/classes/${code}/progress`, 'POST', '{')).status).toBe(400)
    await expect(call(`/api/classes/${code}/progress`, 'POST', 'x'.repeat(20000)).then((r) => { if (r.status >= 400) throw new Error('refusé') })).rejects.toThrow()
  })
  it('isole les classes', async () => {
    const other = await (await call('/api/classes', 'POST', { label: 'Autre' })).json()
    expect((await call(`/api/classes/${other.code}`, 'GET', undefined, teacher())).status).toBe(403)
  })
  it('laisse l\'enseignant retirer un élève', async () => {
    expect((await call(`/api/classes/${code}/progress/${student}`, 'DELETE')).status).toBe(403)
    await call(`/api/classes/${code}/progress/${student}`, 'DELETE', undefined, teacher())
    expect((await (await call(`/api/classes/${code}`, 'GET', undefined, teacher())).json()).entries).toEqual([])
  })
  it('garde les TP des enseignants, avec la clé de l\'école seulement', async () => {
    const pack = { luxlab: 'tp', version: 1, id: 'mon-tp', title: 'Mon TP', author: 'Mme Dossou', components: [{ id: 'a' }] }
    const cle = { 'x-cle-ecole': server.catalogueKey }
    expect((await call('/api/catalogue', 'POST', pack)).status).toBe(403)
    expect((await call('/api/catalogue', 'POST', pack, { 'x-cle-ecole': 'AAAA-AAAA' })).status).toBe(403)
    expect((await call('/api/catalogue', 'POST', { ...pack, id: '../etc' }, cle)).status).toBe(400)
    expect((await call('/api/catalogue', 'POST', pack, cle)).status).toBe(201)
    expect((await (await call('/api/catalogue')).json()).items).toMatchObject([{ id: 'mon-tp', kind: 'tp', author: 'Mme Dossou' }])
    expect(await (await call('/api/catalogue/mon-tp')).json()).toEqual(pack)
    expect((await call('/api/catalogue/mon-tp', 'DELETE')).status).toBe(403)
    expect((await call('/api/catalogue/mon-tp', 'DELETE', undefined, cle)).status).toBe(200)
    expect((await call('/api/catalogue/mon-tp')).status).toBe(404)
  })
  it('ne sert aucun fichier hors du dossier public', async () => {
    const { request } = await import('node:http')
    const body = await new Promise((ok) => {
      const url = new URL(base)
      request({ host: url.hostname, port: url.port, path: '/..%2fpackage.json' }, (r) => {
        let s = ''; r.on('data', (d) => { s += d }); r.on('end', () => ok(s))
      }).end()
    })
    expect(body).not.toContain('"dependencies"')
  })
  it('refuse une connexion venue d\'un autre site', async () => {
    const ws = new WebSocket(`${base.replace('http', 'ws')}/signaling`, { origin: 'https://exemple.com' })
    await expect(new Promise((ok, ko) => { ws.on('open', ok); ws.on('error', ko) })).rejects.toThrow()
  })
  it('s\'arrête même si un banc partagé est encore ouvert', async () => {
    const other = createClassServer({ dist: `${process.cwd()}/public` })
    await new Promise((ok) => { other.listen(0, '127.0.0.1', ok) })
    const ws = new WebSocket(`ws://127.0.0.1:${other.address().port}/signaling`, { origin: `http://127.0.0.1:${other.address().port}` })
    await new Promise((ok) => ws.once('open', ok))
    const closed = new Promise((ok) => ws.once('close', ok))
    await other.stop()
    await closed
  })
})
