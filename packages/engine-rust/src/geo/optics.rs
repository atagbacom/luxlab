// ─── Dispersion chromatique n(λ) ──────────────────────────────────
// Cauchy (1836) : approximation simple n(λ) = A + B/λ², valable loin
// des bandes d'absorption — utilisée ici uniquement pour les verres
// génériques (Crown/Flint/matériau inconnu).
//
// Sellmeier (1871) : formule à 3 termes, plus précise sur tout le
// visible — utilisée pour les verres optiques réels ci-dessous.
// Coefficients B/C issus du catalogue verres optiques SCHOTT
// (mêmes valeurs que refractiveindex.info, vérifiées sur BK7 à
// 550 nm : n≈1.5187, cf. test bk7_at_550nm).

fn cauchy(a: f64, b: f64, wl_um: f64) -> f64 {
    a + b / (wl_um * wl_um)
}

fn sellmeier(b: [f64; 3], c: [f64; 3], wl_um2: f64) -> f64 {
    let n2 = 1.0
        + b[0] * wl_um2 / (wl_um2 - c[0])
        + b[1] * wl_um2 / (wl_um2 - c[1])
        + b[2] * wl_um2 / (wl_um2 - c[2]);
    n2.max(1.0).sqrt()
}

pub fn refractive_index(material: &str, wl_nm: f64) -> f64 {
    let um = wl_nm / 1000.0;
    let um2 = um * um;
    match material {
        "BK7" => sellmeier(
            [1.03961212, 0.23179234, 1.01046945],
            [0.00600069867, 0.02001791022, 103.560653],
            um2,
        ),
        "Fused Silica" | "SiO2" => sellmeier(
            [0.6961663, 0.4079426, 0.8974794],
            [0.004679148, 0.01351206, 97.934003],
            um2,
        ),
        "Sapphire" | "Al2O3" => sellmeier(
            [1.4313493, 0.6505471, 5.3414021],
            [0.00726631, 0.01193242, 321.3616],
            um2,
        ),
        "ZnSe" => sellmeier(
            [4.45813734, 0.467216334, 2.89566290],
            [0.200859853, 0.391371166, 47.1362108],
            um2,
        ),
        "CaF2" => sellmeier(
            [0.5675888, 0.4710914, 3.8484559],
            [0.00252643, 0.01007833, 1200.556],
            um2,
        ),
        "Crown Glass" | "K5" => cauchy(1.5220, 0.00459, um),
        "Flint Glass" | "F2" => cauchy(1.6200, 0.00880, um),
        _ => cauchy(1.5168, 0.00420, um),
    }
}

pub fn prism_deviation_chromatic(material: &str, apex_rad: f64, wl_nm: f64) -> f64 {
    (refractive_index(material, wl_nm) - 1.0) * apex_rad
}

pub fn wavelength_to_rgb(wl_nm: f64) -> (u8, u8, u8) {
    let (mut r, mut g, mut b) = if wl_nm >= 380.0 && wl_nm < 440.0 {
        (-(wl_nm - 440.0) / 60.0, 0.0, 1.0)
    } else if wl_nm < 490.0 {
        (0.0, (wl_nm - 440.0) / 50.0, 1.0)
    } else if wl_nm < 510.0 {
        (0.0, 1.0, -(wl_nm - 510.0) / 20.0)
    } else if wl_nm < 580.0 {
        ((wl_nm - 510.0) / 70.0, 1.0, 0.0)
    } else if wl_nm < 645.0 {
        (1.0, -(wl_nm - 645.0) / 65.0, 0.0)
    } else if wl_nm <= 780.0 {
        (1.0, 0.0, 0.0)
    } else {
        return (0, 0, 0);
    };
    let f = if wl_nm < 420.0 {
        0.3 + 0.7 * (wl_nm - 380.0) / 40.0
    } else if wl_nm > 700.0 {
        0.3 + 0.7 * (780.0 - wl_nm) / 80.0
    } else {
        1.0
    };
    r = (r.max(0.0) * f).powf(0.8);
    g = (g.max(0.0) * f).powf(0.8);
    b = (b.max(0.0) * f).powf(0.8);
    (
        (r * 255.0).round() as u8,
        (g * 255.0).round() as u8,
        (b * 255.0).round() as u8,
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn bk7_at_550nm() {
        assert!((refractive_index("BK7", 550.0) - 1.5187).abs() < 0.005);
    }
    #[test]
    fn dispersion_normal() {
        assert!(refractive_index("BK7", 400.0) > refractive_index("BK7", 700.0));
    }
    #[test]
    fn rgb_green_at_550nm() {
        let (r, g, b) = wavelength_to_rgb(550.0);
        assert!(g > r && g > b);
    }
    #[test]
    fn rgb_red_at_700nm() {
        let (r, g, b) = wavelength_to_rgb(700.0);
        assert!(r > g && r > b);
    }
    #[test]
    fn rgb_blue_at_450nm() {
        let (r, g, b) = wavelength_to_rgb(450.0);
        assert!(b > r && b > g);
    }
    #[test]
    fn rgb_out_of_range_is_black() {
        assert_eq!(wavelength_to_rgb(900.0), (0, 0, 0));
    }
    #[test]
    fn chromatic_blue_more_than_red() {
        let d_b = prism_deviation_chromatic("BK7", 60f64.to_radians(), 450.0);
        let d_r = prism_deviation_chromatic("BK7", 60f64.to_radians(), 650.0);
        assert!(d_b > d_r);
    }
    #[test]
    fn unknown_material_returns_reasonable_index() {
        let n = refractive_index("Unknown", 550.0);
        assert!(n > 1.0 && n < 3.0);
    }
}
