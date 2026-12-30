import type { LabComponent } from '../types'

// Raccourcis d'écriture des montages officiels. 1 px = 1 mm.
type P = Record<string, unknown>
const part = (type: string) => (id: string, x: number, params: P = {}): LabComponent => ({ id, type, x, y: 220, params })

export const laser = (id: string, x: number, wavelength: number, p: P = {}) =>
  part('source')(id, x, { wavelength, intensity: 1, sourceType: 'parallel', beamDiameter: 40, polarization: 'none', ...p })
// Point lumineux dont le faisceau reste dans la lentille.
export const point = (id: string, x: number, coneAngle: number, p: P = {}) =>
  part('source')(id, x, { wavelength: 550, intensity: 1, sourceType: 'conical', coneAngle, beamDiameter: 0.001, polarization: 'none', ...p })
export const lens = (id: string, x: number, focalLength: number, diameter = 60) => part('lens')(id, x, { focalLength, diameter, material: 'BK7', coating: 'none' })
export const screen = (id: string, x: number, height = 120) => part('screen')(id, x, { height, sensitivity: 1, detectorType: 'screen' })
export const slits = (id: string, x: number, separation: number, slitWidth: number) => part('slit2')(id, x, { separation, slitWidth })
export const grating = (id: string, x: number, spacing: number, maxOrder = 2) => part('grating')(id, x, { spacing, maxOrder })
export const polarizer = (id: string, x: number, angle: number) => part('polarizer')(id, x, { angle, transmittance: 1 })
export const prism = (id: string, x: number, apexAngle: number) => part('prism')(id, x, { apexAngle, material: 'BK7', orientation: 0 })
export const photons = (id: string, x: number, wavelength: number) => part('photon-source')(id, x, { wavelength, emissionRate: 1000, purity: 1 })
export const spectrometer = (id: string, x: number, element: string, line?: number) =>
  part('spectrometer')(id, x, { element, mode: 'emission', resolution: 0.5, ...(line ? { line } : {}) })
