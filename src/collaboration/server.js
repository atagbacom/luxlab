#!/usr/bin/env node
/**
 * src/collaboration/server.js
 *
 * Serveur de signaling LAN pour la collaboration LuxLab
 * Basé sur y-websocket
 *
 * Usage :
 *   node src/collaboration/server.js
 *   node src/collaboration/server.js --port 1234
 *   PORT=1234 node src/collaboration/server.js
 *
 * Ou via npx (sans installation) :
 *   npx y-websocket-server --port 1234
 *
 * L'URL à renseigner dans LuxLab Settings → Collaboration :
 *   ws://IP_DE_VOTRE_MACHINE:1234
 *   (remplacer IP_DE_VOTRE_MACHINE par l'IP locale, ex: 192.168.1.42)
 *
 * Trouver son IP locale :
 *   Linux/Mac : ip addr show | grep "inet " | grep -v 127
 *   Windows   : ipconfig | findstr "IPv4"
 */

const http      = require('http')
const WebSocket = require('ws')
const Y         = require('yjs')
const syncProtocol = require('y-protocols/sync')
const awarenessProtocol = require('y-protocols/awareness')
const encoding  = require('lib0/encoding')
const decoding  = require('lib0/decoding')
const map       = require('lib0/map')

const port = parseInt(process.argv.find(a => a.startsWith('--port='))?.split('=')[1]
  || process.argv[process.argv.indexOf('--port') + 1]
  || process.env.PORT
  || '1234'
)

// ── Stockage des documents Yjs par salle ────────────────────────

const docs = new Map()

function getDoc(roomName) {
  return map.setIfUndefined(docs, roomName, () => {
    const doc      = new Y.Doc()
    const clients  = new Set()
    let gcFilter   = null

    doc.on('update', (update, origin) => {
      // Propager la mise à jour à tous les clients sauf l'origine
      clients.forEach(ws => {
        if (ws !== origin && ws.readyState === WebSocket.OPEN) {
          ws.send(update, { binary:true })
        }
      })
    })

    return { doc, clients }
  })
}

// ── Serveur HTTP + WebSocket ─────────────────────────────────────

const server = http.createServer((req, res) => {
  // Endpoint de santé
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type':'application/json' })
    res.end(JSON.stringify({
      status:  'ok',
      rooms:   docs.size,
      clients: [...docs.values()].reduce((n, d) => n + d.clients.size, 0),
      version: '1.0.0',
    }))
    return
  }

  // Page d'info
  res.writeHead(200, { 'Content-Type':'text/plain' })
  res.end(`LuxLab Collaboration Server\nPort: ${port}\nRooms: ${docs.size}`)
})

const wss = new WebSocket.Server({ server })

wss.on('connection', (ws, req) => {
  // Extraire le nom de la salle depuis l'URL
  // ws://localhost:1234/ma-salle-tp → roomName = "ma-salle-tp"
  const roomName = req.url?.slice(1) || 'default'
  const { doc, clients } = getDoc(roomName)

  clients.add(ws)
  console.log(`[+] Connexion : salle="${roomName}" | total=${clients.size}`)

  // Envoyer l'état actuel du document au nouveau client
  const encoder = encoding.createEncoder()
  encoding.writeVarUint(encoder, 0) // messageSync
  syncProtocol.writeSyncStep1(encoder, doc)
  ws.send(encoding.toUint8Array(encoder), { binary:true })

  ws.on('message', (message) => {
    try {
      const decoder = decoding.createDecoder(new Uint8Array(message))
      const msgType = decoding.readVarUint(decoder)

      if (msgType === 0) {
        // messageSync
        const encoder = encoding.createEncoder()
        encoding.writeVarUint(encoder, 0)
        const syncMsgType = syncProtocol.readSyncMessage(decoder, encoder, doc, ws)
        if (encoding.length(encoder) > 1) {
          ws.send(encoding.toUint8Array(encoder), { binary:true })
        }
      } else if (msgType === 1) {
        // messageAwareness
        awarenessProtocol.applyAwarenessUpdate(
          doc.awareness || createAwareness(doc, clients, ws),
          decoding.readVarUint8Array(decoder),
          ws
        )
      }
    } catch (err) {
      console.warn('[server] Erreur message:', err.message)
    }
  })

  ws.on('close', () => {
    clients.delete(ws)
    console.log(`[-] Déconnexion : salle="${roomName}" | total=${clients.size}`)
    // Nettoyer la salle vide après 30s
    if (clients.size === 0) {
      setTimeout(() => {
        if (clients.size === 0) {
          docs.delete(roomName)
          console.log(`[~] Salle supprimée : "${roomName}"`)
        }
      }, 30000)
    }
  })

  ws.on('error', (err) => {
    console.warn('[server] Erreur WS:', err.message)
    clients.delete(ws)
  })
})

function createAwareness(doc, clients, ws) {
  const awareness = new awarenessProtocol.Awareness(doc)
  awareness.on('update', ({ added, updated, removed }) => {
    const changedClients = [...added, ...updated, ...removed]
    const encoder = encoding.createEncoder()
    encoding.writeVarUint(encoder, 1) // messageAwareness
    encoding.writeVarUint8Array(
      encoder,
      awarenessProtocol.encodeAwarenessUpdate(awareness, changedClients)
    )
    const msg = encoding.toUint8Array(encoder)
    clients.forEach(c => {
      if (c !== ws && c.readyState === WebSocket.OPEN) {
        c.send(msg, { binary:true })
      }
    })
  })
  return awareness
}

server.listen(port, '0.0.0.0', () => {
  console.log('')
  console.log('🔗 LuxLab Collaboration Server démarré')
  console.log(`   Port    : ${port}`)
  console.log(`   Santé   : http://localhost:${port}/health`)
  console.log('')
  console.log('   Dans LuxLab → Settings → Collaboration :')
  console.log(`   Renseigner : ws://VOTRE_IP:${port}`)
  console.log('')
  console.log('   Trouver votre IP locale :')
  console.log('   Linux/Mac : hostname -I | cut -d" " -f1')
  console.log('   Windows   : ipconfig | findstr "IPv4"')
  console.log('')
  console.log('   Ctrl+C pour arrêter')
  console.log('')
})

process.on('SIGINT', () => {
  console.log('\nServeur arrêté.')
  process.exit(0)
})