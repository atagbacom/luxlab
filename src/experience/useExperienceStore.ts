import { create } from 'zustand'
import { createExperienceEngine } from './ExperienceEngine'
import type { ExperienceEngine } from './ExperienceEngine'
import { useSimStore, type SimComponent } from '../store/useSimStore'
import type { ExperienceDef, ValidationContext, ExperienceProgress, StepAnswer } from '../types'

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

  // Copie de la progression : l'engine mute son état, React a besoin
  // d'une nouvelle référence pour se mettre à jour.
  progress:         ExperienceProgress | null
  // Montage de l'utilisateur, rendu à la fermeture du TP.
  savedComponents:  SimComponent[] | null

  // Évaluation finale
  assessmentAnswer:  string
  assessmentResult:  { correct: boolean; feedback: string } | null
  showAssessment:    boolean

  // Actions
  startExperience:  (def: ExperienceDef, saved?: SavedTp) => void
  checkStep:        (ctx: ValidationContext) => void
  goToNextStep:     (ctx: ValidationContext) => void
  goToPreviousStep: () => void
  closeExperience:  () => void
  dismissFeedback:  () => void
  setAnswer:        (stepId: number, answer: StepAnswer) => void

  setAssessmentAnswer: (value: string) => void
  submitAssessment:    () => void

  // Lecture
  getProgress: () => ExperienceProgress | null
}

// Android ferme souvent les onglets en arrière-plan : le TP en cours est
// gardé sur l'appareil et repris au retour.
const KEY = 'luxlab:tp'
export interface SavedTp { progress: ExperienceProgress; savedComponents: SimComponent[] | null }

export function resumeExperience(defs: ExperienceDef[]): void {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as SavedTp | null
    const def = defs.find((d) => d.id === saved?.progress?.experienceId)
    if (saved && def?.steps[saved.progress.currentStepIndex]) useExperienceStore.getState().startExperience(def, saved)
  } catch { /* stockage refusé ou illisible : on repart sans TP */ }
}

export const useExperienceStore = create<ExperienceStore>((set, get) => ({
  activeExperience: null,
  engine:           null,
  progress:         null,
  savedComponents:  null,

  feedback: { message: '', type: 'info', visible: false },

  assessmentAnswer: '',
  assessmentResult: null,
  showAssessment:   false,

  // ── Démarrer une expérience ───────────────────────────────────

  startExperience: (def, saved) => {
    const engine = createExperienceEngine(def, saved?.progress)
    const sim = useSimStore.getState()
    const savedComponents = saved?.savedComponents ?? get().savedComponents ?? sim.components
    if (def.components) {
      sim.loadComponents(structuredClone(def.components))
      sim.setSim(false)
    }
    set({
      savedComponents: def.components ? savedComponents : null,
      progress:        engine.getProgress(),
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
      progress: engine.getProgress(),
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
      progress: engine.getProgress(),
      feedback: {
        message: result.message,
        type:    result.advanced ? 'success' : 'error',
        visible: true,
      },
      showAssessment: result.completed,
    })
  },

  goToPreviousStep: () => {
    const { engine } = get()
    if (!engine) return
    engine.goBack()
    set((s) => ({ progress: engine.getProgress(), feedback: { ...s.feedback, visible: false } }))
  },

  setAnswer: (stepId, answer) => {
    const { engine } = get()
    if (!engine) return
    engine.setAnswer(stepId, answer)
    set((s) => ({ progress: engine.getProgress(), feedback: { ...s.feedback, visible: false } }))
  },

  closeExperience: () => {
    const { savedComponents } = get()
    if (savedComponents) {
      useSimStore.getState().setSim(false)
      useSimStore.getState().loadComponents(savedComponents)
    }
    set({
      progress:         null,
      savedComponents:  null,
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
      set({ assessmentResult: result, progress: engine.getProgress() })
    }
  },

  // ── Lecture de la progression ──────────────────────────────────

  getProgress: () => {
    const { engine } = get()
    return engine?.getProgress() ?? null
  },
}))

useExperienceStore.subscribe((s, before) => {
  if (s.progress === before.progress) return
  try {
    if (s.progress) localStorage.setItem(KEY, JSON.stringify({ progress: s.progress, savedComponents: s.savedComponents }))
    else localStorage.removeItem(KEY)
  } catch { /* stockage plein ou refusé */ }
})
