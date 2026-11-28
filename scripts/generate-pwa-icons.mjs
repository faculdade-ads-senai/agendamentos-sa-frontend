import { chromium } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const directory = new URL('../public/app/icons/', import.meta.url)
const svg = await readFile(new URL('icon.svg', directory), 'utf8')
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'msedge' })
try {
  for (const [name, size, maskable] of [['icon-192.png', 192], ['icon-512.png', 512], ['maskable-512.png', 512, true], ['apple-touch-icon.png', 180]]) {
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 })
    await page.setContent(`<style>body{margin:0;background:#174637}svg{display:block;width:100vw;height:100vh}</style>${maskable ? svg.replace('rx="112"', 'rx="0"') : svg}`)
    await page.screenshot({ path: fileURLToPath(new URL(name, directory)) })
    await page.close()
  }
} finally { await browser.close() }
