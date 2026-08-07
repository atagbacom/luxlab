import React, { useState } from 'react'

// ─── Props ───────────────────────────────────────────────────────
interface ExportPanelProps {
    canvasRef: React.RefObject<HTMLCanvasElement | null>
    components: Array<{ type: string; label: string; params: Record<string, unknown> }>
    results: Record<string, unknown>
    projectName: string
}

// ─── Export PNG ───────────────────────────────────────────────────
async function exportPNG(
    canvas: HTMLCanvasElement,
    filename: string
) {
    const dataURL = canvas.toDataURL('image/png', 1.0)
    const a = document.createElement('a')
    a.href = dataURL
    a.download = `${filename}.png`
    a.click()
}

// ─── Export CSV des résultats bruts ──────────────────────────────
function exportCSV(
    results: Record<string, unknown>,
    filename: string
) {
    const rows: string[] = ['type,key,value']

    const flatten = (obj: Record<string, unknown>, prefix = '') => {
        for (const [k, v] of Object.entries(obj)) {
            const key = prefix ? `${prefix}.${k}` : k
            if (typeof v === 'number') {
                rows.push(`data,${key},${v}`)
            } else if (Array.isArray(v) && v.length > 0 && typeof v[0] === 'object') {
                // Tableau de points — exporter les premières colonnes
                const headers = Object.keys(v[0] as object).join(';')
                rows.push(`#array,${key},${headers}`)
                for (const point of v.slice(0, 500)) {
                    const values = Object.values(point as object).join(';')
                    rows.push(`point,${key},${values}`)
                }
            } else if (typeof v === 'string') {
                rows.push(`info,${key},${v}`)
            }
        }
    }

    flatten(results)

    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${filename}_resultats.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// ─── Export PDF avec image canvas ─────────────────────────────────
// FIX v1 : le PDF généré ne contenait que du texte sans image du canvas.
// La v2 inclut d'abord un screenshot du canvas, puis les données.
async function exportPDF(
    canvas: HTMLCanvasElement | null,
    components: ExportPanelProps['components'],
    results: Record<string, unknown>,
    projectName: string
) {
    // Import dynamique de jsPDF — chargé uniquement quand nécessaire
    const { jsPDF } = await import('jspdf')
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
    const W = 210
    const pad = 16

    // ── En-tête ──────────────────────────────────────────────────
    doc.setFillColor(14, 14, 12)
    doc.rect(0, 0, W, 28, 'F')

    doc.setTextColor(255, 255, 255)
    doc.setFontSize(14)
    doc.setFont('helvetica', 'bold')
    doc.text('LuxLab', pad, 12)

    doc.setFontSize(8)
    doc.setFont('helvetica', 'normal')
    doc.text('Rapport de simulation', pad, 18)
    doc.text(projectName, pad, 24)
    doc.text(new Date().toLocaleDateString('fr-FR'), W - pad, 24, { align: 'right' })

    let y = 36

    // ── Image du canvas ───────────────────────────────────────────
    if (canvas) {
        const canvasImage = canvas.toDataURL('image/png', 0.92)
        const canvasW = canvas.width
        const canvasH = canvas.height
        const ratio = canvasH / canvasW
        const imgW = W - pad * 2
        const imgH = Math.min(imgW * ratio, 80)

        doc.addImage(canvasImage, 'PNG', pad, y, imgW, imgH)
        doc.setDrawColor(46, 46, 43)
        doc.rect(pad, y, imgW, imgH)
        y += imgH + 8
    }

    // ── Composants ────────────────────────────────────────────────
    doc.setTextColor(30, 30, 28)
    doc.setFontSize(10)
    doc.setFont('helvetica', 'bold')
    doc.text('Composants', pad, y)
    y += 5

    doc.setFontSize(8)
    doc.setFont('helvetica', 'normal')
    for (const comp of components) {
        if (y > 260) { doc.addPage(); y = 20 }
        doc.setFillColor(245, 244, 240)
        doc.rect(pad, y - 2, W - pad * 2, 7, 'F')
        doc.setTextColor(30, 30, 28)
        doc.text(comp.label, pad + 2, y + 2)
        const params = Object.entries(comp.params)
            .slice(0, 4)
            .map(([k, v]) => `${k}: ${v}`)
            .join(' · ')
        doc.setTextColor(120, 118, 110)
        doc.text(params, pad + 50, y + 2, { maxWidth: W - pad * 2 - 54 })
        y += 8
    }

    y += 4

    // ── Résultats numériques clés ─────────────────────────────────
    const waveResults = results?.waveResults as Record<string, unknown> | undefined

    if (waveResults?.interfrange) {
        if (y > 260) { doc.addPage(); y = 20 }
        doc.setFontSize(10)
        doc.setFont('helvetica', 'bold')
        doc.setTextColor(30, 30, 28)
        doc.text('Résultats ondulatoires', pad, y)
        y += 5

        doc.setFontSize(8)
        doc.setFont('helvetica', 'normal')
        const interfrange = waveResults.interfrange as number
        doc.text(
            `Interfrange : ${(interfrange * 1000).toFixed(2)} µm  (formule : i = λD/d)`,
            pad + 2, y
        )
        y += 6
    }

    // ── Pied de page ─────────────────────────────────────────────
    const pages = doc.getNumberOfPages()
    for (let p = 1; p <= pages; p++) {
        doc.setPage(p)
        doc.setFillColor(245, 244, 240)
        doc.rect(0, 283, W, 14, 'F')
        doc.setFontSize(7)
        doc.setTextColor(120, 118, 110)
        doc.text('LuxLab v2 — Simulateur de physique optique', pad, 290)
        doc.text(`Page ${p} / ${pages}`, W - pad, 290, { align: 'right' })
    }

    doc.save(`${projectName.replace(/\s+/g, '_')}_rapport.pdf`)
}

// ─── Composant ───────────────────────────────────────────────────
export const ExportPanel: React.FC<ExportPanelProps> = ({
    canvasRef, components, results, projectName,
}) => {
    const [loading, setLoading] = useState<string | null>(null)

    const handle = async (type: string, fn: () => Promise<void>) => {
        setLoading(type)
        try {
            await fn()
        } catch (err) {
            console.error('[Export] Erreur:', err)
            alert(`Erreur lors de l'export ${type}`)
        } finally {
            setLoading(null)
        }
    }

    const name = projectName || 'luxlab_simulation'

    return (
        <div style={styles.wrap}>
            <div style={styles.title}>Exporter</div>

            <div style={styles.grid}>
                {/* PNG */}
                <button
                    style={styles.btn}
                    disabled={loading !== null}
                    onClick={() => handle('PNG', async () => {
                        if (canvasRef.current) await exportPNG(canvasRef.current, name)
                    })}
                >
                    <div style={styles.btnIcon}>
                        <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
                            <rect x="2" y="2" width="14" height="14" rx="2" stroke="currentColor" strokeWidth="1.2" />
                            <circle cx="6.5" cy="6.5" r="1.5" fill="currentColor" opacity="0.6" />
                            <path d="M2 12 L6 8 L9 11 L12 7 L16 12" stroke="currentColor" strokeWidth="1.2"
                                strokeLinecap="round" strokeLinejoin="round" fill="none" />
                        </svg>
                    </div>
                    <div style={styles.btnLabel}>Image PNG</div>
                    <div style={styles.btnDesc}>Canvas + composants</div>
                </button>

                {/* PDF */}
                <button
                    style={styles.btn}
                    disabled={loading !== null}
                    onClick={() => handle('PDF', async () => {
                        await exportPDF(canvasRef.current ?? null, components, results, name)
                    })}
                >
                    <div style={styles.btnIcon}>
                        <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
                            <rect x="3" y="1" width="12" height="16" rx="1.5" stroke="currentColor" strokeWidth="1.2" />
                            <line x1="6" y1="6" x2="12" y2="6" stroke="currentColor" strokeWidth="1" opacity="0.6" />
                            <line x1="6" y1="9" x2="12" y2="9" stroke="currentColor" strokeWidth="1" opacity="0.6" />
                            <line x1="6" y1="12" x2="10" y2="12" stroke="currentColor" strokeWidth="1" opacity="0.6" />
                        </svg>
                    </div>
                    <div style={styles.btnLabel}>Rapport PDF</div>
                    <div style={styles.btnDesc}>Image + données</div>
                </button>

                {/* CSV */}
                <button
                    style={styles.btn}
                    disabled={loading !== null || !Object.keys(results).length}
                    onClick={() => handle('CSV', async () => {
                        exportCSV(results, name)
                    })}
                >
                    <div style={styles.btnIcon}>
                        <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
                            <rect x="2" y="2" width="14" height="14" rx="1.5" stroke="currentColor" strokeWidth="1.2" />
                            <line x1="2" y1="6" x2="16" y2="6" stroke="currentColor" strokeWidth="0.8" opacity="0.5" />
                            <line x1="2" y1="10" x2="16" y2="10" stroke="currentColor" strokeWidth="0.8" opacity="0.5" />
                            <line x1="2" y1="14" x2="16" y2="14" stroke="currentColor" strokeWidth="0.8" opacity="0.5" />
                            <line x1="6" y1="2" x2="6" y2="16" stroke="currentColor" strokeWidth="0.8" opacity="0.5" />
                        </svg>
                    </div>
                    <div style={styles.btnLabel}>Données CSV</div>
                    <div style={styles.btnDesc}>Résultats bruts</div>
                </button>
            </div>

            {loading && (
                <div style={styles.loadingMsg}>
                    Export {loading} en cours…
                </div>
            )}
        </div>
    )
}

// ─── Styles ──────────────────────────────────────────────────────
const styles: Record<string, React.CSSProperties> = {
    wrap: {
        padding: '12px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
    },
    title: {
        fontSize: '12px',
        fontWeight: 500,
        color: 'var(--text-secondary)',
        textTransform: 'uppercase',
        letterSpacing: '0.04em',
    },
    grid: {
        display: 'flex',
        flexDirection: 'column',
        gap: '6px',
    },
    btn: {
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        padding: '10px 12px',
        background: 'var(--surface-1)',
        border: '0.5px solid var(--border)',
        borderRadius: '8px',
        cursor: 'pointer',
        textAlign: 'left',
        transition: 'all .15s',
        color: 'var(--text-primary)',
    },
    btnIcon: {
        color: 'var(--text-accent)',
        flexShrink: 0,
        display: 'flex',
        alignItems: 'center',
    },
    btnLabel: {
        fontSize: '12px',
        fontWeight: 500,
        color: 'var(--text-primary)',
        flex: 1,
    },
    btnDesc: {
        fontSize: '11px',
        color: 'var(--text-secondary)',
    },
    loadingMsg: {
        fontSize: '11px',
        color: 'var(--text-secondary)',
        textAlign: 'center',
        fontStyle: 'italic',
    },
}
