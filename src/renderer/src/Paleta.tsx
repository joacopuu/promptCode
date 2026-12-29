import { useMemo, useState } from 'react'
import { abrirProyecto, armar, copiarConsigna, crearProyecto, elegirProyecto, empezarOtra, guardarConsigna, intentar, ir, ordenarSinIA, pedirEjecucion } from './acciones'
import { MENU } from './App'
import { Dialogo, nombreDe } from './comun'
import { poner, usar, VISTAS } from './estado'

const plano = (t: string): string => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Se abre y se cierra sin animación: es una acción de teclado que se repite todo el día. */
export default function Paleta() {
  const recientes = usar((e) => e.ajustes.recientes)
  const actual = usar((e) => e.proyecto?.carpeta)
  const [texto, setTexto] = useState('')
  const [elegida, setElegida] = useState(0)
  const cerrar = (): void => poner({ paleta: false })
  const todas = useMemo(() => [
    { nombre: 'Armar la consigna', tecla: 'Ctrl Enter', hacer: () => (ir('armar'), void armar()) },
    { nombre: 'Ordenar sin IA', hacer: () => (ir('armar'), ordenarSinIA()) },
    { nombre: 'Copiar la consigna', tecla: 'Ctrl Shift C', hacer: () => void copiarConsigna() },
    { nombre: 'Guardar la consigna', tecla: 'Ctrl S', hacer: () => void guardarConsigna() },
    { nombre: 'Ejecutar la consigna', hacer: pedirEjecucion },
    { nombre: 'Empezar otra consigna', tecla: 'Ctrl N', hacer: empezarOtra },
    { nombre: 'Abrir una carpeta', hacer: () => void elegirProyecto() },
    { nombre: 'Crear un proyecto nuevo', hacer: () => void crearProyecto() },
    ...VISTAS.map((v, i) => ({ nombre: `Ir a ${MENU[v].nombre}`, tecla: `Ctrl ${i + 1}`, hacer: () => ir(v) })),
    ...recientes.filter((r) => r !== actual).map((r) => ({ nombre: `Abrir ${nombreDe(r)}`, tecla: undefined, hacer: () => void intentar(() => abrirProyecto(r)) }))
  ], [recientes, actual])
  const palabras = plano(texto).split(/\s+/).filter(Boolean)
  const lista = todas.filter((a) => palabras.every((p) => plano(a.nombre).includes(p)))
  const i = Math.min(elegida, lista.length - 1)
  const usarla = (a: (typeof todas)[number] | undefined): void => {
    if (!a) return
    cerrar()
    a.hacer()
  }
  return (
    <Dialogo titulo="Acciones" cerrar={cerrar} chico>
      <input
        className="campo" autoFocus value={texto} placeholder="Escribí qué querés hacer" role="combobox" aria-expanded aria-controls="acciones" aria-activedescendant={lista[i] ? `accion-${i}` : undefined} aria-label="Buscar una acción"
        onChange={(e) => (setTexto(e.target.value), setElegida(0))}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') e.preventDefault(), setElegida((i + 1) % Math.max(1, lista.length))
          if (e.key === 'ArrowUp') e.preventDefault(), setElegida((i - 1 + lista.length) % Math.max(1, lista.length))
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.preventDefault(), usarla(lista[i])
        }}
      />
      <ul className="acciones-paleta" id="acciones" role="listbox" aria-label="Acciones">
        {lista.map((a, j) => (
          <li key={a.nombre} id={`accion-${j}`} role="option" aria-selected={j === i} onMouseMove={() => j !== i && setElegida(j)} onClick={() => usarla(a)} ref={(n) => { if (n && j === i) n.scrollIntoView({ block: 'nearest' }) }}>
            {a.nombre}{a.tecla && <kbd>{a.tecla}</kbd>}
          </li>
        ))}
        {!lista.length && <li className="nota">Ninguna acción coincide.</li>}
      </ul>
    </Dialogo>
  )
}
