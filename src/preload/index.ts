import { contextBridge, ipcRenderer } from 'electron'
import { AVISOS, CANALES, type Avisos } from '../shared/api'

const api = Object.fromEntries(CANALES.map((c) => [c, (...args: unknown[]) => ipcRenderer.invoke(c, ...args)]))

contextBridge.exposeInMainWorld('consigna', {
  ...api,
  escuchar: <A extends keyof Avisos>(aviso: A, f: (dato: Avisos[A]) => void) => {
    if (!AVISOS.includes(aviso)) throw new Error('Aviso desconocido')
    const oir = (_e: unknown, dato: Avisos[A]): void => f(dato)
    ipcRenderer.on(aviso, oir)
    return () => void ipcRenderer.off(aviso, oir)
  }
})
