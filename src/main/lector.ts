import { app } from 'electron'
import path from 'node:path'
import type { Worker } from 'node:worker_threads'
import type { Metodos } from './lector.worker'
import crearHilo from './lector.worker?nodeWorker'

let hilo: Worker | null = null
let siguiente = 0
let descanso: NodeJS.Timeout | null = null
/** Sin pedidos por este tiempo, el hilo se apaga y devuelve su memoria. Vuelve a arrancar solo. */
const REPOSO = 30_000
const pendientes = new Map<number, { ok: (d: never) => void; mal: (e: Error) => void }>()

function arrancar(): Worker {
  if (hilo) return hilo
  const h = crearHilo({ workerData: { archivo: path.join(app.getPath('userData'), 'indice.db') } })
  h.on('message', ({ id, dato, error }: { id: number; dato?: never; error?: string }) => {
    const p = pendientes.get(id)
    pendientes.delete(id)
    if (error !== undefined) p?.mal(new Error(error))
    else p?.ok(dato as never)
    if (pendientes.size) return
    descanso = setTimeout(() => {
      hilo = null
      void h.terminate()
    }, REPOSO)
    descanso.unref()
  })
  // Si el hilo se cae, los pedidos en curso fallan con un mensaje y el próximo lo vuelve a crear.
  const caer = (): void => {
    if (hilo !== h) return
    hilo = null
    for (const p of pendientes.values()) p.mal(new Error('Se interrumpió la lectura. Volvé a intentarlo.'))
    pendientes.clear()
  }
  h.on('error', caer)
  h.on('exit', caer)
  h.unref()
  return (hilo = h)
}

export function lector<M extends keyof Metodos>(metodo: M, ...args: Parameters<Metodos[M]>): Promise<Awaited<ReturnType<Metodos[M]>>> {
  if (descanso) clearTimeout(descanso)
  return new Promise((ok, mal) => {
    const id = ++siguiente
    pendientes.set(id, { ok: ok as (d: never) => void, mal })
    arrancar().postMessage({ id, metodo, args })
  })
}
