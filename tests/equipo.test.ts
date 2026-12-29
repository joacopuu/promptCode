import { deflateRawSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import type { Borrador, PasoEquipo, Proyecto, Revision, Rol } from '../src/shared/tipos'
import { AMBITOS, detectarAmbito } from '../src/shared/ambitos'
import { comandosInexistentes, filtrar, rutasInexistentes } from '../src/shared/filtros'
import { MODELOS } from '../src/shared/modelos'
import { armarPedido, revisionParaChat, sistemaRedactor } from '../src/shared/pedido'
import { textoFinal, textosVacios } from '../src/shared/prompt'
import { verificacionSugerida } from '../src/shared/tareas'
import { extraerTexto } from '../src/main/documentos'
import { trabajar, type Encargo, type PedidoAgente } from '../src/main/equipo'

const proyecto: Proyecto = {
  carpeta: 'C:/p', nombre: 'turnos', tecnologias: ['React'], comprobaciones: ['npm run test'], comandos: ['test', 'dev'], otros: ['docs/guia.pdf'], tieneClaudeMd: false, recortado: false,
  archivos: ['src/a.ts', 'src/paginas/Turnos.tsx', 'package.json'].map((ruta) => ({ ruta, tamano: 1 }))
}
const borrador = (c: Partial<Borrador> = {}): Borrador => ({
  id: 'x', pedido: 'Quiero que los clientes cancelen turnos hasta 2 horas antes', notas: '', textos: textosVacios(), apagadas: [], archivos: [], chats: [], preguntas: [],
  opciones: { modelo: 'claude-opus-5-6', estilos: [], idioma: 'es', formato: 'titulos', mayusculas: false, destino: 'code', nuevos: 'libre' }, ...c
})
const BUENA = { ...textosVacios(), objetivo: 'Permitir que cada cliente cancele su turno.', verificacion: 'Ejecutá `npm run test` con un turno a 3 horas, que se cancela, y otro a 1 hora, que no.' }
const pasar = (c: Partial<typeof BUENA>, b = borrador()) => filtrar({ ...BUENA, ...c }, { borrador: b, proyecto, fuentes: `${b.pedido} contacto@turnos.com 45 minutos`, automaticas: ['Hacé el cambio más chico que resuelva el pedido por completo.'] })
const graves = (c: Partial<typeof BUENA>, b?: Borrador) => pasar(c, b).filter((o) => o.gravedad === 'grave').map((o) => o.problema)

describe('filtros', () => {
  it('no molesta a una consigna buena', () => {
    expect(pasar({ referencias: 'Seguí @src/paginas/Turnos.tsx y @docs/guia.pdf.', restricciones: 'No agregues librerías: el sitio se usa con datos móviles.', contexto: 'Los turnos duran 45 minutos. Escriben a contacto@turnos.com.' })).toEqual([])
  })
  it('detecta archivos, comandos, direcciones y números inventados', () => {
    expect(graves({ referencias: 'Mirá @src/inventado.ts' })[0]).toContain('src/inventado.ts')
    expect(graves({ verificacion: 'Ejecutá `npm run e2e` y comprobá que pasen todos los casos.' })[0]).toContain('npm run e2e')
    expect(graves({ contexto: 'La documentación está en https://inventada.com/api' })[0]).toContain('inventada.com')
    expect(pasar({ contexto: 'Hay 350 clientes por mes.' })[0].problema).toContain('350')
  })
  it('no confunde paquetes, carpetas, líneas ni usuarios con archivos', () => {
    expect(rutasInexistentes('Usá @supabase/supabase-js, @src/a.ts#L10-20, @src/paginas/ y avisale a @joaco. Mirá @.env.local', proyecto)).toEqual([])
    expect(rutasInexistentes('Mirá @src/b.ts.', proyecto)).toEqual(['src/b.ts'])
    expect(rutasInexistentes('Mirá @src/b.ts.', { ...proyecto, recortado: true })).toEqual([])
  })
  it('acepta los comandos propios del gestor', () => {
    expect(comandosInexistentes('npm install, npm run dev, npm test y yarn add x. Después npm run lint.', proyecto)).toEqual(['npm run lint'])
    expect(comandosInexistentes('npm run lint', null)).toEqual([])
  })
  it('marca reglas sin motivo, relleno, huecos, repeticiones e idioma equivocado', () => {
    const p = (c: Partial<typeof BUENA>) => pasar(c).map((o) => o.problema).join(' ')
    expect(p({ restricciones: 'No toques la página de perfil' })).toContain('no dice por qué')
    expect(p({ enfoque: 'Pensá paso a paso.' })).toContain('no agrega información')
    expect(p({ contexto: 'La marca es [nombre de la barbería].' })).toContain('sin completar')
    expect(p({ enfoque: 'Hacé el cambio más chico que resuelva el pedido por completo.' })).toContain('ya agrega')
    expect(p({ contexto: 'The customers book from the phone and they should be able to cancel when they want with the app that we have for this and nothing else.' })).toContain('español')
  })
  it('en un chat no se pueden mencionar archivos con @', () => {
    expect(graves({ referencias: 'Mirá @src/a.ts' }, borrador({ opciones: { ...borrador().opciones, destino: 'chat' } }))[0]).toContain('chat')
  })
})

describe('cualquier proyecto', () => {
  it.each([
    ['quiero que el enemigo persiga al jugador en mi juego', 'juego'], ['necesito la monografía para la facultad', 'estudio'], ['analizá las ventas del csv y hacé un gráfico', 'datos'],
    ['leer un sensor con arduino', 'hardware'], ['escribir un cuento corto', 'contenido'], ['armá un chatbot que use rag', 'ia'], ['un script que haga scraping todos los días', 'automatizacion'], ['hola', undefined]
  ])('%s', (pedido, id) => expect(detectarAmbito(pedido, null)?.id).toBe(id))
  it('la carpeta ayuda cuando el pedido no alcanza', () => {
    expect(detectarAmbito('arreglá esto', { ...proyecto, tecnologias: ['Godot'] })?.id).toBe('juego')
  })
  it('un trabajo de estudio no se verifica con tests', () => {
    expect(verificacionSugerida(proyecto, 'es', 'agregar la bibliografía a mi monografía de la facultad')).not.toMatch(/test/)
  })
  it('todos los ámbitos están completos en los dos idiomas', () => {
    for (const a of AMBITOS) expect([a.cubrir.length > 60, a.verificar.es.length > 60, a.verificar.en.length > 60], a.id).toEqual([true, true, true])
  })
  it('para un chat no usa @ ni instrucciones de carpeta', () => {
    const b = borrador({ archivos: ['src/a.ts'], textos: BUENA, opciones: { ...borrador().opciones, destino: 'chat', modelo: 'claude-haiku-5-5', estilos: [{ id: 'intrepido', intensidad: 3 }, { id: 'profesor', intensidad: 1 }] } })
    const t = textoFinal(b)
    expect(t).toContain('Te adjunto a.ts')
    expect(t).toContain('Estoy aprendiendo')
    expect(t).not.toMatch(/@src|rama aparte|comprobación real/)
    expect(sistemaRedactor('chat')).toContain('no va a Claude Code')
  })
  it('suma investigación, experiencia y ámbito al pedido', () => {
    const p = armarPedido(borrador(), proyecto, '', MODELOS, [], { investigacion: { resumen: 'R', hechos: [{ dato: 'D', fuente: 'src/a.ts' }], archivos: ['src/a.ts'], riesgos: [] }, experiencia: 'Funcionó.' })
    for (const x of ['- D (src/a.ts)', '<experiencia>', '<ambito nombre="sitio o app web">']) expect(p).toContain(x)
    expect(revisionParaChat(borrador({ textos: BUENA }), p, 'PROMPT')).toMatch(/<prompt>\nPROMPT[\s\S]*<preguntas><\/preguntas>/)
  })
})

/** ZIP mínimo, suficiente para probar el lector. */
function zip(archivos: Record<string, string>): Buffer {
  const locales: Buffer[] = [], indice: Buffer[] = []
  let desde = 0
  for (const [nombre, texto] of Object.entries(archivos)) {
    const datos = deflateRawSync(Buffer.from(texto)), n = Buffer.from(nombre)
    const l = Buffer.alloc(30), c = Buffer.alloc(46)
    l.writeUInt32LE(0x04034b50), l.writeUInt16LE(n.length, 26)
    c.writeUInt32LE(0x02014b50), c.writeUInt16LE(8, 10), c.writeUInt32LE(datos.length, 20), c.writeUInt16LE(n.length, 28), c.writeUInt32LE(desde, 42)
    locales.push(l, n, datos), indice.push(c, n)
    desde += 30 + n.length + datos.length
  }
  const fin = Buffer.alloc(22)
  fin.writeUInt32LE(0x06054b50), fin.writeUInt16LE(Object.keys(archivos).length, 10), fin.writeUInt32LE(desde, 16)
  return Buffer.concat([...locales, ...indice, fin])
}
describe('documentos', () => {
  it('lee Word, Excel, PowerPoint y LibreOffice', () => {
    expect(extraerTexto('a.docx', zip({ 'word/document.xml': '<w:p><w:t>Hola &amp; chau</w:t></w:p><w:p><w:t>Dos &#241;</w:t></w:p>' }))).toBe('Hola & chau\nDos ñ')
    expect(extraerTexto('a.xlsx', zip({ 'xl/sharedStrings.xml': '<si><t>Largo</t></si>', 'xl/worksheets/sheet1.xml': '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1"/><c r="C1"><v>12.5</v></c></row>' }))).toBe('Hoja 1\nLargo\t\t12.5')
    expect(extraerTexto('a.pptx', zip({ 'ppt/slides/slide10.xml': '<a:t>Diez</a:t>', 'ppt/slides/slide2.xml': '<a:t>Dos</a:t>' }))).toBe('Diapositiva 1\nDos\n\nDiapositiva 2\nDiez')
    expect(extraerTexto('a.odt', zip({ 'content.xml': '<text:p>Uno</text:p><text:p>Dos</text:p>' }))).toBe('Uno\nDos')
  })
  it('rechaza archivos dañados y los que se inflan', () => {
    expect(() => extraerTexto('a.docx', Buffer.from('no es un zip, es texto común y corriente'))).toThrow('dañado')
    expect(() => extraerTexto('a.docx', zip({ 'word/document.xml': 'a'.repeat(31_000_000) }))).toThrow('demasiado grande')
  })
})

type Objetada = { gravedad: 'grave' | 'media' | 'leve'; seccion: string; problema: string; propuesta: string }
const obj = (gravedad: Objetada['gravedad'], problema: string): Objetada => ({ gravedad, seccion: 'contexto', problema, propuesta: 'P' })
const consigna = (contexto: string) => ({ ...BUENA, contexto, preguntas: [] as string[] })

/** Un equipo de mentira: cada rol contesta lo que diga el guion. */
async function ensayar(guion: Partial<Record<Rol, ((n: number, p: PedidoAgente<never>) => unknown)>>, cambios: Partial<Encargo> = {}, senales: { conformarse?: AbortController; cancelar?: AbortController } = {}) {
  const veces = new Map<Rol, number>()
  const pedidos: { rol: Rol; mensaje: string; sistema: string; modelo: string }[] = []
  let vivos = 0, juntos = 0, avisados: PasoEquipo[] = []
  const [opus, sonnet, , haiku] = MODELOS
  const t = await trabajar({
    tipo: 'nueva', borrador: borrador(), instruccion: '', proyecto, material: '', experiencia: '', modelos: MODELOS, propios: [], nivel: 'completa' as Revision, explorar: true, previa: null, herramientas: [],
    quien: { explorador: sonnet, redactor: opus, lectura: haiku, contraste: sonnet }, esfuerzo: 'medium', deAUno: false, ...cambios
  }, {
    cancelar: (senales.cancelar ?? new AbortController()).signal, conformarse: (senales.conformarse ?? new AbortController()).signal, avisar: (p) => (avisados = p), escribiendo: () => {},
    pedir: async (p) => {
      const n = (veces.get(p.rol) ?? 0) + 1
      veces.set(p.rol, n)
      pedidos.push({ rol: p.rol, mensaje: p.mensaje, sistema: p.sistema, modelo: p.modelo.id })
      juntos = Math.max(juntos, ++vivos)
      await new Promise((r) => setTimeout(r, 5))
      vivos--
      p.senal.throwIfAborted()
      const base = { explorador: { resumen: 'R', hechos: [], archivos: [], riesgos: [] }, redactor: consigna('uno'), alternativa: consigna('corta'), lectura: { entendio: 'E', objeciones: [] }, contraste: { entendio: 'C', objeciones: [] }, editor: { ...consigna(`editada ${n}`), decisiones: [] }, filtros: {} }[p.rol]
      return { dato: (guion[p.rol]?.(n, p as never) ?? base) as never, costo: 0.01 }
    }
  })
  return { ...t, roles: pedidos.map((p) => p.rol), pedidos, juntos, avisados }
}

describe('equipo de agentes', () => {
  it('explora, escribe y pide dos opiniones a la vez, sin que se vean entre sí', async () => {
    const r = await ensayar({ explorador: () => ({ resumen: 'R', hechos: [{ dato: 'Sirve', fuente: 'src/a.ts' }, { dato: 'Falso', fuente: 'src/nada.ts' }, { dato: 'De un chat', fuente: 'chat del 3 de mayo' }], archivos: ['src/A.ts', 'nada.ts'], riesgos: [] }) })
    expect(r.roles).toEqual(['explorador', 'redactor', 'lectura', 'contraste'])
    expect(r.juntos).toBe(2)
    expect(r.informe).toMatchObject({ estado: 'aprobada', entendio: 'E', archivos: ['src/a.ts'] })
    expect(r.informe.hechos.map((h) => h.dato)).toEqual(['Sirve', 'De un chat'])
    const [, redactor, lectura, contraste] = r.pedidos
    expect(redactor.mensaje).toContain('Sirve')
    // La segunda opinión solo ve el texto final, con el modelo que lo va a recibir.
    expect(lectura.mensaje).not.toContain('<pedido>')
    expect(lectura.modelo).toBe('claude-haiku-5-5')
    expect(contraste.mensaje).toContain('<pedido>')
    expect(r.costo).toBeCloseTo(0.04)
  })
  it('corrige lo objetado, anota cada decisión y vuelve a preguntar si era grave', async () => {
    const r = await ensayar({
      lectura: (n) => (n === 1 ? { entendio: 'Mal', objeciones: [obj('grave', 'Falta quién cancela')] } : undefined),
      contraste: (n) => (n === 1 ? { entendio: '', objeciones: [obj('media', 'Pide relleno')] } : undefined),
      editor: () => ({ ...consigna('editada'), decisiones: [{ numero: 1, aplicada: true, motivo: 'Era ambiguo' }, { numero: 2, aplicada: false, motivo: 'No suma' }] })
    }, { explorar: false })
    expect(r.roles).toEqual(['redactor', 'lectura', 'contraste', 'editor', 'lectura', 'contraste'])
    expect(r.informe.estado).toBe('corregida')
    expect(r.informe.objeciones.map((o) => [o.decision, o.motivo])).toEqual([['aplicada', 'Era ambiguo'], ['rechazada', 'No suma']])
    expect(r.respuesta.textos.contexto).toBe('editada')
    expect(r.pedidos[3].mensaje).toContain('1. [segunda opinión, grave, contexto] Falta quién cancela')
    expect(r.pedidos[5].mensaje).toContain('Se descartó porque: No suma')
    expect(r.informe.entendioAntes).toBe(false)
  })
  it('una objeción leve no dispara correcciones', async () => {
    const r = await ensayar({ lectura: () => ({ entendio: 'E', objeciones: [obj('leve', 'Detalle')] }) }, { explorar: false })
    expect(r.roles).toEqual(['redactor', 'lectura', 'contraste'])
    expect(r.informe.estado).toBe('aprobada')
  })
  it('no acepta una corrección que inventa archivos', async () => {
    const r = await ensayar({ contraste: () => ({ entendio: '', objeciones: [obj('media', 'X')] }), editor: () => ({ ...consigna('Mirá @src/inventado.ts'), decisiones: [] }) }, { explorar: false })
    expect(r.respuesta.textos.contexto).toBe('uno')
    expect(r.informe).toMatchObject({ estado: 'dudas', aviso: expect.stringContaining('empeoraba') })
  })
  it('los filtros obligan a corregir aunque los agentes aprueben', async () => {
    const r = await ensayar({ redactor: () => ({ ...consigna('Mirá @src/inventado.ts') }) }, { explorar: false })
    expect(r.roles).toContain('editor')
    expect(r.respuesta.textos.contexto).toBe('editada 1')
    expect(r.informe.estado).toBe('corregida')
  })
  it('no vuelve a discutir un filtro que el editor ya descartó', async () => {
    const r = await ensayar({ redactor: () => consigna('Hay 350 clientes.'), lectura: (n) => (n === 1 ? { entendio: 'E', objeciones: [obj('grave', 'G')] } : undefined), editor: () => ({ ...consigna('Hay 350 clientes.'), decisiones: [{ numero: 1, aplicada: false, motivo: 'Lo dijo la persona' }, { numero: 2, aplicada: true, motivo: 'Sí' }] }) }, { explorar: false })
    expect(r.roles.filter((x) => x === 'editor')).toHaveLength(1)
    expect(r.informe.estado).toBe('corregida')
  })
  it('la revisión rápida solo llama al editor si los filtros marcan algo', async () => {
    expect((await ensayar({}, { nivel: 'rapida' })).roles).toEqual(['redactor'])
    expect((await ensayar({ redactor: () => consigna('Mirá @src/no.ts') }, { nivel: 'rapida' })).roles).toEqual(['redactor', 'editor'])
  })
  it('la máxima escribe dos versiones, las une y no pasa de tres rondas', async () => {
    const r = await ensayar({ lectura: () => ({ entendio: 'E', objeciones: [obj('media', 'Siempre algo')] }) }, { nivel: 'maxima', explorar: false })
    expect(r.roles.filter((x) => x === 'alternativa')).toHaveLength(1)
    expect(r.roles.filter((x) => x === 'lectura')).toHaveLength(3)
    expect(r.roles.filter((x) => x === 'editor')).toHaveLength(4)
  })
  it('si falla una opinión sigue con la otra, y si fallan las dos entrega lo escrito', async () => {
    const falla = () => { throw new Error('Llegaste al límite') }
    const una = await ensayar({ lectura: falla }, { explorar: false })
    expect(una.informe).toMatchObject({ estado: 'aprobada', aviso: expect.stringContaining('una sola') })
    const dos = await ensayar({ lectura: falla, contraste: falla, explorador: falla })
    expect(dos.informe).toMatchObject({ estado: 'cortada', aviso: expect.stringContaining('Llegaste al límite') })
    expect(dos.respuesta.textos.objetivo).toBe(BUENA.objetivo)
  })
  it('si no se puede escribir, informa el error', async () => {
    await expect(ensayar({ redactor: () => { throw new Error('Sin saldo') } }, { explorar: false })).rejects.toThrow('Sin saldo')
  })
  it('se puede cortar la revisión y quedarse con lo escrito, o cancelar todo', async () => {
    const conformarse = new AbortController()
    const r = await ensayar({ lectura: () => void conformarse.abort() }, { explorar: false }, { conformarse })
    expect(r.informe).toMatchObject({ estado: 'cortada', aviso: expect.stringContaining('cortaste') })
    expect(r.respuesta.textos.contexto).toBe('uno')
    const cancelar = new AbortController()
    await expect(ensayar({ lectura: () => void cancelar.abort() }, { explorar: false }, { cancelar })).rejects.toThrow()
  })
  it('de a uno cuando hay poca memoria', async () => {
    expect((await ensayar({}, { deAUno: true, nivel: 'maxima' })).juntos).toBe(1)
  })
  it('revisar lo escrito a mano no vuelve a escribir, y reusa la exploración', async () => {
    const r = await ensayar({}, { tipo: 'revision', nivel: 'rapida', borrador: borrador({ textos: BUENA }), previa: { resumen: 'Ya vista', hechos: [], archivos: [], riesgos: [] } })
    expect(r.roles).toEqual(['lectura', 'contraste'])
    expect(r.pedidos[1].mensaje).toContain('Ya vista')
  })
  it('un ajuste respeta lo que pidió la persona en toda la revisión', async () => {
    const r = await ensayar({}, { tipo: 'ajuste', instruccion: 'más corta', borrador: borrador({ textos: BUENA }) })
    expect(r.roles).toEqual(['redactor', 'lectura', 'contraste'])
    expect(r.pedidos[2].mensaje).toContain('<cambio_que_pidio_despues>\nmás corta')
  })
})
