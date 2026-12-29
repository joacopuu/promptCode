import { z } from 'zod'
import type { Ajustes, Proyecto } from '../shared/tipos'
import { ocultarSecretos } from '../shared/secretos'
import { leerHistorial } from './almacen'
import { lector } from './lector'
import { recortarChat } from './material'
import { leerTexto } from './proyecto'

export interface Herramienta<S extends z.ZodRawShape = z.ZodRawShape> {
  nombre: string
  descripcion: string
  esquema: S
  /** Qué se le muestra a la persona mientras se usa. */
  aviso: (entrada: z.infer<z.ZodObject<S>>) => string
  ejecutar: (entrada: z.infer<z.ZodObject<S>>) => Promise<string>
}
const definir = <S extends z.ZodRawShape>(h: Herramienta<S>): Herramienta => h as unknown as Herramienta

const fecha = (ms: number): string => new Date(ms).toISOString().slice(0, 10)

/** Todas son de solo lectura: nadie que las use puede modificar nada. Con "soloProyecto", los chats de otras carpetas quedan afuera. */
export function herramientasDelAsistente(proyecto: Proyecto | null, a: Ajustes, soloProyecto = false): Herramienta[] {
  const cuidar = (t: string): string => (a.ocultarSecretos ? ocultarSecretos(t).texto : t)
  const exigir = (): Proyecto => {
    if (!proyecto) throw new Error('No hay ningún proyecto abierto. Pedile a la persona que abra una carpeta.')
    return proyecto
  }
  return [
    definir({
      nombre: 'ver_proyecto',
      descripcion: 'Muestra los datos básicos del proyecto abierto y la lista de sus archivos con el tamaño en bytes. Usá "filtro" para ver solo las rutas que contienen ese texto. Es el mejor primer paso para una pregunta amplia.',
      esquema: { filtro: z.string().describe('Texto que tiene que aparecer en la ruta. Vacío para ver todo.') },
      aviso: ({ filtro }) => (filtro ? `Buscó archivos con "${filtro}"` : 'Miró los archivos del proyecto'),
      ejecutar: async ({ filtro }) => {
        const p = exigir()
        const lista = p.archivos.filter((x) => x.ruta.toLowerCase().includes(filtro.toLowerCase()))
        return [
          `Nombre: ${p.nombre}`,
          `Tecnologías: ${p.tecnologias.join(', ') || 'no reconocidas'}`,
          `Comandos de comprobación: ${p.comprobaciones.join(', ') || 'ninguno'}`,
          p.rama ? `Git: rama ${p.rama}, ${p.sinGuardar} archivos con cambios sin confirmar` : 'Git: no se usa o no se pudo leer',
          `Archivos (${Math.min(lista.length, 400)} de ${lista.length}):`,
          ...lista.slice(0, 400).map((x) => `${x.ruta} (${x.tamano})`),
          ...(p.otros.length ? [`Otros archivos que existen y no se pueden leer desde acá (${p.otros.length}):`, ...p.otros.filter((x) => x.toLowerCase().includes(filtro.toLowerCase())).slice(0, 80)] : [])
        ].join('\n')
      }
    }),
    definir({
      nombre: 'leer_archivo',
      descripcion: 'Lee un archivo del proyecto, hasta 30.000 caracteres. Sirve para texto, código y documentos de Word, Excel, PowerPoint y LibreOffice. Usá la ruta exacta que devuelve ver_proyecto.',
      esquema: { ruta: z.string().describe('Ruta relativa al proyecto, por ejemplo src/app.ts') },
      aviso: ({ ruta }) => `Leyó ${ruta}`,
      ejecutar: async ({ ruta }) => {
        const { texto, cortado } = await leerTexto(exigir().carpeta, ruta, 30_000)
        return cuidar(texto) + (cortado ? '\n[El archivo sigue: se muestra solo el comienzo.]' : '')
      }
    }),
    definir({
      nombre: 'buscar_en_archivos',
      descripcion: 'Busca un texto literal, sin distinguir mayúsculas, dentro de los archivos del proyecto. Devuelve archivo, línea y contenido.',
      esquema: { texto: z.string().min(2).describe('Texto exacto a buscar, por ejemplo el nombre de una función') },
      aviso: ({ texto }) => `Buscó "${texto}" en el código`,
      ejecutar: async ({ texto }) => {
        const p = exigir()
        const r = await lector('buscarEnArchivos', p.carpeta, p.archivos, texto, 40)
        return r.length ? r.map((x) => `${x.ruta}:${x.linea}: ${x.texto}`).join('\n') : 'Sin coincidencias.'
      }
    }),
    definir({
      nombre: 'buscar_en_chats',
      descripcion: 'Busca en los chats anteriores de Claude Code, para saber qué se decidió, qué se intentó o en qué quedó algo. Con "texto" vacío devuelve los chats más recientes. Devuelve el identificador de cada chat, que sirve para leer_chat.',
      esquema: {
        texto: z.string().describe('Palabras a buscar. Vacío para ver los más recientes.'),
        solo_este_proyecto: z.boolean().describe('true para limitarse a la carpeta abierta')
      },
      aviso: ({ texto }) => (texto ? `Buscó "${texto}" en los chats` : 'Miró los chats recientes'),
      ejecutar: async ({ texto, solo_este_proyecto }) => {
        const carpeta = solo_este_proyecto || soloProyecto ? (proyecto?.carpeta ?? null) : null
        if (!texto.trim()) {
          const l = (await lector('listarChats', carpeta, a.indexarChats)).filter((c) => !carpeta || c.delProyecto).slice(0, 25)
          return l.length ? l.map((c) => `${c.id} | ${fecha(c.fecha)} | ${cuidar(c.titulo)}`).join('\n') : 'No hay chats.'
        }
        if (!a.indexarChats) return 'La búsqueda en chats está apagada en Ajustes. Solo podés ver los recientes, con el texto vacío.'
        await lector('indexar')
        const r = await lector('buscar', texto, carpeta, 12)
        return r.length ? r.map((x) => `${x.id} | ${fecha(x.fecha)} | ${cuidar(x.titulo)}\n  ${x.fragmento.replace(/[\u0001\u0002]/g, '')}`).join('\n') : 'Sin coincidencias.'
      }
    }),
    definir({
      nombre: 'leer_chat',
      descripcion: 'Lee un chat anterior de Claude Code. Si es largo, devuelve el comienzo y el final.',
      esquema: { id: z.string().describe('Identificador que devuelve buscar_en_chats') },
      aviso: () => 'Leyó un chat anterior',
      ejecutar: async ({ id }) => {
        const chat = (await lector('listarChats', proyecto?.carpeta ?? null, a.indexarChats)).find((c) => c.id === id && (!soloProyecto || c.delProyecto))
        if (!chat) throw new Error('No existe un chat con ese identificador.')
        return `${cuidar(chat.titulo)}\n\n${cuidar(recortarChat(await lector('leerChat', id, chat.carpeta), 40_000).texto)}`
      }
    }),
    definir({
      nombre: 'ver_consignas',
      descripcion: 'Muestra las consignas guardadas de este proyecto y cómo resultaron. Sirve para saber qué se pidió antes y qué funcionó.',
      esquema: {},
      aviso: () => 'Miró tus consignas guardadas',
      ejecutar: async () => {
        const l = (await leerHistorial(proyecto?.carpeta ?? '')).slice(0, 25)
        return l.length ? l.map((c) => `${c.fecha.slice(0, 10)} | ${c.resultado} | ${cuidar(c.titulo)}`).join('\n') : 'Todavía no hay consignas guardadas.'
      }
    })
  ]
}
