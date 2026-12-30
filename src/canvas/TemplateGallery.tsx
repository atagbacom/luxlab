import React, { useMemo, useState } from 'react'
import { useSimStore } from '../store/useSimStore'
import { useAppStore } from '../store/useAppStore'
import type { TemplateDef } from '../types'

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

const styles: Record<string, React.CSSProperties> = {
  backdrop: {
    position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    zIndex: 500,
  },
  panel: {
    background: 'var(--surface-1)', border: '0.5px solid var(--border)',
    borderRadius: '12px', width: 'min(880px, 92vw)', maxHeight: '84vh',
    display: 'flex', flexDirection: 'column', overflow: 'hidden',
    boxShadow: '0 12px 40px rgba(0,0,0,0.4)',
  },
  header: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    padding: '14px 18px', borderBottom: '0.5px solid var(--border)',
  },
  title: { fontSize: '15px', fontWeight: 600, color: 'var(--text-primary)' },
  closeBtn: {
    width: '26px', height: '26px', background: 'transparent', border: 'none',
    color: 'var(--text-secondary)', cursor: 'pointer', fontSize: '14px', borderRadius: '6px',
  },
  search: {
    margin: '12px 18px 0', padding: '8px 12px', background: 'var(--surface-2)',
    border: '0.5px solid var(--border)', borderRadius: '8px', color: 'var(--text-primary)',
    fontSize: '13px', outline: 'none',
  },
  empty: {
    padding: '32px 18px', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '13px',
  },
  grid: {
    display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))',
    gap: '12px', padding: '14px 18px 18px', overflowY: 'auto',
  },
  card: {
    display: 'flex', flexDirection: 'column', gap: '8px',
    background: 'var(--surface-2)', border: '0.5px solid var(--border)',
    borderRadius: '10px', padding: '12px',
  },
  cardTop: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' },
  cardTitle: { fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' },
  certBadge: {
    fontSize: '10px', color: 'var(--text-success)', background: 'var(--bg-success)',
    borderRadius: '50%', width: '16px', height: '16px', display: 'flex',
    alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  cardDesc: { fontSize: '12px', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.4 },
  tagRow: { display: 'flex', flexWrap: 'wrap', gap: '5px' },
  levelBadge: {
    fontSize: '10px', padding: '2px 7px', borderRadius: '5px',
    background: 'var(--bg-accent)', color: 'var(--text-accent)', textTransform: 'capitalize',
  },
  tag: {
    fontSize: '10px', padding: '2px 7px', borderRadius: '5px',
    background: 'var(--surface-3, var(--surface-2))', border: '0.5px solid var(--border)',
    color: 'var(--text-secondary)',
  },
  cardFooter: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '2px' },
  compCount: { fontSize: '10px', color: 'var(--text-secondary)' },
  useBtn: {
    padding: '5px 10px', fontSize: '11px', fontWeight: 500,
    background: 'var(--bg-accent)', color: 'var(--text-accent)',
    border: 'none', borderRadius: '6px', cursor: 'pointer',
  },
  confirmRow: { display: 'flex', alignItems: 'center', gap: '5px' },
  confirmText: { fontSize: '10px', color: 'var(--text-danger)' },
  confirmYes: {
    padding: '3px 7px', fontSize: '10px', background: 'var(--bg-danger)',
    border: 'none', borderRadius: '5px', color: 'var(--text-danger)', cursor: 'pointer',
  },
  confirmNo: {
    padding: '3px 7px', fontSize: '10px', background: 'transparent',
    border: '0.5px solid var(--border)', borderRadius: '5px',
    color: 'var(--text-secondary)', cursor: 'pointer',
  },
}
