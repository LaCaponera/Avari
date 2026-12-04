// Exports the procedural hanger (src/three/hanger.js) to:
//   public/three/hanger.glb          editable/portable 3D model
//   public/three/hanger-still.webp   static fallback (reduced motion, no WebGL)
// Usage: start `npx vite` in web/, then `node tools/export-hanger.mjs [url]`.
// Needs Playwright (npm i -D playwright) and ffmpeg for the WebP conversion.
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const here = path.dirname(fileURLToPath(import.meta.url))
const out = path.resolve(here, '../public/three')
const url = process.argv[2] || 'http://localhost:5173/tools/export-hanger.html'
const require = createRequire(process.env.PLAYWRIGHT_FROM || import.meta.url)
const { chromium } = require('playwright')

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage()
page.on('console', (m) => console.log('[page]', m.text()))
await page.goto(url)
await page.waitForFunction(() => window.__done || window.__error, null, { timeout: 60000 })
const { still, glb, error } = await page.evaluate(() => ({ still: window.__still, glb: window.__glb, error: window.__error }))
await browser.close()
if (error) throw new Error(error)
mkdirSync(out, { recursive: true })
const png = path.join(out, 'hanger-still.png')
writeFileSync(png, Buffer.from(still.split(',')[1], 'base64'))
writeFileSync(path.join(out, 'hanger.glb'), Buffer.from(glb, 'base64'))
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', png, '-vf', 'scale=600:-1', '-c:v', 'libwebp', '-quality', '88', '-lossless', '0', path.join(out, 'hanger-still.webp')])
console.log('Wrote', out)
