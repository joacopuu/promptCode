import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Borrador, Proyecto } from '../src/shared/tipos'
import { armarSinIA, componer, lineasAutomaticas, mencion, textoFinal, textosVacios } from '../src/shared/prompt'
import { choquesEntre, esEstilo, ESTILOS } from '../src/shared/estilos'
import { detectarTarea } from '../src/shared/tareas'
import { costo, buscarModelo, esfuerzoRecomendado, esModelo, MODELOS } from '../src/shared/modelos'
import { revisar } from '../src/shared/revision'
import { ocultarSecretos, TAPADO } from '../src/shared/secretos'
import { armarPedido, leerRespuestaDeChat, pedidoParaChat } from '../src/shared/pedido'
import { abrirProyecto, esPrivado, leerTexto } from '../src/main/proyecto'
import { limpiar, perteneceA } from '../src/main/chats'
import { recortarChat } from '../src/main/material'

const borrador = (cambios: Partial<Borrador> = {}): Borrador => ({
  id: 'x', pedido: '', notas: '', textos: textosVacios(), apagadas: [], archivos: [], chats: [], preguntas: [],
  opciones: { modelo: 'claude-opus-5-6', estilos: [], idioma: 'es', formato: 'titulos', mayusculas: false, destino: 'code', nuevos: 'libre' },
  ...cambios
})
const proyecto: Proyecto = {
  carpeta: 'C:/p', nombre: 'p', tecnologias: ['React'], comprobaciones: ['npm run test', 'npm run lint'], comandos: ['test', 'lint'], otros: [], tieneClaudeMd: false, archivos: [], recortado: false
}

describe('composición del prompt', () => {
  it('omite secciones vacías o apagadas y abre con el objetivo', () => {
    const b = borrador({ textos: { ...textosVacios(), objetivo: 'Arreglar el login.', contexto: 'Falla al expirar.' }, apagadas: ['contexto'] })
    expect(textoFinal(b)).toBe('Arreglar el login.')
  })
  it('agrega archivos sin repetir los que ya nombraste', () => {
    const b = borrador({ archivos: ['src/a.ts', 'src/b.ts'], textos: { ...textosVacios(), referencias: 'Imitá @src/a.ts' } })
    expect(lineasAutomaticas(b, 'referencias')).toEqual(['@src/b.ts'])
  })
  it('no confunde un archivo con otro cuya ruta lo contiene', () => {
    const con = (referencias: string, archivos: string[]) => lineasAutomaticas(borrador({ archivos, textos: { ...textosVacios(), referencias } }), 'referencias')
    expect(con('Seguí @src/index.ts.', ['index.ts', 'src/index.ts'])).toEqual(['@index.ts'])
    expect(con('Mirá @src/api.tsx', ['src/api.ts'])).toEqual(['@src/api.ts'])
  })
  it('no usa @ en rutas con espacios', () => {
    expect(mencion('mi carpeta/a.ts')).toBe('`mi carpeta/a.ts`')
  })
  it('la intensidad decide cuántas instrucciones entran', () => {
    const con = (n: 1 | 3) => lineasAutomaticas(borrador({ opciones: { ...borrador().opciones, estilos: [{ id: 'detective', intensidad: n }] } }), 'enfoque').length
    expect([con(1), con(3)]).toEqual([1, 3])
  })
  it('ajusta el texto al modelo elegido', () => {
    const b = borrador({ opciones: { ...borrador().opciones, modelo: 'claude-haiku-5-5' } })
    expect(textoFinal(b)).toContain('comprobación real')
    expect(textoFinal(borrador())).toBe('')
  })
  it('respeta los tres formatos y el énfasis opcional', () => {
    const textos = { ...textosVacios(), objetivo: 'Hacé X.', restricciones: '- Sin librerías nuevas\nMantené la API' }
    const op = borrador().opciones
    expect(textoFinal(borrador({ textos }))).toBe('Hacé X.\n\n## Restricciones\n- Sin librerías nuevas\n- Mantené la API')
    expect(textoFinal(borrador({ textos, opciones: { ...op, formato: 'xml' } }))).toContain('<tarea>\nHacé X.\n</tarea>')
    expect(textoFinal(borrador({ textos, opciones: { ...op, mayusculas: true } }))).toContain('- IMPORTANTE: Mantené la API')
  })
  it('todos los estilos tienen tres instrucciones por idioma', () => {
    for (const e of ESTILOS) expect([e.aporta.es.length, e.aporta.en.length], e.id).toEqual([3, 3])
  })
})

describe('armado sin IA', () => {
  it('separa objetivo, contexto y reglas sin perder texto', () => {
    const t = armarSinIA(borrador({ pedido: 'Agregá modo oscuro. Lo piden mucho de noche. No uses librerías nuevas. Evitá tocar el login.' }), proyecto)
    expect(t.objetivo).toBe('Agregá modo oscuro.')
    expect(t.contexto).toBe('Lo piden mucho de noche.')
    expect(t.restricciones).toBe('No uses librerías nuevas.\nEvitá tocar el login.')
    expect(t.verificacion).toContain('`npm run test` y `npm run lint`')
  })
  it('no corta en puntos internos', () => {
    expect(armarSinIA(borrador({ pedido: 'Actualizá main.ts a la versión 2.0 del SDK' }), null).objetivo).toBe('Actualizá main.ts a la versión 2.0 del SDK')
  })
})

describe('modelos', () => {
  it('recomienda esfuerzo sin pasar de high', () => {
    const e = (m: string, ...ids: string[]) => esfuerzoRecomendado(buscarModelo(m), ids.map((id) => ({ id, intensidad: 2 as const })))
    expect(e('claude-opus-5-6')).toBe('medium')
    expect(e('claude-opus-5-6', 'detective')).toBe('high')
    expect(e('claude-fable-5-2', 'detective')).toBe('high')
    expect(e('claude-opus-5-6', 'veloz')).toBe('low')
    expect(e('claude-opus-5-6', 'veloz', 'detective')).toBe('medium')
  })
  it('usa el tramo caro de Haiku cuando corresponde', () => {
    const h = buscarModelo('claude-haiku-5-5')
    expect(costo(h, 30_000, 1000)).toBeCloseTo(0.0035)
    expect(costo(h, 200_000, 1000)).toBeCloseTo(0.1025)
  })
  it('valida modelos editados a mano', () => {
    expect(MODELOS.every(esModelo)).toBe(true)
    expect(esModelo({ id: 'x' })).toBe(false)
  })
})

describe('revisión', () => {
  const ids = (b: Borrador) => revisar(b, proyecto).map((o) => o.id)
  it('avisa lo que falta y ofrece un arreglo', () => {
    const obs = revisar(borrador(), proyecto)
    expect(obs.map((o) => o.id)).toEqual(['objetivo', 'verificacion'])
    expect(obs[1].arreglo?.texto).toContain('npm run test')
  })
  it('queda limpia cuando está completa', () => {
    expect(ids(borrador({ textos: { ...textosVacios(), objetivo: 'Hacé X.', verificacion: 'Corré los tests.' } }))).toEqual([])
  })
  it('detecta choques, absolutos, frases viejas y claves', () => {
    const b = borrador({
      textos: { ...textosVacios(), objetivo: 'Pensá paso a paso.', restricciones: 'Nunca borres datos', verificacion: 'x', contexto: `sk-ant-${'a1'.repeat(20)}` },
      opciones: { ...borrador().opciones, estilos: [{ id: 'ambicioso', intensidad: 1 }, { id: 'quirurgico', intensidad: 1 }] }
    })
    expect(ids(b)).toEqual(expect.arrayContaining(['choque-0', 'absolutas', 'frase-vieja', 'secretos']))
  })
  it('distingue un espacio sin completar de una ruta', () => {
    const con = (objetivo: string) => ids(borrador({ textos: { ...textosVacios(), objetivo, verificacion: 'Corré los tests.' } })).includes('hueco')
    expect([con('La pantalla [cuál] se ve mal.'), con('Quiero [qué cosa].')]).toEqual([true, true])
    expect([con('Arreglá @app/blog/[slug]/page.tsx'), con('Mirá app/[id].tsx'), con('Leé [la guía](x)')]).toEqual([false, false, false])
  })
  it('reconoce el tipo de trabajo por cómo está contado', () => {
    const tipo = (t: string) => detectarTarea(t)?.id
    expect([tipo('el login no funciona, a veces tira error'), tipo('quiero agregar un botón nuevo'), tipo('la página se ve fea, rediseñala'), tipo('tarda mucho en cargar, optimizá'), tipo('hola')])
      .toEqual(['error', 'funcion', 'diseno', 'rendimiento', undefined])
  })
  it('descarta estilos mal armados', () => {
    expect(ESTILOS.every(esEstilo)).toBe(true)
    expect([{ id: 'x', nombre: 'X' }, null, { id: 'x', nombre: 'X', descripcion: 'd', aporta: { es: [1], en: [] } }].some(esEstilo)).toBe(false)
  })
  it('todos los choques nombran estilos que existen', () => {
    expect(choquesEntre(ESTILOS.map((e) => ({ id: e.id, intensidad: 1 as const }))).length).toBe(13)
  })
})

describe('datos ocultos', () => {
  it.each([
    ['ghp_' + 'a'.repeat(36), 1],
    ['postgres://usuario:clavesecreta@host/db', 1],
    ['API_KEY="abcd1234efgh"', 1],
    ['"password": "hunter2hunter"', 1],
    ['const key = process.env.API_KEY', 0],
    ['apiKey: process.env.ANTHROPIC_API_KEY', 0],
    ['El token vence cada hora', 0],
    ['API_TOKEN=abc123def456ghi', 1],
    ['la contraseña es perro1234', 1],
    ['const secret: string = "s3cr3tisimo99"', 1],
    ['password: z.string().min(8)', 0],
    ['const tokenUrl = "https://ejemplo.com/oauth"', 0],
    ['type Props = { apiKey: undefined; password: string }', 0],
    ['const token = useSessionToken2()', 0],
    ['token = config.tokenDeAcceso1', 0],
    ['tokenType: "access-token-refresh"', 0]
  ])('%s', (texto, cantidad) => {
    const r = ocultarSecretos(texto)
    expect(r.cantidad).toBe(cantidad)
    if (cantidad) expect(r.texto).toContain(TAPADO)
    else expect(r.texto).toBe(texto)
  })
})

describe('pedido a Claude', () => {
  it('pone el material arriba y el pedido al final', () => {
    const p = armarPedido(borrador({ pedido: 'Hacé X' }), proyecto, 'MATERIAL', MODELOS, [])
    expect(p.indexOf('MATERIAL')).toBeLessThan(p.indexOf('Hacé X'))
    expect(pedidoParaChat(p)).toContain('<preguntas></preguntas>')
  })
  it('lee la respuesta pegada', () => {
    const r = leerRespuestaDeChat('Listo:\n<objetivo>Hacé X</objetivo>\n<verificacion>Tests</verificacion>\n<preguntas>\n1. ¿Para quién es?\n- ¿Hay fecha?\n</preguntas>')
    expect(r).toEqual({ textos: { objetivo: 'Hacé X', verificacion: 'Tests' }, preguntas: ['¿Para quién es?', '¿Hay fecha?'] })
    expect(leerRespuestaDeChat('hola')).toBeNull()
  })
})

describe('proyecto en disco', () => {
  let dir = ''
  beforeAll(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'consigna-'))
    for (const d of ['src', 'node_modules/x', 'consigna']) mkdirSync(path.join(dir, d), { recursive: true })
    writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ scripts: { test: 'vitest', lint: 'eslint' }, dependencies: { react: '1' } }))
    writeFileSync(path.join(dir, 'src/a.ts'), 'export const a = 1')
    writeFileSync(path.join(dir, '.env'), 'CLAVE=1')
    writeFileSync(path.join(dir, 'node_modules/x/i.js'), '')
    writeFileSync(path.join(dir, 'consigna/contexto.md'), '')
    writeFileSync(path.join(dir, 'src/raro.txt'), Buffer.from([1, 0, 2]))
  })
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  it('detecta tecnologías y comandos, sin claves ni dependencias', async () => {
    const p = await abrirProyecto(dir, 'consigna')
    expect(p.tecnologias).toEqual(['React'])
    expect(p.comprobaciones).toEqual(['npm run test', 'npm run lint'])
    expect(p.archivos.map((a) => a.ruta)).toEqual(['package.json', 'src/a.ts', 'src/raro.txt'])
  })
  it('no lee fuera de la carpeta, ni claves, ni binarios', async () => {
    expect((await leerTexto(dir, 'src/a.ts', 6)).texto).toBe('export')
    for (const r of ['../../otro.txt', '.env', 'src/raro.txt', 'C:/Windows/win.ini']) await expect(leerTexto(dir, r, 100), r).rejects.toThrow()
  })
  it('reconoce archivos privados', () => {
    expect(['.env', '.env.local', 'a/clave.pem', 'id_rsa'].every(esPrivado)).toBe(true)
    expect(['.env.example', 'src/env.ts'].some(esPrivado)).toBe(false)
  })
})

describe('chats', () => {
  it('limpia lo que agrega Claude Code', () => {
    expect(limpiar('<system-reminder>\nx\n</system-reminder>\nHola')).toBe('Hola')
    expect(limpiar('<command-name>/clear</command-name>')).toBe('')
  })
  it('reconoce los del proyecto y no los de carpetas parecidas', () => {
    expect(perteneceA('C:\\web\\src', 'C:\\web')).toBe(true)
    expect(perteneceA('C:\\web-vieja', 'C:\\web')).toBe(false)
  })
  it('conserva comienzo y final de los chats largos', () => {
    const r = recortarChat([{ autor: 'usuario', texto: 'INICIO' + 'a'.repeat(5000) }, { autor: 'claude', texto: 'b'.repeat(5000) + 'FIN' }], 1000)
    expect(r.cortado).toBe(true)
    expect(r.texto).toMatch(/INICIO[\s\S]*omitida[\s\S]*FIN$/)
  })
})

it('componer marca de qué sección sale cada parte', () => {
  const b = borrador({ textos: { ...textosVacios(), objetivo: 'A', entrega: 'B' } })
  expect(componer(b).map((t) => t.seccion)).toEqual(['objetivo', 'entrega'])
})
