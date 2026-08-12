import React, { useEffect } from 'react'
import { useMeasureStore } from './useMeasureStore'
import type { Measurement, MeasurePoint } from '../types'

// ─── Props ───────────────────────────────────────────────────────
interface MeasureToolProps {
    canvasRef: React.RefObject<HTMLElement>
    scale: number   // mm/px — vient de useAppStore
    zoom: { x: number; y: number }
    pan: { x: number; y: number }
}

// ─── Conversion coordonnées monde → écran (pour le rendu SVG) ─────

function worldToScreen(
    worldX: number, worldY: number,
    zoom: { x: number; y: number }, pan: { x: number; y: number }
): MeasurePoint {
    return {
        x: worldX * zoom.x + pan.x,
        y: worldY * zoom.y + pan.y,
    }
}

// ─── Formatage des valeurs ──────────────────────────────────────
function formatMm(mm: number): string {
    if (mm < 1) return `${(mm * 1000).toFixed(0)} µm`
    if (mm < 1000) return `${mm.toFixed(2)} mm`
    return `${(mm / 1000).toFixed(3)} m`
}

function formatDeg(deg: number): string {
    return `${deg.toFixed(1)}°`
}

// ─── Rendu d'une mesure individuelle (SVG overlay) ────────────────
interface MeasurementRenderProps {
    measurement: Measurement
    zoom: { x: number; y: number }
    pan: { x: number; y: number }
    onRemove: (id: string) => void
}

const MeasurementRender: React.FC<MeasurementRenderProps> = ({
    measurement, zoom, pan, onRemove,
}) => {
    const screenPoints = measurement.points.map((p) =>
        worldToScreen(p.x, p.y, zoom, pan)
    )

    if (measurement.type === 'distance') {
        const [p1, p2] = screenPoints
        const midX = (p1.x + p2.x) / 2
        const midY = (p1.y + p2.y) / 2

        return (
            <g>
                {/* Ligne de mesure */}
                <line
                    x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y}
                    stroke="#7ecb8f" strokeWidth={1.5} strokeDasharray="4 2"
                />
                {/* Extrémités */}
                <circle cx={p1.x} cy={p1.y} r={3} fill="#7ecb8f" />
                <circle cx={p2.x} cy={p2.y} r={3} fill="#7ecb8f" />

                {/* Étiquette valeur */}
                <g
                    transform={`translate(${midX}, ${midY - 12})`}
                    style={{ cursor: 'pointer' }}
                    onClick={() => onRemove(measurement.id)}
                >
                    <rect
                        x={-38} y={-10} width={76} height={20} rx={5}
                        fill="#1a1a17" stroke="#7ecb8f" strokeWidth={0.75}
                    />
                    <text
                        x={0} y={0} textAnchor="middle" dominantBaseline="central"
                        fontSize={11} fill="#7ecb8f" fontFamily="monospace"
                    >
                        {measurement.label || formatMm(measurement.valueMm)}
                    </text>
                </g>
            </g>
        )
    }

    // Angle
    const [p1, vertex, p2] = screenPoints
    return (
        <g>
            <line x1={vertex.x} y1={vertex.y} x2={p1.x} y2={p1.y}
                stroke="#e6a84a" strokeWidth={1.5} strokeDasharray="4 2" />
            <line x1={vertex.x} y1={vertex.y} x2={p2.x} y2={p2.y}
                stroke="#e6a84a" strokeWidth={1.5} strokeDasharray="4 2" />
            <circle cx={vertex.x} cy={vertex.y} r={3} fill="#e6a84a" />

            <g
                transform={`translate(${vertex.x + 14}, ${vertex.y - 14})`}
                style={{ cursor: 'pointer' }}
                onClick={() => onRemove(measurement.id)}
            >
                <rect x={-2} y={-10} width={56} height={20} rx={5}
                    fill="#1a1a17" stroke="#e6a84a" strokeWidth={0.75} />
                <text x={26} y={0} textAnchor="middle" dominantBaseline="central"
                    fontSize={11} fill="#e6a84a" fontFamily="monospace">
                    {measurement.label || formatDeg(measurement.valueDeg ?? 0)}
                </text>
            </g>
        </g>
    )
}

// ─── Rendu des points en cours de pose ───────────────────────────
const PendingPointsRender: React.FC<{
    points: MeasurePoint[]
    zoom: { x: number; y: number }
    pan: { x: number; y: number }
    mode: 'distance' | 'angle'
}> = ({ points, zoom, pan, mode }) => {
    if (points.length === 0) return null

    const screenPoints = points.map((p) => worldToScreen(p.x, p.y, zoom, pan))

    return (
        <g>
            {screenPoints.map((p, i) => (
                <circle key={i} cx={p.x} cy={p.y} r={4}
                    fill="none" stroke={mode === 'distance' ? '#7ecb8f' : '#e6a84a'}
                    strokeWidth={2} />
            ))}
            {screenPoints.length === 2 && mode === 'angle' && (
                <line
                    x1={screenPoints[0].x} y1={screenPoints[0].y}
                    x2={screenPoints[1].x} y2={screenPoints[1].y}
                    stroke="#e6a84a" strokeWidth={1} strokeDasharray="2 2" opacity={0.5}
                />
            )}
        </g>
    )
}

// ─── Composant principal ──────────────────────────────────────────
export const MeasureTool: React.FC<MeasureToolProps> = ({
    canvasRef, scale, zoom, pan,
}) => {
    const {
        active, mode, pendingPoints, measurements,
        cancelPending, removeMeasurement, setScale,
    } = useMeasureStore()

    // Synchroniser le scale physique avec le store de mesure
    useEffect(() => {
        setScale(scale)
    }, [scale, setScale])

    // Échap pour annuler la mesure en cours
    useEffect(() => {
        const handler = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && pendingPoints.length > 0) {
                cancelPending()
            }
        }
        window.addEventListener('keydown', handler)
        return () => window.removeEventListener('keydown', handler)
    }, [pendingPoints.length, cancelPending])

    // La pose de points (clic canvas) est gérée par PixiCanvas.onPointerUp,
    // pas ici — un second listener 'click' natif faisait doublon : chaque
    // clic ajoutait le même point deux fois (une mesure "distance"
    // se complétait dès le 1er clic avec une longueur ≈ 0), et ce
    // listener ne fonctionnait pas du tout au tactile puisque
    // TouchAdapter appelle preventDefault() sur les touch events,
    // ce qui supprime le 'click' de compatibilité synthétisé par le
    // navigateur.

    // Curseur visuel pendant le mode mesure
    useEffect(() => {
        const el = canvasRef.current
        if (!el) return
        el.style.cursor = active ? 'crosshair' : ''
        return () => { el.style.cursor = '' }
    }, [active, canvasRef])

    return (
        <svg
            style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                pointerEvents: 'none',   // les clics passent au canvas en dessous
                zIndex: 10,
            }}
        >
            {measurements.map((m) => (
                <MeasurementRender
                    key={m.id}
                    measurement={m}
                    zoom={zoom}
                    pan={pan}
                    onRemove={removeMeasurement}
                />
            ))}
            <PendingPointsRender points={pendingPoints} zoom={zoom} pan={pan} mode={mode} />
        </svg>
    )
}

// ─── Bouton toggle pour la TopBar ──────────────────────────────────
export const MeasureToolButton: React.FC = () => {
    const { active, mode, toggleActive, setMode, measurements, clearAll } = useMeasureStore()

    return (
        <div style={styles.wrap}>
            <button
                data-tour="measure-btn"
                title={active ? 'Désactiver l\'outil de mesure' : 'Mesurer une distance ou un angle (M)'}
                onClick={toggleActive}
                style={{
                    ...styles.btn,
                    ...(active ? styles.btnActive : {}),
                }}
            >
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                    <line x1="2" y1="14" x2="14" y2="2" stroke="currentColor" strokeWidth="1.5" />
                    <line x1="4" y1="14" x2="2" y2="12" stroke="currentColor" strokeWidth="1.2" />
                    <line x1="7" y1="11" x2="5" y2="9" stroke="currentColor" strokeWidth="1.2" />
                    <line x1="10" y1="8" x2="8" y2="6" stroke="currentColor" strokeWidth="1.2" />
                </svg>
            </button>

            {active && (
                <div style={styles.modeSwitch}>
                    <button
                        style={{ ...styles.modeBtn, ...(mode === 'distance' ? styles.modeBtnActive : {}) }}
                        onClick={() => setMode('distance')}
                    >
                        Distance
                    </button>
                    <button
                        style={{ ...styles.modeBtn, ...(mode === 'angle' ? styles.modeBtnActive : {}) }}
                        onClick={() => setMode('angle')}
                    >
                        Angle
                    </button>
                    {measurements.length > 0 && (
                        <button style={styles.clearBtn} onClick={clearAll} title="Effacer toutes les mesures">
                            ×
                        </button>
                    )}
                </div>
            )}
        </div>
    )
}

// ─── Styles ──────────────────────────────────────────────────────
const styles: Record<string, React.CSSProperties> = {
    wrap: {
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
    },
    btn: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '30px',
        height: '30px',
        borderRadius: '7px',
        border: '0.5px solid var(--border)',
        background: 'transparent',
        color: 'var(--text-secondary)',
        cursor: 'pointer',
    },
    btnActive: {
        background: 'var(--bg-success)',
        borderColor: 'var(--text-success)',
        color: 'var(--text-success)',
    },
    modeSwitch: {
        display: 'flex',
        alignItems: 'center',
        gap: '2px',
        background: 'var(--surface-1)',
        borderRadius: '7px',
        padding: '2px',
    },
    modeBtn: {
        padding: '4px 8px',
        fontSize: '11px',
        border: 'none',
        background: 'transparent',
        color: 'var(--text-secondary)',
        borderRadius: '5px',
        cursor: 'pointer',
    },
    modeBtnActive: {
        background: 'var(--surface-2)',
        color: 'var(--text-primary)',
    },
    clearBtn: {
        width: '20px',
        height: '20px',
        border: 'none',
        background: 'transparent',
        color: 'var(--text-danger)',
        cursor: 'pointer',
        fontSize: '14px',
        lineHeight: 1,
    },
}
