import React, { useState, useMemo } from 'react'
import { getComponentIcon } from './ComponentIcon'
import { LevelSelector } from '../onboarding/LevelSelector'
import { isCategoryVisible } from '../onboarding/levels'

// FIX : le filtrage ne regardait que le nom de catégorie, jamais
// ComponentDef.level — un composant "research" partageant une
// catégorie déjà visible en beginner (ex. dosimeter/nuclear dans
// "Détecteurs", même catégorie que screen/geo) devenait visible
// bien plus tôt que prévu.
const LEVEL_RANK: Record<UserLevel, number> = { beginner: 0, l2: 1, research: 2 }
const isComponentLevelVisible = (compLevel: UserLevel, current: UserLevel): boolean =>
  LEVEL_RANK[compLevel] <= LEVEL_RANK[current]
import { useAppStore } from '../store/useAppStore'
import type { ComponentDef, UserLevel, ExperienceDef } from '../types'
import { setDraggedComponent } from '../hooks/useDragDrop'
// ─── Props ───────────────────────────────────────────────────────
interface SidebarProps {
  components: ComponentDef[]
  experiences?: ExperienceDef[]
  onStartExperience?: (def: ExperienceDef) => void
  // Fourni sur téléphone : un appui ajoute le composant au banc.
  onPick?: (def: ComponentDef) => void
  fullWidth?: boolean
}

// ─── Composant item ───────────────────────────────────────────────
interface ComponentItemProps {
  def: ComponentDef
  onPick?: (def: ComponentDef) => void
}

const ComponentItem: React.FC<ComponentItemProps> = ({ def, onPick }) => {
  const [hovered, setHovered] = useState(false)
  const IconComponent = getComponentIcon(def.type)

  return (
    <div
      draggable
      title={def.label}
      onDragStart={() => setDraggedComponent(def)}
      data-component-type={def.type}
      role={onPick ? 'button' : undefined}
      tabIndex={onPick ? 0 : undefined}
      onClick={() => onPick?.(def)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        ...styles.item,
        ...(hovered ? styles.itemHover : {}),
      }}
    >
      {/* Icône SVG — remplace les emojis de la v1 */}
      <div style={styles.iconWrap}>
        <IconComponent size={28} />
      </div>

      {/* Label court — affiché en dessous de l'icône */}
      <div style={styles.itemLabel}>
        {shortLabel(def.label)}
      </div>

      {/* Tooltip au hover */}
      {hovered && (
        <div style={styles.tooltip}>
          <div style={styles.tooltipTitle}>{def.label}</div>
          <div style={styles.tooltipMeta}>{def.category}</div>
        </div>
      )}
    </div>
  )
}

// ─── Raccourcit les labels trop longs ─────────────────────────────
const shortLabel = (label: string): string => {
  const map: Record<string, string> = {
    'Source lumineuse': 'Source',
    'Lentille mince': 'Lentille',
    'Miroir plan': 'Miroir',
    'Écran / Détecteur': 'Écran',
    'Obstacle opaque': 'Obstacle',
    'Fentes de Young': 'Young',
    'Réseau de diffraction': 'Réseau',
    'Filtre spectral': 'Filtre',
    'Séparateur de faisceau': 'Sépar.',
    'Miroir dichroïque': 'Dichro.',
    'Source radioactive': 'Source γ',
    'Source photon unique': 'Photon',
    'Source intriquée': 'Intric.',
    'Détecteur quantique': 'Détect.',
    'Séparateur quantique': 'BS-Q',
  }
  return map[label] ?? (label.length > 8 ? label.slice(0, 7) + '…' : label)
}

// ─── Sidebar principale ──────────────────────────────────────────
export const Sidebar: React.FC<SidebarProps> = ({
  components, experiences = [], onStartExperience, onPick, fullWidth = false,
}) => {
  const { level, setLevel } = useAppStore()
  const [search, setSearch] = useState('')
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [openThemes, setOpenThemes] = useState<Record<string, boolean>>({})

  // Grouper et filtrer par catégorie + niveau + recherche
  const grouped = useMemo(() => {
    const filtered = components.filter((c) => {
      const visibleByLevel = isCategoryVisible(c.category, level)
        && isComponentLevelVisible(c.level, level as UserLevel)
      const visibleBySearch = !search
        || c.label.toLowerCase().includes(search.toLowerCase())
        || c.type.toLowerCase().includes(search.toLowerCase())
      return visibleByLevel && visibleBySearch
    })

    const groups: Record<string, ComponentDef[]> = {}
    for (const c of filtered) {
      if (!groups[c.category]) groups[c.category] = []
      groups[c.category].push(c)
    }
    return groups
  }, [components, level, search])

  // Les TP sans niveau viennent des modules avancés.
  const themes = useMemo(() => {
    const q = search.trim().toLowerCase()
    const groups = new Map<string, ExperienceDef[]>()
    for (const exp of experiences) {
      if (!exp.level && level === 'beginner') continue
      if (q && !`${exp.title} ${exp.description} ${exp.level ?? ''}`.toLowerCase().includes(q)) continue
      const theme = exp.theme ?? 'Autres'
      groups.set(theme, [...(groups.get(theme) ?? []), exp])
    }
    return [...groups]
  }, [experiences, level, search])

  const toggleCategory = (cat: string) =>
    setCollapsed((s) => ({ ...s, [cat]: !s[cat] }))

  return (
    <aside data-tour="sidebar" style={fullWidth ? { ...styles.sidebar, width: '100%', borderRight: 'none' } : styles.sidebar}>

      {/* En-tête */}
      <div style={styles.header}>
        <span style={styles.headerTitle}>Composants</span>
        {/* Sélecteur de niveau compact */}
        <LevelSelector
          current={level as UserLevel}
          onChange={setLevel}
          compact
        />
      </div>

      {/* Recherche */}
      <div style={styles.searchWrap}>
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" style={styles.searchIcon}>
          <circle cx="6" cy="6" r="4.5" stroke="currentColor" strokeWidth="1.2" />
          <line x1="9.5" y1="9.5" x2="13" y2="13" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
        <input
          type="text"
          placeholder="Rechercher…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={styles.search}
        />
        {search && (
          <button style={styles.clearSearch} onClick={() => setSearch('')}>×</button>
        )}
      </div>

      {/* Groupes de composants */}
      <div style={styles.scroll}>
        {themes.length > 0 && <div style={{ ...styles.catLabel, padding: '8px 10px 2px', color: 'var(--text-primary)' }}>TP guidés</div>}
        {themes.map(([theme, list]) => {
          const open = search !== '' || (openThemes[theme] ?? theme === themes[0][0])
          return (
            <div key={theme} style={styles.group}>
              <button style={styles.catHeader} aria-expanded={open} onClick={() => setOpenThemes((s) => ({ ...s, [theme]: !open }))}>
                <span style={styles.catLabel}>{theme}</span>
                <span style={styles.catCount}>{list.length}</span>
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" style={{ ...styles.chevron, transform: open ? 'rotate(0deg)' : 'rotate(-90deg)' }}>
                  <path d="M2 4 L6 8 L10 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              {open && (
                <div style={styles.tpList}>
                  {list.map((exp) => (
                    <button key={exp.id} style={styles.tpItem} title={exp.description} onClick={() => onStartExperience?.(exp)}>
                      {exp.title}
                      {exp.level && <span style={{ display: 'block', fontSize: '10px', color: 'var(--text-secondary)', marginTop: '2px' }}>{exp.level}</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )
        })}

        {Object.entries(grouped).length === 0 && !(search && themes.length) && (
          <div style={styles.empty}>
            {search ? 'Aucun composant trouvé' : 'Aucun composant pour ce niveau'}
          </div>
        )}

        {Object.entries(grouped).map(([category, items]) => (
          <div key={category} style={styles.group}>

            {/* Header catégorie */}
            <button
              style={styles.catHeader}
              onClick={() => toggleCategory(category)}
            >
              <span style={styles.catLabel}>{category}</span>
              <span style={styles.catCount}>{items.length}</span>
              <svg
                width="12" height="12" viewBox="0 0 12 12" fill="none"
                style={{
                  ...styles.chevron,
                  transform: collapsed[category] ? 'rotate(-90deg)' : 'rotate(0deg)',
                }}
              >
                <path d="M2 4 L6 8 L10 4" stroke="currentColor" strokeWidth="1.5"
                  strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>

            {/* Grille d'icônes */}
            {!collapsed[category] && (
              <div style={styles.grid}>
                {items.map((def) => (
                  <ComponentItem
                    key={def.type}
                    def={def}
                    onPick={onPick}
                  />
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Footer — niveau actuel */}
      <div style={styles.footer}>
        <div style={styles.footerLevel}>
          Niveau : <strong style={{ color: 'var(--text-accent)' }}>
            {level === 'beginner' ? 'Débutant' : level === 'l2' ? 'Licence' : 'Recherche'}
          </strong>
        </div>
      </div>
    </aside>
  )
}

// ─── Styles ──────────────────────────────────────────────────────
const styles: Record<string, React.CSSProperties> = {
  sidebar: {
    width: '176px',
    minWidth: '176px',
    height: '100%',
    display: 'flex',
    flexDirection: 'column',
    background: 'var(--surface-1)',
    borderRight: '0.5px solid var(--border)',
    overflow: 'hidden',
    flexShrink: 0,
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '10px 10px 6px',
    borderBottom: '0.5px solid var(--border)',
  },
  headerTitle: {
    fontSize: '12px',
    fontWeight: 500,
    color: 'var(--text-secondary)',
    textTransform: 'uppercase' as const,
    letterSpacing: '0.04em',
  },
  searchWrap: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    padding: '6px 8px',
    borderBottom: '0.5px solid var(--border)',
    position: 'relative' as const,
  },
  searchIcon: {
    color: 'var(--text-secondary)',
    flexShrink: 0,
  },
  search: {
    flex: 1,
    background: 'transparent',
    border: 'none',
    outline: 'none',
    fontSize: '12px',
    color: 'var(--text-primary)',
    padding: '2px 0',
  },
  clearSearch: {
    background: 'none',
    border: 'none',
    color: 'var(--text-secondary)',
    cursor: 'pointer',
    fontSize: '14px',
    padding: '0 2px',
    lineHeight: 1,
  },
  scroll: {
    flex: 1,
    overflowY: 'auto' as const,
    overflowX: 'hidden' as const,
    padding: '4px 0',
  },
  group: {
    marginBottom: '2px',
  },
  catHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    width: '100%',
    padding: '5px 10px',
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    textAlign: 'left' as const,
    color: 'var(--text-secondary)',
  },
  catLabel: {
    fontSize: '11px',
    fontWeight: 500,
    textTransform: 'uppercase' as const,
    letterSpacing: '0.03em',
    flex: 1,
  },
  catCount: {
    fontSize: '10px',
    background: 'var(--surface-2)',
    borderRadius: '8px',
    padding: '1px 5px',
  },
  chevron: {
    color: 'var(--text-secondary)',
    transition: 'transform .15s',
  },
  tpList: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '2px',
    padding: '2px 6px 6px',
  },
  tpItem: {
    textAlign: 'left' as const,
    background: 'var(--surface-2)',
    border: '0.5px solid var(--border)',
    borderRadius: '6px',
    padding: '6px 8px',
    fontSize: '11px',
    color: 'var(--text-primary)',
    cursor: 'pointer',
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(3, 1fr)',
    gap: '2px',
    padding: '2px 6px 6px',
  },
  item: {
    position: 'relative' as const,
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    gap: '3px',
    padding: '8px 4px 6px',
    borderRadius: '8px',
    cursor: 'grab',
    background: 'transparent',
    border: '0.5px solid transparent',
    transition: 'all .12s',
    userSelect: 'none' as const,
    // Zone tactile minimum 44px pour mobile
    minHeight: '60px',
    justifyContent: 'center',
  },
  itemHover: {
    background: 'var(--surface-2)',
    border: '0.5px solid var(--border)',
  },
  iconWrap: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '32px',
    height: '32px',
  },
  itemLabel: {
    fontSize: '9px',
    color: 'var(--text-secondary)',
    textAlign: 'center' as const,
    lineHeight: 1.2,
    maxWidth: '48px',
    overflow: 'hidden',
    whiteSpace: 'nowrap' as const,
  },
  tooltip: {
    position: 'absolute' as const,
    left: '105%',
    top: '50%',
    transform: 'translateY(-50%)',
    background: 'var(--surface-2)',
    border: '0.5px solid var(--border)',
    borderRadius: '8px',
    padding: '8px 10px',
    width: '140px',
    zIndex: 100,
    pointerEvents: 'none' as const,
    boxShadow: '0 4px 16px rgba(0,0,0,0.3)',
  },
  tooltipTitle: {
    fontSize: '12px',
    fontWeight: 500,
    color: 'var(--text-primary)',
  },
  tooltipMeta: {
    fontSize: '11px',
    color: 'var(--text-secondary)',
    marginTop: '2px',
  },
  empty: {
    padding: '20px 10px',
    textAlign: 'center' as const,
    fontSize: '12px',
    color: 'var(--text-secondary)',
    lineHeight: 1.6,
  },
  footer: {
    padding: '8px 10px',
    borderTop: '0.5px solid var(--border)',
  },
  footerLevel: {
    fontSize: '11px',
    color: 'var(--text-secondary)',
  },
}
