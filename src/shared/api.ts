import type {
  Ajustes, Analisis, Borrador, Chat, Conexion, ConsignaGuardada, Ejecucion, Hallado, Informe, Material, MensajeAsistente, MensajeChat, Modelo, PasoEquipo, PermisosEjecucion, Proyecto,
  Respuesta, RespuestaIA, Resultado
} from './tipos'
import type { Resumen } from './eventos'

export interface Inicio {
  ajustes: Ajustes
  modelos: Modelo[]
  avisoModelos?: string
  borrador: { carpeta: string | null; borrador: Borrador } | null
  version: string
  obsidian: boolean
}
type R<T> = Promise<Respuesta<T>>
export interface Armada { respuesta: RespuestaIA; informe: Informe; costo: number; via: 'cuenta' | 'api' }

/** Todo lo que la ventana puede pedirle al proceso principal. */
export interface Api {
  iniciar(): R<Inicio>
  listaParaCerrar(): R<void>
  conexion(forzar: boolean): R<Conexion>

  elegirCarpeta(): R<string | null>
  crearProyecto(): R<string | null>
  abrirProyecto(carpeta: string): R<{ proyecto: Proyecto; notas: string; ajustes: Ajustes }>
  analizar(carpeta: string): R<Analisis>
  listarChats(carpeta: string | null): R<Chat[]>
  leerChat(id: string, carpeta?: string): R<MensajeChat[]>
  buscar(texto: string, carpeta: string | null): R<Hallado[]>
  borrarIndice(): R<void>

  reunirMaterial(b: Pick<Borrador, 'archivos' | 'chats' | 'notas'>, carpeta: string | null): R<Material>
  generar(b: Borrador, carpeta: string | null): R<Armada>
  ajustarConsigna(b: Borrador, carpeta: string | null, instruccion: string): R<Armada>
  cancelar(): R<void>
  /** Termina la revisión y devuelve la mejor versión hasta ahora. */
  conformarse(): R<void>
  copiarPedido(b: Borrador, carpeta: string | null): R<Material>
  copiarRevision(b: Borrador, carpeta: string | null): R<void>

  copiar(texto: string, esConsigna: boolean): R<void>
  pegar(): R<string>
  anotarOrden(): R<void>

  leerCharla(carpeta: string | null): R<MensajeAsistente[]>
  preguntar(texto: string, carpeta: string | null): R<MensajeAsistente>
  callar(): R<void>
  borrarCharla(carpeta: string | null): R<void>

  ejecutar(p: { carpeta: string; titulo: string; prompt: string; modelo: string; esfuerzo: string; permisos: PermisosEjecucion }): R<Ejecucion>
  confiar(carpeta: string): R<Ajustes>
  continuar(id: string, mensaje: string): R<Ejecucion>
  responderPermiso(id: string, r: { permitir: boolean; siempre?: boolean; respuestas?: Record<string, string>; mensaje?: string }): R<void>
  detener(id: string): R<void>
  listarEjecuciones(): R<Ejecucion[]>
  abrirEnTerminal(carpeta: string, prompt: string, modelo: string, esfuerzo: string): R<void>

  guardarNotas(carpeta: string, notas: string): R<void>
  guardarConsigna(carpeta: string | null, b: Borrador, prompt: string): R<ConsignaGuardada & { sinBoveda: boolean }>
  leerHistorial(carpeta: string | null): R<ConsignaGuardada[]>
  calificar(carpeta: string, id: string, r: Resultado, comentario?: string): R<void>
  borrarConsigna(carpeta: string, id: string): R<void>
  mostrarArchivo(ruta: string): R<void>
  guardarBorrador(carpeta: string | null, b: Borrador): R<void>

  actividad(dias: number): R<Resumen>
  borrarActividad(): R<void>

  guardarAjustes(a: Ajustes): R<Ajustes>
  exportarAjustes(): R<boolean>
  importarAjustes(): R<Ajustes | null>
  guardarClave(clave: string): R<Conexion>
  probarConexion(): R<void>
  conectarCuenta(): R<void>
  elegirClaude(): R<string | null>
  elegirBoveda(): R<string | null>
  abrirBoveda(): R<void>
  editarModelos(): R<void>
  abrirEnlace(cual: 'consola' | 'instalar' | 'obsidian'): R<void>
}

export const CANALES: (keyof Api)[] = [
  'iniciar', 'listaParaCerrar', 'conexion', 'elegirCarpeta', 'crearProyecto', 'abrirProyecto', 'analizar', 'listarChats', 'leerChat', 'buscar', 'borrarIndice',
  'reunirMaterial', 'generar', 'ajustarConsigna', 'cancelar', 'conformarse', 'copiarPedido', 'copiarRevision', 'copiar', 'pegar', 'anotarOrden',
  'leerCharla', 'preguntar', 'callar', 'borrarCharla',
  'ejecutar', 'confiar', 'continuar', 'responderPermiso', 'detener', 'listarEjecuciones', 'abrirEnTerminal',
  'guardarNotas', 'guardarConsigna', 'leerHistorial', 'calificar', 'borrarConsigna', 'mostrarArchivo', 'guardarBorrador',
  'actividad', 'borrarActividad', 'guardarAjustes', 'exportarAjustes', 'importarAjustes', 'guardarClave', 'probarConexion', 'conectarCuenta',
  'elegirClaude', 'elegirBoveda', 'abrirBoveda', 'editarModelos', 'abrirEnlace'
]

/** Avisos que manda el proceso principal sin que la ventana los pida. */
export interface Avisos {
  avance: number
  equipo: PasoEquipo[]
  escritura: { texto?: string; consulta?: string }
  ejecucion: Ejecucion
  /** La app se está por cerrar: hay que guardar lo que falte. */
  cerrando: null
}
export const AVISOS: (keyof Avisos)[] = ['avance', 'equipo', 'escritura', 'ejecucion', 'cerrando']
