import { useEffect, useState } from 'react'
import type { Hallado, MensajeChat } from '../../../shared/tipos'
import { avisar, cambiar, intentar, retomar } from '../acciones'
import { api, formatoFecha, nombreDe, Opcion, pedir, plural } from '../comun'
import { usar, ver } from '../estado'
import { LectorDeChat } from './Fuentes'

const marcar = (t: string): React.ReactNode =>
  t.split('\u0001').map((p, i) => {
    if (!i) return p
    const [dentro, fuera] = p.split('\u0002')
    return <span key={i}><mark>{dentro}</mark>{fuera}</span>
  })

export default function Buscar() {
  const proyecto = usar((e) => e.proyecto)
  const elegidos = usar((e) => e.borrador.chats)
  const indexar = usar((e) => e.ajustes.indexarChats)
  const [texto, setTexto] = useState('')
  const [solo, setSolo] = useState(false)
  const [lista, setLista] = useState<Hallado[] | null>(null)
  const [buscando, setBuscando] = useState(false)
  const [vista, setVista] = useState<{ titulo: string; mensajes: MensajeChat[] } | null>(null)
  const carpeta = solo ? (proyecto?.carpeta ?? null) : null

  useEffect(() => {
    if (texto.trim().length < 2) {
      setLista(null)
      return setBuscando(false)
    }
    let vigente = true
    setBuscando(true)
    const t = setTimeout(async () => {
      const r = await api.buscar(texto, carpeta)
      if (!vigente) return
      setBuscando(false)
      if (r.ok) setLista(r.dato)
      else avisar(r.error)
    }, 220)
    return () => {
      vigente = false
      clearTimeout(t)
    }
  }, [texto, carpeta])

  const abrir = (h: Hallado): Promise<void> => intentar(async () => {
    if (h.tipo === 'chat') return setVista({ titulo: h.titulo, mensajes: await pedir(api.leerChat(h.id, h.carpeta || undefined)) })
    const c = (await pedir(api.leerHistorial(h.carpeta))).find((x) => x.id === h.id)
    if (c) await retomar(c)
  })
  return (
    <main className="pagina">
      <h1>Buscar</h1>
      <div className="linea ancha">
        <input className="campo grande" type="search" autoFocus value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Una palabra o frase de tus chats o consignas" aria-label="Buscar en chats y consignas" />
        {proyecto && <Opcion nombre="Dónde buscar" valor={solo ? 'uno' : 'todos'} opciones={[['todos', 'Todo'], ['uno', proyecto.nombre]]} cambiar={(v) => setSolo(v === 'uno')} />}
      </div>
      {!indexar && <p className="nota">La búsqueda dentro de los chats está apagada en Ajustes. Solo se busca en tus consignas.</p>}
      {lista === null ? <p className="vacia">{buscando ? 'Buscando…' : 'Encontrá qué se decidió, qué se probó o en qué quedó algo, en cualquier proyecto.'}</p>
        : lista.length ? <p className="nota" role="status">{plural(lista.length, 'resultado', 'resultados')}</p>
        : <p className="vacia" role="status">Nada coincide con "{texto.trim()}". Probá con menos palabras.</p>}
      <ul className="resultados">
        {lista?.map((h) => (
          <li key={h.id}>
            <h2>{h.titulo}</h2>
            <p>{marcar(h.fragmento)}</p>
            <div className="botones">
              <small>{h.tipo === 'chat' ? 'Chat' : 'Consigna'}, {formatoFecha(h.fecha)}{h.carpeta && `, ${nombreDe(h.carpeta)}`}</small>
              <span className="separador" />
              <button className="enlace" onClick={() => void abrir(h)}>{h.tipo === 'chat' ? 'Leer' : 'Retomar'}</button>
              {h.tipo === 'chat' && (elegidos.includes(h.id)
                ? <small>Agregado como material</small>
                : <button className="enlace" onClick={() => (cambiar({ chats: [...ver().borrador.chats, h.id] }), avisar('Chat agregado al material de la consigna'))}>Usar como material</button>)}
            </div>
          </li>
        ))}
      </ul>
      {vista && <LectorDeChat chat={vista} cerrar={() => setVista(null)} />}
    </main>
  )
}
