import { useEffect, useState } from 'react'
import type { Evento, Resumen } from '../../../shared/eventos'
import { buscarEstilo } from '../../../shared/estilos'
import { avisar } from '../acciones'
import { api, formatoDolares, formatoFecha, nombreModelo, Opcion, pedir, plural } from '../comun'
import { usar } from '../estado'

const CONTAR: { [N in Evento['nombre']]: string } = {
  'consigna.armada': 'Armaste una consigna', 'consigna.ajustada': 'Ajustaste una consigna', 'consigna.ordenada': 'Ordenaste un pedido sin IA', 'consigna.copiada': 'Copiaste una consigna',
  'consigna.guardada': 'Guardaste una consigna', 'ejecucion.terminada': 'Claude terminó una ejecución', 'asistente.respondio': 'Le preguntaste al asistente', 'proyecto.analizado': 'Analizaste un proyecto'
}
const PERIODOS = [[7, '7 días'], [30, '30 días'], [0, 'Siempre']] as const

function Rendimiento({ titulo, filas, nombre }: { titulo: string; filas: Resumen['estilos']; nombre: (id: string) => string }) {
  return (
    <section>
      <h2>{titulo}</h2>
      <div className="con-tabla"><table>
        <thead><tr><th scope="col">Nombre</th><th scope="col">Guardadas</th><th scope="col">Funcionó</th><th scope="col">A medias</th><th scope="col">No funcionó</th></tr></thead>
        <tbody>{filas.map((f) => <tr key={f.id}><th scope="row">{nombre(f.id)}</th><td>{f.usos}</td><td>{f.funciono}</td><td>{f.aMedias}</td><td>{f.noFunciono}</td></tr>)}</tbody>
      </table></div>
    </section>
  )
}

export default function Actividad() {
  const [dias, setDias] = useState<7 | 30 | 0>(30)
  const [r, setR] = useState<Resumen | null>(null)
  const modelos = usar((e) => e.modelos)
  const propios = usar((e) => e.ajustes.estilosPropios)
  const registra = usar((e) => e.ajustes.registrarActividad)
  const enPlan = usar((e) => e.conexion?.claudeCode.plan)
  useEffect(() => {
    let vigente = true
    pedir(api.actividad(dias)).then((x) => vigente && setR(x), (e: Error) => avisar(e.message))
    return () => void (vigente = false)
  }, [dias])
  const mejor = r?.estilos.filter((e) => e.funciono + e.aMedias + e.noFunciono >= 3).sort((a, b) => b.funciono / b.usos - a.funciono / a.usos)[0]
  const nada = r && !r.recientes.length && !r.estilos.length
  return (
    <main className="pagina">
      <header>
        <h1>Actividad</h1>
        <Opcion nombre="Período" valor={dias} opciones={PERIODOS} cambiar={setDias} />
      </header>
      {!registra && <p className="nota aviso">El registro está apagado en Ajustes, así que no se suman datos nuevos.</p>}
      {nada ? <p className="vacia">Todavía no hay actividad en este período. Cuando armes, guardes o ejecutes consignas, acá vas a ver qué estilos te funcionan mejor y cuánto gastaste.</p> : r && (
        <>
          <p className="resumen">
            {plural(r.armadas, 'consigna armada', 'consignas armadas')}, {plural(r.copiadas, 'copiada', 'copiadas')} y {plural(r.guardadas, 'guardada', 'guardadas')}. {plural(r.ejecuciones, 'ejecución', 'ejecuciones')} y {plural(r.charlas, 'pregunta', 'preguntas')} al asistente.
          </p>
          <p>
            {r.costoApi > 0 && `Gastaste ${formatoDolares(r.costoApi)} en la API. `}
            {r.costoCuenta > 0 && (enPlan ? `Lo que usaste de tu plan equivale a ${formatoDolares(r.costoCuenta)}, pero no se cobra aparte.` : `Las ejecuciones con Claude Code costaron ${formatoDolares(r.costoCuenta)}.`)}
            {!r.costoApi && !r.costoCuenta && 'No hubo gastos.'}
          </p>
          {mejor && <p>El estilo que mejor te funciona es <b>{buscarEstilo(mejor.id, propios)?.nombre ?? 'uno que borraste'}</b>: {mejor.funciono} de {plural(mejor.usos, 'consigna', 'consignas')}.</p>}
          {r.estilos.length > 0 && <Rendimiento titulo="Resultado por estilo" filas={r.estilos} nombre={(id) => buscarEstilo(id, propios)?.nombre ?? 'Estilo borrado'} />}
          {r.modelos.length > 0 && <Rendimiento titulo="Resultado por modelo" filas={r.modelos} nombre={(id) => nombreModelo(modelos, id)} />}
          {r.recientes.length > 0 && (
            <section>
              <h2>Lo último</h2>
              <ul className="otros">{r.recientes.map((e, i) => <li key={i}><span>{CONTAR[e.nombre]}</span><small>{formatoFecha(Date.parse(e.fecha))}</small></li>)}</ul>
            </section>
          )}
        </>
      )}
      <p className="nota">Estos datos quedan solo en tu computadora y no incluyen el texto de tus pedidos.</p>
    </main>
  )
}
