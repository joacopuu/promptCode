import type { Borrador, Estilo, Idioma, Modelo, Proyecto, SeccionId, Textos } from './tipos'
import { SECCIONES } from './tipos'
import { lineasDeEstilo } from './estilos'
import { verificacionSugerida } from './tareas'
import { buscarModelo, MODELOS } from './modelos'

export const NOMBRES: Record<SeccionId, { es: string; en: string; ayuda: string; etiqueta: string }> = {
  objetivo: { es: 'Objetivo', en: 'Goal', etiqueta: 'tarea', ayuda: 'El resultado que querés, en una oración.' },
  contexto: { es: 'Contexto', en: 'Context', etiqueta: 'contexto', ayuda: 'Lo que Claude no puede descubrir leyendo el proyecto: decisiones, síntomas, para quién es.' },
  referencias: { es: 'Referencias', en: 'References', etiqueta: 'referencias', ayuda: 'Archivos o patrones a seguir. Los que marques a la izquierda se agregan solos.' },
  alcance: { es: 'Alcance', en: 'Scope', etiqueta: 'alcance', ayuda: 'Qué incluye y qué queda afuera.' },
  restricciones: { es: 'Restricciones', en: 'Constraints', etiqueta: 'restricciones', ayuda: 'Una regla por línea, con su motivo.' },
  enfoque: { es: 'Enfoque', en: 'Approach', etiqueta: 'enfoque', ayuda: 'Cómo encarar el trabajo. Los estilos elegidos se agregan solos.' },
  verificacion: { es: 'Verificación', en: 'Verification', etiqueta: 'verificacion', ayuda: 'Qué tiene que ejecutar Claude para saber que terminó bien.' },
  entrega: { es: 'Entrega', en: 'Deliverable', etiqueta: 'entrega', ayuda: 'Qué querés ver al final.' }
}

export const textosVacios = (): Textos =>
  Object.fromEntries(SECCIONES.map((s) => [s, ''])) as Textos

export interface Entorno {
  modelos?: Modelo[]
  propios?: Estilo[]
}

/** Claude Code corta una referencia @ en el primer espacio, así que esas rutas van entre comillas invertidas. */
export const mencion = (ruta: string): string => (/\s/.test(ruta) ? `\`${ruta}\`` : `@${ruta}`)

/** Si el texto ya nombra esa ruta completa, y no otra más larga que la contiene. */
const nombra = (texto: string, ruta: string): boolean => {
  for (let i = texto.indexOf(ruta); i >= 0; i = texto.indexOf(ruta, i + 1)) {
    if (!/[\p{L}\p{N}_/\\.-]/u.test(texto[i - 1] ?? ' ') && !/^(?:[\p{L}\p{N}_/\\-]|\.[\p{L}\p{N}])/u.test(texto.slice(i + ruta.length))) return true
  }
  return false
}

const NUEVOS = {
  necesarios: {
    es: 'Creá archivos o carpetas nuevos solo si hacen falta, y contame cuáles.',
    en: 'Create new files or folders only if they are needed, and tell me which ones.'
  },
  ninguno: {
    es: 'Trabajá sobre los archivos que ya existen, sin crear archivos ni carpetas.',
    en: 'Work on the files that already exist, without creating files or folders.'
  }
}

/** En un chat no hay carpeta, comandos ni ramas: esas instrucciones se dejan afuera. */
const SOLO_EN_CARPETA = /\b(?:tests?|captura|screenshots?|rama|branch|archivos?|files?|c[oó]digo|code|coding|programar|subagentes?|spec\.md|proyecto|project|codebase|publicar)\b/i
export function lineasDeEstiloPara(b: Borrador, propios: Estilo[] = []): string[] {
  const lineas = lineasDeEstilo(b.opciones.estilos, b.opciones.idioma, propios)
  return b.opciones.destino === 'chat' ? lineas.filter((l) => !SOLO_EN_CARPETA.test(l)) : lineas
}

/** Líneas que la app suma a una sección por los archivos, estilos y modelo elegidos. */
export function lineasAutomaticas(b: Borrador, seccion: SeccionId, { modelos = MODELOS, propios = [] }: Entorno = {}): string[] {
  const { idioma, estilos, modelo } = b.opciones
  const lineas: string[] = []
  const enChat = b.opciones.destino === 'chat'
  if (enChat) {
    if (seccion === 'referencias') lineas.push(...b.archivos.filter((a) => !nombra(b.textos.referencias, a)).map((a) => (idioma === 'es' ? `Te adjunto ${a.split('/').pop()}.` : `I am attaching ${a.split('/').pop()}.`)))
    return seccion === 'enfoque' ? lineasDeEstiloPara(b, propios) : lineas
  }
  if (seccion === 'referencias') {
    lineas.push(...b.archivos.filter((a) => !nombra(b.textos.referencias, a)).map(mencion))
  }
  if (seccion === 'alcance' && b.opciones.nuevos !== 'libre') lineas.push(NUEVOS[b.opciones.nuevos][idioma])
  if (seccion === 'enfoque') lineas.push(...lineasDeEstiloPara(b, propios))
  for (const ajuste of buscarModelo(modelo, modelos).ajustes) {
    if (ajuste.seccion !== seccion) continue
    if (ajuste.estilos && !ajuste.estilos.some((id) => estilos.some((e) => e.id === id))) continue
    lineas.push(ajuste.texto[idioma])
  }
  return lineas
}

export interface Tramo {
  seccion: SeccionId
  titulo: string
  cuerpo: string
}

const enLista = (lineas: string[]): string => lineas.map((l) => `- ${l.replace(/^[-*•]\s+/, '')}`).join('\n')
const renglones = (texto: string): string[] => texto.split('\n').map((l) => l.trim()).filter(Boolean)

export function componer(b: Borrador, entorno: Entorno = {}): Tramo[] {
  const { idioma, formato, mayusculas } = b.opciones
  const tramos: Tramo[] = []
  for (const seccion of SECCIONES) {
    if (b.apagadas.includes(seccion)) continue
    const propio = b.textos[seccion].trim()
    const auto = lineasAutomaticas(b, seccion, entorno)
    if (!propio && !auto.length) continue

    let cuerpo: string
    if (seccion === 'restricciones') {
      const marca = idioma === 'es' ? 'IMPORTANTE: ' : 'IMPORTANT: '
      const reglas = [...renglones(propio), ...auto].map((l) => l.replace(/^[-*•]\s+/, ''))
      cuerpo = enLista(mayusculas ? reglas.map((r) => marca + r) : reglas)
    } else if (seccion === 'referencias') {
      cuerpo = [propio, auto.length ? enLista(auto) : ''].filter(Boolean).join('\n')
    } else if (formato === 'natural') {
      cuerpo = [propio, auto.join(' ')].filter(Boolean).join(' ')
    } else {
      cuerpo = [propio, auto.length > 1 || (propio && auto.length) ? enLista(auto) : auto.join('')].filter(Boolean).join('\n')
    }
    tramos.push({ seccion, titulo: NOMBRES[seccion][idioma], cuerpo })
  }
  return tramos
}

/** Lo que se escribe alrededor del cuerpo de cada sección según el formato. */
export function envoltorio(tramo: Tramo, formato: Borrador['opciones']['formato'], idioma: Idioma): [string, string] {
  if (formato === 'xml') {
    const etiqueta = idioma === 'es' ? NOMBRES[tramo.seccion].etiqueta : NOMBRES[tramo.seccion].en.toLowerCase()
    return [`<${etiqueta}>\n`, `\n</${etiqueta}>`]
  }
  // El objetivo abre el prompt sin título: es lo primero que se lee.
  if (tramo.seccion === 'objetivo') return ['', '']
  if (formato === 'titulos') return [`## ${tramo.titulo}\n`, '']
  return tramo.seccion === 'restricciones' || tramo.seccion === 'referencias' ? [`${tramo.titulo}:\n`, ''] : ['', '']
}

export function textoFinal(b: Borrador, entorno: Entorno = {}): string {
  return componer(b, entorno)
    .map((t) => {
      const [antes, despues] = envoltorio(t, b.opciones.formato, b.opciones.idioma)
      return antes + t.cuerpo + despues
    })
    .join('\n\n')
}

/** Reparte el pedido en secciones sin usar IA. No inventa nada: solo ordena lo que escribiste. */
export function armarSinIA(b: Borrador, proyecto: Proyecto | null): Textos {
  const textos = textosVacios()
  const pedido = b.pedido.trim()
  const corte = pedido.match(/^[\s\S]*?(?:[.!?](?=\s)|\n|$)/)
  textos.objetivo = (corte?.[0] ?? pedido).trim()
  const resto = pedido.slice(corte?.[0].length ?? 0)
  const reglas: string[] = []
  const contexto: string[] = []
  for (const frase of resto.split(/(?<=[.!?])\s+|\n+/).map((f) => f.trim()).filter(Boolean)) {
    const esRegla = /^(?:-\s*)?(?:no|nunca|siempre|sin|evit|never|always|don['’]t|do not|avoid|without)\b/i.test(frase) || /^evit/i.test(frase)
    ;(esRegla ? reglas : contexto).push(frase)
  }
  const respuestas = b.preguntas.filter((p) => p.respuesta.trim()).map((p) => `${p.pregunta} ${p.respuesta.trim()}`)
  textos.contexto = [contexto.join(' '), b.notas.trim(), ...respuestas].filter(Boolean).join('\n')
  textos.restricciones = reglas.join('\n')
  textos.verificacion = verificacionSugerida(proyecto, b.opciones.idioma, pedido)
  return textos
}
