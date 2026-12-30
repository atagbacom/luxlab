// ─── DragGhost.tsx ───────────────────────────────────────────────
// Composant visuel affiché pendant le drag au-dessus du canvas.
// Séparé de useDragDrop.ts pour respecter la règle Fast Refresh
// (un fichier ne peut pas mélanger composants et non-composants).

import React from 'react'
import { COMPONENT_ICONS } from '../sidebar/ComponentIcon'
import type { GhostState } from './useDragDrop'
import { getDraggedComponent } from './useDragDrop'

interface DragGhostProps {
    ghost: GhostState
}

export const DragGhost: React.FC<DragGhostProps> = ({ ghost }) => {
    const def = getDraggedComponent()

    if (!ghost.visible || !def) return null

    // Récupérer l'icône par clé directe — pas d'appel de fonction pendant render
    const IconComponent = COMPONENT_ICONS[def.type] ?? COMPONENT_ICONS['source']

    return (
        <div
      style= {{
        position: 'absolute',
            left: ghost.x - 20,
                top: ghost.y - 20,
                    width: 40,
                        height: 40,
                            display: 'flex',
                                alignItems: 'center',
                                    justifyContent: 'center',
                                        background: 'rgba(91,155,213,0.15)',
                                            border: '1.5px dashed #5b9bd5',
                                                borderRadius: 8,
                                                    pointerEvents: 'none',
                                                        zIndex: 200,
                                                            opacity: 0.9,
      }
}
    >
    <IconComponent size={ 24 } color = "#5b9bd5" />
        </div>
  )
}