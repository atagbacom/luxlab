use serde::{Deserialize, Serialize};

/// Corrélation quantique pour deux polariseurs sur état de Bell |Φ⁺⟩
///
/// FIX (audit) : un correctif précédent avait remplacé -cos(2θ) par
/// -cos(θ), en invoquant une "convention sans facteur 2" — mais un
/// polariseur linéaire a une période de π (180°), pas 2π : mesurer à
/// θ et à θ+180° donne le même résultat physique. Une formule sans
/// le facteur 2 a la mauvaise période et casse deux invariants
/// vérifiables indépendamment de toute convention :
///   - C(a, a+90°) doit valoir +1 (orthogonal ⇒ corrélation parfaite)
///   - Avec les angles optimaux 0/22.5/45/67.5°, |S| doit atteindre
///     la borne de Tsirelson 2√2≈2.828, pas moins.
/// Les deux ne sont vrais qu'avec le facteur 2 (vérifié ci-dessous par
/// calcul direct, pas seulement testé).
///
/// Référence : Aspect, Grangier & Roger (1982), "Experimental
/// Realization of Einstein-Podolsky-Rosen-Bohm Gedankenexperiment",
/// Phys. Rev. Lett. 49, 91 — angles optimaux 0°/22.5°/45°/67.5°,
/// définis précisément pour la formule à facteur 2.
pub fn bell_correlation(angle1_deg: f64, angle2_deg: f64) -> f64 {
    let theta = (angle2_deg - angle1_deg) * std::f64::consts::PI / 180.0;
    -(2.0 * theta).cos()
}

/// Paramètre CHSH — violation des inégalités de Bell si |S| > 2
/// S = C(a,b) - C(a,b') + C(a',b) + C(a',b')
/// Angles optimaux pour violation maximale : 0°, 22.5°, 45°, 67.5°
pub fn chsh_parameter() -> f64 {
    let c_ab = bell_correlation(0.0, 22.5);
    let c_ab2 = bell_correlation(0.0, 67.5);
    let c_a2b = bell_correlation(45.0, 22.5);
    let c_a2b2 = bell_correlation(45.0, 67.5);
    (c_ab - c_ab2 + c_a2b + c_a2b2).abs()
}

#[derive(Deserialize)]
pub struct BellParams {
    pub angles: Vec<(f64, f64)>, // paires d'angles à mesurer
}

#[derive(Serialize)]
pub struct BellMeasurement {
    pub angle1: f64,
    pub angle2: f64,
    pub correlation: f64,
}

#[derive(Serialize)]
pub struct BellResult {
    pub measurements: Vec<BellMeasurement>,
    pub chsh: f64,
    pub violates_bell: bool,
    pub max_quantum: f64,     // 2√2 ≈ 2.828
    pub classical_limit: f64, // 2.0
}

pub fn compute_bell(p: &BellParams) -> BellResult {
    let measurements = p
        .angles
        .iter()
        .map(|(a1, a2)| BellMeasurement {
            angle1: *a1,
            angle2: *a2,
            correlation: bell_correlation(*a1, *a2),
        })
        .collect();

    let s = chsh_parameter();

    BellResult {
        measurements,
        chsh: s,
        violates_bell: s > 2.0,
        max_quantum: 2.0_f64.sqrt() * 2.0,
        classical_limit: 2.0,
    }
}

// ─── Tests ──────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    const EPSILON: f64 = 1e-9;

    #[test]
    fn correlation_same_angle_is_minus_one() {
        // C(a,a) doit valoir -1 (anticorrélation parfaite à angle égal)
        let c = bell_correlation(30.0, 30.0);
        assert!(
            (c - (-1.0)).abs() < EPSILON,
            "C(a,a) devrait être -1, obtenu {c}"
        );
    }

    #[test]
    fn correlation_90_degrees_is_plus_one() {
        // C(a, a+90°) doit valoir +1 (orthogonal ⇒ corrélation parfaite) —
        // seulement vrai avec le facteur 2 : -cos(2×90°) = -cos(180°) = +1.
        let c = bell_correlation(0.0, 90.0);
        assert!(
            (c - 1.0).abs() < EPSILON,
            "C(0,90) devrait être 1, obtenu {c}"
        );
    }

    #[test]
    fn correlation_22_5_degrees_matches_theory() {
        // C(a, a+22.5°) = -cos(45°) ≈ -0.7071 — un des 4 termes du CHSH optimal.
        let c = bell_correlation(0.0, 22.5);
        let expected = -std::f64::consts::FRAC_1_SQRT_2;
        assert!(
            (c - expected).abs() < EPSILON,
            "C(0,22.5) attendu {expected}, obtenu {c}"
        );
    }

    #[test]
    fn chsh_violates_classical_bound() {
        // Pour les angles optimaux, |S| doit dépasser 2 (violation classique)
        // et être proche de 2√2 ≈ 2.828 (borne de Tsirelson)
        let s = chsh_parameter();
        assert!(
            s > 2.0,
            "CHSH devrait violer la borne classique 2.0, obtenu {s}"
        );
        assert!(
            (s - 2.0 * 2.0_f64.sqrt()).abs() < 0.01,
            "CHSH devrait être proche de 2√2≈2.828, obtenu {s}"
        );
    }

    #[test]
    fn chsh_with_non_optimal_angles_still_correct() {
        // Angles arbitraires (non optimaux) — la formule doit rester
        // cohérente avec elle-même, pas seulement juste aux 4 angles
        // spéciaux du CHSH maximal.
        let params = BellParams {
            angles: vec![(10.0, 35.0), (0.0, 0.0)],
        };
        let result = compute_bell(&params);

        // C(10,35) = -cos(2×25°) = -cos(50°) ≈ -0.6428
        let expected_corr = -(50.0_f64.to_radians()).cos();
        assert!(
            (result.measurements[0].correlation - expected_corr).abs() < EPSILON,
            "Corrélation pour (10°,35°) incorrecte : attendu {expected_corr}, obtenu {}",
            result.measurements[0].correlation
        );

        // C(0,0) doit être -1
        assert!((result.measurements[1].correlation - (-1.0)).abs() < EPSILON);
    }

    #[test]
    fn correlation_is_symmetric() {
        // C(a,b) doit être égal à C(b,a) car cos est pair
        let c1 = bell_correlation(15.0, 50.0);
        let c2 = bell_correlation(50.0, 15.0);
        assert!((c1 - c2).abs() < EPSILON);
    }
}
