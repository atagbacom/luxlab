import type { ExperienceDef, ExperienceProgress, MeasureRow } from '../types'
import { fitLine, plotPoints } from './answers'

export interface ReportIdentity { name: string; group: string }

// Helvetica (police intégrée du PDF) ne connaît que le latin de base.
const PDF_CHARS: Record<string, string> = {
  'λ': 'lambda', 'θ': 'theta', '′': "'", '−': '-', '₀': '0', '₁': '1', '⁻': '-', '’': "'", '…': '...', '→': '->', '÷': '/', 'œ': 'oe',
}
const pdfText = (s: string) => s.replace(/[λθ′−₀₁⁻’…→÷œ]/g, (c) => PDF_CHARS[c]).replace(/-¹/g, '^-1')

const fr = (n: number) => Number(n.toPrecision(4)).toString().replace('.', ',')

export async function downloadReport(tp: ExperienceDef, progress: ExperienceProgress, who: ReportIdentity): Promise<void> {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const left = 18, width = 174
  let y = 20
  const room = (h: number) => { if (y + h > 280) { doc.addPage(); y = 20 } }
  const write = (text: string, size = 10, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size)
    for (const line of doc.splitTextToSize(pdfText(text), width) as string[]) {
      room(size * 0.5); doc.text(line, left, y); y += size * 0.5
    }
  }
  const heading = (text: string) => { room(16); y += 5; write(text, 12, true); y += 1 }

  write(`Compte rendu de TP - ${tp.title}`, 16, true)
  y += 1
  write(`${who.name || 'Nom : ........................'}    ${who.group || 'Classe : ................'}    ${new Date().toLocaleDateString('fr-FR')}`)

  heading('Objectifs')
  tp.objectives.forEach((o) => write(`- ${o}`))

  for (const step of tp.steps) {
    const q = step.question
    const answer = progress.answers?.[step.id]
    if (!q || answer === undefined) continue
    heading(step.title)
    write(q.prompt)
    if (q.kind === 'table' && Array.isArray(answer)) {
      drawTable(answer, q)
      drawPlot(plotPoints(q, answer), q.plot.xLabel, q.plot.yLabel)
    } else {
      write(`${answer as string}${q.kind === 'number' && q.unit ? ` ${q.unit}` : ''}`, 11, q.kind !== 'text')
      if (q.kind === 'choice') write(answer === q.expected ? 'Prédiction confirmée par les mesures.' : `Les mesures montrent : ${q.expected}.`)
    }
  }

  doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(120)
  const credit = 'Mesures réalisées sur LuxLab, '
  doc.text(credit, left, 290)
  doc.textWithLink('par Àtagbà', left + doc.getTextWidth(credit), 290, { url: 'https://www.atagba.com' })
  doc.save(`TP_${tp.title}_${who.name || 'eleve'}.pdf`.replace(/[^\p{L}\p{N}._-]+/gu, '_'))

  function drawTable(rows: MeasureRow[], q: { x: { label: string; unit: string }; y: { label: string; unit: string } }) {
    const title = (c: { label: string; unit: string }) => (c.unit ? `${c.label} (${c.unit})` : c.label)
    y += 2
    const lines = [[title(q.x), title(q.y)], ...rows.map((r) => [fr(r.x), fr(r.y)])]
    lines.forEach((cells, i) => {
      room(7)
      doc.setFont('helvetica', i === 0 ? 'bold' : 'normal').setFontSize(10)
      cells.forEach((cell, k) => { doc.rect(left + k * 40, y - 4.5, 40, 6.5); doc.text(pdfText(cell), left + k * 40 + 3, y) })
      y += 6.5
    })
    y += 2
  }

  function drawPlot(points: { x: number; y: number }[], xLabel: string, yLabel: string) {
    const fit = fitLine(points)
    if (!fit) return
    const w = 110, h = 60
    room(h + 18)
    const x0 = left + 14, y0 = y + h
    const xMax = Math.max(...points.map((p) => p.x)) * 1.08 || 1
    const yMax = Math.max(...points.map((p) => p.y), fit.intercept) * 1.08 || 1
    const px = (v: number) => x0 + (v / xMax) * w
    const py = (v: number) => y0 - (Math.min(Math.max(v, 0), yMax) / yMax) * h
    doc.setDrawColor(90).line(x0, y0, x0 + w, y0).line(x0, y0, x0, y0 - h)
    doc.setDrawColor(40, 100, 170)
    // Les deux extrémités de la droite, coupées au cadre.
    const ends = [0, xMax].map((x) => {
      const v = Math.min(Math.max(fit.slope * x + fit.intercept, 0), yMax)
      return { x: Math.abs(fit.slope) > 1e-15 ? Math.min(Math.max((v - fit.intercept) / fit.slope, 0), xMax) : x, v }
    })
    doc.line(px(ends[0].x), py(ends[0].v), px(ends[1].x), py(ends[1].v))
    doc.setFillColor(200, 110, 20)
    points.forEach((p) => doc.circle(px(p.x), py(p.y), 1.1, 'F'))
    doc.setDrawColor(0).setFont('helvetica', 'normal').setFontSize(8)
    doc.text(fr(xMax), x0 + w, y0 + 4, { align: 'right' })
    doc.text(fr(yMax), x0 - 1, y0 - h + 2, { align: 'right' })
    doc.text(pdfText(xLabel), x0 + w / 2, y0 + 4, { align: 'center' })
    doc.text(pdfText(yLabel), x0 + 2, y0 - h + 2)
    y = y0 + 10
    write(`Droite d'ajustement : pente = ${fr(fit.slope)} ; ordonnée à l'origine = ${fr(fit.intercept)}`)
  }
}
