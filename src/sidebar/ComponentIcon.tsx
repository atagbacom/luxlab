import React from 'react'

// ─── Props communes ───────────────────────────────────────────────
interface IconProps {
  size?: number
  color?: string
  style?: React.CSSProperties
}

// ─── Lentille convergente (biconvexe) ────────────────────────────
export const LensIcon: React.FC<IconProps> = ({ size = 32, color = '#5b9bd5' }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
    <path
      d="M16 4 C10 4 8 10 8 16 C8 22 10 28 16 28 C22 28 24 22 24 16 C24 10 22 4 16 4Z"
      fill={color}
      fillOpacity={0.15}
      stroke={color}
      strokeWidth={1.5}
    />
    <path
      d="M16 4 C22 4 24 10 24 16 C24 22 22 28 16 28"
      fill="none"
      stroke={color}
      strokeWidth={1.5}
    />
    <line x1="8" y1="16" x2="24" y2="16" stroke={color} strokeWidth={0.75} strokeDasharray="2 2" opacity={0.4} />
    <line x1="16" y1="4" x2="16" y2="28" stroke={color} strokeWidth={0.75} strokeDasharray="2 2" opacity={0.4} />
  </svg>
)

// ─── Lentille divergente (biconcave) ─────────────────────────────
export const DivergingLensIcon: React.FC<IconProps> = ({ size = 32, color = '#5b9bd5' }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
    <path
      d="M12 4 C16 4 16 10 16 16 C16 22 16 28 12 28 L8 28 L8 4 Z"
      fill={color}
      fillOpacity={0.1}
      stroke={color}
      strokeWidth={1.5}
    />
    <path
      d="M20 4 C16 4 16 10 16 16 C16 22 16 28 20 28 L24 28 L24 4 Z"
      fill={color}
      fillOpacity={0.1}
      stroke={color}
      strokeWidth={1.5}
    />
    <line x1="8" y1="16" x2="24" y2="16" stroke={color} strokeWidth={0.75} strokeDasharray="2 2" opacity={0.4} />
  </svg>
)

// ─── Source laser (parallèle) ─────────────────────────────────────
export const LaserSourceIcon: React.FC<IconProps> = ({ size = 32, color = '#e6a84a' }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
    {/* Corps du laser */}
    <rect x="2" y="12" width="16" height="8" rx="3" fill={color} fillOpacity={0.2} stroke={color} strokeWidth={1.5} />
    {/* Faisceau */}
    <line x1="18" y1="14" x2="30" y2="14" stroke={color} strokeWidth={1.5} />
    <line x1="18" y1="16" x2="30" y2="16" stroke={color} strokeWidth={1.5} />
    <line x1="18" y1="18" x2="30" y2="18" stroke={color} strokeWidth={1.5} />
    {/* Point émetteur */}
    <circle cx="18" cy="16" r="2" fill={color} />
  </svg>
)

// ─── Source ponctuelle ────────────────────────────────────────────
export const PointSourceIcon: React.FC<IconProps> = ({ size = 32, color = '#e6a84a' }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
    <circle cx="16" cy="16" r="4" fill={color} />
    {/* Rayons divergents */}
    {[0, 45, 90, 135, 180, 225, 270, 315].map((angle, i) => {
      const rad = (angle * Math.PI) / 180
      const x1 = 16 + Math.cos(rad) * 6
      const y1 = 16 + Math.sin(rad) * 6
      const x2 = 16 + Math.cos(rad) * 13
      const y2 = 16 + Math.sin(rad) * 13
      return (
        <line key={i} x1={x1} y1={y1} x2={x2} y2={y2}
          stroke={color} strokeWidth={1.2} opacity={0.6} />
      )
    })}
  </svg>
)

// ─── Miroir plan ──────────────────────────────────────────────────
export const MirrorIcon: React.FC<IconProps> = ({ size = 32, color = '#a8a69f' }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
    {/* Surface réfléchissante */}
    <rect x="14" y="4" width="4" height="24" rx="1"
      fill={color} fillOpacity={0.3} stroke={color} strokeWidth={1.5} />
    {/* Hachures derrière */}
    {[6, 9, 12, 15, 18, 21, 24].map((y, i) => (
      <line key={i} x1="18" y1={y} x2="22" y2={y - 3}
        stroke={color} strokeWidth={1} opacity={0.4} />
    ))}
    {/* Rayon incident */}
    <line x1="4" y1="22" x2="14" y2="16" stroke="#5b9bd5" strokeWidth={1.5}
      markerEnd="url(#arr)" opacity={0.7} />
    {/* Rayon réfléchi */}
    <line x1="14" y1="16" x2="4" y2="10" stroke="#5b9bd5" strokeWidth={1.5}
      strokeDasharray="3 2" opacity={0.7} />
  </svg>
)

// ─── Prisme ───────────────────────────────────────────────────────
export const PrismIcon: React.FC<IconProps> = ({ size = 32, color = '#8e44ad' }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
    <polygon
      points="16,4 28,26 4,26"
      fill={color}
      fillOpacity={0.12}
      stroke={color}
      strokeWidth={1.5}
      strokeLinejoin="round"
    />
    {/* Dispersion spectrale */}
    <line x1="4" y1="16" x2="13" y2="16" stroke="#e8e6df" strokeWidth={1.2} opacity={0.5} />
    <line x1="19" y1="20" x2="29" y2="17" stroke="#e05c5c" strokeWidth={1.2} opacity={0.8} />
    <line x1="19" y1="18" x2="29" y2="16" stroke="#e6a84a" strokeWidth={1.2} opacity={0.8} />
    <line x1="19" y1="16" x2="29" y2="15" stroke="#7ecb8f" strokeWidth={1.2} opacity={0.8} />
    <line x1="19" y1="14" x2="29" y2="14" stroke="#5b9bd5" strokeWidth={1.2} opacity={0.8} />
    <line x1="19" y1="12" x2="29" y2="13" stroke="#c084fc" strokeWidth={1.2} opacity={0.8} />
  </svg>
)

// ─── Écran / Détecteur ────────────────────────────────────────────
export const ScreenIcon: React.FC<IconProps> = ({ size = 32, color = '#7ecb8f' }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
    <rect x="13" y="4" width="6" height="24" rx="1"
      fill={color} fillOpacity={0.2} stroke={color} strokeWidth={1.5} />
    {/* Franges d'interférence simulées */}
    {[6, 9, 12, 15, 18, 21, 24].map((y, i) => (
      <rect key={i} x="13" y={y} width="6" height={i % 2 === 0 ? 2 : 1}
        fill={color} fillOpacity={i % 2 === 0 ? 0.7 : 0.2} />
    ))}
  </svg>
)

// ─── Fentes de Young ──────────────────────────────────────────────
export const SlitIcon: React.FC<IconProps> = ({ size = 32, color = '#5b9bd5' }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
    {/* Écran opaque */}
    <rect x="14" y="4" width="4" height="8" rx="0.5"
      fill={color} fillOpacity={0.4} stroke={color} strokeWidth={1} />
    {/* Fente 1 */}
    <rect x="14" y="12" width="4" height="3" rx="0" fill="none" stroke={color} strokeWidth={1} />
    {/* Séparateur */}
    <rect x="14" y="15" width="4" height="2" rx="0.5"
      fill={color} fillOpacity={0.4} stroke={color} strokeWidth={1} />
    {/* Fente 2 */}
    <rect x="14" y="17" width="4" height="3" rx="0" fill="none" stroke={color} strokeWidth={1} />
    {/* Bas */}
    <rect x="14" y="20" width="4" height="8" rx="0.5"
      fill={color} fillOpacity={0.4} stroke={color} strokeWidth={1} />
    {/* Ondes sortantes */}
    <path d="M18 13.5 Q22 13.5 26 10" stroke={color} strokeWidth={1} fill="none" opacity={0.5} />
    <path d="M18 13.5 Q22 13.5 26 17" stroke={color} strokeWidth={1} fill="none" opacity={0.5} />
    <path d="M18 18.5 Q22 18.5 26 15" stroke={color} strokeWidth={1} fill="none" opacity={0.5} />
    <path d="M18 18.5 Q22 18.5 26 22" stroke={color} strokeWidth={1} fill="none" opacity={0.5} />
  </svg>
)

// ─── Réseau de diffraction ────────────────────────────────────────
export const GratingIcon: React.FC<IconProps> = ({ size = 32, color = '#5b9bd5' }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
    {/* Traits du réseau */}
    {[13, 15, 17, 19].map((x, i) => (
      <line key={i} x1={x} y1="4" x2={x} y2="28"
        stroke={color} strokeWidth={1.5} opacity={0.7 + i * 0.1} />
    ))}
    {/* Ordres de diffraction */}
    <line x1="19" y1="16" x2="29" y2="16" stroke={color} strokeWidth={1.5} opacity={0.8} />
    <line x1="19" y1="16" x2="29" y2="10" stroke={color} strokeWidth={1.2} opacity={0.6} />
    <line x1="19" y1="16" x2="29" y2="22" stroke={color} strokeWidth={1.2} opacity={0.6} />
    <line x1="19" y1="16" x2="29" y2="6" stroke={color} strokeWidth={0.8} opacity={0.3} />
    <line x1="19" y1="16" x2="29" y2="26" stroke={color} strokeWidth={0.8} opacity={0.3} />
  </svg>
)

// ─── Polariseur ───────────────────────────────────────────────────
export const PolarizerIcon: React.FC<IconProps> = ({ size = 32, color = '#5b9bd5' }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
    <rect x="13" y="4" width="6" height="24" rx="1"
      fill={color} fillOpacity={0.1} stroke={color} strokeWidth={1.5} />
    {/* Flèches de polarisation verticale */}
    <line x1="16" y1="8" x2="16" y2="24" stroke={color} strokeWidth={1.5} />
    <line x1="16" y1="8" x2="14" y2="11" stroke={color} strokeWidth={1.5} />
    <line x1="16" y1="8" x2="18" y2="11" stroke={color} strokeWidth={1.5} />
    <line x1="16" y1="24" x2="14" y2="21" stroke={color} strokeWidth={1.5} />
    <line x1="16" y1="24" x2="18" y2="21" stroke={color} strokeWidth={1.5} />
  </svg>
)

// ─── Source spectrale (lampe) ─────────────────────────────────────
export const SpectralLampIcon: React.FC<IconProps> = ({ size = 32, color = '#e6a84a' }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
    {/* Ampoule */}
    <path d="M16 6 C11 6 8 10 8 14 C8 18 11 20 13 22 L13 24 L19 24 L19 22 C21 20 24 18 24 14 C24 10 21 6 16 6Z"
      fill={color} fillOpacity={0.2} stroke={color} strokeWidth={1.5} />
    <rect x="13" y="24" width="6" height="2" rx="0.5" fill={color} fillOpacity={0.4} stroke={color} strokeWidth={1} />
    <rect x="14" y="26" width="4" height="2" rx="0.5" fill={color} fillOpacity={0.4} stroke={color} strokeWidth={1} />
    {/* Raies spectrales */}
    <line x1="16" y1="10" x2="16" y2="20" stroke="#e05c5c" strokeWidth={0.8} opacity={0.7} />
    <line x1="14" y1="10" x2="14" y2="20" stroke="#7ecb8f" strokeWidth={0.8} opacity={0.7} />
    <line x1="18" y1="10" x2="18" y2="20" stroke="#5b9bd5" strokeWidth={0.8} opacity={0.7} />
  </svg>
)

// ─── Spectromètre ─────────────────────────────────────────────────
export const SpectrometerIcon: React.FC<IconProps> = ({ size = 32, color = '#16a085' }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
    <rect x="4" y="8" width="24" height="16" rx="2"
      fill={color} fillOpacity={0.1} stroke={color} strokeWidth={1.5} />
    {/* Spectre affiché */}
    {[
      { x: 7, c: '#c084fc' }, { x: 10, c: '#5b9bd5' }, { x: 13, c: '#7ecb8f' },
      { x: 16, c: '#e6a84a' }, { x: 19, c: '#e05c5c' }, { x: 22, c: '#e05c5c' },
    ].map((bar, i) => (
      <rect key={i} x={bar.x} y="12" width="2" height="8"
        fill={bar.c} fillOpacity={0.8} rx="0.5" />
    ))}
    {/* Ligne de base */}
    <line x1="5" y1="20" x2="27" y2="20" stroke={color} strokeWidth={0.5} opacity={0.4} />
  </svg>
)

// ─── Source radioactive ───────────────────────────────────────────
export const RadioactiveIcon: React.FC<IconProps> = ({ size = 32, color = '#e05c5c' }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
    <circle cx="16" cy="16" r="4" fill={color} fillOpacity={0.3} stroke={color} strokeWidth={1.5} />
    {/* Symbole radioactivité simplifié */}
    {[30, 150, 270].map((angle, i) => {
      const r1 = 6, r2 = 11
      const a1 = ((angle - 30) * Math.PI) / 180
      const a2 = ((angle + 30) * Math.PI) / 180
      return (
        <path key={i}
          d={`M ${16 + Math.cos(a1) * r1} ${16 + Math.sin(a1) * r1}
              A ${r1} ${r1} 0 0 1 ${16 + Math.cos(a2) * r1} ${16 + Math.sin(a2) * r1}
              L ${16 + Math.cos(a2) * r2} ${16 + Math.sin(a2) * r2}
              A ${r2} ${r2} 0 0 0 ${16 + Math.cos(a1) * r2} ${16 + Math.sin(a1) * r2} Z`}
          fill={color} fillOpacity={0.6} />
      )
    })}
  </svg>
)

// ─── Dosimètre ────────────────────────────────────────────────────
export const DosimeterIcon: React.FC<IconProps> = ({ size = 32, color = '#e05c5c' }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
    <rect x="8" y="6" width="16" height="20" rx="3"
      fill={color} fillOpacity={0.1} stroke={color} strokeWidth={1.5} />
    {/* Jauge */}
    <rect x="11" y="18" width="10" height="5" rx="1"
      fill={color} fillOpacity={0.1} stroke={color} strokeWidth={1} />
    <rect x="11" y="18" width="6" height="5" rx="1" fill={color} fillOpacity={0.5} />
    {/* Affichage numérique stylisé */}
    <rect x="11" y="10" width="10" height="6" rx="1"
      fill={color} fillOpacity={0.1} stroke={color} strokeWidth={0.75} />
    <line x1="13" y1="12" x2="19" y2="12" stroke={color} strokeWidth={1} opacity={0.5} />
    <line x1="13" y1="14" x2="17" y2="14" stroke={color} strokeWidth={1} opacity={0.5} />
  </svg>
)

// ─── Source photon unique ─────────────────────────────────────────
export const PhotonSourceIcon: React.FC<IconProps> = ({ size = 32, color = '#c084fc' }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
    <circle cx="10" cy="16" r="5" fill={color} fillOpacity={0.15} stroke={color} strokeWidth={1.5} />
    {/* Symbole ψ */}
    <text x="7.5" y="20" fontSize="9" fill={color} fontFamily="serif" opacity={0.9}>ψ</text>
    {/* Photon unique → flèche */}
    <line x1="15" y1="16" x2="27" y2="16" stroke={color} strokeWidth={1.5} />
    <circle cx="27" cy="16" r="2" fill={color} />
    {/* Incertitude */}
    <ellipse cx="27" cy="16" rx="4" ry="4"
      fill="none" stroke={color} strokeWidth={0.75} strokeDasharray="2 2" opacity={0.4} />
  </svg>
)

// ─── Séparateur de faisceau ───────────────────────────────────────
export const BeamSplitterIcon: React.FC<IconProps> = ({ size = 32, color = '#5b9bd5' }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
    <rect x="12" y="12" width="8" height="8" rx="1"
      fill={color} fillOpacity={0.1} stroke={color} strokeWidth={1.5} />
    {/* Diagonale du séparateur */}
    <line x1="12" y1="20" x2="20" y2="12" stroke={color} strokeWidth={1.5} opacity={0.7} />
    {/* Rayon entrant */}
    <line x1="4" y1="16" x2="12" y2="16" stroke={color} strokeWidth={1.5} />
    {/* Rayon transmis */}
    <line x1="20" y1="16" x2="28" y2="16" stroke={color} strokeWidth={1.5} opacity={0.7} />
    {/* Rayon réfléchi */}
    <line x1="16" y1="12" x2="16" y2="4" stroke={color} strokeWidth={1.5} opacity={0.5} />
  </svg>
)

// ─── Filtre spectral ──────────────────────────────────────────────
export const FilterIcon: React.FC<IconProps> = ({ size = 32, color = '#7ecb8f' }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
    <rect x="13" y="4" width="6" height="24" rx="1"
      fill={color} fillOpacity={0.25} stroke={color} strokeWidth={1.5} />
    {/* Rayon large (blanc) entrant */}
    <line x1="4" y1="13" x2="13" y2="13" stroke="#888" strokeWidth={1.2} opacity={0.4} />
    <line x1="4" y1="16" x2="13" y2="16" stroke="#888" strokeWidth={1.2} opacity={0.4} />
    <line x1="4" y1="19" x2="13" y2="19" stroke="#888" strokeWidth={1.2} opacity={0.4} />
    {/* Rayon filtré sortant */}
    <line x1="19" y1="16" x2="28" y2="16" stroke={color} strokeWidth={2} />
  </svg>
)

// ─── Obstacle opaque ──────────────────────────────────────────────
export const BlockerIcon: React.FC<IconProps> = ({ size = 32, color = '#5f5e5a' }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
    <rect x="13" y="4" width="6" height="24" rx="1"
      fill={color} fillOpacity={0.6} stroke={color} strokeWidth={1.5} />
    {/* Rayons bloqués */}
    <line x1="4" y1="12" x2="12" y2="16" stroke="#e05c5c" strokeWidth={1.2} opacity={0.5} />
    <line x1="4" y1="16" x2="12" y2="16" stroke="#e05c5c" strokeWidth={1.2} opacity={0.5} />
    <line x1="4" y1="20" x2="12" y2="16" stroke="#e05c5c" strokeWidth={1.2} opacity={0.5} />
    {/* Croix blocage */}
    <line x1="11" y1="13" x2="14" y2="16" stroke="#e05c5c" strokeWidth={1.2} opacity={0.6} />
    <line x1="14" y1="13" x2="11" y2="16" stroke="#e05c5c" strokeWidth={1.2} opacity={0.6} />
  </svg>
)

// ─── Source FDTD ──────────────────────────────────────────────────
export const FDTDSourceIcon: React.FC<IconProps> = ({ size = 32, color = '#d35400' }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
    <circle cx="16" cy="16" r="7" fill={color} fillOpacity={0.1} stroke={color} strokeWidth={1.5} />
    {/* Ondes EM */}
    <path d="M9 16 Q11 13 13 16 Q15 19 17 16 Q19 13 21 16 Q23 19 23 16"
      stroke={color} strokeWidth={1.5} fill="none" />
    {/* Champ E */}
    <line x1="16" y1="10" x2="16" y2="22" stroke={color} strokeWidth={1} opacity={0.4} />
    {/* Points de grille */}
    {[12, 16, 20].map(x =>
      [12, 16, 20].map(y => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="0.8" fill={color} opacity={0.3} />
      ))
    )}
  </svg>
)

// ─── Map type → composant icône ───────────────────────────────────
export const COMPONENT_ICONS: Record<string, React.FC<IconProps>> = {
  source:           LaserSourceIcon,
  lens:             LensIcon,
  mirror:           MirrorIcon,
  prism:            PrismIcon,
  screen:           ScreenIcon,
  filter:           FilterIcon,
  blocker:          BlockerIcon,
  slit2:            SlitIcon,
  grating:          GratingIcon,
  polarizer:        PolarizerIcon,
  beamsplitter:     BeamSplitterIcon,
  'dichroic-mirror':MirrorIcon,
  spectrometer:     SpectrometerIcon,
  'spectral-filter':FilterIcon,
  'gamma-source':   RadioactiveIcon,
  shield:           BlockerIcon,
  dosimeter:        DosimeterIcon,
  'photon-source':  PhotonSourceIcon,
  'entangled-source':PhotonSourceIcon,
  qdetector:        DosimeterIcon,
  qbeamsplitter:    BeamSplitterIcon,
  'fdtd-source':    FDTDSourceIcon,
  'fdtd-obstacle':  BlockerIcon,
  'fdtd-detector':  ScreenIcon,
  'spectral-lamp':  SpectralLampIcon,
}

export const getComponentIcon = (type: string): React.FC<IconProps> =>
  COMPONENT_ICONS[type] ?? LaserSourceIcon
