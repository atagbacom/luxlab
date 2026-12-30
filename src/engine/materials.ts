// Indices des verres : mêmes coefficients que le moteur Rust (optics.rs),
// issus des catalogues SCHOTT et refractiveindex.info.

const SELLMEIER: Record<string, [number[], number[]]> = {
  BK7: [[1.03961212, 0.23179234, 1.01046945], [0.00600069867, 0.02001791022, 103.560653]],
  'Fused Silica': [[0.6961663, 0.4079426, 0.8974794], [0.004679148, 0.01351206, 97.934003]],
  Sapphire: [[1.4313493, 0.6505471, 5.3414021], [0.00726631, 0.01193242, 321.3616]],
  ZnSe: [[4.45813734, 0.467216334, 2.8956629], [0.200859853, 0.391371166, 47.1362108]],
  CaF2: [[0.5675888, 0.4710914, 3.8484559], [0.00252643, 0.01007833, 1200.556]],
}

export function refractiveIndex(material: string, wavelengthNm: number): number {
  const um2 = (wavelengthNm / 1000) ** 2
  const [b, c] = SELLMEIER[material] ?? SELLMEIER.BK7
  return Math.sqrt(Math.max(1, 1 + b.reduce((s, bi, i) => s + (bi * um2) / (um2 - c[i]), 0)))
}

// Déviation au minimum de déviation : sin((A + D)/2) = n·sin(A/2).
// null : au-delà, la lumière est totalement réfléchie dans le prisme.
export function prismDeviation(material: string, apexDeg: number, wavelengthNm: number): number | null {
  const half = (apexDeg * Math.PI) / 360
  const s = refractiveIndex(material, wavelengthNm) * Math.sin(half)
  return s > 1 ? null : (2 * Math.asin(s) * 180) / Math.PI - apexDeg
}
