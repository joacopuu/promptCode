import { useSyncExternalStore } from 'react'
import type { Ajustes, Borrador, Chat, Conexion, Ejecucion, Material, MensajeAsistente, Modelo, PasoEquipo, Proyecto, SeccionId } from '../../shared/tipos'

export const VISTAS = ['armar', 'asistente', 'ejecutar', 'proyecto', 'buscar', 'guardadas', 'actividad', 'ajustes'] as const
export type Vista = (typeof VISTAS)[number]

export interface Aviso {
  texto: string
  accion?: { nombre: string; hacer: () => void }
}

export interface Estado {
  ajustes: Ajustes
  modelos: Modelo[]
  avisoModelos?: string
  version: string
  obsidian: boolean
  conexion: Conexion | null
  borrador: Borrador
  proyecto: Proyecto | null
  chats: Chat[] | null
  material: Material | null
  vista: Vista
  foco: SeccionId | null
  /** Caracteres recibidos mientras Claude arma la consigna. Null cuando no está trabajando. */
  armando: number | null
  /** Lo que va haciendo cada agente mientras se arma. */
  equipo: PasoEquipo[]
  /** Cambia cada vez que llega una consigna nueva: dispara el recorrido del resaltador. */
  recien: number
  esperandoChat: boolean
  charla: MensajeAsistente[]
  escribiendo: { texto: string; consultas: string[] } | null
  ejecuciones: Ejecucion[]
  ejecucion: string | null
  aviso: Aviso | null
  paleta: boolean
  fuentes: boolean
  lanzar: boolean
}

let estado = {} as Estado
const oyentes = new Set<() => void>()

/** Cada componente se actualiza solo si cambia la parte que mira: escribir no redibuja toda la app. */
export function usar<T>(elegir: (e: Estado) => T): T {
  return useSyncExternalStore(suscribir, () => elegir(estado))
}
export function suscribir(f: () => void): () => void {
  oyentes.add(f)
  return () => void oyentes.delete(f)
}
export const ver = (): Estado => estado
export function poner(parcial: Partial<Estado>): void {
  estado = { ...estado, ...parcial }
  oyentes.forEach((f) => f())
}
