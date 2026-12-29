import { app, safeStorage } from 'electron'
import { createHash, randomUUID } from 'node:crypto'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { gunzip, gzip } from 'node:zlib'
import type { Ajustes, Borrador, ConsignaGuardada, Ejecucion, MensajeAsistente, Modelo, Resultado } from '../shared/tipos'
import { esEstilo } from '../shared/estilos'
import { esModelo, MODELOS } from '../shared/modelos'
import { textosVacios } from '../shared/prompt'

const comprimir = promisify(gzip)
const descomprimir = promisify(gunzip)
const enDatos = (...p: string[]): string => path.join(app.getPath('userData'), ...p)

export const AJUSTES_INICIALES: Ajustes = {
  tema: 'sistema',
  escala: 100,
  // Una computadora con poca memoria o pocos núcleos arranca directamente en modo liviano.
  liviano: os.totalmem() < 5 * 2 ** 30 || os.cpus().length <= 2,
  motor: 'auto',
  rutaClaude: '',
  modeloGenerador: 'claude-opus-5-6',
  modeloAsistente: 'claude-haiku-5-5',
  esfuerzoGenerador: 'medium',
  revision: 'completa',
  explorar: true,
  modeloExplorador: 'claude-sonnet-5-6',
  modeloContraste: 'claude-sonnet-5-6',
  opciones: {
    modelo: 'claude-opus-5-6',
    estilos: [{ id: 'ambicioso', intensidad: 2 }],
    idioma: 'es',
    formato: 'titulos',
    mayusculas: false,
    destino: 'code',
    nuevos: 'libre'
  },
  guardarEnProyecto: true,
  carpetaProyecto: 'consigna',
  ocultarDeGit: true,
  ocultarSecretos: true,
  estilosPropios: [],
  recientes: [],
  permisos: 'preguntar',
  ejecutarSolo: false,
  guardarEjecuciones: true,
  limiteGasto: 0,
  confiables: [],
  indexarChats: true,
  registrarActividad: true,
  boveda: ''
}

const pausa = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
/** OneDrive, Obsidian o el antivirus pueden tener un archivo ocupado un instante: se vuelve a intentar antes de fallar. */
async function insistir<T>(f: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await f()
    } catch (e) {
      if (i >= 5 || !['EPERM', 'EACCES', 'EBUSY'].includes((e as NodeJS.ErrnoException).code ?? '')) throw e
      await pausa(40 * 2 ** i)
    }
  }
}
/** Null solo si el archivo no existe. Cualquier otro problema se informa, para no tomar por vacío algo que sí tiene datos. */
async function leerSiExiste(archivo: string): Promise<Buffer | null> {
  try {
    return await insistir(() => fs.readFile(archivo))
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw e
  }
}

const colas = new Map<string, Promise<unknown>>()
/** Las escrituras sobre un mismo archivo van en fila, y el reemplazo es atómico: un corte no deja archivos a medias. */
export function escribir(archivo: string, contenido: string | Buffer): Promise<void> {
  const tarea = (colas.get(archivo) ?? Promise.resolve()).catch(() => {}).then(async () => {
    await fs.mkdir(path.dirname(archivo), { recursive: true })
    const temporal = `${archivo}.${randomUUID().slice(0, 8)}.tmp`
    try {
      await fs.writeFile(temporal, contenido)
      await insistir(() => fs.rename(temporal, archivo))
    } catch (e) {
      await fs.rm(temporal, { force: true }).catch(() => {})
      throw e
    }
  })
  colas.set(archivo, tarea)
  return tarea
}

/** Espera lo que falte guardar antes de cerrar la app. */
export const terminarEscrituras = async (): Promise<unknown> => (await filaHistorial.catch(() => {}), Promise.allSettled(colas.values()))

async function leerJson<T>(archivo: string): Promise<T | null> {
  const datos = await leerSiExiste(archivo)
  if (!datos) return null
  try {
    return JSON.parse(datos.toString('utf8')) as T
  } catch {
    // Contenido dañado: se guarda una copia aparte y se empieza de nuevo.
    await fs.copyFile(archivo, `${archivo}.danado`).catch(() => {})
    return null
  }
}

export async function leerAjustes(): Promise<Ajustes> {
  return completar(await leerJson<Partial<Ajustes>>(enDatos('ajustes.json')))
}

/** Completa lo que falte y descarta lo que no tenga el tipo esperado: sirve también para ajustes importados. */
export function completar(g: Partial<Ajustes> | null): Ajustes {
  const a = { ...AJUSTES_INICIALES, opciones: { ...AJUSTES_INICIALES.opciones } }
  const pasar = (hacia: Record<string, unknown>, desde: unknown): void => {
    if (!desde || typeof desde !== 'object') return
    for (const [k, v] of Object.entries(desde)) {
      if (k === 'opciones' || !(k in hacia)) continue
      if (typeof v === typeof hacia[k] && Array.isArray(v) === Array.isArray(hacia[k])) hacia[k] = v
    }
  }
  pasar(a as unknown as Record<string, unknown>, g)
  pasar(a.opciones as unknown as Record<string, unknown>, g?.opciones)
  a.estilosPropios = a.estilosPropios.filter(esEstilo)
  a.opciones.estilos = a.opciones.estilos.filter((e) => typeof e?.id === 'string' && [1, 2, 3].includes(e.intensidad))
  a.recientes = a.recientes.filter((r) => typeof r === 'string')
  a.confiables = a.confiables.filter((r) => typeof r === 'string')
  a.escala = Math.min(150, Math.max(80, Math.round(a.escala) || 100))
  if (!['rapida', 'completa', 'maxima'].includes(a.revision)) a.revision = 'completa'
  if (a.opciones.destino !== 'chat') a.opciones.destino = 'code'
  a.limiteGasto = Math.max(0, a.limiteGasto || 0)
  a.carpetaProyecto = nombreDeCarpeta(a.carpetaProyecto.trim())
  return a
}

/** El nombre de la carpeta se usa para escribir en disco: solo se acepta un nombre simple. */
export const nombreDeCarpeta = (n: string): string =>
  /^[\p{L}\p{N}_-][\p{L}\p{N} ._-]{0,40}$/u.test(n) && !/[. ]$/.test(n) ? n : AJUSTES_INICIALES.carpetaProyecto

export async function guardarAjustes(a: Ajustes): Promise<Ajustes> {
  const limpio = completar(a)
  await escribir(enDatos('ajustes.json'), JSON.stringify(limpio, null, 2))
  return limpio
}

export async function leerModelos(): Promise<{ modelos: Modelo[]; aviso?: string }> {
  const archivo = enDatos('modelos.json')
  if (!(await fs.stat(archivo).catch(() => null))) return { modelos: MODELOS }
  const lista = await leerJson<unknown>(archivo)
  if (Array.isArray(lista) && lista.length && lista.every(esModelo)) return { modelos: lista }
  return { modelos: MODELOS, aviso: 'modelos.json tiene un error, así que se usan los modelos originales.' }
}

export async function prepararArchivoDeModelos(): Promise<string> {
  const archivo = enDatos('modelos.json')
  if (!(await fs.stat(archivo).catch(() => null))) await escribir(archivo, JSON.stringify(MODELOS, null, 2))
  return archivo
}

// --- Clave de API: cifrada con la cuenta de Windows, nunca vuelve a la ventana ---

export async function guardarClave(clave: string): Promise<void> {
  if (!clave) return void (await fs.rm(enDatos('clave.bin'), { force: true }))
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows no permite cifrar la clave en este momento, así que no se guardó.')
  await escribir(enDatos('clave.bin'), safeStorage.encryptString(clave))
}

export async function leerClave(): Promise<string | null> {
  try {
    return safeStorage.decryptString(await fs.readFile(enDatos('clave.bin')))
  } catch {
    return null
  }
}

// --- Borrador en curso ---

export const guardarBorrador = (b: { carpeta: string | null; borrador: Borrador }): Promise<void> =>
  escribir(enDatos('borrador.json'), JSON.stringify(b))
export async function leerBorrador(): Promise<{ carpeta: string | null; borrador: Borrador } | null> {
  const b = await leerJson<{ carpeta: string | null; borrador: Borrador }>(enDatos('borrador.json'))
  if (!b?.borrador?.opciones) return null
  return {
    ...b,
    borrador: { ...b.borrador, opciones: { ...AJUSTES_INICIALES.opciones, ...b.borrador.opciones }, textos: { ...textosVacios(), ...b.borrador.textos } }
  }
}

// --- Historial comprimido, un archivo por proyecto ---

const clavePropia = (carpeta: string): string => createHash('sha256').update(carpeta.toLowerCase()).digest('hex').slice(0, 20)
const archivoDeHistorial = (carpeta: string): string => enDatos('historial', `${clavePropia(carpeta)}.json.gz`)

async function abrirHistorial(archivo: string): Promise<ConsignaGuardada[]> {
  const datos = await leerSiExiste(archivo)
  if (!datos) return []
  try {
    return JSON.parse((await descomprimir(datos)).toString('utf8'))
  } catch {
    // Dañado: se aparta en vez de pisarlo, para no perder lo que se pueda recuperar.
    await fs.rename(archivo, `${archivo}.${Date.now()}.danado`).catch(() => {})
    return []
  }
}

export async function leerHistorial(carpeta: string | null): Promise<ConsignaGuardada[]> {
  let archivos: string[]
  if (carpeta !== null) archivos = [archivoDeHistorial(carpeta)]
  else {
    const nombres = await fs.readdir(enDatos('historial')).catch(() => [] as string[])
    archivos = nombres.filter((n) => n.endsWith('.json.gz')).map((n) => enDatos('historial', n))
  }
  const todas = (await Promise.all(archivos.map(abrirHistorial))).flat()
  return todas.sort((a, b) => b.fecha.localeCompare(a.fecha))
}

let filaHistorial: Promise<unknown> = Promise.resolve()
function cambiarHistorial(carpeta: string, cambio: (h: ConsignaGuardada[]) => ConsignaGuardada[]): Promise<void> {
  const tarea = filaHistorial.catch(() => {}).then(async () => {
    const archivo = archivoDeHistorial(carpeta)
    await escribir(archivo, await comprimir(JSON.stringify(cambio(await abrirHistorial(archivo)))))
  })
  filaHistorial = tarea
  return tarea
}

// --- Archivos legibles dentro del proyecto ---

const dosCifras = (n: number): string => String(n).padStart(2, '0')
const dia = (d: Date): string => `${d.getFullYear()}-${dosCifras(d.getMonth() + 1)}-${dosCifras(d.getDate())}`
const hora = (d: Date): string => `${dosCifras(d.getHours())}:${dosCifras(d.getMinutes())}`

export const apodo = (texto: string): string =>
  texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 48)
    .replace(/^-+|-+$/g, '') || 'consigna'

const NOMBRE_RESULTADO: Record<Resultado, string> = {
  'sin-probar': 'sin probar',
  funciono: 'funcionó',
  'a-medias': 'funcionó a medias',
  'no-funciono': 'no funcionó'
}

async function carpetaPropia(carpeta: string, a: Ajustes): Promise<string> {
  const propia = path.join(carpeta, nombreDeCarpeta(a.carpetaProyecto))
  await fs.mkdir(path.join(propia, 'prompts'), { recursive: true })
  const ignorar = path.join(propia, '.gitignore')
  if (a.ocultarDeGit && !(await fs.stat(ignorar).catch(() => null))) await fs.writeFile(ignorar, '*\n')
  return propia
}

async function anotar(propia: string, linea: string): Promise<void> {
  const archivo = path.join(propia, 'actividad.md')
  if (!(await fs.stat(archivo).catch(() => null))) await fs.writeFile(archivo, '# Actividad\n\n')
  const ahora = new Date()
  await fs.appendFile(archivo, `- ${dia(ahora)} ${hora(ahora)}: ${linea}\n`)
}

const enCabecera = (c: ConsignaGuardada): string =>
  [
    '---',
    `titulo: ${JSON.stringify(c.titulo)}`,
    `fecha: ${c.fecha}`,
    `modelo: ${c.modelo}`,
    `estilos: [${c.estilos.join(', ')}]`,
    `resultado: ${NOMBRE_RESULTADO[c.resultado]}`,
    '---',
    '',
    c.prompt,
    ''
  ].join('\n')

/** Las notas viven en el proyecto. Si elegiste no crear carpetas ahí, quedan en los datos de la app. */
const archivoDeNotas = (carpeta: string, a: Ajustes): string =>
  a.guardarEnProyecto ? path.join(carpeta, nombreDeCarpeta(a.carpetaProyecto), 'contexto.md') : enDatos('notas', `${clavePropia(carpeta)}.md`)

export async function leerNotas(carpeta: string, a: Ajustes): Promise<string> {
  const otra = archivoDeNotas(carpeta, { ...a, guardarEnProyecto: !a.guardarEnProyecto })
  const texto = ((await leerSiExiste(archivoDeNotas(carpeta, a))) ?? (await leerSiExiste(otra)))?.toString('utf8') ?? ''
  return texto.replace(/^\uFEFF/, '')
}

export async function guardarNotas(carpeta: string, notas: string, a: Ajustes): Promise<void> {
  if (a.guardarEnProyecto) await carpetaPropia(carpeta, a)
  await escribir(archivoDeNotas(carpeta, a), notas)
}

export async function guardarEjecucionEnProyecto(e: Ejecucion, a: Ajustes): Promise<void> {
  const propia = await carpetaPropia(e.carpeta, a)
  const inicio = new Date(e.inicio)
  const ESTADO = { lista: 'terminó', fallo: 'falló', cancelada: 'se detuvo', 'en-curso': 'sigue', espera: 'sigue' }
  const lineas = e.pasos.map((p) => (p.tipo === 'texto' ? p.texto : p.tipo === 'usuario' ? `> ${p.texto.replaceAll('\n', '\n> ')}` : `- ${p.texto}`))
  await escribir(
    path.join(propia, 'ejecuciones', `${dia(inicio)}-${hora(inicio).replace(':', '')}-${apodo(e.titulo).slice(0, 30)}.md`),
    ['---', `titulo: ${JSON.stringify(e.titulo)}`, `fecha: ${inicio.toISOString()}`, `modelo: ${e.modelo}`, `estado: ${ESTADO[e.estado]}`, ...(e.sesion ? [`sesion: ${e.sesion}`] : []), '---', '', '## Pedido', '', e.prompt, '', '## Qué hizo', '', ...lineas, ''].join('\n')
  )
  await anotar(propia, `la ejecución de "${e.titulo}" ${ESTADO[e.estado]}.`)
}

// --- Conversación con el asistente, una por proyecto ---

const archivoDeCharla = (carpeta: string | null): string => enDatos('asistente', `${clavePropia(carpeta ?? '')}.json`)
export const leerCharla = async (carpeta: string | null): Promise<MensajeAsistente[]> =>
  (await leerJson<MensajeAsistente[]>(archivoDeCharla(carpeta))) ?? []
export const guardarCharla = (carpeta: string | null, m: MensajeAsistente[]): Promise<void> =>
  escribir(archivoDeCharla(carpeta), JSON.stringify(m.slice(-80)))

export async function guardarConsigna(
  carpeta: string | null,
  borrador: Borrador,
  prompt: string,
  a: Ajustes
): Promise<ConsignaGuardada> {
  const ahora = new Date()
  const titulo = (borrador.textos.objetivo || borrador.pedido).trim().split('\n')[0].slice(0, 120) || 'Consigna sin título'
  const c: ConsignaGuardada = {
    id: randomUUID(),
    titulo,
    fecha: ahora.toISOString(),
    carpeta: carpeta ?? '',
    archivo: '',
    modelo: borrador.opciones.modelo,
    estilos: borrador.opciones.estilos.map((e) => e.id),
    resultado: 'sin-probar',
    borrador: { ...borrador, versiones: undefined },
    prompt
  }
  if (carpeta && a.guardarEnProyecto) {
    const propia = await carpetaPropia(carpeta, a)
    const base = `${dia(ahora)}-${apodo(titulo)}`
    for (let i = 1; !c.archivo; i++) {
      const archivo = path.join(propia, 'prompts', i === 1 ? `${base}.md` : `${base}-${i}.md`)
      try {
        await fs.writeFile(archivo, enCabecera(c), { flag: 'wx' })
        c.archivo = archivo
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e
      }
    }
    await anotar(propia, `se guardó "${titulo}" en prompts/${path.basename(c.archivo)}.`)
  }
  await cambiarHistorial(c.carpeta, (h) => [c, ...h])
  return c
}

export async function calificar(carpeta: string, id: string, resultado: Resultado, comentario?: string): Promise<void> {
  let cambiada: ConsignaGuardada | undefined
  let mismo = false
  await cambiarHistorial(carpeta, (h) => h.map((c) => {
    if (c.id !== id) return c
    mismo = c.resultado === resultado
    return (cambiada = { ...c, resultado, ...(comentario !== undefined && { comentario: comentario.trim().slice(0, 1000) }) })
  }))
  if (!cambiada?.archivo || mismo) return
  // Solo se toca la línea del resultado: si editaste el archivo a mano, tus cambios quedan.
  const actual = await fs.readFile(cambiada.archivo, 'utf8').catch(() => null)
  if (actual === null) return
  await escribir(cambiada.archivo, actual.replace(/^resultado: .*$/m, `resultado: ${NOMBRE_RESULTADO[resultado]}`))
  await anotar(path.dirname(path.dirname(cambiada.archivo)), `"${cambiada.titulo}" ${NOMBRE_RESULTADO[resultado]}.`)
}

/** Quita la consigna del historial. El archivo del proyecto queda, porque es tuyo. */
export const borrarConsigna = (carpeta: string, id: string): Promise<void> => cambiarHistorial(carpeta, (h) => h.filter((c) => c.id !== id))
