import React, { useEffect, useMemo, useState } from 'react'
import { TpMark } from '../brand/Brand'
import { useExperienceStore } from '../experience/useExperienceStore'
import { useAppStore } from '../store/useAppStore'
import type { ExperienceDef } from '../types'
import { galleryStyles as styles } from './galleryStyles'

// ─── Galerie de TP ───────────────────────────────────────────────
// Même présentation que les montages, avec un filtre par thème.

interface TpGalleryProps {
  experiences: ExperienceDef[]
  onStart: (def: ExperienceDef) => void
  onClose: () => void
}

const themeOf = (e: ExperienceDef) => e.theme ?? 'Autres'
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/œ/g, 'oe')

export const TpGallery: React.FC<TpGalleryProps> = ({ experiences, onStart, onClose }) => {
  const [query, setQuery] = useState('')
  const [theme, setTheme] = useState<string | null>(null)
  const [pendingId, setPendingId] = useState<string | null>(null)
  const level = useAppStore((s) => s.level)
  const active = useExperienceStore((s) => s.activeExperience)

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  // Les TP sans niveau viennent des modules avancés.
  const visible = useMemo(() => experiences.filter((e) => e.level || level !== 'beginner'), [experiences, level])
  const themes = useMemo(() => [...new Set(visible.map(themeOf))], [visible])
  const filtered = useMemo(() => {
    const words = plain(query).split(/\s+/).filter(Boolean)
    return visible.filter((e) => {
      if (theme && themeOf(e) !== theme) return false
      const text = plain([e.title, e.description, e.level ?? '', themeOf(e), ...e.objectives].join(' '))
      return words.every((w) => text.includes(w))
    })
  }, [visible, query, theme])

  const start = (e: ExperienceDef) => { onStart(e); onClose() }

  return (
    <div style={styles.backdrop} onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Travaux pratiques" style={styles.panel} onClick={(e) => e.stopPropagation()}>
        <div style={styles.header}>
          <span style={{ ...styles.title, display: 'flex', alignItems: 'center', gap: '10px' }}><TpMark size={28} />Travaux pratiques</span>
          <button style={styles.closeBtn} onClick={onClose} aria-label="Fermer">✕</button>
        </div>

        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Rechercher un TP (titre, niveau, notion)…"
          aria-label="Rechercher un TP"
          style={styles.search}
        />
        <div style={styles.filters}>
          {[null, ...themes].map((t) => (
            <button key={t ?? 'tous'} aria-pressed={theme === t} onClick={() => setTheme(t)}
              style={{ ...styles.filter, ...(theme === t ? styles.filterOn : {}) }}>
              {t ?? 'Tous'} ({t ? visible.filter((e) => themeOf(e) === t).length : visible.length})
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <div style={styles.empty}>Aucun TP ne correspond à cette recherche.</div>
        ) : (
          <div style={styles.grid}>
            {filtered.map((e) => (
              <div key={e.id} style={styles.card}>
                <div style={styles.cardTop}>
                  <span style={styles.cardTitle}>{e.title}</span>
                  {active?.id === e.id && <span style={styles.levelBadge}>en cours</span>}
                </div>
                <p style={styles.cardDesc}>{e.description}</p>
                <div style={styles.tagRow}>
                  {e.level && <span style={styles.levelBadge}>{e.level}</span>}
                  <span style={styles.tag}>{themeOf(e)}</span>
                </div>
                <div style={{ ...styles.cardFooter, marginTop: 'auto' }}>
                  <span style={styles.compCount}>{e.estimatedDuration}</span>
                  {pendingId === e.id ? (
                    <div style={styles.confirmRow}>
                      <span style={styles.confirmText}>{active?.id === e.id ? 'Recommencer à zéro ?' : 'Quitter le TP en cours ?'}</span>
                      <button style={styles.confirmYes} onClick={() => start(e)}>Oui</button>
                      <button style={styles.confirmNo} onClick={() => setPendingId(null)}>Non</button>
                    </div>
                  ) : (
                    <button style={styles.useBtn} onClick={() => (active ? setPendingId(e.id) : start(e))}>Commencer ce TP</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
