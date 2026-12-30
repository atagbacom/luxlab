import React, { useState } from 'react'
import { useExperienceStore } from './useExperienceStore'
import { useSimStore, type SimComponent } from '../store/useSimStore'
import { useClassStore } from '../classroom/useClassStore'
import { encodeReceipt, snapshot } from '../classroom/progress'
import { copyText } from '../classroom/copy'
import { isRowPlausible, parseNumber, plotPoints } from './answers'
import { LabPlot } from './LabPlot'
import type { MeasureRow, StepAnswer, StepQuestion, ValidationContext } from '../types'

interface ExperiencePanelProps {
  buildContext: () => ValidationContext
  // Sur téléphone, le panneau occupe le bas de l'écran au lieu de flotter.
  docked?: boolean
}

export const ExperiencePanel: React.FC<ExperiencePanelProps> = ({ buildContext, docked = false }) => {
  const {
    activeExperience: tp, engine, progress, feedback, assessmentAnswer, assessmentResult,
    goToNextStep, goToPreviousStep, closeExperience, setAnswer, setAssessmentAnswer, submitAssessment,
  } = useExperienceStore()
  const components = useSimStore((s) => s.components)
  const editComponents = useSimStore((s) => s.editComponents)
  const isRunning = useSimStore((s) => s.isRunning)
  const [folded, setFolded] = useState(false)

  if (!tp || !engine || !progress) return null

  const index = progress.currentStepIndex
  const step = tp.steps[index]
  const ctx = buildContext()
  const done = progress.completed

  return (
    <section style={docked ? S.docked : S.floating} aria-label={`TP ${tp.title}`}>
      <header style={S.header}>
        <button style={S.fold} onClick={() => setFolded((v) => !v)} aria-expanded={!folded}>
          <strong>{tp.title}</strong>
          <span style={S.muted}>
            {done ? 'Terminé' : `Étape ${index + 1} sur ${tp.steps.length} · ${step.title}`} {folded ? '▴' : '▾'}
          </span>
        </button>
        <button style={S.close} onClick={closeExperience} aria-label="Quitter le TP">×</button>
      </header>
      <div style={S.track}>
        <div style={{ ...S.fill, width: `${done ? 100 : (index / tp.steps.length) * 100}%` }} />
      </div>

      {!folded && !done && (
        <div style={S.body} key={step.id}>
          <p style={S.text}>{step.instruction}</p>

          {step.controls?.map((c) => {
            const value = c.read(components)
            return (
              <label key={c.label} style={S.control}>
                <span>{c.label} : <strong>{value} {c.unit}</strong></span>
                <input
                  type="range" min={c.min} max={c.max} step={c.step} value={value}
                  onChange={(e) => editComponents(c.write(components, Number(e.target.value)))}
                  style={S.range}
                />
              </label>
            )
          })}

          {step.question && (
            <Question
              q={step.question} ctx={ctx} answer={progress.answers?.[step.id]}
              components={components} isRunning={isRunning}
              onAnswer={(a) => setAnswer(step.id, a)}
            />
          )}

          {step.hint && (
            <details style={S.box}>
              <summary style={S.summary}>Indice</summary>
              <p style={S.text}>{step.hint}</p>
            </details>
          )}
          <details style={S.box}>
            <summary style={S.summary}>Rappel de cours</summary>
            <p style={S.text}>{tp.theory}</p>
          </details>

          {feedback.visible && (
            <p role="status" style={{ ...S.feedback, ...(feedback.type === 'success' ? S.good : S.bad) }}>{feedback.message}</p>
          )}
        </div>
      )}

      {!folded && !done && (
        <footer style={S.footer}>
          {index > 0 && <button style={S.secondary} onClick={goToPreviousStep}>Précédent</button>}
          <button style={S.primary} onClick={() => goToNextStep(buildContext())}>
            {index === tp.steps.length - 1 ? 'Terminer' : 'Continuer'}
          </button>
        </footer>
      )}

      {!folded && done && tp.finalAssessment && !assessmentResult?.correct && (
        <div style={S.body}>
          <p style={S.text}>{tp.finalAssessment.question}</p>
          <div style={S.row}>
            <input
              value={assessmentAnswer} onChange={(e) => setAssessmentAnswer(e.target.value.replace(',', '.'))}
              inputMode="decimal" aria-label="Ta réponse" style={S.input}
            />
            <span>{tp.finalAssessment.unit}</span>
            <button style={S.primary} onClick={submitAssessment}>Valider</button>
          </div>
          {assessmentResult && <p style={{ ...S.feedback, ...S.bad }}>{assessmentResult.feedback}</p>}
        </div>
      )}

      {!folded && done && (!tp.finalAssessment || assessmentResult?.correct) && <Finished />}
    </section>
  )
}

// ─── Réponses ────────────────────────────────────────────────────

const Question: React.FC<{
  q: StepQuestion; ctx: ValidationContext; answer: StepAnswer | undefined
  components: SimComponent[]; isRunning: boolean; onAnswer: (a: StepAnswer) => void
}> = ({ q, ctx, answer, components, isRunning, onAnswer }) => {
  const [draft, setDraft] = useState('')

  if (q.kind === 'choice') return (
    <fieldset style={S.fieldset}>
      <legend style={S.legend}>{q.prompt}</legend>
      {q.options.map((o) => (
        <label key={o} style={{ ...S.option, ...(answer === o ? S.optionOn : {}) }}>
          <input type="radio" name="prediction" checked={answer === o} onChange={() => onAnswer(o)} /> {o}
        </label>
      ))}
    </fieldset>
  )

  if (q.kind === 'text') return (
    <label style={S.control}>{q.prompt}
      <textarea rows={3} style={S.input} value={typeof answer === 'string' ? answer : ''} onChange={(e) => onAnswer(e.target.value)} />
    </label>
  )

  if (q.kind === 'number') return (
    <label style={S.control}>{q.prompt}
      <span style={S.row}>
        <input inputMode="decimal" style={S.input} value={typeof answer === 'string' ? answer : ''} onChange={(e) => onAnswer(e.target.value)} />
        {q.unit}
      </span>
    </label>
  )

  const rows = Array.isArray(answer) ? answer : []
  const x = q.x.read(components)
  const value = parseNumber(draft)
  const known = rows.some((r) => r.x === x)
  const add = () => {
    if (Number.isNaN(value)) return
    onAnswer([...rows.filter((r) => r.x !== x), { x, y: value }].sort((a, b) => a.x - b.x))
    setDraft('')
  }
  const unit = (u: string) => (u ? ` (${u})` : '')

  return (
    <div style={S.control}>
      <form style={S.row} onSubmit={(e) => { e.preventDefault(); add() }}>
        <span style={{ whiteSpace: 'nowrap' }}>{q.x.label} = {x} {q.x.unit} → {q.y.label} =</span>
        <input inputMode="decimal" aria-label={`${q.y.label} mesuré`} style={{ ...S.input, minWidth: 0 }} value={draft} onChange={(e) => setDraft(e.target.value)} />
        <button type="submit" style={S.secondary} disabled={!isRunning || Number.isNaN(value)}>{known ? 'Remplacer' : 'Ajouter'}</button>
      </form>
      {!isRunning && <span style={S.muted}>Lance la simulation pour mesurer.</span>}
      {rows.length > 0 && (
        <table style={S.table}>
          <thead><tr><th style={S.cell}>{q.x.label}{unit(q.x.unit)}</th><th style={S.cell}>{q.y.label}{unit(q.y.unit)}</th><th /></tr></thead>
          <tbody>
            {rows.map((r: MeasureRow) => (
              <tr key={r.x} style={isRowPlausible(q, r, ctx) ? undefined : { color: 'var(--text-warning)' }}>
                <td style={S.cell}>{String(r.x).replace('.', ',')}</td>
                <td style={S.cell}>{String(r.y).replace('.', ',')}{!isRowPlausible(q, r, ctx) && ' · à revérifier'}</td>
                <td><button style={S.remove} aria-label={`Retirer la mesure ${q.x.label} = ${r.x}`} onClick={() => onAnswer(rows.filter((o) => o !== r))}>×</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <span style={S.muted}>{rows.length} mesure{rows.length > 1 ? 's' : ''} sur {q.minRows} au minimum</span>
      <LabPlot points={plotPoints(q, rows)} xLabel={q.plot.xLabel} yLabel={q.plot.yLabel} />
    </div>
  )
}

// ─── Fin du TP ───────────────────────────────────────────────────

const Finished: React.FC = () => {
  const { activeExperience: tp, progress, closeExperience } = useExperienceStore()
  const { name, group, joined, setIdentity } = useClassStore()
  const [status, setStatus] = useState('')
  const [receipt, setReceipt] = useState('')
  if (!tp || !progress) return null

  const download = async () => {
    setStatus('Préparation du compte rendu…')
    try {
      const { downloadReport } = await import('./report')
      await downloadReport(tp, progress, { name, group })
      setStatus('Compte rendu téléchargé.')
    } catch {
      setStatus('Le compte rendu n\'a pas pu être créé. Réessaie.')
    }
  }
  const share = async () => {
    const code = encodeReceipt(snapshot(tp, progress, name))
    setReceipt(code)
    setStatus(await copyText(code) ? 'Code copié. Envoie-le à ton enseignant.' : 'Copie le code ci-dessous et envoie-le à ton enseignant.')
  }

  return (
    <div style={S.body}>
      <p style={{ ...S.feedback, ...S.good }}>TP terminé.{joined ? ' Ton enseignant le voit dans sa classe.' : ''}</p>
      <label style={S.control}>Prénom et nom
        <input style={S.input} value={name} maxLength={40} onChange={(e) => { setIdentity({ name: e.target.value }); setReceipt('') }} />
      </label>
      <label style={S.control}>Classe
        <input style={S.input} value={group} maxLength={40} onChange={(e) => setIdentity({ group: e.target.value })} />
      </label>
      <button style={S.primary} onClick={download}>Télécharger mon compte rendu (PDF)</button>
      {!joined && <button style={S.secondary} disabled={!name.trim()} onClick={share}>Copier mon code de résultat</button>}
      {receipt && <textarea readOnly rows={3} style={S.input} value={receipt} onFocus={(e) => e.target.select()} aria-label="Code de résultat" />}
      {status && <p role="status" style={S.text}>{status}</p>}
      <button style={S.secondary} onClick={closeExperience}>Fermer le TP</button>
    </div>
  )
}

const S: Record<string, React.CSSProperties> = {
  floating: { position: 'absolute', top: 12, right: 12, width: 340, maxHeight: 'calc(100% - 24px)', display: 'flex', flexDirection: 'column', background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 12, boxShadow: '0 8px 30px rgba(0,0,0,.35)', zIndex: 50, color: 'var(--text-primary)' },
  docked: { flexShrink: 0, maxHeight: '48dvh', display: 'flex', flexDirection: 'column', background: 'var(--surface-2)', borderTop: '1px solid var(--border-strong)', color: 'var(--text-primary)' },
  header: { display: 'flex', alignItems: 'stretch' },
  fold: { flex: 1, display: 'flex', flexDirection: 'column', gap: 2, padding: '10px 14px', background: 'none', border: 0, color: 'inherit', textAlign: 'left', fontSize: 14, cursor: 'pointer' },
  close: { width: 44, background: 'none', border: 0, color: 'var(--text-secondary)', fontSize: 22, cursor: 'pointer' },
  track: { height: 3, background: 'var(--border)' },
  fill: { height: '100%', background: 'var(--text-accent)' },
  body: { overflowY: 'auto', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 12, fontSize: 14 },
  text: { margin: 0, fontSize: 14, lineHeight: 1.5 },
  muted: { fontSize: 12, color: 'var(--text-secondary)' },
  control: { display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 },
  range: { width: '100%', height: 32, accentColor: 'var(--text-accent)' },
  row: { display: 'flex', alignItems: 'center', gap: 8 },
  input: { width: '100%', padding: '9px 10px', background: 'var(--surface-1)', border: '1px solid var(--border-strong)', borderRadius: 8, color: 'var(--text-primary)', fontSize: 16, fontFamily: 'inherit' },
  fieldset: { border: 0, margin: 0, padding: 0, display: 'grid', gap: 6 },
  legend: { padding: '0 0 6px', fontSize: 14 },
  option: { display: 'flex', alignItems: 'center', gap: 8, minHeight: 44, padding: '0 12px', border: '1px solid var(--border-strong)', borderRadius: 8, cursor: 'pointer' },
  optionOn: { borderColor: 'var(--text-accent)', background: 'var(--bg-accent)' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: 13 },
  cell: { textAlign: 'left', padding: '5px 6px', borderBottom: '1px solid var(--border)', fontWeight: 'inherit' },
  remove: { width: 32, height: 28, background: 'none', border: 0, color: 'var(--text-secondary)', fontSize: 16, cursor: 'pointer' },
  box: { background: 'var(--surface-1)', borderRadius: 8, padding: '8px 10px' },
  summary: { cursor: 'pointer', fontSize: 13, color: 'var(--text-accent)' },
  feedback: { margin: 0, padding: '9px 11px', borderRadius: 8, fontSize: 13, lineHeight: 1.45 },
  good: { background: 'var(--bg-success)', color: 'var(--text-success)' },
  bad: { background: 'var(--bg-warning)', color: 'var(--text-warning)' },
  footer: { display: 'flex', gap: 8, padding: '10px 14px', borderTop: '1px solid var(--border)' },
  primary: { flex: 1, minHeight: 44, padding: '0 14px', background: 'var(--text-accent)', border: 0, borderRadius: 8, color: '#0b1520', fontSize: 14, fontWeight: 600, cursor: 'pointer' },
  secondary: { minHeight: 44, padding: '0 14px', background: 'transparent', border: '1px solid var(--border-strong)', borderRadius: 8, color: 'var(--text-primary)', fontSize: 13, cursor: 'pointer' },
}
