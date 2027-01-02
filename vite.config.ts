import { createHash } from 'node:crypto'
import { readdirSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

const ONLINE_ONLY = ['_headers', 'robots.txt', 'sitemap.xml', 'partage.png']

// Écrit sw.js à la fin du build avec la liste exacte des fichiers : dès la
// première visite, tout est gardé pour l'usage sans connexion.
function offline(): Plugin {
  return {
    name: 'luxlab-offline',
    apply: 'build',
    generateBundle(_options, bundle) {
      const files = ['/', ...Object.keys(bundle).filter((f) => f !== 'index.html').map((f) => `/${f}`),
        // Utiles à l'hébergeur et aux moteurs de recherche, pas hors connexion.
        ...readdirSync('public').filter((f) => !ONLINE_ONLY.includes(f) && !f.startsWith('google')).map((f) => `/${f}`)]
      const html = bundle['index.html']
      const version = createHash('sha256')
        .update(files.join('\n') + (html?.type === 'asset' ? String(html.source) : '')).digest('hex').slice(0, 12)
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: serviceWorker(version, files) })
    },
  }
}

const serviceWorker = (version: string, files: string[]) => `const CACHE = 'luxlab-${version}'
const FILES = ${JSON.stringify(files)}

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('luxlab-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()))
})
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return
  if (e.request.mode === 'navigate') {
    // La page vient du réseau s'il répond vite, sinon de la copie locale.
    const cached = () => caches.match('/')
    e.respondWith(Promise.race([
      fetch(e.request).then((r) => (r.ok ? r : cached().then((c) => c || r))),
      new Promise((ok) => setTimeout(ok, 3000)).then(cached).then((c) => c || fetch(e.request)),
    ]).catch(cached))
    return
  }
  e.respondWith(caches.match(e.request).then((c) => c || fetch(e.request)))
})
`

// `node bin/classe.js` à côté de `npm run dev` : la classe marche aussi en dev.
const classe = 'http://localhost:8080'

export default defineConfig({
  plugins: [react(), offline()],
  server: { proxy: { '/api': { target: classe }, '/signaling': { target: classe, ws: true } } },
})
