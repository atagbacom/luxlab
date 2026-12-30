import React from 'react'
import { useExperienceStore } from './useExperienceStore'
import type { ValidationContext } from '../types'

// ─── Props ───────────────────────────────────────────────────────
interface ExperiencePanelProps {
  buildContext: () => ValidationContext   // fournit l'état courant (components, isRunning, measurements, scale)
  onClose?:     () => void
}

// ─── Composant ───────────────────────────────────────────────────
export const ExperiencePanel: React.FC<ExperiencePanelProps> = ({
  buildContext, onClose,
}) => {
  const {
    activeExperience, engine, feedback,
    assessmentAnswer, assessmentResult, showAssessment,
    checkStep, goToNextStep, goToPreviousStep, closeExperience,
    setAssessmentAnswer, submitAssessment,
  } = useExperienceStore()

  if (!activeExperience || !engine) return null

  const currentStep = engine.currentStep
  const progress    = engine.progressPercent
  const stepIndex   = engine.getProgress().currentStepIndex
  const totalSteps  = activeExperience.steps.length

  const handleCheck = () => checkStep(buildContext())
  const handleNext  = () => goToNextStep(buildContext())

  const handleClose = () => {
    closeExperience()
    onClose?.()
  }

  return (
    <div style={styles.panel}>

      {/* En-tête */}
      <div style={styles.header}>
        <div>
          <div style={styles.title}>{activeExperience.title}</div>
          {activeExperience.estimatedDuration && (
            <div style={styles.duration}>⏱ {activeExperience.estimatedDuration}</div>
          )}
        </div>
        <button style={styles.closeBtn} onClick={handleClose}>×</button>
      </div>

      {/* Barre de progression */}
      <div style={styles.progressBar}>
        <div style={{ ...styles.progressFill, width: `${progress}%` }} />
      </div>
      <div style={styles.progressLabel}>
        Étape {stepIndex + 1} / {totalSteps}
      </div>

      {/* Contenu — soit étape courante, soit évaluation finale */}
      {!showAssessment && currentStep && (
        <div style={styles.stepContent}>
          <div style={styles.stepTitle}>{currentStep.title}</div>
          <div style={styles.instruction}>{currentStep.instruction}</div>

          {currentStep.hint && (
            <details style={styles.hintBox}>
              <summary style={styles.hintSummary}>Indice</summary>
              <div style={styles.hintText}>{currentStep.hint}</div>
            </details>
          )}

          {/* Feedback de validation */}
          {feedback.visible && (
            <div style={{
              ...styles.feedback,
              ...(feedback.type === 'success' ? styles.feedbackSuccess : styles.feedbackError),
            }}>
              {feedback.type === 'success' ? '✓ ' : '✕ '}
              {feedback.message}
            </div>
          )}

          {/* Actions */}
          <div style={styles.actions}>
            {stepIndex > 0 && (
              <button style={styles.btnSecondary} onClick={goToPreviousStep}>
                ← Précédent
              </button>
            )}
            <button style={styles.btnGhost} onClick={handleCheck}>
              Vérifier
            </button>
            <button style={styles.btnPrimary} onClick={handleNext}>
              {stepIndex === totalSteps - 1 ? 'Terminer →' : 'Suivant →'}
            </button>
          </div>
        </div>
      )}

      {/* Évaluation finale */}
      {showAssessment && activeExperience.finalAssessment && (
        <div style={styles.stepContent}>
          <div style={styles.stepTitle}>Évaluation finale</div>
          <div style={styles.instruction}>
            {activeExperience.finalAssessment.question}
          </div>

          {activeExperience.finalAssessment.hint && (
            <details style={styles.hintBox}>
              <summary style={styles.hintSummary}>Indice</summary>
              <div style={styles.hintText}>{activeExperience.finalAssessment.hint}</div>
            </details>
          )}

          <div style={styles.answerRow}>
            <input
              type={activeExperience.finalAssessment.type === 'numeric' ? 'number' : 'text'}
              value={assessmentAnswer}
              onChange={(e) => setAssessmentAnswer(e.target.value)}
              placeholder="Ta réponse…"
              style={styles.answerInput}
            />
            {activeExperience.finalAssessment.unit && (
              <span style={styles.unitLabel}>{activeExperience.finalAssessment.unit}</span>
            )}
          </div>

          {assessmentResult && (
            <div style={{
              ...styles.feedback,
              ...(assessmentResult.correct ? styles.feedbackSuccess : styles.feedbackError),
            }}>
              {assessmentResult.correct ? '✓ ' : '✕ '}
              {assessmentResult.feedback}
            </div>
          )}

          <div style={styles.actions}>
            <button style={styles.btnPrimary} onClick={submitAssessment}>
              Valider la réponse
            </button>
          </div>

          {assessmentResult?.correct && (
            <button style={styles.btnSuccess} onClick={handleClose}>
              TP terminé — Fermer
            </button>
          )}
        </div>
      )}

      {/* Théorie repliable */}
      <details style={styles.theoryBox}>
        <summary style={styles.theorySummary}>Rappel théorique</summary>
        <div style={styles.theoryText}>{activeExperience.theory}</div>
      </details>
    </div>
  )
}

// ─── Styles ──────────────────────────────────────────────────────
const styles: Record<string, React.CSSProperties> = {
  panel: {
    position: 'absolute',
    top: '16px',
    right: '16px',
    width: '320px',
    maxHeight: 'calc(100% - 32px)',
    overflowY: 'auto',
    background: 'var(--surface-2)',
    border: '0.5px solid var(--border)',
    borderRadius: '14px',
    boxShadow: '0 12px 40px rgba(0,0,0,0.5)',
    zIndex: 50,
    display: 'flex',
    flexDirection: 'column',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    padding: '14px 14px 10px',
  },
  title: {
    fontSize: '14px',
    fontWeight: 500,
    color: 'var(--text-primary)',
  },
  duration: {
    fontSize: '11px',
    color: 'var(--text-secondary)',
    marginTop: '2px',
  },
  closeBtn: {
    background: 'none',
    border: 'none',
    color: 'var(--text-secondary)',
    fontSize: '18px',
    cursor: 'pointer',
    lineHeight: 1,
    padding: '0 4px',
  },
  progressBar: {
    height: '3px',
    background: 'var(--surface-1)',
    margin: '0 14px',
    borderRadius: '2px',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    background: 'var(--text-accent)',
    transition: 'width .3s ease',
  },
  progressLabel: {
    fontSize: '11px',
    color: 'var(--text-secondary)',
    padding: '4px 14px 10px',
  },
  stepContent: {
    padding: '0 14px 14px',
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
  },
  stepTitle: {
    fontSize: '13px',
    fontWeight: 500,
    color: 'var(--text-primary)',
  },
  instruction: {
    fontSize: '12px',
    color: 'var(--text-secondary)',
    lineHeight: 1.6,
  },
  hintBox: {
    background: 'var(--surface-1)',
    borderRadius: '8px',
    padding: '8px 10px',
  },
  hintSummary: {
    fontSize: '11px',
    color: 'var(--text-accent)',
    cursor: 'pointer',
  },
  hintText: {
    fontSize: '12px',
    color: 'var(--text-secondary)',
    marginTop: '6px',
    lineHeight: 1.5,
  },
  feedback: {
    fontSize: '12px',
    padding: '8px 10px',
    borderRadius: '7px',
    lineHeight: 1.5,
  },
  feedbackSuccess: {
    background: 'var(--bg-success)',
    color: 'var(--text-success)',
  },
  feedbackError: {
    background: 'var(--bg-danger)',
    color: 'var(--text-danger)',
  },
  actions: {
    display: 'flex',
    gap: '6px',
  },
  btnPrimary: {
    flex: 1,
    padding: '8px',
    background: 'var(--bg-accent)',
    border: 'none',
    borderRadius: '7px',
    color: 'var(--text-accent)',
    fontSize: '12px',
    fontWeight: 500,
    cursor: 'pointer',
  },
  btnSecondary: {
    padding: '8px 12px',
    background: 'transparent',
    border: '0.5px solid var(--border)',
    borderRadius: '7px',
    color: 'var(--text-secondary)',
    fontSize: '12px',
    cursor: 'pointer',
  },
  btnGhost: {
    padding: '8px 12px',
    background: 'var(--surface-1)',
    border: 'none',
    borderRadius: '7px',
    color: 'var(--text-secondary)',
    fontSize: '12px',
    cursor: 'pointer',
  },
  btnSuccess: {
    padding: '8px',
    background: 'var(--bg-success)',
    border: 'none',
    borderRadius: '7px',
    color: 'var(--text-success)',
    fontSize: '12px',
    fontWeight: 500,
    cursor: 'pointer',
  },
  answerRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
  },
  answerInput: {
    flex: 1,
    padding: '8px 10px',
    background: 'var(--surface-1)',
    border: '0.5px solid var(--border)',
    borderRadius: '7px',
    color: 'var(--text-primary)',
    fontSize: '13px',
    outline: 'none',
  },
  unitLabel: {
    fontSize: '12px',
    color: 'var(--text-secondary)',
  },
  theoryBox: {
    margin: '0 14px 14px',
    background: 'var(--surface-1)',
    borderRadius: '8px',
    padding: '8px 10px',
  },
  theorySummary: {
    fontSize: '11px',
    color: 'var(--text-secondary)',
    cursor: 'pointer',
  },
  theoryText: {
    fontSize: '12px',
    color: 'var(--text-secondary)',
    marginTop: '8px',
    lineHeight: 1.6,
    whiteSpace: 'pre-line',
  },
}
