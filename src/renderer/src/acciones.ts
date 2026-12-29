import type { Ajustes, Borrador, ConsignaGuardada, Esfuerzo, Informe, Opciones, PermisosEjecucion, RespuestaIA } from '../../shared/tipos'
import { SECCIONES } from '../../shared/tipos'
import { leerRespuestaDeChat } from '../../shared/pedido'
import { buscarModelo, esfuerzoRecomendado } from '../../shared/modelos'
import { armarSinIA, textoFinal, textosVacios } from '../../shared/prompt'
import { revisar } from '../../shared/revision'
import { verificacionSugerida } from '../../shared/tareas'
import { api, formatoDolares, pedir } from './comun'
import { poner, ver, type Aviso, type Vista } from './estado'

export const avisar = (texto: string, accion?: Aviso['accion']): void => poner({ aviso: { texto, accion } })
export async function intentar(f: () => Promise<unknown>): Promise<void> {
  try {
    await f()
  } catch (e) {
    avisar((e as Error).message)
  }
}

export const ir = (vista: Vista): void => poner({ vista, fuentes: false })
export const cambiar = (c: Partial<Borrador>): void => poner({ borrador: { ...ver().borrador, ...c } })
export const cambiarOpciones = (c: Partial<Opciones>): void => cambiar({ opciones: { ...ver().borrador.opciones, ...c } })
export const entorno = (): { modelos: ReturnType<typeof ver>['modelos']; propios: Ajustes['estilosPropios'] } => ({ modelos: ver().modelos, propios: ver().ajustes.estilosPropios })
export const promptActual = (): string => textoFinal(ver().borrador, entorno())

export const borradorNuevo = (opciones: Opciones, notas = ''): Borrador => ({
  id: crypto.randomUUID(), pedido: '', notas, textos: textosVacios(), apagadas: [], opciones, archivos: [], chats: [], preguntas: []
})

let turnoAjustes = 0
/** El cambio se ve al instante. Si no se pudo guardar, vuelve atrás y avisa. */
export async function guardarAjustes(c: Partial<Ajustes>): Promise<void> {
  const previos = ver().ajustes
  const turno = ++turnoAjustes
  poner({ ajustes: { ...previos, ...c } })
  const r = await api.guardarAjustes(ver().ajustes)
  if (turno === turnoAjustes) poner({ ajustes: r.ok ? r.dato : previos })
  if (!r.ok) return avisar(r.error)
  if ('motor' in c || 'rutaClaude' in c) await revisarConexion(true)
}
export async function revisarConexion(forzar = false): Promise<void> {
  const r = await api.conexion(forzar)
  if (r.ok) poner({ conexion: r.dato })
}

let ingreso = 0
export const esperandoIngreso = (): boolean => Date.now() - ingreso < 10 * 60_000 && !ver().conexion?.claudeCode.sesion
export const conectarCuenta = (): Promise<void> => intentar(async () => {
  await pedir(api.conectarCuenta())
  ingreso = Date.now()
  avisar('Se abrió una ventana para iniciar sesión. Al terminar, volvé a Consigna.')
})

// --- Proyecto ---

let notasGuardadas = ''
export async function abrirProyecto(carpeta: string, conservar = false): Promise<void> {
  await guardarNotas()
  const r = await pedir(api.abrirProyecto(carpeta))
  const b = ver().borrador
  const veniaDeOtro = !conservar && ver().proyecto !== null
  const existentes = new Set(r.proyecto.archivos.map((a) => a.ruta))
  notasGuardadas = r.notas
  poner({
    ajustes: r.ajustes,
    proyecto: r.proyecto,
    chats: null,
    escribiendo: null,
    borrador: {
      ...b,
      // Las notas escritas antes de abrir una carpeta pasan al proyecto si todavía no tiene.
      notas: r.notas || (veniaDeOtro ? '' : b.notas),
      archivos: conservar ? b.archivos.filter((a) => existentes.has(a)) : [],
      chats: conservar ? b.chats : []
    }
  })
  await Promise.all([cargarChats(), cargarCharla()])
}
/** Vuelve a mirar la carpeta: aparecen los archivos nuevos y las notas que se hayan editado con otro programa. */
let mirada = Date.now()
export async function actualizarProyecto(forzar = false): Promise<void> {
  const carpeta = ver().proyecto?.carpeta
  if (!carpeta || (!forzar && Date.now() - mirada < 15_000)) return
  mirada = Date.now()
  const r = await api.abrirProyecto(carpeta)
  if (!r.ok || ver().proyecto?.carpeta !== carpeta) return
  const sinCambios = ver().borrador.notas === notasGuardadas
  if (sinCambios && r.dato.notas !== notasGuardadas) {
    notasGuardadas = r.dato.notas
    cambiar({ notas: r.dato.notas })
  }
  poner({ proyecto: r.dato.proyecto })
}
export const elegirProyecto = (): Promise<void> => intentar(async () => {
  const c = await pedir(api.elegirCarpeta())
  if (c) await abrirProyecto(c)
})
export const crearProyecto = (): Promise<void> => intentar(async () => {
  const c = await pedir(api.crearProyecto())
  if (!c) return
  await abrirProyecto(c)
  avisar('Carpeta creada')
})
export async function cargarChats(): Promise<void> {
  const carpeta = ver().proyecto?.carpeta ?? null
  const r = await api.listarChats(carpeta)
  if ((ver().proyecto?.carpeta ?? null) === carpeta) poner({ chats: r.ok ? r.dato : [] })
}
export async function cargarCharla(): Promise<void> {
  const r = await api.leerCharla(ver().proyecto?.carpeta ?? null)
  if (r.ok) poner({ charla: r.dato })
}
export async function guardarNotas(): Promise<void> {
  const { proyecto, borrador } = ver()
  if (!proyecto || borrador.notas === notasGuardadas) return
  const { notas } = borrador
  await intentar(async () => {
    await pedir(api.guardarNotas(proyecto.carpeta, notas))
    notasGuardadas = notas
  })
}

// --- Consigna ---

const MAXIMO_VERSIONES = 10
/** Reemplaza las secciones. La versión anterior queda guardada, porque pisa lo que hayas editado a mano. */
export function aplicar(r: RespuestaIA, mensaje: string, como: string, informe?: Informe): void {
  const { borrador: previo, proyecto } = ver()
  const habia = SECCIONES.some((s) => previo.textos[s].trim())
  const textos = { ...textosVacios(), ...r.textos }
  if (!textos.verificacion.trim()) textos.verificacion = verificacionSugerida(proyecto, previo.opciones.idioma, previo.pedido)
  const respondidas = new Map(previo.preguntas.map((p) => [p.pregunta, p.respuesta]))
  poner({
    borrador: {
      ...previo, textos, informe, preguntas: r.preguntas.map((pregunta) => ({ pregunta, respuesta: respondidas.get(pregunta) ?? '' })),
      versiones: habia ? [{ nombre: `Antes de ${como}`, fecha: Date.now(), textos: previo.textos, preguntas: previo.preguntas, informe: previo.informe }, ...(previo.versiones ?? [])].slice(0, MAXIMO_VERSIONES) : previo.versiones
    },
    recien: Date.now()
  })
  const { textos: t, preguntas, informe: i, versiones } = previo
  avisar(mensaje, habia ? { nombre: 'Deshacer', hacer: () => cambiar({ textos: t, preguntas, informe: i, versiones }) } : undefined)
}
export function volverA(n: number): void {
  const v = ver().borrador.versiones?.[n]
  if (v) aplicar({ textos: v.textos, preguntas: v.preguntas.map((p) => p.pregunta) }, 'Versión recuperada', 'recuperar otra versión', v.informe)
}
const gasto = (costo: number, via: 'cuenta' | 'api'): string =>
  via === 'cuenta' && ver().conexion?.claudeCode.plan ? 'Usó tu plan de Claude.' : `Costó ${formatoDolares(costo)}.`

/** Si mientras Claude escribía se abrió otra consigna o proyecto, la respuesta no se aplica: pisaría algo ajeno. */
function sigueAbierta(id: string, carpeta: string | undefined): boolean {
  if (ver().borrador.id === id && ver().proyecto?.carpeta === carpeta) return true
  avisar('La respuesta era para la consigna anterior, así que no se aplicó a esta.')
  return false
}

export async function armar(): Promise<void> {
  if (ver().armando !== null || !ver().borrador.pedido.trim()) return
  const { borrador, proyecto } = ver()
  poner({ armando: 0, equipo: [] })
  try {
    const r = await pedir(api.generar(borrador, proyecto?.carpeta ?? null))
    if (!sigueAbierta(borrador.id, proyecto?.carpeta)) return
    aplicar(r.respuesta, `Consigna armada. ${gasto(r.costo, r.via)}`, 'volver a armar', r.informe)
    if (ver().ajustes.ejecutarSolo) await ejecutarSola()
  } catch (e) {
    avisar((e as Error).message)
  } finally {
    poner({ armando: null })
  }
}
async function ejecutarSola(): Promise<void> {
  const { proyecto, borrador, ajustes } = ver()
  if (!proyecto) return avisar('No se ejecutó sola porque no hay ningún proyecto abierto.')
  if (borrador.informe?.estado === 'dudas' || borrador.informe?.estado === 'cortada') return avisar('No se ejecutó sola: la revisión dejó algo sin resolver.')
  if (borrador.preguntas.length) return avisar('No se ejecutó sola: Claude dejó preguntas para afinarla.')
  if (revisar(borrador, proyecto, entorno()).some((o) => o.nivel === 'falta')) return avisar('No se ejecutó sola: revisá los avisos de la hoja.')
  if (!ajustes.confiables.includes(proyecto.carpeta)) return poner({ lanzar: true })
  await ejecutar(ajustes.permisos)
}
export async function ajustar(instruccion: string): Promise<boolean> {
  if (ver().armando !== null) return false
  const { borrador, proyecto } = ver()
  poner({ armando: 0, equipo: [] })
  try {
    const r = await pedir(api.ajustarConsigna(borrador, proyecto?.carpeta ?? null, instruccion))
    if (!sigueAbierta(borrador.id, proyecto?.carpeta)) return false
    aplicar(r.respuesta, `${instruccion.trim() ? 'Consigna ajustada' : 'Consigna revisada'}. ${gasto(r.costo, r.via)}`, instruccion.trim() ? `ajustar: ${instruccion.trim().slice(0, 60)}` : 'la revisión', r.informe)
    return true
  } catch (e) {
    avisar((e as Error).message)
    return false
  } finally {
    poner({ armando: null })
  }
}
export function ordenarSinIA(): void {
  const { borrador, proyecto } = ver()
  if (!borrador.pedido.trim()) return
  aplicar({ textos: armarSinIA(borrador, proyecto), preguntas: [] }, 'Pedido ordenado. Revisá cada sección y completá lo que falte.', 'ordenar sin IA')
  void api.anotarOrden()
}
export const copiarPedido = (): Promise<void> => intentar(async () => {
  await pedir(api.copiarPedido(ver().borrador, ver().proyecto?.carpeta ?? null))
  poner({ esperandoChat: true })
})
export const copiarRevision = (): Promise<void> => intentar(async () => {
  await pedir(api.copiarRevision(ver().borrador, ver().proyecto?.carpeta ?? null))
  poner({ esperandoChat: true })
})
export const pegarRespuesta = (): Promise<void> => intentar(async () => {
  const r = leerRespuestaDeChat(await pedir(api.pegar()))
  if (!r) throw new Error('Lo que copiaste no tiene las secciones. Copiá la respuesta completa de Claude, desde <objetivo>.')
  aplicar(r, 'Consigna armada', 'pegar la respuesta')
  poner({ esperandoChat: false })
})
export function empezarOtra(): void {
  if (ver().armando !== null) return
  const { borrador: previo, ajustes } = ver()
  poner({ borrador: borradorNuevo(ajustes.opciones, previo.notas), esperandoChat: false, vista: 'armar' })
  avisar('Consigna nueva', { nombre: 'Deshacer', hacer: () => poner({ borrador: previo }) })
}
export const copiar = (texto: string, mensaje: string, esConsigna = false): Promise<void> => intentar(async () => {
  await pedir(api.copiar(texto, esConsigna))
  avisar(mensaje)
})
export async function copiarConsigna(): Promise<void> {
  const p = promptActual()
  if (p) await copiar(p, 'Consigna copiada', true)
}
export const guardarConsigna = (): Promise<void> => intentar(async () => {
  const prompt = promptActual()
  if (!prompt) return
  const { proyecto, borrador, ajustes } = ver()
  const c = await pedir(api.guardarConsigna(proyecto?.carpeta ?? null, borrador, prompt))
  const donde = c.archivo ? `Guardada en ${ajustes.carpetaProyecto}/prompts` : 'Guardada en la app'
  avisar(c.sinBoveda ? `${donde}, pero no se pudo copiar a la bóveda` : donde)
})
export const retomar = (c: ConsignaGuardada): Promise<void> => intentar(async () => {
  if (c.carpeta && c.carpeta !== ver().proyecto?.carpeta) await abrirProyecto(c.carpeta)
  const { borrador, ajustes } = ver()
  poner({
    borrador: { ...c.borrador, opciones: { ...ajustes.opciones, ...c.borrador.opciones }, id: crypto.randomUUID(), notas: borrador.notas },
    vista: 'armar'
  })
  avisar('Consigna abierta')
})
/** Lleva un pedido sugerido por el asistente o el análisis a la vista de armado. */
export function usarPedido(pedido: string, estilo?: string): void {
  const { borrador: previo, ajustes } = ver()
  const opciones = estilo ? { ...ajustes.opciones, estilos: [{ id: estilo, intensidad: 2 as const }] } : previo.opciones
  poner({ borrador: { ...borradorNuevo(opciones, previo.notas), pedido }, vista: 'armar', esperandoChat: false })
  avisar('Pedido listo para armar', { nombre: 'Deshacer', hacer: () => poner({ borrador: previo }) })
}

// --- Ejecuciones ---

export const esfuerzoActual = (): Esfuerzo =>
  esfuerzoRecomendado(buscarModelo(ver().borrador.opciones.modelo, ver().modelos), ver().borrador.opciones.estilos, ver().ajustes.estilosPropios)

export const pedirEjecucion = (): void => {
  if (ver().borrador.opciones.destino === 'chat') return avisar('Esta consigna es para un chat. Copiala y pegala ahí.')
  if (!promptActual()) return avisar('Primero armá una consigna.')
  if (!ver().proyecto) return avisar('Abrí la carpeta donde tiene que trabajar Claude.', { nombre: 'Abrir carpeta', hacer: () => void elegirProyecto() })
  poner({ lanzar: true })
}
export const ejecutar = (permisos: PermisosEjecucion): Promise<void> => intentar(async () => {
  const { borrador, proyecto, ajustes } = ver()
  if (!ajustes.confiables.includes(proyecto!.carpeta)) poner({ ajustes: await pedir(api.confiar(proyecto!.carpeta)) })
  const e = await pedir(api.ejecutar({
    carpeta: proyecto!.carpeta, prompt: promptActual(), permisos, modelo: borrador.opciones.modelo, esfuerzo: esfuerzoActual(),
    titulo: (borrador.textos.objetivo || borrador.pedido).trim().split('\n')[0].slice(0, 120)
  }))
  poner({ ejecuciones: [e, ...ver().ejecuciones.filter((x) => x.id !== e.id)], ejecucion: e.id, vista: 'ejecutar', lanzar: false })
})

// --- Asistente ---

let turnoPregunta = 0
export async function preguntar(texto: string): Promise<void> {
  const limpio = texto.trim()
  if (!limpio || ver().escribiendo) return
  const carpeta = ver().proyecto?.carpeta ?? null
  const previa = ver().charla
  const turno = ++turnoPregunta
  poner({ charla: [...previa, { autor: 'usuario', texto: limpio }], escribiendo: { texto: '', consultas: [] }, vista: 'asistente' })
  try {
    const r = await pedir(api.preguntar(limpio, carpeta))
    if ((ver().proyecto?.carpeta ?? null) === carpeta) poner({ charla: [...ver().charla, r] })
  } catch (e) {
    if (turno !== turnoPregunta) return
    if ((ver().proyecto?.carpeta ?? null) === carpeta) poner({ charla: previa })
    avisar((e as Error).message, { nombre: 'Reintentar', hacer: () => void preguntar(limpio) })
  } finally {
    if (turno === turnoPregunta) poner({ escribiendo: null })
  }
}
