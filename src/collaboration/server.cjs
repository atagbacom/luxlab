// server.cjs — CommonJS pour compatibilité avec "type":"module"
const http = require('http')
const WebSocket = require('ws')

const port = parseInt(
  process.argv.find(a => a.startsWith('--port='))?.split('=')[1] ||
  process.env.PORT ||
  '4444'
)

// Stockage des docs Yjs par salle (bytes bruts)
const rooms = new Map()

const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type':'application/json' })
    res.end(JSON.stringify({ status:'ok', rooms:rooms.size }))
    return
  }
  res.writeHead(200)
  res.end(`LuxLab Collab Server — port ${port}`)
})

const wss = new WebSocket.Server({ server })

wss.on('connection', (ws, req) => {
  const roomId = decodeURIComponent(req.url?.slice(1) || 'default')

  if (!rooms.has(roomId)) rooms.set(roomId, new Set())
  const clients = rooms.get(roomId)
  clients.add(ws)

  // Envoyer l'état du doc aux nouveaux arrivants
  // (y-websocket gère le protocole de sync)

  ws.on('message', (msg, isBinary) => {
    // Broadcast à tous les autres clients de la même salle
    clients.forEach(client => {
      if (client !== ws && client.readyState === WebSocket.OPEN) {
        client.send(msg, { binary: isBinary })
      }
    })
  })

  ws.on('close', () => {
    clients.delete(ws)
    if (clients.size === 0) {
      setTimeout(() => {
        if (rooms.get(roomId)?.size === 0) rooms.delete(roomId)
      }, 10000)
    }
  })

  ws.on('error', () => clients.delete(ws))
})

server.listen(port, '0.0.0.0', () => {
  // Trouver l'IP locale
  const { networkInterfaces } = require('os')
  const nets = networkInterfaces()
  let localIP = 'localhost'
  for (const ifaces of Object.values(nets)) {
    for (const iface of ifaces) {
      if (iface.family === 'IPv4' && !iface.internal) {
        localIP = iface.address
        break
      }
    }
  }

  console.log(`\n🔗 LuxLab Collab Server`)
  console.log(`   Local   : ws://localhost:${port}`)
  console.log(`   Réseau  : ws://${localIP}:${port}`)
  console.log(`   Ctrl+C pour arrêter\n`)
})

process.on('SIGINT', () => { console.log('\nServeur arrêté.'); process.exit(0) })