import { createSdkMcpServer, query, tool, type Options, type SDKResultMessage } from '@anthropic-ai/claude-agent-sdk'
import { app } from 'electron'
import { z } from 'zod'
import { entornoLimpio } from './conexion'
import { EsquemaConsigna, repartir, type Consulta, type Contestacion } from './motor'

export function explicarResultado(r: SDKResultMessage): string {
  if (r.subtype === 'error_max_budget_usd') return 'Se alcanzó el límite de gasto que pusiste en Ajustes.'
  if (r.subtype === 'error_max_turns') return 'La tarea necesitó demasiados pasos y se detuvo.'
  const detalle = r.subtype === 'success' ? r.result : (r.errors?.join(' ') ?? '')
  if (/log ?in|authenticat|oauth|401|api key/i.test(detalle)) return 'Tu sesión de Claude Code venció o no está iniciada. Conectala de nuevo en Ajustes.'
  if (/limit|429/i.test(detalle)) return `Llegaste al límite de uso de tu plan. ${detalle}`.slice(0, 300)
  return detalle.slice(0, 300) || 'Claude Code se detuvo por un error.'
}

function transcribir(q: Consulta): string {
  const ultimo = q.mensajes.at(-1)!.texto
  const previos = q.mensajes.slice(0, -1)
  if (!previos.length) return ultimo
  const charla = previos.map((m) => `${m.autor === 'usuario' ? 'Persona' : 'Vos'}: ${m.texto}`).join('\n\n')
  return `<conversacion_previa>\n${charla}\n</conversacion_previa>\n\n${ultimo}`
}

/** Consultas de la app: sin acceso a la computadora, sin la configuración de Claude Code y sin dejar un chat guardado. */
export async function consultar(ruta: string, q: Consulta): Promise<Contestacion> {
  q.senal.throwIfAborted()
  const control = new AbortController()
  const cortar = (): void => control.abort()
  q.senal.addEventListener('abort', cortar, { once: true })
  const opciones: Options = {
    pathToClaudeCodeExecutable: ruta,
    env: entornoLimpio(),
    cwd: app.getPath('temp'),
    model: q.modelo.id,
    effort: q.esfuerzo,
    systemPrompt: q.sistema,
    tools: [],
    settingSources: [],
    strictMcpConfig: true,
    persistSession: false,
    includePartialMessages: true,
    maxTurns: 16,
    abortController: control
  }
  if (q.enSecciones) opciones.outputFormat = { type: 'json_schema', schema: z.toJSONSchema(EsquemaConsigna, { target: 'draft-7' }) as Record<string, unknown> }
  if (q.herramientas?.length) {
    opciones.mcpServers = {
      consigna: createSdkMcpServer({
        name: 'consigna',
        alwaysLoad: true,
        tools: q.herramientas.map((h) =>
          tool(h.nombre, h.descripcion, h.esquema, async (entrada) => {
            q.alConsultar?.(h.aviso(entrada))
            try {
              return { content: [{ type: 'text' as const, text: await h.ejecutar(entrada) }] }
            } catch (e) {
              return { content: [{ type: 'text' as const, text: e instanceof Error ? e.message : 'No se pudo consultar.' }], isError: true }
            }
          })
        )
      })
    }
    opciones.allowedTools = q.herramientas.map((h) => `mcp__consigna__${h.nombre}`)
  }

  let texto = ''
  let nuevoBloque = false
  try {
    for await (const m of query({ prompt: transcribir(q), options: opciones })) {
      if (m.type === 'stream_event') {
        const e = m.event
        if (e.type === 'content_block_start' && e.content_block.type === 'text') nuevoBloque = true
        else if (e.type === 'content_block_delta') {
          if (e.delta.type === 'text_delta') {
            const parte = nuevoBloque && texto ? `\n\n${e.delta.text}` : e.delta.text
            nuevoBloque = false
            texto += parte
            q.alEscribir?.(parte)
          } else if (e.delta.type === 'input_json_delta' && q.enSecciones) q.alEscribir?.(e.delta.partial_json)
        }
      } else if (m.type === 'result') {
        if (m.subtype === 'error_max_turns' && texto && !q.enSecciones) {
          return { texto: `${texto}\n\nLlegué al máximo de consultas antes de terminar. Preguntame algo más puntual para seguir.`, costo: m.total_cost_usd }
        }
        if (m.subtype !== 'success' || m.is_error) throw new Error(explicarResultado(m))
        if (!q.enSecciones) return { texto: texto || m.result, costo: m.total_cost_usd }
        if (!m.structured_output) throw new Error('Claude devolvió una respuesta incompleta. Volvé a intentarlo.')
        return { texto: '', secciones: repartir(m.structured_output), costo: m.total_cost_usd }
      }
    }
    throw new Error('Claude Code se cerró sin responder. Volvé a intentarlo.')
  } finally {
    q.senal.removeEventListener('abort', cortar)
  }
}
