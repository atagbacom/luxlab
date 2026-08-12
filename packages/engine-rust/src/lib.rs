use wasm_bindgen::prelude::*;

// ─── Déclaration des modules ──────────────────────────────────────
pub mod geo {
    pub mod optics;
    pub mod raytracer;
}
pub mod wave {
    pub mod interference;
    pub mod michelson;
    pub mod polarization;
}
pub mod nuclear {
    pub mod attenuation;
    pub mod decay;
    pub mod dosimetry;
}
pub mod quantum {
    pub mod bell;
    pub mod photoelectric;
    pub mod schrodinger;
}
pub mod spectro {
    pub mod atomic;
    pub mod fraunhofer;
}
pub mod em {
    pub mod fdtd;
}

// ─── Pas de `use` sur les fonctions internes ─────────────────────
// wasm-bindgen confond les imports et les fonctions exportées quand
// leurs noms sont identiques → on appelle tout par chemin complet.

// ─── Init ─────────────────────────────────────────────────────────

#[wasm_bindgen(start)]
pub fn init() {
    #[cfg(feature = "console_error_panic_hook")]
    console_error_panic_hook::set_once();
}

#[wasm_bindgen]
pub fn engine_version() -> String {
    "0.4.0".to_string()
}

// ─── Helpers (privés, pas exposés via wasm_bindgen) ───────────────

fn parse_run<P, R>(input: &str, f: impl Fn(&P) -> R) -> String
where
    P: serde::de::DeserializeOwned,
    R: serde::Serialize,
{
    match serde_json::from_str::<P>(input) {
        Ok(p) => serde_json::to_string(&f(&p)).unwrap_or_else(|e| err(e.to_string())),
        Err(e) => err(format!("PARSE: {e}")),
    }
}

fn err(msg: String) -> String {
    format!("{{\"error\":\"{}\"}}", msg.replace('"', "'"))
}

// ─── Géo-optique ──────────────────────────────────────────────────

#[wasm_bindgen]
pub fn run_simulation(input: &str) -> String {
    use geo::raytracer::{trace, TraceOptions};

    #[derive(serde::Deserialize)]
    struct Input {
        components: Vec<geo::raytracer::Component>,
        #[serde(default)]
        options: TraceOptions,
    }
    match serde_json::from_str::<Input>(input) {
        Ok(i) => serde_json::to_string(&trace(&i.components, &i.options))
            .unwrap_or_else(|e| err(e.to_string())),
        Err(e) => err(format!("PARSE: {e}")),
    }
}

// ─── Ondulatoire ──────────────────────────────────────────────────

#[wasm_bindgen]
pub fn compute_young(input: &str) -> String {
    parse_run(input, |p: &wave::interference::YoungParams| {
        wave::interference::compute_young(p)
    })
}

#[wasm_bindgen]
pub fn compute_grating(input: &str) -> String {
    parse_run(input, |p: &wave::interference::GratingParams| {
        wave::interference::compute_grating(p)
    })
}

#[wasm_bindgen]
pub fn compute_malus(input: &str) -> String {
    parse_run(input, |p: &wave::polarization::MalusParams| {
        wave::polarization::compute_malus(p)
    })
}

#[wasm_bindgen]
pub fn compute_polarization_train(input: &str) -> String {
    parse_run(input, |p: &wave::polarization::PolarizationTrainParams| {
        wave::polarization::compute_polarization_train(p)
    })
}

#[wasm_bindgen]
pub fn compute_michelson(input: &str) -> String {
    parse_run(input, |p: &wave::michelson::MichelsonParams| {
        wave::michelson::compute_michelson(p)
    })
}

// ─── Nucléaire ────────────────────────────────────────────────────

#[wasm_bindgen]
pub fn compute_decay(input: &str) -> String {
    parse_run(input, |p: &nuclear::decay::DecayParams| {
        nuclear::decay::compute_decay(p)
    })
}

#[wasm_bindgen]
pub fn compute_attenuation(input: &str) -> String {
    parse_run(input, |p: &nuclear::attenuation::AttenuationParams| {
        nuclear::attenuation::compute_attenuation(p)
    })
}

#[wasm_bindgen]
pub fn compute_dose(input: &str) -> String {
    parse_run(input, |p: &nuclear::dosimetry::DoseParams| {
        nuclear::dosimetry::compute_dose(p)
    })
}

#[wasm_bindgen]
pub fn compute_compton(energy_kev: f64, steps: usize) -> String {
    let r = quantum::photoelectric::compton_cross_section(energy_kev, steps);
    serde_json::to_string(&r).unwrap_or_else(|e| err(e.to_string()))
}

// ─── Quantique ────────────────────────────────────────────────────

#[wasm_bindgen]
pub fn compute_bell(input: &str) -> String {
    parse_run(input, |p: &quantum::bell::BellParams| {
        quantum::bell::compute_bell(p)
    })
}

#[wasm_bindgen]
pub fn compute_photoelectric(input: &str) -> String {
    parse_run(input, |p: &quantum::photoelectric::PhotoelectricParams| {
        quantum::photoelectric::compute_photoelectric(p)
    })
}

#[wasm_bindgen]
pub fn compute_schrodinger(input: &str) -> String {
    parse_run(input, |p: &quantum::schrodinger::SchrodingerParams| {
        quantum::schrodinger::compute_schrodinger(p)
    })
}

// ─── Spectroscopie ────────────────────────────────────────────────

#[wasm_bindgen]
pub fn compute_atomic_spectrum(input: &str) -> String {
    parse_run(input, |p: &spectro::atomic::AtomicSpectrumParams| {
        spectro::atomic::compute_atomic_spectrum(p)
    })
}

#[wasm_bindgen]
pub fn compute_solar_spectrum(steps: usize) -> String {
    let r = spectro::fraunhofer::compute_solar_spectrum(steps);
    serde_json::to_string(&r).unwrap_or_else(|e| err(e.to_string()))
}

#[wasm_bindgen]
pub fn get_fraunhofer_lines() -> String {
    let r = spectro::fraunhofer::get_fraunhofer_lines();
    serde_json::to_string(&r).unwrap_or_else(|e| err(e.to_string()))
}

#[wasm_bindgen]
pub fn identify_element(input: &str) -> String {
    #[derive(serde::Deserialize)]
    struct I {
        wavelength_nm: f64,
        tolerance_nm: f64,
    }
    match serde_json::from_str::<I>(input) {
        Ok(i) => {
            let r = spectro::fraunhofer::identify_by_wavelength(i.wavelength_nm, i.tolerance_nm);
            serde_json::to_string(&r).unwrap_or_else(|e| err(e.to_string()))
        }
        Err(e) => err(format!("PARSE: {e}")),
    }
}

#[wasm_bindgen]
pub fn get_atomic_lines(element: &str) -> String {
    let r = spectro::atomic::get_lines_for_element(element);
    serde_json::to_string(&r).unwrap_or_else(|e| err(e.to_string()))
}

// ─── EM / FDTD ────────────────────────────────────────────────────

#[wasm_bindgen]
pub fn run_fdtd(input: &str) -> String {
    parse_run(input, |p: &em::fdtd::FDTDParams| em::fdtd::run_fdtd(p))
}

// ─── Utilitaires ──────────────────────────────────────────────────

#[wasm_bindgen]
pub fn wavelength_to_color(wl: f64) -> String {
    let (r, g, b) = geo::optics::wavelength_to_rgb(wl);
    format!("{{\"r\":{r},\"g\":{g},\"b\":{b},\"css\":\"rgb({r},{g},{b})\"}}")
}

#[wasm_bindgen]
pub fn photon_energy_ev(wl_nm: f64) -> f64 {
    1240.0 / wl_nm
}

#[wasm_bindgen]
pub fn get_refractive_index(material: &str, wl_nm: f64) -> f64 {
    geo::optics::refractive_index(material, wl_nm)
}
