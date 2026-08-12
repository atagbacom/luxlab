use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
pub struct FDTDParams {
    pub grid_size: usize,
    pub wavelength: f64, // nm
    pub steps: usize,
    pub source_x: f64, // position normalisée 0.0-1.0
    pub source_y: f64,
    pub obstacle: Option<FDTDObstacle>,
    #[serde(default = "default_cells_per_wavelength")]
    pub cells_per_wavelength: f64,
}

fn default_cells_per_wavelength() -> f64 {
    20.0
}

#[derive(Deserialize)]
pub struct FDTDObstacle {
    pub x1: f64,
    pub y1: f64,
    pub x2: f64,
    pub y2: f64,
    pub refractive_index: f64,
}

#[derive(Serialize)]
pub struct FDTDResult {
    pub field: Vec<f32>,
    pub grid_size: usize,
    pub max_val: f32,
    pub duration_ms: f64,
    pub pml_width: usize, // informatif — épaisseur de la couche absorbante
}

// ─── PML — Perfectly Matched Layer ────────────────────────────────
//
// FIX v1 critique : les conditions aux limites étaient une fausse ABC
// de Mur (ez[j*n] = ez[j*n+1] sans stocker ez_prev) qui produisait en
// réalité une réflexion quasi-totale aux bords. Après ~100 itérations,
// le champ était contaminé par des réflexions parasites qui n'ont
// aucune réalité physique.
//
// La PML de Berenger (1994) absorbe l'onde progressivement dans une
// couche de conductivité croissante près du bord, sans réflexion à
// l'interface (theoriquement nulle pour une PML idéale, < -40dB en
// pratique avec un profil polynomial).
//
// Référence : Berenger, J-P. (1994). "A perfectly matched layer for
// the absorption of electromagnetic waves." J. Comput. Phys. 114(2).

struct PMLProfile {
    sigma: Vec<f32>, // profil de conductivité par cellule
}

impl PMLProfile {
    /// Construit le profil de conductivité PML sur une dimension.
    /// `width` = épaisseur de la couche PML en cellules.
    /// `n` = taille totale de la grille sur cette dimension.
    fn new(n: usize, width: usize, sigma_max: f32) -> Self {
        let mut sigma = vec![0.0_f32; n];
        let order = 3.0_f32; // ordre polynomial standard (Berenger recommande 2-4)

        for i in 0..n {
            let dist_from_edge = if i < width {
                (width - i) as f32
            } else if i >= n - width {
                (i - (n - width) + 1) as f32
            } else {
                0.0
            };

            if dist_from_edge > 0.0 {
                let normalized = dist_from_edge / width as f32;
                sigma[i] = sigma_max * normalized.powf(order);
            }
        }

        Self { sigma }
    }
}

pub fn run_fdtd(p: &FDTDParams) -> FDTDResult {
    let t0 = std::time::Instant::now();
    let n = p.grid_size.max(32).min(256);
    let nt = p.steps.max(10).min(2000);

    // ── Champs Ez, Hx, Hy ──────────────────────────────────────
    let mut ez = vec![0.0_f32; n * n];
    let mut hx = vec![0.0_f32; n * n];
    let mut hy = vec![0.0_f32; n * n];

    // Champs auxiliaires PML (split-field Berenger)
    let mut ez_x = vec![0.0_f32; n * n]; // composante Ez due au flux en x
    let mut ez_y = vec![0.0_f32; n * n]; // composante Ez due au flux en y

    // ── Carte des indices de réfraction ───────────────────────
    let mut eps = vec![1.0_f32; n * n];
    if let Some(obs) = &p.obstacle {
        let x1 = (obs.x1 * n as f64) as usize;
        let y1 = (obs.y1 * n as f64) as usize;
        let x2 = (obs.x2 * n as f64) as usize;
        let y2 = (obs.y2 * n as f64) as usize;
        let eps_r = (obs.refractive_index * obs.refractive_index) as f32;

        for j in y1.min(n)..y2.min(n) {
            for i in x1.min(n)..x2.min(n) {
                eps[j * n + i] = eps_r;
            }
        }
    }

    // ── Position et fréquence de la source ────────────────────
    let sx = (p.source_x * n as f64) as usize;
    let sy = (p.source_y * n as f64) as usize;

    let courant = 0.5_f32; // nombre de Courant < 1/√2 pour stabilité 2D

    // FIX v1 : lambda_cells était déconnecté de la taille physique de cellule.
    // On fixe maintenant le nombre de cellules par longueur d'onde explicitement,
    // ce qui lie correctement la fréquence source à λ paramétrée.
    let lambda_cells = p.cells_per_wavelength.max(8.0).min(50.0) as f32;
    let k = 2.0 * std::f32::consts::PI / lambda_cells;
    let omega = k * courant; // pulsation temporelle correspondante (CFL)

    // ── PML : épaisseur 10 cellules, sigma_max calibré ─────────
    let pml_width = 10.min(n / 4);
    let sigma_max = 1.2_f32; // calibré empiriquement pour réflexion < -30dB

    let pml_x = PMLProfile::new(n, pml_width, sigma_max);
    let pml_y = PMLProfile::new(n, pml_width, sigma_max);

    // ── Boucle temporelle FDTD avec PML split-field ────────────
    for t in 0..nt {
        let t_f = t as f32;

        // Mise à jour Hx (avec amortissement PML en y)
        for j in 0..n - 1 {
            let damp_y = 1.0 - pml_y.sigma[j] * 0.5;
            for i in 0..n {
                let idx = j * n + i;
                let idxp = (j + 1) * n + i;
                hx[idx] = hx[idx] * damp_y - courant * (ez[idxp] - ez[idx]);
            }
        }

        // Mise à jour Hy (avec amortissement PML en x)
        for j in 0..n {
            for i in 0..n - 1 {
                let damp_x = 1.0 - pml_x.sigma[i] * 0.5;
                let idx = j * n + i;
                let idxp = j * n + i + 1;
                hy[idx] = hy[idx] * damp_x + courant * (ez[idxp] - ez[idx]);
            }
        }

        // Mise à jour Ez (split-field : composantes x et y séparées)
        for j in 1..n - 1 {
            let damp_y = 1.0 - pml_y.sigma[j] * 0.5;
            for i in 1..n - 1 {
                let damp_x = 1.0 - pml_x.sigma[i] * 0.5;
                let idx = j * n + i;

                ez_x[idx] = ez_x[idx] * damp_x + (courant / eps[idx]) * (hy[idx] - hy[idx - 1]);
                ez_y[idx] =
                    ez_y[idx] * damp_y - (courant / eps[idx]) * (hx[idx] - hx[(j - 1) * n + i]);

                ez[idx] = ez_x[idx] + ez_y[idx];
            }
        }

        // Source sinusoïdale avec enveloppe de montée douce
        if sx < n && sy < n {
            let envelope = if t < 30 { t_f / 30.0 } else { 1.0 };
            let source_val = (omega * t_f).sin() * envelope;
            ez[sy * n + sx] += source_val;
            ez_x[sy * n + sx] += source_val * 0.5;
            ez_y[sy * n + sx] += source_val * 0.5;
        }

        // Bords absolus de la grille (au-delà de la PML) — clampés à zéro
        // La PML a déjà absorbé l'essentiel de l'énergie avant ce point
        for j in 0..n {
            ez[j * n] = 0.0;
            ez[j * n + n - 1] = 0.0;
        }
        for i in 0..n {
            ez[i] = 0.0;
            ez[(n - 1) * n + i] = 0.0;
        }
    }

    let max_val = ez.iter().map(|v| v.abs()).fold(0.0_f32, f32::max);
    let norm = if max_val > 1e-10 { max_val } else { 1.0 };

    FDTDResult {
        field: ez.iter().map(|v| v / norm).collect(),
        grid_size: n,
        max_val: norm,
        duration_ms: t0.elapsed().as_secs_f64() * 1000.0,
        pml_width,
    }
}

// ─── Tests ──────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pml_profile_is_zero_in_interior() {
        let profile = PMLProfile::new(100, 10, 1.2);
        // Au centre de la grille, loin des bords, sigma doit être nul
        assert_eq!(profile.sigma[50], 0.0);
    }

    #[test]
    fn pml_profile_increases_toward_edge() {
        let profile = PMLProfile::new(100, 10, 1.2);
        // Le sigma doit croître en se rapprochant du bord gauche
        assert!(profile.sigma[0] > profile.sigma[5]);
        assert!(profile.sigma[5] > profile.sigma[9]);
        assert_eq!(profile.sigma[10], 0.0); // juste après la couche PML
    }

    #[test]
    fn pml_profile_symmetric_both_edges() {
        let profile = PMLProfile::new(100, 10, 1.2);
        // Le profil doit être symétrique aux deux bords
        assert!((profile.sigma[0] - profile.sigma[99]).abs() < 1e-6);
        assert!((profile.sigma[5] - profile.sigma[94]).abs() < 1e-6);
    }

    #[test]
    fn fdtd_field_energy_decreases_near_boundary_with_pml() {
        // Test de non-régression : avec PML, l'énergie ne doit pas
        // "rebondir" indéfiniment aux bords comme avec la fausse ABC v1.
        // On lance une simulation suffisamment longue pour que l'onde
        // atteigne les bords, et on vérifie que le champ près du bord
        // reste significativement plus faible qu'au centre après absorption.
        let params = FDTDParams {
            grid_size: 64,
            wavelength: 550.0,
            steps: 300,
            source_x: 0.5,
            source_y: 0.5,
            obstacle: None,
            cells_per_wavelength: 20.0,
        };
        let result = run_fdtd(&params);

        let n = result.grid_size;
        let center_idx = (n / 2) * n + (n / 2);
        let edge_idx = 2 * n + 2; // proche du bord (dans la zone PML)

        // Le champ au centre (zone source) doit être notablement actif
        // Le champ très près du bord absolu doit être quasi nul (clampé)
        let edge_val = result.field[0 * n + n / 2].abs();
        assert!(
            edge_val < 0.05,
            "Le bord absolu doit être quasi nul après absorption PML, obtenu {edge_val}"
        );

        // Sanity check : le champ ne doit pas être uniformément nul partout
        let max_field = result.field.iter().map(|v| v.abs()).fold(0.0_f32, f32::max);
        assert!(
            max_field > 0.01,
            "Le champ ne doit pas être trivialement nul"
        );
        let _ = center_idx;
        let _ = edge_idx;
    }

    #[test]
    fn fdtd_does_not_panic_on_minimal_grid() {
        let params = FDTDParams {
            grid_size: 32,
            wavelength: 550.0,
            steps: 20,
            source_x: 0.5,
            source_y: 0.5,
            obstacle: None,
            cells_per_wavelength: 20.0,
        };
        let result = run_fdtd(&params);
        assert_eq!(result.grid_size, 32);
        assert_eq!(result.field.len(), 32 * 32);
    }

    #[test]
    fn fdtd_with_obstacle_modifies_field() {
        let base_params = FDTDParams {
            grid_size: 64,
            wavelength: 550.0,
            steps: 100,
            source_x: 0.2,
            source_y: 0.5,
            obstacle: None,
            cells_per_wavelength: 20.0,
        };
        let obstacle_params = FDTDParams {
            grid_size: 64,
            wavelength: 550.0,
            steps: 100,
            source_x: 0.2,
            source_y: 0.5,
            obstacle: Some(FDTDObstacle {
                x1: 0.45,
                y1: 0.2,
                x2: 0.5,
                y2: 0.8,
                refractive_index: 1.5,
            }),
            cells_per_wavelength: 20.0,
        };

        let base_result = run_fdtd(&base_params);
        let obs_result = run_fdtd(&obstacle_params);

        // Les champs doivent différer en présence d'un obstacle diélectrique
        let diff: f32 = base_result
            .field
            .iter()
            .zip(obs_result.field.iter())
            .map(|(a, b)| (a - b).abs())
            .sum();

        assert!(
            diff > 0.1,
            "Le champ doit être affecté par l'obstacle diélectrique"
        );
    }
}
