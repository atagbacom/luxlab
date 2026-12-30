// ─── ExperienceEngine.ts ─────────────────────────────────────────
// FIX v1 critique : les ExperienceDef existaient comme objets JSON
// déclaratifs dans les plugins (geo-optics, wave-optics...) mais
// AUCUN moteur ne les évaluait jamais. Le système de TP guidés
// n'existait que sur le papier — un utilisateur ne pouvait jamais
// valider une étape ni recevoir de feedback.
//
// Ce module évalue récursivement les ValidationRule contre l'état
// courant de l'application (composants, simulation, mesures) et
// pilote la progression d'une ExperienceDef étape par étape.

import {
  SIMPLE_VALIDATORS,
  validateAll,
  validateAny,
} from './validators'
import type {
  ExperienceDef,
  ExperienceStep,
  ExperienceProgress,
  ValidationRule,
  ValidationContext,
  FinalAssessment,
  StepAnswer,
} from '../types'
import { checkAnswer } from './answers'

// ─── Évaluation récursive d'une règle ──────────────────────────────

export function evaluateRule(rule: ValidationRule, ctx: ValidationContext): boolean {
  if (rule.type === 'all') {
    return validateAll(rule, ctx, evaluateRule)
  }
  if (rule.type === 'any') {
    return validateAny(rule, ctx, evaluateRule)
  }

  const validator = SIMPLE_VALIDATORS[rule.type]
  if (!validator) {
    console.warn(`[ExperienceEngine] Type de règle inconnu: ${rule.type}`)
    return false
  }

  return validator(rule, ctx)
}

// ─── Validation d'une étape complète ───────────────────────────────

export function validateStep(step: ExperienceStep, ctx: ValidationContext): boolean {
  return evaluateRule(step.validate, ctx)
}

// ─── Validation de l'évaluation finale ─────────────────────────────

export interface AssessmentCheckResult {
  correct:  boolean
  feedback: string
}

export function checkFinalAssessment(
  assessment: FinalAssessment,
  userAnswer: number | string
): AssessmentCheckResult {
  if (assessment.type === 'numeric') {
    const expected  = Number(assessment.answer)
    const given     = Number(userAnswer)
    const tolerance = assessment.tolerance ?? expected * 0.05   // 5% par défaut

    if (Number.isNaN(given)) {
      return { correct: false, feedback: 'Réponse invalide — entre un nombre.' }
    }

    const error = Math.abs(given - expected)
    const correct = error <= tolerance

    return {
      correct,
      feedback: correct
        ? 'Correct !'
        : `Réponse attendue : ${expected}${assessment.unit ?? ''} (± ${tolerance.toFixed(2)}). ` +
          `Tu as proposé ${given}${assessment.unit ?? ''}.`,
    }
  }

  // type === 'choice'
  const correct = String(userAnswer).trim().toLowerCase()
    === String(assessment.answer).trim().toLowerCase()

  return {
    correct,
    feedback: correct ? 'Correct !' : `Réponse attendue : ${assessment.answer}`,
  }
}

// ─── Classe ExperienceEngine — pilote une expérience en cours ────

export class ExperienceEngine {
  private experience: ExperienceDef
  private progress:   ExperienceProgress

  constructor(experience: ExperienceDef, initialProgress?: Partial<ExperienceProgress>) {
    this.experience = experience
    this.progress = {
      experienceId:     experience.id,
      currentStepIndex: 0,
      stepResults:      {},
      completed:        false,
      ...initialProgress,
    }
  }

  // ── Étape courante ──────────────────────────────────────────────

  get currentStep(): ExperienceStep | null {
    return this.experience.steps[this.progress.currentStepIndex] ?? null
  }

  get isLastStep(): boolean {
    return this.progress.currentStepIndex === this.experience.steps.length - 1
  }

  get progressPercent(): number {
    const total = this.experience.steps.length
    if (total === 0) return 0
    return Math.round((this.progress.currentStepIndex / total) * 100)
  }

  // ── Vérifier l'étape courante contre l'état applicatif ─────────

  checkCurrentStep(ctx: ValidationContext): {
    valid:   boolean
    message: string
  } {
    const step = this.currentStep
    if (!step) {
      return { valid: false, message: 'Aucune étape active.' }
    }

    const montageOk = validateStep(step, ctx)
    const answer = step.question
      ? checkAnswer(step.question, this.progress.answers?.[step.id], ctx)
      : { valid: true, message: '' }
    const valid = montageOk && answer.valid
    this.progress.stepResults[step.id] = valid

    if (montageOk && !answer.valid) return { valid, message: answer.message }
    return {
      valid,
      message: valid ? step.onSuccess : step.onError,
    }
  }

  // ── Avancer à l'étape suivante (si l'étape courante est validée) ─

  advance(ctx: ValidationContext): {
    advanced: boolean
    message:  string
    completed: boolean
  } {
    const check = this.checkCurrentStep(ctx)

    if (!check.valid) {
      const step = this.currentStep
      if (step) {
        const failed = this.progress.failedAttempts ??= {}
        failed[step.id] = (failed[step.id] ?? 0) + 1
      }
      return { advanced: false, message: check.message, completed: false }
    }

    if (this.isLastStep) {
      this.progress.completed = true
      return {
        advanced:  true,
        message:   check.message,
        completed: true,
      }
    }

    this.progress.currentStepIndex += 1
    return { advanced: true, message: check.message, completed: false }
  }

  // ── Enregistrer la réponse de l'élève à l'étape courante ────────

  setAnswer(stepId: number, answer: StepAnswer): void {
    this.progress.answers = { ...this.progress.answers, [stepId]: answer }
  }

  // ── Revenir à l'étape précédente ────────────────────────────────

  goBack(): boolean {
    if (this.progress.currentStepIndex === 0) return false
    this.progress.currentStepIndex -= 1
    return true
  }

  // ── Soumettre la réponse à l'évaluation finale ──────────────────

  submitAssessment(answer: number | string): AssessmentCheckResult | null {
    if (!this.experience.finalAssessment) return null

    const result = checkFinalAssessment(this.experience.finalAssessment, answer)
    this.progress.assessmentAnswer  = answer
    this.progress.assessmentCorrect = result.correct

    return result
  }

  // ── Snapshot de la progression (pour persistence) ───────────────

  getProgress(): ExperienceProgress {
    return { ...this.progress }
  }

  reset(): void {
    this.progress = {
      experienceId:     this.experience.id,
      currentStepIndex: 0,
      stepResults:      {},
      completed:        false,
    }
  }
}

// ─── Factory ─────────────────────────────────────────────────────

export function createExperienceEngine(
  experience: ExperienceDef,
  initialProgress?: Partial<ExperienceProgress>
): ExperienceEngine {
  return new ExperienceEngine(experience, initialProgress)
}
