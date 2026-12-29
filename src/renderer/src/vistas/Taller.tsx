import { memo, useDeferredValue, useMemo, useState } from 'react'
import type { Intensidad, Opciones, Revision, SeccionId } from '../../../shared/tipos'
import { SECCIONES } from '../../../shared/tipos'
import { buscarEstilo, ESTILOS, NIVELES } from '../../../shared/estilos'
import { detectarAmbito } from '../../../shared/ambitos'
import { costoEstimado, REVISIONES } from '../../../shared/equipo'
import { buscarModelo } from '../../../shared/modelos'
import { lineasAutomaticas, NOMBRES } from '../../../shared/prompt'
import { detectarTarea, TAREAS } from '../../../shared/tareas'
import { ajustar, armar, cambiar, cambiarOpciones, copiarPedido, copiarRevision, empezarOtra, guardarAjustes, ir, ordenarSinIA, pegarRespuesta, volverA } from '../acciones'
import { Dialogo, formatoDolares, formatoFecha, formatoNumero, Opcion, plural, Tilde } from '../comun'
import { poner, usar, ver } from '../estado'
import { EquipoEnVivo, Informe } from './Informe'

const FORMATOS: Record<Opciones['formato'], string> = { titulos: 'Con títulos', natural: 'Texto corrido', xml: 'Con etiquetas' }

function Pedido() {
  const pedido = usar((e) => e.borrador.pedido)
  const n = usar((e) => e.borrador.archivos.length + e.borrador.chats.length)
  return (
    <section className="pedido">
      <div className="titulo-pedido">
        <label htmlFor="pedido">¿Qué querés que haga Claude?</label>
        <button className="boton abrir-fuentes" onClick={() => poner({ fuentes: true })}>Material{n > 0 && ` (${n})`}</button>
        {pedido && <button className="enlace" onClick={empezarOtra}>Empezar otra</button>}
      </div>
      <textarea
        id="pedido"
        value={pedido}
        onChange={(e) => cambiar({ pedido: e.target.value })}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || !e.ctrlKey || e.repeat) return
          e.preventDefault()
          if (ver().conexion && ver().conexion!.activo !== 'ninguno') void armar()
          else ordenarSinIA()
        }}
        placeholder="Contalo con tus palabras, aunque esté desordenado. Por ejemplo: quiero una página de configuración para cambiar el idioma y el tema. Hoy se pierde todo al cerrar sesión."
      />
      {!pedido && (
        <div className="plantillas">
          <span>O empezá con una guía:</span>
          {TAREAS.map((t) => (
            <button key={t.id} className="enlace" onClick={() => {
              cambiar({ pedido: t.plantilla })
              cambiarOpciones({ estilos: [{ id: t.estilo, intensidad: 2 }] })
              document.getElementById('pedido')?.focus()
            }}>{t.nombre}</button>
          ))}
        </div>
      )}
    </section>
  )
}

const Estilos = memo(function Estilos() {
  const opciones = usar((e) => e.borrador.opciones)
  // Reconocer el tipo de trabajo espera a que el teclado esté libre.
  const pedido = useDeferredValue(usar((e) => e.borrador.pedido))
  const modelos = usar((e) => e.modelos)
  const propios = usar((e) => e.ajustes.estilosPropios)
  const [mirado, setMirado] = useState<string | null>(null)
  const elegidos = opciones.estilos
  const proyecto = usar((e) => e.proyecto)
  const { tarea, ambito } = useMemo(() => ({ tarea: detectarTarea(pedido), ambito: detectarAmbito(pedido, proyecto) }), [pedido, proyecto])
  const sugerido = tarea && !elegidos.some((x) => x.id === tarea.estilo) ? buscarEstilo(tarea.estilo) : undefined
  const enMira = mirado ? buscarEstilo(mirado, propios) : undefined
  const destino = buscarModelo(opciones.modelo, modelos)
  const alternar = (id: string): void =>
    cambiarOpciones({ estilos: elegidos.some((e) => e.id === id) ? elegidos.filter((e) => e.id !== id) : [...elegidos, { id, intensidad: 2 }] })
  return (
    <section className="estilos" onMouseLeave={() => setMirado(null)}>
      <h2>Cómo encararlo</h2>
      <div className="fichas">
        {[...ESTILOS, ...propios].map((e) => (
          <button key={e.id} type="button" aria-pressed={elegidos.some((x) => x.id === e.id)} onClick={() => alternar(e.id)} onMouseEnter={() => setMirado(e.id)} onFocus={() => setMirado(e.id)} onBlur={() => setMirado(null)} aria-description={e.descripcion}>
            {e.nombre}
          </button>
        ))}
      </div>
      <p className="descripcion">
        {enMira ? <><b>{enMira.nombre}:</b> {enMira.descripcion}</>
          : sugerido ? <>Parece un trabajo de {tarea!.nombre.toLowerCase()}. <button className="enlace" onClick={() => cambiarOpciones({ estilos: [{ id: sugerido.id, intensidad: 2 }] })}>Usar {sugerido.nombre}</button></>
          : elegidos.length ? 'Podés combinar varios y regular cada uno.' : 'Sin estilo, Claude hace lo que pidas de la forma más directa.'}
      </p>
      {elegidos.length > 0 && (
        <ul className="intensidades">
          {elegidos.map((x) => {
            const e = buscarEstilo(x.id, propios)
            return e && (
              <li key={x.id}>
                <span>{e.nombre}</span>
                <Opcion<Intensidad>
                  nombre={`Intensidad de ${e.nombre}`} valor={x.intensidad}
                  opciones={([1, 2, 3] as const).map((n) => [n, NIVELES[n]] as const)}
                  cambiar={(intensidad) => cambiarOpciones({ estilos: elegidos.map((y) => (y.id === x.id ? { ...y, intensidad } : y)) })}
                />
                <small>{e.descripcion}</small>
              </li>
            )
          })}
        </ul>
      )}
      <details className="opciones">
        <summary>Para {opciones.destino === 'chat' ? 'un chat de Claude' : `Claude Code con ${destino.nombre}`}{ambito && `, sobre ${ambito.nombre}`}, en {opciones.idioma === 'es' ? 'español' : 'inglés'}, {FORMATOS[opciones.formato].toLowerCase()}{opciones.nuevos !== 'libre' && opciones.destino !== 'chat' && ', con límite a los archivos nuevos'}{opciones.mayusculas && ', con reglas en mayúsculas'}. <u>Cambiar</u></summary>
      <div className="destino">
        <label>Dónde la vas a usar
          <select className="campo" value={opciones.destino} onChange={(e) => cambiarOpciones({ destino: e.target.value as Opciones['destino'] })}>
            <option value="code">Claude Code</option>
            <option value="chat">Un chat de Claude</option>
          </select>
        </label>
        <label>Modelo que la recibe
          <select className="campo" value={opciones.modelo} onChange={(e) => cambiarOpciones({ modelo: e.target.value })}>
            {modelos.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
          </select>
        </label>
        <label>Idioma
          <select className="campo" value={opciones.idioma} onChange={(e) => cambiarOpciones({ idioma: e.target.value as Opciones['idioma'] })}>
            <option value="es">Español</option>
            <option value="en">Inglés</option>
          </select>
        </label>
        <label>Formato
          <select className="campo" value={opciones.formato} onChange={(e) => cambiarOpciones({ formato: e.target.value as Opciones['formato'] })}>
            {Object.entries(FORMATOS).map(([id, t]) => <option key={id} value={id}>{t}</option>)}
          </select>
        </label>
        {opciones.destino !== 'chat' && <label>Archivos y carpetas nuevos
          <select className="campo" value={opciones.nuevos} onChange={(e) => cambiarOpciones({ nuevos: e.target.value as Opciones['nuevos'] })}>
            <option value="libre">Claude decide</option>
            <option value="necesarios">Solo los necesarios</option>
            <option value="ninguno">Ninguno</option>
          </select>
        </label>}
      </div>
      <p className="descripcion"><b>{destino.nombre}:</b> {destino.uso.toLowerCase()}.</p>
      <Tilde valor={opciones.mayusculas} cambiar={(mayusculas) => cambiarOpciones({ mayusculas })}>Marcar las reglas en MAYÚSCULAS</Tilde>
      </details>
    </section>
  )
})

const DeMaterial = memo(function DeMaterial() {
  const material = usar((e) => e.material)
  const archivos = usar((e) => e.borrador.archivos.length)
  const chats = usar((e) => e.borrador.chats.length)
  const notas = usar((e) => e.borrador.notas.trim() !== '')
  const [abierto, setAbierto] = useState(false)
  if (!material || (!archivos && !chats && !notas)) return null
  return (
    <>
      <p className="nota">
        Material: {[archivos && plural(archivos, 'archivo', 'archivos'), chats && plural(chats, 'chat', 'chats'), notas && 'tus notas'].filter(Boolean).join(', ')}. Son unos {formatoNumero(material.tokens)} tokens
        {material.secretos > 0 && `, con ${plural(material.secretos, 'dato privado oculto', 'datos privados ocultos')}`}.{' '}
        <button className="enlace" onClick={() => setAbierto(true)}>Ver qué se envía</button>
      </p>
      {material.avisos.map((a) => <p key={a} className="nota aviso">{a}</p>)}
      {abierto && (
        <Dialogo titulo="Lo que se envía a Claude" cerrar={() => setAbierto(false)}>
          <p className="nota">Además de esto se envían tu pedido, los datos básicos del proyecto y las consignas anteriores que ya calificaste. Si elegiste explorar el proyecto, el explorador lee por su cuenta lo que necesita y al final ves la lista.</p>
          <pre>{material.texto || 'Nada por ahora.'}</pre>
        </Dialogo>
      )}
    </>
  )
})

function Acciones() {
  const hayPedido = usar((e) => e.borrador.pedido.trim() !== '')
  const armada = usar((e) => e.borrador.textos.objetivo.trim() !== '')
  const conexion = usar((e) => e.conexion)
  const armando = usar((e) => e.armando)
  const esperandoChat = usar((e) => e.esperandoChat)
  const { modeloGenerador, modeloExplorador, modeloContraste, revision, explorar } = usar((e) => e.ajustes)
  const recibe = usar((e) => e.borrador.opciones.modelo)
  const hayProyecto = usar((e) => !!e.proyecto?.archivos.length)
  const modelos = usar((e) => e.modelos)
  const tokens = usar((e) => e.material?.tokens ?? 0)
  const [cambio, setCambio] = useState('')
  const generador = buscarModelo(modeloGenerador, modelos)
  const conectado = conexion !== null && conexion.activo !== 'ninguno'
  const enPlan = conexion?.activo === 'cuenta' && conexion.claudeCode.plan

  if (armando !== null) return <EquipoEnVivo />
  if (esperandoChat) {
    return (
      <section className="acciones puente" aria-label="Armar la consigna">
        <p>Ya está copiado. Pegalo en un chat nuevo de Claude, copiá la respuesta completa y volvé.</p>
        <div className="botones">
          <button className="boton principal" onClick={() => void pegarRespuesta()}>Pegar la respuesta</button>
          <button className="enlace" onClick={() => poner({ esperandoChat: false })}>Volver</button>
        </div>
      </section>
    )
  }
  return (
    <section className="acciones" aria-label="Armar la consigna">
      <div className="botones">
        {conectado && <button className="boton principal" disabled={!hayPedido} onClick={() => void armar()}>Armar con {generador.nombre}</button>}
        <button className={conectado ? 'boton' : 'boton principal'} disabled={!hayPedido} onClick={() => void copiarPedido()}>Armar en mi chat de Claude</button>
        <button className="boton" disabled={!hayPedido} onClick={ordenarSinIA}>Ordenar sin IA</button>
      </div>
      {conectado && (
        <div className="revision-elegida">
          <span>Revisión</span>
          <Opcion<Revision> nombre="Cuánto se revisa" valor={revision} opciones={(Object.keys(REVISIONES) as Revision[]).map((r) => [r, REVISIONES[r].nombre] as const)} cambiar={(r) => void guardarAjustes({ revision: r })} />
          <small>{REVISIONES[revision].detalle}</small>
          {revision !== 'rapida' && hayProyecto && <Tilde valor={explorar} cambiar={(v) => void guardarAjustes({ explorar: v })} nota="Lee los archivos y chats de este proyecto que hagan falta. Al terminar ves cuáles.">Explorar el proyecto antes de escribir</Tilde>}
        </div>
      )}
      <p className="nota">
        {!hayPedido ? 'Primero contá qué necesitás.'
          : conectado ? (enPlan ? 'Usa tu plan de Claude, sin costo aparte.' : `Costo estimado: ${formatoDolares(costoEstimado({ nivel: revision, explorar: explorar && hayProyecto, tokens, generador, destino: buscarModelo(recibe, modelos), explorador: buscarModelo(modeloExplorador, modelos), contraste: buscarModelo(modeloContraste, modelos) }))}.`)
          : conexion === null ? 'Revisando la conexión con Claude…'
          : <>Para que un equipo de agentes la arme y la revise acá mismo, conectá tu cuenta de Claude. <button className="enlace" onClick={() => ir('ajustes')}>Conectar</button></>}
      </p>
      {armada && !conectado && <div className="botones"><button className="boton" onClick={() => void copiarRevision()}>Pedir otra opinión en mi chat</button></div>}
      {armada && conectado && (
        <form className="linea" onSubmit={async (e) => {
          e.preventDefault()
          if (await ajustar(cambio)) setCambio('')
        }}>
          <input className="campo" value={cambio} onChange={(e) => setCambio(e.target.value)} placeholder="Pedile un cambio: más corta, que contemple tablets…" aria-label="Qué cambiar de la consigna" />
          <button className="boton">{cambio.trim() ? 'Ajustar' : 'Pedir otra opinión'}</button>
        </form>
      )}
      <DeMaterial />
    </section>
  )
}

function Preguntas() {
  const preguntas = usar((e) => e.borrador.preguntas)
  const conectado = usar((e) => e.conexion !== null && e.conexion.activo !== 'ninguno')
  if (!preguntas.length) return null
  const alguna = preguntas.some((p) => p.respuesta.trim())
  return (
    <section className="preguntas">
      <h2>Para afinarla, falta saber</h2>
      {preguntas.map((q, i) => (
        <label key={q.pregunta}>{q.pregunta}
          <input className="campo" value={q.respuesta} onChange={(e) => cambiar({ preguntas: preguntas.map((x, j) => (j === i ? { ...x, respuesta: e.target.value } : x)) })} />
        </label>
      ))}
      <div className="botones">
        <button className="boton" disabled={!alguna} onClick={() => void (conectado ? armar() : copiarPedido())}>Volver a armar con esto</button>
        <button className="enlace" onClick={() => cambiar({ preguntas: [] })}>Descartar</button>
      </div>
    </section>
  )
}

const Seccion = memo(function Seccion({ s }: { s: SeccionId }) {
  const texto = usar((e) => e.borrador.textos[s])
  const apagada = usar((e) => e.borrador.apagadas.includes(s))
  const enFoco = usar((e) => e.foco === s)
  const modelos = usar((e) => e.modelos)
  const propios = usar((e) => e.ajustes.estilosPropios)
  const opciones = usar((e) => e.borrador.opciones)
  const archivos = usar((e) => e.borrador.archivos)
  const auto = useMemo(() => lineasAutomaticas(ver().borrador, s, { modelos, propios }), [s, texto, modelos, propios, opciones, archivos])
  return (
    <div className={`seccion m-${s}${enFoco ? ' en-foco' : ''}${apagada ? ' apagada' : ''}`} onMouseEnter={() => poner({ foco: s })} onMouseLeave={() => poner({ foco: null })}>
      <header>
        <label htmlFor={`s-${s}`}>{NOMBRES[s].es}</label>
        <button className="enlace" onClick={() => cambiar({ apagadas: apagada ? ver().borrador.apagadas.filter((x) => x !== s) : [...ver().borrador.apagadas, s] })} aria-label={`${apagada ? 'Incluir' : 'Quitar'} ${NOMBRES[s].es}`}>{apagada ? 'Incluir' : 'Quitar'}</button>
      </header>
      {!apagada && (
        <>
          <textarea id={`s-${s}`} value={texto} placeholder={NOMBRES[s].ayuda} onFocus={() => poner({ foco: s })} onChange={(e) => cambiar({ textos: { ...ver().borrador.textos, [s]: e.target.value } })} />
          {auto.length > 0 && <ul className="auto" aria-label="Se agrega solo">{auto.map((l) => <li key={l}>{l}</li>)}</ul>}
        </>
      )}
    </div>
  )
})

function Versiones() {
  const versiones = usar((e) => e.borrador.versiones)
  if (!versiones?.length) return null
  return (
    <details className="versiones">
      <summary>Versiones anteriores ({versiones.length})</summary>
      <ul>
        {versiones.map((v, i) => (
          <li key={v.fecha}><span><b>{v.nombre}</b><small className="dos-renglones">{v.textos.objetivo || 'Sin objetivo'}</small></span><time>{formatoFecha(v.fecha)}</time><button className="enlace" onClick={() => volverA(i)}>Recuperar</button></li>
        ))}
      </ul>
    </details>
  )
}

export function Taller() {
  return (
    <main className="taller">
      <Pedido />
      <Estilos />
      <Acciones />
      <Preguntas />
      <Informe />
      <section className="secciones">
        <h2>Secciones</h2>
        <Versiones />
        {SECCIONES.map((s) => <Seccion key={s} s={s} />)}
      </section>
    </main>
  )
}
