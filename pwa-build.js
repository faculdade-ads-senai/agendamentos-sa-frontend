import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

export function patientPwa() {
  return {
    name: 'agenda-sa-patient-pwa',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const assets = Object.keys(bundle).filter(name => name.startsWith('assets/') && /\.(js|css|woff2?|svg|png)$/.test(name)).sort()
      const publicFiles = ['app/manifest.webmanifest', 'app/icons/icon.svg', 'app/icons/icon-192.png', 'app/icons/icon-512.png', 'app/icons/maskable-512.png', 'app/icons/apple-touch-icon.png']
      const template = readFileSync(new URL('./src/pwa/worker.js', import.meta.url), 'utf8')
      const hash = createHash('sha256').update(template)
      for (const name of ['app/index.html', ...assets]) {
        const item = bundle[name]
        if (!item) throw new Error(`Arquivo estático PWA ausente: ${name}`)
        hash.update(item.type === 'chunk' ? item.code : item.source)
      }
      for (const name of publicFiles) hash.update(readFileSync(new URL(`./public/${name}`, import.meta.url)))
      const version = hash.digest('hex').slice(0, 16)
      this.emitFile({ type: 'asset', fileName: 'app/sw.js', source: template
        .replace('__PWA_VERSION__', version)
        .replace('/* __PWA_ASSETS__ */', JSON.stringify(['/app/index.html', ...assets.map(name => `/${name}`), ...publicFiles.map(name => `/${name}`)])) })
    },
  }
}
