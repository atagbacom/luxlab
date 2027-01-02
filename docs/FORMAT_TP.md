# Format des TP et des montages, version 1

Un TP ou un montage LuxLab est un fichier JSON de 40 Ko au plus. Il contient des textes, des composants et des formules, jamais de code exécuté : on peut ouvrir un fichier reçu sans risque. L'**Atelier** de LuxLab l'écrit à ta place. Ce document sert à ceux qui veulent le produire ou le lire avec un autre outil.

Ces documents s'échangent dans des fichiers `.lux`. Le champ `luxlab` dit ce que le fichier contient :

| `luxlab` | Contenu |
| --- | --- |
| `"1.0"` | un banc enregistré depuis le menu Fichier |
| `"tp"` ou `"montage"` | un seul document, décrit plus bas |
| `"collection"` | plusieurs TP et montages : `version` (1), `title`, et `items`, la liste des documents (2 000 au plus) |

Un fichier fait 20 Mo au plus. LuxLab le lit, contrôle chaque document, puis montre ce qu'il contient avant d'ajouter quoi que ce soit. Un document refusé n'empêche pas d'ajouter les autres. Les anciens fichiers `.lux` et `.luxlab.json` s'ouvrent toujours.

Un `.lux` ne contient jamais de code. Les extensions `.luxpkg` en contiennent, et ajoutent des composants ou des calculs : elles s'adressent aux développeurs et ne s'installent pas depuis LuxLab.

## Un montage

| Champ | Contenu |
| --- | --- |
| `luxlab`, `version` | `"montage"`, `1` |
| `id` | 60 caractères au plus : minuscules, chiffres, tirets |
| `title`, `description`, `level` | textes obligatoires |
| `author` | facultatif |
| `tags` | six mots-clés au plus |
| `components` | de 1 à 20 composants |

Un composant s'écrit `{ "id", "type", "x", "y", "params" }`. Une unité de `x` vaut 1 mm. L'`id` commence par une lettre et sert dans les formules. Types acceptés : `source`, `lens`, `mirror`, `prism`, `screen`, `filter`, `blocker`, `dichroic-mirror`, `slit2`, `grating`, `polarizer`, `beamsplitter`, `photon-source`, `spectrometer`, `spectral-filter`.

Pour connaître les paramètres d'un composant, le plus rapide est d'exporter un montage qui l'utilise.

## Un TP

Un TP a les champs d'un montage, sauf `tags`, avec `"luxlab": "tp"`. L'élève fait varier une grandeur `x`, relève une grandeur `y`, trace un graphe et en tire un résultat. Exemple complet :

```json
{
  "luxlab": "tp", "version": 1,
  "id": "tp-foyer", "title": "Foyer d'une lentille", "author": "Classe de seconde",
  "description": "Relier la distance focale à la position du foyer.",
  "level": "Seconde", "theme": "Lentilles et vision", "duration": "20 min",
  "objectives": ["Repérer un foyer"],
  "course": "Une lumière parallèle à l'axe converge au foyer image.",
  "components": [
    { "id": "laser", "type": "source", "x": 60, "y": 200, "params": { "sourceType": "laser", "wavelength": 550 } },
    { "id": "lentille", "type": "lens", "x": 200, "y": 200, "params": { "focalLength": 100 } },
    { "id": "ecran", "type": "screen", "x": 420, "y": 200, "params": {} }
  ],
  "control": { "kind": "param", "component": "lentille", "key": "focalLength", "label": "Distance focale", "unit": "mm", "min": 60, "max": 200, "step": 10 },
  "measure": "image.distance",
  "table": { "x": "f′", "y": "p′", "law": "x", "minRows": 4, "tolerance": 0.03 },
  "plot": { "xLabel": "f′ (mm)", "x": "x", "yLabel": "p′ (mm)", "y": "y" },
  "text": {
    "observe": "Lance la simulation et change la distance focale.",
    "predict": "Si la distance focale augmente, le foyer…",
    "options": ["s'éloigne de la lentille", "se rapproche de la lentille"], "expected": 0,
    "measure": "Relève la distance lentille-image pour quatre réglages.",
    "aligned": "Les points sont alignés.",
    "exploit": "Calcule la pente de la droite.",
    "prompt": "Pente", "unit": "", "answer": "1", "tolerance": 0.05,
    "success": "Exact : l'image est au foyer.",
    "conclude": "Explique comment mesurer une distance focale avec le Soleil."
  }
}
```

- `theme` : `Lentilles et vision`, `Interférences et diffraction`, `Polarisation` ou `Couleurs et spectres`. Tout autre thème devient `Autres`.
- `control` : un réglage (`kind: "param"`) ou la distance entre deux composants (`kind: "distance"`, avec `from`, `to` et `moves`, qui vaut `"from"` ou `"to"`).
- `table.law` : la valeur attendue de `y` selon `x`. `tolerance` est relative : 0,03 vaut 3 %. `floor`, facultatif, est l'écart toujours accepté, utile quand `y` passe par zéro.
- `plot.x` et `plot.y` : ce que l'on porte sur les axes, par exemple `1/x`.
- `text.expected` : le rang de la bonne réponse, compté à partir de 0. `hint` et `exploitHint` sont facultatifs.
- `text.answer` : le résultat attendu, un nombre ou une formule.

### Grandeurs mesurables

| `measure` | Grandeur | Unité |
| --- | --- | --- |
| `image.distance` | Distance lentille-image | mm |
| `image.magnification` | Grandissement | sans unité |
| `fringe.spacing` | Interfrange (curseurs) | mm |
| `diffraction.width` | Largeur de la tache centrale (curseurs) | mm |
| `grating.angle` | Angle de l'ordre 1 du réseau | ° |
| `malus.ratio` | Intensité transmise I/I₁ | sans unité |
| `prism.deviation` | Déviation du prisme | ° |
| `blackbody.peak` | Longueur d'onde du maximum | nm |
| `photo.kinetic` | Énergie cinétique des électrons (sodium) | eV |
| `spectrum.line` | Longueur d'onde de la raie choisie | nm |

Un TP ne peut pas mesurer autre chose : une nouvelle grandeur s'ajoute dans `src/engine/readings.ts`.

### Formules

- Nombres avec un point décimal : `1.5`, `1e-6`. Opérations `+ - * / ^` et parenthèses.
- `x`, `y`, `pi`.
- `lentille.focalLength` : le paramètre d'un composant. `dist(lentille, ecran)` : une distance en mm.
- `sin cos tan asin acos atan` (en degrés), `sqrt`, `ln`, `exp`, `abs`.
- 200 caractères au plus.

### Contrôle avant usage

LuxLab simule le TP en plusieurs points de la plage et compare le résultat à `law`. L'écart doit rester sous la moitié de la tolérance ; l'autre moitié est laissée à l'élève. Sinon, le TP est refusé.

## Le catalogue de l'école

Le serveur de classe (`npm run classe`, port 8080) garde les documents dans `catalogue.local.json`, 300 au plus.

| Requête | Effet | Clé |
| --- | --- | --- |
| `GET /api/catalogue` | liste : `id`, `kind`, `title`, `author`, `level`, `at` | non |
| `GET /api/catalogue/:id` | le document entier | non |
| `POST /api/catalogue` | dépose, ou remplace le document de même `id` | oui |
| `DELETE /api/catalogue/:id` | retire | oui |

La clé s'affiche au démarrage du serveur et s'envoie dans l'en-tête `x-cle-ecole` :

```bash
curl -X POST http://localhost:8080/api/catalogue -H 'x-cle-ecole: ABCD-EFGH' \
  -H 'Content-Type: application/json' --data @mon-tp.json
```

Le serveur vérifie la clé, la taille, l'identifiant et le titre. Le contrôle complet se fait dans LuxLab, quand quelqu'un ajoute le document. Toute personne qui a la clé peut remplacer ou retirer n'importe quel document. Le serveur parle en HTTP : il est prévu pour le réseau de l'école, pas pour Internet.
