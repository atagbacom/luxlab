const CACHE_NAME = 'luxlab-v' + Date.now()  // version unique à chaque build
const STATIC = ['/', '/index.html']

// À l'installation : mettre en cache les essentiels
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE_NAME)
      .then(c => c.addAll(STATIC))
      .then(() => self.skipWaiting())  // forcer l'activation immédiate
  )
})

// À l'activation : supprimer les anciens caches
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(k => k !== CACHE_NAME)
          .map(k => {
            console.log('[SW] Suppression ancien cache:', k)
            return caches.delete(k)
          })
      ))
      .then(() => self.clients.claim())  // prendre le contrôle immédiatement
  )
})

// Fetch : network-first (vérifie le réseau, cache en fallback)
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return

  // Toujours aller chercher la dernière version du réseau
  e.respondWith(
    fetch(e.request)
      .then(response => {
        if (!response || response.status !== 200 || response.type === 'opaque') {
          return response
        }
        // Mettre en cache la nouvelle version
        const clone = response.clone()
        caches.open(CACHE_NAME).then(c => c.put(e.request, clone))
        return response
      })
      .catch(() => {
        // Réseau indisponible → fallback cache
        return caches.match(e.request)
          .then(cached => cached || caches.match('/index.html'))
      })
  )
})

// Écouter les messages pour forcer le rechargement
self.addEventListener('message', e => {
  if (e.data?.type === 'SKIP_WAITING') {
    self.skipWaiting()
  }
})