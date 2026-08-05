use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
pub struct DoseParams {
    pub activity_bq: f64,
    pub energy_mev: f64,
    pub distance_m: f64,
    pub tissue_coeff: f64,
}

#[derive(Serialize)]
pub struct DoseResult {
    pub dose_rate_usvh: f64,
    pub dose_rate_msvh: f64,
    pub classification: String,
    pub activity_mbq: f64,
    pub distance_m: f64,
}

fn classify(rate_usvh: f64) -> &'static str {
    if rate_usvh.is_infinite() || rate_usvh.is_nan() {
        return "Critique";
    }
    if rate_usvh < 1.0 {
        "Négligeable"
    } else if rate_usvh < 20.0 {
        "Acceptable"
    } else if rate_usvh < 500.0 {
        "Modéré"
    } else if rate_usvh < 10_000.0 {
        "Élevé"
    } else {
        "Critique"
    }
}

/// Débit de dose d'une source ponctuelle : D = Γ·E·A/d²
/// Loi standard en radioprotection (facteur gamma × énergie × activité,
/// atténuée en 1/d² par la géométrie). Forme générale documentée dans
/// Cember, H. & Johnson, T.E., "Introduction to Health Physics".
///
/// La constante Γ=0.0877 utilisée ici est un facteur générique
/// (µSv·m²/(MBq·h·MeV)) appliqué à toute énergie/isotope — ce n'est
/// PAS une constante gamma spécifique à un isotope donné (celles-ci
/// varient réellement, ex. Co-60 ≈ 0.351, Cs-137 ≈ 0.08-0.09 selon
/// les tables). À valider contre une table Γ par isotope (ICRP/NNDC)
/// avant tout usage réglementaire — cette valeur n'a pas été vérifiée
/// contre une source publiée précise.
pub fn compute_dose(p: &DoseParams) -> DoseResult {
    let gamma = 0.0877_f64;
    let activity_mbq = p.activity_bq * 1e-6;
    let r2 = p.distance_m * p.distance_m;
    let usvh = if r2 > 1e-10 {
        (gamma * p.energy_mev * p.tissue_coeff * activity_mbq / r2).max(0.0)
    } else {
        f64::INFINITY
    };

    DoseResult {
        dose_rate_usvh: usvh,
        dose_rate_msvh: usvh / 1000.0,
        classification: classify(usvh).to_string(),
        activity_mbq,
        distance_m: p.distance_m,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn dose_decreases_with_distance() {
        let close = compute_dose(&DoseParams {
            activity_bq: 1e9,
            energy_mev: 1.25,
            distance_m: 0.5,
            tissue_coeff: 1.0,
        });
        let far = compute_dose(&DoseParams {
            activity_bq: 1e9,
            energy_mev: 1.25,
            distance_m: 2.0,
            tissue_coeff: 1.0,
        });
        assert!(close.dose_rate_usvh > far.dose_rate_usvh);
        let ratio = close.dose_rate_usvh / far.dose_rate_usvh;
        assert!((ratio - 16.0).abs() < 0.5);
    }
    #[test]
    fn negligible_at_large_distance() {
        let r = compute_dose(&DoseParams {
            activity_bq: 1e6,
            energy_mev: 0.5,
            distance_m: 100.0,
            tissue_coeff: 1.0,
        });
        assert_eq!(r.classification, "Négligeable");
    }
    #[test]
    fn critique_at_high_dose() {
        let r = compute_dose(&DoseParams {
            activity_bq: 1e15,
            energy_mev: 2.0,
            distance_m: 0.1,
            tissue_coeff: 1.0,
        });
        assert_eq!(r.classification, "Critique");
    }
}
