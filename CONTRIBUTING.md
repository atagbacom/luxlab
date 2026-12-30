# Contribuer à LuxLab v2

LuxLab est un simulateur de physique optique open source développé pour
l'enseignement universitaire en Afrique francophone (UNSTIM, CodeHub, Bénin).
Toute contribution est bienvenue — corrections physiques, nouveaux composants,
traductions, documentation.

---

## Sommaire

1. [Setup local](#setup-local)
2. [Architecture en bref](#architecture-en-bref)
3. [Ajouter un composant optique](#ajouter-un-composant-optique)
4. [Ajouter un moteur physique](#ajouter-un-moteur-physique)
5. [Ajouter un TP guidé](#ajouter-un-tp-guidé)
6. [Corriger un bug physique](#corriger-un-bug-physique)
7. [Tests](#tests)
8. [Conventions de code](#conventions-de-code)
9. [Bugs connus ouverts](#bugs-connus-ouverts)

---

## Setup local

### Prérequis

- Node.js ≥ 20
- Rust stable ≥ 1.75 (`rustup update stable`)
- wasm-pack (`curl https://rustwasm.github.io/wasm-pack/installer/init.sh -sSf | sh`)
- Git

### Installation

```bash
git clone https://github.com/votre-org/luxlab.git
cd luxlab

npm install

# Builder le moteur WASM
npm run build:wasm

# Lancer en dev
npm run dev
```

Le serveur de dev démarre sur `http://localhost:5173` avec les headers
COOP/COEP corrects (définis dans `vite.config.ts`).

### Vérification

```bash
# Tests Rust (35 tests de validation physique)
npm run test:rust

# Tests Vitest (61 tests JS/TS)
npm run test:js

# TypeScript sans erreur
npm run typecheck
```

---

## Architecture en bref

```
luxlab-v2/
├── packages/engine-rust/   Moteur physique Rust → compilé en .wasm
│   └── src/
│       ├── geo/            Tracé de rayons, lentilles, prismes
│       ├── wave/           Young, Malus, polarisation (Jones)
│       ├── nuclear/        Décroissance, atténuation, dosimétrie
│       ├── quantum/        Photoélectrique, Schrödinger, Bell
│       ├── spectro/        Spectres atomiques, Fraunhofer
│       └── em/             FDTD 2D avec PML
│
└── apps/web/src/
    ├── engine/             Pipeline JS (FieldPropagator, EngineOrchestrator)
    ├── plugins/@luxlab/    Plugins UI (composants, templates, expériences)
    ├── core/plugin-api/    API plugin (LuxPlugin, PluginRegistry)
    ├── panels/             Panneaux résultats, formules, graphes
    ├── experience/         Moteur TP guidés (ExperienceEngine)
    └── canvas/             Rendu canvas, MeasureTool, FieldRenderer
```

### Flux de simulation

```
User action
  → useSimStore (composants)
  → useSimulation (debounce 80ms)
  → EngineOrchestrator.run()
      ├── Si géo + onde → FieldPropagator (Fresnel)
      ├── Si géo seul  → bridge.runSimulation() → WASM
      ├── Si nucléaire → bridge.computeDose/Attenuation()
      └── Si quantique → calcul JS direct
  → setResults()
  → ResultsPanel, FormulaPanel, FieldRenderer
```

---

## Ajouter un composant optique

### 1. Définir le composant dans le plugin

```typescript
// plugins/@luxlab/geo-optics/index.js

plugin.addComponent({
  type:     'mon-composant',           // clé unique globale
  label:    'Mon composant',           // affiché dans la sidebar
  icon:     '◈',                       // DEPRECATED en v2 — voir étape 2
  moduleId: '@luxlab/geo-optics',
  category: 'Éléments optiques',
  level:    'l2',                      // 'beginner' | 'l2' | 'research'

  defaultParams: {
    monParam: 50,
  },

  paramsDef: [
    {
      key:   'monParam',
      label: 'Mon paramètre (mm)',
      type:  'range',
      min:   1, max: 200, step: 1,
    },
  ],

  simulate: (params) => ({
    type:     'mon-composant',
    monParam: params.monParam,
  }),

  render: (props) => ({
    shape: 'rect',
    color: '#5b9bd5',
  }),
})
```

### 2. Créer l'icône SVG

```typescript
// apps/web/src/sidebar/ComponentIcon.tsx

export const MonComposantIcon: React.FC<IconProps> = ({ size = 32, color = '#5b9bd5' }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
    {/* Dessiner la forme reconnaissable du composant */}
    <rect x="10" y="8" width="12" height="16" rx="2"
      fill={color} fillOpacity={0.15} stroke={color} strokeWidth={1.5} />
  </svg>
)

// Ajouter dans COMPONENT_ICONS :
export const COMPONENT_ICONS = {
  // ...
  'mon-composant': MonComposantIcon,
}
```

### 3. Gérer le composant dans le FieldPropagator

```typescript
// apps/web/src/engine/FieldPropagator.ts
// Dans la fonction propagateField(), ajouter un case :

case 'mon-composant': {
  // Appliquer la transformation physique sur le champ E
  const monParam = Number(el.params.monParam ?? 50) * scale
  field = applyMonComposant(field, monParam)
  result.pipelineStages.push({
    elementType: 'mon-composant',
    x: el.x,
    physicsNote: `Mon composant — param=${monParam}mm`,
  })
  break
}
```

### 4. Implémenter dans Rust (si calcul lourd)

```rust
// packages/engine-rust/src/geo/mon_composant.rs

use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
pub struct MonComposantParams {
    pub mon_param: f64,
}

#[derive(Serialize)]
pub struct MonComposantResult {
    pub valeur: f64,
}

pub fn compute_mon_composant(p: &MonComposantParams) -> MonComposantResult {
    MonComposantResult { valeur: p.mon_param * 2.0 }
}

// Ajouter les tests obligatoires :
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn valeur_est_double() {
        let p = MonComposantParams { mon_param: 10.0 };
        let r = compute_mon_composant(&p);
        assert!((r.valeur - 20.0).abs() < 1e-9);
    }
}
```

---

## Ajouter un moteur physique

Les moteurs ne sont plus sélectionnés par `canHandle()` unique (bug v1).
L'`EngineOrchestrator` décide de la stratégie selon les domaines présents.

### 1. Créer le plugin

```typescript
// plugins/@luxlab/mon-module/index.js

const plugin = new LuxPlugin({
  id:           '@luxlab/mon-module',
  name:         'Mon Module',
  version:      '1.0.0',
  author:       'Votre nom',
  license:      'free',
  description:  'Description courte.',
  dependencies: ['@luxlab/geo-optics'],
})

plugin.addEngine({
  id:   '@luxlab/mon-module/engine',
  name: 'Moteur Mon Module',

  // ATTENTION : canHandle est conservé pour la rétrocompatibilité
  // mais l'EngineOrchestrator le consulte différemment en v2.
  // Déclarer les types de composants gérés — pas une condition booléenne complexe.
  canHandle: (components) =>
    components.some(c => c.type === 'mon-composant'),

  run: async (components, options) => {
    // ...
    return { rays: [], intersections: [], images: [], durationMs: 0 }
  },

  renderResult: (ctx2d, result) => {
    // Rendu canvas spécifique au module
  },
})
```

### 2. Enregistrer dans EngineOrchestrator

```typescript
// apps/web/src/engine/EngineOrchestrator.ts

// Dans detectDomains(), ajouter :
const hasMonModule = ['mon-composant'].some(t => types.has(t))

// Dans run(), ajouter une stratégie :
if (hasMonModule) {
  const result = await this.#runMonModule(components, bridge)
  if (result) merged.monModuleResults = result
}
```

---

## Ajouter un TP guidé

Les TP guidés utilisent les `ExperienceDef` définies dans les plugins.
Depuis la v2, le `ExperienceEngine` les évalue réellement.

```typescript
plugin.addExperience({
  id:               'exp-mon-tp',
  title:            'Mon TP — Titre clair',
  description:      'Ce que l\'étudiant va apprendre.',
  estimatedDuration:'45min',
  objectives: [
    'Objectif 1',
    'Objectif 2',
  ],
  theory: `Rappel théorique affiché dans le panneau.
La formule principale est : F = ma`,

  steps: [
    {
      id:          1,
      title:       'Placer la source',
      instruction: 'Glisse une source lumineuse sur le canvas.',
      hint:        "Depuis la sidebar → Sources → Source lumineuse",
      validate:    { type: 'component-exists', componentType: 'source' },
      onSuccess:   'Source placée !',
      onError:     'Ajoute une source lumineuse depuis la sidebar.',
    },
    {
      id:          2,
      title:       'Configurer λ dans la bonne plage',
      instruction: 'Règle la longueur d\'onde entre 620 et 650 nm.',
      validate: {
        type:          'param-range',
        componentType: 'source',
        param:         'wavelength',
        min:           620,
        max:           650,
      },
      onSuccess: 'Longueur d\'onde correcte.',
      onError:   'λ doit être entre 620 et 650 nm.',
    },
    {
      id:          3,
      title:       'Lancer et mesurer',
      instruction: 'Lance la simulation et mesure l\'interfrange.',
      validate: {
        type: 'all',
        conditions: [
          { type: 'simulation-running' },
          // Valide une mesure faite sur le canvas
          { type: 'measure-value', measureType: 'distance', expectedMm: 0.38, tolerance: 0.1 },
        ],
      },
      onSuccess: 'Mesure correcte !',
      onError:   'Lance la simulation et mesure l\'interfrange avec la règle.',
    },
  ],

  finalAssessment: {
    question:  'Pour λ=632nm, D=300mm, d=0.5mm, calcule i en mm.',
    type:      'numeric',
    answer:    0.379,
    tolerance: 0.02,
    unit:      'mm',
    hint:      'i = λD/d',
  },
})
```

### Types de règles de validation disponibles

| Type | Paramètres | Description |
|------|-----------|-------------|
| `component-exists` | `componentType` | Un composant du type existe sur le canvas |
| `param-range` | `componentType`, `param`, `min`, `max` | Un paramètre est dans la plage |
| `param-equals` | `componentType`, `param`, `value`, `tolerance?` | Un paramètre a la valeur exacte |
| `simulation-running` | — | La simulation est active |
| `measure-value` | `measureType`, `expectedMm`, `tolerance` | Une mesure canvas est correcte |
| `all` | `conditions[]` | Toutes les conditions doivent être vraies |
| `any` | `conditions[]` | Au moins une condition doit être vraie |

---

## Corriger un bug physique

### Règles obligatoires pour toute correction physique

1. **Documenter le bug dans un commentaire** avec le préfixe `// FIX v1 :` ou `/// FIX v1 :`

2. **Citer la référence physique** (article, manuel, numéro de formule)

3. **Écrire un test qui aurait échoué avec l'ancien code**

```rust
/// Corrélation quantique pour état de Bell |Φ⁺⟩
///
/// FIX v1 : la formule était -(2θ).cos() — incorrecte.
/// Référence : Aspect et al. (1982), Bell test experiments.
/// La formule correcte est : C(a,b) = -cos(a-b)
pub fn bell_correlation(angle1_deg: f64, angle2_deg: f64) -> f64 {
    let theta = (angle2_deg - angle1_deg) * PI / 180.0;
    -theta.cos()
}

#[cfg(test)]
mod tests {
    #[test]
    fn correlation_45_degrees_matches_theory() {
        // FIX v1 : avec -cos(2θ), ce test donnait -cos(90°)=0 au lieu de -cos(45°)≈-0.707
        let c = bell_correlation(0.0, 45.0);
        let expected = -(PI / 4.0).cos();
        assert!((c - expected).abs() < 1e-9);
    }
}
```

### Bugs physiques connus et ouverts

Voir la section [Bugs connus ouverts](#bugs-connus-ouverts) ci-dessous.

---

## Tests

### Tests Rust

Chaque module physique doit avoir des tests dans un bloc `#[cfg(test)]`
dans le même fichier.

```bash
# Lancer tous les tests Rust
cd packages/engine-rust
cargo test

# Lancer avec output (voir println! dans les tests)
cargo test -- --nocapture

# Lancer un module spécifique
cargo test quantum::bell
```

**Couverture minimale requise pour toute PR :**
- Cas normal (valeur attendue avec tolérance 1e-9)
- Cas limite (valeur nulle, valeur infinie, bornes)
- Cas de régression (le cas qui était faux en v1)

### Tests Vitest (JS/TS)

```bash
# Tous les tests
npx vitest run

# Mode watch
npx vitest

# Couverture
npx vitest run --coverage

# Un fichier spécifique
npx vitest run src/experience/tests/ExperienceEngine.test.ts
```

---

## Conventions de code

### Rust

- Noms en `snake_case`, types en `PascalCase`
- Chaque fonction publique a un commentaire `///` avec la formule physique
- Chaque constante physique cite sa source (NIST, ICRP, référence biblio)
- Les tableaux de données (µ NIST, isotopes, matériaux) incluent l'URL source

```rust
/// Coefficient d'atténuation massique du plomb (cm²/g)
/// Source : NIST XCOM — https://physics.nist.gov/PhysRefData/Xcom/
const LEAD_MU: &[(f64, f64)] = &[
    (0.1, 59.7), (0.5, 1.636), (1.0, 0.776),
];
```

### TypeScript

- Pas de `any` — typer explicitement ou utiliser `unknown`
- Les composants React utilisent des `styles` en objet en bas du fichier
- Aucune dépendance CDN runtime — tout doit être bundlé par Vite
- Les stores Zustand exportent le hook ET le type de l'interface

```typescript
// Bon
interface SimStore {
  components:  ComponentDef[]
  isRunning:   boolean
  setResults:  (r: SimResult) => void
}
export const useSimStore = create<SimStore>(...)

// Mauvais
export const useSimStore = create((set) => ({...}))
```

### CSS

- Variables CSS définies dans `globals.css` — ne pas hardcoder les couleurs
- Mobile-first : tester sur 360px de large avant de soumettre
- Les zones tactiles font minimum 44px de hauteur

---

## Bugs connus ouverts

Ces bugs sont documentés et ouverts à contribution :

### Priorité haute

**[BUG-001] Michelson absent de l'UI**
`compute_michelson` est implémenté en Rust avec cohérence temporelle et
longueur de cohérence. Aucun composant UI `michelson` n'existe dans les plugins.
→ Créer le composant dans `@luxlab/wave-optics` + le gérer dans FieldPropagator.

**[BUG-002] Aberrations déclarées mais non implémentées**
Le flag `aberrations: true` est envoyé avec les options de simulation en mode
`precise` et `max`, mais le raytracer Rust l'ignore (`pub aberrations: bool`
déclaré mais jamais lu). → Implémenter les aberrations sphériques d'ordre 3
(coefficient de Seidel) dans `trace_single_ray`.

**[BUG-003] Réseau de diffraction absent du FieldPropagator**
Le `grating` n'a pas de case dans `propagateField()`. Les maxima de
diffraction sont calculés analytiquement mais pas via le champ E.
→ Implémenter la transmission périodique du réseau comme masque de phase.

### Priorité normale

**[BUG-004] ExperienceEngine sans persistence**
La progression d'un TP guidé est perdue au rechargement de la page.
→ Sérialiser `ExperienceProgress` dans `localStorage` via Zustand persist.

**[BUG-005] CursorOverlay non rendu**
`collabP2P.ts` expose `getRemoteCursors()` mais aucun composant React
ne les affiche sur le canvas.
→ Créer `CursorOverlay.tsx` qui lit `getRemoteCursors()` toutes les 100ms
et dessine les curseurs distants sur un SVG overlay.

**[BUG-006] Scale mm/px non configuré par l'utilisateur**
Le `scale` de `useAppStore` est initialisé à `1.0` mais il n'existe pas
de panneau Settings permettant à l'utilisateur de le modifier.
→ Ajouter un champ dans les Settings : "1 pixel = X mm".

### Priorité basse

**[BUG-007] ZnSe dans le visible**
Le modèle de Cauchy pour ZnSe est incorrect dans le visible (ZnSe est
un matériau IR). → Ajouter un avertissement dans l'UI si ZnSe est utilisé
avec λ < 600nm.

**[BUG-008] finalAssessment Young incorrect en v1**
La réponse attendue dans le TP Young (`answer: 2000`) était en nm mais
l'unité affichée était mm — incohérence. → Corriger dans le plugin
`@luxlab/wave-optics` et documenter la formule correcte.

---

## Soumettre une PR

1. Fork le repo
2. Créer une branche : `git checkout -b fix/bell-correlation` ou `feat/michelson-component`
3. Lancer `cargo test` et `npx vitest run` — les deux doivent passer
4. Commit avec un message clair : `fix(quantum): correct Bell correlation formula -cos(θ)`
5. Ouvrir une PR avec une description qui inclut :
   - La formule physique correcte et sa référence
   - Le test ajouté (ou modifié)
   - Avant/après si c'est une correction visuelle

---

## Contact

- Issues GitHub : pour les bugs et demandes de fonctionnalités
- CodeHub UNSTIM : pour les questions pédagogiques et les TP
- Email : voir le profil GitHub du mainteneur
