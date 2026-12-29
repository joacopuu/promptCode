const PATRONES: RegExp[] = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  /\bsk-[A-Za-z0-9_-]{20,}/g,
  /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}|\bgithub_pat_[A-Za-z0-9_]{30,}/g,
  /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g,
  /\bAIza[A-Za-z0-9_-]{30,}/g,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/g,
  /\b(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{16,}/g,
  /\b(?:APP_USR|TEST)-[A-Za-z0-9-]{30,}/g,
  /\bsb_secret_[A-Za-z0-9_-]{16,}/g,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}/g
]
/** usuario:clave@ dentro de una dirección */
const EN_URL = /(\b[a-z][a-z0-9+.-]*:\/\/[^\s:/@]+:)([^\s@/]{3,})(?=@)/gi
/** CLAVE = "valor" */
const ASIGNADO =
  /((?:password|passwd|contraseña|secret|token|api[_-]?key|access[_-]?key|private[_-]?key|clave)[A-Za-z0-9_]*["']?\s*[:=]\s*["'`]?)([^\s"'`,;(){}<>]{8,})/gi

export const TAPADO = '[dato oculto]'

export function ocultarSecretos(texto: string): { texto: string; cantidad: number } {
  let cantidad = 0
  const tapar = (): string => (cantidad++, TAPADO)
  let salida = texto
  for (const patron of PATRONES) salida = salida.replace(patron, tapar)
  salida = salida.replace(EN_URL, (_t, antes: string) => antes + tapar())
  salida = salida.replace(ASIGNADO, (todo, antes: string, valor: string) => {
    // process.env.X, import.meta.env.X y similares nombran la clave, no la contienen.
    if (valor.startsWith('[dato') || /^(?:process|import|env|os|config|settings)\b[.[]/.test(valor) || valor.startsWith('$')) return todo
    return antes + tapar()
  })
  return { texto: salida, cantidad }
}
