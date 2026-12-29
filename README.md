# Consigna

App de escritorio que arma prompts para Claude Code a partir de tu pedido, los archivos de tu proyecto y tus chats anteriores.

## Usarla

Instalala con `dist/Instalar-Consigna.exe`. Windows puede mostrar "Windows protegió su PC" porque el instalador no está firmado.

1. Abrí la carpeta de tu proyecto y marcá los archivos y chats que importan.
2. Contá qué necesitás y elegí uno o varios estilos.
3. Armá la consigna de una de estas formas:
   - **Con Claude:** en la app, con conexión a la API. Se cobra aparte de la suscripción.
   - **En mi chat de Claude:** copia el pedido para pegarlo en un chat y después lee la respuesta.
   - **Ordenar sin IA:** reparte lo que escribiste en secciones, sin enviar nada.
4. Revisá las secciones, copiá y pegá en Claude Code.

Para conectar la API:

```
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

También podés pegar una clave de API en Ajustes. Se guarda cifrada con tu cuenta de Windows.

## Qué guarda y dónde

| Lugar | Contenido |
|---|---|
| `TuProyecto/consigna/` | `contexto.md` (tus notas), `prompts/` y `actividad.md` |
| `%APPDATA%/Consigna/` | Ajustes, borrador, clave cifrada, historial comprimido y `modelos.json` si lo editás |

La app no muestra ni lee archivos `.env`, certificados ni claves privadas, y tapa las claves que reconoce en el material antes de enviarlo.

## Desarrollo

```
npm install
npm run dev          # abre la app con recarga automática
npm test             # pruebas del núcleo
npm run build
node tests/app.e2e.mjs   # prueba la app completa con datos de ejemplo
npm run empaquetar   # genera el instalador en dist/
```

| Carpeta | Qué hay |
|---|---|
| `src/shared` | Estilos, modelos, armado del prompt, revisión y pedido a Claude |
| `src/main` | Lectura de carpetas y chats, guardado y conexión con Claude |
| `src/renderer` | La interfaz |
