import { useEffect, useRef, type ReactNode } from 'react'
import type { Api, Avisos } from '../../shared/api'
import type { Modelo, Respuesta } from '../../shared/tipos'

declare global {
  interface Window {
    consigna: Api & { escuchar<A extends keyof Avisos>(aviso: A, f: (dato: Avisos[A]) => void): () => void }
  }
}
export const api = window.consigna

/** Devuelve el dato o lanza el mensaje ya escrito para la persona. */
export async function pedir<T>(p: Promise<Respuesta<T>>): Promise<T> {
  const r = await p
  if (!r.ok) throw new Error(r.error)
  return r.dato
}

const numero = new Intl.NumberFormat('es-AR')
export const formatoNumero = (n: number): string => numero.format(n)
export const formatoDolares = (n: number): string =>
  n === 0 ? 'US$ 0' : n < 0.01 ? 'menos de US$ 0,01' : `US$ ${n.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
export const plural = (n: number, uno: string, varios: string): string => `${formatoNumero(n)} ${n === 1 ? uno : varios}`
export const nombreDe = (carpeta: string): string => carpeta.split(/[\\/]/).filter(Boolean).pop() || carpeta
export const nombreModelo = (modelos: Modelo[], id: string): string => modelos.find((m) => m.id === id)?.nombre ?? id

export function formatoFecha(ms: number): string {
  const dias = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(ms).setHours(0, 0, 0, 0)) / 86_400_000)
  if (dias <= 0) return 'hoy'
  if (dias === 1) return 'ayer'
  if (dias < 7) return `hace ${dias} días`
  const d = new Date(ms)
  return d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) })
}
export function formatoDuracion(ms: number): string {
  const s = Math.max(1, Math.round(ms / 1000))
  if (s < 60) return `${s} s`
  const m = Math.floor(s / 60)
  return m < 60 ? `${m} min ${s % 60 ? `${s % 60} s` : ''}`.trim() : `${Math.floor(m / 60)} h ${m % 60} min`
}

export const sinMovimiento = (): boolean => document.documentElement.classList.contains('liviano') || matchMedia('(prefers-reduced-motion: reduce)').matches

export function Dialogo({ titulo, cerrar, chico, children }: { titulo: string; cerrar: () => void; chico?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog ref={ref} className={`dialogo${chico ? ' chico' : ''}`} aria-label={titulo} onCancel={(e) => (e.preventDefault(), cerrar())} onMouseDown={(e) => e.target === ref.current && cerrar()}>
      <div className="dialogo-dentro">
        <header>
          <h2>{titulo}</h2>
          <button className="boton" onClick={cerrar}>Cerrar</button>
        </header>
        {children}
      </div>
    </dialog>
  )
}

export function Opcion<T extends string | number>(p: { nombre: string; valor: T; opciones: readonly (readonly [T, string])[]; cambiar: (v: T) => void }) {
  return (
    <div className="segmentos" role="group" aria-label={p.nombre}>
      {p.opciones.map(([v, texto]) => (
        <button key={v} type="button" aria-pressed={v === p.valor} onClick={() => p.cambiar(v)}>{texto}</button>
      ))}
    </div>
  )
}

export function Tilde({ valor, cambiar, children, nota }: { valor: boolean; cambiar: (v: boolean) => void; children: ReactNode; nota?: string }) {
  return (
    <label className="tilde">
      <input type="checkbox" checked={valor} onChange={(e) => cambiar(e.target.checked)} />
      <span>{children}{nota && <small>{nota}</small>}</span>
    </label>
  )
}

/** Evita que Enter envíe mientras se escribe un acento o carácter compuesto. */
export const esEnviar = (e: React.KeyboardEvent): boolean => e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && !e.repeat
