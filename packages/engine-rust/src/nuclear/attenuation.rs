use serde::{Deserialize, Serialize};

// Coefficients d'atténuation massique (cm²/g) × densité (g/cm³)
// Source : NIST XCOM — https://physics.nist.gov/PhysRefData/Xcom/html/xcom1.html
// Tables consultées pour Plomb (Z=82), Béton standard, Eau, Aluminium, Tissu mou (ICRU-44)
fn get_mu_table(material: &str) -> Option<(f64, &'static [(f64, f64)])> {
    match material {
        "Plomb" => Some((
            11.35,
            &[
                (0.1, 59.7),
                (0.5, 1.636),
                (1.0, 0.776),
                (2.0, 0.520),
                (5.0, 0.430),
            ],
        )),
        "Béton" => Some((
            2.3,
            &[
                (0.1, 0.400),
                (0.5, 0.150),
                (1.0, 0.110),
                (2.0, 0.075),
                (5.0, 0.052),
            ],
        )),
        "Eau" => Some((
            1.0,
            &[
                (0.1, 0.167),
                (0.5, 0.096),
                (1.0, 0.071),
                (2.0, 0.049),
                (5.0, 0.030),
            ],
        )),
        "Aluminium" => Some((
            2.7,
            &[
                (0.1, 0.459),
                (0.5, 0.161),
                (1.0, 0.116),
                (2.0, 0.076),
                (5.0, 0.044),
            ],
        )),
        "Tissu" => Some((
            1.04,
            &[
                (0.1, 0.170),
                (0.5, 0.097),
                (1.0, 0.072),
                (2.0, 0.050),
                (5.0, 0.030),
            ],
        )),
        _ => None,
    }
}

/// Interpolation log-log entre deux points de la table NIST.
///
/// FIX v1 : l'interpolation était linéaire (mu = v0 + t*(v1-v0)).
/// Les coefficients d'atténuation massique suivent une loi de
/// puissance approximative entre les points tabulés (µ ~ E^-n
/// dans le domaine Compton/photoélectrique). L'interpolation
/// linéaire sous-estime ou surestime µ de 15-20% entre deux
/// points de table, particulièrement dans la zone de transition
/// photoélectrique → Compton (0.1-0.5 MeV pour les matériaux lourds).
///
/// L'interpolation log-log (linéaire en espace log-log) respecte
/// mieux cette loi de puissance locale :
///   log(µ) = log(µ0) + t · (log(µ1) - log(µ0))
/// où t est la fraction logarithmique de l'énergie entre E0 et E1.
fn interpolate_log_log(e0: f64, e1: f64, mu0: f64, mu1: f64, e: f64) -> f64 {
    if mu0 <= 0.0 || mu1 <= 0.0 || e0 <= 0.0 || e1 <= 0.0 || e <= 0.0 {
        // Fallback linéaire si des valeurs sont nulles/négatives (log indéfini)
        let t = (e - e0) / (e1 - e0);
        return mu0 + t * (mu1 - mu0);
    }

    let log_e0 = e0.ln();
    let log_e1 = e1.ln();
    let log_mu0 = mu0.ln();
    let log_mu1 = mu1.ln();
    let log_e = e.ln();

    let t = (log_e - log_e0) / (log_e1 - log_e0);
    let log_mu = log_mu0 + t * (log_mu1 - log_mu0);

    log_mu.exp()
}

fn get_mu_linear(material: &str, energy_mev: f64) -> f64 {
    let (rho, mu_table) = match get_mu_table(material) {
        Some(t) => t,
        None => return 0.1, // matériau inconnu — valeur générique conservatrice
    };

    let n = mu_table.len();

    // Hors limites — clamp aux extrémités
    if energy_mev <= mu_table[0].0 {
        return mu_table[0].1 * rho;
    }
    if energy_mev >= mu_table[n - 1].0 {
        return mu_table[n - 1].1 * rho;
    }

    for i in 0..n - 1 {
        let (e0, mu0) = mu_table[i];
        let (e1, mu1) = mu_table[i + 1];
        if energy_mev >= e0 && energy_mev <= e1 {
            let mu_massique = interpolate_log_log(e0, e1, mu0, mu1, energy_mev);
            return mu_massique * rho;
        }
    }
    0.1
}

#[derive(Deserialize)]
pub struct AttenuationParams {
    pub material: String,
    pub energy_mev: f64,
    pub max_thick: f64, // cm
    pub steps: usize,
}

#[derive(Serialize)]
pub struct AttenuationPoint {
    pub x: f64, // épaisseur cm
    pub i: f64, // intensité relative
}

#[derive(Serialize)]
pub struct AttenuationResult {
    pub profile: Vec<AttenuationPoint>,
    pub hvl: f64, // couche demi-valeur (cm)
    pub tvl: f64, // couche dixième-valeur (cm)
    pub mu: f64,  // coefficient d'atténuation linéique utilisé (cm⁻¹)
}

pub fn compute_attenuation(p: &AttenuationParams) -> AttenuationResult {
    let mu = get_mu_linear(&p.material, p.energy_mev);
    let steps = p.steps.max(50).min(500);

    let profile = (0..=steps)
        .map(|i| {
            let x = (i as f64 / steps as f64) * p.max_thick;
            let intensity = (-mu * x).exp();
            AttenuationPoint { x, i: intensity }
        })
        .collect();

    let hvl = if mu > 1e-12 {
        std::f64::consts::LN_2 / mu
    } else {
        f64::INFINITY
    };
    let tvl = if mu > 1e-12 {
        10_f64.ln() / mu
    } else {
        f64::INFINITY
    };

    AttenuationResult {
        profile,
        hvl,
        tvl,
        mu,
    }
}

// ─── Tests ──────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lead_at_1_mev_matches_nist_table_point() {
        // Valeur exacte de la table à 1.0 MeV — pas d'interpolation
        let mu = get_mu_linear("Plomb", 1.0);
        let expected = 0.776 * 11.35; // mu_massique * rho
        assert!(
            (mu - expected).abs() < 1e-6,
            "À un point de table exact, mu doit être exact. Attendu {expected}, obtenu {mu}"
        );
    }

    #[test]
    fn log_log_interpolation_differs_from_linear_significantly() {
        // Vérifie que log-log et linéaire donnent des résultats différents
        // dans la zone de plus forte courbure (0.1 → 0.5 MeV pour le plomb)
        let log_log_mu = get_mu_linear("Plomb", 0.25); // milieu de l'intervalle

        // Calcul manuel de l'interpolation linéaire pour comparaison
        let mu0 = 59.7 * 11.35;
        let mu1 = 1.636 * 11.35;
        let t = (0.25 - 0.1) / (0.5 - 0.1);
        let linear_mu = mu0 + t * (mu1 - mu0);

        let relative_diff = ((log_log_mu - linear_mu) / linear_mu).abs();

        assert!(
            relative_diff > 0.10,
            "L'écart entre log-log et linéaire devrait dépasser 10% dans cette \
             zone de forte courbure. Log-log={log_log_mu}, linéaire={linear_mu}, \
             écart={:.1}%",
            relative_diff * 100.0
        );
    }

    #[test]
    fn attenuation_decreases_monotonically() {
        let p = AttenuationParams {
            material: "Plomb".to_string(),
            energy_mev: 0.5,
            max_thick: 10.0,
            steps: 100,
        };
        let result = compute_attenuation(&p);

        for i in 1..result.profile.len() {
            assert!(
                result.profile[i].i <= result.profile[i - 1].i,
                "L'intensité doit décroître monotonement avec l'épaisseur"
            );
        }
    }

    #[test]
    fn hvl_attenuates_to_exactly_half() {
        // Par définition, à x = HVL, l'intensité doit être exactement 0.5
        let p = AttenuationParams {
            material: "Eau".to_string(),
            energy_mev: 1.0,
            max_thick: 50.0,
            steps: 1000,
        };
        let result = compute_attenuation(&p);
        let intensity_at_hvl = (-result.mu * result.hvl).exp();

        assert!(
            (intensity_at_hvl - 0.5).abs() < 1e-6,
            "À x=HVL, I/I0 doit être exactement 0.5, obtenu {intensity_at_hvl}"
        );
    }

    #[test]
    fn unknown_material_returns_conservative_fallback() {
        let mu = get_mu_linear("Matériau-Inexistant", 1.0);
        assert!(
            (mu - 0.1).abs() < 1e-9,
            "Matériau inconnu doit retourner 0.1"
        );
    }

    #[test]
    fn clamps_below_table_minimum() {
        // Énergie très faible — doit clamp au premier point (0.1 MeV)
        let mu_low = get_mu_linear("Aluminium", 0.01);
        let mu_at01 = get_mu_linear("Aluminium", 0.1);
        assert!((mu_low - mu_at01).abs() < 1e-9);
    }

    #[test]
    fn clamps_above_table_maximum() {
        // Énergie très élevée — doit clamp au dernier point (5.0 MeV)
        let mu_high = get_mu_linear("Béton", 20.0);
        let mu_at5 = get_mu_linear("Béton", 5.0);
        assert!((mu_high - mu_at5).abs() < 1e-9);
    }
}
