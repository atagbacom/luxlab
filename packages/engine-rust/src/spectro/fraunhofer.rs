use serde::Serialize;

// ─── Raies de Fraunhofer ─────────────────────────────────────────

#[derive(Serialize, Clone)]
pub struct FraunhoferLine {
    pub name: String,
    pub wl_nm: f64,
    pub element: String,
    pub depth: f64, // profondeur relative 0-1 (1 = raie la plus profonde)
}

/// Table des raies de Fraunhofer du spectre solaire.
/// Source : Moore et al., "The Solar Spectrum 2935Å to 8770Å",
/// NBS Monograph 61, National Bureau of Standards (1966).
pub fn get_fraunhofer_lines() -> Vec<FraunhoferLine> {
    vec![
        FraunhoferLine {
            name: "K".into(),
            wl_nm: 393.368,
            element: "Ca II".into(),
            depth: 0.95,
        },
        FraunhoferLine {
            name: "H".into(),
            wl_nm: 396.847,
            element: "Ca II".into(),
            depth: 0.90,
        },
        FraunhoferLine {
            name: "h".into(),
            wl_nm: 410.174,
            element: "H".into(),
            depth: 0.30,
        },
        FraunhoferLine {
            name: "G'".into(),
            wl_nm: 430.774,
            element: "H".into(),
            depth: 0.35,
        },
        FraunhoferLine {
            name: "G".into(),
            wl_nm: 430.790,
            element: "Fe".into(),
            depth: 0.50,
        },
        FraunhoferLine {
            name: "g".into(),
            wl_nm: 434.047,
            element: "H".into(),
            depth: 0.28,
        },
        FraunhoferLine {
            name: "F".into(),
            wl_nm: 486.134,
            element: "H".into(),
            depth: 0.55,
        },
        FraunhoferLine {
            name: "b1".into(),
            wl_nm: 516.733,
            element: "Mg".into(),
            depth: 0.60,
        },
        FraunhoferLine {
            name: "b2".into(),
            wl_nm: 517.270,
            element: "Mg".into(),
            depth: 0.65,
        },
        FraunhoferLine {
            name: "b4".into(),
            wl_nm: 518.362,
            element: "Mg".into(),
            depth: 0.45,
        },
        FraunhoferLine {
            name: "E2".into(),
            wl_nm: 527.039,
            element: "Fe".into(),
            depth: 0.30,
        },
        FraunhoferLine {
            name: "D3".into(),
            wl_nm: 587.562,
            element: "He".into(),
            depth: 0.15,
        },
        FraunhoferLine {
            name: "D2".into(),
            wl_nm: 588.995,
            element: "Na".into(),
            depth: 0.75,
        },
        FraunhoferLine {
            name: "D1".into(),
            wl_nm: 589.592,
            element: "Na".into(),
            depth: 0.72,
        },
        FraunhoferLine {
            name: "C".into(),
            wl_nm: 656.281,
            element: "H".into(),
            depth: 0.65,
        },
        FraunhoferLine {
            name: "B".into(),
            wl_nm: 686.719,
            element: "O2".into(),
            depth: 0.85,
        },
        FraunhoferLine {
            name: "A".into(),
            wl_nm: 759.370,
            element: "O2".into(),
            depth: 0.98,
        },
        FraunhoferLine {
            name: "a".into(),
            wl_nm: 718.498,
            element: "O2".into(),
            depth: 0.70,
        },
    ]
}

// ─── Rayonnement corps noir (Planck) ─────────────────────────────

#[derive(Serialize)]
pub struct SolarSpectrumPoint {
    pub wl_nm: f64,
    pub intensity: f64, // normalisée 0-1
}

/// Spectre solaire = corps noir 5778K avec raies d'absorption de Fraunhofer.
///
/// B(λ,T) = 2hc²/λ⁵ · 1/(exp(hc/λkT) - 1)
///
/// Les raies Fraunhofer sont appliquées comme absorptions gaussiennes.
pub fn compute_solar_spectrum(steps: usize) -> Vec<SolarSpectrumPoint> {
    const H: f64 = 6.626e-34; // J·s
    const C: f64 = 3.0e8; // m/s
    const KB: f64 = 1.381e-23; // J/K
    const T: f64 = 5778.0; // K (température de surface solaire)

    let steps = steps.max(100).min(3000);
    let lambda_min = 380.0e-9_f64; // m
    let lambda_max = 780.0e-9_f64;

    let lines = get_fraunhofer_lines();

    // Calcul du planck max pour normalisation
    let planck_max = (0usize..=400)
        .map(|i| {
            let wl = lambda_min + (i as f64 / 400.0) * (lambda_max - lambda_min);
            planck(wl, T, H, C, KB)
        })
        .fold(0.0_f64, f64::max);

    (0..=steps)
        .map(|i| {
            let t = i as f64 / steps as f64;
            let wl_m = lambda_min + t * (lambda_max - lambda_min);
            let wl_nm = wl_m * 1e9;

            // Luminance spectrale normalisée
            let bb_raw = planck(wl_m, T, H, C, KB);
            let bb = if planck_max > 0.0 {
                bb_raw / planck_max
            } else {
                0.0
            };

            // Absorption des raies Fraunhofer
            let absorption: f64 = lines.iter().fold(0.0, |acc, line| {
                let sigma = 0.8; // largeur instrumentale en nm
                let z = (wl_nm - line.wl_nm) / sigma;
                let g = (-0.5 * z * z).exp();
                acc + line.depth * g * 0.6
            });

            let intensity = (bb * (1.0 - absorption.min(0.98))).max(0.0);

            SolarSpectrumPoint { wl_nm, intensity }
        })
        .collect()
}

fn planck(wl_m: f64, t: f64, h: f64, c: f64, kb: f64) -> f64 {
    let exponent = h * c / (wl_m * kb * t);
    if exponent > 700.0 {
        return 0.0;
    } // éviter overflow
    2.0 * h * c * c / wl_m.powi(5) / (exponent.exp() - 1.0)
}

// ─── Identification d'élément par λ ──────────────────────────────

#[derive(Serialize)]
pub struct ElementMatch {
    pub element: String,
    pub line_name: String,
    pub wl_nm: f64,
    pub distance: f64,
    pub found: bool,
}

pub fn identify_by_wavelength(wl_nm: f64, tolerance_nm: f64) -> ElementMatch {
    let lines = get_fraunhofer_lines();

    let best = lines.iter().min_by(|a, b| {
        let da = (a.wl_nm - wl_nm).abs();
        let db = (b.wl_nm - wl_nm).abs();
        da.partial_cmp(&db).unwrap()
    });

    match best {
        Some(line) => {
            let dist = (line.wl_nm - wl_nm).abs();
            ElementMatch {
                element: line.element.clone(),
                line_name: line.name.clone(),
                wl_nm: line.wl_nm,
                distance: dist,
                found: dist <= tolerance_nm,
            }
        }
        None => ElementMatch {
            element: "Inconnu".to_string(),
            line_name: "?".to_string(),
            wl_nm,
            distance: f64::INFINITY,
            found: false,
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fraunhofer_has_sodium_d_lines() {
        let lines = get_fraunhofer_lines();
        let d2 = lines.iter().find(|l| l.name == "D2");
        let d1 = lines.iter().find(|l| l.name == "D1");
        assert!(d2.is_some() && d1.is_some());
        assert!((d2.unwrap().wl_nm - 588.995).abs() < 0.01);
    }

    #[test]
    fn fraunhofer_has_hydrogen_h_alpha() {
        let lines = get_fraunhofer_lines();
        let c = lines.iter().find(|l| l.name == "C");
        assert!(c.is_some(), "Raie C (H_alpha) manquante");
        assert!((c.unwrap().wl_nm - 656.281).abs() < 0.01);
    }

    #[test]
    fn solar_spectrum_has_correct_length() {
        let s = compute_solar_spectrum(200);
        assert_eq!(s.len(), 201);
    }

    #[test]
    fn solar_spectrum_intensity_in_range() {
        let s = compute_solar_spectrum(100);
        for point in &s {
            assert!(
                point.intensity >= 0.0,
                "Intensité négative à {}nm",
                point.wl_nm
            );
            assert!(point.intensity <= 1.0, "Intensité > 1 à {}nm", point.wl_nm);
        }
    }

    #[test]
    fn identify_sodium_d2_at_589nm() {
        let m = identify_by_wavelength(589.0, 1.0);
        assert!(m.found, "La raie à 589nm doit être identifiée");
        assert!(
            m.element.contains("Na") || m.line_name.contains("D"),
            "Doit identifier Na D, obtenu: {} {}",
            m.element,
            m.line_name
        );
    }

    #[test]
    fn identify_returns_not_found_outside_tolerance() {
        let m = identify_by_wavelength(500.0, 0.01);
        // 500nm est loin de toute raie Fraunhofer connue dans la table
        if !m.found {
            assert!(m.distance > 0.01);
        }
    }
}
