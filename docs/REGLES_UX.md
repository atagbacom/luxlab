# LuxLab — Ce qu'on ne montre jamais à l'utilisateur

> Règle générale : si un message nécessite de savoir ce qu'est un navigateur,
> un fichier, un serveur ou une API pour être compris — il ne s'affiche pas tel quel.

---

## Erreurs techniques brutes

### ❌ Ne jamais afficher

```
TypeError: Cannot read properties of undefined (reading 'rays')
Failed to fetch
net::ERR_ABORTED 500 (Internal Server Error)
INVALID_OPERATION: uniformMatrix3fv: location is not from the associated program
ReferenceError: exports is not defined
Uncaught (in promise) Error: WASM timeout
WebGL: too many errors, no more errors will be reported
GL_INVALID_OPERATION: glDrawElements: Insufficient buffer size
Module not found: Error: Can't resolve '../../../core/plugin-api/index.js'
wasm-bindgen: imports.wbg.__wbindgen_placeholder__ is not a function
SharedArrayBuffer is not defined
Cross-Origin-Opener-Policy
```

### ✅ Ce qu'on affiche à la place

| Situation réelle | Message utilisateur |
|-----------------|-------------------|
| WASM timeout | "Le moteur démarre, une seconde…" puis simulation normale |
| 500 sur un plugin | Composant absent de la sidebar, aucun message d'erreur |
| WebGL crash | Canvas gris + "Recharge la page" (bouton) |
| SharedArrayBuffer absent | Badge "Mode compatible" — rien d'autre |
| Simulation échoue | "Vérifie le montage — source et écran sont-ils reliés ?" |
| Résultat NaN ou Infinity | Champ vide ou "—" |

---

## Jargon technique

### ❌ Ne jamais écrire dans l'interface

| Terme technique | Remplacer par |
|----------------|---------------|
| WebAssembly / WASM | "Moteur de calcul" ou rien |
| WebGL / WebGL2 | Rien (transparent pour l'utilisateur) |
| Worker / Thread | Rien |
| Bundle / Chunk | Rien |
| Plugin | "Module" si nécessaire, sinon rien |
| Registry | Rien |
| Singleton | Rien |
| Pipeline | Rien |
| Orchestrateur | Rien |
| FieldPropagator | Rien |
| Fresnel paraxial | "Calcul d'interférence" si nécessaire |
| FDTD | "Simulation électromagnétique" si nécessaire |
| PML | Rien |
| Debounce | Rien |
| Store / State | Rien |
| Zustand | Rien |
| React | Rien |
| npm / node_modules | Rien |
| localhost | Rien (jamais visible) |
| CORS / COOP / COEP | Rien |
| SHA / hash | Rien |
| Cache / Service Worker | "Mode hors ligne disponible" si nécessaire |

---

## Valeurs numériques sans contexte

### ❌ Ne jamais afficher seules

```
0.379
1.5187
550
1.25e-34
0.662
NaN
Infinity
-0
3.141592653589793
1.602176634e-19
```

### ✅ Toujours accompagner d'une unité et d'une formule

```
Interfrange i = 0.379 mm
Indice de réfraction n = 1.52 (BK7, λ=550nm)
Longueur d'onde λ = 550 nm
Énergie du photon E = hc/λ = 2.25 eV
Énergie gamma E = 0.662 MeV (Cs-137)
```

---

## Chemins de fichiers et URLs internes

### ❌ Ne jamais afficher

```
src/plugins/@luxlab/wave-optics/index.js
/home/ubuntu/Bureau/WorkSpace/personnel/opensource/luxlab/
apps/web/src/wasm/luxlab_engine_bg.wasm
node_modules/pixi.js/dist/
chunk-ETQ6AIM6.js?v=1b97aad7
localhost:5173/src/hooks/useDragDrop.ts
```

### ✅ Ce qu'on fait à la place

Ces informations n'ont aucune place dans l'interface utilisateur.
Si un fichier manque → composant absent de la sidebar, silencieusement.
Si un import échoue → le module est ignoré, les autres fonctionnent.

---

## Stack traces et logs de débogage

### ❌ Ne jamais laisser en production

```javascript
console.log('debug:', result)
console.log('[LuxLab] résultat', result)  // ← OK en dev, retiré en prod
console.warn('[Orchestrator] Ray tracer WASM échoué')  // ← uniquement en dev
```

### ✅ Règle

- `console.log` / `console.debug` : uniquement en développement (Vite les retire en `--mode production`)
- `console.warn` : uniquement pour les situations récupérables, jamais visible utilisateur
- `console.error` : uniquement pour Sentry (monitoring silencieux en prod)

---

## Spinners et états de chargement anxiogènes

### ❌ Ne jamais faire

- Spinner qui tourne plus de 3 secondes sans progression visible
- Barre de progression qui saute de 0% à 100% instantanément
- Message "Chargement…" sans indication de ce qui charge
- Écran blanc pendant l'initialisation WASM (300-800ms)
- "Veuillez patienter" sans délai estimé
- Bloquer toute interaction pendant un calcul

### ✅ Ce qu'on fait

- WelcomeScreen animé masque le temps d'init WASM
- Le canvas affiche les composants immédiatement (rayons de démo en JS)
- Les vrais rayons WASM remplacent silencieusement les rayons de démo
- Le badge WASM change de "Moteur…" à "WASM v0.4.0" quand prêt
- Toute interaction reste possible pendant les calculs

---

## Confirmations et modales intrusives

### ❌ Ne jamais faire

- Demander confirmation pour chaque paramètre modifié
- Modale "Êtes-vous sûr ?" pour supprimer un composant (sauf "Effacer tout")
- Alert() ou confirm() JavaScript natifs (bloquants, laids, non stylés)
- Popup "Votre session expire dans 5 minutes"
- Cookie banner (aucun cookie, aucun tracking)
- Notification de mise à jour intrusive

### ✅ Ce qu'on fait

- Suppression d'un composant : immédiate, avec Ctrl+Z pour annuler (futur)
- "Effacer tout le canvas" : confirmation inline discrète (Oui / Non) dans la TopBar
- Mises à jour : silencieuses (service worker), rechargement suggéré en bas de page

---

## Messages d'erreur formulés comme des accusations

### ❌ Formulations à éviter

```
Erreur : vous n'avez pas placé de source
Vous devez ajouter un écran avant de simuler
Montage incorrect
Valeur invalide
Composant manquant
```

### ✅ Formulations qui guident

```
Ajoute une source lumineuse pour commencer
L'écran permettra d'observer les résultats
Essaie de placer la lentille entre la source et l'écran
La distance focale doit être positive pour une lentille convergente
```

La différence : le message dit **quoi faire**, pas **ce qui ne va pas**.

---

## Informations de débogage visibles dans le canvas

### ❌ Ne jamais afficher sur le canvas de production

- Coordonnées internes (x, y en pixels canvas bruts)
- ID des composants (`source-1-abc123`)
- Bounding boxes de debug
- Compteur de frames (FPS)
- Taille du buffer WebGL
- Nombre de draw calls Pixi
- Étapes du pipeline (`FieldPropagator activé — couplage géo+onde via Fresnel paraxial`)
- Valeurs brutes du champ E complexe

### ✅ Ce qui peut apparaître dans la StatusBar (discret, bas de page)

- Coordonnées monde (mm) au survol — pour la pédagogie
- Durée de la simulation (ms) — indicateur de performance
- Nombre de composants — aide à la navigation

### ✅ Ce qui va dans un panneau Debug optionnel (masqué par défaut)

- Étapes du pipeline
- Temps par moteur
- Rayons calculés vs affichés

---

## Comportements qui font fuir les non-techniciens

| Comportement | Pourquoi ça frustre | Solution |
|-------------|-------------------|----------|
| Canvas blanc 2 secondes au chargement | "L'app est cassée" → fermeture | WelcomeScreen animé masque ce temps |
| Clic sur composant sans feedback | "Rien ne se passe" → confusion | PropsPanel s'ouvre immédiatement |
| Simulation sans résultat visible | "Ça ne marche pas" → abandon | Rayons de démo immédiats, vrais rayons ensuite |
| Erreur console visible | "J'ai cassé quelque chose" → panique | Console vide en prod |
| Formulaire qui efface la saisie | Frustration immédiate | Validation en temps réel, jamais d'effacement |
| Zoom qui change l'échelle sans indication | Désorienté | Label % zoom toujours visible |
| Composant qui disparaît au drop | "Je n'arrive pas à placer" → abandon | Ghost visible, feedback immédiat au drop |
| TP qui dit "Incorrect" sans explication | Démotivation | Toujours dire pourquoi et quoi faire |
| Résultat qui change sans raison visible | "Instable" → méfiance | Chaque changement de résultat lié à un changement visible |

---

## Règle absolue

> Si tu hésites à afficher quelque chose — ne l'affiche pas.
> L'interface LuxLab n'est pas un terminal de débogage.
> C'est un instrument scientifique pour des étudiants qui apprennent la physique.

