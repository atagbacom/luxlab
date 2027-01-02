import React, { useState } from 'react'
import { S } from '../classroom/dialogStyles'
import { useExperienceStore } from '../experience/useExperienceStore'
import { useAppStore } from '../store/useAppStore'
import { useSimStore } from '../store/useSimStore'
import type { Reading, Row } from './luxFile'
import { useLibrary } from './useLibrary'

// ─── Aperçu d'un fichier reçu ────────────────────────────────────
// Rien n'est ajouté ni remplacé sans un appui.

const NOTE: Record<Row['state'], string> = {
  new: 'nouveau', same: 'tu l\'as déjà', replaces: 'remplacera ta version', refused: 'refusé',
}

export const IncomingPanel: React.FC<{ reading: Reading; onDone: (message?: string) => void; onClose: () => void }> = ({ reading, onDone, onClose }) => {
  const rows = reading.kind === 'packs' ? reading.rows : []
  // Un document qui écraserait le tien n'est pas coché d'avance.
  const [picked, setPicked] = useState(() => new Set(rows.flatMap((r, i) => (r.state === 'new' ? [i] : []))))
  const [failed, setFailed] = useState('')
  const benchSize = useSimStore((s) => s.components.length)
  const inTp = useExperienceStore((s) => s.activeExperience !== null)
  const cancel = <button style={S.secondary} onClick={() => onDone()}>Annuler</button>

  if (reading.kind === 'loading') return (<><p role="status" style={S.text}>Lecture du fichier…</p>{cancel}</>)
  if (reading.kind === 'error') return (<><p role="alert" style={S.error}>{reading.message}</p><button style={S.secondary} onClick={() => onDone()}>Retour</button></>)

  if (reading.kind === 'bench') {
    const n = reading.components.length
    const open = () => {
      if (inTp) useExperienceStore.getState().closeExperience()
      const sim = useSimStore.getState(), app = useAppStore.getState()
      sim.setSim(false); sim.loadComponents(reading.components); sim.setProjectName(reading.title)
      if (reading.fidelity) sim.setFidelity(reading.fidelity)
      if (reading.zoom) app.setZoom(reading.zoom)
      if (reading.pan) app.setPan(reading.pan)
      onDone(); onClose()
    }
    return (
      <>
        <p style={S.text}><strong>{reading.title}</strong> · banc de {n} composant{n > 1 ? 's' : ''}</p>
        {reading.dropped > 0 && <p style={S.warn}>{reading.dropped} composant{reading.dropped > 1 ? 's illisibles seront laissés' : ' illisible sera laissé'} de côté.</p>}
        {reading.altered && <p style={S.note}>Ce fichier a été modifié hors de LuxLab depuis son enregistrement.</p>}
        {inTp ? <p style={S.warn}>L'ouvrir quitte le TP en cours.</p> : benchSize > 0 && <p style={S.warn}>L'ouvrir remplace le montage actuel du banc.</p>}
        <button style={S.primary} onClick={open}>Ouvrir sur le banc</button>
        {cancel}
      </>
    )
  }

  const addAll = () => {
    const chosen = rows.flatMap((r, i) => (r.state !== 'refused' && picked.has(i) ? [r.pack] : []))
    try { for (const p of [...chosen].reverse()) useLibrary.getState().add(p) }
    catch { return setFailed('La mémoire du navigateur est pleine. Supprime des documents, puis recommence.') }
    onDone(chosen.length === 1 ? `« ${chosen[0].title} » est ajouté.` : `${chosen.length} documents sont ajoutés.`)
  }
  const toggle = (i: number) => setPicked((s) => { const n = new Set(s); if (!n.delete(i)) n.add(i); return n })
  const possible = rows.some((r) => r.state === 'new' || r.state === 'replaces')
  return (
    <>
      <p style={S.text}><strong>{reading.title}</strong>{rows.length > 1 && ` · ${rows.length} documents`}</p>
      {rows.map((r, i) => (
        <label key={i} style={{ ...S.box, display: 'flex', gap: 10, alignItems: 'flex-start' }}>
          <input type="checkbox" checked={picked.has(i)} disabled={r.state === 'refused' || r.state === 'same'} onChange={() => toggle(i)} style={{ marginTop: 3 }} />
          <span style={S.text}>
            {r.title}{r.state !== 'refused' && ` · ${r.pack.luxlab === 'tp' ? 'TP' : 'Montage'}${r.pack.author ? ` · ${r.pack.author}` : ''}`}
            <span style={{ display: 'block', fontSize: 13, color: r.state === 'refused' ? 'var(--text-danger)' : r.state === 'replaces' ? 'var(--text-warning)' : 'var(--text-secondary)' }}>
              {NOTE[r.state]}{r.state === 'refused' && ` : ${r.reason}`}
            </span>
          </span>
        </label>
      ))}
      {failed && <p role="alert" style={S.error}>{failed}</p>}
      {possible && <button style={{ ...S.primary, opacity: picked.size === 0 ? 0.45 : 1 }} disabled={picked.size === 0} onClick={addAll}>{picked.size > 1 ? `Ajouter ${picked.size} documents` : 'Ajouter'}</button>}
      {cancel}
    </>
  )
}
