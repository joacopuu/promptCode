import { app, shell } from 'electron'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { ConsignaGuardada } from '../shared/tipos'
import { escribir } from './almacen'

const simple = (t: string): string => t.replace(/[\\/:*?"<>|#^[\]]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Sin nombre'

export const obsidianInstalado = (): boolean => app.getApplicationNameForProtocol('obsidian://') !== ''

/** Copia una nota a la bóveda y la enlaza desde la nota del proyecto. La bóveda es una carpeta común. */
export async function copiarABoveda(boveda: string, proyecto: string, c: ConsignaGuardada): Promise<void> {
  const nombre = simple(proyecto || 'Sin proyecto')
  const base = path.join(boveda, 'Proyectos', nombre)
  const nota = `${c.fecha.slice(0, 10)} ${simple(c.titulo).slice(0, 60).trim()} ${c.id.slice(0, 4)}`
  await escribir(
    path.join(base, `${nota}.md`),
    ['---', 'tipo: consigna', `proyecto: "[[${nombre}]]"`, `fecha: ${c.fecha.slice(0, 10)}`, `modelo: ${c.modelo}`, `estilos: [${c.estilos.join(', ')}]`, '---', '', c.prompt, ''].join('\n')
  )
  const central = path.join(boveda, 'Proyectos', `${nombre}.md`)
  const previo = await fs.readFile(central, 'utf8').catch(() => `---\ntipo: proyecto\n---\n\n# ${nombre}\n\n## Consignas\n`)
  await escribir(central, `${previo.trimEnd()}\n- [[${nota}]]\n`)
}

export async function copiarNotas(boveda: string, proyecto: string, notas: string): Promise<void> {
  await escribir(path.join(boveda, 'Proyectos', simple(proyecto), 'Contexto.md'), `---\ntipo: contexto\nproyecto: "[[${simple(proyecto)}]]"\n---\n\n${notas}\n`)
}

export async function abrirBoveda(boveda: string): Promise<void> {
  if (!obsidianInstalado()) {
    const error = await shell.openPath(boveda)
    if (error) throw new Error('No se pudo abrir la carpeta de la bóveda.')
    return
  }
  await shell.openExternal(`obsidian://open?path=${encodeURIComponent(boveda)}`)
}
