#!/usr/bin/env node
// ─── Serveur de classe ───────────────────────────────────────────
// Lancé par l'enseignant : `npm run classe`. Il sert LuxLab aux
// téléphones du même réseau, garde l'avancement des TP et met en
// relation les élèves qui partagent un banc. Aucun accès à Internet.
//
// Données : prénom et avancement, dans un fichier local. Une classe
// inactive depuis 30 jours est effacée.

import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { WebSocketServer } from 'ws'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm',
}
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'   // sans I, L, O, 0, 1
const LIMITS = { body: 8192, classes: 200, students: 80, entries: 800, message: 64 * 1024, sockets: 200, topics: 10, pack: 40000, packs: 300 }
const MONTH = 30 * 24 * 3600 * 1000

const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const count = (v, max) => (Number.isInteger(v) && v >= 0 && v <= max ? v : null)

// ─── Catalogue de l'école ────────────────────────────────────────
// TP et montages déposés par les enseignants. Le serveur les garde et les
// rend tels quels ; LuxLab les relit en entier avant de les utiliser
// (src/catalog/pack.ts). Lire est libre, déposer demande la clé.
function openCatalogue(file) {
  const saved = file && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null
  const pick = (n) => Array.from({ length: n }, () => LETTERS[randomInt(LETTERS.length)]).join('')
  const items = new Map(saved?.items ?? [])
  const key = saved?.key ?? `${pick(4)}-${pick(4)}`
  const save = () => {
    if (!file) return
    fs.writeFileSync(`${file}.tmp`, JSON.stringify({ key, items: [...items] }), { mode: 0o600 })
    fs.renameSync(`${file}.tmp`, file)
  }
  if (!saved) save()
  const summary = ({ pack, at }) => ({ id: pack.id, kind: pack.luxlab, title: text(pack.title, 80), author: text(pack.author, 60), level: text(pack.level, 60), at })
  return {
    key,
    get: (id) => items.get(id)?.pack,
    list: () => [...items.values()].map(summary).sort((a, b) => b.at - a.at),
    isFull: (id) => !items.has(id) && items.size >= LIMITS.packs,
    put: (pack) => { items.set(pack.id, { pack, at: Date.now() }); save() },
    remove: (id) => { const had = items.delete(id); if (had) save(); return had },
  }
}
const isPack = (p) => p !== null && typeof p === 'object' && ['tp', 'montage'].includes(p.luxlab) && p.version === 1
  && /^[a-z0-9][a-z0-9-]{0,59}$/.test(p.id) && text(p.title, 80) !== '' && Array.isArray(p.components)

const sameText = (a, b) => {
  const [x, y] = [Buffer.from(String(a ?? '')), Buffer.from(b)]
  return x.length === y.length && timingSafeEqual(x, y)
}

export function createClassServer({ dist = path.join(root, 'dist'), dataFile = null, catalogueFile = null } = {}) {
  const catalogue = openCatalogue(catalogueFile)
  const classes = new Map()
  if (dataFile && fs.existsSync(dataFile)) {
    for (const [code, c] of JSON.parse(fs.readFileSync(dataFile, 'utf8'))) {
      if (Date.now() - c.at < MONTH) classes.set(code, { ...c, entries: new Map(c.entries) })
    }
  }
  let pending = null
  const flush = () => {
    if (!dataFile) return
    clearTimeout(pending); pending = null
    const rows = [...classes].map(([code, c]) => [code, { ...c, entries: [...c.entries] }])
    fs.writeFileSync(`${dataFile}.tmp`, JSON.stringify(rows), { mode: 0o600 })
    fs.renameSync(`${dataFile}.tmp`, dataFile)
  }
  const save = () => { if (dataFile) pending ??= setTimeout(flush, 1000) }

  const reply = (res, status, body) => {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    res.end(JSON.stringify(body))
  }
  const readJson = (req, limit = LIMITS.body) => new Promise((resolve, reject) => {
    let size = 0
    const parts = []
    req.on('data', (d) => {
      size += d.length
      if (size > limit) { reject(new Error('trop long')); req.destroy() } else parts.push(d)
    })
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(parts).toString() || '{}')) } catch (e) { reject(e) } })
    req.on('error', reject)
  })
  const isTeacher = (req, c) => sameText(req.headers['x-cle-enseignant'], c.key)

  async function handleCatalogue(req, res, id) {
    if (req.method === 'GET') {
      if (!id) return reply(res, 200, { items: catalogue.list() })
      const pack = catalogue.get(id)
      return pack ? reply(res, 200, pack) : reply(res, 404, { error: 'Ce document n\'est plus au catalogue.' })
    }
    if (!sameText(req.headers['x-cle-ecole'], catalogue.key)) return reply(res, 403, { error: 'Clé de l\'école incorrecte. Elle s\'affiche au démarrage du serveur.' })
    if (req.method === 'DELETE' && id) return catalogue.remove(id) ? reply(res, 200, {}) : reply(res, 404, { error: 'Ce document n\'est plus au catalogue.' })
    if (req.method === 'POST' && !id) {
      const pack = await readJson(req, LIMITS.pack)
      if (!isPack(pack)) return reply(res, 400, { error: 'Ce fichier n\'est ni un TP ni un montage LuxLab.' })
      if (catalogue.isFull(pack.id)) return reply(res, 429, { error: 'Le catalogue est plein.' })
      catalogue.put(pack)
      return reply(res, 201, { id: pack.id })
    }
    return reply(res, 405, { error: 'Action inconnue.' })
  }

  async function handleApi(req, res, url) {
    if (url.pathname === '/api/ping') return reply(res, 200, { luxlab: true })
    const shelf = url.pathname.match(/^\/api\/catalogue(?:\/([a-z0-9][a-z0-9-]{0,59}))?$/)
    if (shelf) return handleCatalogue(req, res, shelf[1])
    if (url.pathname === '/api/classes' && req.method === 'POST') {
      if (classes.size >= LIMITS.classes) return reply(res, 429, { error: 'Trop de classes ouvertes sur ce serveur.' })
      const { label } = await readJson(req)
      let code
      do code = Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join(''); while (classes.has(code))
      const c = { key: randomBytes(18).toString('hex'), label: text(label, 40) || 'Ma classe', at: Date.now(), entries: new Map() }
      classes.set(code, c); save()
      return reply(res, 201, { code, key: c.key, label: c.label })
    }
    const [, code, action, student] = url.pathname.match(/^\/api\/classes\/([A-Z0-9]{5})(?:\/(progress))?(?:\/([a-f0-9]{24}))?$/) ?? []
    const c = classes.get(code)
    if (!c) return reply(res, 404, { error: 'Aucune classe avec ce code.' })

    if (!action && req.method === 'GET') {
      if (!req.headers['x-cle-enseignant']) return reply(res, 200, { label: c.label })
      if (!isTeacher(req, c)) return reply(res, 403, { error: 'Clé enseignant incorrecte.' })
      return reply(res, 200, { label: c.label, entries: [...c.entries.values()] })
    }
    if (!action && req.method === 'DELETE') {
      if (!isTeacher(req, c)) return reply(res, 403, { error: 'Clé enseignant incorrecte.' })
      classes.delete(code); save()
      return reply(res, 200, {})
    }
    if (action && student && req.method === 'DELETE') {
      if (!isTeacher(req, c)) return reply(res, 403, { error: 'Clé enseignant incorrecte.' })
      for (const [k, e] of c.entries) if (e.student === student) c.entries.delete(k)
      save()
      return reply(res, 200, {})
    }
    if (action && !student && req.method === 'POST') {
      const b = await readJson(req)
      const entry = {
        student: /^[a-f0-9]{24}$/.test(b.student) ? b.student : null,
        name: text(b.name, 40) || 'Sans nom', tp: text(b.tp, 60), title: text(b.title, 80),
        step: count(b.step, 50), total: count(b.total, 50), stepTitle: text(b.stepTitle, 60),
        fails: count(b.fails, 9999) ?? 0, done: b.done === true, at: Date.now(),
      }
      if (!entry.student || !entry.tp || entry.step === null || !entry.total) return reply(res, 400, { error: 'Avancement illisible.' })
      const key = `${entry.student}|${entry.tp}`
      const known = new Set([...c.entries.values()].map((e) => e.student))
      if (!c.entries.has(key) && (c.entries.size >= LIMITS.entries || (!known.has(entry.student) && known.size >= LIMITS.students))) {
        return reply(res, 429, { error: 'Cette classe est complète.' })
      }
      // Un TP terminé le reste, même si l'élève le recommence.
      if (!c.entries.get(key)?.done || entry.done) c.entries.set(key, entry)
      c.at = Date.now(); save()
      return reply(res, 200, {})
    }
    return reply(res, 405, { error: 'Action inconnue.' })
  }

  function serveFile(req, res, url) {
    let file = path.join(dist, path.normalize(decodeURIComponent(url.pathname)))
    if (file !== dist && !file.startsWith(dist + path.sep)) { res.writeHead(403); return res.end() }
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, 'index.html')
    if (!fs.existsSync(file)) { res.writeHead(503); return res.end('LuxLab n\'est pas construit : lancez npm run build.') }
    const fixed = file.includes(`${path.sep}assets${path.sep}`)
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream',
      'Cache-Control': fixed ? 'public, max-age=31536000, immutable' : 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    })
    if (req.method === 'HEAD') return res.end()
    fs.createReadStream(file).pipe(res)
  }

  const server = http.createServer((req, res) => {
    let url
    try { url = new URL(req.url, 'http://luxlab'); decodeURIComponent(url.pathname) } catch { res.writeHead(400); return res.end() }
    if (url.pathname.startsWith('/api/')) {
      handleApi(req, res, url).catch(() => { if (!res.headersSent) reply(res, 400, { error: 'Demande illisible.' }) })
    } else serveFile(req, res, url)
  })

  // Mise en relation des navigateurs (protocole de y-webrtc).
  const wss = new WebSocketServer({ noServer: true, maxPayload: LIMITS.message })
  const topics = new Map()
  server.on('upgrade', (req, socket, head) => {
    let host = null
    try { host = new URL(req.headers.origin ?? '').host } catch { /* origine absente */ }
    if (req.url !== '/signaling' || host !== req.headers.host || wss.clients.size >= LIMITS.sockets) return socket.destroy()
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws))
  })
  wss.on('connection', (ws) => {
    const mine = new Set()
    const leave = (t) => { mine.delete(t); const s = topics.get(t); s?.delete(ws); if (s?.size === 0) topics.delete(t) }
    ws.alive = true
    ws.on('pong', () => { ws.alive = true })
    ws.on('error', () => ws.terminate())
    ws.on('close', () => [...mine].forEach(leave))
    ws.on('message', (data) => {
      let m
      try { m = JSON.parse(data) } catch { return }
      const names = Array.isArray(m?.topics) ? m.topics.filter((t) => typeof t === 'string' && t.length < 80) : []
      if (m?.type === 'subscribe') {
        for (const t of names) {
          if (mine.size >= LIMITS.topics) break
          if (!topics.has(t)) topics.set(t, new Set())
          topics.get(t).add(ws); mine.add(t)
        }
      } else if (m?.type === 'unsubscribe') names.forEach(leave)
      else if (m?.type === 'publish' && mine.has(m.topic)) {
        const peers = topics.get(m.topic)
        const out = JSON.stringify({ ...m, clients: peers.size })
        for (const p of peers) if (p.readyState === p.OPEN) p.send(out)
      } else if (m?.type === 'ping') ws.send('{"type":"pong"}')
    })
  })
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue } ws.alive = false; ws.ping() }
  }, 30000)
  server.on('close', () => clearInterval(heartbeat))
  server.catalogueKey = catalogue.key
  // Un banc partagé garde sa connexion ouverte : sans la couper, l'arrêt attendrait sans fin.
  server.stop = () => new Promise((done) => {
    if (pending) flush()
    wss.clients.forEach((w) => w.terminate())
    server.close(done)
    server.closeAllConnections()
  })
  return server
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const port = Number(process.env.PORT) || 8080
  const dataFile = process.env.LUXLAB_DONNEES || path.join(root, 'classes.local.json')
  const server = createClassServer({ dataFile, catalogueFile: process.env.LUXLAB_CATALOGUE || path.join(path.dirname(dataFile), 'catalogue.local.json') })
  server.on('error', (e) => {
    console.error(e.code === 'EADDRINUSE' ? `Le port ${port} est déjà pris. Essayez : PORT=8081 npm run classe` : e.message)
    process.exit(1)
  })
  server.listen(port, () => {
    const addresses = Object.entries(os.networkInterfaces())
      .filter(([name]) => !/^(docker|br-|veth|virbr|vmnet|vEthernet|VirtualBox)/i.test(name))
      .flatMap(([, list]) => list).filter((i) => i.family === 'IPv4' && !i.internal)
    console.log('\nLuxLab est prêt.\n')
    console.log(`  Sur cet ordinateur : http://localhost:${port}`)
    for (const a of addresses) console.log(`  Pour les élèves    : http://${a.address}:${port}`)
    console.log(`\n  Clé de l'école     : ${server.catalogueKey}   (pour déposer un TP au catalogue)`)
    console.log('\nLes téléphones doivent être sur le même Wi-Fi. Ctrl+C pour arrêter.\n')
  })
  for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => server.stop().then(() => process.exit(0)))
}
