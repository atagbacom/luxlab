# <img src="public/icon.svg" width="36" alt=""> LuxLab

**Des travaux pratiques d'optique à faire sur un téléphone, avec des mesures, un graphe et un compte rendu.**

LuxLab est un simulateur libre d'optique pour le lycée et la licence. L'élève place une source, une lentille ou des fentes sur un banc virtuel, mesure, trace sa droite et rend un compte rendu en PDF. L'enseignant voit qui a terminé et à quelle étape les autres sont arrêtés.

## Vingt TP et vingt montages

| Thème | TP |
| --- | --- |
| Lentilles et vision | lentille convergente, grandissement, loupe, lentille divergente, lentilles accolées, œil myope, lunette astronomique |
| Interférences et diffraction | fentes de Young (distance, écart des fentes, couleur du laser), diffraction par une fente, épaisseur d'un cheveu, réseau |
| Polarisation | loi de Malus, troisième polariseur |
| Couleurs et spectres | indice d'un prisme, dispersion du verre, température d'une étoile, effet photoélectrique, spectre de l'hydrogène |

Chaque TP suit les mêmes étapes : observer, prédire, mesurer, exploiter, conclure. Pendant un TP, LuxLab n'affiche pas l'interfrange : l'élève la mesure avec deux curseurs.

Le bouton **TP** ouvre la liste, avec une recherche et un filtre par thème. Le bouton **Montages** propose aussi vingt montages d'optique prêts à l'emploi : loupe, vidéoprojecteur, appareil photo, œil corrigé, etc.

## Créer ses propres TP

Le bouton **Atelier** permet d'écrire un TP ou un montage sans programmer, à partir d'un modèle ou du banc affiché. Avant d'enregistrer un TP, LuxLab compare la loi attendue à ses propres mesures : un TP infaisable est refusé.

Un document reste sur l'appareil. On peut l'exporter dans un fichier, ou le déposer au **catalogue de l'école** : les élèves reliés au serveur de classe l'y trouvent alors. Déposer demande la clé de l'école, affichée au démarrage de `npm run classe`.

Le format et les adresses du serveur sont décrits dans [`docs/FORMAT_TP.md`](./docs/FORMAT_TP.md).

## En classe

Sur l'ordinateur de l'enseignant :

```bash
npm install
npm run classe
```

La commande affiche l'adresse à ouvrir sur les postes de la salle informatique ou sur les téléphones, reliés au même réseau. Là où le téléphone est interdit à l'école, l'élève peut faire le TP chez lui et rendre son code de résultat. Internet n'est pas nécessaire une fois l'installation faite.

1. L'enseignant ouvre **Classe → Enseignant**, crée sa classe et donne le code de 5 lettres.
2. Les élèves ouvrent **Classe → Élève** et entrent leur prénom et le code.
3. Le tableau montre l'avancement de chacun et s'exporte en CSV.
4. **Classe → À plusieurs** permet de manipuler le même montage à plusieurs.

**Sans ordinateur en classe**, l'élève fait son TP seul, copie son code de résultat à la fin et l'envoie par messagerie. L'enseignant colle les codes reçus dans **Classe → Enseignant**.

À savoir :

- Le suivi (prénoms et avancement) reste sur l'ordinateur de l'enseignant, dans `classes.local.json`, un mois au plus. Les réponses des élèves ne sont pas envoyées.
- Les TP déposés à l'école et la clé sont gardés dans `catalogue.local.json`, à côté.
- Un code de résultat n'est pas une preuve : un élève habile peut en fabriquer un. Il sert au suivi, pas à la notation.
- Certains réseaux Wi-Fi empêchent les appareils de se parler. Dans ce cas, un partage de connexion fonctionne en général mieux.

## Sans connexion

Ouvert une première fois depuis un site en HTTPS, LuxLab se garde dans le navigateur et se rouvre sans réseau. Cela ne vaut pas pour l'adresse locale donnée par `npm run classe` (en HTTP) : là, l'ordinateur de l'enseignant doit rester allumé pour rouvrir la page.

## Limites du modèle

- 1 pixel du banc vaut 1 mm.
- Les franges sont calculées sur un seul axe, en lumière cohérente et pour de petits angles (environ 15°).
- Les tests comparent les montages d'optique à la formule du cours, avec un écart maximal de 2 %.
- La physique nucléaire, la physique quantique et l'électromagnétisme sont des modules expérimentaux, visibles au niveau « Recherche » seulement.

## Stack

| Domaine | Technologie |
| --- | --- |
| Interface | React 19 + TypeScript |
| Outillage / dev server | Vite |
| Moteur physique | Rust → WebAssembly (`wasm-bindgen`, `wasm-pack`) |
| Rendu du banc optique | Pixi.js (canvas) |
| Graphes de résultats | Recharts + Canvas 2D |
| État applicatif | Zustand |
| Banc partagé | Yjs + y-webrtc, serveur de classe Node (`bin/classe.js`) |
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
- une **architecture à plugins** (`LuxPlugin`) permettant d'ajouter composants, panneaux de résultats, gabarits d'expérience et TP guidés, packagés en `.luxpkg` (voir `examples/`) ; ces extensions contiennent du code et ne s'installent pas encore depuis l'application ;
- un **moteur de TP guidés** (prédiction, tableau de mesures, graphe, compte rendu) ;
- le **suivi de classe** et le **banc partagé** (Yjs / WebRTC) ;
- l'**export PDF** des résultats et un **format de fichier unique**, `.lux`, pour un banc, un TP, un montage, une collection ou la sauvegarde de tous ses documents (voir `docs/FORMAT_TP.md`) ;
- une **application installable** qui s'ouvre sans connexion (PWA).

## Structure du projet

```text
luxlab/
├── src/                        Application React/TypeScript (front-end principal)
│   ├── canvas/                   Rendu Pixi.js du banc optique, tracé de rayons, outils de mesure
│   ├── engine/                    Orchestration des calculs (bridge WASM / repli JS)
│   ├── plugins/@luxlab/           Modules physiques : geo-optics, wave-optics, nuclear, quantum, spectroscopy, em
│   ├── experience/                 Moteur des TP guidés, TP d'optique (`tp/`), compte rendu PDF
│   ├── catalog/                    TP et montages au format d'échange, formules, Atelier
│   ├── classroom/                  Classe : suivi, codes de résultat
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
├── bin/                        Serveur de classe (`classe.js`) et commande `luxlab`
├── docs/                       Règles d'interface, format des TP
├── deploy/                     Exemple de configuration Apache
└── public/                     Assets statiques et fichiers PWA (manifest, icônes)
```

## Installation et usage

### Prérequis

- Node.js ≥ 22.13
- Rust stable ≥ 1.75, avec [`wasm-pack`](https://rustwasm.github.io/wasm-pack/) (nécessaire uniquement pour recompiler le moteur physique)

### Mise en route

```bash
# Installer les dépendances JS
npm install

# Construire le moteur physique Rust → WebAssembly
npm run build:wasm

# Lancer le serveur de développement (http://localhost:5173)
npm run dev

# Dans un second terminal : classe et catalogue de l'école (port 8080)
npm run classe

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

LuxLab est un projet libre, par [Àtagbà](https://www.atagba.com).
