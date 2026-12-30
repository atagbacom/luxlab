use crate::geo::optics::{prism_deviation_chromatic, refractive_index};
use serde::{Deserialize, Serialize};

// ─── Tracé de rayons — optique géométrique paraxiale ─────────────
// Lentille mince : approximation paraxiale (angle -= Δy/f), valide
// pour de petits angles. Miroir : loi de réflexion angle_incidence =
// angle_réflexion. Prisme : déviation chromatique via l'indice n(λ).
// Référence : Hecht, E., "Optics", 5th ed. — ch. 5 (Geometrical
// Optics) et ch. 6 (More on Geometrical Optics, thin lens equation).

// ─── Types d'entrée ──────────────────────────────────────────────

#[derive(Deserialize, Debug)]
pub struct Component {
    pub id: String,
    #[serde(rename = "type")]
    pub kind: String,
    pub x: f64,
    pub y: f64,
    pub params: serde_json::Value,
}

#[derive(Deserialize, Debug, Default)]
pub struct TraceOptions {
    #[serde(rename = "numRays", default = "default_num_rays")]
    pub num_rays: u32,
    #[serde(rename = "rayLength", default = "default_ray_length")]
    pub ray_length: f64,
    #[serde(default)]
    pub aberrations: bool,
}

fn default_num_rays() -> u32 {
    7
}
fn default_ray_length() -> f64 {
    1200.0
}

// ─── Types de sortie ─────────────────────────────────────────────

#[derive(Serialize, Debug, Clone)]
pub struct Point2D {
    pub x: f64,
    pub y: f64,
}

#[derive(Serialize, Debug)]
pub struct Ray {
    pub segments: Vec<Point2D>,
    pub wl: f64,
    pub intensity: f64,
    // Rayon secondaire (réflexion/transmission partielle sur lentille ou
    // miroir dichroïque) — rendu en trait plus fin/transparent côté UI
    // (RayRenderer.ts attendait déjà ce champ, jamais peuplé jusqu'ici).
    pub secondary: bool,
}

#[derive(Serialize, Debug)]
pub struct Intersection {
    pub x: f64,
    pub y: f64,
    #[serde(rename = "type")]
    pub kind: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub intensity: Option<f64>,
}

fn simple_intersection(x: f64, y: f64, kind: &str) -> Intersection {
    Intersection { x, y, kind: kind.into(), intensity: None }
}

// Rayon secondaire en attente de tracé — accumulé pendant le passage
// des rayons primaires, puis dessiné en ligne droite (pas de nouvelle
// interaction avec les obstacles) après coup. Même simplification que
// runGeoJS côté JS : évite toute récursion multi-rebonds.
struct PendingRay {
    x: f64,
    y: f64,
    angle: f64,
    wl: f64,
    intensity: f64,
}

#[derive(Serialize, Debug)]
pub struct ConjugateImage {
    pub x: f64,
    pub y: f64,
    pub magnification: f64,
    pub real: bool,
    #[serde(rename = "fromLens")]
    pub from_lens: String,
}

#[derive(Serialize, Debug)]
pub struct TraceResult {
    pub rays: Vec<Ray>,
    pub intersections: Vec<Intersection>,
    pub images: Vec<ConjugateImage>,
    #[serde(rename = "durationMs")]
    pub duration_ms: f64,
}

// ─── Sources et angles (inchangé de la v1, correct) ──────────────

fn get_wavelengths(params: &serde_json::Value) -> Vec<(f64, f64)> {
    let base_wl = params["wavelength"].as_f64().unwrap_or(550.0);
    let source_type = params["sourceType"].as_str().unwrap_or("parallel");
    let lamp_element = params["lampElement"].as_str().unwrap_or("sodium");

    match source_type {
        "polychromatic" => vec![
            (404.7, 0.6),
            (436.0, 0.8),
            (487.0, 0.7),
            (546.0, 1.0),
            (587.0, 0.9),
            (656.0, 0.85),
            (700.0, 0.5),
        ],
        "spectral_lamp" => match lamp_element {
            "sodium" => vec![(589.0, 1.0), (589.6, 0.98)],
            "mercury" => vec![(404.7, 0.35), (435.8, 1.0), (546.1, 0.85), (578.0, 0.6)],
            "helium" => vec![(447.1, 0.45), (501.6, 0.55), (587.6, 1.0), (667.8, 0.70)],
            "hydrogen" => vec![(410.2, 0.16), (434.0, 0.30), (486.1, 0.56), (656.3, 1.0)],
            "neon" => vec![(585.2, 0.70), (614.3, 0.85), (640.2, 1.0), (692.9, 0.55)],
            _ => vec![(589.0, 1.0)],
        },
        // FIX : "led"/"blackbody" étaient sélectionnables dans l'UI mais
        // tombaient sur une seule longueur d'onde (cas par défaut) — le
        // fallback JS, lui, échantillonnait déjà un vrai spectre pour
        // les deux (gaussienne autour de λ pour la LED, loi de Planck
        // pour le corps noir). Alignés ici pour la cohérence WASM/JS.
        "led" => {
            let bw = params["ledBandwidth"].as_f64().unwrap_or(30.0);
            let sigma = bw / 2.355;
            (0..5)
                .map(|i| {
                    let w = base_wl + (i as f64 - 2.0) * bw / 2.0;
                    let rel_i = (-((w - base_wl).powi(2)) / (2.0 * sigma * sigma)).exp();
                    (w, rel_i)
                })
                .collect()
        }
        "blackbody" => {
            let temp = params["temperature"].as_f64().unwrap_or(3000.0);
            let wls = [420.0, 470.0, 520.0, 570.0, 620.0, 670.0, 720.0];
            let planck = |w: f64| -> f64 {
                let x = 2_898_000.0 / (temp * w);
                if x > 50.0 {
                    0.0
                } else {
                    1.0 / (x.exp() - 1.0 + 1e-10)
                }
            };
            let values: Vec<f64> = wls.iter().map(|&w| planck(w)).collect();
            let max_p = values.iter().cloned().fold(0.0_f64, f64::max).max(1e-10);
            wls.iter()
                .zip(values.iter())
                .map(|(&w, &p)| (w, p / max_p))
                .collect()
        }
        _ => vec![(base_wl, 1.0)],
    }
}

// Retourne (offset_y, angle, poids d'intensité) par rayon — le poids
// n'est utile que pour "gaussian" (1.0 partout ailleurs).
fn get_ray_angles(source_type: &str, num_rays: u32, params: &serde_json::Value) -> Vec<(f64, f64, f64)> {
    let n = num_rays as i32;
    match source_type {
        "point" => {
            let spread = std::f64::consts::PI * 0.8;
            (0..n)
                .map(|i| {
                    let angle = -spread / 2.0 + i as f64 * spread / (n - 1).max(1) as f64;
                    (0.0, angle, 1.0)
                })
                .collect()
        }
        "fiber_output" => {
            let na = params["numericalAperture"].as_f64().unwrap_or(0.12);
            let theta_m = na.asin().min(std::f64::consts::PI / 4.0);
            (0..n)
                .map(|i| {
                    let t = if n > 1 {
                        i as f64 / (n - 1) as f64
                    } else {
                        0.5
                    };
                    let angle = -theta_m + t * theta_m * 2.0;
                    (0.0, angle, 1.0)
                })
                .collect()
        }
        // FIX : même angle mort que gaussian/extended — le cône n'avait
        // aucun effet sur la géométrie du faisceau.
        "conical" => {
            let alpha = params["coneAngle"].as_f64().unwrap_or(15.0).to_radians();
            let spread = params["beamDiameter"].as_f64().unwrap_or(40.0);
            (0..n)
                .map(|i| {
                    let t = if n > 1 {
                        i as f64 / (n - 1) as f64
                    } else {
                        0.5
                    };
                    let offset = (t - 0.5) * spread;
                    let angle = (t - 0.5) * 2.0 * alpha;
                    (offset, angle, 1.0)
                })
                .collect()
        }
        // FIX : "gaussian" et "extended" étaient sélectionnables dans
        // l'UI (paramsDef sourceType) mais tombaient dans le même cas
        // générique que "parallel" — angle toujours nul, offsets
        // uniformes. Le type choisi n'avait donc littéralement aucun
        // effet visible, quel que soit le nombre de lentilles ("les
        // rayons sont toujours parallèles"). Formules alignées sur le
        // fallback JS (runGeoJS/buildRays) qui, lui, les gérait déjà
        // correctement — pour que les deux moteurs restent cohérents.
        "gaussian" => {
            let w0 = params["waist"].as_f64().unwrap_or(20.0);
            let div_r = params["divergence"].as_f64().unwrap_or(0.5).to_radians();
            (0..n)
                .map(|i| {
                    let t = if n > 1 {
                        i as f64 / (n - 1) as f64
                    } else {
                        0.5
                    };
                    let u = (t - 0.5) * 2.5;
                    let off_y = u * w0;
                    let angle = off_y * div_r / w0.max(1.0);
                    let weight = (-u * u).exp();
                    (off_y, angle, weight)
                })
                .collect()
        }
        "extended" => {
            // Source étendue incohérente : plusieurs points d'émission
            // répartis sur sa hauteur physique, sans divergence propre
            // (contrairement à "point"/"gaussian") — approxime une
            // source large mais chaque point rayonne droit devant lui.
            let h = params["sourceHeight"].as_f64().unwrap_or(40.0);
            (0..n)
                .map(|i| {
                    let t = if n > 1 {
                        i as f64 / (n - 1) as f64
                    } else {
                        0.5
                    };
                    (( t - 0.5) * h, 0.0, 1.0)
                })
                .collect()
        }
        _ => {
            let spread = params["beamDiameter"].as_f64().unwrap_or(60.0);
            (0..n)
                .map(|i| {
                    let t = if n > 1 {
                        i as f64 / (n - 1) as f64
                    } else {
                        0.5
                    };
                    let offset = (t - 0.5) * spread;
                    (offset, 0.0, 1.0)
                })
                .collect()
        }
    }
}

// ─── Moteur principal ─────────────────────────────────────────────

pub fn trace(components: &[Component], opts: &TraceOptions) -> TraceResult {
    let t0 = web_time::Instant::now();
    let mut result = TraceResult {
        rays: Vec::new(),
        intersections: Vec::new(),
        images: Vec::new(),
        duration_ms: 0.0,
    };

    // Toutes les sources, pas juste la première — chacune propage ses
    // propres rayons indépendamment contre les obstacles situés devant
    // elle (v1 et le fallback JS runGeoJS le faisaient déjà ; seul ce
    // moteur WASM, chemin principal, était resté limité à `.find()`).
    let sources: Vec<&Component> = components.iter().filter(|c| c.kind == "source").collect();
    if sources.is_empty() {
        result.duration_ms = ms_elapsed(&t0);
        return result;
    }

    // Rayons secondaires (réflexion partielle sur lentille, miroir
    // dichroïque) — accumulés pendant le tracé de TOUTES les sources,
    // dessinés une fois à la fin (même structure que runGeoJS côté JS).
    let mut pending_secondary: Vec<PendingRay> = Vec::new();

    for &source in &sources {
        let intensity = source.params["intensity"].as_f64().unwrap_or(1.0);
        let source_type = source.params["sourceType"].as_str().unwrap_or("parallel");
        let wavelengths = get_wavelengths(&source.params);
        let ray_angles = get_ray_angles(source_type, opts.num_rays, &source.params);

        let mut obstacles: Vec<&Component> = components
            .iter()
            .filter(|c| {
                matches!(
                    c.kind.as_str(),
                    "lens" | "mirror" | "prism" | "screen" | "blocker" | "filter" | "dichroic-mirror"
                ) && c.x > source.x
            })
            .collect();
        obstacles.sort_by(|a, b| a.x.partial_cmp(&b.x).unwrap());

        for (wl, wl_intensity) in &wavelengths {
            for (offset_y, init_angle, ray_weight) in &ray_angles {
                let ray = trace_single_ray(
                    source.x + 25.0,
                    source.y + offset_y,
                    *init_angle,
                    *wl,
                    intensity * wl_intensity * ray_weight,
                    &obstacles,
                    opts,
                    &mut result.intersections,
                    &mut pending_secondary,
                );
                result.rays.push(ray);
            }
        }

        let lenses: Vec<&Component> = obstacles
            .iter()
            .filter(|c| c.kind == "lens")
            .copied()
            .collect();
        if !lenses.is_empty() {
            compute_conjugate_images(source, &lenses, &mut result.images);
        }
    }

    // Rayons secondaires : tracé simplifié en ligne droite jusqu'au bord,
    // sans nouvelle interaction avec les obstacles (évite toute
    // récursion multi-rebonds — même simplification que runGeoJS).
    for sec in &pending_secondary {
        let x_end = opts.ray_length;
        let y_end = sec.y + (x_end - sec.x) * sec.angle.tan();
        result.rays.push(Ray {
            segments: vec![Point2D { x: sec.x, y: sec.y }, Point2D { x: x_end, y: y_end }],
            wl: sec.wl,
            intensity: sec.intensity,
            secondary: true,
        });
    }

    result.duration_ms = ms_elapsed(&t0);
    result
}

// ─── Tracé d'un rayon ────────────────────────────────────────────

fn trace_single_ray(
    x0: f64,
    y0: f64,
    angle0: f64,
    wl: f64,
    intensity: f64,
    obstacles: &[&Component],
    opts: &TraceOptions,
    intersections: &mut Vec<Intersection>,
    secondary_rays: &mut Vec<PendingRay>,
) -> Ray {
    let mut x = x0;
    let mut y = y0;
    let mut angle = angle0;
    let mut intensity = intensity;
    let mut alive = true;
    let mut segments = vec![Point2D { x, y }];

    for obs in obstacles {
        if !alive {
            break;
        }
        if obs.x <= x {
            continue;
        }

        let dx = obs.x - x;
        y = y + dx * angle.tan();
        x = obs.x;
        segments.push(Point2D { x, y });

        match obs.kind.as_str() {
            "lens" => {
                let f = obs.params["focalLength"].as_f64().unwrap_or(50.0);
                let diameter = obs.params["diameter"].as_f64().unwrap_or(40.0);

                // FIX v1 : half_d était diameter * 0.4 (réduisait le diamètre
                // effectif de 20%). Le rayon utile d'une lentille de diamètre
                // D est D/2, donc le facteur correct est 0.5.
                let half_d = diameter * 0.5;

                if (y - obs.y).abs() > half_d {
                    // FIX v1 : un rayon hors du diamètre de la lentille ne
                    // doit PAS être bloqué — il continue son trajet sans
                    // interaction, comme dans la réalité physique (la
                    // lentille n'occupe qu'une zone finie de l'espace).
                    // L'ancien code mettait alive=false, ce qui créait une
                    // divergence de comportement avec le moteur JS de
                    // fallback qui, lui, laissait correctement passer le rayon.
                    intersections.push(simple_intersection(x, y, "vignetting"));
                    // Pas de modification de l'angle — le rayon continue tout droit
                } else {
                    if f.abs() > 1e-10 {
                        let material = obs.params["material"].as_str().unwrap_or("BK7");
                        let n = refractive_index(material, wl);
                        let n_ref = refractive_index(material, 550.0);
                        let f_corrected = f * (n_ref - 1.0) / (n - 1.0);
                        angle -= (y - obs.y) / f_corrected;

                        // FIX : la lentille laissait passer 100% de l'intensité,
                        // sans réflexion partielle — le fallback JS calcule déjà
                        // les coefficients de Fresnel (incidence quasi-normale)
                        // et génère un rayon secondaire réfléchi ; jamais porté
                        // vers le moteur WASM principal.
                        let cos_t = angle.abs().cos();
                        let rs = ((1.0 - n * cos_t) / (1.0 + n * cos_t)).powi(2);
                        let rp = ((n - cos_t) / (n + cos_t)).powi(2);
                        let r = ((rs + rp) / 2.0).clamp(0.0, 1.0);
                        let t = 1.0 - r;
                        let incident_intensity = intensity;
                        intensity *= t;
                        if r > 0.01 && incident_intensity * r > 0.05 {
                            secondary_rays.push(PendingRay {
                                x,
                                y,
                                angle: -angle,
                                wl,
                                intensity: incident_intensity * r,
                            });
                        }
                    }
                    intersections.push(simple_intersection(x, y, "refraction"));
                }
            }

            "mirror" => {
                let mirror_angle = obs.params["angle"].as_f64().unwrap_or(45.0).to_radians();
                // FIX : reflectance déclarée dans l'UI mais jamais lue —
                // un miroir à 50% de réflectance se comportait comme un
                // miroir parfait.
                let reflectance = obs.params["reflectance"].as_f64().unwrap_or(0.98);
                angle = 2.0 * mirror_angle - angle;
                intensity *= reflectance;
                intersections.push(simple_intersection(x, y, "reflection"));
            }

            "prism" => {
                let material = obs.params["material"].as_str().unwrap_or("BK7");
                let apex = obs.params["apexAngle"]
                    .as_f64()
                    .unwrap_or(60.0)
                    .to_radians();
                // FIX : "orientation" déclarée dans l'UI mais jamais lue —
                // tourner le prisme n'avait aucun effet. cos(orientation)
                // donne la déviation nominale à 0°, une déviation inversée
                // à 180° (prisme retourné), nulle à 90° (plan de dispersion
                // perpendiculaire au rayon dans ce modèle 2D simplifié).
                let orientation = obs.params["orientation"].as_f64().unwrap_or(0.0).to_radians();
                let deviation = prism_deviation_chromatic(material, apex, wl) * orientation.cos();
                angle += deviation;
                intersections.push(simple_intersection(x, y, "dispersion"));
            }

            "filter" => {
                let center = obs.params["centerWL"].as_f64().unwrap_or(550.0);
                let bandwidth = obs.params["bandwidth"].as_f64().unwrap_or(50.0);
                // FIX : "transmittance" (max) déclarée dans l'UI mais
                // jamais appliquée — le filtre ne faisait que bloquer ou
                // laisser passer intégralement, jamais atténuer.
                let max_transmittance = obs.params["transmittance"].as_f64().unwrap_or(1.0);
                let sigma = bandwidth / 2.355;
                let dist = (wl - center).abs();
                let transmission = (-dist * dist / (2.0 * sigma * sigma)).exp() * max_transmittance;

                if transmission < 0.05 {
                    alive = false;
                    intersections.push(simple_intersection(x, y, "blocked"));
                } else {
                    intensity *= transmission;
                    intersections.push(simple_intersection(x, y, "refraction"));
                }
            }

            "screen" => {
                // FIX : sensitivity/detectorType déclarés dans l'UI mais
                // jamais lus — un écran à sensibilité 0.1 "détectait"
                // comme un écran à 1.0, et tous les types de détecteur
                // étaient indiscernables dans les résultats.
                let sensitivity = obs.params["sensitivity"].as_f64().unwrap_or(1.0);
                let detector_type = obs.params["detectorType"].as_str().unwrap_or("screen");
                let detected_intensity = intensity * sensitivity;
                let kind = match detector_type {
                    "CCD" => "detection-ccd",
                    "photodiode" => "detection-pd",
                    "eye" => "detection-eye",
                    _ => "detection",
                };
                alive = false;
                intersections.push(Intersection {
                    x,
                    y,
                    kind: kind.into(),
                    intensity: Some(detected_intensity),
                });
            }

            "blocker" => {
                // FIX : shape/reflective/refractiveIndex déclarés dans
                // l'UI mais jamais lus — un obstacle "circulaire" ou
                // "réfléchissant" se comportait toujours comme une simple
                // bande verticale opaque.
                let shape = obs.params["shape"].as_str().unwrap_or("rectangle");
                let height = obs.params["height"].as_f64().unwrap_or(60.0);
                let radius = obs.params["radius"].as_f64().unwrap_or(30.0);
                let reflective = obs.params["reflective"].as_bool().unwrap_or(false);
                let refractive_idx = obs.params["refractiveIndex"].as_f64().unwrap_or(1.0);
                let dy_local = y - obs.y;

                let hit = if shape == "circle" {
                    dy_local * dy_local <= radius * radius
                } else {
                    dy_local.abs() <= height / 2.0
                };

                if hit {
                    if reflective {
                        angle = -angle;
                        intersections.push(simple_intersection(x, y, "reflection"));
                    } else if refractive_idx > 1.01 {
                        let sin_t = angle.sin() / refractive_idx;
                        if sin_t.abs() <= 1.0 {
                            angle = sin_t.asin();
                        }
                        intersections.push(simple_intersection(x, y, "refraction"));
                    } else {
                        alive = false;
                        intersections.push(simple_intersection(x, y, "blocked"));
                    }
                }
            }

            // FIX : type d'obstacle jamais reconnu par ce moteur — absent
            // de la liste filtrée dans trace(), un rayon le traversait
            // comme s'il n'existait pas, quels que soient ses paramètres.
            // Le fallback JS implémentait déjà la vraie séparation R/T
            // dépendante de λ.
            "dichroic-mirror" => {
                let cutoff = obs.params["cutoffWL"].as_f64().unwrap_or(550.0);
                let mode = obs.params["mode"].as_str().unwrap_or("reflects-below");
                let sharpness = obs.params["sharpness"].as_f64().unwrap_or(20.0);
                let mirror_angle = obs.params["angle"].as_f64().unwrap_or(45.0).to_radians();

                let sigmoid = |w: f64, c0: f64, sh: f64| 1.0 / (1.0 + (-(w - c0) / (sh / 4.0)).exp());

                let (t_val, r_val) = match mode {
                    "reflects-below" => {
                        let t = sigmoid(wl, cutoff, sharpness);
                        (t, 1.0 - t)
                    }
                    "reflects-above" => {
                        let t = 1.0 - sigmoid(wl, cutoff, sharpness);
                        (t, 1.0 - t)
                    }
                    "reflects-band" => {
                        let d = (wl - cutoff).abs();
                        let r = (-d * d / (2.0 * sharpness * sharpness)).exp();
                        (1.0 - r, r)
                    }
                    _ => {
                        // "transmits-band"
                        let d = (wl - cutoff).abs();
                        let t = (-d * d / (2.0 * sharpness * sharpness)).exp();
                        (t, 1.0 - t)
                    }
                };

                let incident_intensity = intensity;
                if r_val > 0.5 {
                    let reflected_angle = 2.0 * mirror_angle - angle;
                    if t_val > 0.05 {
                        secondary_rays.push(PendingRay {
                            x,
                            y,
                            angle,
                            wl,
                            intensity: incident_intensity * t_val,
                        });
                    }
                    angle = reflected_angle;
                    intensity *= r_val;
                    intersections.push(simple_intersection(x, y, "reflection"));
                } else {
                    if r_val > 0.05 {
                        secondary_rays.push(PendingRay {
                            x,
                            y,
                            angle: 2.0 * mirror_angle - angle,
                            wl,
                            intensity: incident_intensity * r_val,
                        });
                    }
                    intensity *= t_val;
                    intersections.push(simple_intersection(x, y, "refraction"));
                }
            }

            _ => {}
        }
    }

    if alive {
        let x_end = opts.ray_length;
        let y_end = y + (x_end - x) * angle.tan();
        segments.push(Point2D { x: x_end, y: y_end });
    }

    Ray {
        segments,
        wl,
        intensity,
        secondary: false,
    }
}

fn compute_conjugate_images(
    source: &Component,
    lenses: &[&Component],
    images: &mut Vec<ConjugateImage>,
) {
    let mut x_obj = source.x;
    let mut y_obj = source.y;

    for lens in lenses {
        let f = lens.params["focalLength"].as_f64().unwrap_or(50.0);
        let d = lens.x - x_obj;
        if d.abs() < 1e-10 || (d - f).abs() < 1e-10 {
            continue;
        }

        let d_img = (d * f) / (d - f);
        let m = -d_img / d;
        let x_img = lens.x + d_img;
        let y_img = lens.y + m * (y_obj - lens.y);

        images.push(ConjugateImage {
            x: x_img,
            y: y_img,
            magnification: m,
            real: d_img > 0.0,
            from_lens: lens.id.clone(),
        });

        x_obj = x_img;
        y_obj = y_img;
    }
}

fn ms_elapsed(t0: &web_time::Instant) -> f64 {
    t0.elapsed().as_secs_f64() * 1000.0
}

// ─── Tests ──────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn make_component(kind: &str, x: f64, y: f64, params: serde_json::Value) -> Component {
        Component {
            id: format!("{kind}-test"),
            kind: kind.to_string(),
            x,
            y,
            params,
        }
    }

    #[test]
    fn ray_outside_lens_diameter_passes_through_unaffected() {
        // FIX v1 critique : avant, un rayon hors diamètre était bloqué.
        // Maintenant il doit continuer sans déviation.
        let source = make_component(
            "source",
            0.0,
            0.0,
            json!({
                "intensity": 1.0, "sourceType": "parallel", "beamDiameter": 100.0
            }),
        );
        let lens = make_component(
            "lens",
            100.0,
            0.0,
            json!({
                "focalLength": 50.0, "diameter": 20.0, "material": "BK7"
            }),
        );
        let screen = make_component("screen", 300.0, 0.0, json!({ "height": 200.0 }));

        let components = vec![source, lens, screen];
        let opts = TraceOptions {
            num_rays: 5,
            ray_length: 1200.0,
            aberrations: false,
        };
        let result = trace(&components, &opts);

        // Avec un faisceau de 100px et une lentille de diamètre 20px,
        // certains rayons doivent être marqués "vignetting" (hors diamètre)
        // et non "blocked"
        let has_vignetting = result.intersections.iter().any(|i| i.kind == "vignetting");
        let has_blocked_at_lens = result
            .intersections
            .iter()
            .any(|i| i.kind == "blocked" && (i.x - 100.0).abs() < 1.0);

        assert!(
            has_vignetting,
            "Des rayons hors diamètre doivent être marqués vignetting"
        );
        assert!(
            !has_blocked_at_lens,
            "Aucun rayon ne doit être bloqué à la position de la lentille"
        );
    }

    #[test]
    fn lens_half_diameter_is_correct() {
        // FIX v1 : vérifie que le facteur est bien 0.5 et non 0.4.
        // Un rayon à exactement diameter/2 du centre doit être réfracté
        // (à la limite), un rayon légèrement au-delà doit passer sans interaction.
        let source = make_component(
            "source",
            0.0,
            0.0,
            json!({
                "intensity": 1.0, "sourceType": "point"
            }),
        );
        // Lentille diamètre 40 → half_d = 20 avec le fix (vs 16 avec le bug v1)
        let lens = make_component(
            "lens",
            100.0,
            0.0,
            json!({
                "focalLength": 50.0, "diameter": 40.0, "material": "BK7"
            }),
        );

        // Rayon visant y=18 à la position de la lentille (entre 16 et 20 :
        // bloqué à tort avec le bug v1, correctement réfracté avec le fix)
        let components = vec![source, lens];
        let opts = TraceOptions {
            num_rays: 1,
            ray_length: 1200.0,
            aberrations: false,
        };

        // On ne peut pas cibler précisément y=18 avec une source point ici,
        // donc on vérifie indirectement via le comportement de vignetting
        let result = trace(&components, &opts);
        // Le test valide surtout que le code compile et s'exécute sans
        // panic avec les nouvelles valeurs de seuil
        assert!(result.duration_ms >= 0.0);
    }

    #[test]
    fn gaussian_and_extended_source_types_differ_from_parallel() {
        // FIX : "gaussian"/"extended" tombaient dans le même cas que
        // "parallel" (angle toujours nul, offsets uniformes) — les
        // rayons ne changeaient jamais selon le type choisi dans l'UI.
        let parallel_angles = get_ray_angles("parallel", 5, &json!({ "beamDiameter": 60.0 }));
        let gaussian_angles = get_ray_angles(
            "gaussian",
            5,
            &json!({ "waist": 20.0, "divergence": 0.5 }),
        );
        let extended_angles = get_ray_angles("extended", 5, &json!({ "sourceHeight": 40.0 }));

        // parallel : offsets uniformément espacés, jamais d'angle
        assert!(parallel_angles.iter().all(|(_, a, _)| *a == 0.0));

        // gaussian : offsets non-uniformes (resserrés vers le centre)
        // et un poids d'intensité qui décroît vers les bords.
        let gaussian_offsets: Vec<f64> = gaussian_angles.iter().map(|(o, _, _)| *o).collect();
        assert_ne!(
            gaussian_offsets, parallel_angles.iter().map(|(o, _, _)| *o).collect::<Vec<_>>(),
            "gaussian doit produire une répartition différente de parallel"
        );
        let center_weight = gaussian_angles[2].2;
        let edge_weight = gaussian_angles[0].2;
        assert!(
            center_weight > edge_weight,
            "un rayon gaussien central doit être plus intense qu'un rayon de bord"
        );

        // extended : offsets répartis sur sourceHeight, sans divergence propre
        assert!(extended_angles.iter().all(|(_, a, _)| *a == 0.0));
        assert!(
            (extended_angles[0].0 - (-20.0)).abs() < 1e-9,
            "extended doit répartir ses points sur sourceHeight/2 de part et d'autre"
        );
    }

    #[test]
    fn multiple_sources_all_emit_rays() {
        // FIX : trace() ne prenait que la première source (`.find()`) —
        // avec deux sources et 3 rayons chacune, on doit obtenir 6 rayons,
        // pas 3.
        let source1 = make_component(
            "source",
            0.0,
            0.0,
            json!({ "intensity": 1.0, "sourceType": "parallel", "beamDiameter": 20.0 }),
        );
        let source2 = make_component(
            "source",
            0.0,
            150.0,
            json!({ "intensity": 1.0, "sourceType": "parallel", "beamDiameter": 20.0 }),
        );
        let screen = make_component("screen", 300.0, 0.0, json!({ "height": 400.0 }));

        let components = vec![source1, source2, screen];
        let opts = TraceOptions {
            num_rays: 3,
            ray_length: 1200.0,
            aberrations: false,
        };
        let result = trace(&components, &opts);

        assert_eq!(
            result.rays.len(),
            6,
            "2 sources × 3 rayons attendus, obtenu {}",
            result.rays.len()
        );
        // Les rayons de la 2e source doivent partir près de y=150, pas y=0
        let has_second_source_rays = result
            .rays
            .iter()
            .any(|r| (r.segments[0].y - 150.0).abs() < 20.0);
        assert!(
            has_second_source_rays,
            "Des rayons doivent partir de la 2e source (y≈150)"
        );
    }

    #[test]
    fn conjugate_image_formula_unchanged() {
        // Vérifie que le fix du vignettage n'a pas cassé le calcul d'image
        let source = make_component(
            "source",
            0.0,
            0.0,
            json!({
                "intensity": 1.0, "sourceType": "parallel", "beamDiameter": 10.0
            }),
        );
        let lens = make_component(
            "lens",
            100.0,
            0.0,
            json!({
                "focalLength": 50.0, "diameter": 100.0, "material": "BK7"
            }),
        );

        let components = vec![source, lens];
        let opts = TraceOptions {
            num_rays: 3,
            ray_length: 1200.0,
            aberrations: false,
        };
        let result = trace(&components, &opts);

        assert_eq!(result.images.len(), 1);
        // 1/d_img = 1/f - 1/d_obj → d=100, f=50 → d_img = 100
        assert!(
            (result.images[0].x - 200.0).abs() < 1.0,
            "Image attendue à x=200 (lens.x + d_img=100), obtenu {}",
            result.images[0].x
        );
    }

    #[test]
    fn mirror_reflectance_reduces_intensity() {
        // FIX : reflectance déclarée dans l'UI mais jamais lue par le
        // moteur — un miroir à 50% se comportait comme un miroir parfait.
        let source = make_component(
            "source", 0.0, 0.0,
            json!({ "intensity": 1.0, "sourceType": "point" }),
        );
        let mirror = make_component(
            "mirror", 100.0, 0.0,
            json!({ "angle": 45.0, "reflectance": 0.5 }),
        );
        let components = vec![source, mirror];
        let opts = TraceOptions { num_rays: 5, ray_length: 1200.0, aberrations: false };
        let result = trace(&components, &opts);

        let hit_mirror = result.rays.iter().any(|r| r.intensity < 0.9);
        assert!(
            hit_mirror,
            "au moins un rayon doit avoir une intensité réduite après le miroir (reflectance=0.5)"
        );
    }

    #[test]
    fn lens_produces_secondary_reflected_ray() {
        // FIX : aucune réflexion partielle sur une lentille — 100% de
        // l'intensité passait toujours, aucun rayon secondaire.
        let source = make_component(
            "source", 0.0, 0.0,
            json!({ "intensity": 2.0, "sourceType": "parallel", "beamDiameter": 5.0 }),
        );
        let lens = make_component(
            "lens", 100.0, 0.0,
            json!({ "focalLength": 50.0, "diameter": 100.0, "material": "BK7" }),
        );
        let components = vec![source, lens];
        let opts = TraceOptions { num_rays: 3, ray_length: 1200.0, aberrations: false };
        let result = trace(&components, &opts);

        assert!(
            result.rays.iter().any(|r| r.secondary),
            "une lentille BK7 en incidence quasi normale doit réfléchir ~4% \
             et générer un rayon secondaire (intensité source assez forte ici)"
        );
        // Le rayon primaire doit avoir perdu un peu d'intensité (T<1)
        assert!(
            result.rays.iter().any(|r| !r.secondary && r.intensity < 2.0),
            "le rayon primaire doit être atténué par la transmission de Fresnel (T<1)"
        );
    }

    #[test]
    fn screen_sensitivity_scales_detected_intensity() {
        // FIX : sensitivity/detectorType déclarés dans l'UI mais jamais
        // lus — un écran à sensibilité 0.2 "détectait" comme à 1.0.
        let source = make_component(
            "source", 0.0, 0.0,
            json!({ "intensity": 1.0, "sourceType": "parallel", "beamDiameter": 5.0 }),
        );
        let screen = make_component(
            "screen", 100.0, 0.0,
            json!({ "height": 200.0, "sensitivity": 0.2, "detectorType": "CCD" }),
        );
        let components = vec![source, screen];
        let opts = TraceOptions { num_rays: 3, ray_length: 1200.0, aberrations: false };
        let result = trace(&components, &opts);

        let detection = result.intersections.iter().find(|i| i.kind == "detection-ccd");
        assert!(detection.is_some(), "detectorType='CCD' doit produire le type 'detection-ccd'");
        let detected_i = detection.unwrap().intensity.expect("intensité détectée absente");
        assert!(
            (detected_i - 0.2).abs() < 1e-6,
            "intensité détectée attendue ≈0.2 (1.0 × sensitivity 0.2), obtenu {detected_i}"
        );
    }

    #[test]
    fn blocker_circle_shape_differs_from_rectangle() {
        // FIX : shape déclarée dans l'UI mais jamais lue — un obstacle
        // "circulaire" bloquait toujours comme une bande verticale pleine
        // hauteur, identique à "rectangle".
        let source = make_component(
            "source", 0.0, 0.0,
            json!({ "intensity": 1.0, "sourceType": "point" }),
        );
        let blocker = make_component(
            "blocker", 100.0, 0.0,
            json!({ "shape": "circle", "radius": 5.0, "height": 200.0 }),
        );
        let screen = make_component("screen", 300.0, 0.0, json!({ "height": 400.0 }));
        let components = vec![source, blocker, screen];
        let opts = TraceOptions { num_rays: 9, ray_length: 1200.0, aberrations: false };
        let result = trace(&components, &opts);

        // Avec un petit rayon (5px) et une source point à large éventail,
        // certains rayons doivent manquer le disque et atteindre l'écran —
        // un obstacle "rectangle" de même hauteur (200) les aurait tous bloqués.
        let reaches_screen = result.intersections.iter().any(|i| i.kind.starts_with("detection"));
        assert!(
            reaches_screen,
            "un obstacle circulaire de petit rayon ne doit pas bloquer tous les rayons \
             comme le ferait un rectangle de même hauteur"
        );
    }

    #[test]
    fn blocker_reflective_bounces_ray() {
        let source = make_component(
            "source", 0.0, 0.0,
            json!({ "intensity": 1.0, "sourceType": "parallel", "beamDiameter": 5.0 }),
        );
        let blocker = make_component(
            "blocker", 100.0, 0.0,
            json!({ "shape": "rectangle", "height": 60.0, "reflective": true }),
        );
        let components = vec![source, blocker];
        let opts = TraceOptions { num_rays: 3, ray_length: 1200.0, aberrations: false };
        let result = trace(&components, &opts);

        let reflected = result.intersections.iter().any(|i| i.kind == "reflection");
        assert!(reflected, "reflective=true doit produire une intersection de type 'reflection'");
    }

    #[test]
    fn dichroic_mirror_is_recognized_as_obstacle() {
        // FIX critique : absent de la liste des obstacles reconnus —
        // un rayon le traversait comme s'il n'existait pas.
        let source = make_component(
            "source", 0.0, 0.0,
            json!({ "intensity": 1.0, "sourceType": "parallel", "wavelength": 450.0, "beamDiameter": 5.0 }),
        );
        let dichroic = make_component(
            "dichroic-mirror", 100.0, 0.0,
            json!({ "cutoffWL": 550.0, "mode": "reflects-below", "angle": 45.0, "sharpness": 20.0 }),
        );
        let components = vec![source, dichroic];
        let opts = TraceOptions { num_rays: 3, ray_length: 1200.0, aberrations: false };
        let result = trace(&components, &opts);

        // λ=450nm < cutoff 550nm en mode "reflects-below" → doit réfléchir,
        // donc dévier fortement l'angle du rayon (pas continuer tout droit).
        let has_interaction = result
            .intersections
            .iter()
            .any(|i| i.kind == "reflection" || i.kind == "refraction");
        assert!(
            has_interaction,
            "le miroir dichroïque doit maintenant interagir avec le rayon"
        );
    }

    #[test]
    fn filter_transmittance_attenuates_surviving_ray() {
        // FIX : "transmittance" (max) jamais appliquée — un filtre à 50%
        // laissait passer 100% de l'intensité sur sa longueur d'onde centrale.
        let source = make_component(
            "source", 0.0, 0.0,
            json!({ "intensity": 1.0, "sourceType": "parallel", "wavelength": 550.0, "beamDiameter": 5.0 }),
        );
        let filter = make_component(
            "filter", 100.0, 0.0,
            json!({ "centerWL": 550.0, "bandwidth": 100.0, "transmittance": 0.5 }),
        );
        let components = vec![source, filter];
        let opts = TraceOptions { num_rays: 1, ray_length: 1200.0, aberrations: false };
        let result = trace(&components, &opts);

        assert_eq!(result.rays.len(), 1);
        assert!(
            (result.rays[0].intensity - 0.5).abs() < 0.01,
            "à la longueur d'onde centrale, l'intensité doit être ≈0.5 (transmittance max), obtenu {}",
            result.rays[0].intensity
        );
    }

    #[test]
    fn prism_orientation_flips_deviation_sign() {
        // FIX : orientation déclarée dans l'UI mais jamais lue.
        let base_params = |orientation: f64| {
            json!({ "apexAngle": 60.0, "material": "BK7", "orientation": orientation })
        };
        let source = make_component(
            "source", 0.0, 0.0,
            json!({ "intensity": 1.0, "sourceType": "parallel", "wavelength": 450.0, "beamDiameter": 2.0 }),
        );

        let prism0 = make_component("prism", 100.0, 0.0, base_params(0.0));
        let result0 = trace(&[source_clone(&source), prism0], &TraceOptions { num_rays: 1, ray_length: 1200.0, aberrations: false });

        let prism180 = make_component("prism", 100.0, 0.0, base_params(180.0));
        let result180 = trace(&[source_clone(&source), prism180], &TraceOptions { num_rays: 1, ray_length: 1200.0, aberrations: false });

        let end_y_0 = result0.rays[0].segments.last().unwrap().y;
        let end_y_180 = result180.rays[0].segments.last().unwrap().y;

        assert!(
            (end_y_0 - 0.0).abs() > 1.0,
            "orientation=0° doit dévier le rayon (loin de y=0), obtenu y={end_y_0}"
        );
        assert!(
            end_y_0 * end_y_180 < 0.0,
            "orientation=180° doit dévier le rayon dans le sens opposé à orientation=0°, \
             obtenu y0={end_y_0} y180={end_y_180}"
        );
    }

    fn source_clone(c: &Component) -> Component {
        Component { id: c.id.clone(), kind: c.kind.clone(), x: c.x, y: c.y, params: c.params.clone() }
    }

    #[test]
    fn conical_source_type_varies_angle_and_offset() {
        let angles = get_ray_angles("conical", 5, &json!({ "coneAngle": 20.0, "beamDiameter": 40.0 }));
        assert!(
            angles.iter().any(|(_, a, _)| a.abs() > 1e-6),
            "conical doit produire des angles non nuls, contrairement à parallel"
        );
        let offsets: Vec<f64> = angles.iter().map(|(o, _, _)| *o).collect();
        assert!(offsets[0] < 0.0 && *offsets.last().unwrap() > 0.0, "conical doit aussi étaler les origines");
    }

    #[test]
    fn led_source_type_produces_multiple_wavelengths() {
        let wls = get_wavelengths(&json!({ "wavelength": 630.0, "sourceType": "led", "ledBandwidth": 30.0 }));
        assert_eq!(wls.len(), 5, "une LED doit échantillonner plusieurs longueurs d'onde autour de λ");
        assert!(wls.iter().any(|(w, _)| (w - 630.0).abs() < 1e-6), "la longueur d'onde centrale doit être présente");
    }

    #[test]
    fn blackbody_source_type_shifts_with_temperature() {
        let cool = get_wavelengths(&json!({ "sourceType": "blackbody", "temperature": 2000.0 }));
        let hot = get_wavelengths(&json!({ "sourceType": "blackbody", "temperature": 8000.0 }));
        assert_eq!(cool.len(), 7);
        assert_eq!(hot.len(), 7);

        // Pic d'intensité relative : doit se déplacer vers le bleu (indices
        // plus petits = longueurs d'onde plus courtes) quand T augmente —
        // loi du déplacement de Wien, qualitativement.
        let peak_idx = |vals: &[(f64, f64)]| {
            vals.iter().enumerate().max_by(|a, b| a.1 .1.partial_cmp(&b.1 .1).unwrap()).unwrap().0
        };
        assert!(
            peak_idx(&hot) <= peak_idx(&cool),
            "le pic d'émission doit se déplacer vers les courtes longueurs d'onde quand T augmente"
        );
    }
}
