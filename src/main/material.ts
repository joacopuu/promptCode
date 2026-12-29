import type { Borrador, Chat, Material, MensajeChat } from '../shared/tipos'
import { ocultarSecretos } from '../shared/secretos'
import { estimarTokens } from '../shared/modelos'
import { leerTexto } from './proyecto'

const POR_ARCHIVO = 40_000
const POR_CHAT = 60_000
/** Unos 100.000 tokens: pasado ese punto Haiku 5.5 cuesta cinco veces más. */
const TOTAL = 230_000

/** Conserva el comienzo, donde está el pedido original, y el final, donde está lo último decidido. */
export function recortarChat(mensajes: MensajeChat[], maximo: number): { texto: string; cortado: boolean } {
  const lineas = mensajes.map((m) => `${m.autor === 'usuario' ? 'Usuario' : 'Claude'}: ${m.texto}`)
  const completo = lineas.join('\n\n')
  if (completo.length <= maximo) return { texto: completo, cortado: false }
  const inicio = Math.floor(maximo * 0.2)
  return {
    texto: `${completo.slice(0, inicio)}\n\n[... parte del medio omitida ...]\n\n${completo.slice(-(maximo - inicio))}`,
    cortado: true
  }
}

const atributo = (t: string): string => t.replace(/["<>&\r\n]/g, ' ')

/** Cómo se leen los chats. Se recibe de afuera para poder probar esta parte sin Electron. */
export interface FuenteDeChats {
  listar(carpeta: string | null): Promise<Chat[]>
  leer(id: string, carpeta?: string): Promise<MensajeChat[]>
}

export async function reunirMaterial(
  b: Pick<Borrador, 'archivos' | 'chats' | 'notas'>,
  carpeta: string | null,
  ocultar: boolean,
  fuente: FuenteDeChats
): Promise<Material> {
  const partes: string[] = []
  const avisos: string[] = []
  let libre = TOTAL
  const sumar = (parte: string, nombre: string): void => {
    if (parte.length > libre) {
      avisos.push(`${nombre} quedó afuera: el material elegido supera el máximo por consulta.`)
      return
    }
    libre -= parte.length
    partes.push(parte)
  }

  if (b.notas.trim()) sumar(`<notas_del_proyecto>\n${b.notas.trim()}\n</notas_del_proyecto>`, 'Las notas')
  if (carpeta) {
    for (const ruta of b.archivos) {
      try {
        const { texto, cortado } = await leerTexto(carpeta, ruta, POR_ARCHIVO)
        if (cortado) avisos.push(`De ${ruta} se usa solo el comienzo, porque es muy largo.`)
        sumar(`<archivo ruta="${atributo(ruta)}"${cortado ? ' incompleto="si"' : ''}>\n${texto}\n</archivo>`, ruta)
      } catch (e) {
        avisos.push(e instanceof Error && !('code' in e) ? e.message : `No se pudo leer ${ruta}.`)
      }
    }
  }
  if (b.chats.length) {
    const todos = await fuente.listar(carpeta)
    for (const id of b.chats) {
      const chat = todos.find((c) => c.id === id)
      if (!chat) {
        avisos.push('Uno de los chats elegidos ya no está en esta computadora.')
        continue
      }
      try {
        const { texto, cortado } = recortarChat(await fuente.leer(id, chat.carpeta), POR_CHAT)
        if (cortado) avisos.push(`Del chat "${chat.titulo.slice(0, 50)}" se usan el comienzo y el final.`)
        if (texto) sumar(`<chat titulo="${atributo(chat.titulo)}">\n${texto}\n</chat>`, `El chat "${chat.titulo.slice(0, 50)}"`)
        else avisos.push(`El chat "${chat.titulo.slice(0, 50)}" no tiene texto para usar.`)
      } catch {
        avisos.push(`No se pudo leer el chat "${chat.titulo.slice(0, 50)}".`)
      }
    }
  }
  const crudo = partes.join('\n\n')
  const { texto, cantidad } = ocultar ? ocultarSecretos(crudo) : { texto: crudo, cantidad: 0 }
  return { texto, tokens: estimarTokens(texto), secretos: cantidad, avisos }
}
