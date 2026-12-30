import React, { useCallback, useEffect, useState } from 'react'
import { joinRoom, leaveRoom, useCollab } from '../collaboration/collabP2P'
import { copyText } from './copy'
import { decodeReceipts, stuckSteps, type ClassEntry } from './progress'
import { api, hasClassServer, useClassStore } from './useClassStore'

type Tab = 'student' | 'teacher' | 'together'

const TABS: [Tab, string][] = [['student', 'Élève'], ['together', 'À plusieurs'], ['teacher', 'Enseignant']]

export const ClassButton: React.FC<{ style?: React.CSSProperties }> = ({ style }) => {
  // Un lien partagé (#banc=ABC12 ou #classe=ABC12) ouvre le bon onglet.
  const [open, setOpen] = useState(() => /^#(banc|classe)=/.test(location.hash))
  const mates = useCollab((s) => s.mates)
  const room = useCollab((s) => s.room)
  return (
    <>
      <button style={{ ...S.secondary, ...style }} onClick={() => setOpen(true)}>
        {room ? `Banc partagé · ${mates.length + 1}` : 'Classe'}
      </button>
      {open && <ClassPanel onClose={() => setOpen(false)} />}
    </>
  )
}

const ClassPanel: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [tab, setTab] = useState<Tab>(() =>
    location.hash.startsWith('#banc=') ? 'together' : useClassStore.getState().teaching ? 'teacher' : 'student')
  const [server, setServer] = useState<boolean | null>(null)

  useEffect(() => { hasClassServer().then(setServer) }, [])
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])

  return (
    <div style={S.backdrop} onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Classe" style={S.dialog} onClick={(e) => e.stopPropagation()}>
        <div style={S.head}>
          <div style={S.tabs} role="tablist">
            {TABS.map(([id, label]) => (
              <button key={id} role="tab" aria-selected={tab === id} style={{ ...S.tab, ...(tab === id ? S.tabOn : {}) }} onClick={() => setTab(id)}>{label}</button>
            ))}
          </div>
          <button style={S.close} onClick={onClose} aria-label="Fermer">×</button>
        </div>
        <div style={S.body}>
          {server === null && <p style={S.note} role="status">Recherche de la classe…</p>}
          {tab === 'student' && <Student server={server} />}
          {tab === 'together' && <Together server={server} />}
          {tab === 'teacher' && <Teacher server={server} />}
        </div>
      </div>
    </div>
  )
}

const codeFromHash = (kind: string) => location.hash.match(new RegExp(`^#${kind}=([A-Z0-9]{5})$`))?.[1] ?? ''
const cleanCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5)
const message = (e: unknown) => (e instanceof Error ? e.message : 'Une erreur est survenue.')

const NameField: React.FC = () => {
  const { name, setIdentity } = useClassStore()
  return (
    <label style={S.field}>Ton prénom
      <input style={S.input} value={name} maxLength={40} autoComplete="given-name" onChange={(e) => setIdentity({ name: e.target.value })} />
    </label>
  )
}

const Offline: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p style={S.note}>{children}</p>
)

// ─── Élève ───────────────────────────────────────────────────────

const Student: React.FC<{ server: boolean | null }> = ({ server }) => {
  const { name, joined, setJoined, setIdentity } = useClassStore()
  const [code, setCode] = useState(() => codeFromHash('classe'))
  const [error, setError] = useState('')

  if (joined) return (
    <>
      <p style={S.ok}>Tu es dans la classe « {joined.label} ». Ton enseignant voit ton avancement, pas tes réponses.</p>
      <button style={S.secondary} onClick={() => setJoined(null)}>Quitter la classe</button>
    </>
  )
  const join = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const { label } = await api<{ label: string }>(`/classes/${code}`)
      setIdentity({ group: label })
      setJoined({ code, label })
    } catch (err) { setError(message(err)) }
  }
  return (
    <>
      {server === false && <Offline>Pas de classe en direct ici. Fais ton TP normalement : à la fin, copie ton code de résultat et envoie-le à ton enseignant.</Offline>}
      {server && (
        <form style={S.stack} onSubmit={join}>
          <NameField />
          <label style={S.field}>Code de la classe
            <input style={{ ...S.input, ...S.code }} value={code} onChange={(e) => { setCode(cleanCode(e.target.value)); setError('') }} autoCapitalize="characters" autoComplete="off" />
          </label>
          {error && <p role="alert" style={S.error}>{error}</p>}
          <button style={S.primary} disabled={code.length !== 5 || !name.trim()}>Rejoindre la classe</button>
        </form>
      )}
    </>
  )
}

// ─── À plusieurs ─────────────────────────────────────────────────

const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const newRoom = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => LETTERS[b % LETTERS.length]).join('')

const Together: React.FC<{ server: boolean | null }> = ({ server }) => {
  const { room, mates, connected } = useCollab()
  const name = useClassStore((s) => s.name)
  const [code, setCode] = useState(() => codeFromHash('banc'))
  const [status, setStatus] = useState('')

  if (room) {
    const link = `${location.origin}/#banc=${room}`
    return (
      <>
        <p style={S.text}>Code du banc</p>
        <p style={{ ...S.big }}>{room}</p>
        <button style={S.secondary} onClick={async () => setStatus(await copyText(link) ? 'Lien copié.' : link)}>Copier le lien</button>
        {status && <p role="status" style={S.text}>{status}</p>}
        <p role="status" style={connected ? S.ok : S.note}>
          {connected ? `Sur ce banc : toi, ${mates.map((m) => m.name).join(', ')}.` : 'En attente d\'un autre élève.'}
        </p>
        <button style={S.secondary} onClick={leaveRoom}>Quitter le banc partagé</button>
      </>
    )
  }
  if (server === false) return <Offline>Le banc partagé fonctionne quand LuxLab est ouvert depuis l'ordinateur de l'enseignant, sur le même Wi-Fi.</Offline>
  if (!server) return null
  return (
    <div style={S.stack}>
      <p style={S.text}>Deux élèves ou plus manipulent le même montage, chacun sur son écran.</p>
      <NameField />
      <button style={S.primary} disabled={!name.trim()} onClick={() => joinRoom(newRoom(), name, true)}>Partager mon banc</button>
      <form style={S.stack} onSubmit={(e) => { e.preventDefault(); joinRoom(code, name, false) }}>
        <label style={S.field}>Ou rejoindre un banc avec son code
          <input style={{ ...S.input, ...S.code }} value={code} onChange={(e) => setCode(cleanCode(e.target.value))} autoCapitalize="characters" autoComplete="off" />
        </label>
        <p style={S.text}>Ton montage actuel sera remplacé par celui du banc partagé.</p>
        <button style={S.secondary} disabled={code.length !== 5 || !name.trim()}>Rejoindre</button>
      </form>
    </div>
  )
}

// ─── Enseignant ──────────────────────────────────────────────────

const Teacher: React.FC<{ server: boolean | null }> = ({ server }) => {
  const { teaching, setTeaching, imported, importEntries, clearImported } = useClassStore()
  const [label, setLabel] = useState('')
  const [entries, setEntries] = useState<ClassEntry[]>([])
  const [error, setError] = useState('')
  const [paste, setPaste] = useState('')
  const [result, setResult] = useState('')

  const refresh = useCallback(async () => {
    if (!teaching) return
    try {
      const r = await api<{ entries: ClassEntry[] }>(`/classes/${teaching.code}`, { headers: { 'x-cle-enseignant': teaching.key } })
      setEntries(r.entries); setError('')
    } catch (e) { setError(message(e)) }
  }, [teaching])

  useEffect(() => {
    if (!teaching || !server) return
    const first = setTimeout(refresh, 0)
    const timer = setInterval(refresh, 4000)
    return () => { clearTimeout(first); clearInterval(timer) }
  }, [teaching, server, refresh])

  const create = async (e: React.FormEvent) => {
    e.preventDefault()
    try { setTeaching(await api('/classes', { method: 'POST', body: JSON.stringify({ label }) })) } catch (err) { setError(message(err)) }
  }
  const remove = async (path: string) => {
    if (!teaching) return false
    try {
      await api(`/classes/${teaching.code}${path}`, { method: 'DELETE', headers: { 'x-cle-enseignant': teaching.key } })
      return true
    } catch (e) { setError(message(e)); return false }
  }
  const readCodes = () => {
    const { found, broken } = decodeReceipts(paste)
    importEntries(found)
    setPaste('')
    setResult(`${found.length} résultat${found.length > 1 ? 's' : ''} ajouté${found.length > 1 ? 's' : ''}.${broken ? ` ${broken} code${broken > 1 ? 's' : ''} incomplet${broken > 1 ? 's' : ''} : demande à l'élève de le recopier.` : ''}`)
  }

  return (
    <div style={S.stack}>
      {server && !teaching && (
        <form style={S.stack} onSubmit={create}>
          <label style={S.field}>Nom de la classe
            <input style={S.input} value={label} maxLength={40} placeholder="Terminale D" onChange={(e) => setLabel(e.target.value)} />
          </label>
          <button style={S.primary}>Ouvrir la classe</button>
        </form>
      )}
      {teaching && (
        <>
          <p style={S.text}>{teaching.label} · code à donner aux élèves</p>
          <p style={S.big}>{teaching.code}</p>
          <Table entries={entries} empty="Aucun élève pour l'instant. Le tableau se remplit dès qu'un élève commence un TP."
            onRemove={async (e) => { if (await remove(`/progress/${e.student}`)) refresh() }} />
          <button style={S.secondary} onClick={async () => {
            if (window.confirm('Fermer la classe et effacer son suivi ?') && await remove('')) { setTeaching(null); setEntries([]) }
          }}>Fermer la classe</button>
        </>
      )}
      {error && <p role="alert" style={S.error}>{error}</p>}

      <details open={server === false} style={S.box}>
        <summary style={S.summary}>Résultats reçus par messagerie</summary>
        <div style={{ ...S.stack, marginTop: 10 }}>
          <label style={S.field}>Colle ici un ou plusieurs codes de résultat
            <textarea style={S.input} rows={3} value={paste} onChange={(e) => setPaste(e.target.value)} />
          </label>
          <button style={S.secondary} disabled={!paste.trim()} onClick={readCodes}>Ajouter les résultats</button>
          {result && <p role="status" style={S.text}>{result}</p>}
          {imported.length > 0 && <Table entries={imported} empty="" />}
          {imported.length > 0 && <button style={S.secondary} onClick={() => { clearImported(); setResult('') }}>Effacer ces résultats</button>}
        </div>
      </details>
    </div>
  )
}

const Table: React.FC<{ entries: ClassEntry[]; empty: string; onRemove?: (e: ClassEntry) => void }> = ({ entries, empty, onRemove }) => {
  if (entries.length === 0) return <p style={S.note}>{empty}</p>
  const stuck = stuckSteps(entries).filter((s) => s.count > 1).slice(0, 3)
  const done = entries.filter((e) => e.done).length
  const sorted = [...entries].sort((a, b) => Number(a.done) - Number(b.done) || b.fails - a.fails || a.name.localeCompare(b.name))
  const download = () => {
    const cell = (v: string | number) => `"${String(v).replace(/^([=+\-@\t\r])/, '\'$1').replace(/"/g, '""')}"`
    const rows = [['Élève', 'TP', 'Étapes', 'Sur', 'Terminé', 'Étape en cours', 'Essais ratés'],
      ...sorted.map((e) => [e.name, e.title, e.step, e.total, e.done ? 'oui' : 'non', e.stepTitle, e.fails])]
    const url = URL.createObjectURL(new Blob(['\ufeff' + rows.map((r) => r.map(cell).join(';')).join('\r\n')], { type: 'text/csv' }))
    Object.assign(document.createElement('a'), { href: url, download: 'suivi-classe.csv' }).click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return (
    <>
      <p style={S.text}><strong>{done}</strong> TP terminé{done > 1 ? 's' : ''} sur {entries.length}</p>
      {stuck.map((s) => <p key={s.title + s.step} style={S.warn}>{s.count} élèves sont à l'étape « {s.step} » ({s.title}).</p>)}
      <div style={{ overflowX: 'auto' }}>
        <table style={S.table}>
          <thead><tr><th style={S.cell}>Élève</th><th style={S.cell}>TP</th><th style={S.cell}>Avancement</th>{onRemove && <th />}</tr></thead>
          <tbody>
            {sorted.map((e) => (
              <tr key={e.student + e.tp}>
                <td style={S.cell}>{e.name}</td>
                <td style={S.cell}>{e.title}</td>
                <td style={{ ...S.cell, color: e.done ? 'var(--text-success)' : e.fails >= 3 ? 'var(--text-warning)' : undefined }}>
                  {e.done ? 'Terminé' : `${e.step}/${e.total} · ${e.stepTitle}${e.fails ? ` · ${e.fails} essai${e.fails > 1 ? 's' : ''} raté${e.fails > 1 ? 's' : ''}` : ''}`}
                </td>
                {onRemove && <td><button style={S.remove} aria-label={`Retirer ${e.name}`} onClick={() => onRemove(e)}>×</button></td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button style={S.secondary} onClick={download}>Télécharger le tableau (CSV)</button>
    </>
  )
}

const notice: React.CSSProperties = { margin: 0, padding: '10px 12px', borderRadius: 8, fontSize: 14, lineHeight: 1.5 }
const S: Record<string, React.CSSProperties> = {
  backdrop: { position: 'fixed', inset: 0, zIndex: 600, background: 'rgba(0,0,0,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12 },
  dialog: { width: 'min(560px, 100%)', maxHeight: '88dvh', display: 'flex', flexDirection: 'column', background: 'var(--surface-1)', color: 'var(--text-primary)', border: '1px solid var(--border)', borderRadius: 14, overflow: 'hidden' },
  head: { display: 'flex', borderBottom: '1px solid var(--border)' },
  tabs: { display: 'flex', flex: 1 },
  tab: { flex: 1, minHeight: 48, background: 'none', border: 0, borderBottom: '2px solid transparent', color: 'var(--text-secondary)', fontSize: 14, cursor: 'pointer' },
  tabOn: { color: 'var(--text-primary)', borderBottomColor: 'var(--text-accent)' },
  close: { width: 48, background: 'none', border: 0, color: 'var(--text-secondary)', fontSize: 22, cursor: 'pointer' },
  body: { padding: 18, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 },
  stack: { display: 'flex', flexDirection: 'column', gap: 12 },
  field: { display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 },
  input: { width: '100%', padding: '10px 12px', background: 'var(--surface-2)', border: '1px solid var(--border-strong)', borderRadius: 8, color: 'var(--text-primary)', fontSize: 16, fontFamily: 'inherit' },
  code: { textTransform: 'uppercase', letterSpacing: '.2em', fontFamily: 'var(--font-mono)' },
  big: { margin: 0, fontSize: 40, fontFamily: 'var(--font-mono)', letterSpacing: '.15em' },
  text: { margin: 0, fontSize: 14, lineHeight: 1.5 },
  note: { ...notice, background: 'var(--surface-2)' },
  ok: { ...notice, background: 'var(--bg-success)', color: 'var(--text-success)' },
  warn: { ...notice, background: 'var(--bg-warning)', color: 'var(--text-warning)' },
  error: { ...notice, background: 'var(--bg-danger)', color: 'var(--text-danger)' },
  primary: { minHeight: 46, padding: '0 16px', background: 'var(--text-accent)', border: 0, borderRadius: 8, color: '#0b1520', fontSize: 15, fontWeight: 600, cursor: 'pointer' },
  secondary: { minHeight: 44, padding: '0 14px', background: 'transparent', border: '1px solid var(--border-strong)', borderRadius: 8, color: 'var(--text-primary)', fontSize: 14, cursor: 'pointer' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: 13 },
  cell: { textAlign: 'left', padding: '8px 6px', borderBottom: '1px solid var(--border)' },
  remove: { width: 36, height: 32, background: 'none', border: 0, color: 'var(--text-secondary)', fontSize: 16, cursor: 'pointer' },
  box: { border: '1px solid var(--border)', borderRadius: 8, padding: '10px 12px' },
  summary: { cursor: 'pointer', fontSize: 14 },
}
