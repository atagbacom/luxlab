// ─── ExperienceEngine.test.ts ─────────────────────────────────────
// Tests unitaires pour le moteur de validation des TP guidés.
// FIX v1 : ce moteur n'existait pas — ces tests valident toute
// la logique métier qui était absente.

import { describe, it, expect, beforeEach } from 'vitest'
import { ExperienceEngine, evaluateRule, checkFinalAssessment } from '../experience/ExperienceEngine'
import type { ValidationContext, ExperienceDef, ValidationRule } from '../types'

// ─── Contexte de test helper ──────────────────────────────────────

function makeContext(overrides: Partial<ValidationContext> = {}): ValidationContext {
  return {
    components:   [],
    isRunning:    false,
    measurements: [],
    scale:        1.0,   // 1mm/px
    ...overrides,
  }
}

function makeComponent(type: string, params: Record<string, unknown> = {}) {
  return { id: `${type}-1`, type, params }
}

// ─── ExperienceDef de test ────────────────────────────────────────

const YOUNG_EXP: ExperienceDef = {
  id:         'test-young',
  title:      'TP Young de test',
  description:'Test',
  objectives: [],
  theory:     'Théorie de Young.',
  steps: [
    {
      id:          1,
      title:       'Placer une source',
      instruction: 'Glisse une source lumineuse.',
      validate:    { type: 'component-exists', componentType: 'source' },
      onSuccess:   'Source placée !',
      onError:     'Ajoute une source.',
    },
    {
      id:          2,
      title:       'Configurer λ',
      instruction: 'Règle λ entre 620 et 650 nm.',
      validate: {
        type: 'param-range', componentType: 'source',
        param: 'wavelength', min: 620, max: 650,
      },
      onSuccess: 'λ correct.',
      onError:   'λ doit être entre 620 et 650 nm.',
    },
    {
      id:          3,
      title:       'Lancer la simulation',
      instruction: 'Lance la simulation.',
      validate:    { type: 'simulation-running' },
      onSuccess:   'Simulation active.',
      onError:     'Lance la simulation.',
    },
  ],
  finalAssessment: {
    question:  'Calcule i pour λ=632nm, D=300mm, d=0.5mm.',
    type:      'numeric',
    answer:    0.3792,
    tolerance: 0.02,
    unit:      'mm',
    hint:      'i = λD/d',
  },
}

// ══════════════════════════════════════════════════════════════════
// Tests des validateurs individuels
// ══════════════════════════════════════════════════════════════════

describe('evaluateRule — component-exists', () => {
  it('retourne true si le composant existe', () => {
    const ctx = makeContext({ components: [makeComponent('source')] })
    const rule: ValidationRule = { type: 'component-exists', componentType: 'source' }
    expect(evaluateRule(rule, ctx)).toBe(true)
  })

  it('retourne false si le composant est absent', () => {
    const ctx = makeContext({ components: [] })
    const rule: ValidationRule = { type: 'component-exists', componentType: 'source' }
    expect(evaluateRule(rule, ctx)).toBe(false)
  })

  it('ignore les composants d\'un type différent', () => {
    const ctx = makeContext({ components: [makeComponent('lens')] })
    const rule: ValidationRule = { type: 'component-exists', componentType: 'source' }
    expect(evaluateRule(rule, ctx)).toBe(false)
  })
})

describe('evaluateRule — param-range', () => {
  it('valide un paramètre dans la plage', () => {
    const ctx = makeContext({
      components: [makeComponent('source', { wavelength: 635 })],
    })
    const rule: ValidationRule = {
      type: 'param-range', componentType: 'source',
      param: 'wavelength', min: 620, max: 650,
    }
    expect(evaluateRule(rule, ctx)).toBe(true)
  })

  it('rejette un paramètre en dessous de la plage', () => {
    const ctx = makeContext({
      components: [makeComponent('source', { wavelength: 550 })],
    })
    const rule: ValidationRule = {
      type: 'param-range', componentType: 'source',
      param: 'wavelength', min: 620, max: 650,
    }
    expect(evaluateRule(rule, ctx)).toBe(false)
  })

  it('accepte la valeur exactement sur la borne min', () => {
    const ctx = makeContext({
      components: [makeComponent('source', { wavelength: 620 })],
    })
    const rule: ValidationRule = {
      type: 'param-range', componentType: 'source',
      param: 'wavelength', min: 620, max: 650,
    }
    expect(evaluateRule(rule, ctx)).toBe(true)
  })

  it('retourne false si le composant est absent', () => {
    const ctx = makeContext({ components: [] })
    const rule: ValidationRule = {
      type: 'param-range', componentType: 'source',
      param: 'wavelength', min: 620, max: 650,
    }
    expect(evaluateRule(rule, ctx)).toBe(false)
  })

  it('retourne false si le param n\'est pas un nombre', () => {
    const ctx = makeContext({
      components: [makeComponent('source', { wavelength: 'rouge' })],
    })
    const rule: ValidationRule = {
      type: 'param-range', componentType: 'source',
      param: 'wavelength', min: 620, max: 650,
    }
    expect(evaluateRule(rule, ctx)).toBe(false)
  })
})

describe('evaluateRule — param-equals', () => {
  it('valide une égalité exacte', () => {
    const ctx = makeContext({
      components: [makeComponent('lens', { focalLength: 50 })],
    })
    const rule: ValidationRule = {
      type: 'param-equals', componentType: 'lens',
      param: 'focalLength', value: 50,
    }
    expect(evaluateRule(rule, ctx)).toBe(true)
  })

  it('valide avec tolérance', () => {
    const ctx = makeContext({
      components: [makeComponent('lens', { focalLength: 51 })],
    })
    const rule: ValidationRule = {
      type: 'param-equals', componentType: 'lens',
      param: 'focalLength', value: 50, tolerance: 2,
    }
    expect(evaluateRule(rule, ctx)).toBe(true)
  })

  it('rejette hors tolérance', () => {
    const ctx = makeContext({
      components: [makeComponent('lens', { focalLength: 55 })],
    })
    const rule: ValidationRule = {
      type: 'param-equals', componentType: 'lens',
      param: 'focalLength', value: 50, tolerance: 2,
    }
    expect(evaluateRule(rule, ctx)).toBe(false)
  })
})

describe('evaluateRule — simulation-running', () => {
  it('retourne true si la simulation tourne', () => {
    const ctx = makeContext({ isRunning: true })
    const rule: ValidationRule = { type: 'simulation-running' }
    expect(evaluateRule(rule, ctx)).toBe(true)
  })

  it('retourne false si la simulation est arrêtée', () => {
    const ctx = makeContext({ isRunning: false })
    const rule: ValidationRule = { type: 'simulation-running' }
    expect(evaluateRule(rule, ctx)).toBe(false)
  })
})

describe('evaluateRule — measure-value', () => {
  it('valide une mesure dans la tolérance', () => {
    const ctx = makeContext({
      measurements: [{
        id: 'm1', type: 'distance',
        points: [{ x: 0, y: 0 }, { x: 10, y: 0 }],
        valuePx: 10, valueMm: 0.38,
        createdAt: Date.now(),
      }],
    })
    const rule: ValidationRule = {
      type: 'measure-value', measureType: 'distance',
      expectedMm: 0.38, tolerance: 0.05,
    }
    expect(evaluateRule(rule, ctx)).toBe(true)
  })

  it('rejette si aucune mesure n\'existe', () => {
    const ctx = makeContext({ measurements: [] })
    const rule: ValidationRule = {
      type: 'measure-value', measureType: 'distance',
      expectedMm: 0.38, tolerance: 0.05,
    }
    expect(evaluateRule(rule, ctx)).toBe(false)
  })

  it('rejette une mesure trop éloignée', () => {
    const ctx = makeContext({
      measurements: [{
        id: 'm1', type: 'distance',
        points: [{ x: 0, y: 0 }, { x: 10, y: 0 }],
        valuePx: 10, valueMm: 1.5,   // loin de 0.38
        createdAt: Date.now(),
      }],
    })
    const rule: ValidationRule = {
      type: 'measure-value', measureType: 'distance',
      expectedMm: 0.38, tolerance: 0.1,
    }
    expect(evaluateRule(rule, ctx)).toBe(false)
  })
})

describe('evaluateRule — all', () => {
  it('valide si toutes les conditions sont vraies', () => {
    const ctx = makeContext({
      components: [makeComponent('source', { wavelength: 635 })],
      isRunning: true,
    })
    const rule: ValidationRule = {
      type: 'all',
      conditions: [
        { type: 'component-exists', componentType: 'source' },
        { type: 'simulation-running' },
      ],
    }
    expect(evaluateRule(rule, ctx)).toBe(true)
  })

  it('rejette si une condition est fausse', () => {
    const ctx = makeContext({
      components: [makeComponent('source', { wavelength: 635 })],
      isRunning: false,   // ← faux
    })
    const rule: ValidationRule = {
      type: 'all',
      conditions: [
        { type: 'component-exists', componentType: 'source' },
        { type: 'simulation-running' },
      ],
    }
    expect(evaluateRule(rule, ctx)).toBe(false)
  })

  it('rejette si la liste de conditions est vide', () => {
    const rule: ValidationRule = { type: 'all', conditions: [] }
    expect(evaluateRule(rule, makeContext())).toBe(false)
  })
})

describe('evaluateRule — any', () => {
  it('valide si au moins une condition est vraie', () => {
    const ctx = makeContext({
      components: [makeComponent('source')],
      isRunning: false,
    })
    const rule: ValidationRule = {
      type: 'any',
      conditions: [
        { type: 'component-exists', componentType: 'source' },   // true
        { type: 'simulation-running' },                            // false
      ],
    }
    expect(evaluateRule(rule, ctx)).toBe(true)
  })

  it('rejette si toutes les conditions sont fausses', () => {
    const ctx = makeContext({ components: [], isRunning: false })
    const rule: ValidationRule = {
      type: 'any',
      conditions: [
        { type: 'component-exists', componentType: 'source' },
        { type: 'simulation-running' },
      ],
    }
    expect(evaluateRule(rule, ctx)).toBe(false)
  })
})

// ══════════════════════════════════════════════════════════════════
// Tests ExperienceEngine — progression complète
// ══════════════════════════════════════════════════════════════════

describe('ExperienceEngine — progression', () => {
  let engine: ExperienceEngine

  beforeEach(() => {
    engine = new ExperienceEngine(YOUNG_EXP)
  })

  it('démarre à l\'étape 0', () => {
    expect(engine.currentStep?.id).toBe(1)
    expect(engine.getProgress().currentStepIndex).toBe(0)
  })

  it('ne peut pas avancer si l\'étape n\'est pas validée', () => {
    const ctx = makeContext({ components: [] })   // pas de source → étape 1 échoue
    const result = engine.advance(ctx)
    expect(result.advanced).toBe(false)
    expect(engine.getProgress().currentStepIndex).toBe(0)
  })

  it('avance si l\'étape est validée', () => {
    const ctx = makeContext({
      components: [makeComponent('source')],
    })
    const result = engine.advance(ctx)
    expect(result.advanced).toBe(true)
    expect(engine.getProgress().currentStepIndex).toBe(1)
  })

  it('retourne le message onSuccess quand l\'étape est validée', () => {
    const ctx = makeContext({ components: [makeComponent('source')] })
    const result = engine.advance(ctx)
    expect(result.message).toBe('Source placée !')
  })

  it('retourne le message onError quand l\'étape échoue', () => {
    const ctx = makeContext({ components: [] })
    const result = engine.advance(ctx)
    expect(result.message).toBe('Ajoute une source.')
  })

  it('peut reculer à l\'étape précédente', () => {
    const ctx = makeContext({ components: [makeComponent('source')] })
    engine.advance(ctx)   // avance à l'étape 2
    engine.goBack()
    expect(engine.getProgress().currentStepIndex).toBe(0)
  })

  it('ne recule pas avant l\'étape 0', () => {
    const result = engine.goBack()
    expect(result).toBe(false)
    expect(engine.getProgress().currentStepIndex).toBe(0)
  })

  it('se réinitialise correctement', () => {
    const ctx = makeContext({ components: [makeComponent('source')] })
    engine.advance(ctx)
    engine.reset()
    expect(engine.getProgress().currentStepIndex).toBe(0)
    expect(engine.getProgress().completed).toBe(false)
  })

  it('complète l\'expérience à la dernière étape', () => {
    const ctxStep1 = makeContext({ components: [makeComponent('source')] })
    engine.advance(ctxStep1)

    const ctxStep2 = makeContext({
      components: [makeComponent('source', { wavelength: 635 })],
    })
    engine.advance(ctxStep2)

    const ctxStep3 = makeContext({
      components: [makeComponent('source', { wavelength: 635 })],
      isRunning: true,
    })
    const result = engine.advance(ctxStep3)
    expect(result.completed).toBe(true)
    expect(engine.getProgress().completed).toBe(true)
  })

  it('calcule correctement le pourcentage de progression', () => {
    expect(engine.progressPercent).toBe(0)   // étape 0/3

    const ctx = makeContext({ components: [makeComponent('source')] })
    engine.advance(ctx)
    expect(engine.progressPercent).toBe(33)  // étape 1/3
  })
})

// ══════════════════════════════════════════════════════════════════
// Tests checkFinalAssessment
// ══════════════════════════════════════════════════════════════════

describe('checkFinalAssessment', () => {
  const assessment = YOUNG_EXP.finalAssessment!

  it('valide une réponse correcte', () => {
    // i = λD/d = 0.000632 × 300 / 0.5 = 0.3792 mm
    const result = checkFinalAssessment(assessment, 0.3792)
    expect(result.correct).toBe(true)
  })

  it('valide une réponse dans la tolérance', () => {
    // 0.38 est dans ±0.02 de 0.3792
    const result = checkFinalAssessment(assessment, 0.38)
    expect(result.correct).toBe(true)
  })

  it('rejette une réponse hors tolérance', () => {
    const result = checkFinalAssessment(assessment, 0.5)
    expect(result.correct).toBe(false)
    expect(result.feedback).toContain('0.3792')
  })

  it('rejette une entrée non numérique', () => {
    const result = checkFinalAssessment(assessment, 'abc')
    expect(result.correct).toBe(false)
    expect(result.feedback).toContain('invalide')
  })

  it('valide un choix textuel correct', () => {
    const choiceAssessment = {
      question: 'Quel phénomène ?', type: 'choice' as const,
      answer: 'interférence',
    }
    const result = checkFinalAssessment(choiceAssessment, 'INTERFÉRENCE')
    // Comparaison insensible à la casse — toLowerCase() gère correctement
    // les accents ('É'.toLowerCase() === 'é'), donc ceci doit être accepté.
    expect(result.correct).toBe(true)
  })

  it('valide un choix textuel exact', () => {
    const choiceAssessment = {
      question: 'Quel phénomène ?', type: 'choice' as const,
      answer: 'interférence',
    }
    const result = checkFinalAssessment(choiceAssessment, 'interférence')
    expect(result.correct).toBe(true)
  })
})

// ══════════════════════════════════════════════════════════════════
// Tests règles imbriquées (combinaisons complexes)
// ══════════════════════════════════════════════════════════════════

describe('evaluateRule — règles imbriquées', () => {
  it('évalue un all imbriqué dans un any', () => {
    const ctx = makeContext({
      components: [
        makeComponent('source', { wavelength: 635 }),
        makeComponent('slit2'),
      ],
      isRunning: false,
    })

    // (source ET λ correct) OU simulation active
    const rule: ValidationRule = {
      type: 'any',
      conditions: [
        {
          type: 'all',
          conditions: [
            { type: 'component-exists', componentType: 'source' },
            { type: 'param-range', componentType: 'source', param: 'wavelength', min: 620, max: 650 },
          ],
        },
        { type: 'simulation-running' },
      ],
    }

    // source OK + λ 635 OK → all=true → any=true même si simulation=false
    expect(evaluateRule(rule, ctx)).toBe(true)
  })

  it('évalue un any imbriqué dans un all', () => {
    const ctx = makeContext({
      components: [makeComponent('source', { wavelength: 635 })],
      isRunning: false,
    })

    // source ET (λ correct OU simulation active)
    const rule: ValidationRule = {
      type: 'all',
      conditions: [
        { type: 'component-exists', componentType: 'source' },
        {
          type: 'any',
          conditions: [
            { type: 'param-range', componentType: 'source', param: 'wavelength', min: 620, max: 650 },
            { type: 'simulation-running' },
          ],
        },
      ],
    }

    // source=true, λ 635 dans [620,650]=true → any=true → all=true
    expect(evaluateRule(rule, ctx)).toBe(true)
  })
})
