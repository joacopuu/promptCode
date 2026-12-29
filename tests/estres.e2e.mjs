// Datos difíciles y medición de rendimiento. Uso: node tests/estres.e2e.mjs [ruta del .exe]
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { abridor, crearApi, crearDatos, foto, paso } from './simulador.mjs'

const datos = crearDatos()
const api = await crearApi(() => [{ type: 'text', text: 'ok' }])
const errores = []
const LARGO = 'bartholomew-fitzgerald-northwind-industries-holdings-componente-de-configuracion-avanzada-del-usuario-v12-final'
for (let d = 0; d < 60; d++) {
  const dir = path.join(datos.proyecto, 'src', d === 0 ? 'carpeta con espacios y ñandúes' : `modulo-${d}`)
  mkdirSync(dir, { recursive: true })
  for (let i = 0; i < 90; i++) writeFileSync(path.join(dir, d === 0 && i === 0 ? `${LARGO}.tsx` : `archivo-${i}.ts`), `export const v${i} = ${i}\n`.repeat(40))
}
writeFileSync(path.join(datos.proyecto, 'src/enorme.ts'), 'const linea = 1 // TODO revisar\n'.repeat(3000))
const dirChats = path.join(datos.claude, 'projects', datos.proyecto.replace(/[^a-zA-Z0-9]/g, '-'))
const TITULOS = ['Jo', '🎉🎉 emojis primero', `Sin espacios ${'palabralarguisima'.repeat(9)}`, '¿Por qué <b>esto</b> &amp; aquello **no** anda?', 'Muy largo: ' + 'quiero cambiar la pantalla de turnos para que se entienda mejor '.repeat(6)]
for (let c = 0; c < 80; c++) {
  const id = randomUUID()
  let previo = null
  const lineas = []
  for (let i = 0; i < 60; i++) {
    const uuid = randomUUID(), rol = i % 2 ? 'assistant' : 'user'
    const texto = i ? `Mensaje ${i} sobre turnos y configuración. `.repeat(25) : TITULOS[c % TITULOS.length] + (c >= TITULOS.length ? ` ${c}` : '')
    lineas.push(JSON.stringify({ parentUuid: previo, isSidechain: false, type: rol, uuid, cwd: datos.proyecto, sessionId: id, version: '2.1.0', userType: 'external', timestamp: new Date(Date.now() - c * 864e5 + i).toISOString(), message: rol === 'user' ? { role: rol, content: texto } : { role: rol, id: uuid, type: 'message', model: 'x', content: [{ type: 'text', text: texto }] } }))
    previo = uuid
  }
  writeFileSync(path.join(dirChats, `${id}.jsonl`), lineas.join('\n') + '\n')
}
mkdirSync('capturas', { recursive: true })
if (process.env.LIVIANO) {
  mkdirSync(path.join(datos.base, 'datos'), { recursive: true })
  writeFileSync(path.join(datos.base, 'datos/ajustes.json'), JSON.stringify({ liviano: true }))
}
const abrirApp = abridor({ datos, api, exe: process.argv[2], errores })
let app, v
// Solo la memoria propia de cada proceso: la compartida se contaría varias veces.
const memoria = async () => Math.round((await app.evaluate(({ app: a }) => a.getAppMetrics().reduce((s, m) => s + (m.memory.privateBytes ?? m.memory.workingSetSize), 0))) / 1024)
const ir = (n) => v.getByRole('navigation', { name: 'Principal' }).getByRole('button', { name: n }).click()
const desborda = () => v.evaluate(() => [...document.querySelectorAll('main, aside, .hoja, .detalle, .mensajes, .material-lista, dialog, .resultados, .hallazgos')].filter((e) => getComputedStyle(e).visibility !== 'hidden' && e.scrollWidth > e.clientWidth + 1).map((e) => `${e.className} ${e.scrollWidth}>${e.clientWidth}`))
/** Escribe en el pedido y mide cuánto tarda cada tecla en verse. */
const teclas = async () => {
  await v.locator('#pedido').focus()
  await v.evaluate(() => {
    window.__t = []
    document.getElementById('pedido').addEventListener('beforeinput', () => {
      const t = performance.now()
      requestAnimationFrame(() => setTimeout(() => window.__t.push(performance.now() - t)))
    })
  })
  await v.keyboard.type('Quiero que la configuración avanzada se entienda', { delay: 12 })
  await v.waitForTimeout(150)
  const t = (await v.evaluate(() => window.__t)).sort((a, b) => a - b)
  return { mediana: Math.round(t[t.length >> 1]), peor: Math.round(t.at(-1)) }
}
try {
  let t = Date.now()
  ;[app, v] = await abrirApp()
  const arranque = Date.now() - t
  const vacia = await memoria()
  t = Date.now()
  await v.getByRole('button', { name: 'Abrir carpeta' }).click()
  await v.getByRole('heading', { name: 'turnos-barberia' }).waitFor()
  const abrir = Date.now() - t
  await paso('nombres largos y raros no rompen las listas', async () => {
    await v.getByLabel('Buscar archivo').fill('fitzgerald')
    await v.locator('.fila input').first().check()
    await v.getByRole('tab', { name: 'Chats' }).click()
    await v.locator('.fila').nth(3).waitFor()
    assert.deepEqual(await desborda(), [])
    await foto(v, '20-estres')
    await v.locator('.fila').nth(2).hover()
    await v.getByRole('button', { name: /^Leer el chat Sin espacios/ }).first().click()
    await v.locator('dialog article').first().waitFor()
    assert.deepEqual(await desborda(), [])
    await v.keyboard.press('Escape')
    for (let i = 0; i < 5; i++) await v.locator('.fila input').nth(i).check()
  })
  const escribir = await teclas()
  await paso('una ruta con espacios no se menciona con @', async () => {
    await v.locator('.tramo', { hasText: 'carpeta con espacios' }).waitFor()
    assert.match(await v.locator('.texto').innerText(), /`src\/carpeta con espacios y ñandúes\//)
  })
  await paso('las demás vistas aguantan', async () => {
    await v.locator('#pedido').fill('x'.repeat(400))
    await v.getByRole('button', { name: 'Ordenar sin IA' }).click()
    await v.keyboard.press('Control+s')
    for (const n of ['Proyecto', 'Guardadas', 'Actividad', 'Armar']) {
      await ir(n)
      await v.waitForTimeout(n === 'Proyecto' ? 1500 : 200)
      assert.deepEqual(await desborda(), [], n)
      await foto(v, `21-estres-${n.toLowerCase()}`)
    }
  })
  await ir('Buscar')
  t = Date.now()
  await v.getByLabel('Buscar en chats y consignas').fill('configuracion avanzada mensaje')
  await v.locator('.resultados li, .vacia[role=status]').first().waitFor({ timeout: 20000 })
  const primera = Date.now() - t
  t = Date.now()
  await v.getByLabel('Buscar en chats y consignas').fill('turnos configuracion')
  await v.locator('.resultados mark').first().waitFor()
  const segunda = Date.now() - t
  assert.deepEqual(await desborda(), [])
  console.log('medidas', { arranque_ms: arranque, abrir_5400_archivos_ms: abrir, tecla_ms: escribir, primera_busqueda_ms: primera, busqueda_ms: segunda, memoria_vacia_MB: vacia, memoria_en_uso_MB: await memoria() })
  await ir('Armar')
  const cdp = await v.context().newCDPSession(v)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 })
  await v.locator('#pedido').fill('')
  const lenta = await teclas()
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
  console.log('con el procesador 6 veces más lento', lenta)
  await v.waitForTimeout(31_500)
  console.log('memoria en reposo', await memoria(), 'MB')
  assert.ok(lenta.mediana < 100, 'tiene que servir en una computadora lenta')
  assert.ok(escribir.mediana < 40 && escribir.peor < 150, 'escribir tiene que ser fluido')
  assert.deepEqual(errores, [])
  console.log('TODO BIEN')
} catch (e) {
  console.error('FALLA', String(e.stack ?? e).slice(0, 1500), errores)
  await v?.screenshot({ path: 'capturas/falla-estres.png' }).catch(() => {})
  process.exitCode = 1
} finally {
  await app?.close().catch(() => {})
  api.cerrar()
  datos.limpiar()
}
