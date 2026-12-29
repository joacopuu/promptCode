import type { PermisosEjecucion } from '../../shared/tipos'

export const PERMISOS: Record<PermisosEjecucion, { nombre: string; detalle: string }> = {
  preguntar: { nombre: 'Preguntar', detalle: 'Claude te pide permiso antes de editar archivos o ejecutar comandos.' },
  ediciones: { nombre: 'Aceptar ediciones', detalle: 'Edita los archivos del proyecto sin preguntar. Para ejecutar comandos, te consulta.' },
  planificar: { nombre: 'Solo planificar', detalle: 'Investiga y te presenta un plan. No cambia nada hasta que lo apruebes.' },
  automatico: { nombre: 'Automático', detalle: 'Trabaja solo. Claude Code frena las acciones que considera riesgosas.' }
}
