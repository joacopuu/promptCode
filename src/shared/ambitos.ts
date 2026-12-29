import type { Idioma, Proyecto } from './tipos'

/** De qué se trata el proyecto. Cambia qué tiene que contemplar una buena consigna y cómo se comprueba el resultado. */
export interface Ambito {
  id: string
  nombre: string
  pistas: RegExp
  tecnologias?: RegExp
  /** Extensiones que delatan el ámbito, y cuántos archivos hacen falta para que cuenten. */
  archivos?: RegExp
  /** No es programación: las comprobaciones con tests y comandos no corresponden. */
  sinCodigo?: boolean
  /** Lo que un especialista no dejaría afuera. Se le da al redactor y al que contrasta. */
  cubrir: string
  verificar: Record<Idioma, string>
}

export const AMBITOS: Ambito[] = [
  {
    id: 'juego', nombre: 'videojuego', pistas: /\b(juegos?|videojuegos?|jugador\w*|enemig\w+|niveles|sprites?|godot|unity|unreal|roblox|game|puntaje|hitbox)\b/gi,
    tecnologias: /Godot|Unity|Unreal|Phaser|Pygame|Roblox/, archivos: /\.(?:gd|tscn|unity|uproject|rbxlx?|gdshader)$/i,
    cubrir: 'qué siente y qué hace el jugador, controles, reglas y condiciones de victoria y derrota, ritmo y dificultad, respuesta visual y sonora a cada acción, y rendimiento por cuadro en el equipo de destino',
    verificar: { es: 'Ejecutá el juego y jugá la parte modificada de principio a fin. Contame qué acciones probaste, qué pasó en cada una y si hubo errores en la consola.', en: 'Run the game and play the changed part from start to finish. Tell me which actions you tried, what happened in each, and whether the console showed errors.' }
  },
  {
    id: 'movil', nombre: 'app móvil', pistas: /\b(app (?:m[oó]vil|de celular|para (?:el )?(?:celular|m[oó]vil|android|iphone|ios))|android|ios|iphone|play store|app store|notificaciones push)\b/gi,
    tecnologias: /React Native|Expo|Flutter|Android|iOS/, archivos: /\.(?:swift|kt|dart)$/i,
    cubrir: 'plataformas y versiones, permisos del sistema, uso sin conexión o con mala señal, tamaños de pantalla, teclado y gestos, y qué pasa al salir y volver a la app',
    verificar: { es: 'Probalo en un emulador o dispositivo, con pantalla chica y grande, y con la conexión cortada. Mostrame una captura de cada caso.', en: 'Try it on an emulator or device, on small and large screens, and with the connection off. Show me a screenshot of each case.' }
  },
  {
    id: 'ia', nombre: 'producto con IA', pistas: /\b(chatbots?|agentes? de ia|inteligencia artificial|llm|gpt|embeddings?|rag|fine.?tun\w+|modelo de lenguaje|prompt del sistema)\b/gi,
    tecnologias: /API de IA/,
    cubrir: 'qué entra y qué sale del modelo, qué hacer cuando responde mal o no responde, datos que no debe recibir, costo y demora por pedido, y ejemplos reales para medir la calidad antes y después',
    verificar: { es: 'Armá un conjunto de al menos diez casos, con algunos difíciles, y mostrame el resultado esperado y el obtenido en cada uno.', en: 'Build a set of at least ten cases, including hard ones, and show me the expected and actual result of each.' }
  },
  {
    id: 'datos', nombre: 'análisis de datos', pistas: /\b(datasets?|datos (?:de|del)|an[aá]lisis de datos|csv|excel|planillas?|gr[aá]ficos?|estad[ií]stic\w+|pandas|power ?bi|sql|reportes?|m[eé]tricas)\b/gi,
    tecnologias: /Jupyter|Python para datos|^R$/, archivos: /\.(?:ipynb|csv|tsv|parquet|rmd|r|xlsx)$/i,
    cubrir: 'de dónde salen los datos y qué significa cada columna, período y unidades, datos faltantes, repetidos o fuera de rango, qué decisión se va a tomar con el resultado, y que se pueda repetir desde cero',
    verificar: { es: 'Contrastá los totales contra la fuente original y revisá a mano al menos cinco filas. Mostrame cuántos registros entraron, cuántos quedaron afuera y por qué.', en: 'Check the totals against the original source and verify at least five rows by hand. Show me how many records came in, how many were dropped, and why.' }
  },
  {
    id: 'hardware', nombre: 'electrónica o robótica', pistas: /\b(arduino|esp32|esp8266|raspberry|sensor(?:es)?|microcontrolador\w*|rob[oó]tica|robots?|circuitos?|plc|impresora 3d|firmware)\b/gi,
    tecnologias: /Arduino|PlatformIO/, archivos: /\.(?:ino|kicad_(?:sch|pcb)|stl|scad)$/i,
    cubrir: 'placa y componentes exactos, conexiones por pin, tensiones y consumo, tiempos, qué hacer si un sensor falla, y qué se puede simular antes de conectar algo',
    verificar: { es: 'Compilá para la placa indicada y dame una lista de prueba paso a paso: qué conectar, qué medir y qué valor esperar en cada punto.', en: 'Compile for the target board and give me a step-by-step test list: what to connect, what to measure, and which value to expect at each point.' }
  },
  {
    id: 'infra', nombre: 'servidores e infraestructura', pistas: /\b(docker|kubernetes|k8s|terraform|nginx|vps|servidor(?:es)?|despliegue|deploy\w*|ci\/cd|pipeline|aws|azure|backups?)\b/gi,
    tecnologias: /Docker|Terraform/, archivos: /(?:\.tf|dockerfile)$/i,
    cubrir: 'entorno al que aplica, qué servicios no se pueden cortar, cómo volver atrás, manejo de claves, costo, y quién se entera si algo falla',
    verificar: { es: 'Mostrame primero el plan de cambios sin aplicarlo. Después de aplicarlo en un entorno de prueba, comprobá que el servicio responde y que se puede volver atrás.', en: 'Show me the change plan first without applying it. After applying it in a test environment, confirm the service responds and that it can be rolled back.' }
  },
  {
    id: 'automatizacion', nombre: 'automatización', pistas: /\b(automatiz\w+|scraping|scraper|web ?scrap\w+|bots?|macros?|cron|tarea programada|zapier|n8n|make\.com|scripts?)\b/gi,
    cubrir: 'qué la dispara y cada cuánto, qué pasa si corre dos veces o se corta a la mitad, límites y condiciones de uso de los servicios, registro de lo que hizo, y cómo se frena',
    verificar: { es: 'Hacé una corrida de prueba sin efectos reales y mostrame qué habría hecho. Después corrélo dos veces seguidas y confirmá que la segunda no duplica nada.', en: 'Do a dry run with no real effects and show me what it would have done. Then run it twice in a row and confirm the second run duplicates nothing.' }
  },
  {
    id: 'api', nombre: 'servidor o API', pistas: /\b(api|endpoints?|backend|base de datos|webhooks?|microservicios?|autenticaci[oó]n|migraci[oó]n(?:es)?)\b/gi,
    tecnologias: /Express|NestJS|Django|FastAPI|Flask|Laravel|Spring|Rails|Prisma|Go|\.NET/,
    cubrir: 'quién puede llamar a cada cosa, validación de lo que entra, forma exacta de las respuestas y los errores, compatibilidad con quienes ya la usan, y cambios en los datos que no se puedan deshacer',
    verificar: { es: 'Escribí tests del caso correcto, de datos inválidos y de alguien sin permiso, y mostrame la respuesta real de cada uno.', en: 'Write tests for the valid case, invalid data, and a caller without permission, and show me the actual response of each.' }
  },
  {
    id: 'web', nombre: 'sitio o app web', pistas: /\b(web|sitios?|p[aá]ginas?|landing|tienda online|e-?commerce|frontend|formularios?|navegador|seo|dashboard)\b/gi,
    tecnologias: /React|Next|Vue|Nuxt|Svelte|Astro|Angular|HTML|Tailwind|WordPress/, archivos: /\.(?:html|css|jsx|tsx|vue|svelte|astro)$/i,
    cubrir: 'quién la usa y desde qué dispositivo, estados vacíos, de carga y de error, uso con teclado y lectores de pantalla, velocidad de carga, y qué pasa con lo que ya está publicado',
    verificar: { es: 'Abrilo en el navegador en tamaño celular y escritorio, recorré la función completa y mostrame capturas y los errores de la consola, si hay.', en: 'Open it in the browser at mobile and desktop sizes, go through the whole feature, and show me screenshots and any console errors.' }
  },
  {
    id: 'escritorio', nombre: 'programa de escritorio', pistas: /\b(programa de escritorio|app(?:licaci[oó]n)? de (?:escritorio|computadora|windows)|electron|instalador|\.exe)\b/gi,
    tecnologias: /Electron|Tauri|WPF|Qt/,
    cubrir: 'sistemas y equipos donde corre, memoria y arranque, dónde guarda los datos, qué pasa al cerrarlo a la mitad de algo, e instalación y actualización',
    verificar: { es: 'Generá la versión instalable, probala en limpio y recorré la función de punta a punta, incluido cerrar y volver a abrir.', en: 'Build the installable version, try it from a clean state, and go through the feature end to end, including closing and reopening.' }
  },
  {
    id: 'estudio', nombre: 'trabajo de estudio', sinCodigo: true, pistas: /\b(tp|trabajo pr[aá]ctico|facultad|universidad|escuela|materia|parcial|examen|monograf[ií]a|tesis|tesina|apuntes?|estudiar|resumen de|profesor\w*)\b/gi,
    cubrir: 'consigna original de la materia, nivel esperado, extensión y formato, bibliografía permitida, forma de citar, y si la persona quiere aprender el tema o solo ordenar lo que ya sabe',
    verificar: { es: 'Contrastá el resultado con cada punto de la consigna original y marcá cuál está cubierto y dónde. Señalá toda afirmación que no salga de las fuentes dadas.', en: 'Check the result against each point of the original assignment and mark which are covered and where. Flag every claim that does not come from the given sources.' }
  },
  {
    id: 'investigacion', nombre: 'investigación', sinCodigo: true, pistas: /\b(investig\w+ sobre|fuentes|bibliograf[ií]a|papers?|estado del arte|comparativa|relevamiento|benchmark de)\b/gi,
    cubrir: 'la pregunta exacta y la decisión que depende de ella, qué fuentes valen y de qué fechas, cómo tratar datos que se contradicen, y cuánto detalle hace falta',
    verificar: { es: 'Acompañá cada afirmación con su fuente y fecha. Separá lo confirmado por dos fuentes independientes de lo que aparece en una sola.', en: 'Attach a source and date to every claim. Separate what two independent sources confirm from what appears in only one.' }
  },
  {
    id: 'negocio', nombre: 'negocio o gestión', sinCodigo: true, pistas: /\b(plan de negocios?|presupuestos?|propuesta comercial|clientes? potencial\w*|ventas|marketing|campa[ñn]as?|proveedor\w*|estrategia|emprendimiento|cotizaci[oó]n)\b/gi,
    cubrir: 'a quién está dirigido y qué tiene que decidir, números reales y de dónde salen, supuestos dichos como supuestos, plazos, y riesgos',
    verificar: { es: 'Rehacé cada cuenta y mostrala. Listá los supuestos por separado y marcá cuáles cambian la conclusión si resultan falsos.', en: 'Redo every calculation and show it. List the assumptions separately and mark which ones would change the conclusion if wrong.' }
  },
  {
    id: 'contenido', nombre: 'texto o contenido', sinCodigo: true, pistas: /\b(art[ií]culos?|cuentos?|novelas?|guion(?:es)?|gui[oó]n|posts?|publicaci[oó]n(?:es)?|redact\w+|escrib\w+ (?:un|una|el|la) (?:texto|carta|correo|mail|discurso|historia|libro)|traduc\w+|corrector|newsletter|subt[ií]tulos)\b/gi,
    archivos: /\.(?:docx|odt|tex)$/i,
    cubrir: 'quién lo lee y qué tiene que pensar o hacer después, tono con un ejemplo, extensión, qué datos son verificables, y qué frases o enfoques evitar',
    verificar: { es: 'Releelo como la persona a la que está dirigido y marcá dónde se perdería o dejaría de leer. Corregilo, y listá aparte cada dato que haya que confirmar.', en: 'Reread it as its intended reader and mark where they would get lost or stop reading. Fix that, and list separately every fact that needs confirming.' }
  }
]

const distintas = (texto: string, r: RegExp): number => new Set((texto.match(r) ?? []).map((m) => m.toLowerCase())).size

/** Lo que dice la carpeta se calcula una vez por proyecto: puede tener miles de archivos y esto corre con cada tecla. */
const deCarpeta = new WeakMap<Proyecto, Map<string, number>>()
function puntosDeCarpeta(p: Proyecto): Map<string, number> {
  let m = deCarpeta.get(p)
  if (m) return m
  m = new Map()
  for (const a of AMBITOS) {
    let n = 0
    if (a.archivos) for (const x of p.archivos) if (a.archivos.test(x.ruta)) n++
    m.set(a.id, (a.tecnologias && p.tecnologias.some((t) => a.tecnologias!.test(t)) ? 2 : 0) + (n && n / p.archivos.length > 0.15 ? 2 : 0))
  }
  deCarpeta.set(p, m)
  return m
}

/** Lo que se pide pesa más que la carpeta: se puede pedir un texto dentro de un proyecto web. */
export function detectarAmbito(pedido: string, proyecto: Proyecto | null): Ambito | null {
  let mejor: Ambito | null = null
  let puntos = 0
  const carpeta = proyecto && puntosDeCarpeta(proyecto)
  for (const a of AMBITOS) {
    const p = distintas(pedido, a.pistas) * 3 + (carpeta?.get(a.id) ?? 0)
    if (p > puntos) {
      mejor = a
      puntos = p
    }
  }
  return mejor
}
