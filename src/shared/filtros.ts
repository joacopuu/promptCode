import type { Borrador, Objecion, Proyecto, SeccionId, Textos } from './tipos'
import { SECCIONES } from './tipos'
import { ocultarSecretos, TAPADO } from './secretos'

/** Controles exactos, sin IA. Detectan lo que un modelo puede pasar por alto: datos que no existen, reglas sin motivo, relleno. */
export interface ContextoFiltros {
  borrador: Borrador
  proyecto: Proyecto | null
  /** Todo lo que se le dio al redactor. Lo que no esté acá, no salió de ningún lado. */
  fuentes: string
  /** Líneas que la app agrega sola por los estilos. */
  automaticas: string[]
}

type Hallada = Pick<Objecion, 'gravedad' | 'seccion' | 'problema' | 'propuesta'>

export const RELLENO =
  /(paso a paso|piens[ae] (?:bien|mucho)|pens[aá] (?:bien|mucho)|s[eé] exhaustiv\w*|no seas (?:vag|perezos)\w*|think (?:step by step|hard(?:er)?)|be thorough|don['’]t be lazy)/i
const MOTIVO = /\b(porque|as[ií] |para\b|ya que|debido|por eso|si no,?|dado que|evita que|because|so that|since|otherwise|to (?:avoid|keep|prevent))|:/i
const VAGO = /\b(mejor(?:ar|alo)?|bien|correctamente|adecuad\w+|[oó]ptim\w+|profesional|moderno|lindo|r[aá]pido|intuitivo|robusto|properly|nice|better)\b/gi

const plano = (t: string): string => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const palabras = (t: string): string[] => plano(t).match(/[a-z0-9]{4,}/g) ?? []

export const DE_RUTA = /(?<![\w.+-])@([^\s`"'<>()[\]{},;]+[^\s`"'<>()[\]{},;.:!?])/g
const ENTRE_ACENTOS = /`([^`\n]{2,160})`/g
const PARECE_RUTA = /^(?:\.{0,2}\/)?[\w.@ñÑáéíóúÁÉÍÓÚ-]+(?:[\\/][\w.@ ()[\]ñÑáéíóúÁÉÍÓÚ-]+)*\.[a-z][a-z0-9]{0,7}$/i

const listas = new WeakMap<Proyecto, Set<string>>()
/** Archivos y carpetas del proyecto. Se arma una vez por proyecto, porque esto se consulta mientras se escribe. */
function existentesEn(p: Proyecto): Set<string> {
  let s = listas.get(p)
  if (s) return s
  listas.set(p, (s = new Set()))
  for (const ruta of [...p.archivos.map((a) => a.ruta), ...p.otros]) {
    const r = ruta.toLowerCase()
    s.add(r)
    for (let i = r.indexOf('/'); i > 0; i = r.indexOf('/', i + 1)) s.add(r.slice(0, i))
  }
  return s
}

/** Rutas mencionadas con @ que no existen en el proyecto. */
export function rutasInexistentes(texto: string, proyecto: Proyecto | null): string[] {
  if (!proyecto || proyecto.recortado || !texto.includes('@')) return []
  const existentes = existentesEn(proyecto)
  const malas = new Set<string>()
  for (const [, ruta] of texto.matchAll(DE_RUTA)) {
    const limpia = ruta.replace(/\\/g, '/').replace(/^\.\//, '').replace(/#L?\d+(?:-L?\d+)?$/i, '').replace(/\/$/, '').toLowerCase()
    // Sin barra ni extensión puede ser un paquete, un usuario o un decorador.
    if (!limpia.includes('/') && !/\.[a-z][a-z0-9]{0,5}$/.test(limpia)) continue
    if (/^[\w-]+\/[\w-]+$/.test(limpia) && !existentes.has(limpia.split('/')[0])) continue
    // Los archivos con claves no se listan, así que no se puede afirmar que falten.
    if (/(?:^|\/)\.env/.test(limpia)) continue
    if (!existentes.has(limpia)) malas.add(ruta)
  }
  return [...malas]
}

/** Comandos del estilo "npm run algo" que el proyecto no tiene. */
export function comandosInexistentes(texto: string, proyecto: Proyecto | null): string[] {
  if (!proyecto?.comandos.length) return []
  const propios = new Set(proyecto.comandos)
  const malos = new Set<string>()
  for (const m of texto.matchAll(/\b(npm run|npm|pnpm(?: run)?|yarn(?: run)?|bun run) ([a-z][\w:.-]*)/gi)) {
    const [todo, gestor, nombre] = m
    const comando = nombre.replace(/[.:]+$/, '')
    const siempre = /^(?:install|i|ci|add|remove|init|create|exec|dlx|audit|outdated|update|publish|link|why|run|start)$/i.test(comando)
    const conRun = /run$/i.test(gestor)
    if (propios.has(comando) || (!conRun && (siempre || comando !== 'test'))) continue
    malos.add(todo.replace(/[.:]+$/, ''))
  }
  return [...malos]
}

const numeros = (t: string): string[] => (t.match(/(?<![\w./-])\d+(?:[.,]\d+)*(?![\w/-])/g) ?? []).filter((n) => n.length > 1)
const direcciones = (t: string): string[] => t.match(/https?:\/\/[^\s)>\]"'`]+|[\w.+-]+@[\w-]+\.[a-z]{2,}/gi) ?? []

export function filtrar(textos: Textos, c: ContextoFiltros): Hallada[] {
  const salida: Hallada[] = []
  const { borrador: b, proyecto } = c
  const sumar = (gravedad: Hallada['gravedad'], seccion: SeccionId | null, problema: string, propuesta: string): void =>
    void salida.push({ gravedad, seccion, problema, propuesta })
  const todo = SECCIONES.map((s) => textos[s]).join('\n')
  const conocido = plano(c.fuentes)
  const enChat = b.opciones.destino === 'chat'

  if (!textos.objetivo.trim()) sumar('grave', 'objetivo', 'Falta el objetivo.', 'Escribir en una oración el resultado buscado.')
  else if (textos.objetivo.trim().length > 260) sumar('media', 'objetivo', 'El objetivo es demasiado largo.', 'Dejar una sola oración con el resultado y pasar el detalle a contexto o alcance.')
  if (!textos.verificacion.trim()) sumar('grave', 'verificacion', 'No dice cómo comprobar que el trabajo quedó bien.', 'Indicar qué ejecutar o mirar y qué resultado cuenta como correcto.')
  else if (textos.verificacion.trim().split(/\s+/).length < 7) sumar('media', 'verificacion', 'La verificación es demasiado general.', 'Agregar un caso concreto con su resultado esperado.')

  for (const s of SECCIONES) {
    const t = textos[s]
    if (enChat) {
      if (/(?:^|\s)@[\w./\\-]+\.\w+/.test(t)) sumar('grave', s, 'Menciona archivos con @, pero este prompt va a un chat que no puede abrirlos.', 'Incluir la información necesaria en el texto o pedir que se adjunte el archivo.')
    } else {
      for (const r of rutasInexistentes(t, proyecto)) sumar('grave', s, `@${r} no existe en el proyecto.`, 'Usar la ruta exacta de un archivo que exista, o quitar la mención.')
      for (const [, r] of t.matchAll(ENTRE_ACENTOS)) {
        const ruta = r.replace(/\\/g, '/').replace(/^\.\//, '')
        if (!proyecto || proyecto.recortado || !PARECE_RUTA.test(ruta) || !ruta.includes('/')) continue
        if (!existentesEn(proyecto).has(ruta.toLowerCase())) sumar('leve', s, `\`${r}\` no existe todavía en el proyecto.`, 'Si es un archivo a crear, decirlo. Si no, corregir la ruta.')
      }
    }
    for (const r of comandosInexistentes(t, proyecto)) sumar('grave', s, `El proyecto no tiene el comando "${r}".`, `Usar uno de los que existen: ${proyecto!.comandos.slice(0, 8).join(', ')}.`)
    for (const d of direcciones(t)) if (!conocido.includes(plano(d).replace(/[.,;:]+$/, ''))) sumar('grave', s, `${d} no aparece en el pedido ni en el material.`, 'Quitar la dirección, porque puede ser inventada.')
    // En verificación y entrega los valores de ejemplo son bienvenidos.
    if (s !== 'verificacion' && s !== 'entrega') {
      const nuevos = [...new Set(numeros(t))].filter((n) => !conocido.includes(n))
      if (nuevos.length) sumar('media', s, `${nuevos.length === 1 ? 'El número' : 'Los números'} ${nuevos.slice(0, 4).join(', ')} no ${nuevos.length === 1 ? 'sale' : 'salen'} del pedido ni del material.`, 'Quitarlo, o decir que es una suposición.')
    }
  }

  for (const regla of textos.restricciones.split('\n').map((l) => l.trim()).filter((l) => l.length > 12)) {
    if (!MOTIVO.test(regla)) sumar('leve', 'restricciones', `La regla "${regla.replace(/^[-*•]\s*/, '').slice(0, 70)}" no dice por qué.`, 'Agregar el motivo, así se aplica bien en casos no previstos. Si no se conoce, dejarla como está.')
  }
  const relleno = todo.match(RELLENO)
  if (relleno) sumar('leve', null, `"${relleno[0]}" no agrega información.`, 'Quitar la frase.')
  if (/\b(?:IMPORTANTE|IMPORTANT|NUNCA|SIEMPRE|NEVER|ALWAYS|MUST|CR[IÍ]TICO|CRITICAL)\b/.test(todo)) sumar('leve', null, 'Usa énfasis en mayúsculas.', 'Escribir la regla en minúscula normal, con su motivo.')
  const hueco = todo.match(/(?<![\w/\\.\]])\[(?!dato oculto)[^\]\n]{3,60}\](?![(/\\\[]|\.\w)|\b(?:TODO|TBD|XXX)\b/)
  if (hueco) sumar('grave', null, `Quedó un espacio sin completar: ${hueco[0]}`, 'Completarlo con lo que se sabe, o convertirlo en una pregunta.')
  if (ocultarSecretos(todo).cantidad || todo.includes(TAPADO)) sumar('grave', null, 'Incluye una clave o un dato que se había ocultado.', 'Quitarlo y referirse a él por su nombre.')

  const vagas = textos.objetivo.match(VAGO) ?? []
  if (vagas.length >= 2) sumar('media', 'objetivo', `El objetivo se apoya en palabras que cada uno entiende distinto: ${[...new Set(vagas)].slice(0, 3).join(', ')}.`, 'Decir qué se va a poder ver, medir o hacer.')

  const vistas = new Map<string, SeccionId>()
  for (const s of SECCIONES) {
    for (const frase of textos[s].split(/(?<=[.!?])\s+|\n+/)) {
      const clave = palabras(frase).join(' ')
      if (clave.length < 30) continue
      const antes = vistas.get(clave)
      if (antes && antes !== s) sumar('leve', s, `Repite una frase que ya está en ${antes}.`, 'Dejarla en un solo lugar.')
      vistas.set(clave, s)
    }
  }
  const propias = new Set(c.automaticas.map((l) => palabras(l).join(' ')))
  for (const l of textos.enfoque.split('\n')) if (l.trim() && propias.has(palabras(l).join(' '))) sumar('leve', 'enfoque', 'Repite una instrucción que la app ya agrega por el estilo elegido.', 'Quitarla del enfoque.')

  const largoPedido = palabras(b.pedido).length
  const largo = todo.split(/\s+/).filter(Boolean).length
  if (largo > 700 || (largoPedido < 12 && largo > 380)) sumar('media', null, `Tiene ${largo} palabras, mucho para lo que se pidió.`, 'Quitar lo que Claude puede descubrir solo y lo que no cambia el resultado.')

  const ES = todo.match(/\b(?:que|los|las|para|con|una|del|por|este|esta)\b/gi)?.length ?? 0
  const EN = todo.match(/\b(?:the|and|with|that|this|for|from|should|when)\b/gi)?.length ?? 0
  if (largo > 25 && (b.opciones.idioma === 'es' ? EN > ES : ES > EN)) sumar('grave', null, `No está escrito en ${b.opciones.idioma === 'es' ? 'español' : 'inglés'}.`, 'Reescribirlo en el idioma elegido.')
  return salida
}
