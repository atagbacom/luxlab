import { create } from 'zustand'
import { MAX_FILE_BYTES, readLux, type Reading } from './luxFile'
import { useLibrary } from './useLibrary'

// Un fichier reçu, lu et contrôlé, qui attend l'accord de la personne.
// Toutes les entrées passent ici : menu Fichier, Atelier, double-clic.
interface Incoming { reading: Reading | null; serial: number; open: (file: File) => Promise<void>; clear: () => void }

export const useIncoming = create<Incoming>((set, get) => ({
  reading: null, serial: 0,
  open: async (file) => {
    const serial = get().serial + 1
    // Fermé, ou remplacé par un autre fichier, pendant la lecture : on oublie.
    const show = (reading: Reading) => { if (get().serial === serial) set({ reading }) }
    set({ serial, reading: { kind: 'loading' } })
    if (file.size > MAX_FILE_BYTES) return show({ kind: 'error', message: 'Ce fichier est trop gros pour un fichier LuxLab.' })
    try { show(await readLux(await file.text(), useLibrary.getState().packs)) }
    catch { show({ kind: 'error', message: 'Ce fichier est illisible.' }) }
  },
  clear: () => set((s) => ({ reading: null, serial: s.serial + 1 })),
}))

// Pas de filtre sur l'extension : Android griserait les .lux, qu'il ne connaît pas.
export function pickFile(): void {
  const input = document.createElement('input')
  input.type = 'file'
  input.onchange = () => { const f = input.files?.[0]; if (f) void useIncoming.getState().open(f) }
  input.click()
}

// LuxLab installé sur ordinateur : un double-clic sur un .lux l'ouvre ici.
interface LaunchQueue { setConsumer: (f: (p: { files: { getFile: () => Promise<File> }[] }) => void) => void }
export function watchOpenedFiles(): void {
  (window as { launchQueue?: LaunchQueue }).launchQueue?.setConsumer(async ({ files }) => {
    if (files[0]) void useIncoming.getState().open(await files[0].getFile())
  })
}
