import type { Estilo, EstiloElegido, Idioma, Intensidad } from './tipos'

export const ESTILOS: Estilo[] = [
  {
    id: 'ambicioso',
    nombre: 'Ambicioso',
    descripcion: 'Entrega la versión completa, no la mínima que cumple.',
    esfuerzo: 0,
    aporta: {
      es: [
        'Sé ambicioso dentro del alcance: quiero la versión completa, no la mínima que cumple con el pedido.',
        'Resolvé también los estados vacíos, de carga y de error, y los casos límite que un usuario real va a encontrar.',
        'Si hay una continuación natural que hace mucho mejor el resultado, incluila y contame cuál fue.'
      ],
      en: [
        'Be ambitious within the scope: I want the full version, not the smallest one that satisfies the request.',
        'Also handle the empty, loading and error states, and the edge cases a real user will run into.',
        'If a natural follow-on makes the result much better, include it and tell me what it was.'
      ]
    }
  },
  {
    id: 'disenador',
    nombre: 'Diseñador',
    descripcion: 'Cuida lo visual y la experiencia de uso tanto como el código.',
    esfuerzo: 0,
    aporta: {
      es: [
        'Tratá el diseño visual como parte del trabajo: jerarquía clara, espaciado consistente y tipografía elegida a propósito para este proyecto.',
        'Sacá una captura del resultado en tamaño escritorio y celular, miralas con ojo crítico y corregí lo que no convenza.',
        'Proponé una dirección visual propia en lugar del aspecto genérico de plantilla, y explicala en dos oraciones.'
      ],
      en: [
        'Treat visual design as part of the job: clear hierarchy, consistent spacing, and typography chosen on purpose for this project.',
        'Take a screenshot of the result at desktop and mobile sizes, look at them critically, and fix what does not hold up.',
        'Propose a visual direction of its own instead of a generic template look, and explain it in two sentences.'
      ]
    }
  },
  {
    id: 'intrepido',
    nombre: 'Intrépido',
    descripcion: 'Se anima a replantear la solución y prueba algo audaz.',
    esfuerzo: 1,
    aporta: {
      es: [
        'Tenés permiso para replantear la solución actual si encontrás una claramente mejor.',
        'Trabajá en una rama aparte, así puedo descartar el experimento sin perder nada.',
        'Al terminar, contame qué idea convencional descartaste, por qué, y qué riesgo tiene la que elegiste.'
      ],
      en: [
        'You have permission to rethink the current solution if you find a clearly better one.',
        'Work on a separate branch so I can discard the experiment without losing anything.',
        'When you finish, tell me which conventional idea you rejected, why, and what risk your choice carries.'
      ]
    }
  },
  {
    id: 'quirurgico',
    nombre: 'Quirúrgico',
    descripcion: 'Toca lo mínimo posible y deja el resto como está.',
    esfuerzo: 0,
    aporta: {
      es: [
        'Hacé el cambio más chico que resuelva el pedido por completo.',
        'Si ves otras mejoras, anotalas al final en lugar de hacerlas.',
        'Mantené los nombres, el formato y las interfaces públicas que ya existen.'
      ],
      en: [
        'Make the smallest change that fully solves the request.',
        'If you see other improvements, list them at the end instead of making them.',
        'Keep existing names, formatting and public interfaces as they are.'
      ]
    }
  },
  {
    id: 'arquitecto',
    nombre: 'Arquitecto',
    descripcion: 'Primero presenta un plan y espera tu aprobación.',
    esfuerzo: 1,
    aporta: {
      es: [
        'Antes de editar, presentame un plan con los archivos que vas a tocar y esperá mi aprobación.',
        'Incluí las alternativas que consideraste y por qué recomendás una.',
        'Dividí el trabajo en etapas que se puedan probar por separado.'
      ],
      en: [
        'Before editing, show me a plan listing the files you will touch and wait for my approval.',
        'Include the alternatives you considered and why you recommend one.',
        'Split the work into stages that can be tested separately.'
      ]
    }
  },
  {
    id: 'detective',
    nombre: 'Detective',
    descripcion: 'Busca la causa real de un error antes de arreglarlo.',
    esfuerzo: 1,
    aporta: {
      es: [
        'Primero reproducí el problema, idealmente con un test que falle, y recién después corregilo.',
        'Arreglá la causa de fondo, no el síntoma, y explicame la evidencia que la confirma.',
        'Buscá si el mismo error aparece en otras partes del proyecto y avisame dónde.'
      ],
      en: [
        'Reproduce the problem first, ideally with a failing test, and only then fix it.',
        'Fix the root cause rather than the symptom, and explain the evidence that confirms it.',
        'Check whether the same bug appears elsewhere in the project and tell me where.'
      ]
    }
  },
  {
    id: 'entrevistador',
    nombre: 'Entrevistador',
    descripcion: 'Te hace preguntas hasta entender bien qué necesitás.',
    esfuerzo: 0,
    aporta: {
      es: [
        'Antes de construir, entrevistame sobre lo que no esté definido: funcionamiento, experiencia de uso, casos límite y qué queda afuera.',
        'Cuando las respuestas alcancen, escribí la especificación en SPEC.md.',
        'No empieces a programar hasta que yo confirme la especificación.'
      ],
      en: [
        'Before building, interview me about whatever is undefined: behavior, user experience, edge cases and what is out of scope.',
        'Once the answers are enough, write the spec to SPEC.md.',
        'Do not start coding until I confirm the spec.'
      ]
    }
  },
  {
    id: 'guardian',
    nombre: 'Guardián',
    descripcion: 'Prioriza la seguridad y que no se rompa nada.',
    esfuerzo: 1,
    aporta: {
      es: [
        'Priorizá la estabilidad: lo que hoy funciona tiene que seguir funcionando igual.',
        'Agregá tests para los casos límite que este cambio pueda afectar.',
        'Al final, pedile a un subagente que revise los cambios buscando fallas de seguridad o de funcionamiento, sin comentar estilo.'
      ],
      en: [
        'Prioritize stability: whatever works today must keep working the same way.',
        'Add tests for the edge cases this change could affect.',
        'At the end, have a subagent review the changes for security or correctness problems, skipping style.'
      ]
    }
  },
  {
    id: 'veloz',
    nombre: 'Veloz',
    descripcion: 'Arma rápido un prototipo para probar la idea.',
    esfuerzo: -1,
    aporta: {
      es: [
        'Quiero un prototipo que funcione para probar la idea: elegí el camino más directo.',
        'Dejá afuera lo que no haga falta para la prueba y listalo como pendiente.',
        'Si algo no está claro, elegí una opción razonable, seguí y contame cuál elegiste.'
      ],
      en: [
        'I want a working prototype to test the idea: take the most direct path.',
        'Leave out anything the test does not need and list it as pending.',
        'If something is unclear, pick a sensible option, keep going, and tell me what you chose.'
      ]
    }
  },
  {
    id: 'profesor',
    nombre: 'Profesor',
    descripcion: 'Explica cada decisión para que aprendas mientras trabaja.',
    esfuerzo: 0,
    aporta: {
      es: [
        'Estoy aprendiendo: explicá las decisiones importantes en lenguaje simple, con el motivo de cada una.',
        'Definí los términos técnicos la primera vez que aparezcan.',
        'Terminá con tres cosas que me convenga aprender para entender mejor este cambio.'
      ],
      en: [
        'I am learning: explain the important decisions in plain language, with the reason for each.',
        'Define technical terms the first time they appear.',
        'Finish with three things worth learning to understand this change better.'
      ]
    }
  },
  {
    id: 'autonomo',
    nombre: 'Autónomo',
    descripcion: 'Trabaja de corrido sin frenar a consultar cada paso.',
    esfuerzo: 1,
    aporta: {
      es: [
        'Terminá el trabajo completo antes de responder. Si un detalle no está claro, elegí la opción más razonable, seguí y anotá qué elegiste.',
        'Frená solo antes de algo riesgoso o difícil de deshacer, como borrar datos o publicar.',
        'Si algo falla, buscá la causa y probá otro camino antes de darlo por imposible.'
      ],
      en: [
        'Finish the whole job before you reply. If a detail is unclear, choose the most sensible option, keep going, and note what you chose.',
        'Stop only before something risky or hard to undo, such as deleting data or publishing.',
        'If something fails, find the cause and try another path before calling it impossible.'
      ]
    }
  },
  {
    id: 'optimizador',
    nombre: 'Optimizador',
    descripcion: 'Mide primero y mejora solo lo que de verdad pesa.',
    esfuerzo: 1,
    aporta: {
      es: [
        'Medí dónde se va el tiempo o la memoria antes de cambiar nada, y atacá primero lo que más pesa.',
        'Descartá las optimizaciones que compliquen el código sin una mejora medible.',
        'Tené en cuenta una computadora modesta, no solo la de desarrollo.'
      ],
      en: [
        'Measure where the time or memory goes before changing anything, and tackle the heaviest part first.',
        'Drop any optimization that complicates the code without a measurable gain.',
        'Keep a modest computer in mind, not just the development machine.'
      ]
    }
  },
  {
    id: 'cirujano-orden',
    nombre: 'Ordenado',
    descripcion: 'Reorganiza el código sin cambiar lo que hace.',
    esfuerzo: 0,
    aporta: {
      es: [
        'Mejorá la estructura sin cambiar el comportamiento, en pasos chicos que se puedan revisar por separado.',
        'Uní el código duplicado solo cuando de verdad representa la misma idea.',
        'Borrá lo que ya no se usa y contame cómo comprobaste que no se usaba.'
      ],
      en: [
        'Improve the structure without changing behavior, in small steps that can be reviewed separately.',
        'Merge duplicated code only when it truly represents the same idea.',
        'Delete what is no longer used and tell me how you confirmed it was unused.'
      ]
    }
  },
  {
    id: 'explorador',
    nombre: 'Explorador',
    descripcion: 'Investiga y te informa, sin modificar nada.',
    esfuerzo: 0,
    aporta: {
      es: [
        'Solo investigá: no modifiques ningún archivo.',
        'Empezá por la respuesta y después mostrá la evidencia, con archivo y línea.',
        'Cerrá con los próximos pasos que recomendás, ordenados por impacto.'
      ],
      en: [
        'Investigate only: do not modify any file.',
        'Start with the answer and then show the evidence, with file and line.',
        'Close with the next steps you recommend, ordered by impact.'
      ]
    }
  },
  {
    id: 'economico',
    nombre: 'Económico',
    descripcion: 'Gasta menos: lee poco y responde corto.',
    esfuerzo: -1,
    aporta: {
      es: [
        'Leé solo los archivos que hagan falta para esta tarea y evitá recorrer todo el proyecto.',
        'Hacé el trabajo vos mismo, sin repartirlo en subagentes.',
        'Cerrá con un resumen de no más de cinco líneas.'
      ],
      en: [
        'Read only the files this task needs and avoid going through the whole project.',
        'Do the work yourself instead of handing it to subagents.',
        'Close with a summary of five lines at most.'
      ]
    }
  }
]

const CHOQUES: [string, string, string][] = [
  ['ambicioso', 'quirurgico', 'uno pide la versión completa y el otro el cambio más chico'],
  ['ambicioso', 'veloz', 'uno pide la versión completa y el otro un prototipo recortado'],
  ['intrepido', 'quirurgico', 'uno invita a replantear y el otro a tocar lo mínimo'],
  ['intrepido', 'guardian', 'uno invita a replantear y el otro a no mover lo que funciona'],
  ['veloz', 'guardian', 'uno recorta y el otro suma controles'],
  ['veloz', 'arquitecto', 'uno va directo y el otro espera tu aprobación'],
  ['veloz', 'entrevistador', 'uno decide solo y el otro te pregunta'],
  ['autonomo', 'entrevistador', 'uno sigue sin consultar y el otro te pregunta'],
  ['autonomo', 'arquitecto', 'uno sigue sin consultar y el otro espera tu aprobación'],
  ['explorador', 'ambicioso', 'uno no modifica nada y el otro construye la versión completa'],
  ['explorador', 'veloz', 'uno no modifica nada y el otro arma un prototipo'],
  ['economico', 'guardian', 'uno lee lo mínimo y el otro revisa todo'],
  ['intrepido', 'cirujano-orden', 'uno invita a replantear y el otro conserva el comportamiento']
]

export const NIVELES: Record<Intensidad, string> = { 1: 'Suave', 2: 'Media', 3: 'Fuerte' }

export function esEstilo(e: unknown): e is Estilo {
  const x = e as Estilo
  const lista = (l: unknown): boolean => Array.isArray(l) && l.every((t) => typeof t === 'string')
  return !!x && [x.id, x.nombre, x.descripcion].every((t) => typeof t === 'string' && t) && lista(x.aporta?.es) && lista(x.aporta?.en)
}

export function buscarEstilo(id: string, propios: Estilo[] = []): Estilo | undefined {
  return propios.find((e) => e.id === id) ?? ESTILOS.find((e) => e.id === id)
}

export function lineasDeEstilo(
  elegidos: EstiloElegido[],
  idioma: Idioma,
  propios: Estilo[] = []
): string[] {
  const lineas = elegidos.flatMap(({ id, intensidad }) => {
    const estilo = buscarEstilo(id, propios)
    if (!estilo) return []
    const textos = estilo.aporta[idioma].length ? estilo.aporta[idioma] : estilo.aporta.es
    return textos.slice(0, intensidad)
  })
  return [...new Set(lineas)]
}

export function choquesEntre(elegidos: EstiloElegido[]): string[] {
  const ids = new Set(elegidos.map((e) => e.id))
  return CHOQUES.filter(([a, b]) => ids.has(a) && ids.has(b)).map(
    ([a, b, motivo]) => `${buscarEstilo(a)!.nombre} y ${buscarEstilo(b)!.nombre} tiran para lados opuestos: ${motivo}.`
  )
}
