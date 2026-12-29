import { inflateRawSync } from 'node:zlib'

/** Texto de documentos de Word, Excel, PowerPoint y LibreOffice, que por dentro son un ZIP con XML. Sin librerías ni macros. */
export const esDocumento = (ruta: string): boolean => /\.(?:docx|xlsx|pptx|odt|ods|odp)$/i.test(ruta)

/** Tope de lo que se descomprime por parte: un archivo armado con mala intención no puede llenar la memoria. */
const MAXIMO = 30_000_000

function partes(zip: Buffer, quiero: (nombre: string) => boolean): Map<string, string> {
  const salida = new Map<string, string>()
  // El índice del ZIP está al final. Se busca su marca de atrás para adelante.
  let fin = zip.length - 22
  while (fin >= 0 && zip.readUInt32LE(fin) !== 0x06054b50) fin--
  if (fin < 0) throw new Error('El documento está dañado o protegido con contraseña.')
  let p = zip.readUInt32LE(fin + 16)
  let libre = MAXIMO
  for (let n = zip.readUInt16LE(fin + 10); n > 0 && p + 46 <= zip.length && zip.readUInt32LE(p) === 0x02014b50; n--) {
    const metodo = zip.readUInt16LE(p + 10)
    const comprimido = zip.readUInt32LE(p + 20)
    const [largo, extra, comentario] = [zip.readUInt16LE(p + 28), zip.readUInt16LE(p + 30), zip.readUInt16LE(p + 32)]
    const nombre = zip.toString('utf8', p + 46, p + 46 + largo)
    const local = zip.readUInt32LE(p + 42)
    if (quiero(nombre) && libre > 0) {
      const inicio = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28)
      const datos = zip.subarray(inicio, inicio + comprimido)
      const contenido = metodo === 0 ? datos : metodo === 8 ? inflateRawSync(datos, { maxOutputLength: libre }) : null
      if (contenido) {
        libre -= contenido.length
        salida.set(nombre, contenido.toString('utf8'))
      }
    }
    p += 46 + largo + extra + comentario
  }
  return salida
}

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const legible = (xml: string): string =>
  xml
    .replace(/<[^>]*>/g, '')
    .replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (todo, dec: string, hex: string, nombre: string) => {
      const codigo = dec ? Number(dec) : hex ? parseInt(hex, 16) : 0
      return nombre ? (ENTIDADES[nombre] ?? todo) : codigo > 0 && codigo <= 0x10ffff ? String.fromCodePoint(codigo) : ''
    })
const renglones = (t: string): string => t.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
const enOrden = (m: Map<string, string>): [string, string][] => [...m].sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }))

export function extraerTexto(ruta: string, zip: Buffer): string {
  const tipo = ruta.toLowerCase().split('.').pop()
  try {
    if (tipo === 'docx') {
      const xml = partes(zip, (n) => n === 'word/document.xml').get('word/document.xml') ?? ''
      return renglones(legible(xml.replace(/<w:tab\/>|<\/w:tc>/g, '\t').replace(/<w:br[^>]*>|<\/w:p>|<\/w:tr>/g, '\n')))
    }
    if (tipo === 'pptx') {
      return enOrden(partes(zip, (n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)))
        .map(([, xml], i) => `Diapositiva ${i + 1}\n${renglones(legible(xml.replace(/<\/a:p>|<a:br\/>/g, '\n')))}`)
        .join('\n\n')
    }
    if (tipo === 'xlsx') {
      const p = partes(zip, (n) => n === 'xl/sharedStrings.xml' || /^xl\/worksheets\/sheet\d+\.xml$/.test(n))
      const textos = [...(p.get('xl/sharedStrings.xml') ?? '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => legible(m[1]))
      p.delete('xl/sharedStrings.xml')
      return enOrden(p)
        .map(([, xml], i) => {
          const filas = [...xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)].map(([, fila]) =>
            [...fila.matchAll(/<c([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)]
              .map(([, atributos, dentro = '']) => {
                const valor = legible(dentro.match(/<(?:v|t)[^>]*>([\s\S]*?)<\/(?:v|t)>/)?.[1] ?? '')
                return /t="s"/.test(atributos) ? (textos[Number(valor)] ?? '') : valor
              })
              .join('\t')
          )
          return `Hoja ${i + 1}\n${filas.join('\n')}`
        })
        .join('\n\n')
    }
    const xml = partes(zip, (n) => n === 'content.xml').get('content.xml') ?? ''
    return renglones(legible(xml.replace(/<\/table:table-cell>|<text:tab\/>/g, '\t').replace(/<\/text:p>|<\/text:h>|<\/table:table-row>|<text:line-break\/>/g, '\n')))
  } catch (e) {
    if (e instanceof RangeError) throw new Error(`${ruta} está dañado o es demasiado grande para leerlo.`)
    throw e
  }
}
