use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
pub struct DecayParams {
    pub isotope: String,
    pub initial_activity_bq: f64,
    pub time_steps: usize,
    pub max_halflives: f64,
}

#[derive(Serialize)]
pub struct DecayPoint {
    pub t: f64,
    pub A: f64,
}

#[derive(Serialize)]
pub struct DecayResult {
    pub profile: Vec<DecayPoint>,
    pub halflife_s: f64,
    pub halflife_unit: String,
    pub lambda: f64,
    pub t_max: f64,
    pub unit: String,
}

fn halflife_data(isotope: &str) -> (f64, &'static str) {
    match isotope {
        "H-3" => (3.888e8, "ans"),
        "C-14" => (1.810e11, "ans"),
        "Co-57" => (2.348e7, "jours"),
        "Co-60" => (1.663e8, "ans"),
        "Tc-99m" => (2.163e4, "heures"),
        "I-131" => (6.946e5, "jours"),
        "Cs-137" => (9.501e8, "ans"),
        "Ir-192" => (6.495e6, "jours"),
        "Ra-226" => (5.061e10, "ans"),
        "Am-241" => (1.364e10, "ans"),
        _ => (3600.0, "heures"),
    }
}

fn s_to_unit(t: f64, unit: &str) -> f64 {
    match unit {
        "minutes" => t / 60.0,
        "heures" => t / 3600.0,
        "jours" => t / 86400.0,
        "ans" => t / (365.25 * 86400.0),
        _ => t,
    }
}

/// Loi de décroissance radioactive : A(t) = A₀·e^(-λt), λ = ln(2)/T½
/// Solution exacte de dA/dt = -λA — pas d'intégrateur numérique
/// nécessaire, contrairement à un système sans solution fermée.
/// Référence : Krane, K.S., "Introductory Nuclear Physics" (1988),
/// chapitre 6 (radioactive decay and growth).
pub fn compute_decay(p: &DecayParams) -> DecayResult {
    let steps = p.time_steps.max(50).min(1000);
    let (t_half_s, unit) = halflife_data(&p.isotope);
    let lambda = std::f64::consts::LN_2 / t_half_s;
    let t_max_s = p.max_halflives * t_half_s;

    let profile = (0..=steps)
        .map(|i| {
            let t_s = (i as f64 / steps as f64) * t_max_s;
            DecayPoint {
                t: s_to_unit(t_s, unit),
                A: (-lambda * t_s).exp(),
            }
        })
        .collect();

    DecayResult {
        profile,
        halflife_s: t_half_s,
        halflife_unit: unit.to_string(),
        lambda,
        t_max: s_to_unit(t_max_s, unit),
        unit: unit.to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn activity_at_zero_is_one() {
        let p = DecayParams {
            isotope: "Co-60".into(),
            initial_activity_bq: 1e9,
            time_steps: 100,
            max_halflives: 5.0,
        };
        let r = compute_decay(&p);
        assert!((r.profile[0].A - 1.0).abs() < 1e-9);
    }
    #[test]
    fn activity_at_halflife_is_half() {
        let p = DecayParams {
            isotope: "Tc-99m".into(),
            initial_activity_bq: 1e9,
            time_steps: 100,
            max_halflives: 1.0,
        };
        let r = compute_decay(&p);
        assert!((r.profile.last().unwrap().A - 0.5).abs() < 1e-4);
    }
    #[test]
    fn unknown_isotope_fallback() {
        let p = DecayParams {
            isotope: "Xx-999".into(),
            initial_activity_bq: 1e6,
            time_steps: 10,
            max_halflives: 2.0,
        };
        let r = compute_decay(&p);
        assert_eq!(r.unit, "heures");
    }
}
