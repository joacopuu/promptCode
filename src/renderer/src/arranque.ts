import { abrirProyecto, actualizarProyecto, avisar, borradorNuevo, cargarCharla, cargarChats, esperandoIngreso, guardarNotas, revisarConexion } from './acciones'
import { api, pedir } from './comun'
import { poner, suscribir, ver } from './estado'

/** Carga lo guardado y deja andando lo que ocurre solo: autoguardado, tamaño del material y avisos de Claude. */
export async function iniciar(): Promise<void> {
  const i = await pedir(api.iniciar())
  poner({
    ajustes: i.ajustes, modelos: i.modelos, avisoModelos: i.avisoModelos, version: i.version, obsidian: i.obsidian, conexion: null, proyecto: null, chats: null, material: null,
    vista: 'armar', foco: null, armando: null, equipo: [], recien: 0, esperandoChat: false, charla: [], escribiendo: null, ejecuciones: [], ejecucion: null, aviso: null,
    paleta: false, fuentes: false, lanzar: false, borrador: i.borrador?.borrador ?? borradorNuevo(i.ajustes.opciones)
  })
  vigilar()
  void revisarConexion()
  void api.listarEjecuciones().then((r) => r.ok && poner({ ejecuciones: r.dato }))
  if (i.borrador?.carpeta) await abrirProyecto(i.borrador.carpeta, true).catch(() => avisar('No se encontró la carpeta del último proyecto.'))
  else await Promise.all([cargarChats(), cargarCharla()])
}

function vigilar(): void {
  api.escuchar('avance', (n) => ver().armando !== null && poner({ armando: n }))
  api.escuchar('equipo', (equipo) => ver().armando !== null && poner({ equipo }))
  let texto = ''
  let consultas: string[] = []
  let cuadro = 0
  // Las partes de la respuesta se juntan y se dibujan una vez por cuadro.
  api.escuchar('escritura', (p) => {
    if (!ver().escribiendo) return
    if (p.texto) texto += p.texto
    if (p.consulta) consultas.push(p.consulta)
    cuadro ||= requestAnimationFrame(() => {
      cuadro = 0
      const e = ver().escribiendo
      if (e) poner({ escribiendo: { texto: e.texto + texto, consultas: [...e.consultas, ...consultas] } })
      texto = ''
      consultas = []
    })
  })
  api.escuchar('ejecucion', (e) => {
    const resto = ver().ejecuciones
    poner({ ejecuciones: resto.some((x) => x.id === e.id) ? resto.map((x) => (x.id === e.id ? e : x)) : [e, ...resto] })
    if (e.fin && e.carpeta === ver().proyecto?.carpeta) void actualizarProyecto(true)
    if (e.estado === 'espera' && ver().vista !== 'ejecutar' && !ver().aviso?.accion) {
      avisar('Claude necesita tu respuesta para seguir', { nombre: 'Ver', hacer: () => poner({ vista: 'ejecutar', ejecucion: e.id }) })
    }
  })

  let previo = ver()
  let guardar: ReturnType<typeof setTimeout>
  let notas: ReturnType<typeof setTimeout>
  let material: ReturnType<typeof setTimeout>
  let pedidoDeMaterial = 0
  const revisar = (): void => {
    const e = ver()
    const b = e.borrador
    const a = previo.borrador
    const otraCarpeta = e.proyecto?.carpeta !== previo.proyecto?.carpeta
    if (b !== a || otraCarpeta) {
      clearTimeout(guardar)
      guardar = setTimeout(() => void api.guardarBorrador(ver().proyecto?.carpeta ?? null, ver().borrador), 500)
    }
    if (b.notas !== a.notas) {
      clearTimeout(notas)
      notas = setTimeout(() => void guardarNotas(), 600)
    }
    if (otraCarpeta || b.archivos !== a.archivos || b.chats !== a.chats || b.notas !== a.notas || e.ajustes.ocultarSecretos !== previo.ajustes.ocultarSecretos) {
      clearTimeout(material)
      material = setTimeout(async () => {
        const turno = ++pedidoDeMaterial
        const { archivos, chats, notas: n } = ver().borrador
        const r = archivos.length || chats.length || n.trim() ? await api.reunirMaterial({ archivos, chats, notas: n }, ver().proyecto?.carpeta ?? null) : null
        if (turno === pedidoDeMaterial) poner({ material: r?.ok ? r.dato : null })
      }, 300)
    }
    previo = e
  }
  suscribir(() => previo !== ver() && revisar())
  api.escuchar('cerrando', async () => {
    await Promise.allSettled([guardarNotas(), api.guardarBorrador(ver().proyecto?.carpeta ?? null, ver().borrador)])
    void api.listaParaCerrar()
  })
  window.addEventListener('focus', () => {
    void cargarChats()
    void actualizarProyecto()
    // Si la persona acaba de iniciar sesión en la otra ventana, se nota al volver.
    if (esperandoIngreso()) void revisarConexion(true)
  })
}
