import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { api, hasClassServer } from '../classroom/useClassStore'
import { S } from '../classroom/dialogStyles'
import { QUANTITIES, readings, type Quantity } from '../engine/readings'
import { parseNumber } from '../experience/answers'
import { useSimStore } from '../store/useSimStore'
import type { ExperienceDef } from '../types'
import { nameBench } from './bench'
import { IncomingPanel } from './IncomingPanel'
import { makeCollection, saveAs } from './luxFile'
import { checkTp, parsePack, THEMES, toExperience, type Check, type Pack, type TpPack } from './pack'
import { TP_PACKS } from './tp'
import { saveBench } from './saveBench'
import { pickFile, useIncoming } from './useIncoming'
import { newId, useLibrary } from './useLibrary'

// ─── Atelier ─────────────────────────────────────────────────────
// Créer, essayer, garder et partager des TP et des montages.

type Tab = 'library' | 'montage' | 'tp'
const TABS: [Tab, string][] = [['library', 'Mes documents'], ['montage', 'Nouveau montage'], ['tp', 'Nouveau TP']]
type Start = (def: ExperienceDef) => void

export const AtelierButton: React.FC<{ onStart?: Start; style?: React.CSSProperties }> = ({ onStart, style }) => {
  const [open, setOpen] = useState(false)
  const incoming = useIncoming((s) => s.reading !== null)
  return (
    <>
      <button style={{ ...S.secondary, minHeight: 40, ...style }} onClick={() => setOpen(true)}>Atelier</button>
      {(open || incoming) && <Atelier onClose={() => { setOpen(false); useIncoming.getState().clear() }} onStart={onStart} />}
    </>
  )
}

const Atelier: React.FC<{ onClose: () => void; onStart?: Start }> = ({ onClose, onStart }) => {
  const [tab, setTab] = useState<Tab>('library')
  const [editing, setEditing] = useState<TpPack | null>(null)
  const [message, setMessage] = useState('')
  const { reading, serial, clear } = useIncoming()
  const saved = (p: Pack) => { setMessage(`« ${p.title} » est enregistré sur cet appareil.`); setEditing(null); setTab('library') }
  const start = (p: TpPack) => { onStart?.(toExperience(p)); onClose() }

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])

  return (
    <div style={S.backdrop}>
      <div role="dialog" aria-modal="true" aria-label="Atelier" style={{ ...S.dialog, width: 'min(680px, 100%)' }}>
        <div style={S.head}>
          <div style={S.tabs} role="tablist">
            {TABS.map(([id, label]) => (
              <button key={id} role="tab" aria-selected={tab === id} style={{ ...S.tab, ...(tab === id ? S.tabOn : {}) }}
                onClick={() => { setTab(id); setMessage(''); setEditing(null); clear() }}>{label}</button>
            ))}
          </div>
          <button style={S.close} onClick={onClose} aria-label="Fermer">×</button>
        </div>
        <div style={S.body}>
          {message && !reading && <p role="status" style={S.ok}>{message}</p>}
          {reading && <IncomingPanel key={`${serial}-${reading.kind}`} reading={reading} onClose={onClose} onDone={(m = '') => { setMessage(m); setTab('library'); clear() }} />}
          {!reading && tab === 'library' && <LibraryTab onStart={start} onClose={onClose} onEdit={(p) => { setEditing(p); setMessage(''); setTab('tp') }} />}
          {!reading && tab === 'montage' && <MontageTab onSaved={saved} />}
          {!reading && tab === 'tp' && <TpTab key={editing?.id ?? 'new'} initial={editing} onSaved={saved} />}
        </div>
      </div>
    </div>
  )
}

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Une erreur est survenue.')
const kindName = (kind: string) => (kind === 'tp' ? 'TP' : 'Montage')

// ─── Mes documents et catalogue de l'école ───────────────────────

interface Shelf { id: string; kind: string; title: string; author: string; level: string }

const LibraryTab: React.FC<{ onStart: (p: TpPack) => void; onEdit: (p: TpPack) => void; onClose: () => void }> = ({ onStart, onEdit, onClose }) => {
  const { packs, add, remove, schoolKey, setSchoolKey } = useLibrary()
  const [server, setServer] = useState(false)
  const [shelf, setShelf] = useState<Shelf[]>([])
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [name, setName] = useState('')
  const chosen = packs.filter((p) => picked.has(p.id))
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n })
  const hasBench = useSimStore((s) => s.components.length > 0)
  const say = (ok: boolean, text: string) => setStatus({ ok, text })

  const refresh = useCallback(async () => {
    try { setShelf((await api<{ items: Shelf[] }>('/catalogue')).items) } catch { setShelf([]) }
  }, [])
  useEffect(() => { hasClassServer().then((yes) => { setServer(yes); if (yes) refresh() }) }, [refresh])

  const receive = (raw: unknown) => {
    const r = parsePack(raw)
    if (!r.pack) return say(false, r.errors.slice(0, 3).join(' '))
    if (r.pack.luxlab === 'tp') { const c = checkTp(r.pack); if (!c.ok) return say(false, `Ce TP ne marcherait pas. ${c.message}`) }
    say(true, `« ${add(r.pack).title} » est ajouté.`)
  }
  const publish = async (p: Pack) => {
    try { await api('/catalogue', { method: 'POST', headers: { 'x-cle-ecole': schoolKey }, body: JSON.stringify(p) }); await refresh(); say(true, `« ${p.title} » est au catalogue de l'école.`) }
    catch (e) { say(false, errorText(e)) }
  }
  const take = async (id: string) => { try { receive(await api(`/catalogue/${id}`)) } catch (e) { say(false, errorText(e)) } }
  const withdraw = async (s: Shelf) => {
    if (!window.confirm(`Retirer « ${s.title} » du catalogue de l'école ?`)) return
    try { await api(`/catalogue/${s.id}`, { method: 'DELETE', headers: { 'x-cle-ecole': schoolKey } }); refresh() } catch (e) { say(false, errorText(e)) }
  }

  return (
    <>
      {status && <p role="status" style={status.ok ? S.ok : S.error}>{status.text}</p>}
      {packs.length === 0 && <p style={S.note}>Rien ici pour l'instant. Crée un TP ou un montage, ou ouvre un fichier reçu d'un collègue.</p>}
      {packs.map((p) => (
        <div key={p.id} style={S.box}>
          <p style={{ ...S.text, display: 'flex', gap: 10, alignItems: 'baseline' }}>
            {packs.length > 1 && <input type="checkbox" aria-label={`Choisir ${p.title} pour une collection`} checked={picked.has(p.id)} onChange={() => toggle(p.id)} />}
            <span><strong>{p.title}</strong> · {kindName(p.luxlab)}{p.author && ` · ${p.author}`}</span></p>
          <div style={ROW}>
            {p.luxlab === 'tp' && <button style={SMALL} onClick={() => onStart(p)}>Lancer</button>}
            {p.luxlab === 'tp' && <button style={SMALL} onClick={() => onEdit(p)}>Modifier</button>}
            {p.luxlab === 'montage' && <button style={SMALL} onClick={() => { useSimStore.getState().loadComponents(structuredClone(p.components)); onClose() }}>Poser sur le banc</button>}
            <button style={SMALL} onClick={() => saveAs(p.title, p)}>Exporter</button>
            {server && <button style={SMALL} disabled={!schoolKey.trim()} title={schoolKey.trim() ? undefined : 'Entre d\'abord la clé de l\'école'} onClick={() => publish(p)}>Déposer à l'école</button>}
            <button style={SMALL} onClick={() => { if (window.confirm(`Supprimer « ${p.title} » de cet appareil ?`)) remove(p.id) }}>Supprimer</button>
          </div>
        </div>
      ))}
      {chosen.length > 0 && (
        <form style={{ ...S.box, ...S.stack }} onSubmit={(e) => { e.preventDefault(); const title = name.trim() || 'Collection'; saveAs(title, makeCollection(title, chosen)); setPicked(new Set()); say(true, `La collection « ${title} » est enregistrée dans un fichier .lux.`) }}>
          <Field label="Nom de la collection" value={name} onChange={setName} />
          <button style={S.secondary}>Exporter {chosen.length} document{chosen.length > 1 ? 's' : ''} dans un fichier</button>
        </form>
      )}
      <button style={S.primary} onClick={pickFile}>Ajouter un fichier .lux</button>
      <div style={{ ...ROW, marginTop: 0 }}>
        {hasBench && <button style={SMALL} onClick={() => { void saveBench() }}>Enregistrer le banc</button>}
        {packs.length > 0 && <button style={SMALL} onClick={() => { const title = `Sauvegarde LuxLab ${new Date().toISOString().slice(0, 10)}`; saveAs(title, makeCollection(title, packs)); say(true, 'Tous tes documents sont enregistrés dans un fichier .lux.') }}>Tout sauvegarder</button>}
      </div>

      {server && (
        <section style={{ ...S.stack, borderTop: '1px solid var(--border)', paddingTop: 14 }}>
          <p style={S.text}><strong>Catalogue de l'école</strong></p>
          {shelf.length === 0 && <p style={S.note}>Aucun document déposé.</p>}
          {shelf.map((s) => (
            <div key={s.id} style={{ ...ROW, marginTop: 0, justifyContent: 'space-between' }}>
              <span style={S.text}>{s.title} · {kindName(s.kind)}{s.author && ` · ${s.author}`}</span>
              <span style={{ ...ROW, marginTop: 0 }}>
                <button style={SMALL} onClick={() => take(s.id)}>{packs.some((p) => p.id === s.id) ? 'Mettre à jour' : 'Ajouter'}</button>
                {schoolKey && <button style={SMALL} onClick={() => withdraw(s)}>Retirer</button>}
              </span>
            </div>
          ))}
          <label style={S.field}>Clé de l'école, pour déposer un document
            <input style={S.input} value={schoolKey} maxLength={9} autoComplete="off" placeholder="Affichée au démarrage du serveur" onChange={(e) => setSchoolKey(e.target.value.toUpperCase())} />
          </label>
        </section>
      )}
    </>
  )
}

// ─── Nouveau montage ─────────────────────────────────────────────

const LEVELS = ['débutant', 'intermédiaire', 'avancé']

const MontageTab: React.FC<{ onSaved: (p: Pack) => void }> = ({ onSaved }) => {
  const bench = useSimStore((s) => s.components)
  const parts = useMemo(() => nameBench(bench), [bench])
  const [f, setF] = useState({ title: '', description: '', author: '', level: LEVELS[0], tags: '' })
  const [errors, setErrors] = useState<string[]>([])
  const save = (e: React.FormEvent) => {
    e.preventDefault()
    const r = parsePack({ luxlab: 'montage', version: 1, id: newId(f.title), ...f, tags: f.tags.split(','), components: parts })
    if (!r.pack) return setErrors(r.errors)
    onSaved(useLibrary.getState().add(r.pack))
  }
  return (
    <form style={S.stack} onSubmit={save}>
      <p style={S.note}>{parts.length === 0 ? 'Ton banc est vide. Ferme cette fenêtre, pose tes composants, puis reviens.' : `Ton banc contient ${parts.length} composant${parts.length > 1 ? 's' : ''} : ${parts.map((p) => p.id).join(', ')}.`}</p>
      <Field label="Titre" value={f.title} onChange={(title) => setF({ ...f, title })} />
      <Field label="Description" value={f.description} onChange={(description) => setF({ ...f, description })} rows={2} />
      <Choice label="Niveau" value={f.level} options={LEVELS.map((l) => [l, l])} onChange={(level) => setF({ ...f, level })} />
      <Field label="Mots-clés, séparés par des virgules" value={f.tags} onChange={(tags) => setF({ ...f, tags })} />
      <Field label="Auteur" value={f.author} onChange={(author) => setF({ ...f, author })} />
      <Errors list={errors} />
      <button style={S.primary} disabled={parts.length === 0}>Enregistrer le montage</button>
    </form>
  )
}

// ─── Nouveau TP ──────────────────────────────────────────────────

const empty = (): TpPack => ({
  luxlab: 'tp', version: 1, id: '', title: '', description: '', level: 'Terminale', author: '', theme: THEMES[0], duration: '40 min',
  objectives: [], course: '', components: [],
  control: { kind: 'param', component: '', key: '', label: '', unit: 'mm', min: 0, max: 100, step: 10 },
  measure: 'image.distance', table: { x: 'x', y: 'y', law: '', minRows: 5, tolerance: 0.05 },
  plot: { xLabel: 'x', x: 'x', yLabel: 'y', y: 'y' },
  text: {
    observe: 'Lance la simulation, change le réglage et observe ce qui se passe.', measure: 'Fais varier le réglage et note chaque mesure.', hint: '',
    predict: '', options: [], expected: 0, aligned: 'Les points s\'alignent sur une droite.',
    exploit: '', exploitHint: '', prompt: '', unit: '', answer: '', tolerance: 0.05, success: 'Exact, c\'est la bonne valeur.',
    conclude: 'Compare ton résultat avec ta prédiction et explique les écarts.',
  },
})

const TpTab: React.FC<{ initial: TpPack | null; onSaved: (p: Pack) => void }> = ({ initial, onSaved }) => {
  const bench = useSimStore((s) => s.components)
  const mine = useMemo(() => nameBench(bench), [bench])
  const [draft, setDraft] = useState<TpPack>(() => initial ?? { ...empty(), components: mine })
  const [options, setOptions] = useState((initial?.text.options ?? []).join('\n'))
  const [errors, setErrors] = useState<string[]>([])
  const [check, setCheck] = useState<Check | null>(null)

  const edit = (change: Partial<TpPack>) => { setDraft((d) => ({ ...d, ...change })); setCheck(null) }
  const text = (change: Partial<TpPack['text']>) => edit({ text: { ...draft.text, ...change } })
  const table = (change: Partial<TpPack['table']>) => edit({ table: { ...draft.table, ...change } })
  const plot = (change: Partial<TpPack['plot']>) => edit({ plot: { ...draft.plot, ...change } })

  const model = (id: string) => {
    const found = [...useLibrary.getState().packs, ...TP_PACKS].find((p) => p.id === id)
    const next: TpPack = found?.luxlab === 'tp' ? { ...structuredClone(found), id: '', title: `${found.title} (copie)`, author: '' } : { ...empty(), components: mine }
    setDraft(next); setOptions(next.text.options.join('\n')); setErrors([]); setCheck(null)
  }

  const parts = draft.components
  // Réglages possibles : tous les nombres du montage, et les distances.
  const controls = useMemo(() => [
    ...parts.flatMap((c) => Object.entries(c.params).filter(([, v]) => typeof v === 'number').map(([k]) => [`${c.id}.${k}`, `${c.id} : ${PARAM_NAMES[k] ?? k}`] as [string, string])),
    ...parts.flatMap((a, i) => parts.slice(i + 1).map((b) => [`dist:${a.id}:${b.id}`, `distance ${a.id} – ${b.id}`] as [string, string])),
  ], [parts])
  const c = draft.control
  const chosen = c.kind === 'param' ? `${c.component}.${c.key}` : `dist:${c.from}:${c.to}`
  const choose = (v: string) => {
    const { label: _l, unit, min, max, step } = c
    const label = controls.find(([k]) => k === v)?.[1] ?? ''
    if (v.startsWith('dist:')) { const [, from, to] = v.split(':'); edit({ control: { kind: 'distance', from, to, label, unit: 'mm', min, max, step } }) }
    else { const [component, key] = v.split('.'); edit({ control: { kind: 'param', component, key, label, unit, min, max, step } }) }
  }
  const available = useMemo(() => {
    try { return Object.keys(readings(parts)) as Quantity[] } catch { return [] }
  }, [parts])
  const measures = [...new Set([...available, draft.measure])]

  const validate = (): TpPack | null => {
    const r = parsePack({ ...draft, id: draft.id || newId(draft.title), text: { ...draft.text, options: options.split('\n') } })
    if (!r.pack) { setErrors(r.errors); setCheck(null); return null }
    setErrors([])
    const result = checkTp(r.pack as TpPack, 6)
    setCheck(result)
    return result.ok ? r.pack as TpPack : null
  }
  const save = (e: React.FormEvent) => { e.preventDefault(); const p = validate(); if (p) onSaved(useLibrary.getState().add(p)) }

  return (
    <form style={S.stack} onSubmit={save}>
      {!initial && (
        <Choice label="Partir de" value="" onChange={model}
          options={[['', 'mon banc actuel'], ...TP_PACKS.map((p) => [p.id, `le TP « ${p.title} »`] as [string, string])]} keep />
      )}
      <p style={S.note}>{parts.length === 0 ? 'Ton banc est vide : pose d\'abord un montage, ou pars d\'un TP existant.' : `Montage : ${parts.map((p) => p.id).join(', ')}.`}</p>

      <Group title="1. Présentation" open>
        <Field label="Titre" value={draft.title} onChange={(title) => edit({ title })} />
        <Field label="Description" value={draft.description} onChange={(description) => edit({ description })} rows={2} />
        <Pair>
          <Choice label="Thème" value={draft.theme} options={THEMES.map((t) => [t, t])} onChange={(theme) => edit({ theme })} />
          <Field label="Niveau" value={draft.level} onChange={(level) => edit({ level })} />
        </Pair>
        <Pair>
          <Field label="Durée" value={draft.duration} onChange={(duration) => edit({ duration })} />
          <Field label="Auteur" value={draft.author} onChange={(author) => edit({ author })} />
        </Pair>
        <Field label="Rappel de cours" value={draft.course} onChange={(course) => edit({ course })} rows={4} />
      </Group>

      <Group title="2. Ce que l'élève règle et mesure" open>
        <Choice label="Réglage" value={chosen} options={[['.', 'choisir…'], ...controls]} onChange={choose} />
        <Pair>
          <Field label="Son symbole" value={draft.table.x} onChange={(x) => table({ x })} />
          <Field label="Son unité" value={c.unit} onChange={(unit) => edit({ control: { ...c, unit } })} />
        </Pair>
        <Pair>
          <NumberField label="Minimum" value={c.min} onChange={(min) => edit({ control: { ...c, min } })} />
          <NumberField label="Maximum" value={c.max} onChange={(max) => edit({ control: { ...c, max } })} />
          <NumberField label="Pas" value={c.step} onChange={(step) => edit({ control: { ...c, step } })} />
        </Pair>
        <Choice label="Grandeur mesurée" value={draft.measure} options={measures.map((q) => [q, QUANTITIES[q].label])} onChange={(q) => edit({ measure: q as Quantity })} />
        <Pair>
          <Field label="Son symbole" value={draft.table.y} onChange={(y) => table({ y })} />
          <NumberField label="Tolérance (%)" value={draft.table.tolerance * 100} onChange={(v) => table({ tolerance: v / 100 })} />
          <NumberField label="Mesures demandées" value={draft.table.minRows} onChange={(minRows) => table({ minRows })} />
        </Pair>
        <Field label="Loi attendue, en fonction de x (le réglage)" mono value={draft.table.law} onChange={(law) => table({ law })} />
        <details style={S.box}>
          <summary style={S.summary}>Écrire une formule</summary>
          <p style={{ ...S.text, marginTop: 8 }}>
            Utilise + − * / ^, sin, cos, tan, asin, sqrt, ln, avec les angles en degrés. Le point sert de virgule.
            x est la valeur réglée. Tu peux citer le montage :
          </p>
          <ul style={{ ...S.text, paddingLeft: 18, fontFamily: 'var(--font-mono)', fontSize: 12 }}>
            {parts.flatMap((p) => Object.entries(p.params).filter(([, v]) => typeof v === 'number').slice(0, 4).map(([k, v]) => <li key={p.id + k}>{p.id}.{k} = {String(v)}</li>))}
            {parts.length > 1 && <li>dist({parts[0].id}, {parts[1].id}) = {Math.abs(parts[1].x - parts[0].x)}</li>}
          </ul>
        </details>
      </Group>

      <Group title="3. Le graphe" open={!!initial}>
        <p style={S.text}>Choisis des axes qui donnent une droite. x est la valeur réglée, y la mesure.</p>
        <Pair>
          <Field label="Axe horizontal" mono value={draft.plot.x} onChange={(x) => plot({ x })} />
          <Field label="Son titre" value={draft.plot.xLabel} onChange={(xLabel) => plot({ xLabel })} />
        </Pair>
        <Pair>
          <Field label="Axe vertical" mono value={draft.plot.y} onChange={(y) => plot({ y })} />
          <Field label="Son titre" value={draft.plot.yLabel} onChange={(yLabel) => plot({ yLabel })} />
        </Pair>
      </Group>

      <Group title="4. Les questions" open>
        <Field label="Question de prédiction" value={draft.text.predict} onChange={(predict) => text({ predict })} />
        <Field label="Réponses proposées, une par ligne" value={options} onChange={(v) => { setOptions(v); setCheck(null) }} rows={3} />
        <NumberField label="Numéro de la bonne réponse" value={draft.text.expected + 1} onChange={(v) => text({ expected: v - 1 })} />
        <Field label="Calcul demandé après le graphe" value={draft.text.exploit} onChange={(exploit) => text({ exploit })} rows={2} />
        <Field label="Indice de calcul (facultatif)" value={draft.text.exploitHint ?? ''} onChange={(exploitHint) => text({ exploitHint })} />
        <Pair>
          <Field label="Grandeur à trouver" value={draft.text.prompt} onChange={(prompt) => text({ prompt })} />
          <Field label="Son unité" value={draft.text.unit} onChange={(unit) => text({ unit })} />
        </Pair>
        <Pair>
          <Field label="Résultat attendu (nombre ou formule)" mono value={draft.text.answer} onChange={(answer) => text({ answer })} />
          <NumberField label="Tolérance (%)" value={draft.text.tolerance * 100} onChange={(v) => text({ tolerance: v / 100 })} />
        </Pair>
      </Group>

      <Group title="5. Les consignes" open={!!initial}>
        <Field label="Observer" value={draft.text.observe} onChange={(observe) => text({ observe })} rows={2} />
        <Field label="Mesurer" value={draft.text.measure} onChange={(measure) => text({ measure })} rows={2} />
        <Field label="Bilan des mesures" value={draft.text.aligned} onChange={(aligned) => text({ aligned })} />
        <Field label="Message de réussite" value={draft.text.success} onChange={(success) => text({ success })} />
        <Field label="Conclure" value={draft.text.conclude} onChange={(conclude) => text({ conclude })} rows={2} />
      </Group>

      <Errors list={errors} />
      {check && <CheckResult check={check} x={draft.table.x} />}
      <button type="button" style={S.secondary} onClick={validate}>Contrôler avec le simulateur</button>
      <button style={S.primary}>Enregistrer le TP</button>
    </form>
  )
}

const PARAM_NAMES: Record<string, string> = {
  wavelength: 'longueur d\'onde', focalLength: 'distance focale', diameter: 'diamètre', separation: 'écart des fentes', slitWidth: 'largeur de fente',
  angle: 'angle', apexAngle: 'angle du prisme', spacing: 'traits par millimètre', temperature: 'température', line: 'niveau de départ n',
  intensity: 'intensité', beamDiameter: 'diamètre du faisceau', coneAngle: 'ouverture du faisceau', height: 'hauteur', transmittance: 'transmission',
}

const short = (v: number) => String(Number(v.toPrecision(4))).replace('.', ',')

const CheckResult: React.FC<{ check: Check; x: string }> = ({ check, x }) => (
  <div role="status">
    <p style={check.ok ? S.ok : S.error}>{check.message}</p>
    {check.rows.length > 0 && (
      <table style={S.table}>
        <thead><tr><th style={S.cell}>{x}</th><th style={S.cell}>Simulateur</th><th style={S.cell}>Loi</th></tr></thead>
        <tbody>{check.rows.map((r) => <tr key={r.x}><td style={S.cell}>{short(r.x)}</td><td style={S.cell}>{short(r.y)}</td><td style={S.cell}>{short(r.law)}</td></tr>)}</tbody>
      </table>
    )}
  </div>
)

// ─── Champs ──────────────────────────────────────────────────────

const ROW: React.CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginTop: 8 }
const SMALL: React.CSSProperties = { ...S.secondary, minHeight: 36, padding: '0 12px', fontSize: 13 }

const Errors: React.FC<{ list: string[] }> = ({ list }) => (list.length === 0 ? null : (
  <div role="alert" style={S.error}>{list.length === 1 ? list[0] : <ul style={{ margin: 0, paddingLeft: 18 }}>{list.map((e) => <li key={e}>{e}</li>)}</ul>}</div>
))
const Group: React.FC<{ title: string; open?: boolean; children: React.ReactNode }> = ({ title, open, children }) => (
  <details open={open} style={S.box}>
    <summary style={{ ...S.summary, fontWeight: 600 }}>{title}</summary>
    <div style={{ ...S.stack, marginTop: 12 }}>{children}</div>
  </details>
)
const Pair: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 12, alignItems: 'end' }}>{children}</div>
)
const Field: React.FC<{ label: string; value: string; onChange: (v: string) => void; rows?: number; mono?: boolean }> = ({ label, value, onChange, rows, mono }) => {
  const style = mono ? { ...S.input, fontFamily: 'var(--font-mono)', fontSize: 14 } : S.input
  return (
    <label style={S.field}>{label}
      {rows ? <textarea rows={rows} style={style} value={value} onChange={(e) => onChange(e.target.value)} />
        : <input style={style} value={value} spellCheck={!mono} onChange={(e) => onChange(e.target.value)} />}
    </label>
  )
}
const NumberField: React.FC<{ label: string; value: number; onChange: (v: number) => void }> = ({ label, value, onChange }) => {
  const [raw, setRaw] = useState<string | null>(null)
  const shown = raw !== null && Object.is(parseNumber(raw), value) ? raw : Number.isNaN(value) ? raw ?? '' : String(Number(value.toPrecision(8))).replace('.', ',')
  return (
    <label style={S.field}>{label}
      <input inputMode="decimal" style={S.input} value={shown} onChange={(e) => { setRaw(e.target.value); onChange(parseNumber(e.target.value)) }} />
    </label>
  )
}
// `keep` : la liste garde elle-même son choix.
const Choice: React.FC<{ label: string; value: string; options: [string, string][]; onChange: (v: string) => void; keep?: boolean }> = ({ label, value, options, onChange, keep }) => (
  <label style={S.field}>{label}
    <select style={S.input} {...(keep ? { defaultValue: value } : { value })} onChange={(e) => onChange(e.target.value)}>
      {options.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
    </select>
  </label>
)
