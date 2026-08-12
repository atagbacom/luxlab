use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
pub struct YoungParams {
    pub wavelength: f64,
    pub slit_separation: f64,
    pub slit_width: f64,
    pub screen_distance: f64,
    pub half_height: f64,
    pub steps: usize,
}

#[derive(Serialize)]
pub struct YoungPoint {
    pub y: f64,
    pub i: f64,
}

#[derive(Serialize)]
pub struct YoungResult {
    pub profile: Vec<YoungPoint>,
    pub interfrange: f64,
    pub max_order: Vec<i32>,
}

#[derive(Deserialize)]
pub struct GratingParams {
    pub wavelength: f64,
    pub spacing_nm: f64,
    pub max_order: i32,
}

#[derive(Serialize)]
pub struct GratingMaximum {
    pub order: i32,
    pub angle: f64,
}

/// Profil d'intensité des fentes de Young avec facteur de diffraction.
/// I(y) = I₀ · (sinβ/β)² · cos²(δ)
/// β = π·a·sin(θ)/λ,  δ = π·d·sin(θ)/λ
pub fn compute_young(p: &YoungParams) -> YoungResult {
    let steps = p.steps.max(50).min(2000);
    let mut profile = Vec::with_capacity(steps + 1);

    let wl = p.wavelength * 1e-6; // nm → mm
    let a = p.slit_width;
    let d = p.slit_separation;
    let D = p.screen_distance;

    for i in 0..=steps {
        let y = -p.half_height + (i as f64 / steps as f64) * 2.0 * p.half_height;
        let sint = y / (D * D + y * y).sqrt();

        let beta = std::f64::consts::PI * a * sint / wl;
        let delta = std::f64::consts::PI * d * sint / wl;

        let sinc = if beta.abs() < 1e-10 {
            1.0
        } else {
            beta.sin() / beta
        };
        let i_val = sinc * sinc * delta.cos().powi(2);

        profile.push(YoungPoint {
            y,
            i: i_val.max(0.0),
        });
    }

    let interfrange = wl * D / d;

    let max_order_n = (d / a).floor() as i32;
    let max_order = (-max_order_n..=max_order_n).filter(|&n| n != 0).collect();

    YoungResult {
        profile,
        interfrange,
        max_order,
    }
}

/// Maxima de diffraction d'un réseau.
/// d·sin(θ_m) = m·λ
pub fn compute_grating(p: &GratingParams) -> Vec<GratingMaximum> {
    let wl_nm = p.wavelength;
    let d_nm = 1e6 / p.spacing_nm; // traits/mm → nm/trait

    (-p.max_order..=p.max_order)
        .filter_map(|m| {
            let sin_t = (m as f64 * wl_nm) / d_nm;
            if sin_t.abs() > 1.0 {
                return None;
            }
            let angle_deg = sin_t.asin() * 180.0 / std::f64::consts::PI;
            Some(GratingMaximum {
                order: m,
                angle: angle_deg,
            })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn interfrange_formula_correct() {
        // i = λD/d = 550e-6 * 300 / 0.5 = 0.33 mm
        let p = YoungParams {
            wavelength: 550.0,
            slit_separation: 0.5,
            slit_width: 0.1,
            screen_distance: 300.0,
            half_height: 5.0,
            steps: 200,
        };
        let r = compute_young(&p);
        assert!((r.interfrange - 0.33).abs() < 0.01);
    }

    #[test]
    fn central_maximum_is_maximum_intensity() {
        let p = YoungParams {
            wavelength: 550.0,
            slit_separation: 0.5,
            slit_width: 0.1,
            screen_distance: 300.0,
            half_height: 2.0,
            steps: 200,
        };
        let r = compute_young(&p);
        let center = r
            .profile
            .iter()
            .min_by(|a, b| a.y.abs().partial_cmp(&b.y.abs()).unwrap())
            .unwrap();
        let max_i = r.profile.iter().map(|p| p.i).fold(0.0_f64, f64::max);
        assert!((center.i - max_i).abs() < 0.01);
    }

    #[test]
    fn grating_zero_order_at_zero_degrees() {
        let p = GratingParams {
            wavelength: 550.0,
            spacing_nm: 600.0,
            max_order: 2,
        };
        let r = compute_grating(&p);
        let order0 = r.iter().find(|m| m.order == 0).unwrap();
        assert!(order0.angle.abs() < 1e-9);
    }

    #[test]
    fn grating_symmetric_orders() {
        let p = GratingParams {
            wavelength: 550.0,
            spacing_nm: 600.0,
            max_order: 1,
        };
        let r = compute_grating(&p);
        let plus1 = r
            .iter()
            .find(|m| m.order == 1)
            .map(|m| m.angle)
            .unwrap_or(0.0);
        let minus1 = r
            .iter()
            .find(|m| m.order == -1)
            .map(|m| m.angle)
            .unwrap_or(0.0);
        assert!(
            (plus1 + minus1).abs() < 1e-9,
            "Ordres +1 et -1 doivent être symétriques"
        );
    }
}
