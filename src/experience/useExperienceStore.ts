import { create } from 'zustand'
import { createExperienceEngine } from './ExperienceEngine'
import type { ExperienceEngine } from './ExperienceEngine'
import type { ExperienceDef, ValidationContext, ExperienceProgress } from '../types'

interface FeedbackState {
  message: string
  type:    'success' | 'error' | 'info'
  visible: boolean
}

interface ExperienceStore {
  // Expérience active
  activeExperience: ExperienceDef | null
  engine:           ExperienceEngine | null

  // UI
  feedback: FeedbackState

  // Évaluation finale
  assessmentAnswer:  string
  assessmentResult:  { correct: boolean; feedback: string } | null
  showAssessment:    boolean

  // Actions
  startExperience:  (def: ExperienceDef) => void
  checkStep:        (ctx: ValidationContext) => void
  goToNextStep:     (ctx: ValidationContext) => void
  goToPreviousStep: () => void
  closeExperience:  () => void
  dismissFeedback:  () => void

  setAssessmentAnswer: (value: string) => void
  submitAssessment:    () => void

  // Lecture
  getProgress: () => ExperienceProgress | null
}

export const useExperienceStore = create<ExperienceStore>((set, get) => ({
  activeExperience: null,
  engine:           null,

  feedback: { message: '', type: 'info', visible: false },

  assessmentAnswer: '',
  assessmentResult: null,
  showAssessment:   false,

  // ── Démarrer une expérience ───────────────────────────────────

  startExperience: (def) => {
    const engine = createExperienceEngine(def)
    set({
      activeExperience: def,
      engine,
      feedback:          { message: '', type: 'info', visible: false },
      assessmentAnswer:  '',
      assessmentResult:  null,
      showAssessment:    false,
    })
  },

  // ── Vérifier l'étape courante sans avancer ────────────────────

  checkStep: (ctx) => {
    const { engine } = get()
    if (!engine) return

    const result = engine.checkCurrentStep(ctx)
    set({
      feedback: {
        message: result.message,
        type:    result.valid ? 'success' : 'error',
        visible: true,
      },
    })
  },

  // ── Avancer si l'étape est validée ────────────────────────────

  goToNextStep: (ctx) => {
    const { engine } = get()
    if (!engine) return

    const result = engine.advance(ctx)

    set({
      feedback: {
        message: result.message,
        type:    result.advanced ? 'success' : 'error',
        visible: true,
      },
      showAssessment: result.completed,
    })

    // Force re-render en clonant l'engine wrapper (l'engine interne
    // mute son état, on déclenche juste un re-render React)
    set((s) => ({ engine: s.engine }))
  },

  goToPreviousStep: () => {
    const { engine } = get()
    if (!engine) return
    engine.goBack()
    set((s) => ({ engine: s.engine, feedback: { ...s.feedback, visible: false } }))
  },

  closeExperience: () => {
    set({
      activeExperience: null,
      engine:           null,
      feedback:          { message: '', type: 'info', visible: false },
      showAssessment:    false,
    })
  },

  dismissFeedback: () => {
    set((s) => ({ feedback: { ...s.feedback, visible: false } }))
  },

  // ── Évaluation finale ──────────────────────────────────────────

  setAssessmentAnswer: (value) => set({ assessmentAnswer: value }),

  submitAssessment: () => {
    const { engine, assessmentAnswer } = get()
    if (!engine) return

    const result = engine.submitAssessment(assessmentAnswer)
    if (result) {
      set({ assessmentResult: result })
    }
  },

  // ── Lecture de la progression ──────────────────────────────────

  getProgress: () => {
    const { engine } = get()
    return engine?.getProgress() ?? null
  },
}))
