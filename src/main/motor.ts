import type { z } from 'zod'
import type { Ajustes, Conexion, Esfuerzo, Modelo } from '../shared/tipos'
import type { Herramienta } from './herramientas'

export interface Consulta {
  modelo: Modelo
  sistema: string
  mensajes: { autor: 'usuario' | 'claude'; texto: string }[]
  esfuerzo: Esfuerzo
  senal: AbortSignal
  /** Pide la respuesta con esta forma exacta, en lugar de texto libre. */
  esquema?: z.ZodObject
  herramientas?: Herramienta[]
  alEscribir?: (parte: string) => void
  alConsultar?: (que: string) => void
}

export interface Contestacion {
  texto: string
  /** La respuesta ya controlada contra el esquema, si se pidió uno. */
  dato?: unknown
  costo: number
}

/** La respuesta llegó cortada o con otra forma. Suele resolverse pidiéndola de nuevo. */
export class Incompleta extends Error {
  constructor() {
    super('Claude devolvió una respuesta incompleta. Volvé a intentarlo.')
  }
}
export function controlar(esquema: z.ZodObject, crudo: unknown): unknown {
  const r = esquema.safeParse(crudo)
  if (!r.success) throw new Incompleta()
  return r.data
}

export function elegirMotor(a: Ajustes, c: Omit<Conexion, 'activo'>): Conexion['activo'] {
  const cuenta = c.claudeCode.instalado && c.claudeCode.sesion
  const api = c.api !== 'ninguna'
  if (a.motor === 'cuenta') return cuenta ? 'cuenta' : 'ninguno'
  if (a.motor === 'api') return api ? 'api' : 'ninguno'
  return cuenta ? 'cuenta' : api ? 'api' : 'ninguno'
}

/** Los dos motores se cargan recién cuando hacen falta: la app abre más rápido y ocupa menos memoria. */
export async function consultar(motor: Conexion['activo'], ruta: string, q: Consulta): Promise<Contestacion> {
  if (motor !== 'ninguno') {
    const pedir = async (): Promise<Contestacion> => (motor === 'cuenta' ? (await import('./claudeCode')).consultar(ruta, q) : (await import('./claudeApi')).consultar(q))
    try {
      return await pedir()
    } catch (e) {
      if (!(e instanceof Incompleta) || q.senal.aborted) throw e
      return pedir()
    }
  }
  throw new Error('Todavía no hay conexión con Claude. Conectá tu cuenta o agregá una clave en Ajustes.')
}
