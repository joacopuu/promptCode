/**
 * Registro de actividad. Queda en esta computadora: nada de esto se envía a ningún lado.
 * Guarda qué pasó y cuánto costó, nunca el texto de los pedidos ni los nombres de los archivos.
 */
export const EVENTOS = {
  CONSIGNA_ARMADA: 'consigna.armada',
  CONSIGNA_AJUSTADA: 'consigna.ajustada',
  CONSIGNA_ORDENADA: 'consigna.ordenada',
  CONSIGNA_COPIADA: 'consigna.copiada',
  CONSIGNA_GUARDADA: 'consigna.guardada',
  EJECUCION_TERMINADA: 'ejecucion.terminada',
  ASISTENTE_RESPONDIO: 'asistente.respondio',
  PROYECTO_ANALIZADO: 'proyecto.analizado'
} as const

export interface DatosEvento {
  'consigna.armada': { modelo: string; via: 'cuenta' | 'api' | 'chat'; costo: number; ms: number; revision: string; estado: string }
  'consigna.ajustada': { modelo: string; via: 'cuenta' | 'api'; costo: number }
  'consigna.ordenada': Record<string, never>
  'consigna.copiada': Record<string, never>
  'consigna.guardada': { modelo: string; estilos: string[] }
  'ejecucion.terminada': { estado: string; costo: number; ms: number; modelo: string }
  'asistente.respondio': { modelo: string; via: 'cuenta' | 'api'; costo: number; consultas: number }
  'proyecto.analizado': { hallazgos: number; ms: number }
}
export type NombreEvento = keyof DatosEvento
export type Evento = { [N in NombreEvento]: { nombre: N; fecha: string; datos: DatosEvento[N] } }[NombreEvento]

export interface Resumen {
  armadas: number
  copiadas: number
  guardadas: number
  ejecuciones: number
  charlas: number
  costoCuenta: number
  costoApi: number
  estilos: { id: string; usos: number; funciono: number; aMedias: number; noFunciono: number }[]
  modelos: { id: string; usos: number; funciono: number; aMedias: number; noFunciono: number }[]
  recientes: Evento[]
}
