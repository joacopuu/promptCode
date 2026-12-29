export type Idioma = 'es' | 'en'
export type Formato = 'titulos' | 'natural' | 'xml'
export type Esfuerzo = 'low' | 'medium' | 'high' | 'xhigh' | 'max'
export type Intensidad = 1 | 2 | 3

export const SECCIONES = [
  'objetivo',
  'contexto',
  'referencias',
  'alcance',
  'restricciones',
  'enfoque',
  'verificacion',
  'entrega'
] as const
export type SeccionId = (typeof SECCIONES)[number]
export type Textos = Record<SeccionId, string>

export interface Estilo {
  id: string
  nombre: string
  descripcion: string
  /** Instrucciones ordenadas por importancia: la intensidad decide cuántas entran. */
  aporta: Record<Idioma, string[]>
  /** Cómo cambia el esfuerzo recomendado respecto del modelo. */
  esfuerzo?: -1 | 0 | 1
  propio?: boolean
}

export interface EstiloElegido {
  id: string
  intensidad: Intensidad
}

export interface AjusteModelo {
  /** Solo se aplica si alguno de estos estilos está elegido. Sin lista, siempre. */
  estilos?: string[]
  seccion: SeccionId
  texto: Record<Idioma, string>
}

export interface Modelo {
  id: string
  nombre: string
  /** Lo que se escribe después de /model en Claude Code. */
  alias: string
  uso: string
  esfuerzo: Esfuerzo
  /** Dólares por millón de tokens. */
  precio: { entrada: number; salida: number }
  /** Desde cuántos tokens de entrada cambia el precio, si cambia. */
  tramo?: { desde: number; entrada: number; salida: number }
  ajustes: AjusteModelo[]
}

export interface Opciones {
  modelo: string
  estilos: EstiloElegido[]
  idioma: Idioma
  formato: Formato
  mayusculas: boolean
  /** Qué puede hacer Claude con archivos y carpetas nuevos. */
  nuevos: 'libre' | 'necesarios' | 'ninguno'
}

export interface Pregunta {
  pregunta: string
  respuesta: string
}

export interface Borrador {
  id: string
  pedido: string
  notas: string
  textos: Textos
  apagadas: SeccionId[]
  opciones: Opciones
  archivos: string[]
  chats: string[]
  preguntas: Pregunta[]
}

export interface ArchivoProyecto {
  ruta: string
  tamano: number
}

export interface Proyecto {
  carpeta: string
  nombre: string
  tecnologias: string[]
  /** Comandos reales del proyecto que sirven para comprobar el trabajo. */
  comprobaciones: string[]
  tieneClaudeMd: boolean
  archivos: ArchivoProyecto[]
  recortado: boolean
  rama?: string
  sinGuardar?: number
}

export interface Chat {
  id: string
  titulo: string
  fecha: number
  carpeta?: string
  delProyecto: boolean
  /** Ya no está en Claude Code, pero su texto quedó en el índice de la app. */
  soloIndice?: boolean
}

export interface MensajeChat {
  autor: 'usuario' | 'claude'
  texto: string
}

export type Resultado = 'sin-probar' | 'funciono' | 'a-medias' | 'no-funciono'

export interface ConsignaGuardada {
  id: string
  titulo: string
  fecha: string
  carpeta: string
  archivo: string
  modelo: string
  estilos: string[]
  resultado: Resultado
  borrador: Borrador
  prompt: string
}

export type PermisosEjecucion = 'preguntar' | 'ediciones' | 'planificar' | 'automatico'

export interface Ajustes {
  tema: 'sistema' | 'claro' | 'oscuro'
  /** Tamaño de toda la interfaz, en porcentaje. */
  escala: number
  /** Apaga animaciones y la aceleración gráfica, y revisa menos en segundo plano. */
  liviano: boolean
  motor: 'auto' | 'cuenta' | 'api'
  rutaClaude: string
  modeloGenerador: string
  modeloAsistente: string
  esfuerzoGenerador: Esfuerzo
  /** Hace una segunda pasada de revisión sobre cada consigna armada. */
  repasar: boolean
  opciones: Opciones
  guardarEnProyecto: boolean
  carpetaProyecto: string
  ocultarDeGit: boolean
  ocultarSecretos: boolean
  estilosPropios: Estilo[]
  recientes: string[]
  permisos: PermisosEjecucion
  /** Al terminar de armar, ejecuta la consigna sin esperar otro clic. */
  ejecutarSolo: boolean
  guardarEjecuciones: boolean
  /** Dólares por ejecución. Cero es sin límite. */
  limiteGasto: number
  confiables: string[]
  indexarChats: boolean
  registrarActividad: boolean
  boveda: string
}

export type Credencial = 'guardada' | 'entorno' | 'ninguna'

export interface Conexion {
  api: Credencial
  claudeCode: { instalado: boolean; ruta: string; version: string; sesion: boolean; plan: boolean }
  /** Con qué se va a responder el próximo pedido. */
  activo: 'cuenta' | 'api' | 'ninguno'
}

export interface Hallazgo {
  id: string
  gravedad: 'alta' | 'media' | 'baja'
  titulo: string
  detalle: string
  archivos: string[]
  pedido: string
  estilo: string
}

export interface Analisis {
  archivos: number
  lineas: number
  lenguajes: { nombre: string; lineas: number }[]
  masGrandes: { ruta: string; lineas: number }[]
  hallazgos: Hallazgo[]
  ms: number
}

export interface MensajeAsistente {
  autor: 'usuario' | 'claude'
  texto: string
  /** Qué consultó para responder. */
  consultas?: string[]
  costo?: number
}

export interface Hallado {
  tipo: 'chat' | 'consigna'
  id: string
  titulo: string
  carpeta: string
  fecha: number
  /** Fragmento con las coincidencias entre \u0001 y \u0002. */
  fragmento: string
}

export type EstadoEjecucion = 'en-curso' | 'espera' | 'lista' | 'fallo' | 'cancelada'

export interface PasoEjecucion {
  tipo: 'texto' | 'herramienta' | 'aviso' | 'usuario'
  texto: string
  detalle?: string
}

export interface PreguntaClaude {
  question: string
  header?: string
  multiSelect?: boolean
  options: { label: string; description?: string }[]
}

export interface Permiso {
  id: string
  herramienta: string
  resumen: string
  detalle: string
  preguntas?: PreguntaClaude[]
  plan?: string
}

export interface Ejecucion {
  id: string
  titulo: string
  carpeta: string
  prompt: string
  modelo: string
  permisos: PermisosEjecucion
  estado: EstadoEjecucion
  inicio: number
  fin?: number
  sesion?: string
  costo?: number
  pasos: PasoEjecucion[]
  permiso?: Permiso
}

export interface Material {
  texto: string
  tokens: number
  secretos: number
  avisos: string[]
}

export interface RespuestaIA {
  textos: Partial<Textos>
  preguntas: string[]
}

export type Respuesta<T> = { ok: true; dato: T } | { ok: false; error: string }
