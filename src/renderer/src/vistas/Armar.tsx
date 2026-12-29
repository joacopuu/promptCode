import { usar } from '../estado'
import { Fuentes } from './Fuentes'
import { Hoja } from './Hoja'
import { Taller } from './Taller'

export function Armar() {
  const abiertas = usar((e) => e.fuentes)
  return (
    <div className={`armar${abiertas ? ' con-fuentes' : ''}`}>
      <Fuentes />
      <Taller />
      <Hoja />
    </div>
  )
}
