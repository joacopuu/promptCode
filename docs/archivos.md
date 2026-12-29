# Qué hace cada archivo

La app tiene tres partes. El **proceso principal** lee archivos y habla con Claude. La **ventana** muestra la interfaz y no tiene acceso al disco. El **puente** los comunica con una lista cerrada de pedidos.

## Raíz

| Archivo | Para qué sirve |
|---|---|
| `package.json` | Nombre, versión, comandos y librerías |
| `package-lock.json` | Versiones exactas de cada librería. Se genera solo. |
| `electron.vite.config.ts` | Cómo se compila cada parte, y qué puede cargar la ventana |
| `electron-builder.yml` | Cómo se arma el instalador |
| `tsconfig.json` | Reglas de TypeScript |
| `.gitignore`, `.gitattributes` | Qué no se sube a Git y cómo se guardan los archivos |
| `README.md`, `decisiones.md` | Presentación y decisiones |

## `src/shared`: el núcleo, sin acceso al disco

| Archivo | Para qué sirve |
|---|---|
| `tipos.ts` | La forma de todos los datos |
| `api.ts` | Lista de todo lo que la ventana puede pedir |
| `estilos.ts` | Los 15 estilos, qué instrucciones agrega cada uno y cuáles se contradicen |
| `modelos.ts` | Modelos, precios, ajustes por modelo y esfuerzo recomendado |
| `tareas.ts` | Reconoce el tipo de trabajo, y trae sus guías y su forma de comprobarlo |
| `ambitos.ts` | Los 14 tipos de proyecto: cómo se reconocen, qué contemplar y cómo comprobar el resultado |
| `equipo.ts` | Qué hace cada agente, sus instrucciones y los niveles de revisión |
| `filtros.ts` | Los controles exactos: archivos, comandos y datos inventados, repeticiones y relleno |
| `prompt.ts` | Une las secciones en el texto final, y ordena un pedido sin IA |
| `pedido.ts` | Las instrucciones que recibe Claude para escribir, ajustar y asistir, y las versiones para pegar en un chat |
| `revision.ts` | Los avisos de la hoja: qué falta y qué conviene cambiar |
| `secretos.ts` | Reconoce y tapa claves y contraseñas |
| `eventos.ts` | Qué se anota en la actividad local |

## `src/main`: el proceso principal

| Archivo | Para qué sirve |
|---|---|
| `index.ts` | Crea la ventana, atiende cada pedido y cuida el cierre |
| `almacen.ts` | Guarda ajustes, clave cifrada, borrador, historial, notas y conversaciones |
| `proyecto.ts` | Recorre una carpeta, reconoce tecnologías y lee archivos sin salir de ella |
| `chats.ts` | Lee los chats de Claude Code con las funciones oficiales |
| `lector.worker.ts` | Hilo aparte que lee chats, mantiene el índice y analiza proyectos |
| `lector.ts` | Enciende ese hilo cuando hace falta y lo apaga cuando descansa |
| `analisis.ts` | La revisión del proyecto sin IA |
| `material.ts` | Reúne los archivos, chats y notas elegidos, con límites de tamaño |
| `conexion.ts` | Encuentra Claude Code, mira si hay sesión y abre terminales |
| `equipo.ts` | Coordina a los agentes: orden, rondas, fallas y cuándo terminar |
| `documentos.ts` | Saca el texto de archivos de Word, Excel, PowerPoint y LibreOffice |
| `motor.ts` | Elige si se usa la cuenta o la clave de API |
| `claudeCode.ts` | Consultas a través de Claude Code |
| `claudeApi.ts` | Consultas a través de la API, y explicación de sus errores |
| `herramientas.ts` | Lo que pueden consultar el asistente y el explorador. Todo es de solo lectura. |
| `ejecuciones.ts` | Ejecuta consignas, maneja permisos y preguntas, y guarda el registro |
| `actividad.ts` | Anota la actividad local y la resume |
| `obsidian.ts` | Copia consignas y notas a la bóveda |
| `entorno.d.ts` | Declaraciones para el compilador |

## `src/preload`

| Archivo | Para qué sirve |
|---|---|
| `index.ts` | El puente entre la ventana y el proceso principal |

## `src/renderer`: la ventana

| Archivo | Para qué sirve |
|---|---|
| `index.html` | Página base |
| `src/main.tsx` | Arranca la interfaz y carga las tipografías |
| `src/App.tsx` | Estructura general, menú, atajos y avisos |
| `src/estado.ts` | Datos compartidos: cada componente se redibuja solo si cambia lo que usa |
| `src/acciones.ts` | Todo lo que se puede hacer desde la interfaz |
| `src/arranque.ts` | Carga inicial, autoguardado y avisos en vivo |
| `src/comun.tsx` | Piezas y formatos que se repiten |
| `src/Marcado.tsx` | Muestra texto con formato sin convertirlo en HTML |
| `src/Paleta.tsx` | Buscador de acciones (`Ctrl+K`) |
| `src/Lanzar.tsx`, `src/permisos.ts` | Ventana previa a ejecutar y modos de permiso |
| `src/estilos.css` | Todo el aspecto visual |
| `src/entorno.d.ts` | Declaraciones para el compilador |
| `src/vistas/Armar.tsx` | Une las tres columnas de la vista principal |
| `src/vistas/Fuentes.tsx` | Archivos, chats y notas para elegir |
| `src/vistas/Taller.tsx` | Pedido, estilos, opciones y secciones |
| `src/vistas/Informe.tsx` | El equipo trabajando en vivo y el informe de la revisión |
| `src/vistas/Hoja.tsx` | El prompt final con sus resaltadores y avisos |
| `src/vistas/Asistente.tsx` | La conversación |
| `src/vistas/Ejecutar.tsx` | Las ejecuciones, sus permisos y preguntas |
| `src/vistas/Proyecto.tsx` | El análisis de la carpeta |
| `src/vistas/Buscar.tsx` | La búsqueda en chats y consignas |
| `src/vistas/Guardadas.tsx` | El historial |
| `src/vistas/Actividad.tsx` | El resumen de uso |
| `src/vistas/Ajustes.tsx` | La configuración |

## `tests`

| Archivo | Para qué sirve |
|---|---|
| `nucleo.test.ts` | Pruebas rápidas del núcleo |
| `equipo.test.ts` | Pruebas de los filtros, los ámbitos, los documentos y el equipo de agentes |
| `calidad.mjs` | Mide la calidad con Claude real: diez proyectos con trampas |
| `simulador.mjs` | Proyecto de ejemplo y API de Claude simulada |
| `app.e2e.mjs` | Recorre la app completa con la API simulada |
| `cuenta.e2e.mjs` | Prueba el asistente y las ejecuciones con el programa Claude Code real |
| `estres.e2e.mjs` | Datos difíciles y medición de rendimiento |
| `capturas.mjs` | Genera las imágenes de la documentación |

## Otros

| Lugar | Para qué sirve |
|---|---|
| `recursos/` | El ícono y cómo generarlo |
| `sitio/` | Página de presentación. No está publicada. |
| `docs/` | Esta guía, el diseño, la investigación y las imágenes |
