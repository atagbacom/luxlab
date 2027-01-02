import React, { useEffect, useRef, useState } from 'react'
import type { TourStep } from '../types'

// ─── Étapes du tour ───────────────────────────────────────────────
export const TOUR_STEPS: TourStep[] = [
  {
    id:       'tp',
    target:   '[data-tour="tp-btn"]',
    title:    'Travaux pratiques',
    body:     'Vingt TP guidés, par thème et par niveau. Le montage est déjà prêt.',
    position: 'bottom',
  },
  {
    id:       'sidebar',
    target:   '[data-tour="sidebar"]',
    title:    'Composants optiques',
    body:     'Glisse un composant depuis ici sur le canvas. Chaque icône représente un élément optique réel.',
    position: 'right',
  },
  {
    id:       'canvas',
    target:   '[data-tour="canvas"]',
    title:    'Canvas de simulation',
    body:     'Place tes composants ici. Utilise la molette pour zoomer, clique-glisse pour déplacer la vue.',
    position: 'right',
  },
  {
    id:       'simulate',
    target:   '[data-tour="simulate-btn"]',
    title:    'Lancer la simulation',
    body:     'Appuie ici pour allumer la lumière, et encore pour l\'éteindre. Raccourci : Ctrl + Entrée.',
    position: 'bottom',
  },
  {
    id:       'results',
    target:   '[data-tour="results-panel"]',
    title:    'Résultats & formules',
    body:     'Les résultats apparaissent ici avec leurs unités physiques et la formule utilisée.',
    position: 'left',
  },
  {
    id:       'measure',
    target:   '[data-tour="measure-btn"]',
    title:    'Outil de mesure',
    body:     'Clique deux points sur le canvas pour mesurer une distance en millimètres.',
    position: 'bottom',
  },
]

// ─── Composant Tooltip ────────────────────────────────────────────
interface TooltipProps {
  step: TourStep
  index: number
  total: number
  onNext: () => void
  onSkip: () => void
  targetRect: DOMRect | null
}

const Tooltip: React.FC<TooltipProps> = ({
  step, index, total, onNext, onSkip, targetRect,
}) => {
  if (!targetRect) return null

  // Calcul position selon step.position
  const gap = 12
  let top  = 0
  let left = 0
  const TW = 280  // tooltip width
  const TH = 140  // tooltip height approx

  switch (step.position) {
    case 'right':
      top  = targetRect.top + targetRect.height / 2 - TH / 2
      left = targetRect.right + gap
      break
    case 'left':
      top  = targetRect.top + targetRect.height / 2 - TH / 2
      left = targetRect.left - TW - gap
      break
    case 'bottom':
      top  = targetRect.bottom + gap
      left = targetRect.left + targetRect.width / 2 - TW / 2
      break
    case 'top':
      top  = targetRect.top - TH - gap
      left = targetRect.left + targetRect.width / 2 - TW / 2
      break
  }

  // Garde dans les limites de l'écran
  top  = Math.max(8, Math.min(top,  window.innerHeight - TH - 8))
  left = Math.max(8, Math.min(left, window.innerWidth  - TW - 8))

  return (
    <>
      {/* Overlay semi-transparent avec découpe sur la cible */}
      <div style={styles.overlay} onClick={onSkip} />

      {/* Highlight cible */}
      <div style={{
        ...styles.highlight,
        top:    targetRect.top    - 4,
        left:   targetRect.left   - 4,
        width:  targetRect.width  + 8,
        height: targetRect.height + 8,
      }} />

      {/* Tooltip */}
      <div style={{ ...styles.tooltip, top, left }}>
        <div style={styles.tooltipHeader}>
          <span style={styles.stepCount}>{index + 1} / {total}</span>
          <button style={styles.skipBtn} onClick={onSkip}>Passer</button>
        </div>

        <div style={styles.tooltipTitle}>{step.title}</div>
        <div style={styles.tooltipBody}>{step.body}</div>

        {/* Progress dots */}
        <div style={styles.dots}>
          {Array.from({ length: total }).map((_, i) => (
            <div key={i} style={{
              ...styles.dot,
              background: i === index
                ? 'var(--text-accent)'
                : 'var(--border)',
            }} />
          ))}
        </div>

        <button style={styles.nextBtn} onClick={onNext}>
          {index === total - 1 ? 'Terminer' : 'Suivant →'}
        </button>
      </div>
    </>
  )
}

// ─── GuidedTour ──────────────────────────────────────────────────
interface GuidedTourProps {
  onComplete: () => void
  onSkip: () => void
}

export const GuidedTour: React.FC<GuidedTourProps> = ({ onComplete, onSkip }) => {
  const [currentIndex, setCurrentIndex] = useState(0)
  const [targetRect, setTargetRect]     = useState<DOMRect | null>(null)
  const observerRef = useRef<ResizeObserver | null>(null)

  const step = TOUR_STEPS[currentIndex]

  // Trouve et observe l'élément cible
  useEffect(() => {
    const el = document.querySelector(step.target)
    if (!el) {
      // Élément pas trouvé — passe à la suite silencieusement
      setTargetRect(null)
      return
    }

    const update = () => setTargetRect(el.getBoundingClientRect())
    update()

    // Observer pour les changements de layout
    observerRef.current = new ResizeObserver(update)
    observerRef.current.observe(el)
    window.addEventListener('resize', update)

    return () => {
      observerRef.current?.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [step.target])

  const handleNext = () => {
    if (currentIndex < TOUR_STEPS.length - 1) {
      setCurrentIndex((i) => i + 1)
    } else {
      onComplete()
    }
  }

  // Si l'élément cible n'est pas trouvé, on passe
  if (!targetRect) {
    return null
  }

  return (
    <Tooltip
      step={step}
      index={currentIndex}
      total={TOUR_STEPS.length}
      onNext={handleNext}
      onSkip={onSkip}
      targetRect={targetRect}
    />
  )
}

// ─── Styles ──────────────────────────────────────────────────────
const styles: Record<string, React.CSSProperties> = {
  overlay: {
    position: 'fixed',
    inset: 0,
    background: 'rgba(0,0,0,0.5)',
    zIndex: 900,
  },
  highlight: {
    position: 'fixed',
    borderRadius: '6px',
    outline: '2px solid var(--border-accent)',
    boxShadow: '0 0 0 4px rgba(91,155,213,0.2)',
    zIndex: 901,
    pointerEvents: 'none',
    transition: 'all .2s ease',
  },
  tooltip: {
    position: 'fixed',
    width: '280px',
    background: 'var(--surface-2)',
    border: '0.5px solid var(--border)',
    borderRadius: '12px',
    padding: '14px',
    zIndex: 902,
    boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  },
  tooltipHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  stepCount: {
    fontSize: '11px',
    color: 'var(--text-secondary)',
  },
  skipBtn: {
    fontSize: '11px',
    color: 'var(--text-secondary)',
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    padding: '2px 4px',
  },
  tooltipTitle: {
    fontSize: '14px',
    fontWeight: 500,
    color: 'var(--text-primary)',
  },
  tooltipBody: {
    fontSize: '12px',
    color: 'var(--text-secondary)',
    lineHeight: 1.6,
  },
  dots: {
    display: 'flex',
    gap: '4px',
    justifyContent: 'center',
  },
  dot: {
    width: '6px',
    height: '6px',
    borderRadius: '50%',
    transition: 'background .2s',
  },
  nextBtn: {
    padding: '8px',
    background: 'var(--bg-accent)',
    border: 'none',
    borderRadius: '7px',
    color: 'var(--text-accent)',
    fontSize: '13px',
    fontWeight: 500,
    cursor: 'pointer',
  },
}
