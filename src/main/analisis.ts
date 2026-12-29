import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { Analisis, ArchivoProyecto, Hallazgo } from '../shared/tipos'
import { ocultarSecretos } from '../shared/secretos'

const LENGUAJES: Record<string, string> = {
  ts: 'TypeScript', tsx: 'TypeScript', mts: 'TypeScript', cts: 'TypeScript', js: 'JavaScript', jsx: 'JavaScript', mjs: 'JavaScript', cjs: 'JavaScript',
  py: 'Python', java: 'Java', kt: 'Kotlin', cs: 'C#', cpp: 'C++', cc: 'C++', hpp: 'C++', c: 'C', h: 'C', rs: 'Rust', go: 'Go', rb: 'Ruby', php: 'PHP',
  swift: 'Swift', dart: 'Dart', gd: 'GDScript', lua: 'Lua', html: 'HTML', css: 'CSS', scss: 'CSS', vue: 'Vue', svelte: 'Svelte', sql: 'SQL',
  sh: 'Scripts', ps1: 'Scripts', bat: 'Scripts', md: 'Documentación'
}
const SIN_CONTAR = new Set(['Documentación'])
const ES_TEST = /(?:^|\/)(?:tests?|__tests__|spec|e2e)\/|\.(?:test|spec|e2e)\.[a-z]+$|(?:^|\/)test_[^/]+\.py$|_test\.(?:go|py)$/i
const MAXIMO_POR_ARCHIVO = 1_000_000

const nombrar = (rutas: string[]): string => rutas.slice(0, 5).map((r) => (/\s/.test(r) ? `\`${r}\`` : `@${r}`)).join(', ')

/** Revisión local: no usa IA, no envía nada y no modifica archivos. */
export async function analizar(carpeta: string, archivos: ArchivoProyecto[], sinGuardar?: number): Promise<Analisis> {
  const inicio = performance.now()
  const porLenguaje = new Map<string, number>()
  const tamanos: { ruta: string; lineas: number }[] = []
  const conClaves: string[] = []
  const conPendientes: string[] = []
  const conErroresCallados: string[] = []
  const sinAlt: string[] = []
  let lineas = 0
  let pendientes = 0
  let tests = 0
  let claudeMd = 0

  const revisar = async (a: ArchivoProyecto): Promise<void> => {
    const lenguaje = LENGUAJES[a.ruta.split('.').pop()?.toLowerCase() ?? '']
    const esTest = ES_TEST.test(a.ruta)
    if (esTest) tests++
    if (a.tamano > MAXIMO_POR_ARCHIVO || (!lenguaje && !/\.(?:json|ya?ml|toml|ini|txt|xml|config)$/i.test(a.ruta))) return
    const texto = await fs.readFile(path.join(carpeta, a.ruta), 'utf8').catch(() => '')
    if (!texto || texto.slice(0, 2000).includes('\0')) return
    const n = texto.split('\n').length
    if (/^(?:\.claude\/)?claude\.md$/i.test(a.ruta)) claudeMd = n
    if (lenguaje) {
      porLenguaje.set(lenguaje, (porLenguaje.get(lenguaje) ?? 0) + n)
      if (!SIN_CONTAR.has(lenguaje)) {
        lineas += n
        // Los archivos generados suelen tener líneas larguísimas: no cuentan como código propio.
        if (texto.length / n < 200) tamanos.push({ ruta: a.ruta, lineas: n })
      }
    }
    if (!esTest && !/example|sample|\.md$/i.test(a.ruta) && ocultarSecretos(texto).cantidad) conClaves.push(a.ruta)
    if (!lenguaje || SIN_CONTAR.has(lenguaje)) return
    const marcas = texto.match(/(?:\/\/|#|\/\*|<!--)\s*(?:TODO|FIXME|HACK)\b/g)?.length ?? 0
    if (marcas) {
      pendientes += marcas
      conPendientes.push(a.ruta)
    }
    if (/catch\s*(?:\([^)]*\))?\s*\{\s*\}|except[^:\n]*:\s*\n\s*pass\b/.test(texto)) conErroresCallados.push(a.ruta)
    if (/\.(?:html|jsx|tsx|vue|svelte)$/i.test(a.ruta) && /<img\b(?![^>]*\balt\s*=)[^>]*>/i.test(texto)) sinAlt.push(a.ruta)
  }
  for (let i = 0; i < archivos.length; i += 24) await Promise.all(archivos.slice(i, i + 24).map(revisar))

  tamanos.sort((a, b) => b.lineas - a.lineas)
  const raiz = new Set(archivos.filter((a) => !a.ruta.includes('/')).map((a) => a.ruta.toLowerCase()))
  const existe = (n: string): Promise<boolean> => fs.stat(path.join(carpeta, n)).then(() => true, () => false)
  const [hayGit, hayEnv, gitignore] = await Promise.all([
    existe('.git'), existe('.env'), fs.readFile(path.join(carpeta, '.gitignore'), 'utf8').catch(() => '')
  ])
  const hayCodigo = tamanos.length >= 5
  const h: Hallazgo[] = []

  if (conClaves.length) h.push({
    id: 'claves', gravedad: 'alta', titulo: 'Hay claves escritas en el código', archivos: conClaves, estilo: 'guardian',
    detalle: 'Cualquiera que vea el proyecto podría usarlas. Conviene moverlas a variables de entorno y generar claves nuevas.',
    pedido: `Encontré claves o contraseñas escritas en el código, en ${nombrar(conClaves)}. Movelas a variables de entorno, dejá un archivo de ejemplo sin valores reales y asegurate de que el archivo con las claves no se suba a Git. Decime cuáles tengo que volver a generar.`
  })
  if (hayEnv && hayGit && !/^\s*\/?\.env(?:\*|\.\*)?\s*$/m.test(gitignore)) h.push({
    id: 'env', gravedad: 'alta', titulo: 'El archivo .env se puede subir a Git', archivos: [], estilo: 'quirurgico',
    detalle: 'Existe un .env y .gitignore no lo excluye.',
    pedido: 'Mi archivo .env no está en .gitignore. Agregalo, revisá si alguna vez se subió al historial de Git y, si fue así, decime qué claves tengo que cambiar.'
  })
  if (hayCodigo && !tests) h.push({
    id: 'tests', gravedad: 'media', titulo: 'No hay pruebas automáticas', archivos: [], estilo: 'guardian',
    detalle: 'Sin pruebas, Claude no tiene cómo comprobar que un cambio no rompió otra cosa.',
    pedido: 'Mi proyecto no tiene pruebas automáticas. Configurá la herramienta que mejor encaje con lo que ya uso y escribí tests para las tres partes más importantes. Quiero ejecutarlos con un solo comando.'
  })
  const enormes = tamanos.filter((t) => t.lineas > 600)
  if (enormes.length) h.push({
    id: 'grandes', gravedad: 'media', titulo: enormes.length === 1 ? 'Hay un archivo muy largo' : `Hay ${enormes.length} archivos muy largos`,
    archivos: enormes.slice(0, 5).map((t) => t.ruta), estilo: 'cirujano-orden',
    detalle: `El mayor tiene ${enormes[0].lineas.toLocaleString('es-AR')} líneas. Son más difíciles de cambiar sin errores.`,
    pedido: `El archivo ${nombrar([enormes[0].ruta])} tiene ${enormes[0].lineas} líneas y cuesta cambiarlo. Separalo en partes con una responsabilidad clara cada una, sin cambiar lo que hace.`
  })
  if (conErroresCallados.length) h.push({
    id: 'callados', gravedad: 'media', titulo: 'Hay errores que se ignoran en silencio', archivos: conErroresCallados, estilo: 'detective',
    detalle: 'Si algo falla ahí, nadie se entera y el problema aparece después en otro lado.',
    pedido: `En ${nombrar(conErroresCallados)} hay errores que se capturan y se ignoran. Revisá cada caso: donde el error importe, mostralo o registralo; donde ignorarlo sea correcto, dejá un comentario con el motivo.`
  })
  if (sinAlt.length) h.push({
    id: 'alt', gravedad: 'media', titulo: 'Hay imágenes sin descripción', archivos: sinAlt, estilo: 'quirurgico',
    detalle: 'Quien usa un lector de pantalla no sabe qué muestran.',
    pedido: `Hay imágenes sin texto alternativo en ${nombrar(sinAlt)}. Agregá descripciones útiles, y dejalas vacías a propósito en las que sean decorativas.`
  })
  if (!hayGit) h.push({
    id: 'git', gravedad: 'media', titulo: 'El proyecto no usa Git', archivos: [], estilo: 'quirurgico',
    detalle: 'Sin historial no podés volver atrás si un cambio sale mal.',
    pedido: 'Mi proyecto todavía no usa Git. Creá el repositorio, armá un .gitignore adecuado para lo que uso, revisá que no se suba ninguna clave y hacé el primer commit.'
  })
  if ((sinGuardar ?? 0) > 30) h.push({
    id: 'cambios', gravedad: 'media', titulo: `Hay ${sinGuardar} archivos con cambios sin confirmar en Git`, archivos: [], estilo: 'explorador',
    detalle: 'Si Claude trabaja encima, después cuesta separar sus cambios de los tuyos.',
    pedido: 'Tengo muchos cambios sin confirmar en Git. Revisalos, agrupalos por tema y proponeme una lista de commits con su mensaje antes de hacer ninguno.'
  })
  if (pendientes >= 3) h.push({
    id: 'pendientes', gravedad: 'baja', titulo: `Hay ${pendientes} tareas anotadas en el código`, archivos: conPendientes, estilo: 'explorador',
    detalle: 'Son comentarios TODO, FIXME o HACK.',
    pedido: `Juntá los comentarios TODO, FIXME y HACK del proyecto (por ejemplo en ${nombrar(conPendientes)}). Decime cuáles siguen vigentes, ordenalos por impacto y recomendame por cuál empezar.`
  })
  if (hayCodigo && ![...raiz].some((r) => r.startsWith('readme'))) h.push({
    id: 'readme', gravedad: 'baja', titulo: 'Falta un README', archivos: [], estilo: 'profesor',
    detalle: 'Sirve para que otra persona, o vos en unos meses, sepa cómo usar el proyecto.',
    pedido: 'Escribí un README para este proyecto: qué hace, cómo se instala, cómo se usa y cómo está organizado. Tiene que servirle a alguien que lo ve por primera vez.'
  })
  if (hayCodigo && !claudeMd) h.push({
    id: 'claudemd', gravedad: 'baja', titulo: 'Falta un CLAUDE.md', archivos: [], estilo: 'economico',
    detalle: 'Claude Code lo lee al empezar cada sesión. Conviene que tenga solo lo que no se ve en el código.',
    pedido: 'Creá un CLAUDE.md corto, de menos de 60 líneas. Incluí solo lo que no se puede descubrir leyendo el código: comandos para comprobar el trabajo, decisiones tomadas y cosas que parecen una cosa y son otra. Preguntame lo que no puedas deducir.'
  })
  if (claudeMd > 200) h.push({
    id: 'claudemd-largo', gravedad: 'baja', titulo: `CLAUDE.md tiene ${claudeMd} líneas`, archivos: [], estilo: 'cirujano-orden',
    detalle: 'La guía de Claude Code recomienda menos de 200: cuando es muy largo, las reglas importantes se pierden.',
    pedido: 'Mi CLAUDE.md es demasiado largo. Dejá solo lo que Claude no puede descubrir leyendo el código, mové las reglas de una sola carpeta a .claude/rules y contame qué sacaste.'
  })

  return {
    archivos: archivos.length,
    lineas,
    lenguajes: [...porLenguaje].map(([nombre, l]) => ({ nombre, lineas: l })).sort((a, b) => b.lineas - a.lineas).slice(0, 8),
    masGrandes: tamanos.slice(0, 5),
    hallazgos: h,
    ms: Math.round(performance.now() - inicio)
  }
}
