import {
  ArchiveIcon, ChartBarIcon, ChatCircleTextIcon, FolderOpenIcon, GearSixIcon, MagnifyingGlassIcon, PencilLineIcon, PlayCircleIcon, type Icon
} from '@phosphor-icons/react'
import { lazy, memo, Suspense, useEffect, useRef, useState } from 'react'
import { copiarConsigna, empezarOtra, guardarConsigna, ir } from './acciones'
import { iniciar } from './arranque'
import { poner, usar, ver, VISTAS, type Vista } from './estado'
import { Armar } from './vistas/Armar'

const Asistente = lazy(() => import('./vistas/Asistente'))
const Ejecutar = lazy(() => import('./vistas/Ejecutar'))
const Proyecto = lazy(() => import('./vistas/Proyecto'))
const Buscar = lazy(() => import('./vistas/Buscar'))
const Guardadas = lazy(() => import('./vistas/Guardadas'))
const Actividad = lazy(() => import('./vistas/Actividad'))
const Ajustes = lazy(() => import('./vistas/Ajustes'))
const Paleta = lazy(() => import('./Paleta'))
const Lanzar = lazy(() => import('./Lanzar'))

export const MENU: Record<Vista, { nombre: string; icono: Icon }> = {
  armar: { nombre: 'Armar', icono: PencilLineIcon },
  asistente: { nombre: 'Asistente', icono: ChatCircleTextIcon },
  ejecutar: { nombre: 'Ejecutar', icono: PlayCircleIcon },
  proyecto: { nombre: 'Proyecto', icono: FolderOpenIcon },
  buscar: { nombre: 'Buscar', icono: MagnifyingGlassIcon },
  guardadas: { nombre: 'Guardadas', icono: ArchiveIcon },
  actividad: { nombre: 'Actividad', icono: ChartBarIcon },
  ajustes: { nombre: 'Ajustes', icono: GearSixIcon }
}

const Menu = memo(function Menu() {
  const vista = usar((e) => e.vista)
  const espera = usar((e) => e.ejecuciones.some((x) => x.estado === 'espera'))
  const corriendo = usar((e) => e.ejecuciones.some((x) => x.estado === 'en-curso'))
  return (
    <nav className="menu" aria-label="Principal">
      {VISTAS.map((v, i) => {
        const { nombre, icono: Icono } = MENU[v]
        const estado = v === 'ejecutar' ? (espera ? 'Claude espera tu respuesta' : corriendo ? 'En curso' : '') : ''
        return (
          <button key={v} aria-current={vista === v ? 'page' : undefined} onClick={() => ir(v)} title={`${nombre} (Ctrl+${i + 1})`}>
            <Icono size={22} weight={vista === v ? 'fill' : 'regular'} aria-hidden />
            <span>{nombre}</span>
            {estado && <i className={espera ? 'espera' : ''} role="img" aria-label={estado} title={estado} />}
          </button>
        )
      })}
    </nav>
  )
})

function Flotante() {
  const aviso = usar((e) => e.aviso)
  const [quieto, setQuieto] = useState(false)
  useEffect(() => {
    if (!aviso || quieto) return
    const t = setTimeout(() => ver().aviso === aviso && poner({ aviso: null }), aviso.accion ? 9000 : 4500)
    return () => clearTimeout(t)
  }, [aviso, quieto])
  return (
    <div className="aviso-flotante" role="status" onMouseEnter={() => setQuieto(true)} onMouseLeave={() => setQuieto(false)}>
      {aviso && (
        <p key={aviso.texto}>
          <span>{aviso.texto}</span>
          {aviso.accion && <button onClick={() => { const { hacer } = aviso.accion!; poner({ aviso: null }); hacer() }}>{aviso.accion.nombre}</button>}
        </p>
      )}
    </div>
  )
}

export function App() {
  const [falla, setFalla] = useState<string | null>(null)
  const listo = usar((e) => e.ajustes !== undefined && e.borrador !== undefined)
  const vista = usar((e) => e.vista)
  const paleta = usar((e) => e.paleta)
  const lanzar = usar((e) => e.lanzar)
  const nombre = usar((e) => e.proyecto?.nombre)
  const rama = usar((e) => e.proyecto?.rama)
  const liviano = usar((e) => e.ajustes?.liviano)
  const arrancada = useRef(false)

  useEffect(() => {
    if (arrancada.current) return
    arrancada.current = true
    iniciar().catch((e: Error) => setFalla(e.message))
  }, [])
  useEffect(() => void document.documentElement.classList.toggle('liviano', !!liviano), [liviano])
  useEffect(() => {
    const tecla = (e: KeyboardEvent): void => {
      if (!e.ctrlKey || e.altKey || !ver().ajustes) return
      const k = e.key.toLowerCase()
      const hacer = (f: () => void): void => (e.preventDefault(), f())
      if (k === 'k') return hacer(() => poner({ paleta: !ver().paleta }))
      if (document.querySelector('dialog[open]')) return
      if (e.shiftKey && k === 'c') return hacer(() => void copiarConsigna())
      if (e.shiftKey) return
      if (k === 's') return hacer(() => void guardarConsigna())
      if (k === 'n') return hacer(empezarOtra)
      if (k === 'f') return hacer(() => ir('buscar'))
      const n = Number(k)
      if (n >= 1 && n <= VISTAS.length) hacer(() => ir(VISTAS[n - 1]))
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [])

  if (falla) return <p className="falla">No se pudo iniciar Consigna. {falla}</p>
  if (!listo) return null
  return (
    <div className="app">
      <header className="barra">
        <strong className="marca">Consigna</strong>
        {nombre && <span className="donde un-renglon">{nombre}{rama && `, rama ${rama}`}</span>}
        <button className="atajo" onClick={() => poner({ paleta: true })}>Buscar una acción <kbd>Ctrl K</kbd></button>
      </header>
      <Menu />
      {vista === 'armar' ? <Armar /> : (
        <Suspense fallback={<main className="pagina" />}>
          {vista === 'asistente' && <Asistente />}
          {vista === 'ejecutar' && <Ejecutar />}
          {vista === 'proyecto' && <Proyecto />}
          {vista === 'buscar' && <Buscar />}
          {vista === 'guardadas' && <Guardadas />}
          {vista === 'actividad' && <Actividad />}
          {vista === 'ajustes' && <Ajustes />}
        </Suspense>
      )}
      <Suspense fallback={null}>
        {paleta && <Paleta />}
        {lanzar && <Lanzar />}
      </Suspense>
      <Flotante />
    </div>
  )
}
