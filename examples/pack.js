#!/usr/bin/env node
/**
 * pack.js — Script universel de packaging .luxpkg
 * Fonctionne pour n'importe quel plugin LuxLab
 *
 * Usage :
 *   cd mon-plugin/
 *   node pack.js
 *   node pack.js --output ../dist/
 *   node pack.js --dry-run   (simuler sans créer le fichier)
 *
 * Résultat :
 *   mon-org__mon-plugin_v1.0.0.luxpkg
 */

const fs   = require('fs')
const path = require('path')
const { execSync } = require('child_process')

// ── Arguments ──────────────────────────────────────────────────────

const args      = process.argv.slice(2)
const outputDir = args.includes('--output')
  ? args[args.indexOf('--output') + 1]
  : '..'
const dryRun    = args.includes('--dry-run')

// ── Couleurs console ──────────────────────────────────────────────

const c = {
  red:    (s) => `\x1b[31m${s}\x1b[0m`,
  green:  (s) => `\x1b[32m${s}\x1b[0m`,
  yellow: (s) => `\x1b[33m${s}\x1b[0m`,
  cyan:   (s) => `\x1b[36m${s}\x1b[0m`,
  bold:   (s) => `\x1b[1m${s}\x1b[0m`,
}

// ── Lire le manifest ──────────────────────────────────────────────

if (!fs.existsSync('manifest.json')) {
  console.error(c.red('✗ manifest.json introuvable'))
  console.log('  Lance ce script depuis le dossier du plugin.')
  process.exit(1)
}

let manifest
try {
  manifest = JSON.parse(fs.readFileSync('manifest.json', 'utf8'))
} catch (err) {
  console.error(c.red('✗ manifest.json invalide :'), err.message)
  process.exit(1)
}

// ── Validation rapide ─────────────────────────────────────────────

const required = ['id', 'name', 'version', 'minLuxLabVersion', 'author', 'license']
const missing  = required.filter(k => !manifest[k])
if (missing.length > 0) {
  console.error(c.red(`✗ manifest.json manque : ${missing.join(', ')}`))
  process.exit(1)
}

if (!fs.existsSync('index.js')) {
  console.error(c.red('✗ index.js introuvable'))
  process.exit(1)
}

const indexContent = fs.readFileSync('index.js', 'utf8')
if (!indexContent.includes('export default')) {
  console.error(c.red('✗ index.js doit contenir "export default plugin"'))
  process.exit(1)
}

// ── Nom du fichier de sortie ──────────────────────────────────────

const safeName   = manifest.id
  .replace('@', '')
  .replace('/', '__')
  .replace(/[^a-z0-9_-]/g, '_')

const outputName = `${safeName}_v${manifest.version}.luxpkg`
const outputPath = path.resolve(outputDir, outputName)

// ── Collecter les fichiers ────────────────────────────────────────

function getAllFiles(dir, base = '') {
  const results = []
  for (const f of fs.readdirSync(dir)) {
    const full    = path.join(dir, f)
    const rel     = base ? `${base}/${f}` : f
    if (fs.statSync(full).isDirectory()) {
      results.push(...getAllFiles(full, rel))
    } else {
      results.push(rel)
    }
  }
  return results
}

const filesToInclude = []

// Obligatoires
for (const f of ['manifest.json', 'index.js']) {
  if (fs.existsSync(f)) filesToInclude.push(f)
}

// Optionnels
for (const f of ['README.md', 'CHANGELOG.md', 'LICENSE', 'LICENCE']) {
  if (fs.existsSync(f)) filesToInclude.push(f)
}

// Panneaux React
for (const f of fs.readdirSync('.')) {
  if ((f.endsWith('.jsx') || f.endsWith('.tsx')) && fs.statSync(f).isFile()) {
    filesToInclude.push(f)
  }
}

// Dossier assets/
if (fs.existsSync('assets') && fs.statSync('assets').isDirectory()) {
  filesToInclude.push(...getAllFiles('assets').map(f => `assets/${f}`))
}

// Exclure pack.js, validate.js, node_modules, .git, dist
const excluded = new Set(['pack.js', 'validate.js', 'node_modules', '.git', 'dist'])
const finalFiles = filesToInclude.filter(f => !excluded.has(f.split('/')[0]))

// ── Afficher le résumé ────────────────────────────────────────────

console.log('')
console.log(c.bold('📦 LuxLab Plugin Packager'))
console.log('─'.repeat(40))
console.log(`  Plugin  : ${c.cyan(manifest.name)} (${manifest.id})`)
console.log(`  Version : ${manifest.version}`)
console.log(`  Sortie  : ${c.cyan(outputPath)}`)
console.log('')
console.log('  Fichiers inclus :')
for (const f of finalFiles) {
  const size = fs.existsSync(f)
    ? `${(fs.statSync(f).size / 1024).toFixed(1)} Ko`
    : '?'
  console.log(`    + ${f.padEnd(30)} ${size}`)
}
console.log('')

if (dryRun) {
  console.log(c.yellow('  --dry-run activé : aucun fichier créé'))
  process.exit(0)
}

// ── Créer le ZIP ──────────────────────────────────────────────────

// S'assurer que le dossier de sortie existe
if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir, { recursive: true })
}

// Supprimer l'ancien fichier si existe
if (fs.existsSync(outputPath)) {
  fs.unlinkSync(outputPath)
}

let success = false

// Essai 1 : zip (Linux/macOS)
try {
  const fileList = finalFiles.join(' ')
  execSync(`zip -r "${outputPath}" ${fileList}`, { stdio:'pipe' })
  success = true
} catch {}

// Essai 2 : PowerShell (Windows)
if (!success) {
  try {
    const fileList  = finalFiles.map(f => `"${f}"`).join(',')
    const zipPath   = outputPath.replace('.luxpkg', '.zip')
    execSync(
      `powershell -Command "Compress-Archive -Path ${fileList} -DestinationPath '${zipPath}' -Force"`,
      { stdio:'pipe' }
    )
    fs.renameSync(zipPath, outputPath)
    success = true
  } catch {}
}

// Essai 3 : Node.js pur (cross-platform, nécessite jszip)
if (!success) {
  try {
    const JSZip = require('jszip')
    const zip   = new JSZip()
    for (const f of finalFiles) {
      zip.file(f, fs.readFileSync(f))
    }
    const content = zip.generateSync({ type:'nodebuffer', compression:'DEFLATE' })
    fs.writeFileSync(outputPath, content)
    success = true
  } catch {
    console.error(c.red('  jszip non disponible. Installe avec : npm install jszip'))
  }
}

if (!success) {
  console.error(c.red('✗ Impossible de créer le ZIP'))
  console.log('')
  console.log('  Crée manuellement :')
  console.log(`  zip -r "${outputPath}" ${finalFiles.join(' ')}`)
  process.exit(1)
}

// ── Résultat ──────────────────────────────────────────────────────

const sizeMo = (fs.statSync(outputPath).size / 1024).toFixed(1)

console.log(c.green('✓ Package créé avec succès !'))
console.log('')
console.log(`  Fichier : ${c.cyan(outputName)}`)
console.log(`  Taille  : ${sizeMo} Ko`)
console.log('')
console.log('  Installer dans LuxLab :')
console.log('  → Menu Plugins → Installer depuis fichier → sélectionner le .luxpkg')
console.log('')
console.log('  Partager :')
console.log('  → Envoyer le fichier .luxpkg par email, Discord ou GitHub Releases')
console.log('')