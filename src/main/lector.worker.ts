/**
 * Lector en segundo plano: abre chats, mantiene el índice de búsqueda y analiza proyectos.
 * Vive en otro hilo para que la ventana nunca se trabe, aunque un chat pese cientos de MB.
 */
import { DatabaseSync } from 'node:sqlite'
import { parentPort, workerData } from 'node:worker_threads'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { ArchivoProyecto, Chat, Hallado, MensajeChat } from '../shared/tipos'
import { ocultarSecretos } from '../shared/secretos'
import { analizar } from './analisis'
import { esDocumento } from './documentos'
import { leerTexto } from './proyecto'
import { comoChat, leerChat, ordenar, perteneceA, sesiones } from './chats'

const VERSION = 1
const POR_MENSAJE = 12_000
let base: DatabaseSync | null = null

function abrirBase(): DatabaseSync {
  if (base) return base
  const crear = (): DatabaseSync => {
    const d = new DatabaseSync(workerData.archivo as string, { timeout: 3000 })
    try {
      preparar(d)
      return d
    } catch (e) {
      // Windows no deja borrar un archivo abierto: hay que soltarlo antes de rehacerlo.
      d.close()
      throw e
    }
  }
  const preparar = (d: DatabaseSync): void => {
    d.exec('pragma journal_mode = wal; pragma synchronous = normal; pragma cache_size = -4000;')
    const { user_version: v } = d.prepare('pragma user_version').get() as { user_version: number }
    if (v !== VERSION) {
      d.exec(`drop table if exists chats; drop table if exists partes;
        create table chats(id text primary key, titulo text, carpeta text, fecha integer, tamano integer);
        create virtual table partes using fts5(chat unindexed, autor unindexed, texto, tokenize = 'unicode61 remove_diacritics 2');
        pragma user_version = ${VERSION};`)
    }
  }
  return (base = crear())
}

async function prepararBase(): Promise<DatabaseSync> {
  try {
    return abrirBase()
  } catch {
    // El índice es una copia: si se daña, se rehace desde los chats.
    for (const s of ['', '-wal', '-shm']) await fs.rm(`${workerData.archivo}${s}`, { force: true })
    return abrirBase()
  }
}

let poniendoAlDia: Promise<number> | null = null
/** Agrega al índice solo los chats nuevos o que cambiaron. */
function indexar(): Promise<number> {
  return (poniendoAlDia ??= (async () => {
    const d = await prepararBase()
    const vistos = new Map(
      (d.prepare('select id, fecha, tamano from chats').all() as { id: string; fecha: number; tamano: number }[]).map((c) => [c.id, c])
    )
    const guardar = d.prepare('insert or replace into chats values (?, ?, ?, ?, ?)')
    const borrar = d.prepare('delete from partes where chat = ?')
    const sumar = d.prepare('insert into partes(chat, autor, texto) values (?, ?, ?)')
    let cambios = 0
    for (const s of await sesiones()) {
      const previo = vistos.get(s.sessionId)
      if (previo && previo.fecha === s.lastModified && previo.tamano === (s.fileSize ?? 0)) continue
      const mensajes = await leerChat(s.sessionId, s.cwd).catch(() => null)
      if (!mensajes) continue
      d.exec('begin')
      try {
        if (previo) borrar.run(s.sessionId)
        for (const m of mensajes) sumar.run(s.sessionId, m.autor, ocultarSecretos(m.texto.slice(0, POR_MENSAJE)).texto)
        guardar.run(s.sessionId, comoChat(s, null).titulo, s.cwd ?? '', s.lastModified, s.fileSize ?? 0)
        d.exec('commit')
        cambios++
      } catch (e) {
        d.exec('rollback')
        throw e
      }
    }
    return cambios
  })().finally(() => (poniendoAlDia = null)))
}

const metodos = {
  async listarChats(carpeta: string | null, conIndice: boolean): Promise<Chat[]> {
    const vivos = (await sesiones()).map((s) => comoChat(s, carpeta))
    if (!conIndice) return ordenar(vivos)
    const ids = new Set(vivos.map((c) => c.id))
    const viejos = ((await prepararBase()).prepare('select id, titulo, carpeta, fecha from chats').all() as unknown as Chat[])
      .filter((c) => !ids.has(c.id))
      .map((c) => ({ ...c, delProyecto: perteneceA(c.carpeta, carpeta), soloIndice: true }))
    return ordenar([...vivos, ...viejos])
  },
  async leerChat(id: string, cwd?: string): Promise<MensajeChat[]> {
    const vivo = await leerChat(id, cwd).catch(() => [])
    if (vivo.length) return vivo
    return (await prepararBase()).prepare('select autor, texto from partes where chat = ? order by rowid').all(id) as unknown as MensajeChat[]
  },
  indexar,
  async buscar(texto: string, carpeta: string | null, maximo: number): Promise<Hallado[]> {
    // Cada palabra se busca como prefijo y entre comillas, para que ningún símbolo se tome como orden.
    const palabras = texto.match(/[\p{L}\p{N}_]+/gu)?.slice(0, 8) ?? []
    if (!palabras.length) return []
    const d = await prepararBase()
    const filas = d
      .prepare(`select p.chat as id, snippet(partes, 2, char(1), char(2), '…', 22) as fragmento, c.titulo, c.carpeta, c.fecha
        from partes p join chats c on c.id = p.chat where partes match ? order by rank limit 400`)
      .all(palabras.map((p) => `"${p}"*`).join(' ')) as unknown as Hallado[]
    const vistos = new Set<string>()
    const salida: Hallado[] = []
    for (const f of filas) {
      if (vistos.has(f.id) || (carpeta && !perteneceA(f.carpeta, carpeta))) continue
      vistos.add(f.id)
      salida.push({ ...f, tipo: 'chat' })
      if (salida.length >= maximo) break
    }
    return salida
  },
  async borrarIndice(): Promise<void> {
    await poniendoAlDia?.catch(() => {})
    base?.close()
    base = null
    for (const s of ['', '-wal', '-shm']) await fs.rm(`${workerData.archivo}${s}`, { force: true })
  },
  async buscarEnArchivos(carpeta: string, archivos: ArchivoProyecto[], texto: string, maximo: number): Promise<{ ruta: string; linea: number; texto: string }[]> {
    const buscado = texto.toLowerCase()
    const salida: { ruta: string; linea: number; texto: string }[] = []
    for (const a of archivos) {
      if (a.tamano > 1_000_000) continue
      const contenido = await (esDocumento(a.ruta) ? leerTexto(carpeta, a.ruta, 400_000).then((r) => r.texto) : fs.readFile(path.join(carpeta, a.ruta), 'utf8')).catch(() => '')
      if (!contenido.toLowerCase().includes(buscado) || contenido.slice(0, 2000).includes('\0')) continue
      let enEste = 0
      for (const [i, l] of contenido.split('\n').entries()) {
        if (!l.toLowerCase().includes(buscado)) continue
        salida.push({ ruta: a.ruta, linea: i + 1, texto: ocultarSecretos(l.trim().slice(0, 240)).texto })
        if (salida.length >= maximo) return salida
        if (++enEste >= 5) break
      }
    }
    return salida
  },
  analizar
}
export type Metodos = typeof metodos

parentPort!.on('message', async ({ id, metodo, args }: { id: number; metodo: keyof Metodos; args: unknown[] }) => {
  try {
    const dato = await (metodos[metodo] as (...a: unknown[]) => Promise<unknown>)(...args)
    parentPort!.postMessage({ id, dato })
  } catch (e) {
    parentPort!.postMessage({ id, error: e instanceof Error ? e.message : String(e) })
  }
})
