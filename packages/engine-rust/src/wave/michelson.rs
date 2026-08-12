use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
pub struct MichelsonParams {
    pub wavelength_nm: f64,
    pub delta_lambda_nm: f64,
    pub max_path_diff_nm: f64,
    pub steps: usize,
}

#[derive(Serialize)]
pub struct MichelsonPoint {
    pub path_diff: f64,
    pub intensity: f64,
    pub coherence: f64,
}

pub fn compute_michelson(p: &MichelsonParams) -> Vec<MichelsonPoint> {
    let steps = p.steps.max(50).min(2000);
    let lc = p.wavelength_nm * p.wavelength_nm / p.delta_lambda_nm.max(1e-3);
    (0..=steps)
        .map(|i| {
            let delta = (i as f64 / steps as f64) * p.max_path_diff_nm;
            let x = std::f64::consts::PI * delta / lc;
            let coh = if x.abs() < 1e-10 { 1.0 } else { x.sin() / x };
            let phase = 2.0 * std::f64::consts::PI * delta / p.wavelength_nm;
            let intensity = 0.5 * (1.0 + coh.abs() * phase.cos());
            MichelsonPoint {
                path_diff: delta,
                intensity,
                coherence: coh.abs(),
            }
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn intensity_at_zero_is_maximum() {
        let p = MichelsonParams {
            wavelength_nm: 550.0,
            delta_lambda_nm: 1.0,
            max_path_diff_nm: 10000.0,
            steps: 100,
        };
        let r = compute_michelson(&p);
        assert!((r[0].intensity - 1.0).abs() < 1e-6);
    }
    #[test]
    fn coherence_at_zero_is_one() {
        let p = MichelsonParams {
            wavelength_nm: 550.0,
            delta_lambda_nm: 1.0,
            max_path_diff_nm: 10000.0,
            steps: 50,
        };
        let r = compute_michelson(&p);
        assert!((r[0].coherence - 1.0).abs() < 1e-6);
    }
    #[test]
    fn coherence_decreases_with_path_diff() {
        let p = MichelsonParams {
            wavelength_nm: 550.0,
            delta_lambda_nm: 10.0,
            max_path_diff_nm: 60000.0,
            steps: 200,
        };
        let r = compute_michelson(&p);
        assert!(r[0].coherence > r[100].coherence);
    }
}
