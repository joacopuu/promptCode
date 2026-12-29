import Anthropic from '@anthropic-ai/sdk'
import { betaZodOutputFormat, betaZodTool } from '@anthropic-ai/sdk/helpers/beta/zod'
import { z } from 'zod'
import type { Modelo } from '../shared/tipos'
import { costo } from '../shared/modelos'
import { leerClave } from './almacen'
import { controlar, Incompleta, type Consulta, type Contestacion } from './motor'

async function cliente(): Promise<Anthropic> {
  const apiKey = await leerClave()
  return apiKey ? new Anthropic({ apiKey }) : new Anthropic()
}

export async function probarConexion(): Promise<void> {
  await (await cliente()).models.list({ limit: 1 })
}

const gasto = (modelo: Modelo, u: Anthropic.Beta.Messages.BetaUsage): number =>
  costo(modelo, u.input_tokens + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0), u.output_tokens)

function exigirCompleta(m: { stop_reason: string | null }): void {
  if (m.stop_reason === 'refusal') throw new Error('Un filtro de seguridad de Claude rechazó el pedido. Probá quitando material o cambiando la redacción.')
  if (m.stop_reason === 'max_tokens') throw new Error('La respuesta quedó cortada. Probá con menos material.')
  if (m.stop_reason === 'schema_enforcement_failed') throw new Incompleta()
}

function leerJson(m: Anthropic.Beta.Messages.BetaMessage): unknown {
  try {
    return JSON.parse(m.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join(''))
  } catch {
    throw new Incompleta()
  }
}

export async function consultar(q: Consulta): Promise<Contestacion> {
  const c = await cliente()
  const comun = {
    model: q.modelo.id,
    max_tokens: 64_000,
    system: q.sistema,
    messages: q.mensajes.map((m) => ({ role: m.autor === 'usuario' ? ('user' as const) : ('assistant' as const), content: m.texto })),
    cache_control: { type: 'ephemeral' as const },
    // Si un filtro rechaza el pedido por error, la API lo reintenta en otro modelo. Haiku no lo admite.
    ...(q.modelo.id.includes('haiku') ? {} : { betas: ['server-side-fallback-2026-07-01' as const], fallbacks: 'default' as const })
  }

  const salida = { effort: q.esfuerzo, ...(q.esquema && { format: betaZodOutputFormat(q.esquema) }) }
  if (q.esquema && !q.herramientas?.length) {
    const flujo = c.beta.messages.stream({ ...comun, output_config: salida }, { signal: q.senal })
    flujo.on('text', (t) => q.alEscribir?.(t))
    const m = await flujo.finalMessage().catch((e: unknown) => {
      // Un JSON cortado hace fallar la lectura del SDK, que no es lo mismo que un error de la API.
      throw e instanceof Anthropic.AnthropicError && !(e instanceof Anthropic.APIError) ? new Incompleta() : e
    })
    exigirCompleta(m)
    return { texto: '', dato: controlar(q.esquema, leerJson(m)), costo: gasto(q.modelo, m.usage) }
  }

  const corredor = c.beta.messages.toolRunner(
    {
      ...comun,
      stream: true,
      // Cada vuelta manda la conversación entera, para que el servidor no tenga que conservarla.
      thread: false,
      max_iterations: 14,
      output_config: salida,
      tools: (q.herramientas ?? []).map((h) =>
        betaZodTool({
          name: h.nombre,
          description: h.descripcion,
          inputSchema: z.object(h.esquema),
          eager_input_streaming: true,
          run: async (entrada) => {
            q.alConsultar?.(h.aviso(entrada))
            return h.ejecutar(entrada)
          }
        })
      )
    },
    { signal: q.senal }
  )
  let texto = ''
  let total = 0
  let ultimo: Anthropic.Beta.Messages.BetaMessage | null = null
  for await (const flujo of corredor) {
    let nuevo = true
    flujo.on('text', (t) => {
      const parte = nuevo && texto ? `\n\n${t}` : t
      nuevo = false
      texto += parte
      q.alEscribir?.(parte)
    })
    const m = await flujo.finalMessage()
    exigirCompleta(m)
    total += gasto(q.modelo, m.usage)
    ultimo = m
  }
  if (q.esquema) {
    if (!ultimo || ultimo.stop_reason === 'tool_use') throw new Incompleta()
    return { texto: '', dato: controlar(q.esquema, leerJson(ultimo)), costo: total }
  }
  if (ultimo?.stop_reason === 'tool_use') texto += `${texto ? '\n\n' : ''}Llegué al máximo de consultas antes de terminar. Preguntame algo más puntual para seguir.`
  if (!texto.trim()) throw new Error('Claude no devolvió texto. Volvé a intentarlo.')
  return { texto, costo: total }
}

export function explicarApi(e: unknown): string | null {
  if (e instanceof Anthropic.APIUserAbortError) return 'Cancelado.'
  if (e instanceof Anthropic.AuthenticationError) return 'La clave de API no es válida o venció. Revisala en Ajustes.'
  if (e instanceof Anthropic.PermissionDeniedError) return 'Tu clave no tiene permiso para usar este modelo. Probá con otro en Ajustes.'
  if (e instanceof Anthropic.NotFoundError) return 'Ese modelo no está disponible para tu cuenta. Elegí otro en Ajustes.'
  if (e instanceof Anthropic.RateLimitError) return 'Llegaste al límite de uso por ahora. Esperá un momento y volvé a intentar.'
  if (e instanceof Anthropic.APIConnectionError) return 'No hay conexión con Claude. Revisá tu internet y volvé a intentar.'
  if (e instanceof Anthropic.APIError) {
    if (/credit balance/i.test(e.message)) return 'Tu cuenta de la API no tiene saldo. Podés cargarlo en la Consola de Claude, en Facturación.'
    if ((e.status ?? 0) >= 500) return 'Claude está con problemas en este momento. Probá de nuevo en unos minutos.'
    return `Claude rechazó el pedido: ${e.message}`
  }
  return null
}
