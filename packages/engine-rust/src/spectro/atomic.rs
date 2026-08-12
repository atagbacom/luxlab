use serde::{Deserialize, Serialize};

// ─── Types ───────────────────────────────────────────────────────

#[derive(Serialize, Clone)]
pub struct SpectralLine {
    pub wl_nm: f64,
    pub name: String,
    pub intensity: f64, // 0-1
    pub element: String,
}

#[derive(Serialize)]
pub struct SpectrumPoint {
    pub wl: f64,
    pub i: f64,
}

#[derive(Serialize)]
pub struct AtomicSpectrumResult {
    pub lines: Vec<SpectralLine>,
    pub profile: Vec<SpectrumPoint>,
    pub element: String,
    pub peak_wl: f64,
}

#[derive(Deserialize)]
pub struct AtomicSpectrumParams {
    pub element: String,
    pub wavelength_min: f64,
    pub wavelength_max: f64,
    pub sigma_nm: f64, // résolution instrumentale (largeur gaussienne)
    pub steps: usize,
}

// ─── Base de données spectrale ────────────────────────────────────
// Source : NIST Atomic Spectra Database (https://physics.nist.gov/asd)
// Intensités relatives normalisées à la raie la plus forte = 1.0

fn get_lines(element: &str) -> Vec<(f64, &'static str, f64)> {
    // (λ_nm, nom, intensité_relative)
    match element.to_lowercase().as_str() {
        "sodium" | "na" => vec![
            (588.9950, "D2", 1.00),
            (589.5924, "D1", 0.98),
            (330.2370, "UV1", 0.12),
            (330.2988, "UV2", 0.08),
            (568.2640, "Y1", 0.04),
            (615.4225, "R1", 0.02),
        ],
        "mercury" | "hg" => vec![
            (404.6563, "violet", 0.35),
            (435.8335, "bleu", 1.00),
            (546.0750, "vert", 0.85),
            (576.9610, "jaune1", 0.45),
            (578.0130, "jaune2", 0.60),
            (623.4396, "orange", 0.08),
            (690.7469, "rouge", 0.05),
        ],
        "helium" | "he" => vec![
            (388.8648, "violet", 0.25),
            (447.1480, "bleu1", 0.45),
            (471.3143, "bleu2", 0.15),
            (492.1931, "bleu3", 0.30),
            (501.5678, "vert1", 0.55),
            (587.5618, "jaune", 1.00),
            (667.8151, "rouge1", 0.70),
            (706.5185, "rouge2", 0.50),
        ],
        "hydrogen" | "h" => vec![
            // Série de Balmer (visible)
            (656.2720, "H_alpha", 1.00),
            (486.1327, "H_beta", 0.56),
            (434.0472, "H_gamma", 0.30),
            (410.1734, "H_delta", 0.16),
            (397.0075, "H_eps", 0.10),
        ],
        "neon" | "ne" => vec![
            (585.2490, "R1", 0.70),
            (594.4834, "R2", 0.35),
            (597.5534, "R3", 0.45),
            (614.3063, "R4", 0.85),
            (616.3594, "R5", 0.55),
            (621.7281, "R6", 0.60),
            (626.6495, "R7", 0.40),
            (630.4791, "R8", 0.65),
            (633.4428, "R9", 0.50),
            (638.2992, "R10", 0.45),
            (640.2248, "R11", 1.00),
            (650.6528, "R12", 0.90),
            (659.8953, "R13", 0.55),
            (667.8276, "R14", 0.40),
            (671.7043, "R15", 0.60),
            (692.9468, "R16", 0.55),
            (703.2413, "R17", 0.65),
        ],
        "iron" | "fe" => vec![
            (382.0425, "UV1", 0.60),
            (385.9911, "UV2", 0.55),
            (404.5813, "V1", 0.80),
            (406.3594, "V2", 0.70),
            (407.1738, "V3", 0.65),
            (438.3545, "B1", 0.75),
            (440.4750, "B2", 0.60),
            (441.5122, "B3", 0.50),
            (495.7597, "G1", 0.45),
            (516.7489, "G2", 0.85),
            (517.1596, "G3", 1.00),
            (526.9537, "G4", 0.70),
            (532.8039, "G5", 0.55),
        ],
        "potassium" | "k" => vec![
            (766.4911, "rouge1", 1.00),
            (769.8965, "rouge2", 0.98),
            (404.4143, "violet1", 0.10),
            (404.7201, "violet2", 0.08),
        ],
        "calcium" | "ca" => vec![
            (393.3664, "K", 1.00),
            (396.8469, "H", 0.55),
            (422.6728, "G", 0.25),
        ],
        "argon" | "ar" => vec![
            (696.5431, "R1", 1.00),
            (706.7218, "R2", 0.80),
            (714.7042, "R3", 0.60),
            (727.2936, "R4", 0.55),
            (738.3980, "R5", 0.75),
            (750.3869, "R6", 0.90),
            (763.5106, "R7", 0.70),
            (794.8176, "R8", 0.45),
            (800.6157, "R9", 0.40),
        ],
        _ => vec![(550.0, "?", 1.0)],
    }
}

// ─── Profil gaussien ──────────────────────────────────────────────

fn gaussian(x: f64, mu: f64, sigma: f64) -> f64 {
    let z = (x - mu) / sigma;
    (-0.5 * z * z).exp()
}

// ─── Calcul du spectre ────────────────────────────────────────────

pub fn compute_atomic_spectrum(p: &AtomicSpectrumParams) -> AtomicSpectrumResult {
    let raw_lines = get_lines(&p.element);
    let steps = p.steps.max(50).min(2000);
    let sigma = p.sigma_nm.max(0.01);

    // Filtrer les raies dans la fenêtre spectrale
    let lines: Vec<SpectralLine> = raw_lines
        .iter()
        .filter(|(wl, _, _)| *wl >= p.wavelength_min && *wl <= p.wavelength_max)
        .map(|(wl, name, intensity)| SpectralLine {
            wl_nm: *wl,
            name: name.to_string(),
            intensity: *intensity,
            element: p.element.clone(),
        })
        .collect();

    // Profil continu = superposition des gaussiennes
    let profile: Vec<SpectrumPoint> = (0..=steps)
        .map(|i| {
            let wl = p.wavelength_min
                + (i as f64 / steps as f64) * (p.wavelength_max - p.wavelength_min);

            let intensity = raw_lines
                .iter()
                .fold(0.0_f64, |acc, (wl_line, _, int)| {
                    acc + int * gaussian(wl, *wl_line, sigma)
                })
                .min(1.0);

            SpectrumPoint { wl, i: intensity }
        })
        .collect();

    // Raie dominante dans la fenêtre
    let peak_wl = lines
        .iter()
        .max_by(|a, b| a.intensity.partial_cmp(&b.intensity).unwrap())
        .map(|l| l.wl_nm)
        .unwrap_or((p.wavelength_min + p.wavelength_max) / 2.0);

    AtomicSpectrumResult {
        lines,
        profile,
        element: p.element.clone(),
        peak_wl,
    }
}

// ─── Identification d'élément par λ ──────────────────────────────

#[derive(Serialize)]
pub struct ElementMatch {
    pub element: String,
    pub line_name: String,
    pub wl_nm: f64,
    pub distance: f64,
}

pub fn get_lines_for_element(element: &str) -> Vec<SpectralLine> {
    get_lines(element)
        .into_iter()
        .map(|(wl_nm, name, intensity)| SpectralLine {
            wl_nm,
            name: name.to_string(),
            intensity,
            element: element.to_string(),
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sodium_d_lines_in_visible_range() {
        let p = AtomicSpectrumParams {
            element: "sodium".to_string(),
            wavelength_min: 500.0,
            wavelength_max: 650.0,
            sigma_nm: 1.0,
            steps: 200,
        };
        let r = compute_atomic_spectrum(&p);
        assert!(r.lines.len() >= 2, "Sodium doit avoir au moins D1 et D2");
        let has_d2 = r.lines.iter().any(|l| l.name == "D2");
        let has_d1 = r.lines.iter().any(|l| l.name == "D1");
        assert!(
            has_d2 && has_d1,
            "Les raies D1 et D2 du sodium doivent être présentes"
        );
    }

    #[test]
    fn profile_has_correct_number_of_points() {
        let p = AtomicSpectrumParams {
            element: "hydrogen".to_string(),
            wavelength_min: 380.0,
            wavelength_max: 700.0,
            sigma_nm: 2.0,
            steps: 100,
        };
        let r = compute_atomic_spectrum(&p);
        assert_eq!(r.profile.len(), 101);
    }

    #[test]
    fn h_alpha_at_656nm() {
        let lines = get_lines_for_element("hydrogen");
        let h_alpha = lines.iter().find(|l| l.name == "H_alpha");
        assert!(h_alpha.is_some(), "H_alpha doit exister");
        assert!((h_alpha.unwrap().wl_nm - 656.27).abs() < 0.1);
    }

    #[test]
    fn profile_intensity_peaks_near_spectral_lines() {
        let p = AtomicSpectrumParams {
            element: "sodium".to_string(),
            wavelength_min: 585.0,
            wavelength_max: 595.0,
            sigma_nm: 0.5,
            steps: 200,
        };
        let r = compute_atomic_spectrum(&p);
        let max_i = r.profile.iter().map(|p| p.i).fold(0.0_f64, f64::max);
        assert!(
            max_i > 0.5,
            "Le profil doit avoir un pic significatif près de 589nm"
        );
    }
}
