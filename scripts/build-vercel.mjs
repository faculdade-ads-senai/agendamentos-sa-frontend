import { cp, mkdir, rm, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { backendOrigin, vercelOutputConfig } from './vercel-config.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))

export async function buildVercel({ env = process.env, outputDirectory = '.vercel/output' } = {}) {
  const origin = backendOrigin(env.BACKEND_ORIGIN, [env.VERCEL_URL, env.VERCEL_PROJECT_PRODUCTION_URL])
  if (env.VITE_USE_MOCK === 'true' || env.VITE_API_BASE_URL?.trim()) {
    throw new Error('Na Vercel use VITE_USE_MOCK=false e VITE_API_BASE_URL vazia; o acesso à API usa o proxy da mesma origem.')
  }
  // Delete only one of these generated directories, never .vercel link metadata.
  const output = resolve(root, outputDirectory)
  const allowed = [resolve(root, '.vercel/output'), resolve(root, 'test-results/deployment-build')]
  if (!allowed.includes(output) || dirname(output) === root) throw new Error('Diretório de saída inválido.')
  const built = spawnSync(process.execPath, [resolve(root, 'node_modules/vite/bin/vite.js'), 'build'], {
    cwd: root,
    stdio: 'inherit',
    env: { ...env, VITE_USE_MOCK: 'false', VITE_API_BASE_URL: '' },
  })
  if (built.error) throw built.error
  if (built.status !== 0) throw new Error('O build Vite falhou; nenhuma publicação foi preparada.')
  await rm(output, { recursive: true, force: true })
  await mkdir(output, { recursive: true })
  await cp(resolve(root, 'dist'), resolve(output, 'static'), { recursive: true })
  await writeFile(resolve(output, 'config.json'), JSON.stringify(vercelOutputConfig(origin), null, 2) + '\n')
  return output
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await buildVercel()
    console.log('Build Vercel preparado em .vercel/output com proxy de mesma origem e cache estático do PWA.')
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
