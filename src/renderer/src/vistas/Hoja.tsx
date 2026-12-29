import { memo, useDeferredValue, useEffect, useMemo, useState, type CSSProperties } from 'react'
import type { SeccionId } from '../../../shared/tipos'
import { buscarModelo, esfuerzoRecomendado, estimarTokens } from '../../../shared/modelos'
import { componer, envoltorio, textoFinal, type Tramo } from '../../../shared/prompt'
import { revisar } from '../../../shared/revision'
import { cambiar, copiar, copiarConsigna, guardarConsigna, pedirEjecucion } from '../acciones'
import { formatoNumero, plural, sinMovimiento } from '../comun'
import { poner, usar, ver } from '../estado'
import { veredicto } from './Informe'

const irA = (s: SeccionId): void => {
  const campo = document.getElementById(`s-${s}`)
  campo?.scrollIntoView({ block: 'center', behavior: sinMovimiento() ? 'auto' : 'smooth' })
  campo?.focus({ preventScroll: true })
}

const UnTramo = memo(function UnTramo({ t, antes, despues, orden }: { t: Tramo; antes: string; despues: string; orden: number }) {
  const enFoco = usar((e) => e.foco === t.seccion)
  return (
    <p className={`tramo m-${t.seccion}${enFoco ? ' en-foco' : ''}`} style={{ '--orden': orden } as CSSProperties} onMouseEnter={() => poner({ foco: t.seccion })} onMouseLeave={() => poner({ foco: null })} onClick={() => !getSelection()?.toString() && irA(t.seccion)}>
      {antes && <span className="marco">{antes}</span>}
      <span className="resaltado">{t.cuerpo}</span>
      {despues && <span className="marco">{despues}</span>}
    </p>
  )
})

export function Hoja() {
  // La hoja se dibuja un instante después de escribir, para que el teclado nunca espere.
  const b = useDeferredValue(usar((e) => e.borrador))
  const proyecto = usar((e) => e.proyecto)
  const modelos = usar((e) => e.modelos)
  const propios = usar((e) => e.ajustes.estilosPropios)
  const recien = usar((e) => e.recien)
  const trabajando = usar((e) => e.armando !== null)
  const [recorrido, setRecorrido] = useState(false)
  const { tramos, texto, observaciones, ordenes } = useMemo(() => {
    const entorno = { modelos, propios }
    const modelo = buscarModelo(b.opciones.modelo, modelos)
    return {
      tramos: componer(b, entorno),
      texto: textoFinal(b, entorno),
      observaciones: revisar(b, proyecto, entorno),
      ordenes: [`/model ${modelo.alias}`, `/effort ${esfuerzoRecomendado(modelo, b.opciones.estilos, propios)}`]
    }
  }, [b, proyecto, modelos, propios])

  useEffect(() => {
    if (!recien || Date.now() - recien > 1000) return
    setRecorrido(true)
    const t = setTimeout(() => setRecorrido(false), 1600)
    return () => clearTimeout(t)
  }, [recien])

  const enChat = b.opciones.destino === 'chat'
  const revisada = b.informe && JSON.stringify(b.textos) === b.informe.sobre ? b.informe : null
  const sinEmpezar = !b.pedido.trim() && Object.values(b.textos).every((t) => !t.trim())
  return (
    <section className="hoja" aria-label="Consigna final">
      <div className="antes">
        <span>{enChat ? 'Para pegar en un chat de Claude' : 'Antes de pegarla:'}</span>
        {!enChat && ordenes.map((o) => <button key={o} onClick={() => void copiar(o, `Se copió ${o}`)} title="Copiar para escribirlo en Claude Code">{o}</button>)}
      </div>
      <div className={`texto${recorrido ? ' recorrido' : ''}`} key={recien}>
        {tramos.length && !sinEmpezar ? tramos.map((t, i) => {
          const [antes, despues] = envoltorio(t, b.opciones.formato, b.opciones.idioma)
          return <UnTramo key={t.seccion} t={t} antes={antes} despues={despues} orden={i} />
        }) : <p className="vacia">Acá se va escribiendo tu consigna. Cada color muestra de qué sección sale cada parte.</p>}
      </div>
      <footer>
        {sinEmpezar ? null : trabajando ? <p className="completa">El equipo la está preparando. Aparece acá cuando esté lista.</p> : observaciones.length > 0 ? (
          <ul className="revision" aria-label="Revisión">
            {observaciones.map((o) => (
              <li key={o.id} className={o.nivel}>
                <span>{o.texto}</span>
                {o.arreglo ? (
                  <button className="enlace" onClick={() => {
                    const { seccion, texto: nuevo } = o.arreglo!
                    const actual = ver().borrador
                    cambiar({ textos: { ...actual.textos, [seccion]: nuevo }, apagadas: actual.apagadas.filter((s) => s !== seccion) })
                  }}>Agregar</button>
                ) : o.seccion && !b.apagadas.includes(o.seccion) && <button className="enlace" onClick={() => irA(o.seccion!)}>Ir</button>}
              </li>
            ))}
          </ul>
        ) : !revisada && <p className="completa">Tiene objetivo y una forma de comprobar el resultado. Lista para usar.</p>}
        {!sinEmpezar && !trabajando && revisada && <p className={revisada.estado === 'dudas' || revisada.estado === 'cortada' ? 'completa aviso' : 'completa'}>{veredicto(revisada)} <button className="enlace" onClick={() => document.querySelector('.informe')?.scrollIntoView({ block: 'start', behavior: sinMovimiento() ? 'auto' : 'smooth' })}>Ver la revisión</button></p>}
        <div className="botones">
          <button className="boton principal" disabled={!texto || sinEmpezar} onClick={() => void copiarConsigna()}>Copiar</button>
          {!enChat && <button className="boton" disabled={!texto || sinEmpezar} onClick={pedirEjecucion}>Ejecutar</button>}
          <button className="boton" disabled={!texto || sinEmpezar} onClick={() => void guardarConsigna()}>Guardar</button>
        </div>
        {!sinEmpezar && <p className="nota">{plural(texto ? texto.split(/\s+/).length : 0, 'palabra', 'palabras')}, unos {formatoNumero(estimarTokens(texto))} tokens</p>}
      </footer>
    </section>
  )
}
