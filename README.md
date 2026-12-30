# LuxLab

**Simulateur de physique interactif pour le navigateur — optique géométrique et ondulatoire, physique quantique, physique nucléaire, spectroscopie et électromagnétisme (FDTD), avec un moteur de calcul Rust compilé en WebAssembly.**

LuxLab est une application web éducative qui permet de construire des expériences de physique sur un banc optique virtuel (glisser-déposer de composants sur un canvas) et d'en observer le résultat en temps réel : tracé de rayons, franges d'interférence, spectres, niveaux d'énergie quantiques, propagation d'onde électromagnétique, etc. L'interface (React/TypeScript) pilote un moteur de calcul écrit en Rust et compilé en WebAssembly pour les simulations numériques, avec repli en JavaScript pur pour certains calculs légers. Le projet est conçu pour l'enseignement universitaire de la physique (travaux pratiques guidés, niveaux de difficulté, évaluation automatique) et distribué sous licence MIT.

## Stack

| Domaine | Technologie |
| --- | --- |
| Interface | React 19 + TypeScript |
| Outillage / dev server | Vite |
| Moteur physique | Rust → WebAssembly (`wasm-bindgen`, `wasm-pack`) |
| Rendu du banc optique | Pixi.js (canvas) |
| Graphes de résultats | Recharts + Canvas 2D |
| État applicatif | Zustand |
| Collaboration temps réel | Yjs + y-webrtc (P2P) |
| Export | jsPDF |
| Tests unitaires JS/TS | Vitest |
| Tests physiques Rust | `cargo test` |
| Tests end-to-end | Playwright |

## Fonctionnalités / modules physiques

Les modules ci-dessous correspondent aux fichiers réellement présents dans `packages/engine-rust/src/`, exposés au front via des fonctions `wasm_bindgen` (`run_simulation`, `compute_young`, `compute_decay`, `run_fdtd`, etc.) :

- **Optique géométrique** (`geo/`) — tracé de rayons à travers des composants (lentilles, dioptres, miroirs...), indice de réfraction dispersif par matériau, déviation chromatique dans un prisme, conversion longueur d'onde → couleur RVB visible.
- **Optique ondulatoire** (`wave/`) — fentes de Young (profil d'intensité `I(y) = sinc²(β)·cos²(δ)`, interfrange, ordres des maxima), réseau de diffraction, interféromètre de Michelson, polarisation (loi de Malus et matrices de Jones).
- **Physique nucléaire** (`nuclear/`) — décroissance radioactive (loi exponentielle `A(t) = A₀·e^(-λt)`, activité, période), atténuation des rayonnements gamma dans la matière (interpolation log-log sur données tabulées type NIST), dosimétrie d'une source ponctuelle (`D = Γ·E·A/d²`).
- **Physique quantique** (`quantum/`) — effet photoélectrique (relation d'Einstein `E_c = hf − W`), diffusion Compton, particule dans un puits de potentiel infini (équation de Schrödinger 1D : niveaux d'énergie et fonctions d'onde), corrélations quantiques et inégalités de Bell (paramètre CHSH, violation jusqu'à la borne de Tsirelson 2√2).
- **Spectroscopie** (`spectro/`) — spectres de raies atomiques par élément, spectre solaire (corps noir à 5778 K + raies d'absorption de Fraunhofer), identification d'un élément à partir d'une longueur d'onde mesurée.
- **Électromagnétisme** (`em/`) — propagation d'onde 2D par différences finies dans le domaine temporel (FDTD) avec couche absorbante PML (Perfectly Matched Layer) et obstacles diélectriques.

Autour de ce moteur, l'application ajoute :

- un **banc optique interactif** (glisser-déposer, rendu Pixi.js, mesures) ;
- une **architecture à plugins** (`LuxPlugin`) permettant d'ajouter composants, panneaux de résultats, gabarits d'expérience et TP guidés, packagés en `.luxpkg` (voir `examples/`) ;
- un **moteur de TP guidés** (parcours pas-à-pas avec validation des paramètres et évaluation finale) ;
- la **collaboration en temps réel** entre utilisateurs (Yjs / WebRTC) ;
- l'**export PDF** des résultats et la sauvegarde/chargement de sessions au format `.lux` ;
- une installation en **application web progressive** (PWA, manifest et icônes fournis).

## Structure du projet

```text
luxlab/
├── src/                        Application React/TypeScript (front-end principal)
│   ├── canvas/                   Rendu Pixi.js du banc optique, tracé de rayons, outils de mesure
│   ├── engine/                    Orchestration des calculs (bridge WASM / repli JS)
│   ├── plugins/@luxlab/           Modules physiques : geo-optics, wave-optics, nuclear, quantum, spectroscopy, em
│   ├── experience/                 Moteur des TP guidés (ExperienceEngine)
│   ├── panels/                     Panneaux de résultats, formules, graphes
│   ├── core/plugin-api/            API d'extension par plugins (LuxPlugin)
│   ├── store/                      État global (Zustand)
│   ├── collaboration/              Collaboration temps réel (Yjs / WebRTC)
│   └── wasm/                       Sortie du build wasm-pack (générée, non versionnée à la main)
├── packages/engine-rust/       Moteur physique Rust (crate `luxlab_engine`)
│   └── src/
│       ├── geo/                    Tracé de rayons, optique géométrique
│       ├── wave/                    Young, réseaux, Michelson, polarisation
│       ├── nuclear/                Décroissance, atténuation, dosimétrie
│       ├── quantum/                Photoélectrique, Compton, Schrödinger, Bell
│       ├── spectro/                Spectres atomiques, raies de Fraunhofer
│       └── em/                      FDTD 2D
├── examples/                   Plugins d'exemple (.luxpkg) et scripts de packaging/validation
├── apps/, archive/, deploy/, bin/   Applications additionnelles, archives, scripts de déploiement
└── public/                     Assets statiques et fichiers PWA (manifest, icônes)
```

## Installation et usage

### Prérequis

- Node.js ≥ 20
- Rust stable ≥ 1.75, avec [`wasm-pack`](https://rustwasm.github.io/wasm-pack/) (nécessaire uniquement pour recompiler le moteur physique)

### Mise en route

```bash
# Installer les dépendances JS
npm install

# Construire le moteur physique Rust → WebAssembly
npm run build:wasm

# Lancer le serveur de développement (http://localhost:5173)
npm run dev

# Build de production
npm run build
```

### Tests

```bash
npm run test:rust   # Tests physiques du moteur Rust (cargo test)
npm run test:js     # Tests unitaires JS/TS (Vitest)
npm run test:e2e     # Tests end-to-end (Playwright)
npm test             # test:js + test:rust
```

## Contribuer

Le guide de contribution (`CONTRIBUTING.md`) détaille l'architecture du flux de simulation, comment ajouter un composant optique ou un nouveau moteur physique, et les conventions de code et de tests du projet.

## Licence

MIT — voir [`LICENSE`](./LICENSE).
