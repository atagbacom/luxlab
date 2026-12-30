import React from 'react'
import { fitLine } from './answers'

// Nuage de points et droite d'ajustement, en SVG : reste lisible sur un
// petit écran et ne charge aucune bibliothèque.

interface Props { points: { x: number; y: number }[]; xLabel: string; yLabel: string }

const short = (v: number) => (v === 0 ? '0' : Number(v.toPrecision(3)).toString().replace('.', ','))

export const formatFit = (v: number) => Number(v.toPrecision(4)).toString().replace('.', ',')

export const LabPlot: React.FC<Props> = ({ points, xLabel, yLabel }) => {
  const fit = fitLine(points)
  if (!fit) return null
  const W = 300, H = 180, L = 46, B = 30, T = 10, R = 10
  const xMax = Math.max(...points.map((p) => p.x), 0) * 1.08 || 1
  const yMax = Math.max(...points.map((p) => p.y), fit.intercept, 0) * 1.08 || 1
  const px = (x: number) => L + (x / xMax) * (W - L - R)
  const py = (y: number) => H - B - (y / yMax) * (H - B - T)
  const line = (x: number) => fit.slope * x + fit.intercept

  return (
    <figure style={{ margin: 0 }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`${yLabel} en fonction de ${xLabel}`}>
        <clipPath id="lab-plot"><rect x={L} y={T} width={W - L - R} height={H - B - T} /></clipPath>
        {[0, 0.5, 1].map((t) => (
          <g key={t} fontSize="9" fill="var(--text-secondary)">
            <line x1={L} x2={W - R} y1={py(t * yMax)} y2={py(t * yMax)} stroke="var(--border)" />
            <text x={L - 5} y={py(t * yMax) + 3} textAnchor="end">{short(t * yMax)}</text>
            <text x={px(t * xMax)} y={H - B + 11} textAnchor={t === 1 ? 'end' : 'middle'}>{short(t * xMax)}</text>
          </g>
        ))}
        <line clipPath="url(#lab-plot)" x1={px(0)} y1={py(line(0))} x2={px(xMax)} y2={py(line(xMax))} stroke="var(--text-accent)" strokeWidth="1.5" />
        {points.map((p, i) => <circle key={i} cx={px(p.x)} cy={py(p.y)} r="3.5" fill="var(--text-warning)" />)}
        <text x={(L + W) / 2} y={H - 4} textAnchor="middle" fontSize="10" fill="var(--text-primary)">{xLabel}</text>
        <text x={12} y={(H - B) / 2} textAnchor="middle" fontSize="10" fill="var(--text-primary)" transform={`rotate(-90 12 ${(H - B) / 2})`}>{yLabel}</text>
      </svg>
      <figcaption style={{ fontSize: '12px', color: 'var(--text-secondary)', textAlign: 'center' }}>
        Pente : <strong>{formatFit(fit.slope)}</strong> · Ordonnée à l'origine : <strong>{formatFit(fit.intercept)}</strong>
      </figcaption>
    </figure>
  )
}
