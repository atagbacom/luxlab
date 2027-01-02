// Produit les icônes PNG à partir de public/icon.svg.
// Usage : node scripts/icones.mjs [chemin d'un navigateur Chromium]
import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const mark = readFileSync('public/icon.svg', 'utf8')
// Android découpe l'icône « maskable » et iOS arrondit la sienne : fond plein,
// et dessin réduit pour rester dans la zone sûre.
const full = (scale) => mark.replace(' rx="22"', '').replace(/(<path[\s\S]*)<\/svg>/, `<g transform="translate(50 50) scale(${scale}) translate(-50 -50)">$1</g></svg>`)
const FILES = [['icon-192.png', 192, mark], ['icon-512.png', 512, mark], ['icon-maskable-512.png', 512, full(0.72)], ['apple-touch-icon.png', 180, full(0.86)]]

const browser = await chromium.launch({ executablePath: process.argv[2] })
const page = await browser.newPage()
const render = async (svg, size) => {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(`<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`)
  return page.screenshot({ omitBackground: true })
}
for (const [name, size, svg] of FILES) writeFileSync(`public/${name}`, await render(svg, size))

// favicon.ico : un PNG de 32 px dans un conteneur ICO, pour les vieux navigateurs.
const png = await render(mark, 32)
const head = Buffer.alloc(22)
head.writeUInt16LE(1, 2); head.writeUInt16LE(1, 4)
head[6] = 32; head[7] = 32
head.writeUInt16LE(1, 10); head.writeUInt16LE(32, 12); head.writeUInt32LE(png.length, 14); head.writeUInt32LE(22, 18)
writeFileSync('public/favicon.ico', Buffer.concat([head, png]))
await browser.close()
