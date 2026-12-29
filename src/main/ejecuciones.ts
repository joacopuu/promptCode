import type { CanUseTool, Options, PermissionResult } from '@anthropic-ai/claude-agent-sdk'
import { app } from 'electron'
import { randomUUID } from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { Ajustes, Ejecucion, Esfuerzo, Permiso, PermisosEjecucion, PreguntaClaude } from '../shared/tipos'
import { registrar } from './actividad'
import { escribir, guardarEjecucionEnProyecto } from './almacen'
import { entornoLimpio } from './conexion'

const MODO: Record<PermisosEjecucion, Options['permissionMode']> = {
  preguntar: 'default', ediciones: 'acceptEdits', planificar: 'plan', automatico: 'auto'
}
const MAXIMO_PASOS = 600
const GUARDADAS = 40

export interface RespuestaPermiso {
  permitir: boolean
  siempre?: boolean
  respuestas?: Record<string, string>
  mensaje?: string
}

const todas = new Map<string, Ejecucion>()
const frenos = new Map<string, () => void>()
const esperando = new Map<string, (r: RespuestaPermiso) => void>()
const enMarcha = new Set<Promise<void>>()
const seguir = (tarea: Promise<void>): void => {
  enMarcha.add(tarea)
  void tarea.finally(() => enMarcha.delete(tarea))
}
const carpeta = (): string => path.join(app.getPath('userData'), 'ejecuciones')
let avisar: (e: Ejecucion) => void = () => {}
export const alCambiar = (f: (e: Ejecucion) => void): void => void (avisar = f)

// Los cambios se agrupan: una tarea con mucha actividad no satura la ventana.
const porAvisar = new Set<string>()
let turno: NodeJS.Timeout | null = null
function cambio(e: Ejecucion): void {
  porAvisar.add(e.id)
  turno ??= setTimeout(() => {
    turno = null
    for (const id of porAvisar) avisar(todas.get(id)!)
    porAvisar.clear()
  }, 90)
}

export async function listarEjecuciones(): Promise<Ejecucion[]> {
  if (!cargadas) {
    cargadas = true
    const nombres = await fs.readdir(carpeta()).catch(() => [] as string[])
    await Promise.all(
      nombres.filter((n) => n.endsWith('.json')).map(async (n) => {
        try {
          const e = JSON.parse(await fs.readFile(path.join(carpeta(), n), 'utf8')) as Ejecucion
          if (!todas.has(e.id)) todas.set(e.id, e.fin ? e : { ...e, estado: 'cancelada', permiso: undefined, fin: e.inicio })
        } catch {
          // Un registro dañado no impide ver los demás.
        }
      })
    )
  }
  return [...todas.values()].sort((a, b) => b.inicio - a.inicio)
}
let cargadas = false

async function podar(): Promise<void> {
  for (const e of (await listarEjecuciones()).filter((x) => x.fin).slice(GUARDADAS)) {
    todas.delete(e.id)
    await fs.rm(path.join(carpeta(), `${e.id}.json`), { force: true })
  }
}

const corto = (t: unknown, n = 160): string => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, n)

/** Cuenta en palabras simples qué quiere hacer cada herramienta de Claude Code. */
export function describir(nombre: string, entrada: Record<string, unknown>, base: string): { resumen: string; detalle: string } {
  const ruta = String(entrada.file_path ?? entrada.notebook_path ?? entrada.path ?? '')
  const relativa = ruta && path.isAbsolute(ruta) ? path.relative(base, ruta).replaceAll('\\', '/') || '.' : ruta
  switch (nombre) {
    case 'Read': return { resumen: `Leer ${relativa}`, detalle: '' }
    case 'Write': return { resumen: `Crear o reemplazar ${relativa}`, detalle: String(entrada.content ?? '').slice(0, 4000) }
    case 'Edit':
      return { resumen: `Editar ${relativa}`, detalle: `Antes:\n${String(entrada.old_string ?? '').slice(0, 2000)}\n\nDespués:\n${String(entrada.new_string ?? '').slice(0, 2000)}` }
    case 'NotebookEdit': return { resumen: `Editar ${relativa}`, detalle: String(entrada.new_source ?? '').slice(0, 4000) }
    case 'Bash':
    case 'PowerShell': return { resumen: corto(entrada.description) || 'Ejecutar un comando', detalle: String(entrada.command ?? '').slice(0, 4000) }
    case 'Glob':
    case 'Grep': return { resumen: `Buscar ${corto(entrada.pattern, 80)}`, detalle: '' }
    case 'WebFetch': return { resumen: `Abrir ${corto(entrada.url, 120)}`, detalle: '' }
    case 'WebSearch': return { resumen: `Buscar en internet: ${corto(entrada.query, 120)}`, detalle: '' }
    case 'Task':
    case 'Agent': return { resumen: `Pasarle una parte a un ayudante: ${corto(entrada.description)}`, detalle: '' }
    case 'TodoWrite':
    case 'TaskCreate':
    case 'TaskUpdate': return { resumen: 'Actualizar su lista de tareas', detalle: '' }
    default: return { resumen: `Usar ${nombre.replace(/^mcp__/, '').replaceAll('__', ', ')}`, detalle: JSON.stringify(entrada, null, 2).slice(0, 3000) }
  }
}

export interface PedidoEjecucion {
  carpeta: string
  titulo: string
  prompt: string
  modelo: string
  esfuerzo: Esfuerzo
  permisos: PermisosEjecucion
}

export function ejecutar(ruta: string, p: PedidoEjecucion, a: Ajustes, clave: string | null): Ejecucion {
  if ([...todas.values()].some((e) => !e.fin && e.carpeta === p.carpeta)) {
    throw new Error('Ya hay una consigna ejecutándose en este proyecto. Esperá a que termine o detenela.')
  }
  const e: Ejecucion = {
    id: randomUUID(), titulo: p.titulo, carpeta: p.carpeta, prompt: p.prompt, modelo: p.modelo, permisos: p.permisos,
    estado: 'en-curso', inicio: Date.now(), pasos: []
  }
  todas.set(e.id, e)
  seguir(correr(ruta, e, p.prompt, p.esfuerzo, a, clave))
  return e
}

export function continuar(ruta: string, id: string, mensaje: string, esfuerzo: Esfuerzo, a: Ajustes, clave: string | null): Ejecucion {
  const e = todas.get(id)
  if (!e?.sesion) throw new Error('Esa ejecución no se puede continuar.')
  if ([...todas.values()].some((x) => !x.fin && x.carpeta === e.carpeta)) throw new Error('Ya hay una consigna ejecutándose en este proyecto.')
  Object.assign(e, { estado: 'en-curso', fin: undefined })
  e.pasos.push({ tipo: 'usuario', texto: mensaje })
  seguir(correr(ruta, e, mensaje, esfuerzo, a, clave))
  return e
}

async function correr(ruta: string, e: Ejecucion, prompt: string, esfuerzo: Esfuerzo, a: Ajustes, clave: string | null): Promise<void> {
  const control = new AbortController()
  let detenida = false
  let interrumpir = async (): Promise<unknown> => control.abort()
  // Primero se le pide a Claude Code que pare, y contesta casi al instante. Si no responde, se corta el proceso.
  frenos.set(e.id, () => {
    if (detenida) return
    detenida = true
    for (const p of [...cola]) esperando.get(p.id)?.({ permitir: false, mensaje: 'La persona detuvo la tarea.' })
    void interrumpir().catch(() => {})
    setTimeout(() => control.abort(), 1500).unref()
  })
  const inicio = Date.now()
  const costoPrevio = e.costo ?? 0
  // El estado final se publica junto con la hora de cierre, para que la ventana nunca muestre las dos cosas a medias.
  let final: Ejecucion['estado'] = 'fallo'
  const sumar = (paso: Ejecucion['pasos'][number]): void => {
    e.pasos.push(paso)
    if (e.pasos.length > MAXIMO_PASOS) e.pasos.splice(1, e.pasos.length - MAXIMO_PASOS)
    cambio(e)
  }

  // Claude puede pedir varios permisos a la vez: se muestran de a uno, en orden de llegada.
  const cola: Permiso[] = []
  const mostrar = (): void => {
    e.permiso = cola[0]
    e.estado = cola.length ? 'espera' : 'en-curso'
    cambio(e)
  }
  const pedirPermiso: CanUseTool = (herramienta, entrada, { signal, suggestions }) =>
    new Promise<PermissionResult>((resolver) => {
      const id = randomUUID()
      const terminar = (r: PermissionResult): void => {
        esperando.delete(id)
        signal.removeEventListener('abort', cancelar)
        cola.splice(cola.findIndex((p) => p.id === id), 1)
        mostrar()
        resolver(r)
      }
      const cancelar = (): void => terminar({ behavior: 'deny', message: 'La persona detuvo la tarea.', interrupt: true })
      signal.addEventListener('abort', cancelar, { once: true })
      const esPregunta = herramienta === 'AskUserQuestion'
      cola.push({
        id, herramienta, ...describir(herramienta, entrada, e.carpeta),
        ...(esPregunta && { preguntas: entrada.questions as PreguntaClaude[] }),
        ...(herramienta === 'ExitPlanMode' && { plan: String(entrada.plan ?? ''), resumen: 'Claude terminó el plan y quiere empezar' })
      })
      mostrar()
      esperando.set(id, (r) => {
        if (!r.permitir) return terminar({ behavior: 'deny', message: r.mensaje?.trim() || 'La persona no aprobó este paso. Buscá otra forma o preguntale.' })
        terminar({
          behavior: 'allow',
          updatedInput: esPregunta ? { ...entrada, answers: r.respuestas ?? {} } : entrada,
          // "Permitir siempre" vale solo para esta ejecución: no cambia la configuración del proyecto.
          ...(r.siempre && suggestions && { updatedPermissions: suggestions.map((s) => ({ ...s, destination: 'session' as const })) })
        })
      })
    })

  try {
    const { query } = await import('@anthropic-ai/claude-agent-sdk')
    const { explicarResultado } = await import('./claudeCode')
    const env = entornoLimpio()
    if (clave) env.ANTHROPIC_API_KEY = clave
    const corrida = query({
      prompt,
      options: {
        pathToClaudeCodeExecutable: ruta, env, cwd: e.carpeta, model: e.modelo, effort: esfuerzo,
        systemPrompt: { type: 'preset', preset: 'claude_code' },
        settingSources: ['user', 'project', 'local'],
        permissionMode: MODO[e.permisos],
        canUseTool: pedirPermiso,
        abortController: control,
        ...(a.limiteGasto > 0 && { maxBudgetUsd: a.limiteGasto }),
        ...(e.sesion && { resume: e.sesion })
      }
    })
    interrumpir = () => corrida.interrupt()
    if (detenida) control.abort()
    let terminada = false
    for await (const m of corrida) {
      if ('session_id' in m && m.session_id) e.sesion = m.session_id
      if (m.type === 'assistant' && !m.parent_tool_use_id) {
        for (const b of m.message.content) {
          if (b.type === 'text' && b.text.trim()) sumar({ tipo: 'texto', texto: b.text })
          else if (b.type === 'tool_use' && b.name !== 'AskUserQuestion') {
            const d = describir(b.name, b.input as Record<string, unknown>, e.carpeta)
            sumar({ tipo: 'herramienta', texto: d.resumen, detalle: d.detalle.slice(0, 1500) || undefined })
          }
        }
      } else if (m.type === 'result') {
        terminada = true
        e.costo = costoPrevio + m.total_cost_usd
        if (detenida) break
        if (m.subtype === 'success' && !m.is_error) final = 'lista'
        else sumar({ tipo: 'aviso', texto: explicarResultado(m) })
      }
    }
    if (!terminada) throw new Error('Claude Code se cerró antes de terminar.')
  } catch (error) {
    if (!detenida) final = 'fallo'
    if (!detenida) sumar({ tipo: 'aviso', texto: error instanceof Error ? error.message.slice(0, 400) : 'Ocurrió un error inesperado.' })
  } finally {
    if (detenida) {
      final = 'cancelada'
      sumar({ tipo: 'aviso', texto: 'Detuviste la ejecución. Los cambios que ya hizo quedaron en el proyecto.' })
    }
    e.fin = Date.now()
    e.estado = final
    e.permiso = undefined
    frenos.delete(e.id)
    cambio(e)
    registrar('ejecucion.terminada', { estado: e.estado, costo: (e.costo ?? 0) - costoPrevio, ms: e.fin - inicio, modelo: e.modelo })
    await escribir(path.join(carpeta(), `${e.id}.json`), JSON.stringify(e)).catch(() => {})
    if (a.guardarEnProyecto && a.guardarEjecuciones) await guardarEjecucionEnProyecto(e, a).catch(() => {})
    await podar().catch(() => {})
  }
}

export function responderPermiso(id: string, r: RespuestaPermiso): void {
  const f = esperando.get(id)
  if (!f) throw new Error('Ese pedido ya no está pendiente.')
  f(r)
}
export const detener = (id: string): void => frenos.get(id)?.()
/** Detiene todo y espera a que cada tarea deje escrito su registro. */
export async function detenerTodas(): Promise<void> {
  frenos.forEach((frenar) => frenar())
  await Promise.allSettled(enMarcha)
}
export const hayEnCurso = (): boolean => frenos.size > 0
