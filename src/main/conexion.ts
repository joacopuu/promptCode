import { execFile, spawn } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import type { Ajustes, Conexion, Credencial } from '../shared/tipos'
import { leerClave } from './almacen'
import { elegirMotor } from './motor'

const ejecutar = promisify(execFile)
const NADA: Conexion['claudeCode'] = { instalado: false, ruta: '', version: '', sesion: false, plan: false }

/** Variables que otra sesión de Claude Code pudo dejar: la app usa siempre su propia configuración. */
export function entornoLimpio(): Record<string, string> {
  return Object.fromEntries(
    Object.entries(process.env).filter(
      (e): e is [string, string] => e[1] !== undefined && (e[0] === 'CLAUDE_CONFIG_DIR' || !/^CLAUDE(?:CODE|_)/.test(e[0]))
    )
  )
}

async function buscarClaude(preferida: string): Promise<string> {
  const local = process.env.LOCALAPPDATA ?? ''
  const paquetes = path.join(local, 'Microsoft', 'WinGet', 'Packages')
  const deWinget = (await fs.readdir(paquetes).catch(() => [] as string[]))
    .filter((n) => n.startsWith('Anthropic.ClaudeCode_'))
    .map((n) => path.join(paquetes, n, 'claude.exe'))
  const delPath = (process.env.PATH ?? '').split(path.delimiter).filter(Boolean).map((d) => path.join(d, process.platform === 'win32' ? 'claude.exe' : 'claude'))
  for (const c of [preferida, path.join(os.homedir(), '.local', 'bin', process.platform === 'win32' ? 'claude.exe' : 'claude'), ...deWinget, ...delPath]) {
    if (c && path.isAbsolute(c) && (await fs.stat(c).catch(() => null))?.isFile()) return c
  }
  return ''
}

let guardado: { cuando: number; preferida: string; dato: Conexion['claudeCode'] } | null = null
async function estadoDeClaudeCode(preferida: string, forzar: boolean): Promise<Conexion['claudeCode']> {
  if (!forzar && guardado && guardado.preferida === preferida && Date.now() - guardado.cuando < 60_000) return guardado.dato
  const ruta = await buscarClaude(preferida)
  let dato = NADA
  if (ruta) {
    const correr = (...args: string[]) => ejecutar(ruta, args, { env: entornoLimpio(), timeout: 20_000, windowsHide: true })
    const [version, estado] = await Promise.all([
      correr('--version').then((r) => r.stdout.trim().split(' ')[0], () => ''),
      // Sin sesión el comando termina con error, pero igual informa el estado.
      correr('auth', 'status').then((r) => r.stdout, (e: { stdout?: string }) => e.stdout ?? '')
    ])
    let info: { loggedIn?: boolean; authMethod?: string } = {}
    try {
      info = JSON.parse(estado)
    } catch {
      // Una versión que no informa el estado se trata como sin sesión.
    }
    dato = { instalado: !!version, ruta, version, sesion: info.loggedIn === true, plan: /claude\.ai|oauth/i.test(info.authMethod ?? '') }
  }
  guardado = { cuando: Date.now(), preferida, dato }
  return dato
}

async function credencialDeApi(): Promise<Credencial> {
  if (await leerClave()) return 'guardada'
  if (process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN) return 'entorno'
  // Sesión iniciada con `ant auth login`. Solo se mira si existe: la lee el SDK.
  const base =
    process.env.ANTHROPIC_CONFIG_DIR ??
    (process.platform === 'win32'
      ? path.join(process.env.APPDATA ?? '', 'Anthropic')
      : path.join(process.env.XDG_CONFIG_HOME ?? path.join(os.homedir(), '.config'), 'anthropic'))
  const perfiles = await fs.readdir(path.join(base, 'credentials')).catch(() => [] as string[])
  return perfiles.some((p) => p.endsWith('.json')) ? 'entorno' : 'ninguna'
}

export async function conexion(a: Ajustes, forzar = false): Promise<Conexion> {
  const [api, claudeCode] = await Promise.all([credencialDeApi(), estadoDeClaudeCode(a.rutaClaude, forzar)])
  return { api, claudeCode, activo: elegirMotor(a, { api, claudeCode }) }
}

/** Abre una ventana de comandos visible. El programa corre ahí, a la vista y fuera de la app. */
function abrirVentana(titulo: string, linea: string, carpeta: string): void {
  spawn(process.env.ComSpec ?? 'cmd.exe', ['/d', '/s', '/c', `"start "${titulo}" cmd /k "${linea}""`], {
    cwd: carpeta, env: entornoLimpio(), windowsVerbatimArguments: true, detached: true, stdio: 'ignore', windowsHide: true
  }).unref()
}

/** El ingreso lo hace Claude Code en el navegador. La app nunca ve ni guarda esas credenciales. */
export function iniciarSesion(ruta: string): void {
  abrirVentana('Conectar Claude', `"${ruta}" auth login`, os.homedir())
}

export function abrirEnTerminal(ruta: string, carpeta: string, modelo: string, esfuerzo: string): void {
  if (![modelo, esfuerzo].every((v) => /^[\w.[\]-]+$/.test(v))) throw new Error('El modelo elegido tiene un nombre que no se puede usar en la terminal.')
  abrirVentana('Claude Code', `"${ruta}" --model ${modelo} --effort ${esfuerzo}`, carpeta)
}
