import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Ejecucion, Permiso, PreguntaClaude } from '../../../shared/tipos'
import { copiar, intentar, ir } from '../acciones'
import { api, esEnviar, formatoDolares, formatoDuracion, formatoFecha, nombreDe, nombreModelo, pedir } from '../comun'
import { poner, usar } from '../estado'
import { Marcado } from '../Marcado'
import { PERMISOS } from '../permisos'

const ESTADO: Record<Ejecucion['estado'], string> = { 'en-curso': 'En curso', espera: 'Espera tu respuesta', lista: 'Terminada', fallo: 'Falló', cancelada: 'Detenida' }

function Responder({ permiso }: { permiso: Permiso }) {
  const [respuestas, setRespuestas] = useState<Record<string, string[]>>({})
  const [otras, setOtras] = useState<Record<string, string>>({})
  const [motivo, setMotivo] = useState('')
  const [enviado, setEnviado] = useState(false)
  const responder = (r: Parameters<typeof api.responderPermiso>[1]): void => {
    if (enviado) return
    setEnviado(true)
    void intentar(() => pedir(api.responderPermiso(permiso.id, r)))
  }
  if (permiso.preguntas) {
    const juntar = (q: PreguntaClaude): string => [...(respuestas[q.question] ?? []), otras[q.question]?.trim()].filter(Boolean).join(', ')
    const completas = permiso.preguntas.every((q) => juntar(q))
    return (
      <form className="permiso" onSubmit={(e) => {
        e.preventDefault()
        responder({ permitir: true, respuestas: Object.fromEntries(permiso.preguntas!.map((q) => [q.question, juntar(q)])) })
      }}>
        {permiso.preguntas.map((q) => (
          <fieldset key={q.question} className="radios">
            <legend>{q.question}</legend>
            {q.options.map((o) => {
              const marcadas = respuestas[q.question] ?? []
              return (
                <label key={o.label}>
                  <input type={q.multiSelect ? 'checkbox' : 'radio'} name={q.question} checked={marcadas.includes(o.label)} onChange={(e) => {
                    setRespuestas({ ...respuestas, [q.question]: q.multiSelect ? (e.target.checked ? [...marcadas, o.label] : marcadas.filter((x) => x !== o.label)) : [o.label] })
                    if (!q.multiSelect) setOtras({ ...otras, [q.question]: '' })
                  }} />
                  <span><b>{o.label}</b>{o.description && <small>{o.description}</small>}</span>
                </label>
              )
            })}
            <input className="campo" placeholder="Otra respuesta" aria-label={`Otra respuesta para: ${q.question}`} value={otras[q.question] ?? ''} onChange={(e) => {
              setOtras({ ...otras, [q.question]: e.target.value })
              if (!q.multiSelect && e.target.value) setRespuestas({ ...respuestas, [q.question]: [] })
            }} />
          </fieldset>
        ))}
        <button className="boton principal" disabled={!completas || enviado}>Responder</button>
      </form>
    )
  }
  return (
    <div className="permiso" role="alertdialog" aria-label="Claude pide permiso">
      <h2>{permiso.resumen}</h2>
      {permiso.plan ? <div className="plan"><Marcado texto={permiso.plan} /></div> : permiso.detalle && <pre>{permiso.detalle}</pre>}
      <input className="campo" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Si no lo aprobás, decile qué hacer en cambio" aria-label="Qué hacer en cambio" />
      <div className="botones">
        <button className="boton principal" disabled={enviado} onClick={() => responder({ permitir: true })}>{permiso.plan ? 'Aprobar el plan' : 'Permitir'}</button>
        {!permiso.plan && <button className="boton" disabled={enviado} onClick={() => responder({ permitir: true, siempre: true })}>Permitir siempre en esta tarea</button>}
        <button className="boton" disabled={enviado} onClick={() => responder({ permitir: false, mensaje: motivo })}>No permitir</button>
      </div>
    </div>
  )
}

function Detalle({ e }: { e: Ejecucion }) {
  const modelos = usar((x) => x.modelos)
  const enPlan = usar((x) => x.conexion?.claudeCode.plan)
  const [mensaje, setMensaje] = useState('')
  const [ahora, setAhora] = useState(Date.now())
  const caja = useRef<HTMLDivElement>(null)
  const pegado = useRef(true)
  const activa = !e.fin
  useEffect(() => {
    if (!activa) return
    const t = setInterval(() => setAhora(Date.now()), 1000)
    return () => clearInterval(t)
  }, [activa])
  useLayoutEffect(() => {
    if (pegado.current && caja.current) caja.current.scrollTop = caja.current.scrollHeight
  }, [e])
  const continuar = (): void => void intentar(async () => {
    if (!mensaje.trim()) return
    pegado.current = true
    await pedir(api.continuar(e.id, mensaje.trim()))
    setMensaje('')
  })
  return (
    <section className="detalle">
      <header>
        <h1>{e.titulo || 'Consigna'}</h1>
        <p className="nota">
          <b className={`estado ${e.estado}`}>{ESTADO[e.estado]}</b> en {nombreDe(e.carpeta)}, con {nombreModelo(modelos, e.modelo)}, modo {PERMISOS[e.permisos].nombre.toLowerCase()}. {formatoDuracion((e.fin ?? ahora) - e.inicio)}
          {!!e.costo && `, ${enPlan ? 'equivale a ' : ''}${formatoDolares(e.costo)}`}.
        </p>
        {activa && <button className="boton" onClick={() => void api.detener(e.id)}>Detener</button>}
      </header>
      <div className="pasos" ref={caja} onScroll={(x) => {
        const c = x.currentTarget
        pegado.current = c.scrollHeight - c.scrollTop - c.clientHeight < 60
      }}>
        <details><summary>Ver la consigna</summary><pre>{e.prompt}</pre></details>
        {e.pasos.map((p, i) => (
          p.tipo === 'texto' ? <Marcado key={i} texto={p.texto} />
            : p.tipo === 'usuario' ? <p key={i} className="mio">{p.texto}</p>
            : p.tipo === 'aviso' ? <p key={i} className="aviso">{p.texto}</p>
            : p.detalle ? <details key={i} className="paso"><summary>{p.texto}</summary><pre>{p.detalle}</pre></details>
            : <p key={i} className="paso">{p.texto}</p>
        ))}
        {activa && !e.permiso && <p className="nota pensando" role="status">Trabajando…</p>}
      </div>
      {e.permiso && <Responder key={e.permiso.id} permiso={e.permiso} />}
      {!activa && e.sesion && (
        <form className="redactar" onSubmit={(x) => (x.preventDefault(), continuar())}>
          <textarea className="campo" value={mensaje} onChange={(x) => setMensaje(x.target.value)} onKeyDown={(x) => esEnviar(x) && (x.preventDefault(), continuar())} placeholder="Seguí con esta tarea: pedile un ajuste o hacele una pregunta" aria-label="Mensaje para continuar" />
          <button className="boton principal" disabled={!mensaje.trim()}>Continuar</button>
          <button type="button" className="enlace" onClick={() => void copiar(`claude --resume ${e.sesion}`, 'Comando copiado: pegalo en una terminal')}>Copiar comando para la terminal</button>
        </form>
      )}
    </section>
  )
}

export default function Ejecutar() {
  const lista = usar((e) => e.ejecuciones)
  const elegida = usar((e) => e.ejecucion)
  const actual = lista.find((e) => e.id === elegida) ?? lista[0]
  if (!actual) {
    return (
      <main className="pagina">
        <h1>Ejecutar</h1>
        <p className="vacia">Acá ves a Claude Code trabajando con tus consignas: qué hace, qué te pregunta y cómo termina. Armá una consigna y tocá Ejecutar en la hoja.</p>
        <button className="boton principal" onClick={() => ir('armar')}>Ir a armar</button>
      </main>
    )
  }
  return (
    <main className="ejecutar">
      <nav aria-label="Ejecuciones">
        <h2>Ejecuciones</h2>
        <ul>
          {lista.map((e) => (
            <li key={e.id}>
              <button aria-current={e === actual ? 'true' : undefined} onClick={() => poner({ ejecucion: e.id })}>
                <span className="dos-renglones">{e.titulo || 'Consigna'}</span>
                <small><b className={`estado ${e.estado}`}>{ESTADO[e.estado]}</b>, {formatoFecha(e.inicio)}</small>
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <Detalle key={actual.id} e={actual} />
    </main>
  )
}
