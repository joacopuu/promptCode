import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { copiar, ir, intentar, preguntar, usarPedido } from '../acciones'
import { api, esEnviar, nombreModelo, pedir } from '../comun'
import { poner, usar, ver } from '../estado'
import { Marcado } from '../Marcado'

const SUGERENCIAS = ['¿Qué me conviene hacer ahora?', '¿Qué mejorarías de este proyecto?', 'Explicame cómo está hecho', '¿En qué quedó mi último chat?']
const SIN_PROYECTO = ['¿En qué estuve trabajando últimamente?', '¿Cómo escribo un buen pedido para Claude Code?']

/** Separa la respuesta del pedido listo para usar, si el asistente propuso uno. */
function partir(texto: string): { texto: string; pedido?: string } {
  const m = texto.match(/<pedido>([\s\S]*?)(?:<\/pedido>|$)/)
  if (!m) return { texto: texto.replace(/<\/?p?e?d?i?d?o?$/, '') }
  return { texto: texto.replace(m[0], '').trim(), pedido: m[1].trim() }
}

function Respuesta({ texto, consultas, enCurso }: { texto: string; consultas?: string[]; enCurso?: boolean }) {
  const r = partir(texto)
  return (
    <article className="respuesta">
      {!!consultas?.length && (
        <details open={enCurso && !texto}>
          <summary>{enCurso && !texto ? consultas.at(-1) : `Consultó ${consultas.length === 1 ? 'una cosa' : `${consultas.length} cosas`}`}</summary>
          <ul>{consultas.map((c, i) => <li key={i}>{c}</li>)}</ul>
        </details>
      )}
      {r.texto && <Marcado texto={r.texto} />}
      {r.pedido && (
        <div className="propuesta">
          <p>{r.pedido}</p>
          {!enCurso && <div className="botones"><button className="boton principal" onClick={() => usarPedido(r.pedido!)}>Usar como pedido</button><button className="enlace" onClick={() => void copiar(r.pedido!, 'Pedido copiado')}>Copiar</button></div>}
        </div>
      )}
    </article>
  )
}

export default function Asistente() {
  const charla = usar((e) => e.charla)
  const escribiendo = usar((e) => e.escribiendo)
  const proyecto = usar((e) => e.proyecto)
  const conexion = usar((e) => e.conexion)
  const modelos = usar((e) => e.modelos)
  const modelo = usar((e) => e.ajustes.modeloAsistente)
  const [texto, setTexto] = useState('')
  const caja = useRef<HTMLDivElement>(null)
  const pegado = useRef(true)
  const conectado = conexion !== null && conexion.activo !== 'ninguno'

  useLayoutEffect(() => {
    if (pegado.current && caja.current) caja.current.scrollTop = caja.current.scrollHeight
  }, [charla, escribiendo])
  useEffect(() => document.getElementById('pregunta')?.focus(), [])

  const enviar = (t: string): void => {
    if (!t.trim() || escribiendo || !conectado) return
    pegado.current = true
    setTexto('')
    void preguntar(t)
  }
  return (
    <main className="conversacion">
      <header>
        <h1>Asistente</h1>
        <p className="nota">
          {proyecto ? `Conoce ${proyecto.nombre}, tus chats y tus consignas. Consulta lo que necesita y no puede modificar nada.` : 'Conoce tus chats y tus consignas. Abrí un proyecto para que también pueda leer sus archivos.'}
        </p>
        {charla.length > 0 && !escribiendo && (
          <button className="enlace" onClick={() => void intentar(async () => {
            const previa = ver().charla
            await pedir(api.borrarCharla(proyecto?.carpeta ?? null))
            poner({ charla: [], aviso: { texto: `Se borró la conversación de ${previa.length} mensajes` } })
          })}>Empezar de nuevo</button>
        )}
      </header>
      <div className="mensajes" ref={caja} onScroll={(e) => {
        const c = e.currentTarget
        pegado.current = c.scrollHeight - c.scrollTop - c.clientHeight < 60
      }}>
        {charla.map((m, i) => (m.autor === 'usuario' ? <p key={i} className="mio">{m.texto}</p> : <Respuesta key={i} texto={m.texto} consultas={m.consultas} />))}
        {escribiendo && (escribiendo.texto || escribiendo.consultas.length ? <Respuesta {...escribiendo} enCurso /> : <p className="nota pensando" role="status">Pensando…</p>)}
        {!charla.length && !escribiendo && (
          conectado || conexion === null ? (
            <div className="sugerencias">
              <p>Preguntale lo que quieras, o empezá por acá:</p>
              {(proyecto ? SUGERENCIAS : SIN_PROYECTO).map((s) => <button key={s} className="boton" disabled={!conectado} onClick={() => enviar(s)}>{s}</button>)}
            </div>
          ) : (
            <div className="sugerencias">
              <p>El asistente necesita una conexión con Claude.</p>
              <button className="boton principal" onClick={() => ir('ajustes')}>Conectar</button>
            </div>
          )
        )}
      </div>
      <form className="redactar" onSubmit={(e) => (e.preventDefault(), enviar(texto))}>
        <textarea id="pregunta" className="campo" value={texto} onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => esEnviar(e) && (e.preventDefault(), enviar(texto))} placeholder="Escribí tu pregunta" aria-label="Tu pregunta" />
        {escribiendo
          ? <button type="button" className="boton" onClick={() => void api.callar()}>Detener</button>
          : <button className="boton principal" disabled={!texto.trim() || !conectado}>Preguntar</button>}
      </form>
      <p className="nota pie">Responde {nombreModelo(modelos, modelo)}. Puede equivocarse: revisá lo importante.</p>
    </main>
  )
}
