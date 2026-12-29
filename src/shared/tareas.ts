import type { Idioma, Proyecto } from './tipos'
import { detectarAmbito } from './ambitos'

export type TipoTarea = 'error' | 'funcion' | 'diseno' | 'orden' | 'rendimiento' | 'entender' | 'documentar' | 'nuevo'

interface Tarea {
  id: TipoTarea
  nombre: string
  estilo: string
  /** Palabras que delatan el tipo. Las primeras pesan más que las sueltas. */
  fuerte: RegExp
  debil: RegExp
  /** Verificación propia de este tipo de trabajo. {c} es la lista de comandos del proyecto, si hay. */
  verificar: Record<Idioma, string>
  plantilla: string
}

export const TAREAS: Tarea[] = [
  {
    id: 'error', nombre: 'Arreglar un error', estilo: 'detective',
    fuerte: /\b(no (?:anda|funciona|carga|abre|guarda|aparece)|se (?:rompe|cuelga|cierra|traba)|da error|tira error|bugs?|crash\w*|falla|fallan|arregl\w+|corregi\w*|fix)\b/gi,
    debil: /\b(errores?|problema|mal|roto|excepci[oó]n|undefined|null|500|404)\b/gi,
    verificar: {
      es: 'Escribí un test que reproduzca el error y falle antes del arreglo. Después corregilo y mostrame el mismo test pasando.',
      en: 'Write a test that reproduces the bug and fails before the fix. Then fix it and show me the same test passing.'
    },
    plantilla: 'Cuando [qué hacés], pasa [qué ves]. Debería [qué esperabas].\nEmpezó [cuándo o después de qué cambio].'
  },
  {
    id: 'funcion', nombre: 'Agregar algo nuevo', estilo: 'ambicioso',
    fuerte: /\b(agreg\w+|a[ñn]ad\w+|sum[aá]\w*|implement\w+|incorpor\w+|add)\b/gi,
    debil: /\b(quiero|nuev[ao]s?|funci[oó]n|bot[oó]n|p[aá]gina|pantalla|opci[oó]n|poder|puedan?|feature)\b/gi,
    verificar: {
      es: 'Escribí tests del caso principal y de los casos límite, y ejecutalos hasta que pasen. Probá también la función de punta a punta y mostrame el resultado.',
      en: 'Write tests for the main case and the edge cases, and run them until they pass. Also try the feature end to end and show me the result.'
    },
    plantilla: 'Quiero que [quién] pueda [hacer qué].\nHoy lo resuelven [cómo].\nTiene que [condición importante], porque [motivo].'
  },
  {
    id: 'diseno', nombre: 'Mejorar el diseño', estilo: 'disenador',
    fuerte: /\b(redise[ñn]\w+|est[eé]tic\w+|dise[ñn]\w+|se ve (?:feo|mal|viejo|gen[eé]rico)|animaci\w+|responsive|landing)\b/gi,
    debil: /\b(colores?|tipograf[ií]a|visual|lind[ao]|modern[ao]|celular|estilos?|interfaz|ui|css)\b/gi,
    verificar: {
      es: 'Sacá capturas en tamaño celular y escritorio, en claro y oscuro si existe. Revisá que nada se corte ni se superponga, corregí lo que encuentres y mostrame las capturas finales.',
      en: 'Take screenshots at mobile and desktop sizes, in light and dark if both exist. Check that nothing is cut off or overlapping, fix what you find, and show me the final screenshots.'
    },
    plantilla: 'La pantalla [cuál] se ve [qué no te gusta].\nLa usa [quién] para [qué].\nQuiero que transmita [sensación]. Me gusta cómo lo hace [referencia].'
  },
  {
    id: 'orden', nombre: 'Ordenar el código', estilo: 'cirujano-orden',
    fuerte: /\b(refactori\w+|reorgani\w+|orden[aá]\w*|limpi[aá]\w*|duplicad\w+|separ[aá] en|simplific\w+)\b/gi,
    debil: /\b(c[oó]digo|desorden\w*|repetid\w+|archivos? (?:largo|enorme)|legible)\b/gi,
    verificar: {
      es: 'El comportamiento tiene que quedar igual: ejecutá los tests antes de empezar y después de cada etapa. Si una parte no tiene tests, escribilos antes de tocarla.',
      en: 'Behavior must stay the same: run the tests before you start and after each stage. If a part has no tests, write them before touching it.'
    },
    plantilla: 'El archivo o módulo [cuál] es difícil de cambiar porque [motivo].\nQuiero poder [qué] sin [qué problema].\nLo que se ve desde afuera no puede cambiar.'
  },
  {
    id: 'rendimiento', nombre: 'Hacerlo más rápido', estilo: 'optimizador',
    fuerte: /\b(optimi[zc]\w+|r[aá]pid[ao]|lent[ao]s?|tarda\w*|rendimiento|performance|se traba)\b/gi,
    debil: /\b(memoria|cpu|peso|pesad[ao]|carga|segundos|fps)\b/gi,
    verificar: {
      es: 'Medí antes de cambiar nada y repetí la misma medición al final. Mostrame los dos números y cómo los obtuviste.',
      en: 'Measure before changing anything and repeat the same measurement at the end. Show me both numbers and how you got them.'
    },
    plantilla: '[Qué acción] tarda [cuánto] y quiero que baje a [meta].\nPasa sobre todo cuando [situación].'
  },
  {
    id: 'entender', nombre: 'Entender el proyecto', estilo: 'explorador',
    fuerte: /\b(explic\w+|c[oó]mo funciona|entender|analiz\w+|investig\w+|revis[aá]\w*|qu[eé] hace|diagn[oó]stic\w+)\b/gi,
    debil: /\b(d[oó]nde|por qu[eé]|opini[oó]n|recomend\w+|mejorar[ií]as|estado)\b/gi,
    verificar: {
      es: 'Respaldá cada afirmación con el archivo y la línea donde se ve. Marcá aparte lo que no pudiste confirmar.',
      en: 'Back every claim with the file and line where it can be seen. Flag separately anything you could not confirm.'
    },
    plantilla: 'Quiero entender [qué parte] porque necesito [para qué].\nMi nivel con esta tecnología es [cuál].'
  },
  {
    id: 'documentar', nombre: 'Escribir documentación', estilo: 'profesor',
    fuerte: /\b(document\w+|readme|gu[ií]a de|manual|comentarios al c[oó]digo)\b/gi,
    debil: /\b(instrucciones|explicaci[oó]n|instalar|uso)\b/gi,
    verificar: {
      es: 'Seguí tus propias instrucciones desde cero y confirmá que cada comando y cada ruta existen y funcionan.',
      en: 'Follow your own instructions from scratch and confirm that every command and path exists and works.'
    },
    plantilla: 'Necesito documentar [qué] para [quién lo va a leer].\nAl terminar de leer tendría que poder [hacer qué].'
  },
  {
    id: 'nuevo', nombre: 'Empezar un proyecto', estilo: 'entrevistador',
    fuerte: /\b(desde cero|proyecto nuevo|cre[aá]\w* (?:un[ao]? )?(?:app|aplicaci[oó]n|juego|sitio|p[aá]gina|programa|bot)|arm[aá]\w* (?:un[ao]? )?(?:app|aplicaci[oó]n|juego|sitio|programa|bot))\b/gi,
    debil: /\b(idea|empezar|quiero hacer|app|juego|sitio)\b/gi,
    verificar: {
      es: 'Dejá el proyecto funcionando con un solo comando, probalo desde una instalación limpia y mostrame una captura o la salida.',
      en: 'Leave the project running with a single command, try it from a clean install, and show me a screenshot or the output.'
    },
    plantilla: 'Quiero hacer [qué] para [quién].\nLo más importante que tiene que lograr es [qué].\nPor ahora queda afuera [qué].'
  }
]

const contar = (texto: string, r: RegExp): number => new Set((texto.match(r) ?? []).map((m) => m.toLowerCase())).size

/** Reconoce el tipo de trabajo por cómo está contado. Devuelve null si no hay señales claras. */
export function detectarTarea(pedido: string): Tarea | null {
  let mejor: Tarea | null = null
  let puntos = 1
  for (const t of TAREAS) {
    const p = contar(pedido, t.fuerte) * 3 + contar(pedido, t.debil)
    if (p > puntos) {
      mejor = t
      puntos = p
    }
  }
  return mejor
}

export function verificacionSugerida(proyecto: Proyecto | null, idioma: Idioma, pedido = ''): string {
  const ambito = detectarAmbito(pedido, proyecto)
  // Un texto o un trabajo de estudio no se comprueba con tests, aunque esté dentro de un proyecto de programación.
  if (ambito?.sinCodigo) return ambito.verificar[idioma]
  const tarea = detectarTarea(pedido)
  const comandos = tarea?.id === 'entender' ? [] : (proyecto?.comprobaciones ?? [])
  const partes: string[] = []
  if (tarea) partes.push(tarea.verificar[idioma])
  if (comandos.length) {
    const lista = comandos.map((c) => `\`${c}\``).join(idioma === 'es' ? ' y ' : ' and ')
    partes.push(
      idioma === 'es'
        ? `Ejecutá ${lista} y seguí corrigiendo hasta que pasen. Mostrame la salida.`
        : `Run ${lista} and keep fixing until they pass. Show me the output.`
    )
  }
  if (!partes.length && ambito) partes.push(ambito.verificar[idioma])
  if (!partes.length) {
    partes.push(
      idioma === 'es'
        ? 'Probá el resultado funcionando de verdad, no solo leyendo el código, y mostrame la evidencia: la salida del comando o una captura.'
        : 'Test the result by actually running it, not just reading the code, and show me the evidence: the command output or a screenshot.'
    )
  }
  return partes.join('\n')
}
