import { execFile } from 'node:child_process'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'
import type { ArchivoProyecto, Proyecto } from '../shared/tipos'
import { esDocumento, extraerTexto } from './documentos'

const CARPETAS_IGNORADAS = new Set([
  'node_modules', '.git', '.svn', '.hg', 'dist', 'build', 'out', '.next', '.nuxt', '.svelte-kit', '.output', '.turbo', '.cache',
  '.parcel-cache', 'coverage', '__pycache__', '.venv', 'venv', 'env', '.idea', '.vs', 'target', 'bin', 'obj', 'vendor', 'Pods',
  '.gradle', '.dart_tool', '.expo', '.vercel', '.pytest_cache', '.mypy_cache', '.obsidian'
])
/** Archivos que suelen guardar claves: la app ni los muestra ni los lee. */
const PRIVADOS = /^(?:\.env(?!\.(?:example|sample|template)$).*|.*\.(?:pem|key|pfx|p12|keystore|jks|kdbx)|id_(?:rsa|dsa|ecdsa|ed25519).*|\.npmrc|\.netrc|\.pypirc|credentials(?:\.json)?|\.git-credentials)$/i
const BINARIOS = /\.(?:png|jpe?g|gif|webp|avif|ico|bmp|tiff?|psd|ai|mp[34]|wav|ogg|flac|mov|avi|mkv|webm|zip|rar|7z|gz|tar|exe|dll|so|dylib|bin|dat|db|sqlite3?|woff2?|ttf|otf|eot|pdf|doc|xls|ppt|class|jar|pyc|wasm|lock|map|jsonl)$/i
const MAXIMO = 12_000

export const esPrivado = (ruta: string): boolean => ruta.split(/[\\/]/).some((p) => PRIVADOS.test(p))

const ejecutar = promisify(execFile)
async function estadoDeGit(carpeta: string): Promise<{ rama?: string; sinGuardar?: number }> {
  try {
    if (!(await fs.stat(path.join(carpeta, '.git')).catch(() => null))) return {}
    // Sin bloqueos ni programas externos: solo se mira el estado.
    const { stdout } = await ejecutar('git', ['--no-optional-locks', '-c', 'core.fsmonitor=false', '-C', carpeta, 'status', '--porcelain', '--branch'], { timeout: 4000, windowsHide: true, maxBuffer: 4_000_000 })
    const [primera, ...resto] = stdout.split('\n').filter(Boolean)
    return { rama: primera?.replace(/^## (?:No commits yet on )?/, '').split('...')[0], sinGuardar: resto.length }
  } catch {
    return {}
  }
}

const leerJson = async (archivo: string): Promise<any> => {
  try {
    return JSON.parse(await fs.readFile(archivo, 'utf8'))
  } catch {
    return null
  }
}

const PAQUETES: [string, string][] = [
  ['next', 'Next.js'], ['nuxt', 'Nuxt'], ['astro', 'Astro'], ['svelte', 'Svelte'], ['vue', 'Vue'], ['@angular/core', 'Angular'],
  ['react-native', 'React Native'], ['expo', 'Expo'], ['electron', 'Electron'], ['react', 'React'], ['express', 'Express'],
  ['@nestjs/core', 'NestJS'], ['three', 'Three.js'], ['phaser', 'Phaser'], ['tailwindcss', 'Tailwind CSS'],
  ['@supabase/supabase-js', 'Supabase'], ['prisma', 'Prisma'], ['@tauri-apps/api', 'Tauri'], ['openai', 'API de IA'], ['@anthropic-ai/sdk', 'API de IA'], ['@anthropic-ai/claude-agent-sdk', 'API de IA'], ['typescript', 'TypeScript'], ['vite', 'Vite']
]

export async function abrirProyecto(carpeta: string, carpetaPropia: string): Promise<Proyecto> {
  const archivos: ArchivoProyecto[] = []
  const otros: string[] = []
  let recortado = false
  // Por niveles: si hay que cortar, se pierden las carpetas más profundas y no las principales.
  let nivel = ['']
  while (nivel.length && !recortado) {
    const siguiente: string[] = []
    for (const relativa of nivel) {
      const entradas = await fs.readdir(path.join(carpeta, relativa), { withFileTypes: true }).catch(() => null)
      if (!entradas) {
        if (!relativa) throw new Error('No se pudo leer la carpeta. Revisá que exista y que tengas permiso.')
        continue
      }
      for (const e of entradas) {
        const ruta = relativa ? `${relativa}/${e.name}` : e.name
        if (e.isDirectory()) {
          if (!CARPETAS_IGNORADAS.has(e.name) && ruta !== carpetaPropia) siguiente.push(ruta)
        } else if (e.isFile() && !esPrivado(e.name) && !BINARIOS.test(e.name) && !/^package-lock\.json$/.test(e.name)) {
          if (archivos.length >= MAXIMO) {
            recortado = true
            break
          }
          archivos.push({ ruta, tamano: 0 })
        } else if (e.isFile() && otros.length < 3000 && BINARIOS.test(e.name) && !esPrivado(e.name) && !/\.(?:lock|map|pyc|class|dll|so|dylib)$/i.test(e.name)) otros.push(ruta)
      }
      if (recortado) break
    }
    nivel = siguiente
  }
  for (let i = 0; i < archivos.length; i += 64) {
    await Promise.all(
      archivos.slice(i, i + 64).map(async (a) => {
        a.tamano = (await fs.stat(path.join(carpeta, a.ruta)).catch(() => null))?.size ?? 0
      })
    )
  }

  const leerTextoSuelto = (n: string): Promise<string> => fs.readFile(path.join(carpeta, n), 'utf8').catch(() => '')
  const enRaiz = new Set(archivos.filter((a) => !a.ruta.includes('/')).map((a) => a.ruta.toLowerCase()))
  const tecnologias: string[] = []
  const comprobaciones: string[] = []
  const comandos: string[] = []
  const hay = (r: RegExp): boolean => archivos.some((a) => r.test(a.ruta))
  const paquete = await leerJson(path.join(carpeta, 'package.json'))
  if (paquete) {
    const deps = { ...paquete.dependencies, ...paquete.devDependencies }
    tecnologias.push(...new Set(PAQUETES.filter(([p]) => p in deps).map(([, n]) => n)))
    comandos.push(...Object.keys(paquete.scripts ?? {}))
    if (!tecnologias.length) tecnologias.push('Node.js')
    const existe = async (n: string): Promise<boolean> => !!(await fs.stat(path.join(carpeta, n)).catch(() => null))
    const gestor = (await existe('pnpm-lock.yaml')) ? 'pnpm' : (await existe('yarn.lock')) ? 'yarn' : (await existe('bun.lock')) ? 'bun run' : 'npm run'
    for (const s of ['test', 'typecheck', 'type-check', 'lint', 'build']) {
      const orden = paquete.scripts?.[s]
      if (typeof orden === 'string' && !orden.includes('no test specified')) comprobaciones.push(`${gestor} ${s}`)
    }
  }
  if (enRaiz.has('pyproject.toml') || enRaiz.has('requirements.txt')) {
    tecnologias.push('Python')
    if (hay(/(?:^|\/)(?:test_[^/]+|[^/]+_test)\.py$/)) comprobaciones.push('pytest')
    const requisitos = `${await leerTextoSuelto('requirements.txt')}\n${await leerTextoSuelto('pyproject.toml')}`.toLowerCase()
    for (const [p, n] of [['django', 'Django'], ['fastapi', 'FastAPI'], ['flask', 'Flask'], ['pandas', 'Python para datos'], ['pygame', 'Pygame'], ['torch', 'PyTorch'], ['anthropic', 'API de IA'], ['openai', 'API de IA']]) {
      if (new RegExp(`(?:^|["'\\s])${p}\\b`, 'm').test(requisitos) && !tecnologias.includes(n)) tecnologias.push(n)
    }
  }
  if (enRaiz.has('cargo.toml')) tecnologias.push('Rust'), comprobaciones.push('cargo test')
  if (enRaiz.has('go.mod')) tecnologias.push('Go'), comprobaciones.push('go test ./...')
  if (enRaiz.has('pubspec.yaml')) tecnologias.push('Flutter')
  if (archivos.some((a) => /\.(?:csproj|sln)$/.test(a.ruta))) tecnologias.push('.NET')
  if (enRaiz.has('project.godot')) tecnologias.push('Godot')
  if (hay(/(?:^|\/)ProjectSettings\/ProjectVersion\.txt$/)) tecnologias.push('Unity')
  if (hay(/\.uproject$/)) tecnologias.push('Unreal')
  if (hay(/\.(?:rbxlx?|rbxmx?)$|(?:^|\/)default\.project\.json$/)) tecnologias.push('Roblox')
  if (enRaiz.has('platformio.ini')) tecnologias.push('PlatformIO'), comprobaciones.push('pio run')
  else if (hay(/\.ino$/)) tecnologias.push('Arduino')
  if (enRaiz.has('composer.json')) tecnologias.push(enRaiz.has('artisan') ? 'Laravel' : 'PHP')
  if (enRaiz.has('gemfile')) tecnologias.push(hay(/^config\/routes\.rb$/) ? 'Rails' : 'Ruby')
  if (enRaiz.has('pom.xml')) tecnologias.push('Java'), comprobaciones.push('mvn test')
  if (hay(/^(?:app\/)?build\.gradle(?:\.kts)?$/)) tecnologias.push(hay(/AndroidManifest\.xml$/) ? 'Android' : 'Java con Gradle')
  if (hay(/\.xcodeproj\/|^Package\.swift$/)) tecnologias.push('iOS')
  if (hay(/\.tf$/)) tecnologias.push('Terraform')
  if (hay(/(?:^|\/)(?:Dockerfile|docker-compose\.ya?ml|compose\.ya?ml)$/)) tecnologias.push('Docker')
  if (hay(/\.ipynb$/)) tecnologias.push('Jupyter')
  if (hay(/\.(?:r|rmd)$/i)) tecnologias.push('R')
  if (hay(/^wp-content\//)) tecnologias.push('WordPress')
  if (!tecnologias.length && hay(/\.html$/)) tecnologias.push('HTML, CSS y JavaScript')
  if (!tecnologias.length && hay(/\.(?:docx|odt|tex)$/i)) tecnologias.push('Documentos')
  if (!tecnologias.length && hay(/\.(?:xlsx|csv)$/i)) tecnologias.push('Planillas')

  archivos.sort((a, b) => a.ruta.localeCompare(b.ruta, 'es'))
  return {
    carpeta,
    nombre: path.basename(carpeta) || carpeta,
    tecnologias,
    comprobaciones: comprobaciones.slice(0, 3),
    comandos,
    tieneClaudeMd: enRaiz.has('claude.md') || archivos.some((a) => a.ruta.toLowerCase() === '.claude/claude.md'),
    archivos,
    recortado,
    otros,
    ...(await estadoDeGit(carpeta))
  }
}

/** Devuelve la ruta real solo si queda dentro del proyecto, también después de seguir accesos directos. */
export async function rutaSegura(carpeta: string, relativa: string): Promise<string> {
  const raiz = await fs.realpath(carpeta)
  const real = await fs.realpath(path.resolve(raiz, relativa))
  const desde = path.relative(raiz, real)
  if (!desde || desde.startsWith('..') || path.isAbsolute(desde) || esPrivado(desde)) {
    throw new Error(`No se puede leer ${relativa}.`)
  }
  return real
}

export async function leerTexto(carpeta: string, relativa: string, maximo: number): Promise<{ texto: string; cortado: boolean }> {
  const archivo = await fs.open(await rutaSegura(carpeta, relativa), 'r')
  try {
    const { size } = await archivo.stat()
    if (esDocumento(relativa)) {
      if (size > 40_000_000) throw new Error(`${relativa} es demasiado grande para leerlo.`)
      const texto = extraerTexto(relativa, await archivo.readFile())
      return { texto: texto.slice(0, maximo), cortado: texto.length > maximo }
    }
    const bytes = Buffer.alloc(Math.min(size, maximo * 3))
    const { bytesRead } = await archivo.read(bytes, 0, bytes.length, 0)
    const leido = bytes.subarray(0, bytesRead)
    if (leido.subarray(0, 8000).includes(0)) throw new Error(`${relativa} no es un archivo de texto.`)
    const texto = leido.toString('utf8')
    return { texto: texto.slice(0, maximo), cortado: texto.length > maximo || size > bytes.length }
  } finally {
    await archivo.close()
  }
}
