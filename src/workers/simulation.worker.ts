// ─── simulation.worker.ts ────────────────────────────────────────
// Worker de simulation — reçoit les commandes du bridge,
// appelle le moteur WASM, renvoie toujours { type: 'RESULT', id }.
//
// FIX v1 : le worker postait des types différents selon la commande
// ('YOUNG_RESULT', 'GEO_RESULT', etc.) et le bridge attendait 'RESULT'.
// Maintenant : TOUJOURS { type: 'RESULT', id, payload }.

import init, {
    engine_version,
    run_simulation,
    compute_young,
    compute_grating,
    compute_malus,
    compute_polarization_train,
    compute_michelson,
    compute_decay,
    compute_attenuation,
    compute_dose,
    compute_bell,
    compute_photoelectric,
    compute_schrodinger,
    compute_atomic_spectrum,
    compute_solar_spectrum,
    get_fraunhofer_lines,
    run_fdtd,
    wavelength_to_color,
} from '../wasm/luxlab_engine.js'

// ─── Initialisation WASM ─────────────────────────────────────────

let wasmReady = false

async function initWasm() {
    try {
        await init()
        wasmReady = true
        const version = engine_version()
        self.postMessage({ type: 'READY', version })
    } catch (err) {
        console.error('[Worker] Échec init WASM:', err)
        self.postMessage({
            type: 'STATUS',
            payload: { status: 'fallback', version: '0.0.0' },
        })
    }
}

initWasm()

// ─── Helper — réponse unifiée ─────────────────────────────────────

function reply(id: string, payload: unknown) {
    self.postMessage({ type: 'RESULT', id, payload })
}

function replyError(id: string, error: string, code = 'WASM_ERROR') {
    self.postMessage({ type: 'ERROR', id, error, code })
}

function parseResult(json: string): unknown {
    try {
        const parsed = JSON.parse(json)
        if (parsed?.error) throw new Error(parsed.error)
        return parsed
    } catch (e) {
        throw new Error(`Parse error: ${(e as Error).message}`)
    }
}

// ─── Gestionnaire de messages ─────────────────────────────────────

self.onmessage = async (e: MessageEvent) => {
    const { type, id, payload } = e.data

    if (!wasmReady) {
        replyError(id, 'WASM non initialisé', 'NOT_READY')
        return
    }

    try {
        switch (type) {

            // ── Géo-optique ──────────────────────────────────────────
            case 'RUN_SIMULATION': {
                const { components, options } = payload as {
                    components: unknown[]
                    options: { numRays: number; rayLength: number; aberrations: boolean }
                }
                const input = JSON.stringify({ components, options })
                reply(id, parseResult(run_simulation(input)))
                break
            }

            // ── Ondulatoire ──────────────────────────────────────────
            case 'COMPUTE_YOUNG': {
                reply(id, parseResult(compute_young(JSON.stringify(payload))))
                break
            }

            case 'COMPUTE_GRATING': {
                reply(id, parseResult(compute_grating(JSON.stringify(payload))))
                break
            }

            case 'COMPUTE_MALUS': {
                reply(id, parseResult(compute_malus(JSON.stringify(payload))))
                break
            }

            case 'COMPUTE_POLARIZATION_TRAIN': {
                reply(id, parseResult(compute_polarization_train(JSON.stringify(payload))))
                break
            }

            case 'COMPUTE_MICHELSON': {
                reply(id, parseResult(compute_michelson(JSON.stringify(payload))))
                break
            }

            // ── Nucléaire ────────────────────────────────────────────
            case 'COMPUTE_DECAY': {
                reply(id, parseResult(compute_decay(JSON.stringify(payload))))
                break
            }

            case 'COMPUTE_ATTENUATION': {
                reply(id, parseResult(compute_attenuation(JSON.stringify(payload))))
                break
            }

            case 'COMPUTE_DOSE': {
                reply(id, parseResult(compute_dose(JSON.stringify(payload))))
                break
            }

            // ── Quantique ─────────────────────────────────────────────
            case 'COMPUTE_BELL': {
                reply(id, parseResult(compute_bell(JSON.stringify(payload))))
                break
            }

            case 'COMPUTE_PHOTOELECTRIC': {
                reply(id, parseResult(compute_photoelectric(JSON.stringify(payload))))
                break
            }

            case 'COMPUTE_SCHRODINGER': {
                reply(id, parseResult(compute_schrodinger(JSON.stringify(payload))))
                break
            }

            // ── Spectroscopie ─────────────────────────────────────────
            case 'COMPUTE_ATOMIC_SPECTRUM': {
                reply(id, parseResult(compute_atomic_spectrum(JSON.stringify(payload))))
                break
            }

            case 'COMPUTE_SOLAR_SPECTRUM': {
                const steps = (payload as { steps?: number })?.steps ?? 200
                reply(id, parseResult(compute_solar_spectrum(steps)))
                break
            }

            case 'GET_FRAUNHOFER_LINES': {
                reply(id, parseResult(get_fraunhofer_lines()))
                break
            }

            // ── EM / FDTD ─────────────────────────────────────────────
            case 'RUN_FDTD': {
                reply(id, parseResult(run_fdtd(JSON.stringify(payload))))
                break
            }

            // ── Utilitaires ───────────────────────────────────────────
            case 'WAVELENGTH_TO_COLOR': {
                const wl = (payload as { wl: number }).wl
                reply(id, parseResult(wavelength_to_color(wl)))
                break
            }

            case 'PING': {
                reply(id, { pong: true, version: engine_version() })
                break
            }

            default:
                replyError(id, `Commande inconnue: ${type}`, 'UNKNOWN_COMMAND')
        }
    } catch (err) {
        replyError(id, (err as Error).message)
    }
}