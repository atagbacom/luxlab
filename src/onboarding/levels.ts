import type { LevelConfig } from '../types'

export const LEVELS: LevelConfig[] = [
  {
    id:          'beginner',
    label:       'Débutant',
    description: 'Lycée — Terminale S',
    icon:        'beginner',
    categories:  [
      'Sources',
      'Éléments optiques',
      'Détecteurs',
      'Interférences',
      'Polarisation',
    ],
  },
  {
    id:          'l2',
    label:       'Licence',
    description: 'L1 — L3 · IUT',
    icon:        'l2',
    categories:  [
      'Sources',
      'Éléments optiques',
      'Détecteurs',
      'Interférences',
      'Diffraction',
      'Polarisation',
      'Spectroscopie',
    ],
  },
  {
    id:          'research',
    label:       'Recherche',
    description: 'Master · Doctorat · Ingénieur',
    icon:        'research',
    categories:  [
      'Sources',
      'Éléments optiques',
      'Détecteurs',
      'Interférences',
      'Diffraction',
      'Polarisation',
      'Spectroscopie',
      'Sources nucléaires',
      'Protection',
      'Sources quantiques',
      'Éléments quantiques',
      'Électromagnétisme',
    ],
  },
]

export const getLevelConfig = (id: string): LevelConfig =>
  LEVELS.find((l) => l.id === id) ?? LEVELS[0]

// Composants filtrés selon le niveau
export const isCategoryVisible = (category: string, level: string): boolean => {
  const cfg = getLevelConfig(level)
  return cfg.categories.includes(category)
}
