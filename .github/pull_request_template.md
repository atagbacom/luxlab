## Ce que ça change et pourquoi

<!-- Une ou deux phrases. Le "pourquoi" compte plus que le "quoi". -->

## Type de changement

- [ ] Correction de bug
- [ ] Correction physique (formule, constante, comportement du moteur)
- [ ] Fonctionnalité
- [ ] Documentation / contenu pédagogique
- [ ] Infra / CI / build

## Si c'est une correction physique

- [ ] La référence exacte (auteur, ouvrage/article, édition/année) est citée en commentaire dans le code
- [ ] Un test qui aurait échoué avec l'ancien comportement a été ajouté
- [ ] La limite de validité du modèle (si applicable) est documentée, pas seulement supposée connue

## Checklist

- [ ] `npm run lint` passe
- [ ] `npm run test:js` passe
- [ ] `npm run test:rust` passe (si `packages/engine-rust` touché)
- [ ] Aucun `console.log` ajouté dans un chemin qui tourne en production
- [ ] Si l'UI change : testé dans le navigateur, pas seulement au type-check (cf. `archive/UX_INTERDITS.md` — pas de jargon technique, pas de valeur sans unité, pas d'erreur brute affichée à l'utilisateur)
