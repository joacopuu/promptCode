import { useState } from 'react'
import type { PermisosEjecucion } from '../../shared/tipos'
import { ejecutar, esfuerzoActual, guardarAjustes, intentar, promptActual } from './acciones'
import { api, Dialogo, nombreModelo, pedir } from './comun'
import { poner, usar } from './estado'
import { PERMISOS } from './permisos'

export default function Lanzar() {
  const proyecto = usar((e) => e.proyecto)!
  const { permisos: habitual, confiables, limiteGasto } = usar((e) => e.ajustes)
  const modelo = usar((e) => e.borrador.opciones.modelo)
  const modelos = usar((e) => e.modelos)
  const [permisos, setPermisos] = useState<PermisosEjecucion>(habitual)
  const cerrar = (): void => poner({ lanzar: false })
  const conocida = confiables.includes(proyecto.carpeta)
  return (
    <Dialogo chico titulo={`Ejecutar en ${proyecto.nombre}`} cerrar={cerrar}>
      <p>{nombreModelo(modelos, modelo)} va a trabajar en <b className="ruta">{proyecto.carpeta}</b>, con esfuerzo {esfuerzoActual()}{limiteGasto > 0 && ` y un límite de US$ ${limiteGasto}`}.</p>
      <fieldset className="radios">
        <legend>Cuánta libertad le das</legend>
        {(Object.keys(PERMISOS) as PermisosEjecucion[]).map((p) => (
          <label key={p}>
            <input type="radio" name="permisos" checked={permisos === p} onChange={() => setPermisos(p)} />
            <span><b>{PERMISOS[p].nombre}</b><small>{PERMISOS[p].detalle}</small></span>
          </label>
        ))}
      </fieldset>
      {!conocida && <p className="nota aviso">Es la primera vez que ejecutás acá. Claude Code también va a usar la configuración que tenga la carpeta, así que seguí solo si confiás en su contenido.</p>}
      <div className="botones">
        <button className="boton principal" autoFocus onClick={() => {
          if (permisos !== habitual) void guardarAjustes({ permisos }).then(() => ejecutar(permisos))
          else void ejecutar(permisos)
        }}>{conocida ? 'Ejecutar' : 'Confío en esta carpeta, ejecutar'}</button>
        <button className="boton" onClick={() => void intentar(async () => {
          await pedir(api.abrirEnTerminal(proyecto.carpeta, promptActual(), modelo, esfuerzoActual()))
          cerrar()
          poner({ aviso: { texto: 'Se abrió Claude Code. La consigna está copiada: pegala con Ctrl+V.' } })
        })}>Abrir en una terminal</button>
      </div>
    </Dialogo>
  )
}
