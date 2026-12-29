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
const NOMBRE = String.raw`(?:password|passwd|contraseña|secret|token|api[_-]?key|access[_-]?key|private[_-]?key|clave)`
/** clave = "valor": en código, un valor real va entre comillas. */
const ENTRE_COMILLAS = new RegExp(String.raw`(${NOMBRE}[A-Za-z0-9_]*["']?\s*(?::\s*string\s*)?[:=]\s*)(["'\`])([^\s"'\`]{8,})\2`, 'gi')
/** CLAVE=valor, como en los archivos .env y en las terminales. */
const DE_ENTORNO = new RegExp(String.raw`(^|\s)((?:export\s+|set\s+|\$env:)?[A-Za-z0-9_]*${NOMBRE}[A-Za-z0-9_]*\s?=\s?)([^\s"'\`,;(){}<>]{8,})(?=\s|$)`, 'gim')
/** "la contraseña es hunter2hunter": alguien contando una clave en un chat o una nota. */
const CONTADA = /(\b(?:contraseña|password|clave)(?: \w+){0,2}(?: es|:)\s+)([^\s"'`,;(){}<>]{6,})/gi

const tieneMezcla = (v: string): boolean => /\d/.test(v) && /[a-z]/i.test(v)
/** Direcciones, rutas y nombres compuestos hablan de una clave, pero no la contienen. */
const esReferencia = (v: string): boolean => /^(?:https?:|\/|\.{1,2}\/|\$|%|\{|<)/i.test(v) || (!/\d/.test(v) && /^[a-z]+(?:[._:/-][a-z]+)+$/i.test(v))

export const TAPADO = '[dato oculto]'

export function ocultarSecretos(texto: string): { texto: string; cantidad: number } {
  let cantidad = 0
  const tapar = (): string => (cantidad++, TAPADO)
  let salida = texto
  for (const patron of PATRONES) salida = salida.replace(patron, tapar)
  salida = salida.replace(EN_URL, (_t, antes: string) => antes + tapar())
  salida = salida.replace(ENTRE_COMILLAS, (todo, antes: string, comilla: string, valor: string) =>
    valor.startsWith('[dato') || esReferencia(valor) ? todo : `${antes}${comilla}${tapar()}${comilla}`
  )
  salida = salida.replace(DE_ENTORNO, (todo, borde: string, antes: string, valor: string) =>
    // Sin comillas puede ser una variable del código: solo cuenta si mezcla letras y números y no accede a nada.
    valor.startsWith('[dato') || esReferencia(valor) || !tieneMezcla(valor) || /^[A-Za-z_$][\w$]*[.[]/.test(valor) ? todo : borde + antes + tapar()
  )
  salida = salida.replace(CONTADA, (todo, antes: string, valor: string) => (tieneMezcla(valor) && !esReferencia(valor) && !valor.startsWith('[dato') ? antes + tapar() : todo))
  return { texto: salida, cantidad }
}
