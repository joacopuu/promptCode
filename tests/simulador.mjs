// Datos de ejemplo y una API de Claude simulada, para probar la app sin conexión ni gasto.
import { _electron } from 'playwright-core'
import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

export const RESPUESTA = {
  objetivo: 'Permitir que cada cliente cancele su turno desde el celular, hasta 2 horas antes.',
  contexto: 'Los clientes reservan casi siempre desde el celular. El límite de 2 horas ya está decidido: con menos tiempo la barbería no llega a ocupar el lugar.',
  referencias: 'Seguí la estructura de @src/paginas/Turnos.tsx.', alcance: 'Incluye la cancelación y su confirmación. Queda afuera reprogramar turnos.',
  restricciones: 'No agregues librerías: el sitio tiene que cargar rápido con datos móviles.', enfoque: '',
  verificacion: 'Escribí un test que intente cancelar con 3 horas y con 1 hora de anticipación. Ejecutá `npm run test` hasta que pase.', entrega: 'Mostrame la salida de los tests y una captura en tamaño celular.',
  preguntas: ['¿Querés avisarle a la barbería por correo cuando alguien cancela?']
}

/** Qué agente está llamando, según sus instrucciones. */
export function rolDe(c) {
  const s = JSON.stringify(c.system ?? '')
  if (s.includes('Investigás una carpeta')) return 'explorador'
  if (s.includes('Das una segunda opinión')) return 'lectura'
  if (s.includes('Das una tercera opinión')) return 'contraste'
  if (s.includes('Sos el asistente de Consigna')) return 'asistente'
  if (!s.includes('Escribís prompts')) return 'otro'
  const m = JSON.stringify(c.messages)
  return m.includes('<objeciones>') ? 'editor' : m.includes('<version_a>') ? 'fusion' : m.includes('<consigna_actual>') ? 'ajuste' : 'redactor'
}
/** Un equipo que encuentra un problema, lo corrige y después aprueba. */
export function crearEquipo() {
  return (c) => {
    const rol = rolDe(c)
    const corregida = JSON.stringify(c.messages).includes('vuelve a quedar disponible')
    if (rol === 'explorador') return { resumen: 'La pantalla de turnos ya existe.', hechos: [{ dato: 'La lista de turnos se arma en una sola pantalla.', fuente: 'src/paginas/Turnos.tsx' }, { dato: 'Se decidió permitir cancelar hasta 2 horas antes.', fuente: 'chat anterior' }, { dato: 'Dato con fuente falsa.', fuente: 'src/no-existe.ts' }], archivos: ['src/paginas/Turnos.tsx', 'src/fechas.ts'], riesgos: ['Que se cancele un turno que ya empezó.'] }
    if (rol === 'lectura') return corregida ? { entendio: 'Agregaría en la pantalla de turnos un botón para cancelar, disponible hasta 2 horas antes, y lo demostraría con dos tests.', objeciones: [] }
      : { entendio: 'Agregaría un botón para cancelar turnos.', objeciones: [{ gravedad: 'grave', seccion: 'alcance', problema: 'No dice qué pasa con el turno cancelado: si se borra o queda libre para otra persona.', propuesta: 'Aclarar que el horario vuelve a quedar disponible.' }] }
    if (rol === 'contraste') return { entendio: 'Respeta el pedido.', objeciones: corregida ? [] : [{ gravedad: 'media', seccion: 'general', problema: 'Pide avisar por correo y no estaba en el pedido.', propuesta: 'Quitarlo.' }] }
    if (rol === 'editor') return { ...RESPUESTA, alcance: 'Incluye la cancelación y su confirmación. El horario cancelado vuelve a quedar disponible. Queda afuera reprogramar turnos.', decisiones: [{ numero: 1, aplicada: true, motivo: 'Cambiaba lo que se iba a construir.' }, { numero: 2, aplicada: false, motivo: 'El correo está como pregunta, no como parte del trabajo.' }] }
    if (rol === 'ajuste') return { ...RESPUESTA, objetivo: 'Versión ajustada.', preguntas: [] }
    return RESPUESTA
  }
}

export function crearDatos() {
  const base = mkdtempSync(path.join(tmpdir(), 'consigna-e2e-'))
  const proyecto = path.join(base, 'turnos-barberia')
  const claude = path.join(base, 'claude')
  mkdirSync(path.join(proyecto, 'src/paginas'), { recursive: true })
  writeFileSync(path.join(proyecto, 'package.json'), JSON.stringify({ scripts: { test: 'vitest run', lint: 'eslint .' }, dependencies: { react: '19', '@supabase/supabase-js': '2' } }))
  for (const f of ['src/paginas/Turnos.tsx', 'src/paginas/Perfil.tsx', 'src/api.ts', 'src/fechas.ts', 'src/lista.ts', 'README.md']) writeFileSync(path.join(proyecto, f), `// ${f}\nexport const x = 1\n`)
  writeFileSync(path.join(proyecto, 'src/config.ts'), 'export const API_KEY = "supersecreta12345"\ntry { x() } catch (e) {}\n')
  writeFileSync(path.join(proyecto, 'informe.docx'), Buffer.from('UEsDBBQAAAAIANsjnV3Zw4TaNwAAAEYAAAARAAAAd29yZC9kb2N1bWVudC54bWyzKbdKyU8uzU3NK7GzKbcqABEldp55aflFuakKKakKOYkKSYlFSalFh9cm2uiDJEFkAZiE6wQAUEsBAhQAFAAAAAgA2yOdXdnDhNo3AAAARgAAABEAAAAAAAAAAAAAAIABAAAAAHdvcmQvZG9jdW1lbnQueG1sUEsFBgAAAAABAAEAPwAAAGYAAAAAAA==', 'base64'))
  writeFileSync(path.join(proyecto, '.env'), 'CLAVE=nadie-debe-leer-esto\n')
  const sesion = (cwd, mensajes) => {
    const id = randomUUID(), dir = path.join(claude, 'projects', cwd.replace(/[^a-zA-Z0-9]/g, '-'))
    mkdirSync(dir, { recursive: true })
    let previo = null
    writeFileSync(path.join(dir, `${id}.jsonl`), mensajes.map(([rol, texto], i) => {
      const uuid = randomUUID()
      const l = JSON.stringify({ parentUuid: previo, isSidechain: false, type: rol, uuid, cwd, sessionId: id, version: '2.1.0', userType: 'external', timestamp: new Date(Date.now() - 1e6 + i * 1000).toISOString(), message: rol === 'user' ? { role: rol, content: texto } : { role: rol, id: `m${i}`, type: 'message', model: 'x', content: [{ type: 'text', text: texto }] } })
      previo = uuid
      return l
    }).join('\n') + '\n')
    return id
  }
  const chat = sesion(proyecto, [['user', 'Quiero que los clientes cancelen turnos desde el celular'], ['assistant', 'Decidimos permitir cancelar hasta 2 horas antes.']])
  sesion(path.join(base, 'otro'), [['user', 'Armá una landing para la panadería'], ['assistant', 'Listo, quedó con el menú de facturas.']])
  return { base, proyecto, claude, chat, limpiar: () => rmSync(base, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 }) }
}

/** La función "decidir" recibe el pedido y devuelve los bloques de la respuesta, o { estado, tipo } para simular un error. */
export async function crearApi(decidir) {
  const pedidos = []
  const api = createServer((req, res) => {
    let cuerpo = ''
    req.on('data', (d) => (cuerpo += d)).on('end', async () => {
      const json = (o, estado = 200) => res.writeHead(estado, { 'content-type': 'application/json' }).end(JSON.stringify(o))
      if (!req.url.startsWith('/v1/messages')) return json({ data: [], has_more: false, first_id: null, last_id: null })
      const c = JSON.parse(cuerpo || '{}')
      if (req.url.includes('count_tokens')) return json({ input_tokens: 100 })
      pedidos.push({ cuerpo: c, beta: req.headers['anthropic-beta'], clave: req.headers.authorization ?? req.headers['x-api-key'] })
      const r = await decidir(c)
      if (r.estado) return json({ type: 'error', error: { type: r.tipo, message: r.mensaje ?? r.tipo } }, r.estado)
      const usa = r.some((b) => b.type === 'tool_use')
      const mensaje = { id: `msg_${randomUUID()}`, type: 'message', role: 'assistant', model: c.model, stop_sequence: null }
      if (!c.stream) return json({ ...mensaje, content: r, stop_reason: usa ? 'tool_use' : 'end_turn', usage: { input_tokens: 10, output_tokens: 5 } })
      res.writeHead(200, { 'content-type': 'text/event-stream' })
      const ev = (type, d) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...d })}\n\n`)
      ev('message_start', { message: { ...mensaje, content: [], stop_reason: null, usage: { input_tokens: 4000, output_tokens: 1 } } })
      if (r.colgar) return
      for (const [index, b] of r.entries()) {
        const texto = b.type === 'text' ? b.text : JSON.stringify(b.input)
        ev('content_block_start', { index, content_block: b.type === 'text' ? { type: 'text', text: '' } : { type: 'tool_use', id: `toolu_${randomUUID().replaceAll('-', '')}`, name: b.name, input: {} } })
        for (let i = 0; i < texto.length; i += 90) {
          ev('content_block_delta', { index, delta: b.type === 'text' ? { type: 'text_delta', text: texto.slice(i, i + 90) } : { type: 'input_json_delta', partial_json: texto.slice(i, i + 90) } })
          await new Promise((s) => setTimeout(s, 15))
        }
        ev('content_block_stop', { index })
      }
      ev('message_delta', { delta: { stop_reason: usa ? 'tool_use' : 'end_turn', stop_sequence: null }, usage: { output_tokens: 900 } })
      ev('message_stop', {})
      res.end()
    })
  })
  await new Promise((r) => api.listen(0, '127.0.0.1', r))
  return { pedidos, url: `http://127.0.0.1:${api.address().port}`, cerrar: () => (api.closeAllConnections(), api.close()) }
}

export const resultadosDe = (c) => c.messages.flatMap((m) => (Array.isArray(m.content) ? m.content : [])).filter((b) => b.type === 'tool_result')

export function abridor({ datos, api, exe, extra = {}, errores }) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(?:CLAUDE|ANTHROPIC|ELECTRON_RUN)/.test(k)))
  Object.assign(env, { CONSIGNA_DATOS: path.join(datos.base, 'datos'), CLAUDE_CONFIG_DIR: datos.claude, ANTHROPIC_BASE_URL: api.url, ANTHROPIC_CONFIG_DIR: path.join(datos.base, 'nada'), ...extra })
  return async () => {
    const app = await _electron.launch({ ...(exe ? { executablePath: exe, args: [] } : { args: ['.'] }), env, timeout: 30000, colorScheme: null })
    const v = await app.firstWindow()
    v.on('pageerror', (e) => errores.push(e.stack ?? e.message))
    v.on('console', (m) => m.type() === 'error' && errores.push(m.text()))
    v.setDefaultTimeout(8000)
    await v.getByText('¿Qué querés que haga Claude?').waitFor()
    await app.evaluate(({ dialog }, dir) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dir] }) }, datos.proyecto)
    return [app, v]
  }
}
export const foto = (v, n) => v.screenshot({ path: `capturas/${n}.png` })
export async function paso(nombre, f) {
  const t = Date.now()
  await f()
  console.log('ok  ', nombre, `${Date.now() - t} ms`)
}
