// Raies d'émission (nm, dans l'air). Source : NIST Atomic Spectra Database.
export const ATOMIC_SPECTRA: Record<string, { wl: number; I: number; name: string }[]> = {
  Hydrogène: [
    { wl:656.3, I:1.0,  name:'Hα' },
    { wl:486.1, I:0.56, name:'Hβ' },
    { wl:434.0, I:0.30, name:'Hγ' },
    { wl:410.2, I:0.16, name:'Hδ' },
  ],
  Sodium: [
    { wl:589.0, I:1.0,  name:'D₂' },
    { wl:589.6, I:0.98, name:'D₁' },
    { wl:568.8, I:0.12, name:'Vert' },
  ],
  Mercure: [
    { wl:404.7, I:0.35, name:'Violet' },
    { wl:435.8, I:1.0,  name:'Bleu'   },
    { wl:546.1, I:0.85, name:'Vert'   },
    { wl:578.0, I:0.60, name:'Jaune'  },
  ],
  Hélium: [
    { wl:447.1, I:0.45, name:'Bleu'   },
    { wl:501.6, I:0.55, name:'Vert'   },
    { wl:587.6, I:1.0,  name:'Jaune'  },
    { wl:667.8, I:0.70, name:'Rouge'  },
  ],
  Néon: [
    { wl:585.2, I:0.70, name:'Jaune'      },
    { wl:614.3, I:0.85, name:'Orange-rouge'},
    { wl:640.2, I:1.0,  name:'Rouge'      },
    { wl:692.9, I:0.55, name:'Rouge foncé'},
  ],
  Calcium: [
    { wl:393.4, I:0.80, name:'K - UV' },
    { wl:396.8, I:0.60, name:'H - UV' },
    { wl:422.7, I:1.0,  name:'Violet' },
  ],
}
