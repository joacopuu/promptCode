# Creador de prompts para Claude Code: investigación y recomendaciones

Es la investigación previa a la app. Lo que se terminó haciendo, y por qué, está en [decisiones.md](../decisiones.md).

29 de diciembre de 2026

## Conclusiones

1. **Tus tres reglas:** la ambición está respaldada por Anthropic, con un matiz. El objetivo al principio es buena práctica. Las MAYÚSCULAS ya no se recomiendan en los modelos actuales.
2. **Lo que más mejora un prompt** es decir lo que Claude no puede ver en el proyecto y darle una forma de comprobar si terminó bien.
3. **Obsidian:** no conviene como parte obligatoria de la app. Conviene guardar en Markdown compatible, para que puedas abrir la carpeta con Obsidian si querés.
4. **Claude Duet:** no es la herramienta para construir esto. Conviene Claude Code.
5. **Leer tus chats es viable.** Los archivos de los chats son pesados, pero el texto de la conversación es una parte mínima.

## 1. Tus tres reglas, contrastadas

| Tu regla | Veredicto | Qué dice la fuente | Cómo la usaría la app |
|---|---|---|---|
| MAYÚSCULAS para lo importante | Desaconsejada | La guía de Claude Code la incluye entre los consejos que ya no hacen falta: los modelos actuales siguen una línea escrita normalmente, y el énfasis hace que apliquen la regla de más [1] | Apagada por defecto y activable. En su lugar, la app agrega el **motivo** de cada regla importante |
| Título u oración con el objetivo | Buena práctica | Las guías piden ser claro y directo [2] y describir el resultado, no los pasos [3]. No exigen un título como tal | Sección obligatoria. Si hay mucho material pegado, el pedido va al final |
| Aclarar siempre que sea ambicioso | Respaldada, pero no "siempre" | "Be ambitious" es de las pocas frases que la guía dice que todavía ayudan, porque Claude tiende a construir lo mínimo [1] | Opción de estilo. Indica en qué ser ambicioso y se apaga para arreglos puntuales |

**Sobre las mayúsculas:** si una regla no puede fallar nunca, la guía recomienda un *hook* o un permiso denegado, porque ningún texto lo garantiza [1]. La app puede detectar esas reglas y sugerirlo.

**Sobre la ambición:** funciona mejor con detalle. "Sé ambicioso: estados vacíos y de error, guardado funcionando y navegación con teclado" rinde más que "sé ambicioso" a secas.

## 2. Qué hace bueno a un prompt de Claude Code

Ordenado por el peso que le doy según las fuentes:

1. **Dar un control verificable.** Tests, compilación o captura comparada con el diseño. Sin eso, Claude se detiene cuando el trabajo "parece" terminado [1].
2. **Decir lo que no está en el código.** Decisiones, preferencias, restricciones, síntomas. Lo que Claude encuentra solo, sobra [1].
3. **Describir el resultado y no los pasos** [3].
4. **Señalar una referencia:** un archivo, un patrón o una captura a imitar [3].
5. **Adjuntar el material original** con `@archivo`, el error o la imagen, en vez de describirlo [1].
6. **Poner una meta medible** cuando se pueda, por ejemplo "menos de 200 KB" [3].
7. **Explicar el porqué** de las reglas. Claude generaliza a partir del motivo [2].
8. **Decir qué hacer,** más que qué no hacer [2].
9. **Separar con etiquetas** (`<contexto>`, `<tarea>`) cuando se mezclan instrucciones y material [2].
10. **Con material largo** (más de 20.000 tokens), documentos arriba y pedido al final. Anthropic midió mejoras de hasta 30 % en la calidad de la respuesta [2].

**Lo que ya no hace falta** [1]: "pensá paso a paso", "sé exhaustivo", "no seas vago" y explicar la estructura de carpetas. La profundidad se regula con el nivel de esfuerzo (`/effort`) o con `ultrathink` para un solo mensaje.

**Más contexto no es mejor.** Un estudio con varios agentes y modelos encontró que los archivos de contexto del repositorio, en general, no mejoraron la tasa de éxito y subieron el costo más de 20 %. Sirvieron para indicar prácticas poco comunes, no para dar panoramas generales [4]. Por eso la app tiene que **leer mucho y escribir poco**.

## 3. Secciones del prompt

| Sección | Contenido | ¿Cuándo aparece? |
|---|---|---|
| Objetivo | Una oración con el resultado | Siempre |
| Contexto | Solo lo que Claude no puede deducir | Siempre |
| Referencias | Rutas `@archivo`, capturas, patrones | Si existen |
| Alcance | Qué incluye y qué queda afuera | Siempre |
| Restricciones | Regla más su motivo | Si existen |
| Enfoque | El estilo elegido | Según el estilo |
| Verificación | Qué ejecutar y qué cuenta como terminado | Siempre |
| Entrega | Qué evidencia o resumen querés | Opcional |

La app debería ocultar las secciones vacías y avisar cuando falte la verificación, que es la omisión más costosa.

### Ejemplo

```text
Agregá una página de configuración para que el usuario cambie idioma, tema y notificaciones.

Contexto: la mayoría entra desde el celular. Las preferencias tienen que sobrevivir
al cierre de sesión, porque hoy se pierden y es la queja más repetida.

Seguí el diseño de @src/pages/Perfil.tsx. No agregues librerías: estamos reduciendo el tamaño de la app.

Sé ambicioso dentro de esta página: estados de carga y error, guardado funcionando
y navegación con teclado. No modifiques otras páginas.

Escribí tests para el guardado, ejecutalos hasta que pasen y sacá una captura en tamaño
celular. Al terminar, mostrame la salida de los tests y la captura.
```

## 4. Estilos de abordaje

Un adjetivo solo aporta poco. Cada estilo tiene que agregar **instrucciones concretas**. Esta es mi propuesta, no una lista de Anthropic:

| Estilo | Descripción para el usuario | Qué agrega al prompt |
|---|---|---|
| Ambicioso | Entrega la versión completa, no la mínima | Lista de extras esperados y límite del alcance |
| Diseñador | Prioriza lo visual y la experiencia | Referencia visual, estados, celular, captura y comparación |
| Intrépido | Prueba una solución audaz | Permiso para replantear, en una rama aparte, explicando qué cambió |
| Quirúrgico | Toca lo mínimo posible | El cambio más chico que resuelva todo; el resto se sugiere |
| Arquitecto | Planifica antes de escribir | Plan con archivos afectados, sin editar hasta aprobarlo |
| Detective | Busca la causa real de un error | Reproducirlo con un test que falle y después corregir |
| Entrevistador | Te pregunta antes de empezar | Entrevista y especificación escrita en `SPEC.md` |
| Guardián | Cuida seguridad y estabilidad | Casos límite, compatibilidad y revisión independiente |
| Veloz | Un prototipo rápido | Alcance recortado y lista de lo que quedó pendiente |
| Profesor | Explica mientras trabaja | Motivo de cada decisión, para quien está aprendiendo |

Se podrían combinar, regular en intensidad, editar y crear propios. La app debe avisar ante choques, como Ambicioso con Quirúrgico.

## 5. Adaptación al modelo

La adaptación tiene que ser **liviana**. La guía de Opus 5.6 aclara que sus textos son para quienes llaman a la API y que no hace falta agregarlos a Claude Code [5]. Lo más útil es recomendar modelo y esfuerzo, y sumar una línea solo si corresponde.

| Modelo | Uso | Esfuerzo inicial | Ajuste posible |
|---|---|---|---|
| Opus 5.6 | La mayoría del desarrollo | `medium` | En trabajos visuales, pedir explícitamente más pulido: por defecto es sencillo [5] |
| Sonnet 5.6 | Tareas rutinarias, menor costo | `medium` | Limitar cambios no pedidos y pedir un informe completo [6] |
| Fable 5.2 | Lo más difícil y largo | `high` | Decir si puede reestructurar el código. Un "nunca" lo toma como absoluto [7] |
| Haiku 5.5 | Tareas simples | `medium` | Exigir una comprobación real antes de dar por terminado [8] |

Los modelos cambian seguido, así que estas reglas deberían vivir en un archivo editable y no dentro del código.

## 6. ¿Vale la pena Obsidian?

**Como dependencia, no. Como formato compatible, sí.**

Obsidian no es un sistema de almacenamiento especial: guarda notas como archivos Markdown en una carpeta común [9]. Claude lee esos archivos igual, con o sin Obsidian instalado. El ahorro viene de **organizar bien y leer solo lo necesario**, y eso lo puede hacer tu app.

| | Obsidian obligatorio | Markdown propio + buscador local |
|---|---|---|
| Instalación | Otra aplicación | Ninguna extra |
| Automatización | Su línea de comandos necesita la app abierta [10] | Directa |
| Ahorro de tokens | Ninguno por sí mismo | Depende de la selección, que controlás vos |
| Navegar notas y ver el grafo | Muy bueno | Se obtiene abriendo la carpeta con Obsidian |
| Costo | Gratis, también para uso comercial [11] | Gratis |

- **Las cifras de ahorro que circulan** ("71 veces menos tokens") salen de blogs y repositorios de sus propios autores. No encontré mediciones independientes.
- **Claude Code ya trae memoria** en Markdown: `CLAUDE.md` y una memoria automática que carga hasta 200 líneas o 25 KB al iniciar [12].
- **La estrategia de Claude Code va en la misma línea:** guardar referencias livianas y abrir cada archivo cuando hace falta [13].

**Recomendación:** Markdown con enlaces `[[nota]]`, un buscador SQLite local y un botón opcional "Abrir en Obsidian".

## 7. Diseño recomendado de la app

### Base técnica

Electron, React y TypeScript. Ya tenés Node 24. Tauri haría una app más liviana, pero necesita Rust, que no encontré instalado.

### Leer los chats de Claude Code

- Los chats locales están en `~/.claude/projects/`. Ese formato es interno y puede cambiar entre versiones [14].
- El SDK oficial ofrece `listSessions()` y `getSessionMessages()` para esto [15]. Es la vía recomendada.
- Por defecto, Claude Code borra los chats de terminal a los 30 días. Los de la app de escritorio se conservan [16]. Tu app debería guardar su propio resumen.
- Los chats que corren en la nube no aparecen en el historial local. Se traen con `claude --teleport` [17], así que los dejaría para una segunda etapa.

### Carpetas en la nube

OneDrive, Dropbox y Google Drive para escritorio se ven como carpetas locales, así que funcionan desde el primer día. La conexión directa por API puede venir después.

### Guardado

```text
TuProyecto/prompt-studio/        completo y legible
  contexto.md                    decisiones y restricciones
  prompts/2026-12-29-titulo.md   cada prompt con modelo, estilo y resultado
  actividad.md                   progreso e historial

Carpeta de datos de la app/      comprimido
  indice.db                      buscador de todos los proyectos
  resumenes/                     una versión corta por proyecto
```

**Privacidad:** los chats pueden contener claves o datos personales. La app debería ocultar secretos antes de enviar texto al modelo, mostrar qué va a enviar y excluir `prompt-studio/` de Git por defecto.

### Mini chatbot

**Haiku 5.5** por defecto, con opción de pasar a Sonnet 5.6 para recomendaciones más profundas.

| Modelo | Entrada / salida por millón de tokens [18] | Una pregunta típica* |
|---|---|---|
| Haiku 5.5 | US$ 0,10 / 0,50 | US$ 0,0035 |
| Sonnet 5.6 | US$ 2 / 10 | US$ 0,07 |

*Estimación mía: 30.000 tokens de contexto y 1.000 de respuesta, sin caché.*

Haiku cuesta cinco veces más cuando la consulta supera los 100.000 tokens [19]. La app debe elegir fragmentos relevantes en vez de mandar todo.

### Cómo se paga

- Para apps que usan Claude, Anthropic indica usar una **clave de API**, que se cobra aparte de la suscripción. No permite que apps de terceros ofrezcan el inicio de sesión de Claude.ai [20].
- Para uso personal, otra vía es que la app llame a tu Claude Code instalado, con tu propia sesión. Mi lectura es que la política no lo impide, pero **no la usaría si pensás distribuir la app**.

### Claude Duet

Es un agente personal proactivo para celular y claude.ai: revisa tus aplicaciones conectadas y te avisa lo importante. Salió de la vista previa el 10 de diciembre. Puede crear prototipos, pero trabaja en su propia máquina virtual [21], y no encontré documentación para integrarlo dentro de otra app.

### Etapas

1. **Primera versión:** abrir carpeta, elegir chats, secciones editables, estilos, modelo, generar, copiar y guardar.
2. **Asistente:** chatbot, recomendaciones y buscador.
3. **Extras:** comparar versiones, puntuar resultados, nube por API y estilos propios compartibles.

## Límites de esta investigación

- Prioricé documentación oficial. Las guías cambian con cada modelo.
- "El mejor prompt" no se puede garantizar por reglas. La app debería registrar qué prompts funcionaron y aprender de eso.
- No probé todavía las funciones del SDK. Medí los chats leyendo los archivos directamente.

## Fuentes

1. [Best practices for Claude Code](https://code.claude.com/docs/en/best-practices)
2. [Prompting best practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices)
3. [Prompt library de Claude Code](https://code.claude.com/docs/en/prompt-library)
4. [Evaluating AGENTS.md, arXiv 2602.11988](https://arxiv.org/abs/2602.11988) (leí el resumen, no el artículo completo)
5. [Prompting Claude Opus 5.6](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5-6)
6. [Prompting Claude Sonnet 5.6](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-sonnet-5-6)
7. [Prompting Claude Fable 5.2](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-fable-5-2)
8. [Prompting Claude Haiku 5.5](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-haiku-5-5)
9. [Cómo guarda los datos Obsidian](https://obsidian.md/help/data-storage)
10. [Obsidian CLI](https://obsidian.md/help/cli)
11. [Licencia de Obsidian](https://obsidian.md/license)
12. [Memoria de Claude Code](https://code.claude.com/docs/en/memory)
13. [Effective context engineering for AI agents](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents)
14. [Sesiones de Claude Code](https://code.claude.com/docs/en/sessions)
15. [Agent SDK para TypeScript](https://code.claude.com/docs/en/agent-sdk/typescript)
16. [Retención de chats](https://code.claude.com/docs/en/claude-directory)
17. [Claude Code en la nube](https://code.claude.com/docs/en/claude-code-on-the-web)
18. [Modelos y precios](https://platform.claude.com/docs/en/models/overview)
19. [Claude Haiku 5.5](https://platform.claude.com/docs/en/models/haiku-5-5/overview)
20. [Legal and compliance](https://code.claude.com/docs/en/legal-and-compliance)
21. [Introducing Claude Duet](https://claude.com/blog/claude-duet)
