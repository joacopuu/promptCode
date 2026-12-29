# Decisiones y resultados

Versión 2.0.0, 29 de diciembre de 2026.

## Resultado

La app arma, ajusta, ejecuta y guarda consignas, con un asistente que conoce el proyecto y los chats. Pasa todas las pruebas, también desde el programa empaquetado.

**Lo que falta comprobar:** las respuestas de Claude en las pruebas son simuladas. La conexión se probó con el programa Claude Code real, pero no había ninguna cuenta conectada. Falta evaluar con uso real qué tan buenos son los prompts.

| Prueba | Resultado |
|---|---|
| Núcleo | 45 de 45 |
| Recorrido completo de la app | 22 de 22 |
| Claude Code real con respuestas simuladas | 8 de 8 |
| Datos difíciles y rendimiento | 3 de 3 |

## Rendimiento

Medido con un proyecto de 5.400 archivos y 80 chats, en una PC de 12 hilos y 16 GB.

| Medida | Normal | Modo liviano |
|---|---|---|
| Abrir la app | 0,65 s | 0,75 s |
| Abrir el proyecto | 0,3 s | 2,4 s |
| Respuesta a cada tecla | 4 ms | 4 ms |
| Lo mismo, con el procesador 6 veces más lento | 24 ms | 19 ms |
| Memoria al abrir | 228 MB | 137 MB |
| Memoria en reposo, después de usarla | 278 MB | 221 MB |

El modo liviano se activa solo con menos de 5 GB de memoria o hasta 2 núcleos. Su ventaja está en la memoria y en procesadores lentos: abrir proyectos grandes tarda más.

**Qué se hizo:** el código que se carga al abrir bajó de 2.775 a 192 kB en el proceso principal, y de 639 a 306 kB en la ventana. Las librerías de Claude se cargan recién al usarlas. Los chats se leen en un hilo aparte, que se apaga a los 30 segundos sin uso.

## Decisiones

### Conexión con Claude
- **Dos caminos: tu cuenta de Claude Code o una clave de API.** La cuenta va primero porque aprovecha el plan que ya pagás. El ingreso lo hace Claude Code en el navegador, y la app nunca ve la contraseña.
- **Es para uso personal.** Anthropic pide que las apps para otras personas usen claves de API, y no permite ofrecer el ingreso de Claude.ai en productos de terceros. Antes de distribuirla hay que revisar [sus condiciones](https://code.claude.com/docs/en/legal-and-compliance).
- **Opus 5.6 arma y Haiku 5.5 conversa.** Los dos se cambian en Ajustes. Opus 5.6 requiere que Anthropic conserve los datos por 30 días.

### Prompts
- **La verificación es obligatoria** y cambia según el tipo de trabajo. Es lo que más mejora el resultado según la guía de Claude Code.
- **Los estilos agregan instrucciones, no adjetivos.**
- **Las MAYÚSCULAS quedaron apagadas.** La guía oficial dice que los modelos actuales exageran lo que va con énfasis. La opción sigue disponible.
- **La adaptación por modelo es corta,** porque Claude Code ya trae la suya.

### Seguridad
- **Ejecutar pide permiso por defecto.** El modo automático existe, pero hay que elegirlo.
- **No existe un modo sin ningún control.** Un error ahí podría borrar trabajo.
- **"Ejecutar al armar" viene apagado,** y se frena si quedan preguntas, avisos o la carpeta es nueva.
- **Las carpetas nuevas piden confirmación,** porque Claude Code también usa la configuración que traigan.
- **La ventana no puede tocar el disco.** Todo pasa por una lista cerrada de pedidos.

### Datos
- **Markdown en el proyecto y copia comprimida en la app.** Se puede elegir que no cree carpetas.
- **Los chats se leen con las funciones oficiales,** porque el formato de los archivos cambia entre versiones.
- **La actividad queda en la computadora** y no incluye el texto de los pedidos.

### Obsidian
- **Conectado, pero opcional.** La app copia consignas y notas a una bóveda. Si Obsidian no está, funciona igual.

### Diseño
- **Las guías se usaron con criterio.** Una base de datos de estilos sugería Inter con verde azulado, el aspecto típico de estas herramientas. Se conservó la idea de la hoja con resaltadores.
- **Se descartó animar la navegación,** porque se usa todo el tiempo.
- **Los gestos táctiles quedaron afuera:** es una app de escritorio.
- **La página de `sitio/` no está publicada,** porque el repositorio va a ser privado.

## Problemas encontrados y corregidos

La revisión de código encontró 18 problemas y las pruebas, varios más. Los más importantes:

- Una lectura fallida podía borrar el historial, los ajustes o las notas.
- Al cerrar justo después de escribir se perdía lo último.
- Dos permisos simultáneos dejaban la tarea colgada.
- Una respuesta podía aplicarse a otra consigna.
- El asistente enviaba las notas sin tapar claves.
- Detener una tarea tardaba 7 segundos. Ahora es casi instantáneo.
- Código común se confundía con claves expuestas.

## Limitaciones

- El instalador no está firmado, así que Windows avisa al abrirlo. Un certificado se compra aparte.
- Los chats de Claude Code que corren en la nube no aparecen hasta traerlos con `claude --teleport`.
- Google Drive y OneDrive funcionan como carpetas sincronizadas, sin conexión directa.
- La app no se actualiza sola.
