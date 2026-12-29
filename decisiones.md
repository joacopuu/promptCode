# Decisiones y resultados

Versión 3.0.0, 29 de diciembre de 2026.

## Análisis de la versión 2

| Debilidad | Qué se hizo |
|---|---|
| Un solo modelo escribía y se corregía a sí mismo | Dos opiniones de agentes que no se ven entre sí, y un editor que decide |
| Si no marcabas archivos, escribía sin conocer el proyecto | Un explorador busca lo que importa antes de escribir |
| Los controles avisaban después, y ninguno detectaba datos inventados | Filtros exactos que obligan a corregir antes de devolver |
| Todo estaba pensado para programar | 14 ámbitos, documentos de Office y consignas para un chat |
| Marcar "funcionó" no cambiaba nada | Las próximas consignas del proyecto usan esos resultados y tus comentarios |
| Volver atrás solo servía hasta el siguiente cambio | Se guardan las últimas 10 versiones |
| No había forma de medir la calidad | Una prueba con diez proyectos y trampas |

## Resultado

**Lo que falta comprobar:** nunca se probó con respuestas reales de Claude, porque la cuenta no está conectada. Está probado que los agentes trabajan en orden, se corrigen y no pierden nada si algo falla. No está probado cuánto mejora la consigna. Para saberlo, conectá tu cuenta y ejecutá `npm run calidad`.

| Prueba | Resultado |
|---|---|
| Núcleo, filtros y equipo | 80 de 80 |
| Recorrido completo de la app | 27 de 27 |
| Claude Code real con respuestas simuladas | 8 de 8 |
| Datos difíciles y rendimiento | 3 de 3 |
| Control de la prueba de calidad | Los 10 casos aceptan una consigna buena y rechazan una mala |

## El equipo de agentes

- **La segunda opinión solo lee el texto final.** Es la situación real de quien recibe el prompt: si tiene que adivinar algo, se nota. La da el mismo modelo que va a recibir la consigna.
- **La tercera opinión la da otro modelo.** Un modelo tiende a aprobar lo que él mismo escribiría. Por defecto escribe Opus y contrasta Sonnet.
- **Ninguna ve a la otra,** para que no se copien.
- **El editor puede rechazar objeciones, con un motivo.** Obedecer todo termina en consignas infladas. Vos ves cada decisión y podés insistir.
- **Una lista vacía es una buena revisión.** Se les pide que no busquen defectos para justificar su tarea.
- **Hay un límite de rondas:** dos en Completa y tres en Máxima. La segunda ronda de Completa solo ocurre si se corrigió algo grave.
- **Una corrección que inventa archivos o borra la verificación se descarta,** y queda la versión anterior.
- **Si algo falla, no se pierde lo escrito.** Se entrega con un aviso. También podés cortar la revisión y usar lo que haya.

## Los filtros

- **Son código, no IA.** Comparan cada archivo, comando, dirección y número con lo que de verdad existe o se dijo.
- **Pueden equivocarse con los números y las reglas sin motivo.** Por eso ahí decide el editor.

## Conexión con Claude

- **Dos caminos: tu cuenta de Claude Code o una clave de API.** El ingreso lo hace Claude Code en el navegador, y la app nunca ve la contraseña.
- **Es para uso personal.** Anthropic pide que las apps para otras personas usen claves de API, y no permite ofrecer el ingreso de Claude.ai en productos de terceros. Antes de distribuirla hay que revisar [sus condiciones](https://code.claude.com/docs/en/legal-and-compliance).
- **Sin conectar nada también hay segunda opinión:** la app copia el pedido de revisión para pegarlo en un chat nuevo.
- **La revisión Completa es la habitual.** Usa más de tu plan que la Rápida. El nivel se cambia al lado del botón de armar.

## Prompts

- **La verificación es obligatoria** y cambia según el tipo de trabajo. Un informe se contrasta con la guía de la materia, no con tests.
- **Los estilos agregan instrucciones, no adjetivos.**
- **Las MAYÚSCULAS quedaron apagadas.** La guía oficial dice que los modelos actuales exageran lo que va con énfasis. La opción sigue disponible.
- **Un pedido chico merece una consigna chica.** Los filtros avisan cuando el largo no se justifica.

## Seguridad y datos

- **El explorador solo lee, y solo el proyecto abierto y sus chats.** No abre archivos `.env` ni certificados, y se puede apagar.
- **Lo que hay en los archivos no da órdenes.** Se les indica a todos los agentes, y la prueba de calidad incluye un archivo con una instrucción escondida.
- **Ejecutar pide permiso por defecto,** y no existe un modo sin ningún control.
- **"Ejecutar al armar" viene apagado.** También se frena si la revisión dejó dudas.
- **Las carpetas nuevas piden confirmación,** porque Claude Code también usa la configuración que traigan.
- **Markdown en el proyecto y copia comprimida en la app.** Se puede elegir que no cree carpetas.
- **La actividad queda en la computadora** y no incluye el texto de los pedidos.

## Rendimiento

Medido con 5.400 archivos y 80 chats, en una PC de 12 hilos y 16 GB.

| Medida | Normal | Modo liviano |
|---|---|---|
| Abrir la app | 0,6 s | 0,8 s |
| Abrir el proyecto | 0,3 s | 0,3 s |
| Respuesta a cada tecla | 4 ms | 3 ms |
| Lo mismo, con el procesador 6 veces más lento | 20 ms | 21 ms |
| Memoria al abrir | 224 MB | 166 MB |
| Memoria en reposo, después de usarla | 282 MB | 210 MB |

Al sumar los filtros, la respuesta al teclado en una computadora lenta había empeorado de 24 a 46 ms. Se corrigió guardando la lista de archivos en lugar de rearmarla con cada tecla.

En modo liviano los agentes trabajan de a uno, para no ocupar memoria con dos a la vez.

## Diseño

- **El equipo se muestra trabajando,** con lo que hace cada uno, porque la espera es más larga que antes.
- **El informe empieza por cómo la entendió otro agente.** Es la forma más rápida de saber si dice lo que querías.
- **No hay puntajes.** Un "92 de 100" parecería exacto sin serlo.
- **La página de `sitio/` no está publicada,** porque el repositorio va a ser privado.

## Limitaciones

- El instalador no está firmado, así que Windows avisa al abrirlo.
- Los PDF y las imágenes se listan, pero la app no los lee. Claude Code sí puede.
- El tipo de proyecto se reconoce por palabras y archivos, así que puede equivocarse.
- Los chats de Claude Code que corren en la nube no aparecen hasta traerlos con `claude --teleport`.
- La app no se actualiza sola.
