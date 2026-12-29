// Genera las imágenes de la documentación con datos de ejemplo. Uso: node tests/capturas.mjs
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { abridor, crearApi, crearDatos, crearEquipo, resultadosDe, rolDe } from './simulador.mjs'

const datos = crearDatos()
const equipo = crearEquipo()
let lento = true
const api = await crearApi(async (c) => {
  if ((c.tools ?? []).some((t) => t.name === 'StructuredOutput')) {
    const rol = rolDe(c), previas = resultadosDe(c).length
    if (rol === 'explorador' && !previas) return [{ type: 'tool_use', name: 'mcp__consigna__leer_archivo', input: { ruta: 'src/paginas/Turnos.tsx' } }]
    if (previas > (rol === 'explorador' ? 1 : 0)) return [{ type: 'text', text: 'Listo.' }]
    if (rol === 'contraste' && lento) await new Promise((r) => setTimeout(r, 7000))
    return [{ type: 'tool_use', name: 'StructuredOutput', input: equipo(c) }]
  }
  if ((c.tools ?? []).some((t) => t.name === 'Write')) {
    if (!resultadosDe(c).length) return [{ type: 'text', text: 'Voy a agregar la validación de las 2 horas junto a las demás funciones de fechas.' }, { type: 'tool_use', name: 'Write', input: { file_path: path.join(datos.proyecto, 'src/cancelar.ts'), content: 'const DOS_HORAS = 2 * 60 * 60 * 1000\n\nexport const sePuedeCancelar = (turno: Date, ahora = new Date()) =>\n  turno.getTime() - ahora.getTime() >= DOS_HORAS\n' } }]
    return [{ type: 'text', text: 'Listo.' }]
  }
  if (!resultadosDe(c).length) return [{ type: 'tool_use', name: 'mcp__consigna__buscar_en_chats', input: { texto: 'cancelar', solo_este_proyecto: true } }, { type: 'tool_use', name: 'mcp__consigna__leer_archivo', input: { ruta: 'src/paginas/Turnos.tsx' } }]
  return [{ type: 'text', text: 'Terminá la **cancelación de turnos**. En tu último chat quedó decidido el límite de 2 horas, pero en `src/paginas/Turnos.tsx` todavía no está hecho.\n\nEs lo que más te piden los clientes, y sin eso siguen escribiéndole a la barbería.\n\n<pedido>Quiero terminar la cancelación de turnos. Ya decidimos que se puede hasta 2 horas antes, pero todavía no está hecho. Seguí la estructura de src/paginas/Turnos.tsx.</pedido>' }]
})
mkdirSync(path.join(datos.base, 'datos'), { recursive: true })
writeFileSync(path.join(datos.base, 'datos/ajustes.json'), JSON.stringify({ rutaClaude: path.resolve('node_modules/@anthropic-ai/claude-agent-sdk-win32-x64/claude.exe'), motor: 'cuenta', tema: 'claro', liviano: false, confiables: [datos.proyecto] }))
const [app, v] = await abridor({ datos, api, errores: [], extra: { ANTHROPIC_API_KEY: 'sk-ant-simulada-0000000000000000' } })()
const ir = (n) => v.getByRole('navigation', { name: 'Principal' }).getByRole('button', { name: n }).click()
const foto = async (n) => (await v.waitForTimeout(5200), v.screenshot({ path: `docs/imagenes/${n}.png` }))
mkdirSync('docs/imagenes', { recursive: true })
try {
  await v.getByRole('button', { name: 'Abrir carpeta' }).click()
  await v.locator('.fila', { hasText: 'Turnos.tsx' }).locator('input').check()
  await v.locator('#pedido').fill('los clientes quieren cancelar turnos desde el celu, me lo piden siempre por mensaje. no agregues librerias')
  await v.getByRole('button', { name: 'Armar con Opus 5.6' }).click({ timeout: 20000 })
  await v.locator('.paso-equipo', { hasText: 'Marcó 1 cosa' }).first().waitFor({ timeout: 40000 })
  await v.locator('.acciones').scrollIntoViewIfNeeded()
  await v.screenshot({ path: 'docs/imagenes/equipo.png' })
  lento = false
  await v.locator('.tramo', { hasText: 'Permitir que cada cliente' }).waitFor({ timeout: 40000 })
  await v.waitForTimeout(2000)
  await v.locator('.tramo').nth(1).hover()
  await v.locator('.taller').evaluate((e) => (e.scrollTop = 0))
  await foto('armar')
  await v.getByText('Ver las 2 objeciones').click()
  await v.getByText('Ver qué encontró el explorador').click()
  await v.locator('.informe').evaluate((e) => e.scrollIntoView({ block: 'start' }))
  await v.locator('.marca').hover()
  await foto('informe')
  await ir('Asistente')
  await v.getByRole('button', { name: '¿Qué me conviene hacer ahora?' }).click()
  await v.getByRole('button', { name: 'Usar como pedido' }).waitFor({ timeout: 30000 })
  await v.locator('main summary').first().click()
  await foto('asistente')
  await ir('Armar')
  await v.getByRole('button', { name: 'Ejecutar', exact: true }).last().click()
  await v.locator('dialog').getByRole('button', { name: 'Ejecutar', exact: true }).click()
  await v.getByRole('heading', { name: 'Crear o reemplazar src/cancelar.ts' }).waitFor({ timeout: 30000 })
  await foto('ejecutar')
  console.log('imágenes listas')
} finally {
  await app.evaluate(({ dialog }) => { dialog.showMessageBoxSync = () => 1 })
  await app.close()
  api.cerrar()
  datos.limpiar()
}
