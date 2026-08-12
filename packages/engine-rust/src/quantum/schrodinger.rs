use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
pub struct SchrodingerParams {
    pub mass_kg: f64,       // masse en kg (ex: 9.109e-31 pour électron)
    pub box_length_nm: f64, // longueur de la boîte en nm
    pub n_levels: usize,    // nombre de niveaux à calculer
}

#[derive(Serialize)]
pub struct EnergyLevel {
    pub n: u32,
    pub energy_ev: f64,
    pub energy_j: f64,
}

#[derive(Serialize)]
pub struct WaveFunction {
    pub n: u32,
    pub points: Vec<WFPoint>,
}

#[derive(Serialize)]
pub struct WFPoint {
    pub x: f64,    // position normalisée 0-1
    pub psi: f64,  // amplitude (normalisée)
    pub psi2: f64, // densité de probabilité |ψ|²
}

#[derive(Serialize)]
pub struct SchrodingerResult {
    pub energy_levels: Vec<EnergyLevel>,
    pub ground_ev: f64,
    pub wave_functions: Vec<WaveFunction>,
    pub box_length_nm: f64,
}

/// Puits carré infini 1D — niveaux d'énergie et fonctions d'onde.
///
/// E_n = n²·π²·ℏ²/(2mL²)
///
/// ψ_n(x) = √(2/L) · sin(nπx/L)
///
/// Références :
/// Griffiths, "Introduction to Quantum Mechanics", 2e éd., §2.2
pub fn compute_schrodinger(p: &SchrodingerParams) -> SchrodingerResult {
    const HBAR: f64 = 1.054571817e-34; // J·s
    const EV: f64 = 1.602176634e-19; // J/eV

    let l_m = p.box_length_nm * 1e-9; // nm → m
    let n_lev = p.n_levels.max(1).min(20);
    let n_pts = 100;

    // Énergie de base : E₁ = π²ℏ²/(2mL²)
    let e1_j = std::f64::consts::PI.powi(2) * HBAR.powi(2) / (2.0 * p.mass_kg * l_m.powi(2));

    let energy_levels: Vec<EnergyLevel> = (1..=n_lev as u32)
        .map(|n| {
            let e_j = (n * n) as f64 * e1_j;
            EnergyLevel {
                n,
                energy_j: e_j,
                energy_ev: e_j / EV,
            }
        })
        .collect();

    // Fonctions d'onde pour les 3 premiers niveaux
    let wave_functions: Vec<WaveFunction> = (1..=n_lev.min(3) as u32)
        .map(|n| {
            let norm = (2.0_f64 / l_m).sqrt();
            let points = (0..=n_pts)
                .map(|i| {
                    let x_norm = i as f64 / n_pts as f64; // 0→1
                    let x_m = x_norm * l_m;
                    let psi =
                        norm * (n as f64 * std::f64::consts::PI * x_m / l_m).sin() * l_m.sqrt(); // renormaliser pour affichage 0-1
                    WFPoint {
                        x: x_norm,
                        psi,
                        psi2: psi * psi,
                    }
                })
                .collect();
            WaveFunction { n, points }
        })
        .collect();

    SchrodingerResult {
        ground_ev: e1_j / EV,
        energy_levels,
        wave_functions,
        box_length_nm: p.box_length_nm,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const ELECTRON_MASS: f64 = 9.10938e-31;

    #[test]
    fn ground_state_energy_electron_in_1nm_box() {
        // Valeur de référence : E₁ ≈ 0.376 eV pour électron dans boîte 1nm
        let p = SchrodingerParams {
            mass_kg: ELECTRON_MASS,
            box_length_nm: 1.0,
            n_levels: 3,
        };
        let r = compute_schrodinger(&p);
        assert!(
            (r.ground_ev - 0.376).abs() < 0.01,
            "E₁ attendu ≈ 0.376 eV, obtenu {} eV",
            r.ground_ev
        );
    }

    #[test]
    fn energy_levels_scale_as_n_squared() {
        let p = SchrodingerParams {
            mass_kg: ELECTRON_MASS,
            box_length_nm: 1.0,
            n_levels: 4,
        };
        let r = compute_schrodinger(&p);
        // E₂ = 4·E₁, E₃ = 9·E₁
        let e1 = r.energy_levels[0].energy_ev;
        let e2 = r.energy_levels[1].energy_ev;
        let e3 = r.energy_levels[2].energy_ev;
        assert!((e2 / e1 - 4.0).abs() < 0.001, "E₂/E₁ doit être 4");
        assert!((e3 / e1 - 9.0).abs() < 0.001, "E₃/E₁ doit être 9");
    }

    #[test]
    fn energy_decreases_with_larger_box() {
        let small = compute_schrodinger(&SchrodingerParams {
            mass_kg: ELECTRON_MASS,
            box_length_nm: 0.5,
            n_levels: 1,
        });
        let large = compute_schrodinger(&SchrodingerParams {
            mass_kg: ELECTRON_MASS,
            box_length_nm: 2.0,
            n_levels: 1,
        });
        assert!(small.ground_ev > large.ground_ev);
        // E ~ 1/L² : doubler L → diviser E par 4
        let ratio = small.ground_ev / large.ground_ev;
        assert!(
            (ratio - 16.0).abs() < 0.1,
            "Ratio attendu 16, obtenu {}",
            ratio
        );
    }

    #[test]
    fn wave_function_is_zero_at_boundaries() {
        let p = SchrodingerParams {
            mass_kg: ELECTRON_MASS,
            box_length_nm: 1.0,
            n_levels: 3,
        };
        let r = compute_schrodinger(&p);
        for wf in &r.wave_functions {
            let first = wf.points.first().unwrap();
            let last = wf.points.last().unwrap();
            assert!(first.psi.abs() < 1e-10, "ψ(0) doit être nul");
            assert!(last.psi.abs() < 1e-10, "ψ(L) doit être nul");
        }
    }
}
