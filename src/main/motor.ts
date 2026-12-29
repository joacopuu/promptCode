import { z } from 'zod'
import type { Ajustes, Conexion, Esfuerzo, Modelo, RespuestaIA } from '../shared/tipos'
import type { Herramienta } from './herramientas'

export const EsquemaConsigna = z.object({
  objetivo: z.string(),
  contexto: z.string(),
  referencias: z.string(),
  alcance: z.string(),
  restricciones: z.string(),
  enfoque: z.string(),
  verificacion: z.string(),
  entrega: z.string(),
  preguntas: z.array(z.string())
})

export interface Consulta {
  modelo: Modelo
  sistema: string
  mensajes: { autor: 'usuario' | 'claude'; texto: string }[]
  esfuerzo: Esfuerzo
  senal: AbortSignal
  /** Pide la respuesta repartida en las secciones de una consigna. */
  enSecciones?: boolean
  herramientas?: Herramienta[]
  alEscribir?: (parte: string) => void
  alConsultar?: (que: string) => void
}

export interface Contestacion {
  texto: string
  secciones?: RespuestaIA
  costo: number
}

export function repartir(crudo: unknown): RespuestaIA {
  const { preguntas, ...textos } = EsquemaConsigna.parse(crudo)
  return { textos, preguntas: preguntas.map((p) => p.trim()).filter(Boolean).slice(0, 3) }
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
  if (motor === 'cuenta') return (await import('./claudeCode')).consultar(ruta, q)
  if (motor === 'api') return (await import('./claudeApi')).consultar(q)
  throw new Error('Todavía no hay conexión con Claude. Conectá tu cuenta o agregá una clave en Ajustes.')
}
