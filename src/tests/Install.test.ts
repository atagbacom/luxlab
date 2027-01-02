import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Chaque test repart d'un module neuf : l'annonce du navigateur y est gardée.
const load = () => import('../core/install')
const env = (o: { ua?: string; touch?: number; standalone?: boolean; secure?: boolean }) => {
  const w = Object.assign(new EventTarget(), { isSecureContext: o.secure ?? true, matchMedia: () => ({ matches: o.standalone ?? false }) })
  vi.stubGlobal('window', w)
  vi.stubGlobal('navigator', { userAgent: o.ua ?? 'Firefox', maxTouchPoints: o.touch ?? 0 })
  return w
}
const offer = (outcome: string) => Object.assign(new Event('beforeinstallprompt'), { prompt: vi.fn(async () => {}), userChoice: Promise.resolve({ outcome }) })

describe('Installation', () => {
  beforeEach(() => { vi.resetModules() })
  afterEach(() => { vi.unstubAllGlobals() })

  it('propose le bouton quand le navigateur l\'annonce, puis confirme', async () => {
    const w = env({}), m = await load(), e = offer('accepted')
    m.watchInstall(); expect(m.installState()).toBe('manual')
    w.dispatchEvent(e); expect(m.installState()).toBe('ready')
    await m.install()
    expect(e.prompt).toHaveBeenCalledOnce(); expect(m.installState()).toBe('installed')
  })
  it('ne réutilise pas une annonce refusée', async () => {
    const w = env({}), m = await load()
    m.watchInstall(); w.dispatchEvent(offer('dismissed')); await m.install()
    expect(m.installState()).toBe('manual')
  })
  it.each([
    ['iPhone', { ua: 'iPhone' }, 'ios'], ['iPad récent', { ua: 'Macintosh', touch: 5 }, 'ios'], ['Mac', { ua: 'Macintosh' }, 'manual'],
    ['serveur de classe en HTTP', { secure: false }, 'insecure'], ['déjà installé', { standalone: true }, 'installed'],
  ] as const)('%s', async (_n, o, want) => { env(o); expect((await load()).installState()).toBe(want) })
})
