import React, { useId } from 'react'

// ─── Identité ────────────────────────────────────────────────────
// Le logo (deux carrés) désigne LuxLab. La lentille désigne les TP.
// Les fichiers d'icônes de public/ sont produits par scripts/icones.mjs.

const INK = '#0a0908'

export const LuxLabLogo: React.FC<{ size: number }> = ({ size }) => (
  <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" style={{ flexShrink: 0, display: 'block' }}>
    <rect width="100" height="100" rx="22" fill={INK} />
    <path d="M17 17h26v26H17zM57 57h26v26H57z" fill="#8fc1ee" />
    <path d="M50 27H73V50M50 73H27V50" fill="none" stroke="#8fc1ee" strokeWidth="7" />
  </svg>
)

// Traits épais et deux rayons sous 24 px : trois rayons s'y confondent.
export const TpMark: React.FC<{ size: number }> = ({ size }) => {
  const id = useId()
  const small = size < 24
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" style={{ flexShrink: 0, display: 'block' }}>
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="8" y1="0" x2="92" y2="0">
          <stop offset="0" stopColor="#f2a32f" /><stop offset="1" stopColor="#d07211" />
        </linearGradient>
      </defs>
      <path d={small ? 'M8 26H40L92 50L40 74H8' : 'M6 24H42L94 50L42 76H6M6 50H94'} fill="none" stroke={`url(#${id})`}
        strokeWidth={small ? 10 : 6.5} strokeLinejoin="round" strokeLinecap="round" />
      <path d={small ? 'M40 4Q66 50 40 96Q14 50 40 4Z' : 'M42 5Q64 50 42 95Q20 50 42 5Z'} fill="#5b9bd5" />
    </svg>
  )
}

// Signature prévue par la charte Àtagbà : le sceau d'une couleur et le nom.
export const ParAtagba: React.FC = () => (
  <a href="https://www.atagba.com" target="_blank" rel="noopener"
    style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7, minHeight: 32, alignSelf: 'center', fontSize: 13, color: 'var(--text-secondary)', textDecoration: 'none' }}>
    <svg width="20" height="17" viewBox="0 0 120 100" fill="currentColor" aria-hidden="true">
      <path d="M51 8.5C51.7 7.3 52.8 7 54.5 7H64.5C66.2 7 67.3 7.3 68 8.5L82.2 40C77 41 72 42.3 67.1 44L59 27L44.7 56C36.5 60.5 28.5 66 20.5 72Z" />
      <path d="M77.1 65C83 63.2 88 62.2 92.7 62L107 91.5C107.6 92.5 107 93 105.5 93H91.5C90.2 93 89.5 92.4 89 91.5Z" />
      <path d="M10 91C32 65 60 46 92 44C106 43 114 47 114 53C114 58 109 62 103 64L100 57C104.5 55.5 106 53.5 105 51.5C103.5 49 97 49 88 50C62 53 40 69 25 91.5C24.4 92.4 23.6 93 22.2 93H11.2C9.8 93 9.2 92.2 10 91Z" />
      <path opacity=".58" d="M31 91.5C46 71 67 57 91 53.5C95 53 98 53.2 100 54L97 60C94.5 59.5 92 59.5 89 60C69 63 55 74 46 91.5C45.4 92.5 44.6 93 43.2 93H32.5C31 93 30.3 92.3 31 91.5Z" />
    </svg>
    par Àtagbà
  </a>
)
