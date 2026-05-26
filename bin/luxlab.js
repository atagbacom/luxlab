#!/usr/bin/env node
/**
 * luxlab — Lanceur CLI
 * Usage :
 *   luxlab           → Lance l'app en dev
 *   luxlab build     → Build production
 *   luxlab collab    → Serveur collaboration seul
 *   luxlab --version → Affiche la version
 */

const { execSync, spawn } = require('child_process')
const path  = require('path')
const fs    = require('fs')

const rootDir = path.resolve(__dirname, '..')
const pkg     = JSON.parse(fs.readFileSync(path.join(rootDir,'package.json'),'utf8'))

const args    = process.argv.slice(2)
const cmd     = args[0]

const c = {
  cyan:  s => `\x1b[36m${s}\x1b[0m`,
  green: s => `\x1b[32m${s}\x1b[0m`,
  bold:  s => `\x1b[1m${s}\x1b[0m`,
  dim:   s => `\x1b[2m${s}\x1b[0m`,
}

if (cmd === '--version' || cmd === '-v') {
  console.log(pkg.version)
  process.exit(0)
}

if (cmd === '--help' || cmd === '-h') {
  console.log(`\n${c.bold('LuxLab')} ${c.dim('v'+pkg.version)}`)
  console.log(`\n  ${c.cyan('luxlab')}         Lancer en développement`)
  console.log(`  ${c.cyan('luxlab build')}   Build production`)
  console.log(`  ${c.cyan('luxlab collab')}  Serveur collaboration seul`)
  console.log(`  ${c.cyan('luxlab preview')} Preview du build prod\n`)
  process.exit(0)
}

// Logo
console.log(`\n${c.bold(c.cyan('◉ LuxLab'))} ${c.dim('v'+pkg.version)}\n`)

const scripts = {
  build:   'npm run build',
  collab:  'npm run collab',
  preview: 'npm run preview',
  default: 'npm run dev',
}

const script = scripts[cmd] || scripts.default

console.log(c.dim(`→ ${script}\n`))

const child = spawn('npm', ['run', cmd === 'build' ? 'build'
  : cmd === 'collab' ? 'collab'
  : cmd === 'preview' ? 'preview'
  : 'dev'],
  { cwd:rootDir, stdio:'inherit', shell:true }
)

child.on('exit', code => process.exit(code || 0))