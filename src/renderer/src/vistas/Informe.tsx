import { useEffect, useState } from 'react'
import type { Informe as TInforme, Objecion, PasoEquipo } from '../../../shared/tipos'
import { ROLES } from '../../../shared/equipo'
import { NOMBRES } from '../../../shared/prompt'
import { ajustar, cambiar } from '../acciones'
import { api, formatoDuracion } from '../comun'
import { usar, ver } from '../estado'

function Reloj() {
  const [desde] = useState(Date.now)
  const [ahora, setAhora] = useState(desde)
  useEffect(() => {
    const t = setInterval(() => setAhora(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  return <time>{formatoDuracion(ahora - desde)}</time>
}

function Paso({ p, vivo }: { p: PasoEquipo; vivo?: boolean }) {
  const { nombre, que } = ROLES[p.rol]
  return (
    <li className={`paso-equipo ${p.estado}`}>
      <span className="marca-paso" aria-hidden />
      <div>
        <b>{nombre}{p.ronda > 1 && `, ronda ${p.ronda}`}</b>
        <small>{p.detalle || que}</small>
      </div>
      {p.estado === 'en-curso' ? vivo && <Reloj /> : !!p.ms && <time>{formatoDuracion(p.ms)}</time>}
    </li>
  )
}

/** El equipo trabajando, paso por paso. */
export function EquipoEnVivo() {
  const pasos = usar((e) => e.equipo)
  const [pidiendo, setPidiendo] = useState(false)
  const hayBorrador = pasos.some((p) => (p.rol === 'redactor' && p.estado === 'listo') || p.rol === 'filtros')
  const revisando = hayBorrador && pasos.some((p) => p.estado === 'en-curso' && ['lectura', 'contraste', 'editor'].includes(p.rol))
  return (
    <section className="acciones" aria-label="Armar la consigna">
      <ol className="equipo" role="status">
        {pasos.map((p) => <Paso key={p.id} p={p} vivo />)}
        {!pasos.length && <li className="paso-equipo en-curso"><span className="marca-paso" aria-hidden /><div><b>Preparando</b><small>Reúne tu material</small></div></li>}
      </ol>
      <div className="botones">
        {revisando && <button className="boton" disabled={pidiendo} onClick={() => (setPidiendo(true), void api.conformarse())}>Usar lo que hay ahora</button>}
        <button className="boton" onClick={() => void api.cancelar()}>Cancelar</button>
      </div>
    </section>
  )
}

export function veredicto(i: TInforme): string {
  if (i.nivel === 'rapida') return i.estado === 'dudas' ? 'Los filtros encontraron algo que no se pudo resolver.' : i.estado === 'cortada' ? 'Los filtros encontraron algo y no se pudo corregir.' : 'Pasó los filtros. No la revisaron otros agentes.'
  if (i.estado === 'aprobada') return 'La revisión la aprobó sin cambios.'
  if (i.estado === 'corregida') return 'La revisión encontró cosas para mejorar y se corrigieron.'
  if (i.estado === 'dudas') return 'La revisión dejó algo sin resolver.'
  return 'La revisión no terminó.'
}

function Objetada({ o }: { o: Objecion }) {
  const ocupado = usar((e) => e.armando !== null)
  const conectado = usar((e) => e.conexion !== null && e.conexion.activo !== 'ninguno')
  return (
    <li className={o.decision ?? 'pendiente'}>
      <p>{o.problema}</p>
      <small>
        {ROLES[o.de].nombre}{o.seccion && ` sobre ${NOMBRES[o.seccion].es.toLowerCase()}`}. {o.decision === 'aplicada' ? 'Se corrigió' : o.decision === 'rechazada' ? 'Se descartó' : 'Sin cambios'}{o.motivo ? `: ${o.motivo}` : '.'}
      </small>
      {o.decision !== 'aplicada' && conectado && <button className="enlace" disabled={ocupado} onClick={() => void ajustar(`${o.problema} ${o.propuesta}`)}>Corregirlo igual</button>}
    </li>
  )
}

/** Qué opinó cada agente y qué se hizo con cada objeción. */
export function Informe() {
  const i = usar((e) => e.borrador.informe)
  const textos = usar((e) => e.borrador.textos)
  const elegidos = usar((e) => e.borrador.archivos)
  const conectado = usar((e) => e.conexion !== null && e.conexion.activo !== 'ninguno')
  const armando = usar((e) => e.armando)
  if (!i || armando !== null) return null
  const cambiada = JSON.stringify(textos) !== i.sobre
  const faltan = i.archivos.filter((a) => !elegidos.includes(a))
  return (
    <section className="informe">
      <h2>Revisión</h2>
      <p className={i.estado === 'dudas' || i.estado === 'cortada' ? 'aviso' : undefined}>{veredicto(i)}{i.aviso && ` ${i.aviso}`}</p>
      {cambiada && <p className="nota">Cambiaste la consigna después de esta revisión. {conectado && <button className="enlace" onClick={() => void ajustar('')}>Revisar de nuevo</button>}</p>}
      {i.entendio && (
        <div className="lectura">
          <h3>{i.entendioAntes ? 'Así la entendió otro agente, antes de las correcciones' : 'Así la entendió un agente que solo leyó el texto'}</h3>
          <p>{i.entendio}</p>
        </div>
      )}
      {i.objeciones.length > 0 && (
        <details open={i.estado === 'dudas'}>
          <summary>Ver {i.objeciones.length === 1 ? 'la objeción' : `las ${i.objeciones.length} objeciones`} y qué se hizo</summary>
          <ul className="objeciones">{i.objeciones.map((o, n) => <Objetada key={n} o={o} />)}</ul>
        </details>
      )}
      {i.hechos.length > 0 && (
        <details>
          <summary>Ver qué encontró el explorador</summary>
          <ul className="hechos">{i.hechos.map((h) => <li key={h.dato}>{h.dato} <small className="ruta">{h.fuente}</small></li>)}</ul>
        </details>
      )}
      {faltan.length > 0 && (
        <p className="nota">Para esta tarea también {faltan.length === 1 ? 'importa' : 'importan'} {faltan.map((a) => a.split('/').pop()).join(', ')}. <button className="enlace" onClick={() => cambiar({ archivos: [...ver().borrador.archivos, ...faltan] })}>{faltan.length === 1 ? 'Sumarlo' : 'Sumarlos'} como referencia</button></p>
      )}
      <details>
        <summary>Ver quién hizo qué, en {formatoDuracion(i.ms)}</summary>
        <ol className="equipo">{i.pasos.map((p) => <Paso key={p.id} p={p} />)}</ol>
        {i.pasos.some((p) => p.consultas?.length) && <ul>{i.pasos.flatMap((p) => p.consultas ?? []).map((c, n) => <li key={n}>{c}</li>)}</ul>}
      </details>
    </section>
  )
}
