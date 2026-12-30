import React, { useMemo } from 'react'
import { QUANTITIES, type Quantity, type Readings } from '../engine/readings'
import { YoungIntensityChart, DispersionChart, DecayChart, AttenuationChart } from './charts'
import { FormulaPanel } from './FormulaPanel'
import { useMeasureStore } from '../canvas/useMeasureStore'

// ─── Props ───────────────────────────────────────────────────────
interface ResultsPanelProps {
    components: Array<{ type: string; params: Record<string, unknown> }>
    results: Record<string, unknown>
    isRunning: boolean
    fullWidth?: boolean
    // En TP, l'élève mesure lui-même l'interfrange sur le profil.
    hideInterfrange?: boolean
}

// ─── Formatage valeur + unité physique ────────────────────────────
// FIX v1 : les résultats affichaient des pixels ou des valeurs sans unité.
// Toutes les valeurs sont maintenant accompagnées de leur unité physique.

function formatPhysical(value: unknown, unit: string): string {
    if (typeof value !== 'number' || Number.isNaN(value)) return '—'
    if (unit === 'mm') {
        if (Math.abs(value) < 0.001) return `${(value * 1e6).toFixed(1)} nm`
        if (Math.abs(value) < 1) return `${(value * 1000).toFixed(2)} µm`
        return `${value.toFixed(3)} mm`
    }
    if (unit === 'nm') return `${value.toFixed(1)} nm`
    if (unit === '°') return `${value.toFixed(2)}°`
    if (unit === 'mSv/h') return `${value.toFixed(3)} mSv/h`
    if (unit === 'µSv/h') return `${value.toFixed(3)} µSv/h`
    if (unit === 'ms') return `${value.toFixed(1)} ms`
    if (unit === 'eV') return `${value.toFixed(3)} eV`
    if (unit === '') return value.toFixed(4)
    return `${value.toFixed(3)} ${unit}`
}

// ─── Ligne de résultat individuel ─────────────────────────────────
const ResultRow: React.FC<{
    label: string
    value: unknown
    unit: string
    hint?: string
}> = ({ label, value, unit, hint }) => (
    <div style={styles.resultRow} title={hint}>
        <span style={styles.resultLabel}>{label}</span>
        <span style={styles.resultValue}>{typeof value === 'string' ? `${value} ${unit}`.trim() : formatPhysical(value, unit)}</span>
    </div>
)

// ─── Section pliable ──────────────────────────────────────────────
const Section: React.FC<{
    title: string
    children: React.ReactNode
    defaultOpen?: boolean
    bare?: boolean
}> = ({ title, children, defaultOpen = true, bare = false }) => {
    const [open, setOpen] = React.useState(defaultOpen)
    if (bare) return <>{children}</>
    return (
        <div style={styles.section}>
            <button style={styles.sectionHeader} onClick={() => setOpen(!open)}>
                <span style={styles.sectionTitle}>{title}</span>
                <svg
                    width="12" height="12" viewBox="0 0 12 12" fill="none"
                    style={{ transform: open ? 'rotate(0deg)' : 'rotate(-90deg)', transition: 'transform .15s' }}
                >
                    <path d="M2 4 L6 8 L10 4" stroke="currentColor" strokeWidth="1.5"
                        strokeLinecap="round" strokeLinejoin="round" />
                </svg>
            </button>
            {open && <div style={styles.sectionBody}>{children}</div>}
        </div>
    )
}

// ─── Panel principal ──────────────────────────────────────────────
export const ResultsPanel: React.FC<ResultsPanelProps> = ({
    components, results, isRunning, fullWidth = false, hideInterfrange = false,
}) => {
    const panel = fullWidth ? { ...styles.panel, width: '100%', borderLeft: 'none' } : styles.panel
    const compact = fullWidth && hideInterfrange
    const { measurements } = useMeasureStore()

    // ── Onglets ──────────────────────────────────────────────────
    const [tab, setTab] = React.useState<'results' | 'formulas' | 'measures'>('results')

    // ── Extraction des résultats par domaine ──────────────────────
    const wave = results?.waveResults as Record<string, unknown> | undefined
    const nuclear = results?.nuclearResults as Record<string, unknown> | undefined
    const quantum = results?.quantumResults as Record<string, unknown> | undefined
    const spectro = results?.spectroResults as Record<string, unknown> | undefined
    const em = results?.emResults as Record<string, unknown> | undefined
    const images = results?.images as Array<Record<string, unknown>> | undefined
    const readings = (results?.readings ?? {}) as Readings
    const durationMs = results?.durationMs as number | undefined

    // ── Détection du domaine actif ────────────────────────────────
    const hasWave = !!(wave?.youngProfile || wave?.gratingMaxima || wave?.malusFinal !== undefined)
    const hasNuclear = !!nuclear
    const hasQuantum = !!quantum
    const hasSpectro = !!spectro
    const hasEM = !!em
    const hasImages = !!(images?.length)

    // ── Source et lentille pour les graphes contextuels ──────────
    const sourceLens = useMemo(() => {
        const source = components.find((c) => c.type === 'source')
        const lens = components.find((c) => c.type === 'lens')
        return { source, lens }
    }, [components])

    if (!isRunning && !Object.keys(results ?? {}).length) {
        return (
            <aside style={panel}>
                <div style={styles.emptyState}>
                    <svg width="32" height="32" viewBox="0 0 32 32" fill="none" opacity={0.3}>
                        <circle cx="16" cy="16" r="12" stroke="currentColor" strokeWidth="1.5" />
                        <path d="M10 16 Q13 11 16 16 Q19 21 22 16"
                            stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" fill="none" />
                    </svg>
                    <span style={styles.emptyText}>
                        Lance la simulation pour<br />voir les résultats
                    </span>
                    <span style={styles.emptyHint}>Ctrl + Entrée</span>
                </div>
            </aside>
        )
    }

    return (
        <aside style={panel}>
            {/* Tabs */}
            <div style={styles.tabs}>
                {[
                    { id: 'results', label: 'Résultats' },
                    { id: 'formulas', label: 'Formules' },
                    { id: 'measures', label: `Mesures${measurements.length ? ` (${measurements.length})` : ''}` },
                ].map((t) => (
                    <button
                        key={t.id}
                        style={{ ...styles.tab, ...(tab === t.id ? styles.tabActive : {}) }}
                        onClick={() => setTab(t.id as typeof tab)}
                    >
                        {t.label}
                    </button>
                ))}
            </div>

            <div style={styles.body}>

                {/* ── Onglet Résultats ──────────────────────────────── */}
                {tab === 'results' && (
                    <div style={styles.scrollArea}>

                        {/* Performance */}
                        {durationMs !== undefined && !compact && (
                            <div style={styles.perfBadge}>
                                Calculé en {durationMs.toFixed(1)} ms
                            </div>
                        )}

                        {/* Optique géométrique — images conjuguées */}
                        {hasImages && (
                            <Section title="Images conjuguées">
                                {images!.map((img, i) => (
                                    <div key={i} style={styles.imageCard}>
                                        <div style={styles.imageType}>
                                            {images!.length > 1 ? `Lentille ${i + 1} · ` : ''}{img.real ? '🔵 Image réelle' : '🟡 Image virtuelle'}
                                        </div>
                                        <ResultRow
                                            label="Grandissement"
                                            value={img.magnification}
                                            unit=""
                                            hint="m = -d_image / d_objet"
                                        />
                                        <ResultRow label="Distance lentille-image" value={img.distance} unit="mm" hint="1/OA' − 1/OA = 1/f'" />
                                    </div>
                                ))}
                            </Section>
                        )}

                        {/* Optique ondulatoire */}
                        {hasWave && (
                            <Section title="Optique ondulatoire" bare={compact}>
                                {Boolean(wave?.youngProfile) && (
                                    <>
                                        {!hideInterfrange && Boolean(wave.interfrange) && (
                                            <ResultRow
                                                label="Interfrange"
                                                value={wave.interfrange}
                                                unit="mm"
                                                hint="i = λD/d"
                                            />
                                        )}
                                        <YoungIntensityChart
                                            profile={wave.youngProfile as { y: number; I: number }[]}
                                            interfrange={hideInterfrange ? undefined : wave.interfrange as number}
                                            showCursors={components.some((c) => c.type === 'slit2')}
                                            compact={compact}
                                            wavelength={
                                                sourceLens.source
                                                    ? Number((sourceLens.source.params as Record<string, unknown>).wavelength ?? 550)
                                                    : 550
                                            }
                                        />
                                    </>
                                )}

                                {Boolean(wave?.gratingMaxima) && (
                                    <>
                                        <div style={styles.subLabel}>Maxima de diffraction</div>
                                        {(wave.gratingMaxima as { order: number; angle: number }[])
                                            .filter((m) => Math.abs(m.order) <= 2)
                                            .map((m) => (
                                                <ResultRow
                                                    key={m.order}
                                                    label={`Ordre ${m.order > 0 ? '+' : ''}${m.order}`}
                                                    value={m.angle}
                                                    unit="°"
                                                    hint="d·sin(θ) = m·λ"
                                                />
                                            ))}
                                    </>
                                )}

                                {wave?.malusFinal !== undefined && (
                                    <>
                                        <ResultRow
                                            label="Intensité transmise I/I₁"
                                            value={wave.malusFinal}
                                            unit=""
                                            hint="I = I₁·cos²(θ)"
                                        />
                                        <ResultRow
                                            label="Angle relatif"
                                            value={wave.malusAngle}
                                            unit="°"
                                        />
                                    </>
                                )}
                            </Section>
                        )}

                        {/* Dispersion — si une lentille est présente */}
                        {sourceLens.lens && (
                            <Section title="Dispersion du matériau" defaultOpen={false}>
                                <DispersionChart
                                    material={String((sourceLens.lens.params as Record<string, unknown>).material ?? 'BK7')}
                                    currentWavelength={
                                        sourceLens.source
                                            ? Number((sourceLens.source.params as Record<string, unknown>).wavelength ?? 550)
                                            : undefined
                                    }
                                />
                            </Section>
                        )}

                        {/* Nucléaire */}
                        {hasNuclear && (
                            <Section title="Physique nucléaire">
                                <ResultRow
                                    label="Débit de dose"
                                    value={nuclear!.doseRate_uSvh}
                                    unit="µSv/h"
                                    hint="D = Γ·A/r²"
                                />
                                <ResultRow
                                    label="Atténuation totale"
                                    value={nuclear!.totalAttenuation}
                                    unit="%"
                                />
                                {Boolean(nuclear!.decayProfile) && (
                                    <DecayChart
                                        profile={nuclear!.decayProfile as { t: number; A: number }[]}
                                    />
                                )}
                                {Boolean(nuclear!.attenuationProfile) && (
                                    <AttenuationChart
                                        profile={nuclear!.attenuationProfile as { x: number; i: number }[]}
                                        hvl={nuclear!.hvl as number | undefined}
                                    />
                                )}
                            </Section>
                        )}

                        {/* Quantique */}
                        {hasQuantum && (
                            <Section title="Optique quantique">
                                {Boolean(quantum!.photoelectric) && (() => {
                                    const pe = quantum!.photoelectric as Record<string, unknown>
                                    return (
                                        <>
                                            <ResultRow
                                                label="Énergie photon"
                                                value={pe.photon_energy_ev}
                                                unit="eV"
                                                hint="E = hc/λ"
                                            />
                                            {(pe.metals as Array<{ name: string; emitted: boolean; kinetic_ev: number }>)
                                                ?.filter((m) => m.emitted)
                                                .slice(0, 3)
                                                .map((m) => (
                                                    <ResultRow
                                                        key={m.name}
                                                        label={`Ec (${m.name})`}
                                                        value={m.kinetic_ev}
                                                        unit="eV"
                                                        hint={`Ec = E − φ(${m.name})`}
                                                    />
                                                ))}
                                        </>
                                    )
                                })()}
                                {quantum!.chsh !== undefined && (
                                    <ResultRow
                                        label="Paramètre CHSH"
                                        value={quantum!.chsh}
                                        unit=""
                                        hint="Violation de Bell si S > 2"
                                    />
                                )}
                            </Section>
                        )}

                        {/* EM / FDTD */}
                        {hasEM && (
                            <Section title="Électromagnétisme (FDTD)">
                                <ResultRow
                                    label="Durée calcul"
                                    value={(em!.duration_ms as number)}
                                    unit="ms"
                                />
                                <ResultRow
                                    label="Grille"
                                    value={(em!.grid_size as number)}
                                    unit="× cells"
                                />
                                <div style={styles.fdtdHint}>
                                    Le champ Ez est affiché sur le canvas.
                                </div>
                            </Section>
                        )}

                        {/* Spectroscopie */}
                        {hasSpectro && (
                            <Section title="Spectroscopie">
                                <ResultRow
                                    label="Élément"
                                    value={(spectro!.element as string)}
                                    unit=""
                                />
                                {(spectro!.lines as Array<{ wl_nm: number; name: string; intensity: number }>)
                                    ?.slice(0, 5)
                                    .map((line) => (
                                        <ResultRow
                                            key={line.name}
                                            label={line.name}
                                            value={line.wl_nm}
                                            unit="nm"
                                        />
                                    ))}
                            </Section>
                        )}

                        {Object.keys(readings).length > 0 && (
                            <Section title="Grandeurs mesurées">
                                {(Object.keys(readings) as Quantity[]).map((q) => (
                                    <ResultRow key={q} label={QUANTITIES[q].label} value={readings[q]} unit={QUANTITIES[q].unit} />
                                ))}
                            </Section>
                        )}

                        {/* Aucun résultat */}
                        {!Object.keys(readings).length && !hasWave && !hasNuclear && !hasQuantum && !hasSpectro && !hasEM && !hasImages && (
                            <div style={styles.noResults}>
                                La simulation a terminé mais n'a produit aucun résultat
                                identifiable pour ce montage.
                            </div>
                        )}
                    </div>
                )}

                {/* ── Onglet Formules ───────────────────────────────── */}
                {tab === 'formulas' && (
                    <FormulaPanel
                        components={components}
                        results={hideInterfrange && wave ? { ...results, waveResults: { ...wave, interfrange: undefined } } : results}
                    />
                )}

                {/* ── Onglet Mesures ────────────────────────────────── */}
                {tab === 'measures' && (
                    <div style={styles.scrollArea}>
                        {measurements.length === 0 ? (
                            <div style={styles.emptyMeasures}>
                                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" opacity={0.4}>
                                    <line x1="3" y1="21" x2="21" y2="3" stroke="currentColor" strokeWidth="1.5" />
                                    <line x1="5" y1="21" x2="3" y2="19" stroke="currentColor" strokeWidth="1.2" />
                                    <line x1="10" y1="16" x2="8" y2="14" stroke="currentColor" strokeWidth="1.2" />
                                    <line x1="15" y1="11" x2="13" y2="9" stroke="currentColor" strokeWidth="1.2" />
                                </svg>
                                <span>
                                    Active l'outil mesure (icône règle) puis clique
                                    deux points sur le canvas pour mesurer une distance.
                                </span>
                            </div>
                        ) : (
                            measurements.map((m) => (
                                <div key={m.id} style={styles.measureRow}>
                                    <div style={styles.measureIcon}>
                                        {m.type === 'distance' ? '↔' : '∠'}
                                    </div>
                                    <div style={styles.measureInfo}>
                                        <div style={styles.measureValue}>
                                            {m.type === 'distance'
                                                ? formatPhysical(m.valueMm, 'mm')
                                                : formatPhysical(m.valueDeg ?? 0, '°')}
                                        </div>
                                        {m.label && <div style={styles.measureLabel}>{m.label}</div>}
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                )}

            </div>
        </aside>
    )
}

// ─── Styles ──────────────────────────────────────────────────────
const styles: Record<string, React.CSSProperties> = {
    panel: {
        width: '240px',
        minWidth: '240px',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--surface-1)',
        borderLeft: '0.5px solid var(--border)',
        overflow: 'hidden',
    },
    tabs: {
        display: 'flex',
        borderBottom: '0.5px solid var(--border)',
        flexShrink: 0,
    },
    tab: {
        flex: 1,
        padding: '8px 4px',
        fontSize: '11px',
        border: 'none',
        background: 'transparent',
        color: 'var(--text-secondary)',
        cursor: 'pointer',
        borderBottom: '2px solid transparent',
        transition: 'all .15s',
    },
    tabActive: {
        color: 'var(--text-accent)',
        borderBottomColor: 'var(--text-accent)',
    },
    body: {
        flex: 1,
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
    },
    scrollArea: {
        flex: 1,
        overflowY: 'auto',
        padding: '8px',
        display: 'flex',
        flexDirection: 'column',
        gap: '6px',
    },
    perfBadge: {
        fontSize: '10px',
        color: 'var(--text-secondary)',
        textAlign: 'right',
        fontFamily: 'var(--font-mono)',
        padding: '2px 4px',
    },
    section: {
        background: 'var(--surface-2)',
        borderRadius: '8px',
        overflow: 'hidden',
        border: '0.5px solid var(--border)',
    },
    sectionHeader: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        width: '100%',
        padding: '7px 10px',
        background: 'none',
        border: 'none',
        cursor: 'pointer',
        color: 'var(--text-secondary)',
    },
    sectionTitle: {
        fontSize: '11px',
        fontWeight: 500,
        textTransform: 'uppercase',
        letterSpacing: '0.04em',
    },
    sectionBody: {
        padding: '4px 10px 10px',
        display: 'flex',
        flexDirection: 'column',
        gap: '4px',
    },
    resultRow: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'baseline',
        padding: '3px 0',
        borderBottom: '0.5px solid var(--border)',
    },
    resultLabel: {
        fontSize: '11px',
        color: 'var(--text-secondary)',
        flex: 1,
    },
    resultValue: {
        fontSize: '12px',
        fontFamily: 'var(--font-mono)',
        color: 'var(--text-primary)',
        fontWeight: 500,
    },
    imageCard: {
        background: 'var(--surface-1)',
        borderRadius: '6px',
        padding: '6px 8px',
        marginBottom: '4px',
        display: 'flex',
        flexDirection: 'column',
        gap: '3px',
    },
    imageType: {
        fontSize: '11px',
        fontWeight: 500,
        color: 'var(--text-primary)',
        marginBottom: '2px',
    },
    subLabel: {
        fontSize: '11px',
        color: 'var(--text-secondary)',
        marginTop: '4px',
        marginBottom: '2px',
    },
    fdtdHint: {
        fontSize: '11px',
        color: 'var(--text-secondary)',
        fontStyle: 'italic',
        marginTop: '4px',
    },
    noResults: {
        fontSize: '12px',
        color: 'var(--text-secondary)',
        lineHeight: 1.6,
        padding: '16px 8px',
        textAlign: 'center',
    },
    emptyState: {
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '10px',
        height: '100%',
        padding: '20px',
        textAlign: 'center',
    },
    emptyText: {
        fontSize: '12px',
        color: 'var(--text-secondary)',
        lineHeight: 1.6,
    },
    emptyHint: {
        fontSize: '11px',
        color: 'var(--text-secondary)',
        fontFamily: 'var(--font-mono)',
        background: 'var(--surface-2)',
        padding: '3px 8px',
        borderRadius: '5px',
        opacity: 0.7,
    },
    emptyMeasures: {
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '10px',
        padding: '20px 12px',
        textAlign: 'center',
        fontSize: '12px',
        color: 'var(--text-secondary)',
        lineHeight: 1.6,
    },
    measureRow: {
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        padding: '8px 10px',
        background: 'var(--surface-2)',
        borderRadius: '8px',
        border: '0.5px solid var(--border)',
    },
    measureIcon: {
        fontSize: '16px',
        color: 'var(--text-accent)',
        width: '20px',
        textAlign: 'center',
    },
    measureInfo: {
        flex: 1,
    },
    measureValue: {
        fontSize: '13px',
        fontFamily: 'var(--font-mono)',
        color: 'var(--text-primary)',
        fontWeight: 500,
    },
    measureLabel: {
        fontSize: '11px',
        color: 'var(--text-secondary)',
        marginTop: '1px',
    },
}
