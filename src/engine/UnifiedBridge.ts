// ─── UnifiedBridge.ts ────────────────────────────────────────────
// Interface unique entre React et le moteur WASM.
// FIX v1 : le bug _RESULT vs RESULT faisait timeouter toutes les Promises.
// FIX v2 : isReady est maintenant fiable — on attend le vrai signal WASM.

type EventCallback = (data: unknown) => void

interface BridgeEvents {
    ready: EventCallback[]
    error: EventCallback[]
    status: EventCallback[]
}

type BridgeStatus = 'loading' | 'ready' | 'fallback' | 'error'

class UnifiedBridge {
    #worker: Worker | null = null
    #pending: Map<string, { resolve: (v: unknown) => void; reject: (e: Error) => void }> = new Map()
    #events: BridgeEvents = { ready: [], error: [], status: [] }
    #ready = false
    #initDone = false
    #status: BridgeStatus = 'loading'
    #version = '0.0.0'

    // ── Initialisation (appelée une seule fois au démarrage) ──────
    init() {
        if (this.#initDone) return
        this.#initDone = true

        try {
            this.#worker = new Worker(
                new URL('../workers/simulation.worker.ts', import.meta.url),
                { type: 'module' }
            )
            this.#worker.onmessage = (e) => this.#handleMessage(e.data)
            this.#worker.onerror = (e) => {
                console.error('[Bridge] Worker error:', e.message)
                this.#status = 'fallback'
                this.#emit('status', { status: 'fallback', version: '0.0.0' })
            }
        } catch {
            console.warn('[Bridge] Worker non disponible — mode fallback')
            this.#status = 'fallback'
            this.#emit('status', { status: 'fallback', version: '0.0.0' })
        }
    }

    // ── Réception des messages du worker ─────────────────────────
    #handleMessage(data: Record<string, unknown>) {
        const { type, id, payload, error, version } = data

        if (type === 'READY') {
            this.#ready = true
            this.#status = 'ready'
            this.#version = (version as string) ?? '0.4.0'
            this.#emit('ready', { version: this.#version })
            return
        }

        if (type === 'STATUS') {
            const p = payload as { status?: BridgeStatus; version?: string } | undefined
            if (p?.status) this.#status = p.status
            if (p?.version) this.#version = p.version
            this.#emit('status', payload)
            return
        }

        // FIX v1 : le worker postait 'YOUNG_RESULT', 'GEO_RESULT', etc.
        // Maintenant tout est unifié sous 'RESULT' avec un id.
        if (type === 'RESULT') {
            const pending = this.#pending.get(id as string)
            if (pending) {
                this.#pending.delete(id as string)
                if (error) {
                    pending.reject(new Error(error as string))
                } else {
                    pending.resolve(payload)
                }
            }
            return
        }

        if (type === 'ERROR') {
            const pending = this.#pending.get(id as string)
            if (pending) {
                this.#pending.delete(id as string)
                pending.reject(new Error((error as string) ?? 'Unknown error'))
            }
            this.#emit('error', { error, code: data.code })
        }
    }

    // ── Envoi d'une commande au worker ────────────────────────────
    #send(command: string, payload: unknown, timeoutMs = 10_000): Promise<unknown> {
        return new Promise((resolve, reject) => {
            const id = `${command}-${Date.now()}-${Math.random().toString(36).slice(2)}`
            this.#pending.set(id, { resolve, reject })

            const timer = setTimeout(() => {
                if (this.#pending.has(id)) {
                    this.#pending.delete(id)
                    reject(new Error(`Timeout: ${command} après ${timeoutMs}ms`))
                }
            }, timeoutMs)

            // Nettoyer le timer quand la promise se résout
            const origResolve = resolve
            const origReject = reject
            this.#pending.set(id, {
                resolve: (v) => { clearTimeout(timer); origResolve(v) },
                reject: (e) => { clearTimeout(timer); origReject(e) },
            })

            this.#worker?.postMessage({ type: command, id, payload })
        })
    }

    // ── API publique ──────────────────────────────────────────────

    get isReady() { return this.#ready }

    // Exposées sur window.luxBridge pour la vérification post-déploiement
    // décrite dans le guide de déploiement (DevTools → Console).
    get status() { return this.#status }
    get version() { return this.#version }

    // Attendre que le WASM soit prêt (avec timeout)
    waitForReady(timeoutMs = 8_000): Promise<void> {
        if (this.#ready) return Promise.resolve()
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
                reject(new Error('WASM timeout — utilisation du fallback JS'))
            }, timeoutMs)
            const off = this.on('ready', () => {
                clearTimeout(timer)
                off()
                resolve()
            })
        })
    }

    // ── Simulation géométrique ────────────────────────────────────
    async runSimulation(
        components: unknown[],
        options: { numRays?: number; rayLength?: number; aberrations?: boolean } = {}
    ): Promise<unknown> {
        // Si WASM pas encore prêt, attendre jusqu'à 5s
        if (!this.#ready) {
            try {
                await this.waitForReady(5_000)
            } catch {
                console.warn('[Bridge] WASM non prêt — simulation ignorée')
                return { rays: [], intersections: [], images: [], durationMs: 0 }
            }
        }

        return this.#send('RUN_SIMULATION', {
            components,
            options: {
                numRays: options.numRays ?? 7,
                rayLength: options.rayLength ?? 1200,
                aberrations: options.aberrations ?? false,
            },
        })
    }

    // ── Young ─────────────────────────────────────────────────────
    async computeYoung(params: unknown): Promise<unknown> {
        if (!this.#ready) await this.waitForReady()
        return this.#send('COMPUTE_YOUNG', params)
    }

    // ── Malus ─────────────────────────────────────────────────────
    async computeMalus(params: unknown): Promise<unknown> {
        if (!this.#ready) await this.waitForReady()
        return this.#send('COMPUTE_MALUS', params)
    }

    // ── Nucléaire ─────────────────────────────────────────────────
    async computeDose(params: unknown): Promise<unknown> {
        if (!this.#ready) await this.waitForReady()
        return this.#send('COMPUTE_DOSE', params)
    }

    async computeAttenuation(params: unknown): Promise<unknown> {
        if (!this.#ready) await this.waitForReady()
        return this.#send('COMPUTE_ATTENUATION', params)
    }

    async computeDecay(params: unknown): Promise<unknown> {
        if (!this.#ready) await this.waitForReady()
        return this.#send('COMPUTE_DECAY', params)
    }

    // ── Bell ──────────────────────────────────────────────────────
    async computeBell(params: unknown): Promise<unknown> {
        if (!this.#ready) await this.waitForReady()
        return this.#send('COMPUTE_BELL', params)
    }

    // ── FDTD ──────────────────────────────────────────────────────
    async runFDTD(params: unknown): Promise<unknown> {
        if (!this.#ready) await this.waitForReady()
        return this.#send('RUN_FDTD', params, 30_000)
    }

    // ── Spectro ───────────────────────────────────────────────────
    async computeAtomicSpectrum(params: unknown): Promise<unknown> {
        if (!this.#ready) await this.waitForReady()
        return this.#send('COMPUTE_ATOMIC_SPECTRUM', params)
    }

    // ── Événements ────────────────────────────────────────────────
    on(event: keyof BridgeEvents, cb: EventCallback): () => void {
        this.#events[event].push(cb)
        return () => {
            this.#events[event] = this.#events[event].filter(f => f !== cb)
        }
    }

    #emit(event: keyof BridgeEvents, data: unknown) {
        this.#events[event].forEach(cb => cb(data))
    }
}

// ─── Singleton — init au chargement du module ────────────────────
export const bridge = new UnifiedBridge()
bridge.init()

// Exposé pour la vérification post-déploiement (cf. guide de
// déploiement) : window.luxBridge.status / .version en DevTools.
// Pas une fuite de jargon utilisateur — accessible uniquement via
// la console, jamais affiché dans l'UI.
declare global { interface Window { luxBridge: UnifiedBridge } }
window.luxBridge = bridge