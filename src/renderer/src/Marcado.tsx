import { lexer, type Token, type Tokens } from 'marked'
import { memo, type ReactNode } from 'react'

/**
 * Muestra texto con formato sin convertirlo nunca en HTML: cada parte se dibuja como elemento de React.
 * Así, nada de lo que escriba Claude o contenga un archivo puede ejecutarse.
 */
function enLinea(partes: Token[] | undefined): ReactNode {
  return partes?.map((t, i) => {
    switch (t.type) {
      case 'strong': return <strong key={i}>{enLinea(t.tokens)}</strong>
      case 'em': return <em key={i}>{enLinea(t.tokens)}</em>
      case 'del': return <del key={i}>{enLinea(t.tokens)}</del>
      case 'codespan': return <code key={i}>{t.text}</code>
      case 'br': return <br key={i} />
      case 'link': return <span key={i} title={t.href}>{enLinea(t.tokens)}</span>
      case 'image': return <span key={i}>{t.text}</span>
      case 'text': return <span key={i}>{'tokens' in t && t.tokens ? enLinea(t.tokens) : entidades(t.text)}</span>
      default: return <span key={i}>{entidades(t.raw)}</span>
    }
  })
}
const ENTIDADES: Record<string, string> = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&amp;': '&' }
const entidades = (t: string): string => t.replace(/&(?:lt|gt|quot|#39|amp);/g, (e) => ENTIDADES[e])

function bloque(t: Token, i: number): ReactNode {
  switch (t.type) {
    case 'space': return null
    case 'heading': return <h4 key={i}>{enLinea(t.tokens)}</h4>
    case 'paragraph': return <p key={i}>{enLinea(t.tokens)}</p>
    case 'code': return <pre key={i}>{t.text}</pre>
    case 'blockquote': return <blockquote key={i}>{(t as Tokens.Blockquote).tokens.map(bloque)}</blockquote>
    case 'hr': return <hr key={i} />
    case 'list': {
      const l = t as Tokens.List
      const filas = l.items.map((x, j) => <li key={j}>{x.tokens.map(bloque)}</li>)
      return l.ordered ? <ol key={i} start={Number(l.start) || 1}>{filas}</ol> : <ul key={i}>{filas}</ul>
    }
    case 'table': {
      const tabla = t as Tokens.Table
      return (
        <div key={i} className="con-tabla"><table>
          <thead><tr>{tabla.header.map((c, j) => <th key={j}>{enLinea(c.tokens)}</th>)}</tr></thead>
          <tbody>{tabla.rows.map((f, j) => <tr key={j}>{f.map((c, k) => <td key={k}>{enLinea(c.tokens)}</td>)}</tr>)}</tbody>
        </table></div>
      )
    }
    case 'text': return <span key={i}>{'tokens' in t && t.tokens ? enLinea(t.tokens) : entidades(t.text)}</span>
    default: return <p key={i}>{t.raw}</p>
  }
}

export const Marcado = memo(function Marcado({ texto }: { texto: string }) {
  return <div className="marcado">{lexer(texto).map(bloque)}</div>
})
