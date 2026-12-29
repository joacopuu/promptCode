import type { Borrador, Proyecto, SeccionId } from './tipos'
import { choquesEntre } from './estilos'
import { textoFinal, type Entorno } from './prompt'
import { verificacionSugerida } from './tareas'
import { ocultarSecretos } from './secretos'
import { comandosInexistentes, RELLENO as FRASES_VIEJAS, rutasInexistentes } from './filtros'

export interface Observacion {
  id: string
  nivel: 'falta' | 'mejora'
  texto: string
  seccion?: SeccionId
  /** Texto que la app puede agregar con un clic. */
  arreglo?: { seccion: SeccionId; texto: string }
}

const ABSOLUTAS = /\b(nunca|jam[aá]s|siempre|never|always)\b/i

export function revisar(b: Borrador, proyecto: Proyecto | null, entorno: Entorno = {}): Observacion[] {
  const obs: Observacion[] = []
  const activa = (s: SeccionId): boolean => !b.apagadas.includes(s)
  const texto = textoFinal(b, entorno)
  const propio = Object.values(b.textos).join('\n')

  if (!activa('objetivo') || !b.textos.objetivo.trim()) {
    obs.push({ id: 'objetivo', nivel: 'falta', seccion: 'objetivo', texto: 'Falta el objetivo. Escribí en una oración qué resultado querés.' })
  } else if (b.textos.objetivo.trim().length > 260) {
    obs.push({ id: 'objetivo-largo', nivel: 'mejora', seccion: 'objetivo', texto: 'El objetivo es largo. Dejá una sola oración y pasá los detalles a Contexto.' })
  }
  if (!activa('verificacion') || !b.textos.verificacion.trim()) {
    obs.push({
      id: 'verificacion',
      nivel: 'falta',
      seccion: 'verificacion',
      texto: 'Falta decirle a Claude cómo comprobar que terminó bien. Es lo que más cambia el resultado.',
      arreglo: { seccion: 'verificacion', texto: verificacionSugerida(proyecto, b.opciones.idioma, b.pedido) }
    })
  }
  for (const [i, choque] of choquesEntre(b.opciones.estilos).entries()) {
    obs.push({ id: `choque-${i}`, nivel: 'falta', seccion: 'enfoque', texto: choque })
  }
  if (b.opciones.destino !== 'chat' && activa('restricciones') && ABSOLUTAS.test(b.textos.restricciones)) {
    obs.push({
      id: 'absolutas',
      nivel: 'mejora',
      seccion: 'restricciones',
      texto: 'Tenés una regla absoluta. Si no puede fallar nunca, pedile a Claude Code que la convierta en un hook: un prompt no lo garantiza.'
    })
  }
  const hueco = texto.match(/(?<![\w/\\.\]])\[[^\]\n]{3,60}\](?![(/\\\[]|\.\w)/)
  if (hueco && !hueco[0].startsWith('[dato')) {
    obs.push({ id: 'hueco', nivel: 'falta', texto: `Quedó un espacio sin completar: ${hueco[0]}` })
  }
  if (b.textos.verificacion.trim() && /^(?:prob[aá]|verific[aá]|revis[aá])\w*(?: (?:que|todo|el c[oó]digo|si))?(?: (?:ande|funcione|est[eé]) ?(?:bien|todo)?)?[.!]?$/i.test(b.textos.verificacion.trim())) {
    obs.push({ id: 'verificacion-vaga', nivel: 'mejora', seccion: 'verificacion', texto: 'La verificación es muy general. Decí qué ejecutar y qué resultado cuenta como correcto.' })
  }
  const enChat = b.opciones.destino === 'chat'
  const [ruta] = enChat ? [] : rutasInexistentes(propio, proyecto)
  if (ruta) obs.push({ id: 'ruta', nivel: 'falta', texto: `@${ruta} no existe en el proyecto. Revisá la ruta.` })
  const [comando] = comandosInexistentes(propio, proyecto)
  if (comando) obs.push({ id: 'comando', nivel: 'falta', texto: `Este proyecto no tiene el comando "${comando}".` })
  const vieja = propio.match(FRASES_VIEJAS)
  if (vieja) {
    obs.push({ id: 'frase-vieja', nivel: 'mejora', texto: `"${vieja[0]}" ya no hace falta. La profundidad se regula con el nivel de esfuerzo.` })
  }
  const enMayusculas = propio.match(/\b[A-ZÁÉÍÓÚÑ]{4,}\b/g) ?? []
  if (b.opciones.mayusculas || enMayusculas.length >= 4) {
    obs.push({ id: 'mayusculas', nivel: 'mejora', texto: 'Los modelos actuales tienden a exagerar lo que va en mayúsculas. Explicar el motivo de la regla funciona mejor.' })
  }
  if (texto.split(/\s+/).length > 900) {
    obs.push({ id: 'largo', nivel: 'mejora', texto: 'El prompt es muy largo. Sacá lo que Claude pueda descubrir leyendo el proyecto.' })
  }
  if (ocultarSecretos(texto).cantidad) {
    obs.push({ id: 'secretos', nivel: 'falta', texto: 'El prompt parece incluir una clave o contraseña. Sacala antes de copiarlo.' })
  }
  return obs
}
