import { app } from 'electron'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { ConsignaGuardada } from '../shared/tipos'
import type { DatosEvento, Evento, NombreEvento, Resumen } from '../shared/eventos'
import { EVENTOS } from '../shared/eventos'

const archivo = (): string => path.join(app.getPath('userData'), 'actividad.jsonl')
let encendido = true
let fila: Promise<unknown> = Promise.resolve()
export const usarRegistro = (si: boolean): void => void (encendido = si)

/** Suma una línea al registro local. Si falla, la app sigue: nunca frena el trabajo. */
export function registrar<N extends NombreEvento>(nombre: N, datos: DatosEvento[N]): void {
  if (!encendido) return
  const linea = `${JSON.stringify({ nombre, fecha: new Date().toISOString(), datos })}\n`
  fila = fila.then(() => fs.appendFile(archivo(), linea)).catch(() => {})
}

export async function borrarActividad(): Promise<void> {
  await fila
  await fs.rm(archivo(), { force: true })
}

export async function resumir(historial: ConsignaGuardada[], dias: number): Promise<Resumen> {
  await fila
  const desde = dias ? new Date(Date.now() - dias * 86_400_000).toISOString() : ''
  const eventos = (await fs.readFile(archivo(), 'utf8').catch(() => ''))
    .split('\n')
    .flatMap((l): Evento[] => {
      try {
        const e = JSON.parse(l) as Evento
        return e.fecha >= desde ? [e] : []
      } catch {
        return []
      }
    })
  const cuantos = (n: NombreEvento): number => eventos.filter((e) => e.nombre === n).length
  let costoCuenta = 0
  let costoApi = 0
  for (const e of eventos) {
    if (!('costo' in e.datos)) continue
    if (e.nombre === EVENTOS.EJECUCION_TERMINADA || ('via' in e.datos && e.datos.via === 'cuenta')) costoCuenta += e.datos.costo
    else costoApi += e.datos.costo
  }
  const contar = (de: (c: ConsignaGuardada) => string[]): Resumen['estilos'] => {
    const m = new Map<string, Resumen['estilos'][number]>()
    for (const c of historial.filter((x) => x.fecha >= desde)) {
      for (const id of de(c)) {
        const f = m.get(id) ?? { id, usos: 0, funciono: 0, aMedias: 0, noFunciono: 0 }
        f.usos++
        if (c.resultado === 'funciono') f.funciono++
        if (c.resultado === 'a-medias') f.aMedias++
        if (c.resultado === 'no-funciono') f.noFunciono++
        m.set(id, f)
      }
    }
    return [...m.values()].sort((a, b) => b.usos - a.usos)
  }
  return {
    armadas: cuantos(EVENTOS.CONSIGNA_ARMADA), copiadas: cuantos(EVENTOS.CONSIGNA_COPIADA), guardadas: cuantos(EVENTOS.CONSIGNA_GUARDADA),
    ejecuciones: cuantos(EVENTOS.EJECUCION_TERMINADA), charlas: cuantos(EVENTOS.ASISTENTE_RESPONDIO),
    costoCuenta, costoApi, estilos: contar((c) => c.estilos), modelos: contar((c) => [c.modelo]), recientes: eventos.slice(-12).reverse()
  }
}
