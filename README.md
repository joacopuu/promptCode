# Consigna

App de Windows que convierte un pedido contado con tus palabras en un prompt bien armado para Claude Code. Lee tu proyecto y tus chats anteriores, y si querés lo ejecuta.

![Ventana de Consigna con el pedido en el centro y la hoja del prompt a la derecha](docs/imagenes/armar.png)

## Instalar

1. Descargá `Instalar-Consigna.exe` de la [última versión](https://github.com/joacopuu/promptCode/releases/latest).
2. Abrilo. Windows puede mostrar "Windows protegió su PC", porque el instalador no está firmado. Tocá **Más información** y después **Ejecutar de todas formas**.

## Conectar Claude

| Forma | Cómo | Costo |
|---|---|---|
| Tu cuenta | Ajustes, **Conectar mi cuenta**. Hace falta [Claude Code](https://code.claude.com/docs/en/setup). | Incluido en tu plan |
| Clave de API | Ajustes, pegar la clave. Se guarda cifrada. | Se paga lo que se usa |
| Sesión de la Consola | `ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart` | Se paga lo que se usa |
| Sin conectar | **Armar en mi chat de Claude** u **Ordenar sin IA** | Gratis |

## Qué hace

- **Armar:** reparte tu pedido en ocho secciones editables, con 15 estilos que se combinan y se regulan. Avisa si falta algo importante.
- **Asistente:** responde sobre tu proyecto, tus chats y tus consignas. Solo puede leer.
- **Ejecutar:** Claude Code trabaja en tu carpeta. Contestás sus preguntas y sus permisos desde la app.
- **Proyecto:** revisa la carpeta sin usar IA y propone consignas para lo que encuentra.
- **Buscar:** encuentra cualquier cosa dicha en tus chats de Claude Code.
- **Guardadas y Actividad:** qué pediste, qué funcionó y cuánto gastaste.

Atajos: `Ctrl+K` abre todas las acciones, `Ctrl+Enter` arma, `Ctrl+S` guarda, `Ctrl+Shift+C` copia y `Ctrl+1` a `Ctrl+8` cambian de vista.

## Qué guarda y dónde

| Lugar | Contenido |
|---|---|
| `TuProyecto/consigna/` | Notas, consignas, ejecuciones y actividad, en Markdown. Se puede apagar. |
| `%APPDATA%/Consigna/` | Ajustes, clave cifrada, historial comprimido e índice de búsqueda |

La app no abre archivos `.env`, certificados ni claves privadas. También tapa las claves que reconoce antes de enviar material, aunque puede no detectar todas. Al ejecutar una consigna, Claude Code trabaja con sus propias reglas de acceso.

## Desarrollo

```
npm install
npm run dev              # abre la app con recarga automática
npm run typecheck
npm test                 # pruebas del núcleo
npm run build
node tests/app.e2e.mjs   # recorre la app completa
npm run empaquetar       # genera el instalador en dist/
```

- [decisiones.md](decisiones.md): qué se decidió, por qué y qué resultados dio
- [docs/archivos.md](docs/archivos.md): qué hace cada archivo
- [docs/diseno.md](docs/diseno.md): colores, tipografías y reglas visuales
- [docs/investigacion.md](docs/investigacion.md): investigación previa sobre prompts

Proyecto personal. No es un producto de Anthropic.
