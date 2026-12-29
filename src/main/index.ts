import { app, BrowserWindow, clipboard, dialog, ipcMain, nativeTheme, screen, shell } from 'electron'
import { existsSync, promises as fs, readFileSync } from 'node:fs'
import { enableCompileCache } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import type { Api, Avisos } from '../shared/api'
import { textoFinal } from '../shared/prompt'
import type { Ajustes, Borrador, Conexion, Esfuerzo, MensajeAsistente, Proyecto } from '../shared/tipos'
import { armarPedido, pedidoParaChat, revisionParaChat, SISTEMA_ASISTENTE, type Investigacion } from '../shared/pedido'
import { buscarModelo, estimarTokens } from '../shared/modelos'
import { ocultarSecretos } from '../shared/secretos'
import * as actividad from './actividad'
import * as almacen from './almacen'
import { abrirEnTerminal, conexion, iniciarSesion } from './conexion'
import * as ejecuciones from './ejecuciones'
import { trabajar, type Encargo } from './equipo'
import { herramientasDelAsistente } from './herramientas'
import { lector } from './lector'
import { reunirMaterial, type FuenteDeChats } from './material'
import { consultar } from './motor'
import * as obsidian from './obsidian'
import { abrirProyecto } from './proyecto'

if (process.env.CONSIGNA_DATOS) app.setPath('userData', process.env.CONSIGNA_DATOS)
if (!app.requestSingleInstanceLock()) app.exit()
enableCompileCache(path.join(app.getPath('userData'), 'cache-codigo'))
app.setAppUserModelId('ar.consigna.app')

// Hay que decidirlo antes de que arranque la ventana, por eso se lee acá y de forma directa.
const liviano = ((): boolean => {
  try {
    return JSON.parse(readFileSync(path.join(app.getPath('userData'), 'ajustes.json'), 'utf8')).liviano === true
  } catch {
    return almacen.AJUSTES_INICIALES.liviano
  }
})()
if (liviano) {
  app.disableHardwareAcceleration()
  app.commandLine.appendSwitch('disable-gpu-compositing')
}
// Funciones de navegador que esta app no usa y que ocupan memoria.
app.commandLine.appendSwitch('disable-features', 'SpareRendererForSitePerProcess,HardwareMediaKeyHandling,MediaRouter,Translate,AutofillServerCommunication')
app.commandLine.appendSwitch('renderer-process-limit', '1')

let ventana: BrowserWindow | null = null
let armando: AbortController | null = null
let conformar: AbortController | null = null
let charlando: AbortController | null = null
let cerrando = false
let ventanaLista = (): void => {}
/** Solo se lee y escribe en carpetas que la persona eligió con el selector, ahora o antes. */
const permitidas = new Set<string>()
const abiertos = new Map<string, { proyecto: Proyecto; cuando: number }>()
const pagina = pathToFileURL(path.join(import.meta.dirname, '../renderer/index.html')).href

const avisar = <A extends keyof Avisos>(aviso: A, dato: Avisos[A]): void => {
  if (ventana && !ventana.isDestroyed()) ventana.webContents.send(aviso, dato)
}

const COLORES = { claro: { fondo: '#dbe5ee', tinta: '#14233b' }, oscuro: { fondo: '#0d1828', tinta: '#e6edf6' } }
const colores = (): (typeof COLORES)['claro'] => (nativeTheme.shouldUseDarkColors ? COLORES.oscuro : COLORES.claro)

function aplicar(a: Ajustes): void {
  nativeTheme.themeSource = a.tema === 'claro' ? 'light' : a.tema === 'oscuro' ? 'dark' : 'system'
  ventana?.webContents.setZoomFactor(a.escala / 100)
  actividad.usarRegistro(a.registrarActividad)
}

function exigir(carpeta: string | null): void {
  if (carpeta && !permitidas.has(carpeta)) throw new Error('Abrí esa carpeta desde la app antes de usarla.')
}
async function proyectoDe(carpeta: string | null): Promise<Proyecto | null> {
  exigir(carpeta)
  if (!carpeta) return null
  const listo = abiertos.get(carpeta)
  if (listo && Date.now() - listo.cuando < 20_000) return listo.proyecto
  const p = await abrirProyecto(carpeta, (await almacen.leerAjustes()).carpetaProyecto)
  abiertos.set(carpeta, { proyecto: p, cuando: Date.now() })
  return p
}

const fuente = (a: Ajustes): FuenteDeChats => ({
  listar: (carpeta) => lector('listarChats', carpeta, a.indexarChats),
  leer: (id, carpeta) => lector('leerChat', id, carpeta)
})

/** Consignas anteriores de este proyecto que ya se probaron: enseñan qué funciona acá. */
async function experienciaDe(carpeta: string | null, a: Ajustes): Promise<string> {
  if (!carpeta) return ''
  const probadas = (await almacen.leerHistorial(carpeta)).filter((c) => c.resultado !== 'sin-probar')
  const bien = probadas.filter((c) => c.resultado === 'funciono').slice(0, 2)
  const mal = probadas.filter((c) => c.resultado !== 'funciono').slice(0, 3)
  const contar = (c: (typeof probadas)[number], como: string): string => `${como}${c.comentario ? ` Según la persona: ${c.comentario}` : ''}\n${c.prompt.slice(0, 1200)}${c.prompt.length > 1200 ? ' [...]' : ''}`
  const texto = [...bien.map((c) => contar(c, 'Funcionó.')), ...mal.map((c) => contar(c, c.resultado === 'a-medias' ? 'Funcionó a medias.' : 'No funcionó.'))].join('\n\n---\n\n')
  return a.ocultarSecretos ? ocultarSecretos(texto).texto : texto
}

async function preparar(b: Borrador, carpeta: string | null) {
  const [a, { modelos }, proyecto] = await Promise.all([almacen.leerAjustes(), almacen.leerModelos(), proyectoDe(carpeta)])
  const [material, experiencia] = await Promise.all([reunirMaterial(b, carpeta, a.ocultarSecretos, fuente(a)), experienciaDe(carpeta, a)])
  return { a, modelos, proyecto, material, experiencia, pedido: armarPedido(b, proyecto, material.texto, modelos, a.estilosPropios, { experiencia }) }
}

async function conectado(a: Ajustes): Promise<Conexion & { activo: 'cuenta' | 'api' }> {
  let c = await conexion(a)
  if (c.activo === 'ninguno') c = await conexion(a, true)
  if (c.activo === 'ninguno') throw new Error('Todavía no hay conexión con Claude. Conectá tu cuenta o agregá una clave en Ajustes.')
  return c as Conexion & { activo: 'cuenta' | 'api' }
}

/** La última exploración: si se vuelve a armar lo mismo con más respuestas, no hace falta repetirla. */
let explorado: { clave: string; cuando: number; dato: Investigacion } | null = null

async function componerConClaude(tipo: Encargo['tipo'], b: Borrador, carpeta: string | null, instruccion = '') {
  armando?.abort()
  const control = (armando = new AbortController())
  const basta = (conformar = new AbortController())
  const inicio = Date.now()
  try {
    const { a, modelos, proyecto, material, experiencia } = await preparar(b, carpeta)
    const c = await conectado(a)
    control.signal.throwIfAborted()
    const redactor = buscarModelo(a.modeloGenerador, modelos)
    const clave = `${carpeta}|${b.pedido.trim()}`
    const r = await trabajar(
      {
        tipo, borrador: b, instruccion, proyecto, material: material.texto, experiencia, modelos, propios: a.estilosPropios, nivel: a.revision, explorar: a.explorar,
        previa: explorado?.clave === clave && Date.now() - explorado.cuando < 20 * 60_000 ? explorado.dato : null,
        herramientas: herramientasDelAsistente(proyecto, a, true), esfuerzo: a.esfuerzoGenerador, deAUno: a.liviano,
        quien: { redactor, explorador: buscarModelo(a.modeloExplorador, modelos), lectura: buscarModelo(b.opciones.modelo, modelos), contraste: buscarModelo(a.modeloContraste, modelos) }
      },
      {
        cancelar: control.signal, conformarse: basta.signal,
        avisar: (pasos) => avisar('equipo', pasos),
        escribiendo: (n) => avisar('avance', n),
        pedir: async (p) => {
          const x = await consultar(c.activo, c.claudeCode.ruta, {
            modelo: p.modelo, sistema: p.sistema, mensajes: [{ autor: 'usuario', texto: p.mensaje }], esfuerzo: p.esfuerzo, senal: p.senal, esquema: p.esquema,
            herramientas: p.herramientas, alEscribir: p.alEscribir, alConsultar: p.alConsultar
          }).catch(async (e) => Promise.reject(p.senal.aborted ? e : new Error(await explicar(e))))
          return { dato: x.dato as never, costo: x.costo }
        }
      }
    )
    if (r.investigacion) explorado = { clave, cuando: Date.now(), dato: r.investigacion }
    if (tipo === 'nueva') actividad.registrar('consigna.armada', { modelo: redactor.id, via: c.activo, costo: r.costo, ms: Date.now() - inicio, revision: a.revision, estado: r.informe.estado })
    else actividad.registrar('consigna.ajustada', { modelo: redactor.id, via: c.activo, costo: r.costo })
    return { respuesta: r.respuesta, informe: r.informe, costo: r.costo, via: c.activo }
  } catch (e) {
    if (control.signal.aborted) throw new Error('Cancelado.')
    throw e
  } finally {
    if (armando === control) armando = conformar = null
  }
}

async function elegir(opciones: Electron.OpenDialogOptions): Promise<string | null> {
  const r = await dialog.showOpenDialog(ventana!, opciones)
  return r.canceled ? null : (r.filePaths[0] ?? null)
}

const claveDeApi = async (c: Conexion): Promise<string | null> => (c.activo === 'cuenta' ? null : almacen.leerClave())
async function claudeParaEjecutar(a: Ajustes): Promise<{ ruta: string; clave: string | null }> {
  const c = await conexion(a)
  if (!c.claudeCode.instalado) throw new Error('Para ejecutar consignas hace falta tener Claude Code instalado. Está en Ajustes, en Conexión con Claude.')
  await conectado(a)
  return { ruta: c.claudeCode.ruta, clave: await claveDeApi(c) }
}

const ENLACES = {
  consola: 'https://platform.claude.com/settings/keys',
  instalar: 'https://code.claude.com/docs/en/setup',
  obsidian: 'https://obsidian.md/download'
}

type Manejadores = { [K in keyof Api]: (...args: Parameters<Api[K]>) => Promise<unknown> }
const manejadores: Manejadores = {
  async iniciar() {
    const [ajustes, m, borrador] = await Promise.all([almacen.leerAjustes(), almacen.leerModelos(), almacen.leerBorrador()])
    ajustes.recientes = ajustes.recientes.filter((r) => existsSync(r))
    ajustes.recientes.forEach((r) => permitidas.add(r))
    if (borrador?.carpeta && !permitidas.has(borrador.carpeta)) borrador.carpeta = null
    if (ajustes.indexarChats) setTimeout(() => void lector('indexar').catch(() => {}), ajustes.liviano ? 20_000 : 4000)
    return { ajustes, modelos: m.modelos, avisoModelos: m.aviso, borrador, version: app.getVersion(), obsidian: obsidian.obsidianInstalado() }
  },
  async listaParaCerrar() {
    ventanaLista()
  },
  conexion: async (forzar) => conexion(await almacen.leerAjustes(), forzar),

  async elegirCarpeta() {
    const c = await elegir({ title: 'Elegí la carpeta de tu proyecto', properties: ['openDirectory'] })
    if (c) permitidas.add(c)
    return c
  },
  async crearProyecto() {
    const r = await dialog.showSaveDialog(ventana!, { title: 'Elegí dónde crear el proyecto y qué nombre ponerle', buttonLabel: 'Crear carpeta', defaultPath: path.join(app.getPath('documents'), 'Proyecto nuevo'), properties: ['createDirectory'] })
    if (r.canceled || !r.filePath) return null
    await fs.mkdir(r.filePath, { recursive: true })
    permitidas.add(r.filePath)
    return r.filePath
  },
  async abrirProyecto(carpeta) {
    exigir(carpeta)
    const a = await almacen.leerAjustes()
    const [proyecto, notas] = await Promise.all([abrirProyecto(carpeta, a.carpetaProyecto), almacen.leerNotas(carpeta, a)])
    abiertos.clear()
    abiertos.set(carpeta, { proyecto, cuando: Date.now() })
    const ajustes = await almacen.guardarAjustes({ ...a, recientes: [carpeta, ...a.recientes.filter((r) => r !== carpeta)].slice(0, 12) })
    return { proyecto, notas, ajustes }
  },
  async analizar(carpeta) {
    abiertos.delete(carpeta)
    const p = (await proyectoDe(carpeta))!
    const r = await lector('analizar', carpeta, p.archivos, p.sinGuardar)
    actividad.registrar('proyecto.analizado', { hallazgos: r.hallazgos.length, ms: r.ms })
    return r
  },
  listarChats: async (carpeta) => lector('listarChats', carpeta, (await almacen.leerAjustes()).indexarChats),
  leerChat: (id, carpeta) => lector('leerChat', id, carpeta),
  async buscar(texto, carpeta) {
    const a = await almacen.leerAjustes()
    const palabras = texto.toLowerCase().split(/\s+/).filter(Boolean)
    if (!palabras.length) return []
    const consignas = (await almacen.leerHistorial(carpeta))
      .filter((c) => palabras.every((p) => c.prompt.toLowerCase().includes(p) || c.titulo.toLowerCase().includes(p)))
      .slice(0, 10)
      .map((c) => {
        const i = Math.max(0, c.prompt.toLowerCase().indexOf(palabras[0]) - 60)
        return { tipo: 'consigna' as const, id: c.id, titulo: c.titulo, carpeta: c.carpeta, fecha: Date.parse(c.fecha), fragmento: c.prompt.slice(i, i + 200).replace(/\s+/g, ' ') }
      })
    if (!a.indexarChats) return consignas
    await lector('indexar')
    return [...consignas, ...(await lector('buscar', texto, carpeta, 40))]
  },
  borrarIndice: () => lector('borrarIndice'),

  async reunirMaterial(b, carpeta) {
    exigir(carpeta)
    const a = await almacen.leerAjustes()
    return reunirMaterial(b, carpeta, a.ocultarSecretos, fuente(a))
  },
  generar: (b, carpeta) => componerConClaude('nueva', b, carpeta),
  ajustarConsigna: (b, carpeta, instruccion) => componerConClaude(instruccion.trim() ? 'ajuste' : 'revision', b, carpeta, instruccion),
  async conformarse() {
    conformar?.abort()
  },
  async cancelar() {
    armando?.abort()
  },
  async copiarPedido(b, carpeta) {
    const { material, pedido } = await preparar(b, carpeta)
    const texto = pedidoParaChat(pedido, b.opciones.destino)
    clipboard.writeText(texto)
    return { ...material, texto: '', tokens: estimarTokens(texto) }
  },
  async copiarRevision(b, carpeta) {
    const { a, modelos, pedido } = await preparar(b, carpeta)
    clipboard.writeText(revisionParaChat(b, pedido, textoFinal(b, { modelos, propios: a.estilosPropios })))
  },
  async copiar(texto, esConsigna) {
    clipboard.writeText(texto)
    if (esConsigna) actividad.registrar('consigna.copiada', {})
  },
  pegar: async () => clipboard.readText(),
  async anotarOrden() {
    actividad.registrar('consigna.ordenada', {})
  },

  async leerCharla(carpeta) {
    exigir(carpeta)
    return almacen.leerCharla(carpeta)
  },
  async preguntar(texto, carpeta) {
    charlando?.abort()
    const control = (charlando = new AbortController())
    try {
      const [a, { modelos }, proyecto, previa] = await Promise.all([almacen.leerAjustes(), almacen.leerModelos(), proyectoDe(carpeta), almacen.leerCharla(carpeta)])
      const c = await conectado(a)
      const modelo = buscarModelo(a.modeloAsistente, modelos)
      const enCrudo = carpeta ? await almacen.leerNotas(carpeta, a) : ''
      const notas = a.ocultarSecretos ? ocultarSecretos(enCrudo).texto : enCrudo
      const contexto = [
        `Fecha: ${new Date().toISOString().slice(0, 10)}`,
        proyecto ? `Proyecto abierto: ${proyecto.nombre} (${proyecto.tecnologias.join(', ') || 'tecnología no reconocida'}, ${proyecto.archivos.length} archivos)` : 'No hay ningún proyecto abierto.',
        notas.trim() && `Notas de la persona sobre el proyecto:\n${notas.trim()}`
      ].filter(Boolean).join('\n')
      const consultas: string[] = []
      control.signal.throwIfAborted()
      const r = await consultar(c.activo, c.claudeCode.ruta, {
        modelo, sistema: SISTEMA_ASISTENTE, esfuerzo: 'medium', senal: control.signal, herramientas: herramientasDelAsistente(proyecto, a),
        mensajes: [...previa.slice(-12).map(({ autor, texto: t }) => ({ autor, texto: t })), { autor: 'usuario', texto: `<situacion>\n${contexto}\n</situacion>\n\n${texto}` }],
        alEscribir: (t) => avisar('escritura', { texto: t }),
        alConsultar: (q) => {
          if (consultas.at(-1) !== q) consultas.push(q)
          avisar('escritura', { consulta: q })
        }
      })
      const respuesta: MensajeAsistente = { autor: 'claude', texto: r.texto, consultas, costo: r.costo }
      await almacen.guardarCharla(carpeta, [...previa, { autor: 'usuario', texto }, respuesta])
      actividad.registrar('asistente.respondio', { modelo: modelo.id, via: c.activo, costo: r.costo, consultas: consultas.length })
      return respuesta
    } catch (e) {
      if (control.signal.aborted) throw new Error('Cancelado.')
      throw e
    } finally {
      if (charlando === control) charlando = null
    }
  },
  async callar() {
    charlando?.abort()
  },
  async borrarCharla(carpeta) {
    exigir(carpeta)
    await almacen.guardarCharla(carpeta, [])
  },

  async ejecutar(p) {
    exigir(p.carpeta)
    const a = await almacen.leerAjustes()
    if (!a.confiables.includes(p.carpeta)) throw new Error('Primero confirmá que confiás en esta carpeta.')
    if (!p.prompt.trim()) throw new Error('La consigna está vacía.')
    const { ruta, clave } = await claudeParaEjecutar(a)
    return ejecuciones.ejecutar(ruta, { ...p, esfuerzo: p.esfuerzo as Esfuerzo }, a, clave)
  },
  async confiar(carpeta) {
    exigir(carpeta)
    const a = await almacen.leerAjustes()
    return almacen.guardarAjustes({ ...a, confiables: [...new Set([...a.confiables, carpeta])] })
  },
  async continuar(id, mensaje) {
    const a = await almacen.leerAjustes()
    const e = (await ejecuciones.listarEjecuciones()).find((x) => x.id === id)
    exigir(e?.carpeta ?? null)
    const { ruta, clave } = await claudeParaEjecutar(a)
    return ejecuciones.continuar(ruta, id, mensaje, 'medium', a, clave)
  },
  async responderPermiso(id, r) {
    ejecuciones.responderPermiso(id, r)
  },
  async detener(id) {
    ejecuciones.detener(id)
  },
  listarEjecuciones: () => ejecuciones.listarEjecuciones(),
  async abrirEnTerminal(carpeta, prompt, modelo, esfuerzo) {
    exigir(carpeta)
    const c = await conexion(await almacen.leerAjustes())
    if (!c.claudeCode.instalado) throw new Error('Para esto hace falta tener Claude Code instalado. Está en Ajustes, en Conexión con Claude.')
    clipboard.writeText(prompt)
    abrirEnTerminal(c.claudeCode.ruta, carpeta, modelo, esfuerzo)
  },

  async guardarNotas(carpeta, notas) {
    exigir(carpeta)
    const a = await almacen.leerAjustes()
    await almacen.guardarNotas(carpeta, notas, a)
    if (a.boveda) await obsidian.copiarNotas(a.boveda, path.basename(carpeta), notas).catch(() => {})
  },
  async guardarConsigna(carpeta, b, prompt) {
    exigir(carpeta)
    const a = await almacen.leerAjustes()
    const c = await almacen.guardarConsigna(carpeta, b, prompt, a)
    // La consigna ya quedó guardada: si la bóveda no está disponible, se avisa sin dar por fallido el guardado.
    const sinBoveda = a.boveda ? await obsidian.copiarABoveda(a.boveda, carpeta ? path.basename(carpeta) : '', c).then(() => false, () => true) : false
    actividad.registrar('consigna.guardada', { modelo: c.modelo, estilos: c.estilos.filter((e) => !e.startsWith('propio-')) })
    return { ...c, sinBoveda }
  },
  leerHistorial: (carpeta) => almacen.leerHistorial(carpeta),
  calificar: (carpeta, id, r, comentario) => almacen.calificar(carpeta, id, r, comentario),
  borrarConsigna: (carpeta, id) => almacen.borrarConsigna(carpeta, id),
  async mostrarArchivo(ruta) {
    if (!(await almacen.leerHistorial(null)).some((c) => c.archivo === ruta)) throw new Error('Ese archivo no pertenece a una consigna guardada.')
    if (!existsSync(ruta)) throw new Error('Ese archivo ya no está en la carpeta del proyecto.')
    shell.showItemInFolder(ruta)
  },
  guardarBorrador: (carpeta, b) => almacen.guardarBorrador({ carpeta, borrador: b }),

  actividad: async (dias) => actividad.resumir(await almacen.leerHistorial(null), dias),
  borrarActividad: () => actividad.borrarActividad(),

  async guardarAjustes(a) {
    // Estas listas las maneja la app: la ventana no puede agregar carpetas por su cuenta.
    const { recientes, confiables, boveda, rutaClaude } = await almacen.leerAjustes()
    const g = await almacen.guardarAjustes({
      ...a, recientes, confiables: confiables.filter((c) => a.confiables.includes(c)), boveda: a.boveda ? boveda : '', rutaClaude: a.rutaClaude ? rutaClaude : ''
    })
    aplicar(g)
    if (!g.indexarChats) await lector('borrarIndice')
    return g
  },
  async exportarAjustes() {
    const r = await dialog.showSaveDialog(ventana!, { title: 'Guardar una copia de tus ajustes', defaultPath: path.join(app.getPath('documents'), 'ajustes-consigna.json'), filters: [{ name: 'Ajustes', extensions: ['json'] }] })
    if (r.canceled || !r.filePath) return false
    const { recientes: _r, confiables: _c, boveda: _b, rutaClaude: _p, ...propio } = await almacen.leerAjustes()
    await fs.writeFile(r.filePath, JSON.stringify(propio, null, 2))
    return true
  },
  async importarAjustes() {
    const archivo = await elegir({ title: 'Elegí una copia de ajustes', properties: ['openFile'], filters: [{ name: 'Ajustes', extensions: ['json'] }] })
    if (!archivo) return null
    let nuevo: Partial<Ajustes>
    try {
      nuevo = JSON.parse(await fs.readFile(archivo, 'utf8'))
    } catch {
      throw new Error('Ese archivo no es una copia de ajustes válida.')
    }
    const a = await almacen.leerAjustes()
    const g = await almacen.guardarAjustes({ ...a, ...almacen.completar(nuevo), recientes: a.recientes, confiables: a.confiables, boveda: a.boveda, rutaClaude: a.rutaClaude })
    aplicar(g)
    return g
  },
  async guardarClave(clave) {
    const limpia = String(clave).trim()
    if (limpia && !/^sk-ant-[\w-]{20,}$/.test(limpia)) throw new Error('Eso no parece una clave de API de Claude. Empieza con sk-ant-.')
    await almacen.guardarClave(limpia)
    return conexion(await almacen.leerAjustes())
  },
  async probarConexion() {
    await (await import('./claudeApi')).probarConexion()
  },
  async conectarCuenta() {
    const c = await conexion(await almacen.leerAjustes(), true)
    if (!c.claudeCode.instalado) throw new Error('Primero hay que instalar Claude Code.')
    iniciarSesion(c.claudeCode.ruta)
  },
  async elegirClaude() {
    const ruta = await elegir({ title: 'Elegí el programa claude.exe', properties: ['openFile'], filters: [{ name: 'Programa', extensions: ['exe'] }] })
    if (!ruta) return null
    if (path.basename(ruta).toLowerCase() !== 'claude.exe') throw new Error('Tiene que ser el archivo claude.exe.')
    await almacen.guardarAjustes({ ...(await almacen.leerAjustes()), rutaClaude: ruta })
    return ruta
  },
  async elegirBoveda() {
    const b = await elegir({ title: 'Elegí la carpeta de tu bóveda de Obsidian', properties: ['openDirectory', 'createDirectory'] })
    if (b) await almacen.guardarAjustes({ ...(await almacen.leerAjustes()), boveda: b })
    return b
  },
  async abrirBoveda() {
    const { boveda } = await almacen.leerAjustes()
    if (!boveda) throw new Error('Primero elegí la carpeta de tu bóveda.')
    await obsidian.abrirBoveda(boveda)
  },
  async editarModelos() {
    if (await shell.openPath(await almacen.prepararArchivoDeModelos())) throw new Error('No se pudo abrir modelos.json.')
  },
  async abrirEnlace(cual) {
    if (!Object.hasOwn(ENLACES, cual)) throw new Error('Enlace desconocido.')
    await shell.openExternal(ENLACES[cual])
  }
}

async function explicar(e: unknown): Promise<string> {
  const codigo = (e as NodeJS.ErrnoException)?.code
  if (codigo === 'EPERM' || codigo === 'EACCES') return 'Windows no dio permiso para usar esa carpeta.'
  if (codigo === 'ENOENT') return 'Esa carpeta o archivo ya no existe.'
  if (codigo === 'ENOSPC') return 'No queda espacio en el disco.'
  if (codigo === 'EBUSY') return 'Otro programa está usando ese archivo. Cerralo y volvé a intentarlo.'
  // Los errores de la API se reconocen por su forma: el nombre de la clase se pierde al compactar el código.
  if (e instanceof Error && 'status' in e && 'headers' in e) {
    const deApi = (await import('./claudeApi')).explicarApi(e)
    if (deApi) return deApi
  }
  return e instanceof Error ? e.message : 'Ocurrió un error inesperado.'
}

for (const [canal, f] of Object.entries(manejadores)) {
  ipcMain.handle(canal, async (evento, ...args) => {
    const origen = evento.senderFrame?.url ?? ''
    const propio = process.env.ELECTRON_RENDERER_URL ? origen.startsWith(process.env.ELECTRON_RENDERER_URL) : origen.split(/[?#]/)[0] === pagina
    if (!propio) return { ok: false, error: 'Origen no permitido.' }
    try {
      return { ok: true, dato: await (f as (...a: unknown[]) => Promise<unknown>)(...args) }
    } catch (e) {
      return { ok: false, error: await explicar(e) }
    }
  })
}
ejecuciones.alCambiar((e) => {
  avisar('ejecucion', e)
  if (ventana && !ventana.isFocused() && (e.estado === 'espera' || e.fin)) ventana.flashFrame(true)
})

interface Marco { x?: number; y?: number; width: number; height: number; maximizada?: boolean }
async function crearVentana(): Promise<void> {
  const a = await almacen.leerAjustes()
  aplicar(a)
  const archivoMarco = path.join(app.getPath('userData'), 'ventana.json')
  let marco: Marco = { width: 1440, height: 900 }
  try {
    const g = JSON.parse(await fs.readFile(archivoMarco, 'utf8')) as Marco
    const visible = screen.getAllDisplays().some(({ workArea: w }) => g.x! >= w.x - 50 && g.y! >= w.y - 10 && g.x! < w.x + w.width - 100 && g.y! < w.y + w.height - 100)
    marco = visible ? g : { width: g.width, height: g.height }
  } catch {
    // Primera vez: se usa el tamaño inicial.
  }
  const { fondo, tinta } = colores()
  const v = (ventana = new BrowserWindow({
    ...marco, minWidth: 900, minHeight: 600, show: false, title: 'Consigna', backgroundColor: fondo,
    titleBarStyle: 'hidden', titleBarOverlay: { color: fondo, symbolColor: tinta, height: 43 },
    webPreferences: {
      preload: path.join(import.meta.dirname, '../preload/index.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false,
      spellcheck: !a.liviano, v8CacheOptions: 'bypassHeatCheck'
    }
  }))
  v.setMenuBarVisibility(false)
  if (marco.maximizada) v.maximize()
  v.once('ready-to-show', () => v.show())
  v.on('focus', () => v.flashFrame(false))
  v.on('close', (evento) => {
    if (cerrando) return
    evento.preventDefault()
    if (ejecuciones.hayEnCurso()) {
      const seguir = dialog.showMessageBoxSync(v, {
        type: 'question', buttons: ['Seguir trabajando', 'Detener y cerrar'], defaultId: 0, cancelId: 0, title: 'Consigna',
        message: 'Claude está ejecutando una consigna', detail: 'Si cerrás ahora, se detiene. Los cambios que ya hizo quedan en el proyecto.'
      }) === 0
      if (seguir) return
    }
    cerrando = true
    const marcoFinal = JSON.stringify({ ...v.getNormalBounds(), maximizada: v.isMaximized() })
    v.hide()
    void (async () => {
      // La ventana guarda lo último que se escribió. Si no contesta, se cierra igual.
      await Promise.race([new Promise<void>((r) => ((ventanaLista = r), avisar('cerrando', null))), new Promise((r) => setTimeout(r, 2000))])
      await Promise.race([ejecuciones.detenerTodas(), new Promise((r) => setTimeout(r, 6000))])
      await Promise.allSettled([fs.writeFile(archivoMarco, marcoFinal), Promise.race([almacen.terminarEscrituras(), new Promise((r) => setTimeout(r, 3000))])])
      v.destroy()
      app.quit()
    })()
  })
  v.on('closed', () => {
    armando?.abort()
    charlando?.abort()
    ventana = null
  })
  v.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  v.webContents.on('will-navigate', (e) => e.preventDefault())
  v.webContents.on('did-finish-load', () => v.webContents.setZoomFactor(a.escala / 100))
  v.webContents.session.setPermissionRequestHandler((_w, _p, responder) => responder(false))
  v.webContents.on('render-process-gone', (_e, d) => {
    if (d.reason !== 'clean-exit') v.webContents.reload()
  })
  await v.loadURL(process.env.ELECTRON_RENDERER_URL ?? pagina)
}

nativeTheme.on('updated', () => {
  const { fondo, tinta } = colores()
  ventana?.setTitleBarOverlay({ color: fondo, symbolColor: tinta, height: 43 })
  ventana?.setBackgroundColor(fondo)
})
app.on('second-instance', () => {
  if (ventana?.isMinimized()) ventana.restore()
  ventana?.focus()
})
app.on('window-all-closed', () => app.quit())
void app.whenReady().then(crearVentana)
