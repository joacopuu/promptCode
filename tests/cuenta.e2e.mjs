// Prueba la conexión por cuenta y las ejecuciones con el programa Claude Code real, apuntado a la API simulada.
// Uso: node tests/cuenta.e2e.mjs [ruta del .exe]. La ruta de claude.exe se puede dar en CLAUDE_EXE.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { abridor, crearApi, crearDatos, crearEquipo, foto, paso, resultadosDe, rolDe } from './simulador.mjs'

const claude = process.env.CLAUDE_EXE ?? path.resolve('node_modules/@anthropic-ai/claude-agent-sdk-win32-x64/claude.exe')
const datos = crearDatos()
const nombres = (c) => (c.tools ?? []).map((t) => t.name)
let colgar = false
const equipo = crearEquipo()
const api = await crearApi((c) => {
  if (colgar) return Object.assign([], { colgar: true })
  const n = nombres(c)
  const previas = resultadosDe(c).length
  if (n.includes('StructuredOutput')) {
    if (rolDe(c) === 'explorador' && !previas) return [{ type: 'tool_use', name: 'mcp__consigna__leer_archivo', input: { ruta: 'src/paginas/Turnos.tsx' } }]
    return previas > (rolDe(c) === 'explorador' ? 1 : 0) ? [{ type: 'text', text: 'Listo.' }] : [{ type: 'tool_use', name: 'StructuredOutput', input: equipo(c) }]
  }
  if (n.some((x) => x.startsWith('mcp__consigna__'))) {
    return previas ? [{ type: 'text', text: 'Tu proyecto tiene varios archivos.' }] : [{ type: 'tool_use', name: 'mcp__consigna__ver_proyecto', input: { filtro: '' } }]
  }
  if (n.includes('Write')) {
    if (!previas) return [{ type: 'text', text: 'Primero te consulto algo.' }, { type: 'tool_use', name: 'AskUserQuestion', input: { questions: [{ question: '¿Qué color preferís?', header: 'Color', multiSelect: false, options: [{ label: 'Azul', description: 'El de siempre' }, { label: 'Verde', description: 'Más alegre' }] }] } }]
    if (previas === 1) return ['nuevo.txt', 'otro.txt'].map((f) => ({ type: 'tool_use', name: 'Write', input: { file_path: path.join(datos.proyecto, f), content: 'hola' } }))
    return [{ type: 'text', text: 'Creé **nuevo.txt**.' }]
  }
  return [{ type: 'text', text: 'Consigna' }]
})
const errores = []
mkdirSync(path.join(datos.base, 'datos'), { recursive: true })
mkdirSync('capturas', { recursive: true })
writeFileSync(path.join(datos.base, 'datos/ajustes.json'), JSON.stringify({ rutaClaude: claude, motor: 'cuenta', liviano: false }))
const abrirApp = abridor({ datos, api, exe: process.argv[2], errores, extra: { ANTHROPIC_API_KEY: 'sk-ant-simulada-0000000000000000' } })
let app, v
const ir = (n) => v.getByRole('navigation', { name: 'Principal' }).getByRole('button', { name: n }).click()
try {
  ;[app, v] = await abrirApp()
  await paso('reconoce Claude Code y arma con la cuenta', async () => {
    await v.getByRole('button', { name: 'Abrir carpeta' }).click()
    await v.locator('#pedido').fill('Quiero que los clientes cancelen turnos')
    await v.getByRole('button', { name: 'Armar con Opus 5.6' }).click({ timeout: 20000 })
    await v.locator('.tramo', { hasText: 'Permitir que cada cliente' }).waitFor({ timeout: 60000 })
    await v.getByText('se corrigieron').first().waitFor()
    assert.deepEqual([...new Set(api.pedidos.map((p) => rolDe(p.cuerpo)))].filter((r) => r !== 'otro').sort(), ['contraste', 'editor', 'explorador', 'lectura', 'redactor'])
    const c = api.pedidos.find((p) => nombres(p.cuerpo).includes('StructuredOutput')).cuerpo
    assert.deepEqual(nombres(c).filter((n) => /Bash|Write|Edit|Read/.test(n)), [], 'armar no debe tener acceso a la computadora')
  })
  await paso('el asistente usa las herramientas por la cuenta', async () => {
    await ir('Asistente')
    await v.locator('#pregunta').fill('¿Qué tiene mi proyecto?')
    await v.keyboard.press('Enter')
    await v.getByText('Tu proyecto tiene varios archivos').waitFor({ timeout: 40000 })
    assert.match(JSON.stringify(api.pedidos.flatMap((p) => resultadosDe(p.cuerpo))), /Turnos\.tsx/)
  })
  await paso('ejecuta, contesta preguntas y pide permiso', async () => {
    await ir('Armar')
    await v.getByRole('button', { name: 'Ejecutar', exact: true }).last().click()
    await v.getByText('Es la primera vez que ejecutás acá').waitFor()
    await foto(v, '13-lanzar')
    await v.getByRole('button', { name: 'Confío en esta carpeta, ejecutar' }).click()
    await v.getByText('¿Qué color preferís?').waitFor({ timeout: 40000 })
    await v.getByLabel(/Verde/).check()
    await foto(v, '14-pregunta')
    await v.getByRole('button', { name: 'Responder' }).click()
    await v.getByRole('heading', { name: 'Crear o reemplazar nuevo.txt' }).waitFor({ timeout: 40000 })
    assert.ok(!existsSync(path.join(datos.proyecto, 'nuevo.txt')), 'no debe escribir antes del permiso')
    await foto(v, '15-permiso')
    await v.getByRole('button', { name: 'Permitir', exact: true }).click()
    await v.getByRole('heading', { name: 'Crear o reemplazar otro.txt' }).waitFor()
    await v.getByLabel('Qué hacer en cambio').fill('Ese no hace falta')
    await v.getByRole('button', { name: 'No permitir' }).click()
    await v.locator('.detalle .estado.lista').waitFor({ timeout: 40000 })
    assert.equal(readFileSync(path.join(datos.proyecto, 'nuevo.txt'), 'utf8'), 'hola')
    assert.ok(!existsSync(path.join(datos.proyecto, 'otro.txt')))
    assert.match(JSON.stringify(api.pedidos.flatMap((p) => resultadosDe(p.cuerpo))), /Ese no hace falta/)
    assert.match(JSON.stringify(resultadosDe(api.pedidos.findLast((p) => resultadosDe(p.cuerpo).length === 1 && nombres(p.cuerpo).includes('Write')).cuerpo)), /Verde/)
    await foto(v, '16-ejecucion')
  })
  await paso('deja el registro en el proyecto', async () => {
    await v.waitForTimeout(500)
    const [md] = readdirSync(path.join(datos.proyecto, 'consigna/ejecuciones'))
    assert.match(readFileSync(path.join(datos.proyecto, 'consigna/ejecuciones', md), 'utf8'), /estado: terminó[\s\S]*Crear o reemplazar nuevo\.txt/)
  })
  await paso('continúa la misma tarea', async () => {
    await v.getByLabel('Mensaje para continuar').fill('¿Y ahora?')
    await v.keyboard.press('Enter')
    await v.locator('.pasos .mio', { hasText: '¿Y ahora?' }).waitFor()
    await v.locator('.detalle .estado.lista').waitFor({ timeout: 40000 })
  })
  await paso('muestra el archivo nuevo sin volver a abrir la carpeta', async () => {
    await ir('Armar')
    await v.locator('.fila', { hasText: 'nuevo.txt' }).waitFor()
  })
  await paso('detiene al instante', async () => {
    colgar = true
    await v.getByRole('button', { name: 'Ejecutar', exact: true }).last().click()
    await v.locator('dialog').getByRole('button', { name: 'Ejecutar', exact: true }).click()
    await v.getByText('Trabajando…').waitFor()
    await v.waitForTimeout(1500)
    const t = Date.now()
    await v.getByRole('button', { name: 'Detener' }).click()
    await v.locator('.detalle .estado.cancelada').waitFor()
    assert.ok(Date.now() - t < 2500, `tardó ${Date.now() - t} ms`)
    await ir('Armar')
  })
  await paso('cerrar con una tarea en marcha deja su registro', async () => {
    colgar = true
    await v.getByRole('button', { name: 'Ejecutar', exact: true }).last().click()
    await v.locator('dialog').getByRole('button', { name: 'Ejecutar', exact: true }).click()
    await v.getByText('Trabajando…').waitFor()
    await v.waitForTimeout(1200)
    await app.evaluate(({ dialog }) => { dialog.showMessageBoxSync = () => 1 })
    await app.close()
    const guardadas = readdirSync(path.join(datos.base, 'datos/ejecuciones')).map((f) => JSON.parse(readFileSync(path.join(datos.base, 'datos/ejecuciones', f), 'utf8')).estado)
    assert.deepEqual(guardadas.sort(), ['cancelada', 'cancelada', 'lista'])
  })
  assert.deepEqual(errores, [])
  console.log('TODO BIEN')
} catch (e) {
  console.error('FALLA', String(e.stack ?? e).slice(0, 1800), errores, api.pedidos.slice(-4).map((p) => [p.cuerpo.model, nombres(p.cuerpo).length, resultadosDe(p.cuerpo).length]))
  await v?.screenshot({ path: 'capturas/falla-cuenta.png' }).catch(() => {})
  process.exitCode = 1
} finally {
  await app?.close().catch(() => {})
  api.cerrar()
  datos.limpiar()
}
