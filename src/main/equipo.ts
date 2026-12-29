import { z } from 'zod'
import type { Borrador, Esfuerzo, Estilo, Informe, Modelo, Objecion, PasoEquipo, Proyecto, RespuestaIA, Revision, Rol, SeccionId, Textos } from '../shared/tipos'
import { SECCIONES } from '../shared/tipos'
import { ESFUERZOS, pedidoAlEditor, pedidoDeFusion, PEDIDO_CORTO, REVISIONES, SISTEMA_CONTRASTE, SISTEMA_EXPLORADOR, SISTEMA_LECTURA } from '../shared/equipo'
import { filtrar } from '../shared/filtros'
import { armarPedido, armarRepaso, sistemaRedactor, textoDeInvestigacion, type Investigacion } from '../shared/pedido'
import { lineasDeEstiloPara, textoFinal, textosVacios } from '../shared/prompt'
import type { Herramienta } from './herramientas'

const Secciones = { objetivo: z.string(), contexto: z.string(), referencias: z.string(), alcance: z.string(), restricciones: z.string(), enfoque: z.string(), verificacion: z.string(), entrega: z.string() }
const Consigna = z.object({ ...Secciones, preguntas: z.array(z.string()) })
const Edicion = z.object({ ...Secciones, preguntas: z.array(z.string()), decisiones: z.array(z.object({ numero: z.number(), aplicada: z.boolean(), motivo: z.string() })) })
const Opinion = z.object({
  entendio: z.string(),
  objeciones: z.array(z.object({ gravedad: z.enum(['grave', 'media', 'leve']), seccion: z.enum([...SECCIONES, 'general']), problema: z.string(), propuesta: z.string() }))
})
const Hallazgos = z.object({ resumen: z.string(), hechos: z.array(z.object({ dato: z.string(), fuente: z.string() })), archivos: z.array(z.string()), riesgos: z.array(z.string()) })

export interface PedidoAgente<E extends z.ZodObject> {
  rol: Rol
  modelo: Modelo
  esfuerzo: Esfuerzo
  sistema: string
  mensaje: string
  esquema: E
  senal: AbortSignal
  herramientas?: Herramienta[]
  alEscribir?: (parte: string) => void
  alConsultar?: (que: string) => void
}

export interface Encargo {
  /** nueva: desde el pedido. ajuste: con una indicación de la persona. revision: solo opiniones sobre lo que ya hay. */
  tipo: 'nueva' | 'ajuste' | 'revision'
  borrador: Borrador
  instruccion: string
  proyecto: Proyecto | null
  material: string
  experiencia: string
  modelos: Modelo[]
  propios: Estilo[]
  nivel: Revision
  explorar: boolean
  previa: Investigacion | null
  herramientas: Herramienta[]
  quien: { explorador: Modelo; redactor: Modelo; lectura: Modelo; contraste: Modelo }
  esfuerzo: Esfuerzo
  /** En una computadora con poca memoria, los agentes trabajan de a uno. */
  deAUno: boolean
}

export interface Medios {
  pedir<E extends z.ZodObject>(p: PedidoAgente<E>): Promise<{ dato: z.infer<E>; costo: number }>
  avisar(pasos: PasoEquipo[]): void
  escribiendo(caracteres: number): void
  /** Cancela todo. */
  cancelar: AbortSignal
  /** La persona no quiere esperar más: se devuelve la mejor versión hasta ahora. */
  conformarse: AbortSignal
}

export interface Trabajo {
  respuesta: RespuestaIA
  informe: Informe
  costo: number
  investigacion: Investigacion | null
}

/** Un agente que no contesta en este tiempo se da por perdido, para no dejar a la persona esperando. */
const PACIENCIA = 8 * 60_000
const TERMINO_PASO: Partial<Record<Rol, string>> = { redactor: 'Escribió la consigna', alternativa: 'Escribió una versión más corta' }

const partir = ({ preguntas, ...t }: z.infer<typeof Consigna>): RespuestaIA & { textos: Textos } => ({
  textos: { ...textosVacios(), ...Object.fromEntries(SECCIONES.map((s) => [s, t[s].trim()])) },
  preguntas: preguntas.map((p) => p.trim()).filter(Boolean).slice(0, 3)
})
const enEtiquetas = (t: Textos): string => SECCIONES.map((s) => `<${s}>${t[s].trim()}</${s}>`).join('\n')
const cuantas = (n: number, una: string, varias: string): string => `${n} ${n === 1 ? una : varias}`

export async function trabajar(e: Encargo, m: Medios): Promise<Trabajo> {
  const inicio = Date.now()
  const pasos: PasoEquipo[] = []
  const objeciones: Objecion[] = []
  let costo = 0
  let caracteres = 0
  const cortar = AbortSignal.any([m.cancelar, m.conformarse])

  const publicar = (): void => m.avisar(pasos.map((p) => ({ ...p })))
  async function agente<E extends z.ZodObject>(rol: Rol, ronda: number, p: Omit<PedidoAgente<E>, 'rol' | 'senal' | 'alEscribir' | 'alConsultar'>, contar: (d: z.infer<E>) => string, base: AbortSignal): Promise<z.infer<E>> {
    const paso: PasoEquipo = { id: pasos.length + 1, rol, estado: 'en-curso', detalle: '', ronda }
    pasos.push(paso)
    publicar()
    const desde = Date.now()
    const limite = AbortSignal.timeout(PACIENCIA)
    try {
      base.throwIfAborted()
      const r = await m.pedir({
        ...p, rol, senal: AbortSignal.any([base, limite]),
        alEscribir: (t) => m.escribiendo((caracteres += t.length)),
        alConsultar: (q) => {
          paso.consultas ??= []
          if (paso.consultas.at(-1) !== q) paso.consultas.push(q)
          paso.detalle = q
          publicar()
        }
      })
      costo += r.costo
      Object.assign(paso, { estado: 'listo', detalle: contar(r.dato), ms: Date.now() - desde })
      return r.dato
    } catch (x) {
      const motivo = m.cancelar.aborted ? 'Cancelado' : m.conformarse.aborted ? 'Se cortó a pedido tuyo' : limite.aborted ? 'Tardó demasiado' : x instanceof Error ? x.message : 'Falló'
      Object.assign(paso, { estado: 'fallo', detalle: motivo, ms: Date.now() - desde })
      throw x
    } finally {
      publicar()
    }
  }

  // --- Explorar ---
  const rutas = new Map((e.proyecto?.archivos ?? []).map((a) => [a.ruta.toLowerCase(), a.ruta]))
  const real = (r: string): string | undefined => rutas.get(r.trim().replace(/^[@`]+|`+$/g, '').replace(/\\/g, '/').replace(/^\.\//, '').toLowerCase())
  /** Un dato cuya fuente es un archivo que no existe no es un dato. */
  const comprobable = (x: { dato: string; fuente: string }): boolean =>
    !!x.dato.trim() && (!!e.proyecto?.recortado || !/^[@`]?[\w./\\-]+\.\w{1,8}`?$/.test(x.fuente.trim()) || !!real(x.fuente))
  let investigacion = e.previa
  const conInvestigacion = (): string => armarPedido(e.borrador, e.proyecto, e.material, e.modelos, e.propios, { investigacion, experiencia: e.experiencia })
  if (!investigacion && e.explorar && e.nivel !== 'rapida' && e.tipo !== 'ajuste' && e.proyecto?.archivos.length) {
    try {
      const h = await agente('explorador', 1, { modelo: e.quien.explorador, esfuerzo: ESFUERZOS.explorador, sistema: SISTEMA_EXPLORADOR, mensaje: conInvestigacion(), esquema: Hallazgos, herramientas: e.herramientas },
        (d) => {
          const n = d.hechos.filter(comprobable).length
          return n ? `Encontró ${cuantas(n, 'dato útil', 'datos útiles')}` : 'No encontró nada que cambie el trabajo'
        }, m.cancelar)
      investigacion = {
        resumen: h.resumen.trim(),
        hechos: h.hechos.filter(comprobable).slice(0, 12),
        archivos: [...new Set(h.archivos.flatMap((r) => real(r) ?? []))].slice(0, 8),
        riesgos: h.riesgos.map((r) => r.trim()).filter(Boolean).slice(0, 5)
      }
    } catch (x) {
      if (m.cancelar.aborted) throw x
      // Sin exploración se puede escribir igual: el paso queda marcado como fallido.
    }
  }

  // --- Escribir ---
  const pedido = conInvestigacion()
  const sistema = sistemaRedactor(e.borrador.opciones.destino)
  const redactar = (rol: 'redactor' | 'alternativa', mensaje: string): Promise<z.infer<typeof Consigna>> =>
    agente(rol, 1, { modelo: e.quien.redactor, esfuerzo: e.esfuerzo, sistema, mensaje, esquema: Consigna }, () => TERMINO_PASO[rol]!, m.cancelar)
  let actual: RespuestaIA & { textos: Textos }
  if (e.tipo === 'revision') actual = { textos: { ...e.borrador.textos }, preguntas: e.borrador.preguntas.map((p) => p.pregunta) }
  else if (e.tipo === 'ajuste') actual = partir(await redactar('redactor', armarRepaso(e.borrador, pedido, e.instruccion)))
  else if (e.nivel === 'maxima') {
    const dos = [(): ReturnType<typeof redactar> => redactar('redactor', pedido), (): ReturnType<typeof redactar> => redactar('alternativa', `${pedido}\n\n${PEDIDO_CORTO}`)]
    const r = e.deAUno ? [await Promise.allSettled([dos[0]()]), await Promise.allSettled([dos[1]()])].flat() : await Promise.allSettled(dos.map((f) => f()))
    const listas = r.flatMap((x) => (x.status === 'fulfilled' ? [partir(x.value)] : []))
    if (!listas.length || m.cancelar.aborted) throw (r[0] as PromiseRejectedResult).reason ?? new Error('Cancelado.')
    actual = listas[0]
    if (listas.length === 2) {
      try {
        actual = partir(await agente('editor', 1, { modelo: e.quien.redactor, esfuerzo: e.esfuerzo, sistema, mensaje: pedidoDeFusion(pedido, enEtiquetas(listas[0].textos), enEtiquetas(listas[1].textos)), esquema: Consigna }, () => 'Unió lo mejor de las dos versiones', cortar))
      } catch (x) {
        if (m.cancelar.aborted) throw x
      }
    }
  } else actual = partir(await redactar('redactor', pedido))

  // --- Filtros y opiniones ---
  const automaticas = lineasDeEstiloPara(e.borrador, e.propios)
  const fuentes = [pedido, e.instruccion, e.borrador.notas, investigacion && textoDeInvestigacion(investigacion), automaticas.join('\n'), e.tipo === 'nueva' ? '' : Object.values(e.borrador.textos).join('\n')].filter(Boolean).join('\n')
  const pasarFiltros = (t: Textos, ronda: number): Objecion[] => filtrar(t, { borrador: e.borrador, proyecto: e.proyecto, fuentes, automaticas }).map((o) => ({ ...o, de: 'filtros', ronda }))
  const anotarFiltros = (l: Objecion[], ronda: number): void => {
    pasos.push({ id: pasos.length + 1, rol: 'filtros', estado: 'listo', detalle: l.length ? `Marcaron ${cuantas(l.length, 'cosa', 'cosas')}` : 'Pasó todos', ronda, ms: 0 })
    publicar()
  }
  let entendio: string | undefined
  let entendioAntes = false

  const opinar = async (rol: 'lectura' | 'contraste', ronda: number): Promise<Objecion[]> => {
    const prompt = textoFinal({ ...e.borrador, textos: actual.textos, preguntas: [] }, { modelos: e.modelos, propios: e.propios })
    const enChat = e.borrador.opciones.destino === 'chat'
    const descartadas = objeciones.filter((o) => o.decision === 'rechazada')
    const mensaje = rol === 'lectura'
      ? `<prompt_a_revisar>\n${prompt}\n</prompt_a_revisar>\n\n${enChat ? 'Lo recibís en un chat, sin acceso a archivos ni a comandos.' : e.proyecto ? `Lo recibís en Claude Code, dentro de la carpeta "${e.proyecto.nombre}", y podés abrir sus archivos y ejecutar comandos.` : 'Lo recibís en Claude Code, en una carpeta que podés recorrer.'}`
      : [
          pedido,
          e.instruccion.trim() && `<cambio_que_pidio_despues>\n${e.instruccion.trim()}\n</cambio_que_pidio_despues>`,
          `<prompt_a_revisar>\n${prompt}\n</prompt_a_revisar>`,
          descartadas.length && `Estas objeciones ya se consideraron y se descartaron. No las repitas, salvo que el motivo sea falso:\n${descartadas.map((o) => `- ${o.problema} Se descartó porque: ${o.motivo}`).join('\n')}`
        ].filter(Boolean).join('\n\n')
    const d = await agente(rol, ronda, { modelo: e.quien[rol], esfuerzo: ESFUERZOS[rol], sistema: rol === 'lectura' ? SISTEMA_LECTURA : SISTEMA_CONTRASTE, mensaje, esquema: Opinion },
      (x) => (x.objeciones.length ? `Marcó ${cuantas(x.objeciones.length, 'cosa', 'cosas')} para mejorar` : 'La aprobó sin objeciones'), cortar)
    if (rol === 'lectura') [entendio, entendioAntes] = [d.entendio.trim(), false]
    return d.objeciones.slice(0, 8).map(({ seccion, ...o }) => ({ ...o, seccion: seccion === 'general' ? null : (seccion as SeccionId), de: rol, ronda }))
  }

  let estado: Informe['estado'] = 'aprobada'
  let aviso: string | undefined
  const nivel = e.tipo === 'revision' && e.nivel === 'rapida' ? 'completa' : e.nivel
  const rondas = REVISIONES[nivel].rondas
  /** Corrige con las objeciones dadas. Devuelve false si no se pudo o si la corrección empeoraba algo. */
  const corregir = async (lista: Objecion[], ronda: number): Promise<boolean> => {
    const antes = actual
    const d = await agente('editor', ronda, { modelo: e.quien.redactor, esfuerzo: e.esfuerzo, sistema, mensaje: pedidoAlEditor(e.instruccion.trim() ? `${pedido}\n\n<cambio_que_pidio_despues>\n${e.instruccion.trim()}\n</cambio_que_pidio_despues>` : pedido, enEtiquetas(antes.textos), lista, entendio), esquema: Edicion },
      (x) => `Aplicó ${x.decisiones.filter((y) => y.aplicada).length} de ${lista.length}`, cortar)
    const nueva = partir(d)
    const graves = (t: Textos): number => pasarFiltros(t, ronda).filter((o) => o.gravedad === 'grave').length
    if (!nueva.textos.objetivo || !nueva.textos.verificacion || graves(nueva.textos) > graves(antes.textos)) {
      aviso = 'La corrección empeoraba la consigna, así que quedó la versión anterior.'
      return false
    }
    actual = nueva
    entendioAntes = !!entendio
    for (const x of d.decisiones) {
      const o = lista[x.numero - 1]
      if (o) Object.assign(o, { decision: x.aplicada ? 'aplicada' : 'rechazada', motivo: x.motivo.trim() })
    }
    return true
  }

  try {
    if (!rondas) {
      const f = pasarFiltros(actual.textos, 1)
      anotarFiltros(f, 1)
      objeciones.push(...f)
      if (f.some((o) => o.gravedad !== 'leve')) estado = (await corregir(f, 1)) ? 'corregida' : 'dudas'
    }
    for (let ronda = 1; ronda <= rondas; ronda++) {
      cortar.throwIfAborted()
      // Lo que el editor ya descartó con un motivo no se vuelve a discutir.
      const f = pasarFiltros(actual.textos, ronda).filter((o) => !objeciones.some((x) => x.de === 'filtros' && x.problema === o.problema && x.decision === 'rechazada'))
      anotarFiltros(f, ronda)
      const dos = ['lectura', 'contraste'] as const
      const r = e.deAUno
        ? [...(await Promise.allSettled([opinar(dos[0], ronda)])), ...(await Promise.allSettled([opinar(dos[1], ronda)]))]
        : await Promise.allSettled(dos.map((x) => opinar(x, ronda)))
      const nuevas = [...f, ...r.flatMap((x) => (x.status === 'fulfilled' ? x.value : []))]
      objeciones.push(...nuevas)
      cortar.throwIfAborted()
      const fallaron = r.filter((x) => x.status === 'rejected')
      if (fallaron.length === 2) throw (fallaron[0] as PromiseRejectedResult).reason
      if (fallaron.length) aviso = 'Una de las dos opiniones no llegó, así que la revisión quedó con una sola.'
      if (!nuevas.some((o) => o.gravedad !== 'leve')) {
        if (ronda > 1) estado = 'corregida'
        break
      }
      const bien = await corregir(nuevas, ronda)
      const aplicoGraves = nuevas.some((o) => o.gravedad === 'grave' && o.decision === 'aplicada')
      estado = bien ? 'corregida' : 'dudas'
      // Volver a opinar vale la pena si cambió algo importante, o siempre en la revisión máxima.
      if (!bien || !(aplicoGraves || nivel === 'maxima')) break
    }
    const restos = pasarFiltros(actual.textos, 99).filter((o) => o.gravedad === 'grave' && !objeciones.some((x) => x.problema === o.problema && x.decision === 'rechazada'))
    if (restos.length) {
      estado = 'dudas'
      for (const o of restos) if (!objeciones.some((x) => x.problema === o.problema && !x.decision)) objeciones.push(o)
    }
  } catch (x) {
    if (m.cancelar.aborted) throw x
    // Hay una consigna escrita: se entrega con el aviso, en lugar de perder el trabajo.
    estado = 'cortada'
    aviso = m.conformarse.aborted ? 'La cortaste antes de que terminara.' : `La revisión no pudo terminar. ${pasos.findLast((p) => p.estado === 'fallo')?.detalle ?? ''}`.trim()
  }

  return {
    respuesta: { textos: actual.textos, preguntas: actual.preguntas }, costo, investigacion,
    informe: {
      nivel, estado, aviso, pasos, objeciones, entendio, entendioAntes, hechos: investigacion?.hechos ?? [], archivos: investigacion?.archivos ?? [],
      ms: Date.now() - inicio, sobre: JSON.stringify(actual.textos)
    }
  }
}
