import { useEffect, useState } from 'react'
import type { ConsignaGuardada, Resultado } from '../../../shared/tipos'
import { buscarEstilo } from '../../../shared/estilos'
import { avisar, copiar, intentar, ir, retomar } from '../acciones'
import { api, Dialogo, formatoFecha, nombreDe, nombreModelo, Opcion, pedir } from '../comun'
import { usar } from '../estado'

const RESULTADOS: [Resultado, string][] = [['sin-probar', 'Sin probar'], ['funciono', 'Funcionó'], ['a-medias', 'A medias'], ['no-funciono', 'No funcionó']]

export default function Guardadas() {
  const proyecto = usar((e) => e.proyecto)
  const modelos = usar((e) => e.modelos)
  const propios = usar((e) => e.ajustes.estilosPropios)
  const [todas, setTodas] = useState(!proyecto)
  const [filtro, setFiltro] = useState('')
  const [lista, setLista] = useState<ConsignaGuardada[] | null>(null)
  const [borrar, setBorrar] = useState<ConsignaGuardada | null>(null)
  const carpeta = todas ? null : (proyecto?.carpeta ?? null)
  useEffect(() => {
    let vigente = true
    pedir(api.leerHistorial(carpeta)).then((l) => vigente && setLista(l), (e: Error) => avisar(e.message))
    return () => void (vigente = false)
  }, [carpeta])
  const poner = (id: string, resultado: Resultado): void => setLista((l) => l?.map((x) => (x.id === id ? { ...x, resultado } : x)) ?? null)
  const calificar = async (c: ConsignaGuardada, r: Resultado): Promise<void> => {
    poner(c.id, r)
    const x = await api.calificar(c.carpeta, c.id, r)
    if (x.ok) return
    poner(c.id, c.resultado)
    avisar(x.error)
  }
  const comentar = async (c: ConsignaGuardada, comentario: string): Promise<void> => {
    if (comentario.trim() === (c.comentario ?? '')) return
    setLista((l) => l?.map((x) => (x.id === c.id ? { ...x, comentario: comentario.trim() } : x)) ?? null)
    const x = await api.calificar(c.carpeta, c.id, c.resultado, comentario)
    avisar(x.ok ? 'Anotado. Se tiene en cuenta en las próximas consignas de este proyecto.' : x.error)
  }
  const visibles = lista?.filter((c) => `${c.titulo} ${c.prompt}`.toLowerCase().includes(filtro.trim().toLowerCase()))
  return (
    <main className="pagina">
      <header>
        <h1>Consignas guardadas</h1>
        {proyecto && <Opcion nombre="Qué consignas ver" valor={todas ? 'todas' : 'una'} opciones={[['una', proyecto.nombre], ['todas', 'Todos los proyectos']]} cambiar={(v) => setTodas(v === 'todas')} />}
      </header>
      {lista && lista.length > 4 && <input className="campo" type="search" value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Filtrar" aria-label="Filtrar consignas" />}
      {lista?.length === 0 && (
        <>
          <p className="vacia">Todavía no guardaste ninguna. Armá una consigna y tocá Guardar en la hoja. Después marcá si funcionó, y la app aprende para las próximas.</p>
          <button className="boton principal" onClick={() => ir('armar')}>Ir a armar</button>
        </>
      )}
      {!!lista?.length && !visibles?.length && <p className="vacia">Ninguna coincide con el filtro.</p>}
      <ul className="guardadas">
        {visibles?.slice(0, 200).map((c) => (
          <li key={c.id}>
            <h2>{c.titulo}</h2>
            <p className="nota">
              {[formatoFecha(Date.parse(c.fecha)), nombreModelo(modelos, c.modelo), ...c.estilos.map((e) => buscarEstilo(e, propios)?.nombre ?? 'Estilo borrado'), todas && c.carpeta && nombreDe(c.carpeta)].filter(Boolean).join(', ')}
            </p>
            <div className="botones">
              <Opcion<Resultado> nombre="Cómo resultó" valor={c.resultado} opciones={RESULTADOS} cambiar={(r) => void calificar(c, r)} />
              <span className="separador" />
              <button className="enlace" onClick={() => void retomar(c)}>Retomar</button>
              <button className="enlace" onClick={() => void copiar(c.prompt, 'Consigna copiada', true)}>Copiar</button>
              {c.archivo && <button className="enlace" onClick={() => void intentar(() => pedir(api.mostrarArchivo(c.archivo)))}>Mostrar archivo</button>}
              <button className="enlace" onClick={() => setBorrar(c)}>Borrar</button>
            </div>
            {c.resultado !== 'sin-probar' && (
              <input className="campo" key={c.resultado} defaultValue={c.comentario} maxLength={600} aria-label={`Comentario sobre ${c.titulo}`} placeholder={c.resultado === 'funciono' ? '¿Qué ayudó a que saliera bien?' : '¿Qué faltó o salió mal?'}
                onBlur={(e) => void comentar(c, e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
            )}
          </li>
        ))}
      </ul>
      {borrar && (
        <Dialogo chico titulo="Borrar del historial" cerrar={() => setBorrar(null)}>
          <p>Se borra "{borrar.titulo}" del historial de la app. {borrar.archivo && 'El archivo que está en la carpeta del proyecto queda.'}</p>
          <button className="boton peligro" onClick={() => void intentar(async () => {
            await pedir(api.borrarConsigna(borrar.carpeta, borrar.id))
            setLista((l) => l?.filter((x) => x.id !== borrar.id) ?? null)
            setBorrar(null)
            avisar('Consigna borrada')
          })}>Borrar</button>
        </Dialogo>
      )}
    </main>
  )
}
