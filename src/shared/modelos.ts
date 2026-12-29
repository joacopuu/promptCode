import type { Esfuerzo, Estilo, EstiloElegido, Modelo } from './tipos'
import { buscarEstilo } from './estilos'

/**
 * Datos de la documentación de Anthropic, diciembre de 2026.
 * Los ajustes son pocos a propósito: Claude Code ya trae sus propias instrucciones por modelo.
 */
export const MODELOS: Modelo[] = [
  {
    id: 'claude-opus-5-6',
    nombre: 'Opus 5.6',
    alias: 'opus',
    uso: 'La mayoría del trabajo de desarrollo',
    esfuerzo: 'medium',
    precio: { entrada: 4, salida: 20 },
    ajustes: [
      {
        estilos: ['disenador'],
        seccion: 'enfoque',
        texto: {
          es: 'Llevá lo visual más allá de lo simple: quiero un acabado pulido.',
          en: 'Make visuals look better than your simple default: I want a polished finish.'
        }
      }
    ]
  },
  {
    id: 'claude-sonnet-5-6',
    nombre: 'Sonnet 5.6',
    alias: 'sonnet',
    uso: 'Tareas de rutina a menor costo',
    esfuerzo: 'medium',
    precio: { entrada: 2, salida: 10 },
    ajustes: [
      {
        seccion: 'entrega',
        texto: {
          es: 'En el informe final mencioná cada cambio que hiciste y todo lo importante que falló, que supusiste o que no probaste.',
          en: 'In your final report, mention every change you made and anything important that failed, that you assumed, or that you did not test.'
        }
      }
    ]
  },
  {
    id: 'claude-fable-5-2',
    nombre: 'Fable 5.2',
    alias: 'fable',
    uso: 'Lo más difícil y las tareas largas',
    esfuerzo: 'high',
    precio: { entrada: 8, salida: 40 },
    ajustes: [
      {
        estilos: ['intrepido'],
        seccion: 'enfoque',
        texto: {
          es: 'Sos responsable de este código a largo plazo y su diseño queda en tus manos.',
          en: 'You are the owner and long-term maintainer of this codebase, and its design is up to you.'
        }
      }
    ]
  },
  {
    id: 'claude-haiku-5-5',
    nombre: 'Haiku 5.5',
    alias: 'haiku',
    uso: 'Tareas simples y rápidas',
    esfuerzo: 'medium',
    precio: { entrada: 0.1, salida: 0.5 },
    tramo: { desde: 100_000, entrada: 0.5, salida: 2.5 },
    ajustes: [
      {
        seccion: 'verificacion',
        texto: {
          es: 'Antes de darlo por terminado, ejecutá una comprobación real que use el cambio. Revisar solo la sintaxis no alcanza.',
          en: 'Before reporting it done, run a real check that exercises the change. A syntax-only check does not count.'
        }
      }
    ]
  }
]

const NIVELES: Esfuerzo[] = ['low', 'medium', 'high', 'xhigh', 'max']

export function buscarModelo(id: string, modelos: Modelo[] = MODELOS): Modelo {
  return modelos.find((m) => m.id === id) ?? modelos[0]
}

export function esfuerzoRecomendado(modelo: Modelo, elegidos: EstiloElegido[], propios: Estilo[] = []): Esfuerzo {
  const pasos = elegidos.map((e) => buscarEstilo(e.id, propios)?.esfuerzo ?? 0)
  const sube = pasos.includes(1)
  const baja = pasos.includes(-1)
  const cambio = sube === baja ? 0 : sube ? 1 : -1
  // Por encima de "high" la mejora es irregular y el costo no: no se recomienda solo.
  const indice = Math.min(Math.max(NIVELES.indexOf(modelo.esfuerzo) + cambio, 0), 2)
  return NIVELES[indice]
}

export function costo(modelo: Modelo, entrada: number, salida: number): number {
  const precio = modelo.tramo && entrada > modelo.tramo.desde ? modelo.tramo : modelo.precio
  return (entrada * precio.entrada + salida * precio.salida) / 1_000_000
}

/** Aproximación: alcanza para avisar tamaños y costos, no para facturar. */
export const estimarTokens = (texto: string): number => Math.ceil(texto.length / 2.5)

export function esModelo(m: unknown): m is Modelo {
  const x = m as Modelo
  return (
    !!x &&
    [x.id, x.nombre, x.alias, x.uso].every((v) => typeof v === 'string') &&
    NIVELES.includes(x.esfuerzo) &&
    typeof x.precio?.entrada === 'number' &&
    typeof x.precio?.salida === 'number' &&
    Array.isArray(x.ajustes) &&
    x.ajustes.every((a) => typeof a?.seccion === 'string' && typeof a?.texto?.es === 'string' && typeof a?.texto?.en === 'string')
  )
}
