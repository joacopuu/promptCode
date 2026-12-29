import { useState } from 'react'
import type { Ajustes as TAjustes, Conexion, Esfuerzo, Estilo, PermisosEjecucion, Revision } from '../../../shared/tipos'
import { REVISIONES } from '../../../shared/equipo'
import { avisar, conectarCuenta, guardarAjustes, intentar, revisarConexion } from '../acciones'
import { api, nombreDe, Opcion, pedir, Tilde } from '../comun'
import { poner, usar, ver } from '../estado'
import { PERMISOS } from '../permisos'

const APARTADOS = [['conexion', 'Conexión con Claude'], ['armado', 'Cómo se arma'], ['ejecucion', 'Ejecución'], ['estilos', 'Tus estilos'], ['archivos', 'Archivos y privacidad'], ['apariencia', 'Apariencia y rendimiento'], ['obsidian', 'Obsidian'], ['avanzado', 'Avanzado']] as const
const ESFUERZOS: [Esfuerzo, string][] = [['low', 'Bajo'], ['medium', 'Medio'], ['high', 'Alto']]

function EstadoConexion({ c }: { c: Conexion }) {
  const { claudeCode: cc } = c
  return (
    <p>
      {c.activo === 'cuenta' ? <><b>Conectado con tu cuenta.</b> {cc.plan ? 'Usa tu plan de Claude, sin costo aparte.' : 'El uso se cobra en tu cuenta de la Consola.'}</>
        : c.activo === 'api' ? <><b>Conectado con {c.api === 'guardada' ? 'tu clave de API' : 'la clave de esta computadora'}.</b> El uso se cobra aparte de cualquier suscripción.</>
        : <><b>Sin conexión.</b> Podés armar consignas en tu chat de Claude o sin IA. Para usar el asistente, armar acá mismo o ejecutar, conectá tu cuenta.</>}
    </p>
  )
}

export default function Ajustes() {
  const a = usar((e) => e.ajustes)
  const modelos = usar((e) => e.modelos)
  const avisoModelos = usar((e) => e.avisoModelos)
  const conexion = usar((e) => e.conexion)
  const version = usar((e) => e.version)
  const obsidian = usar((e) => e.obsidian)
  const [clave, setClave] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [carpeta, setCarpeta] = useState(a.carpetaProyecto)
  const [limite, setLimite] = useState(a.limiteGasto ? String(a.limiteGasto) : '')
  const [edicion, setEdicion] = useState<{ id: string; nombre: string; descripcion: string; lineas: string } | null>(null)
  const g = (c: Partial<TAjustes>): void => void guardarAjustes(c)
  const ocupar = async (f: () => Promise<unknown>): Promise<void> => {
    setOcupado(true)
    await intentar(f)
    setOcupado(false)
  }
  const guardarEstilo = (): void => {
    if (!edicion) return
    const lineas = edicion.lineas.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 3)
    const nuevo: Estilo = { id: edicion.id, nombre: edicion.nombre.trim(), descripcion: edicion.descripcion.trim(), aporta: { es: lineas, en: [] }, propio: true }
    const esta = a.estilosPropios.some((e) => e.id === nuevo.id)
    g({ estilosPropios: esta ? a.estilosPropios.map((e) => (e.id === nuevo.id ? nuevo : e)) : [...a.estilosPropios, nuevo] })
    setEdicion(null)
    avisar(`Estilo "${nuevo.nombre}" guardado`)
  }
  const cc = conexion?.claudeCode

  return (
    <main className="pagina con-indice">
      <nav className="indice" aria-label="Apartados">
        {APARTADOS.map(([id, t]) => <button key={id} className="enlace" onClick={() => document.getElementById(id)?.scrollIntoView()}>{t}</button>)}
      </nav>
      <div className="ajustes">
        <h1>Ajustes</h1>

        <section id="conexion">
          <h2>Conexión con Claude</h2>
          {conexion ? <EstadoConexion c={conexion} /> : <p className="nota">Revisando…</p>}
          <h3>Tu cuenta de Claude</h3>
          {cc?.instalado ? (
            <>
              <p className="nota">Claude Code {cc.version} está instalado. El ingreso se hace en tu navegador: Consigna no ve ni guarda tu contraseña.</p>
              <div className="botones">
                {!cc.sesion && <button className="boton principal" onClick={() => void conectarCuenta()}>Conectar mi cuenta</button>}
                <button className="boton" disabled={ocupado} onClick={() => void ocupar(async () => {
                  await revisarConexion(true)
                  avisar(ver().conexion?.claudeCode.sesion ? 'Tu cuenta está conectada' : 'Todavía no hay una sesión iniciada')
                })}>{ocupado ? 'Revisando…' : 'Revisar de nuevo'}</button>
              </div>
            </>
          ) : cc && (
            <>
              <p className="nota">Hace falta Claude Code, el programa oficial de Anthropic.</p>
              <div className="botones">
                <button className="boton principal" onClick={() => void api.abrirEnlace('instalar')}>Ver cómo instalarlo</button>
                <button className="enlace" onClick={() => void intentar(async () => {
                  const ruta = await pedir(api.elegirClaude())
                  if (!ruta) return
                  poner({ ajustes: { ...ver().ajustes, rutaClaude: ruta } })
                  await revisarConexion(true)
                })}>Ya lo tengo, elegir dónde está</button>
              </div>
            </>
          )}
          <h3>Clave de API</h3>
          <p className="nota">Es una alternativa a tu cuenta. {conexion?.api === 'guardada' && 'Hay una guardada y cifrada en esta computadora.'}</p>
          <form className="linea" onSubmit={(e) => {
            e.preventDefault()
            void intentar(async () => {
              poner({ conexion: await pedir(api.guardarClave(clave)) })
              setClave('')
              avisar('Clave guardada')
            })
          }}>
            <input className="campo" type="password" autoComplete="off" spellCheck={false} value={clave} onChange={(e) => setClave(e.target.value)} placeholder="sk-ant-…" aria-label="Clave de API" />
            <button className="boton" disabled={!clave.trim()}>Guardar clave</button>
          </form>
          <div className="botones">
            <button className="enlace" onClick={() => void api.abrirEnlace('consola')}>Crear una clave</button>
            {conexion && conexion.api !== 'ninguna' && <button className="enlace" disabled={ocupado} onClick={() => void ocupar(async () => (await pedir(api.probarConexion()), avisar('La clave funciona')))}>Probar la clave</button>}
            {conexion?.api === 'guardada' && <button className="enlace" onClick={() => void intentar(async () => (poner({ conexion: await pedir(api.guardarClave('')) }), avisar('Clave borrada')))}>Borrar clave</button>}
          </div>
          <label className="fila-ajuste">Cuál usar
            <select className="campo" value={a.motor} onChange={(e) => g({ motor: e.target.value as TAjustes['motor'] })}>
              <option value="auto">La que esté disponible, primero mi cuenta</option>
              <option value="cuenta">Solo mi cuenta</option>
              <option value="api">Solo la clave de API</option>
            </select>
          </label>
        </section>

        <section id="armado">
          <h2>Cómo se arma</h2>
          <label className="fila-ajuste">Modelo que arma las consignas
            <select className="campo" value={a.modeloGenerador} onChange={(e) => g({ modeloGenerador: e.target.value })}>{modelos.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}</select>
          </label>
          <div className="fila-ajuste">Cuánto lo piensa<Opcion nombre="Cuánto lo piensa" valor={a.esfuerzoGenerador} opciones={ESFUERZOS} cambiar={(esfuerzoGenerador) => g({ esfuerzoGenerador })} /></div>
          <h3>El equipo que la revisa</h3>
          <div className="fila-ajuste">Revisión<Opcion<Revision> nombre="Cuánto se revisa" valor={a.revision} opciones={(Object.keys(REVISIONES) as Revision[]).map((r) => [r, REVISIONES[r].nombre] as const)} cambiar={(revision) => g({ revision })} /></div>
          <p className="nota">{REVISIONES[a.revision].detalle} Cuanto más se revisa, más tarda y más usa de tu plan o tu saldo.</p>
          <Tilde valor={a.explorar} cambiar={(explorar) => g({ explorar })} nota="Un agente de solo lectura busca en los archivos y chats lo que importa para tu pedido. No se usa en la revisión rápida.">Explorar el proyecto antes de escribir</Tilde>
          <label className="fila-ajuste">Modelo que explora
            <select className="campo" value={a.modeloExplorador} onChange={(e) => g({ modeloExplorador: e.target.value })}>{modelos.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}</select>
          </label>
          <label className="fila-ajuste">Modelo que da la tercera opinión
            <select className="campo" value={a.modeloContraste} onChange={(e) => g({ modeloContraste: e.target.value })}>{modelos.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}</select>
          </label>
          <p className="nota">La segunda opinión la da el mismo modelo que va a recibir la consigna, para saber si la entiende. Conviene que la tercera la dé uno distinto del que escribe.</p>
          <h3>El asistente</h3>
          <label className="fila-ajuste">Modelo del asistente
            <select className="campo" value={a.modeloAsistente} onChange={(e) => g({ modeloAsistente: e.target.value })}>{modelos.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}</select>
          </label>
          <div className="botones">
            <button className="boton" onClick={() => (g({ opciones: ver().borrador.opciones }), avisar('Las próximas consignas empiezan con las opciones actuales'))}>Empezar siempre con las opciones actuales</button>
          </div>
          <p className="nota">Toma los estilos, el modelo, el idioma y el formato que tenés elegidos ahora en Armar.</p>
        </section>

        <section id="ejecucion">
          <h2>Ejecución</h2>
          <label className="fila-ajuste">Libertad habitual
            <select className="campo" value={a.permisos} onChange={(e) => g({ permisos: e.target.value as PermisosEjecucion })}>
              {(Object.keys(PERMISOS) as PermisosEjecucion[]).map((p) => <option key={p} value={p}>{PERMISOS[p].nombre}</option>)}
            </select>
          </label>
          <p className="nota">{PERMISOS[a.permisos].detalle}</p>
          <Tilde valor={a.ejecutarSolo} cambiar={(ejecutarSolo) => g({ ejecutarSolo })} nota="Solo si no quedan preguntas ni avisos, y en carpetas donde ya confirmaste que confiás.">Ejecutar la consigna apenas esté armada</Tilde>
          <Tilde valor={a.guardarEjecuciones} cambiar={(guardarEjecuciones) => g({ guardarEjecuciones })}>Guardar en el proyecto un registro de cada ejecución</Tilde>
          <form className="linea" onSubmit={(e) => (e.preventDefault(), g({ limiteGasto: Math.max(0, Number(limite.replace(',', '.')) || 0) }), avisar('Límite guardado'))}>
            <label className="crece">Límite de gasto por ejecución, en dólares
              <input className="campo" inputMode="decimal" value={limite} onChange={(e) => setLimite(e.target.value)} placeholder="Sin límite" />
            </label>
            <button className="boton">Guardar límite</button>
          </form>
          {a.confiables.length > 0 && (
            <>
              <h3>Carpetas en las que confiás</h3>
              <ul className="propios">{a.confiables.map((c) => <li key={c}><span title={c}>{nombreDe(c)}</span><button className="enlace" onClick={() => g({ confiables: a.confiables.filter((x) => x !== c) })}>Quitar</button></li>)}</ul>
            </>
          )}
        </section>

        <section id="estilos">
          <h2>Tus estilos</h2>
          {a.estilosPropios.length > 0 && (
            <ul className="propios">
              {a.estilosPropios.map((e) => (
                <li key={e.id}>
                  <span><b>{e.nombre}.</b> {e.descripcion}</span>
                  <button className="enlace" onClick={() => setEdicion({ id: e.id, nombre: e.nombre, descripcion: e.descripcion, lineas: e.aporta.es.join('\n') })}>Editar</button>
                  <button className="enlace" onClick={() => {
                    const previos = a.estilosPropios
                    g({ estilosPropios: previos.filter((x) => x.id !== e.id) })
                    avisar(`Se borró "${e.nombre}"`, { nombre: 'Deshacer', hacer: () => g({ estilosPropios: previos }) })
                  }}>Borrar</button>
                </li>
              ))}
            </ul>
          )}
          {edicion ? (
            <form className="editor" onSubmit={(e) => (e.preventDefault(), guardarEstilo())}>
              <label>Nombre<input className="campo" required autoFocus maxLength={30} value={edicion.nombre} onChange={(e) => setEdicion({ ...edicion, nombre: e.target.value })} /></label>
              <label>Descripción breve<input className="campo" required maxLength={120} value={edicion.descripcion} onChange={(e) => setEdicion({ ...edicion, descripcion: e.target.value })} /></label>
              <label>Instrucciones para Claude, una por línea y de la más a la menos importante (hasta tres)
                <textarea className="campo" required value={edicion.lineas} onChange={(e) => setEdicion({ ...edicion, lineas: e.target.value })} />
              </label>
              <div className="botones">
                <button className="boton principal" disabled={!edicion.nombre.trim() || !edicion.lineas.trim()}>Guardar estilo</button>
                <button type="button" className="enlace" onClick={() => setEdicion(null)}>Cancelar</button>
              </div>
            </form>
          ) : <button className="boton" onClick={() => setEdicion({ id: `propio-${crypto.randomUUID().slice(0, 8)}`, nombre: '', descripcion: '', lineas: '' })}>Crear estilo</button>}
        </section>

        <section id="archivos">
          <h2>Archivos y privacidad</h2>
          <Tilde valor={a.guardarEnProyecto} cambiar={(guardarEnProyecto) => g({ guardarEnProyecto })} nota="Si lo apagás, todo queda en los datos de la app y no se crea ninguna carpeta.">Guardar consignas y notas dentro de cada proyecto</Tilde>
          {a.guardarEnProyecto && (
            <>
              <form className="linea" onSubmit={(e) => (e.preventDefault(), void guardarAjustes({ carpetaProyecto: carpeta }).then(() => (setCarpeta(ver().ajustes.carpetaProyecto), avisar('Nombre guardado'))))}>
                <label className="crece">Nombre de la carpeta<input className="campo" value={carpeta} maxLength={40} onChange={(e) => setCarpeta(e.target.value)} /></label>
                <button className="boton" disabled={!carpeta.trim() || carpeta === a.carpetaProyecto}>Guardar nombre</button>
              </form>
              <Tilde valor={a.ocultarDeGit} cambiar={(ocultarDeGit) => g({ ocultarDeGit })}>No subir esa carpeta a Git</Tilde>
            </>
          )}
          <Tilde valor={a.ocultarSecretos} cambiar={(ocultarSecretos) => g({ ocultarSecretos })} nota="Reconoce los formatos más comunes. Igual conviene revisar qué se envía.">Ocultar claves y contraseñas antes de enviar material a Claude</Tilde>
          <Tilde valor={a.indexarChats} cambiar={(indexarChats) => g({ indexarChats })} nota="Permite buscar dentro de los chats y conservarlos aunque Claude Code los borre. Queda en tu computadora, y al apagarlo se elimina.">Mantener un índice de mis chats</Tilde>
          <Tilde valor={a.registrarActividad} cambiar={(registrarActividad) => g({ registrarActividad })} nota="Queda en tu computadora, sin el texto de tus pedidos.">Registrar mi actividad</Tilde>
          <div className="botones">
            {a.indexarChats && <button className="enlace" onClick={() => void intentar(async () => (await pedir(api.borrarIndice()), avisar('El índice se vuelve a crear en la próxima búsqueda')))}>Rehacer el índice de chats</button>}
            <button className="enlace" onClick={() => void intentar(async () => (await pedir(api.borrarActividad()), avisar('Actividad borrada')))}>Borrar la actividad</button>
          </div>
        </section>

        <section id="apariencia">
          <h2>Apariencia y rendimiento</h2>
          <div className="fila-ajuste">Tema<Opcion nombre="Tema" valor={a.tema} opciones={[['sistema', 'Como Windows'], ['claro', 'Claro'], ['oscuro', 'Oscuro']]} cambiar={(tema) => g({ tema })} /></div>
          <div className="fila-ajuste">Tamaño<Opcion nombre="Tamaño" valor={a.escala} opciones={[[90, 'Chico'], [100, 'Normal'], [115, 'Grande'], [130, 'Muy grande']]} cambiar={(escala) => g({ escala })} /></div>
          <Tilde valor={a.liviano} cambiar={(liviano) => (g({ liviano }), avisar('El cambio se completa al reiniciar la app'))} nota="Para computadoras lentas: apaga las animaciones, la aceleración gráfica y el corrector.">Modo liviano</Tilde>
        </section>

        <section id="obsidian">
          <h2>Obsidian</h2>
          <p className="nota">Si elegís una bóveda, cada consigna que guardes se copia ahí como nota, enlazada con su proyecto. {!obsidian && 'Obsidian no parece estar instalado, pero la bóveda es una carpeta común y funciona igual.'}</p>
          {a.boveda ? (
            <>
              <p className="ruta">{a.boveda}</p>
              <div className="botones">
                <button className="boton" onClick={() => void intentar(() => pedir(api.abrirBoveda()))}>{obsidian ? 'Abrir en Obsidian' : 'Abrir la carpeta'}</button>
                <button className="enlace" onClick={() => g({ boveda: '' })}>Dejar de usarla</button>
              </div>
            </>
          ) : (
            <div className="botones">
              <button className="boton" onClick={() => void intentar(async () => {
                const boveda = await pedir(api.elegirBoveda())
                if (boveda) poner({ ajustes: { ...ver().ajustes, boveda } })
              })}>Elegir bóveda</button>
              {!obsidian && <button className="enlace" onClick={() => void api.abrirEnlace('obsidian')}>Descargar Obsidian</button>}
            </div>
          )}
        </section>

        <section id="avanzado">
          <h2>Avanzado</h2>
          <p className={avisoModelos ? 'nota aviso' : 'nota'}>{avisoModelos ?? 'Los nombres, precios y ajustes de cada modelo están en un archivo que podés editar. Los cambios se aplican al reiniciar la app.'}</p>
          <div className="botones">
            <button className="boton" onClick={() => void intentar(() => pedir(api.editarModelos()))}>Abrir modelos.json</button>
            <button className="boton" onClick={() => void intentar(async () => (await pedir(api.exportarAjustes())) && avisar('Copia guardada'))}>Exportar ajustes</button>
            <button className="boton" onClick={() => void intentar(async () => {
              const nuevos = await pedir(api.importarAjustes())
              if (!nuevos) return
              poner({ ajustes: nuevos })
              setCarpeta(nuevos.carpetaProyecto)
              setLimite(nuevos.limiteGasto ? String(nuevos.limiteGasto) : '')
              avisar('Ajustes importados')
            })}>Importar ajustes</button>
          </div>
          <p className="nota">Consigna {version}. La clave de API nunca se incluye en la copia.</p>
        </section>
      </div>
    </main>
  )
}
