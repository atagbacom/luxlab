import React, { useState } from 'react'
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ReferenceLine, Area, AreaChart,
} from 'recharts'

// ─── Thème graphique cohérent avec le reste de l'app ──────────────
const CHART_COLORS = {
  grid:   '#2e2e2b',
  axis:   '#888780',
  line:   '#5b9bd5',
  area:   '#5b9bd5',
  accent: '#7ecb8f',
  text:   '#e8e6df',
}

// ─── Tooltip custom ────────────────────────────────────────────────
const ChartTooltip: React.FC<{
  active?: boolean
  payload?: Array<{ value: number; name: string }>
  label?: number
  xUnit?: string
  yUnit?: string
}> = ({ active, payload, label, xUnit = '', yUnit = '' }) => {
  if (!active || !payload?.length) return null
  return (
    <div style={styles.tooltip}>
      <div style={styles.tooltipLabel}>
        {typeof label === 'number' ? label.toFixed(3) : label} {xUnit}
      </div>
      {payload.map((p, i) => (
        <div key={i} style={styles.tooltipValue}>
          {p.name}: {p.value.toFixed(4)} {yUnit}
        </div>
      ))}
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════
// I(y) — Profil d'intensité de Young
// ═══════════════════════════════════════════════════════════════

// Marges du tracé dans la carte, en pixels (axe vertical de 60 moins 16).
const PLOT = { left: 44, right: 8 }

interface YoungChartProps {
  profile:     { y: number; I: number }[]
  interfrange?: number
  wavelength?: number
  showCursors?: boolean
  /** Sur téléphone pendant un TP : l'essentiel tient au-dessus de la fiche. */
  compact?: boolean
}

export const YoungIntensityChart: React.FC<YoungChartProps> = ({
  profile, interfrange, wavelength, showCursors = false, compact = false,
}) => {
  // Positions en fraction de la fenêtre : elles gardent un sens quand
  // l'échelle change avec le montage.
  const [cursors, setCursors] = useState<[number, number]>([0.4, 0.6])
  if (!profile?.length) return <EmptyChart label="Aucun profil de Young disponible" />

  const data = profile.map((p) => ({ y: p.y, I: p.I }))
  const lo = data[0].y
  const span = data[data.length - 1].y - lo
  const at = (f: number) => data[Math.round(f * (data.length - 1))].y
  const [y1, y2] = [at(cursors[0]), at(cursors[1])]

  // Le doigt déplace le curseur le plus proche, directement sur le graphe.
  const drag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!showCursors || (e.type === 'pointermove' && !e.buttons)) return
    const box = e.currentTarget.getBoundingClientRect()
    const f = Math.min(1, Math.max(0, (e.clientX - box.left - PLOT.left) / (box.width - PLOT.left - PLOT.right)))
    setCursors((c) => (Math.abs(f - c[0]) < Math.abs(f - c[1]) ? [f, c[1]] : [c[0], f]))
  }

  // Couleur de la ligne selon λ (approximation simple)
  const lineColor = wavelength
    ? wavelengthToHex(wavelength)
    : CHART_COLORS.line

  return (
    <div style={styles.chartWrap}>
      {!compact && <div style={styles.chartTitle}>Profil d'intensité I(y)</div>}
      {showCursors && (
        <div style={{ fontSize: '13px', textAlign: 'center', color: 'var(--text-primary)', paddingBottom: '4px' }}>
          Écart entre les curseurs : <strong>{Math.abs(y2 - y1).toFixed(3).replace('.', ',')} mm</strong>
        </div>
      )}
      <div onPointerDown={drag} onPointerMove={drag} style={{ touchAction: 'pan-y', cursor: showCursors ? 'ew-resize' : undefined }}>
      <ResponsiveContainer width="100%" height={compact ? 120 : 180}>
        <AreaChart data={data} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
          <defs>
            <linearGradient id="youngGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%"  stopColor={lineColor} stopOpacity={0.4} />
              <stop offset="100%" stopColor={lineColor} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="2 4" stroke={CHART_COLORS.grid} />
          <XAxis
            dataKey="y"
            type="number"
            domain={[lo, lo + span]}
            tick={{ fontSize: 10, fill: CHART_COLORS.axis }}
            tickFormatter={(v) => v.toFixed(1)}
            label={{ value: 'y (mm)', position: 'insideBottom', offset: -2, fontSize: 10, fill: CHART_COLORS.axis }}
          />
          <YAxis
            tick={{ fontSize: 10, fill: CHART_COLORS.axis }}
            label={{ value: 'I (u.a.)', angle: -90, position: 'insideLeft', fontSize: 10, fill: CHART_COLORS.axis }}
          />
          <Tooltip content={<ChartTooltip xUnit="mm" yUnit="" />} />
          <Area
            type="monotone"
            dataKey="I"
            stroke={lineColor}
            strokeWidth={1.5}
            fill="url(#youngGradient)"
            isAnimationActive={false}
          />
          {showCursors && <ReferenceLine x={y1} stroke={CHART_COLORS.accent} strokeWidth={1.5} />}
          {showCursors && <ReferenceLine x={y2} stroke="#e6a84a" strokeWidth={1.5} />}
        </AreaChart>
      </ResponsiveContainer>
      </div>
      {showCursors && (
        <div style={{ display: 'grid', gap: '6px', padding: '6px 0' }}>
          {([0, 1] as const).map((k) => (
            <input
              key={k} type="range" min={0} max={1} step={1 / (data.length - 1)} value={cursors[k]}
              aria-label={`Curseur ${k + 1}`}
              onChange={(e) => {
                const v = Number(e.target.value)
                setCursors((c) => (k === 0 ? [v, c[1]] : [c[0], v]))
              }}
              style={{ width: '100%', height: '28px', accentColor: k === 0 ? CHART_COLORS.accent : '#e6a84a' }}
            />
          ))}
        </div>
      )}
      {interfrange && (
        <div style={styles.chartCaption}>
          Interfrange mesurée : <strong>{(interfrange * 1000).toFixed(1)} µm</strong>
        </div>
      )}
      <div style={styles.chartLimitNote}>
        Calcul valable pour des angles serrés (jusqu'à environ 15° par
        rapport à l'axe) et une lumière parfaitement cohérente ; l'intensité
        est suivie le long d'un seul axe, pas sur une image complète.
      </div>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════
// n(λ) — Courbe de dispersion (indice de Cauchy)
// ═══════════════════════════════════════════════════════════════

interface DispersionChartProps {
  material: string
  currentWavelength?: number
}

const CAUCHY_COEFFS: Record<string, [number, number]> = {
  'BK7':          [1.5168, 0.00420],
  'Fused Silica': [1.4580, 0.00354],
  'Sapphire':     [1.7550, 0.01080],
  'ZnSe':         [2.4360, 0.09000],
  'CaF2':         [1.4260, 0.00270],
}

export const DispersionChart: React.FC<DispersionChartProps> = ({
  material, currentWavelength,
}) => {
  const [a, b] = CAUCHY_COEFFS[material] ?? CAUCHY_COEFFS['BK7']

  // Génère la courbe n(λ) sur le visible 380-780nm
  const data = Array.from({ length: 81 }, (_, i) => {
    const wl_nm = 380 + i * 5
    const wl_um = wl_nm / 1000
    const n = a + b / (wl_um * wl_um)
    return { wl: wl_nm, n: Number(n.toFixed(5)) }
  })

  const currentN = currentWavelength
    ? a + b / ((currentWavelength / 1000) ** 2)
    : null

  return (
    <div style={styles.chartWrap}>
      <div style={styles.chartTitle}>Dispersion n(λ) — {material}</div>
      <ResponsiveContainer width="100%" height={160}>
        <LineChart data={data} margin={{ top: 4, right: 8, left: -8, bottom: 0 }}>
          <CartesianGrid strokeDasharray="2 4" stroke={CHART_COLORS.grid} />
          <XAxis
            dataKey="wl"
            tick={{ fontSize: 10, fill: CHART_COLORS.axis }}
            label={{ value: 'λ (nm)', position: 'insideBottom', offset: -2, fontSize: 10, fill: CHART_COLORS.axis }}
          />
          <YAxis
            domain={['dataMin - 0.001', 'dataMax + 0.001']}
            tick={{ fontSize: 10, fill: CHART_COLORS.axis }}
            tickFormatter={(v) => v.toFixed(3)}
          />
          <Tooltip content={<ChartTooltip xUnit="nm" yUnit="" />} />
          <Line
            type="monotone"
            dataKey="n"
            stroke={CHART_COLORS.line}
            strokeWidth={1.5}
            dot={false}
          />
          {currentWavelength && (
            <ReferenceLine
              x={currentWavelength}
              stroke={CHART_COLORS.accent}
              strokeDasharray="3 3"
              label={{ value: `λ=${currentWavelength}nm`, fontSize: 9, fill: CHART_COLORS.accent, position: 'top' }}
            />
          )}
        </LineChart>
      </ResponsiveContainer>
      {currentN && (
        <div style={styles.chartCaption}>
          n({currentWavelength}nm) = <strong>{currentN.toFixed(4)}</strong>
        </div>
      )}
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════
// A(t) — Décroissance radioactive
// ═══════════════════════════════════════════════════════════════

interface DecayChartProps {
  profile: { t: number; A: number }[]
  tHalf?:  number
  unit?:   string
}

export const DecayChart: React.FC<DecayChartProps> = ({ profile, tHalf, unit = 'ans' }) => {
  if (!profile?.length) return <EmptyChart label="Aucune courbe de décroissance disponible" />

  return (
    <div style={styles.chartWrap}>
      <div style={styles.chartTitle}>Décroissance radioactive A(t)</div>
      <ResponsiveContainer width="100%" height={160}>
        <LineChart data={profile} margin={{ top: 4, right: 8, left: -8, bottom: 0 }}>
          <CartesianGrid strokeDasharray="2 4" stroke={CHART_COLORS.grid} />
          <XAxis
            dataKey="t"
            tick={{ fontSize: 10, fill: CHART_COLORS.axis }}
            tickFormatter={(v) => v.toFixed(0)}
            label={{ value: `t (${unit})`, position: 'insideBottom', offset: -2, fontSize: 10, fill: CHART_COLORS.axis }}
          />
          <YAxis
            tick={{ fontSize: 10, fill: CHART_COLORS.axis }}
            label={{ value: 'A/A₀', angle: -90, position: 'insideLeft', fontSize: 10, fill: CHART_COLORS.axis }}
          />
          <Tooltip content={<ChartTooltip xUnit={unit} yUnit="" />} />
          <Line type="monotone" dataKey="A" stroke="#e05c5c" strokeWidth={1.5} dot={false} />
          {tHalf && (
            <ReferenceLine
              x={tHalf}
              stroke={CHART_COLORS.accent}
              strokeDasharray="3 3"
              label={{ value: 'T½', fontSize: 9, fill: CHART_COLORS.accent, position: 'top' }}
            />
          )}
          <ReferenceLine y={0.5} stroke={CHART_COLORS.axis} strokeDasharray="2 2" opacity={0.4} />
        </LineChart>
      </ResponsiveContainer>
      {tHalf && (
        <div style={styles.chartCaption}>
          Demi-vie : <strong>{tHalf} {unit}</strong>
        </div>
      )}
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════
// Attenuation(x) — Profil d'atténuation nucléaire
// ═══════════════════════════════════════════════════════════════

interface AttenuationChartProps {
  profile: { x: number; i: number }[]
  hvl?:    number
  material?: string
}

export const AttenuationChart: React.FC<AttenuationChartProps> = ({
  profile, hvl, material,
}) => {
  if (!profile?.length) return <EmptyChart label="Aucun profil d'atténuation disponible" />

  return (
    <div style={styles.chartWrap}>
      <div style={styles.chartTitle}>
        Atténuation {material ? `— ${material}` : ''}
      </div>
      <ResponsiveContainer width="100%" height={160}>
        <LineChart data={profile} margin={{ top: 4, right: 8, left: -8, bottom: 0 }}>
          <CartesianGrid strokeDasharray="2 4" stroke={CHART_COLORS.grid} />
          <XAxis
            dataKey="x"
            tick={{ fontSize: 10, fill: CHART_COLORS.axis }}
            tickFormatter={(v) => v.toFixed(1)}
            label={{ value: 'épaisseur (cm)', position: 'insideBottom', offset: -2, fontSize: 10, fill: CHART_COLORS.axis }}
          />
          <YAxis
            tick={{ fontSize: 10, fill: CHART_COLORS.axis }}
            label={{ value: 'I/I₀', angle: -90, position: 'insideLeft', fontSize: 10, fill: CHART_COLORS.axis }}
          />
          <Tooltip content={<ChartTooltip xUnit="cm" yUnit="" />} />
          <Line type="monotone" dataKey="i" stroke="#e6a84a" strokeWidth={1.5} dot={false} />
          {hvl && (
            <ReferenceLine
              x={hvl}
              stroke={CHART_COLORS.accent}
              strokeDasharray="3 3"
              label={{ value: 'CDA', fontSize: 9, fill: CHART_COLORS.accent, position: 'top' }}
            />
          )}
          <ReferenceLine y={0.5} stroke={CHART_COLORS.axis} strokeDasharray="2 2" opacity={0.4} />
        </LineChart>
      </ResponsiveContainer>
      {hvl && (
        <div style={styles.chartCaption}>
          Couche de demi-atténuation : <strong>{hvl.toFixed(2)} cm</strong>
        </div>
      )}
    </div>
  )
}

// ─── Empty state commun ────────────────────────────────────────────
const EmptyChart: React.FC<{ label: string }> = ({ label }) => (
  <div style={styles.emptyChart}>{label}</div>
)

// ─── Utilitaire couleur λ→hex (approximation, indépendante du backend) ──
function wavelengthToHex(wl: number): string {
  if (wl < 440) return '#8b5cf6'
  if (wl < 490) return '#3b82f6'
  if (wl < 510) return '#06b6d4'
  if (wl < 580) return '#22c55e'
  if (wl < 645) return '#eab308'
  return '#ef4444'
}

// ─── Styles ──────────────────────────────────────────────────────
const styles: Record<string, React.CSSProperties> = {
  chartWrap: {
    background: 'var(--surface-1)',
    border: '0.5px solid var(--border)',
    borderRadius: '10px',
    padding: '10px 8px 6px',
  },
  chartTitle: {
    fontSize: '11px',
    fontWeight: 500,
    color: 'var(--text-secondary)',
    marginBottom: '4px',
    paddingLeft: '4px',
  },
  chartCaption: {
    fontSize: '11px',
    color: 'var(--text-secondary)',
    textAlign: 'center',
    padding: '4px 0 2px',
  },
  chartLimitNote: {
    fontSize: '10px',
    lineHeight: 1.4,
    color: 'var(--text-secondary)',
    opacity: 0.7,
    textAlign: 'center',
    padding: '4px 10px 2px',
  },
  emptyChart: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    height: '140px',
    fontSize: '12px',
    color: 'var(--text-secondary)',
    background: 'var(--surface-1)',
    borderRadius: '10px',
    border: '0.5px dashed var(--border)',
  },
  tooltip: {
    background: 'var(--surface-2)',
    border: '0.5px solid var(--border)',
    borderRadius: '8px',
    padding: '6px 10px',
    fontSize: '11px',
  },
  tooltipLabel: {
    color: 'var(--text-secondary)',
    marginBottom: '2px',
  },
  tooltipValue: {
    color: 'var(--text-primary)',
    fontFamily: 'var(--font-mono, monospace)',
  },
}
