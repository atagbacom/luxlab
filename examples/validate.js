#!/usr/bin/env node
/**
 * validate.js — Valide un plugin LuxLab avant packaging
 *
 * Usage :
 *   cd mon-plugin/
 *   node validate.js
 *   node validate.js --strict   (traite les warnings comme erreurs)
 */

const fs   = require('fs')
const path = require('path')

const strict = process.argv.includes('--strict')

// ── Console helpers ───────────────────────────────────────────────

let errors   = 0
let warnings = 0
let passed   = 0

const c = {
  red:    (s) => `\x1b[31m${s}\x1b[0m`,
  green:  (s) => `\x1b[32m${s}\x1b[0m`,
  yellow: (s) => `\x1b[33m${s}\x1b[0m`,
  blue:   (s) => `\x1b[34m${s}\x1b[0m`,
  bold:   (s) => `\x1b[1m${s}\x1b[0m`,
}

function err(msg)  {
  console.log(`  ${c.red('✗')} ${msg}`)
  errors++
}
function warn(msg) {
  console.log(`  ${c.yellow('⚠')} ${msg}`)
  if (strict) errors++
  else warnings++
}
function ok(msg) {
  console.log(`  ${c.green('✓')} ${msg}`)
  passed++
}
function info(msg) {
  console.log(`  ${c.blue('→')} ${msg}`)
}
function section(name) {
  console.log(`\n${c.bold(name)}`)
}

// ── Début ─────────────────────────────────────────────────────────

console.log('')
console.log(c.bold('🔍 LuxLab Plugin Validator'))
console.log('─'.repeat(40))

// ── 1. manifest.json ──────────────────────────────────────────────

section('manifest.json')

if (!fs.existsSync('manifest.json')) {
  err('manifest.json introuvable')
  console.log('\n' + c.red('✗ Validation échouée — manifest.json manquant'))
  process.exit(1)
}

let manifest
try {
  manifest = JSON.parse(fs.readFileSync('manifest.json', 'utf8'))
  ok('JSON valide')
} catch (e) {
  err(`JSON invalide : ${e.message}`)
  process.exit(1)
}

// Champs obligatoires
const requiredFields = [
  ['id',               'string',  '@org/nom'],
  ['name',             'string',  'Mon Plugin'],
  ['version',          'string',  '1.0.0'],
  ['minLuxLabVersion', 'string',  '1.0.0'],
  ['author',           'string',  'Nom Auteur'],
  ['license',          'string',  'MIT'],
]

for (const [field, type, example] of requiredFields) {
  if (!manifest[field]) {
    err(`Champ manquant : "${field}" (ex: "${example}")`)
  } else if (typeof manifest[field] !== type) {
    err(`"${field}" doit être de type ${type}`)
  } else {
    ok(`${field} = "${manifest[field]}"`)
  }
}

// Format ID
if (manifest.id) {
  const idPattern = /^@[a-z0-9-]+\/[a-z0-9-]+$/
  if (!idPattern.test(manifest.id)) {
    err(`ID invalide : "${manifest.id}" — format attendu : @org/nom (minuscules, tirets)`)
  } else {
    ok(`Format ID valide`)
  }

  // Vérifier que l'ID n'empiète pas sur l'espace officiel
  if (manifest.id.startsWith('@luxlab/') &&
      !['@luxlab/geo-optics','@luxlab/wave-optics','@luxlab/quantum',
        '@luxlab/nuclear','@luxlab/spectroscopy','@luxlab/em']
        .includes(manifest.id)) {
    warn(`"@luxlab/" est réservé aux plugins officiels LuxLab`)
  }
}

// Version semver
if (manifest.version && !manifest.version.match(/^\d+\.\d+\.\d+/)) {
  warn(`Version non-semver : "${manifest.version}" — utiliser le format X.Y.Z`)
}

// Champs optionnels recommandés
if (!manifest.description) warn('description manquante (recommandée)')
else ok(`description présente`)

if (!manifest.homepage) warn('homepage manquante (recommandée)')
if (!manifest.license)  warn('license manquant')

// Dépendances
if (manifest.dependencies && manifest.dependencies.length > 0) {
  ok(`Dépendances : ${manifest.dependencies.join(', ')}`)
} else {
  info('Pas de dépendances déclarées')
}

// ── 2. index.js ───────────────────────────────────────────────────

section('index.js')

if (!fs.existsSync('index.js')) {
  err('index.js introuvable')
  process.exit(1)
}

const content = fs.readFileSync('index.js', 'utf8')
ok('Fichier présent')

// LuxPlugin instancié
if (!content.includes('new LuxPlugin(')) {
  err('"new LuxPlugin(" introuvable — le plugin doit instancier LuxPlugin')
} else {
  ok('LuxPlugin instancié')
}

// Export default
if (!content.includes('export default')) {
  err('"export default plugin" manquant')
} else {
  ok('"export default" présent')
}

// Vérifier les VIEILLES méthodes (conflits getter)
section('Méthodes API (vérification conflits)')
const oldMethods = {
  'plugin.component(':  'plugin.addComponent(',
  'plugin.engine(':     'plugin.addEngine(',
  'plugin.panel(':      'plugin.addPanel(',
  'plugin.template(':   'plugin.addTemplate(',
  'plugin.experience(': 'plugin.addExperience(',
  'plugin.i18n(':       'plugin.addI18n(',
  'plugin.settings(':   'plugin.addSettings(',
}
let hasOldMethods = false
for (const [old, newMethod] of Object.entries(oldMethods)) {
  if (content.includes(old)) {
    err(`Ancienne méthode : "${old}" → utiliser "${newMethod}"`)
    hasOldMethods = true
  }
}
if (!hasOldMethods) ok('Aucune ancienne méthode détectée')

// Vérifier les nouvelles méthodes présentes
const newMethods = ['addComponent(', 'addEngine(', 'addI18n(']
for (const m of newMethods) {
  if (content.includes(`plugin.${m}`)) {
    ok(`plugin.${m} utilisé`)
  }
}

// Cohérence ID manifest ↔ index.js
section('Cohérence manifest ↔ index.js')
if (manifest.id && content.includes(manifest.id)) {
  ok(`ID "${manifest.id}" présent dans index.js`)
} else if (manifest.id) {
  warn(`ID "${manifest.id}" non trouvé dans index.js`)
}
if (manifest.version && content.includes(manifest.version)) {
  ok(`Version "${manifest.version}" présente dans index.js`)
} else if (manifest.version) {
  warn(`Version "${manifest.version}" non trouvée dans index.js`)
}

// Vérifier les hooks onLoad
if (content.includes('plugin.onLoad(')) {
  ok('Hook onLoad() présent')
} else {
  warn('Hook onLoad() absent (recommandé pour déboguer)')
}

// Vérifier i18n
if (content.includes("addI18n('fr'") || content.includes('addI18n("fr"')) {
  ok("Traduction 'fr' présente")
} else {
  warn("Traduction 'fr' manquante (recommandée)")
}
if (content.includes("addI18n('en'") || content.includes('addI18n("en"')) {
  ok("Traduction 'en' présente")
} else {
  warn("Traduction 'en' manquante (recommandée)")
}

// ── 3. Composants ─────────────────────────────────────────────────

section('Composants (analyse statique)')

const compMatches = content.matchAll(/addComponent\(\s*\{[^}]*type:\s*['"]([^'"]+)['"]/gs)
const compTypes   = [...compMatches].map(m => m[1])

if (compTypes.length === 0) {
  warn('Aucun composant détecté (addComponent non trouvé)')
} else {
  ok(`${compTypes.length} composant(s) : ${compTypes.join(', ')}`)

  // Vérifier que chaque type est en kebab-case
  for (const t of compTypes) {
    if (t !== t.toLowerCase() || t.includes(' ')) {
      warn(`Type de composant "${t}" devrait être en kebab-case`)
    }
  }
}

// Vérifier addEngine
if (content.includes('addEngine(')) {
  ok('addEngine() présent')

  // Vérifier canHandle et run
  if (!content.includes('canHandle:')) err('canHandle manquant dans addEngine')
  else ok('canHandle présent')
  if (!content.includes('run:')) err('run manquant dans addEngine')
  else ok('run présent')
  if (!content.includes('renderResult:')) warn('renderResult manquant dans addEngine')
  else ok('renderResult présent')

  // Vérifier fallback JS
  if (!content.includes('fallback') && !content.includes('Fallback') &&
      !content.includes('catch')) {
    warn('Pas de fallback JS visible si WASM non disponible')
  }
} else {
  warn('addEngine() absent — les composants nécessitent un moteur')
}

// ── 4. Fichiers additionnels ───────────────────────────────────────

section('Fichiers du projet')

if (fs.existsSync('README.md')) ok('README.md présent')
else warn('README.md absent')

if (fs.existsSync('LICENSE') || fs.existsSync('LICENCE')) ok('LICENSE présent')
else warn('LICENSE absent')

if (fs.existsSync('CHANGELOG.md')) ok('CHANGELOG.md présent')
else info('CHANGELOG.md absent (optionnel)')

if (fs.existsSync('assets/')) {
  const assets = fs.readdirSync('assets/')
  ok(`Dossier assets/ présent (${assets.length} fichier(s))`)
} else {
  info('Pas de dossier assets/ (optionnel)')
}

// ── 5. Résumé ─────────────────────────────────────────────────────

console.log('\n' + '─'.repeat(40))
console.log(`  Résultats : ${c.green(passed + ' ✓')}  ${c.yellow(warnings + ' ⚠')}  ${c.red(errors + ' ✗')}`)
console.log('')

if (errors > 0) {
  console.log(c.red(c.bold(`✗ Validation échouée — ${errors} erreur(s) à corriger`)))
  console.log('')
  console.log('  Corrige les erreurs puis relance : node validate.js')
  console.log('')
  process.exit(1)
} else if (warnings > 0) {
  console.log(c.yellow(c.bold(`⚠ Validation passée avec ${warnings} avertissement(s)`)))
  console.log('')
  console.log('  Tu peux packager mais résoudre les warnings est recommandé.')
  console.log('  Packager : node pack.js')
  console.log('  Strict   : node validate.js --strict')
  console.log('')
} else {
  console.log(c.green(c.bold('✅ Validation réussie — plugin prêt pour packaging')))
  console.log('')
  console.log('  Packager : node pack.js')
  console.log('')
}