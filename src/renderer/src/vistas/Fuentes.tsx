import { memo, useDeferredValue, useMemo, useState } from 'react'
import type { Chat, MensajeChat } from '../../../shared/tipos'
import { abrirProyecto, cambiar, crearProyecto, elegirProyecto, intentar } from '../acciones'
import { api, Dialogo, formatoFecha, formatoNumero, nombreDe, pedir, plural } from '../comun'
import { poner, usar, ver } from '../estado'

const TOPE = 150
type Pestana = 'archivos' | 'chats' | 'notas'

const alternar = (lista: 'archivos' | 'chats', valor: string): void => {
  const actual = ver().borrador[lista]
  cambiar({ [lista]: actual.includes(valor) ? actual.filter((v) => v !== valor) : [...actual, valor] })
}

const FilaArchivo = memo(function FilaArchivo({ ruta, marcado }: { ruta: string; marcado: boolean }) {
  const corte = ruta.lastIndexOf('/') + 1
  return (
    <li className="fila">
      <label title={ruta}>
        <input type="checkbox" checked={marcado} onChange={() => alternar('archivos', ruta)} />
        <span className="fila-texto">
          <span className="un-renglon">{ruta.slice(corte)}</span>
          {corte > 0 && <small className="un-renglon">{ruta.slice(0, corte - 1)}</small>}
        </span>
      </label>
    </li>
  )
})

export function LectorDeChat({ chat, cerrar }: { chat: { titulo: string; mensajes: MensajeChat[] }; cerrar: () => void }) {
  return (
    <Dialogo titulo={chat.titulo} cerrar={cerrar}>
      <p className="nota">{plural(chat.mensajes.length, 'mensaje', 'mensajes')}, sin archivos ni comandos.</p>
      <div className="charla-vieja">
        {chat.mensajes.map((m, i) => (
          <article key={i} className={m.autor}>
            <h3>{m.autor === 'usuario' ? 'Vos' : 'Claude'}</h3>
            <p>{m.texto}</p>
          </article>
        ))}
        {!chat.mensajes.length && <p>Este chat no tiene mensajes de texto.</p>}
      </div>
    </Dialogo>
  )
}

const FilaChat = memo(function FilaChat({ c, marcado, leer }: { c: Chat; marcado: boolean; leer: (c: Chat) => void }) {
  return (
    <li className="fila">
      <label>
        <input type="checkbox" checked={marcado} onChange={() => alternar('chats', c.id)} />
        <span className="fila-texto">
          <span className="dos-renglones">{c.titulo}</span>
          <small>{formatoFecha(c.fecha)}{!c.delProyecto && c.carpeta && `, ${nombreDe(c.carpeta)}`}</small>
        </span>
      </label>
      <button className="enlace" onClick={() => leer(c)} aria-label={`Leer el chat ${c.titulo}`}>Leer</button>
    </li>
  )
})

export function Fuentes() {
  const proyecto = usar((e) => e.proyecto)
  const recientes = usar((e) => e.ajustes.recientes)
  const { carpetaProyecto, guardarEnProyecto } = usar((e) => e.ajustes)
  const chats = usar((e) => e.chats)
  const marcadosArchivos = usar((e) => e.borrador.archivos)
  const marcadosChats = usar((e) => e.borrador.chats)
  const notas = usar((e) => e.borrador.notas)
  const [pestana, setPestana] = useState<Pestana>('archivos')
  const [filtro, setFiltro] = useState('')
  const [vista, setVista] = useState<{ titulo: string; mensajes: MensajeChat[] } | null>(null)
  const buscado = useDeferredValue(filtro.trim().toLowerCase())

  const archivos = useMemo(() => {
    const marcados = new Set(marcadosArchivos)
    const todos = (proyecto?.archivos ?? []).filter((a) => a.ruta.toLowerCase().includes(buscado))
    return { total: todos.length, lista: [...todos.filter((a) => marcados.has(a.ruta)), ...todos.filter((a) => !marcados.has(a.ruta))].slice(0, TOPE), marcados }
  }, [proyecto, buscado, marcadosArchivos])
  const encontrados = useMemo(() => (chats ?? []).filter((c) => c.titulo.toLowerCase().includes(buscado)), [chats, buscado])
  const propios = encontrados.filter((c) => c.delProyecto)
  const ajenos = encontrados.filter((c) => !c.delProyecto)

  const [leer] = useState(() => (c: Chat): void => void intentar(async () => setVista({ titulo: c.titulo, mensajes: await pedir(api.leerChat(c.id, c.carpeta)) })))

  return (
    <aside className="fuentes" aria-label="Material para la consigna">
      <div className="proyecto">
        {proyecto ? (
          <>
            <h2 title={proyecto.carpeta}>{proyecto.nombre}</h2>
            <p>{proyecto.tecnologias.join(', ') || 'Sin tecnología reconocida'}</p>
            <button className="enlace" onClick={() => void elegirProyecto()}>Cambiar carpeta</button>
          </>
        ) : (
          <>
            <h2>Sin proyecto</h2>
            <p>Abrí una carpeta para usar sus archivos y sus chats. Sirven también las de OneDrive o Google Drive.</p>
            <div className="botones">
              <button className="boton" onClick={() => void elegirProyecto()}>Abrir carpeta</button>
              <button className="enlace" onClick={() => void crearProyecto()}>Crear una</button>
            </div>
            {recientes.length > 0 && (
              <ul className="recientes" aria-label="Proyectos recientes">
                {recientes.slice(0, 5).map((r) => (
                  <li key={r}><button className="enlace un-renglon" title={r} onClick={() => void intentar(() => abrirProyecto(r))}>{nombreDe(r)}</button></li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>

      <div className="pestanas" role="tablist" aria-label="Tipo de material">
        {([['archivos', 'Archivos', marcadosArchivos.length], ['chats', 'Chats', marcadosChats.length], ['notas', 'Notas', 0]] as const).map(([id, texto, n]) => (
          <button key={id} role="tab" aria-selected={pestana === id} onClick={() => (setPestana(id), setFiltro(''))}>
            {texto}{n > 0 && <b>{n}</b>}
          </button>
        ))}
        <button className="cerrar-fuentes enlace" onClick={() => poner({ fuentes: false })}>Cerrar</button>
      </div>

      {pestana !== 'notas' && (pestana === 'chats' || proyecto) && (
        <input className="campo buscar" type="search" value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder={pestana === 'archivos' ? 'Buscar archivo' : 'Buscar chat'} aria-label={pestana === 'archivos' ? 'Buscar archivo' : 'Buscar chat'} />
      )}

      <div className="material-lista" role="tabpanel">
        {pestana === 'archivos' && (proyecto ? (
          <>
            <ul>{archivos.lista.map((a) => <FilaArchivo key={a.ruta} ruta={a.ruta} marcado={archivos.marcados.has(a.ruta)} />)}</ul>
            {archivos.total > TOPE && <p className="nota">Se ven {TOPE} de {formatoNumero(archivos.total)}. Buscá por nombre para encontrar el resto.</p>}
            {proyecto.recortado && <p className="nota">El proyecto es muy grande: se listan los primeros {formatoNumero(proyecto.archivos.length)} archivos.</p>}
            {!archivos.total && <p className="nota">{buscado ? 'Ningún archivo coincide.' : 'La carpeta todavía no tiene archivos de texto.'}</p>}
          </>
        ) : <p className="nota">Los archivos aparecen acá cuando abras una carpeta.</p>)}

        {pestana === 'chats' && (chats === null ? <p className="nota">Buscando chats de Claude Code…</p> : (
          <>
            {proyecto && <h3>De este proyecto</h3>}
            {proyecto && !propios.length && <p className="nota">{buscado ? 'Ninguno coincide.' : 'Todavía no hay chats en esta carpeta.'}</p>}
            <ul>{propios.slice(0, TOPE).map((c) => <FilaChat key={c.id} c={c} marcado={marcadosChats.includes(c.id)} leer={leer} />)}</ul>
            {ajenos.length > 0 && <h3>{proyecto ? 'De otras carpetas' : 'En esta computadora'}</h3>}
            <ul>{ajenos.slice(0, TOPE).map((c) => <FilaChat key={c.id} c={c} marcado={marcadosChats.includes(c.id)} leer={leer} />)}</ul>
            {!chats.length && <p className="nota">No se encontraron chats de Claude Code en esta computadora.</p>}
          </>
        ))}

        {pestana === 'notas' && (
          <div className="notas">
            <p className="nota">
              {proyecto
                ? `Decisiones y datos que valen para todo el proyecto. Se usan en cada consigna y se guardan en ${guardarEnProyecto ? `${carpetaProyecto}/contexto.md` : 'los datos de la app'}.`
                : 'Datos que Claude debería conocer. Abrí una carpeta para que queden guardados con el proyecto.'}
            </p>
            <textarea className="campo" value={notas} onChange={(e) => cambiar({ notas: e.target.value })} placeholder="Por ejemplo: los usuarios entran casi siempre desde el celular." aria-label="Notas del proyecto" />
          </div>
        )}
      </div>
      {vista && <LectorDeChat chat={vista} cerrar={() => setVista(null)} />}
    </aside>
  )
}
