use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
pub struct PhotoelectricParams {
    pub wavelength_nm: f64,
    pub metals: Option<Vec<MetalInput>>,
}

#[derive(Deserialize)]
pub struct MetalInput {
    pub name: String,
    pub work_function_ev: f64,
}

#[derive(Serialize)]
pub struct MetalResult {
    pub name: String,
    pub work_function_ev: f64,
    pub emitted: bool,
    pub kinetic_ev: f64,
    pub threshold_nm: f64,
}

#[derive(Serialize)]
pub struct PhotoelectricResult {
    pub photon_energy_ev: f64,
    pub wavelength_nm: f64,
    pub metals: Vec<MetalResult>,
}

// Source : Lide, CRC Handbook of Chemistry and Physics, 2005
const DEFAULT_METALS: &[(&str, f64)] = &[
    ("Sodium", 2.28),
    ("Potassium", 2.29),
    ("Calcium", 2.87),
    ("Zinc", 4.33),
    ("Aluminium", 4.28),
    ("Cuivre", 4.70),
    ("Argent", 4.73),
    ("Or", 5.10),
    ("Platine", 5.65),
    ("Nickel", 5.01),
];

/// Effet photoélectrique : E_c = hf - W = 1240/λ(nm) - W(eV)
/// Référence : Einstein, A. (1905), "Über einen die Erzeugung und
/// Verwandlung des Lichtes betreffenden heuristischen Gesichtspunkt",
/// Annalen der Physik 17, 132.
pub fn compute_photoelectric(p: &PhotoelectricParams) -> PhotoelectricResult {
    let photon_ev = 1240.0 / p.wavelength_nm.max(1.0);

    let metals = if let Some(m) = &p.metals {
        m.iter()
            .map(|mi| {
                let emitted = photon_ev > mi.work_function_ev;
                let kinetic_ev = if emitted {
                    photon_ev - mi.work_function_ev
                } else {
                    0.0
                };
                MetalResult {
                    name: mi.name.clone(),
                    work_function_ev: mi.work_function_ev,
                    emitted,
                    kinetic_ev,
                    threshold_nm: 1240.0 / mi.work_function_ev,
                }
            })
            .collect()
    } else {
        DEFAULT_METALS
            .iter()
            .map(|(name, phi)| MetalResult {
                name: name.to_string(),
                work_function_ev: *phi,
                emitted: photon_ev > *phi,
                kinetic_ev: if photon_ev > *phi {
                    photon_ev - phi
                } else {
                    0.0
                },
                threshold_nm: 1240.0 / phi,
            })
            .collect()
    };

    PhotoelectricResult {
        photon_energy_ev: photon_ev,
        wavelength_nm: p.wavelength_nm,
        metals,
    }
}

#[derive(Serialize)]
pub struct ComptonPoint {
    pub angle_deg: f64,
    pub wl_shift_nm: f64,
    pub wl_out_nm: f64,
    pub energy_out_kev: f64,
}

/// Δλ = λ_C · (1 - cosθ),  λ_C = h/(m_e·c) = 0.002426 nm
/// Référence : Compton, A.H. (1923), "A Quantum Theory of the
/// Scattering of X-rays by Light Elements", Phys. Rev. 21, 483.
pub fn compton_cross_section(energy_kev: f64, steps: usize) -> Vec<ComptonPoint> {
    let lambda_c = 0.002426_f64;
    let wl_in = 1.2398e3 / energy_kev.max(1.0);

    (0..=steps)
        .map(|i| {
            let angle_deg = (i as f64 / steps as f64) * 180.0;
            let angle_rad = angle_deg * std::f64::consts::PI / 180.0;
            let wl_shift = lambda_c * (1.0 - angle_rad.cos());
            let wl_out = wl_in + wl_shift;
            ComptonPoint {
                angle_deg,
                wl_shift_nm: wl_shift,
                wl_out_nm: wl_out,
                energy_out_kev: 1.2398e3 / wl_out.max(1e-6),
            }
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn uv_ejects_sodium() {
        let p = PhotoelectricParams {
            wavelength_nm: 200.0,
            metals: None,
        };
        let r = compute_photoelectric(&p);
        let na = r.metals.iter().find(|m| m.name == "Sodium").unwrap();
        assert!(na.emitted);
    }

    #[test]
    fn visible_does_not_eject_gold() {
        let p = PhotoelectricParams {
            wavelength_nm: 550.0,
            metals: None,
        };
        let r = compute_photoelectric(&p);
        let au = r.metals.iter().find(|m| m.name == "Or").unwrap();
        assert!(!au.emitted);
        assert_eq!(au.kinetic_ev, 0.0);
    }

    #[test]
    fn photon_energy_at_620nm_is_2ev() {
        let p = PhotoelectricParams {
            wavelength_nm: 620.0,
            metals: None,
        };
        let r = compute_photoelectric(&p);
        assert!((r.photon_energy_ev - 2.0).abs() < 0.01);
    }

    #[test]
    fn compton_zero_shift_at_zero_angle() {
        let pts = compton_cross_section(100.0, 180);
        assert!(pts[0].wl_shift_nm.abs() < 1e-9);
    }

    #[test]
    fn compton_max_shift_at_180_deg() {
        let pts = compton_cross_section(100.0, 180);
        let last = pts.last().unwrap();
        assert!((last.wl_shift_nm - 2.0 * 0.002426).abs() < 1e-5);
    }
}
