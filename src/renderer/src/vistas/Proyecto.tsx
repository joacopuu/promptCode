import { useCallback, useEffect, useState } from 'react'
import type { Analisis, Hallazgo } from '../../../shared/tipos'
import { abrirProyecto, avisar, crearProyecto, elegirProyecto, intentar, preguntar, usarPedido } from '../acciones'
import { api, formatoNumero, nombreDe, pedir, plural } from '../comun'
import { usar } from '../estado'

const GRAVEDAD: Record<Hallazgo['gravedad'], string> = { alta: 'Urgente', media: 'Importante', baja: 'Para más adelante' }

export default function Proyecto() {
  const proyecto = usar((e) => e.proyecto)
  const recientes = usar((e) => e.ajustes.recientes)
  const chats = usar((e) => e.chats?.filter((c) => c.delProyecto).length ?? 0)
  const conectado = usar((e) => e.conexion !== null && e.conexion.activo !== 'ninguno')
  const [datos, setDatos] = useState<Analisis | null>(null)
  const [mirando, setMirando] = useState(false)
  const carpeta = proyecto?.carpeta

  const analizar = useCallback(async () => {
    if (!carpeta) return
    setMirando(true)
    try {
      setDatos(await pedir(api.analizar(carpeta)))
    } catch (e) {
      avisar((e as Error).message)
    } finally {
      setMirando(false)
    }
  }, [carpeta])
  useEffect(() => {
    setDatos(null)
    void analizar()
  }, [analizar])

  const otros = recientes.filter((r) => r !== carpeta)
  return (
    <main className="pagina">
      <header>
        <h1>{proyecto?.nombre ?? 'Proyecto'}</h1>
        <div className="botones">
          <button className="boton" onClick={() => void elegirProyecto()}>Abrir carpeta</button>
          <button className="boton" onClick={() => void crearProyecto()}>Crear proyecto</button>
        </div>
      </header>

      {proyecto ? (
        <>
          <p className="ruta nota">{proyecto.carpeta}</p>
          {datos ? (
            <>
              <p className="resumen">
                {plural(datos.archivos, 'archivo', 'archivos')} y {plural(datos.lineas, 'línea', 'líneas')} de código{proyecto.tecnologias.length > 0 && `, con ${new Intl.ListFormat('es').format(proyecto.tecnologias)}`}. {plural(chats, 'chat', 'chats')} de Claude Code.
                {proyecto.rama && ` Rama ${proyecto.rama}, ${proyecto.sinGuardar ? `${plural(proyecto.sinGuardar, 'archivo con cambios', 'archivos con cambios')} sin confirmar` : 'sin cambios pendientes'}.`}
              </p>
              <section>
                <h2>Qué conviene mirar</h2>
                {datos.hallazgos.length ? (
                  <ul className="hallazgos">
                    {datos.hallazgos.map((h) => (
                      <li key={h.id}>
                        <div>
                          <h3>{h.titulo}</h3>
                          <p><b className={`gravedad ${h.gravedad}`}>{GRAVEDAD[h.gravedad]}.</b> {h.detalle}</p>
                          {h.archivos.length > 0 && <p className="nota ruta">{h.archivos.slice(0, 3).join(', ')}{h.archivos.length > 3 && ` y ${h.archivos.length - 3} más`}</p>}
                        </div>
                        <button className="boton" onClick={() => usarPedido(h.pedido, h.estilo)}>Armar consigna</button>
                      </li>
                    ))}
                  </ul>
                ) : <p>La revisión automática no encontró nada para corregir.</p>}
                <div className="botones">
                  <button className="boton" disabled={mirando} onClick={() => void analizar()}>{mirando ? 'Analizando…' : 'Analizar de nuevo'}</button>
                  {conectado && <button className="enlace" onClick={() => void preguntar('Analizá este proyecto a fondo y decime las tres mejoras con más impacto, con el motivo de cada una.')}>Pedirle al asistente un análisis más profundo</button>}
                </div>
                <p className="nota">Se hace en tu computadora en {datos.ms < 1000 ? 'menos de un segundo' : `${Math.round(datos.ms / 1000)} segundos`}, sin enviar nada.</p>
              </section>
              {datos.lenguajes.length > 0 && (
                <section className="dos-columnas">
                  <div>
                    <h2>Lenguajes</h2>
                    <table><tbody>{datos.lenguajes.map((l) => <tr key={l.nombre}><th scope="row">{l.nombre}</th><td>{plural(l.lineas, 'línea', 'líneas')}</td></tr>)}</tbody></table>
                  </div>
                  <div>
                    <h2>Archivos más largos</h2>
                    <table><tbody>{datos.masGrandes.map((a) => <tr key={a.ruta}><th scope="row" className="ruta">{a.ruta}</th><td>{formatoNumero(a.lineas)}</td></tr>)}</tbody></table>
                  </div>
                </section>
              )}
            </>
          ) : <p className="nota" role="status">Analizando el proyecto…</p>}
        </>
      ) : <p className="vacia">Abrí una carpeta para ver un análisis: qué contiene, qué conviene corregir y por dónde seguir.</p>}

      {otros.length > 0 && (
        <section>
          <h2>Otros proyectos</h2>
          <ul className="otros">
            {otros.map((r) => <li key={r}><button className="enlace" onClick={() => void intentar(() => abrirProyecto(r))}>{nombreDe(r)}</button><small className="ruta">{r}</small></li>)}
          </ul>
        </section>
      )}
    </main>
  )
}
