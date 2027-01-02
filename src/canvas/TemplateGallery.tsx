import React, { useMemo, useState } from 'react'
import { useSimStore } from '../store/useSimStore'
import { useAppStore } from '../store/useAppStore'
import type { TemplateDef } from '../types'
import { galleryStyles as styles } from './galleryStyles'

// ─── Galerie de templates ──────────────────────────────────────────
// 12 TemplateDef existaient déjà (addTemplate, dans chaque plugin)
// mais rien ne les collectait ni ne les affichait — données mortes
// depuis toujours. useRegistry() les expose maintenant (cf.
// useRegistry.ts) ; cette galerie les rend enfin atteignables,
// équivalent du "template gallery" de la v1.

// Le nucléaire, le quantique et l'électromagnétisme restent hors de vue
// tant que l'utilisateur n'a pas choisi le niveau Recherche.
const ADVANCED = ['@luxlab/nuclear', '@luxlab/quantum', '@luxlab/em']

interface TemplateGalleryProps {
  templates: TemplateDef[]
  onClose: () => void
}

export const TemplateGallery: React.FC<TemplateGalleryProps> = ({ templates, onClose }) => {
  const [query, setQuery] = useState('')
  const [pendingId, setPendingId] = useState<string | null>(null)
  const { components, loadComponents } = useSimStore()
  const level = useAppStore(s => s.level)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const visible = templates.filter(t => level === 'research' || !ADVANCED.includes(t.pluginId ?? ''))
    if (!q) return visible
    return visible.filter(t =>
      t.title.toLowerCase().includes(q) ||
      t.description.toLowerCase().includes(q) ||
      t.tags.some(tag => tag.toLowerCase().includes(q))
    )
  }, [templates, query, level])

  const applyTemplate = (t: TemplateDef) => {
    loadComponents(t.components)
    onClose()
  }

  const handlePick = (t: TemplateDef) => {
    // Ne jamais écraser un montage en cours sans confirmation explicite.
    if (components.length > 0) {
      setPendingId(t.id)
      return
    }
    applyTemplate(t)
  }

  return (
    <div style={styles.backdrop} onClick={onClose}>
      <div style={styles.panel} onClick={e => e.stopPropagation()}>
        <div style={styles.header}>
          <span style={styles.title}>Galerie de montages</span>
          <button style={styles.closeBtn} onClick={onClose} title="Fermer">✕</button>
        </div>

        <input
          autoFocus
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Rechercher un montage (titre, tag, notion)…"
          style={styles.search}
        />

        {filtered.length === 0 ? (
          <div style={styles.empty}>Aucun montage ne correspond à « {query} ».</div>
        ) : (
          <div style={styles.grid}>
            {filtered.map(t => (
              <div key={t.id} style={styles.card}>
                <div style={styles.cardTop}>
                  <span style={styles.cardTitle}>{t.title}</span>
                  {t.certified && <span style={styles.certBadge} title="Comparé à la formule du cours">✓</span>}
                </div>
                <p style={styles.cardDesc}>{t.description}</p>
                <div style={styles.tagRow}>
                  <span style={styles.levelBadge}>{t.level}</span>
                  {t.tags.map(tag => (
                    <span key={tag} style={styles.tag}>{tag}</span>
                  ))}
                </div>
                <div style={styles.cardFooter}>
                  <span style={styles.compCount}>{t.components.length} composants</span>
                  {pendingId === t.id ? (
                    <div style={styles.confirmRow}>
                      <span style={styles.confirmText}>Remplacer le canvas ?</span>
                      <button style={styles.confirmYes} onClick={() => applyTemplate(t)}>Oui</button>
                      <button style={styles.confirmNo} onClick={() => setPendingId(null)}>Non</button>
                    </div>
                  ) : (
                    <button style={styles.useBtn} onClick={() => handlePick(t)}>
                      Utiliser ce montage
                    </button>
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
