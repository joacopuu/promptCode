import path from 'node:path'
import { getSessionMessages, listSessions, type SDKSessionInfo } from '@anthropic-ai/claude-agent-sdk'
import type { Chat, MensajeChat } from '../shared/tipos'

const normal = (ruta: string): string => {
  const r = path.resolve(ruta)
  return process.platform === 'win32' ? r.toLowerCase() : r
}

export function perteneceA(cwd: string | undefined, carpeta: string | null): boolean {
  if (!cwd || !carpeta) return false
  const desde = path.relative(normal(carpeta), normal(cwd))
  return desde === '' || (!desde.startsWith('..') && !path.isAbsolute(desde))
}

/** Saca lo que agrega Claude Code alrededor de los mensajes y deja lo que escribió la persona. */
export function limpiar(texto: string): string {
  return texto
    .replace(/<(system-reminder|local-command-[a-z]+|command-[a-z]+|task-notification|ide_[a-z_]+)\b[^>]*>[\s\S]*?<\/\1>/g, '')
    .replace(/^\[SYSTEM NOTIFICATION[\s\S]*$/m, '')
    .replace(/^\[Request interrupted by user[^\]]*\]$/gm, '')
    .trim()
}

export const comoChat = (s: SDKSessionInfo, carpeta: string | null): Chat => ({
  id: s.sessionId,
  titulo: limpiar(s.customTitle || s.summary || s.firstPrompt || '').replace(/\s+/g, ' ').slice(0, 140) || 'Chat sin título',
  fecha: s.lastModified,
  carpeta: s.cwd,
  delProyecto: perteneceA(s.cwd, carpeta)
})

export const ordenar = (chats: Chat[]): Chat[] =>
  chats.sort((a, b) => Number(b.delProyecto) - Number(a.delProyecto) || b.fecha - a.fecha)

export const sesiones = (): Promise<SDKSessionInfo[]> => listSessions()

export async function leerChat(id: string, cwd?: string): Promise<MensajeChat[]> {
  const mensajes = await getSessionMessages(id, cwd ? { dir: cwd } : {})
  const salida: MensajeChat[] = []
  for (const m of mensajes) {
    if (m.type !== 'user' && m.type !== 'assistant') continue
    const contenido = (m.message as { content?: unknown } | undefined)?.content
    const crudo =
      typeof contenido === 'string'
        ? contenido
        : Array.isArray(contenido)
          ? contenido.filter((b) => b?.type === 'text' && typeof b.text === 'string').map((b) => b.text).join('\n')
          : ''
    const texto = limpiar(crudo)
    if (!texto) continue
    const autor = m.type === 'user' ? 'usuario' : 'claude'
    const ultimo = salida.at(-1)
    if (ultimo?.autor === autor) ultimo.texto += `\n\n${texto}`
    else salida.push({ autor, texto })
  }
  return salida
}
