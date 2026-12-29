# Consigna

App de Windows que convierte un pedido contado con tus palabras en un prompt bien armado para Claude Code o para un chat de Claude. Un equipo de agentes explora tu proyecto, escribe la consigna, le da dos opiniones independientes y la corrige antes de devolvértela.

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

- **Armar:** reparte tu pedido en ocho secciones editables, con 15 estilos que se combinan y se regulan.
- **Revisar:** cada consigna pasa por controles exactos y por dos agentes que no se ven entre sí. Ves cada objeción y qué se hizo con ella.
- **Cualquier proyecto:** reconoce 14 ámbitos, de sitios web y juegos a electrónica, informes de la facultad o cuentos, y adapta qué contemplar y cómo comprobarlo. Lee también Word, Excel y PowerPoint.
- **Aprender:** si marcás qué consignas funcionaron y qué faltó, las próximas de ese proyecto lo tienen en cuenta.
- **Asistente:** responde sobre tu proyecto, tus chats y tus consignas. Solo puede leer.
- **Ejecutar:** Claude Code trabaja en tu carpeta. Contestás sus preguntas y sus permisos desde la app.
- **Proyecto:** revisa la carpeta sin usar IA y propone consignas para lo que encuentra.
- **Buscar:** encuentra cualquier cosa dicha en tus chats de Claude Code.
- **Guardadas y Actividad:** qué pediste, qué funcionó y cuánto gastaste.

### Cómo trabaja el equipo

| Agente | Qué hace | Qué ve |
|---|---|---|
| Explorador | Busca en la carpeta y en los chats lo que cambia el trabajo | Todo el proyecto, solo para leer |
| Redactor | Escribe la consigna | Tu pedido, el material y lo que encontró el explorador |
| Filtros | Detectan archivos, comandos, direcciones y números que no existen. No usan IA | Todo |
| Segunda opinión | Dice qué haría y qué tendría que adivinar | Solo el texto final |
| Tercera opinión | Busca qué se perdió, qué se inventó y qué sobra | Tu pedido y el texto final |
| Editor | Acepta o rechaza cada objeción con un motivo, y corrige | Todo |

![El informe muestra cómo entendió la consigna otro agente, cada objeción y qué se hizo](docs/imagenes/informe.png)

Hay tres niveles: **Rápida** usa el redactor y los filtros, **Completa** suma al explorador y las dos opiniones, y **Máxima** compara dos versiones y da hasta tres rondas de opiniones. Más revisión tarda y gasta más.

Atajos: `Ctrl+K` abre todas las acciones, `Ctrl+Enter` arma, `Ctrl+S` guarda, `Ctrl+Shift+C` copia y `Ctrl+1` a `Ctrl+8` cambian de vista.

## Qué guarda y dónde

| Lugar | Contenido |
|---|---|
| `TuProyecto/consigna/` | Notas, consignas, ejecuciones y actividad, en Markdown. Se puede apagar. |
| `%APPDATA%/Consigna/` | Ajustes, clave cifrada, historial comprimido e índice de búsqueda |

El explorador lee por su cuenta archivos y chats del proyecto abierto. Al terminar ves cuáles, y se puede apagar.

La app no abre archivos `.env`, certificados ni claves privadas. También tapa las claves que reconoce antes de enviar material, aunque puede no detectar todas. Al ejecutar una consigna, Claude Code trabaja con sus propias reglas de acceso.

## Desarrollo

```
npm install
npm run dev              # abre la app con recarga automática
npm run typecheck
npm test                 # pruebas del núcleo
npm run build
npm run calidad          # mide las consignas con Claude real: usa tu plan o tu saldo
node tests/app.e2e.mjs   # recorre la app completa
npm run empaquetar       # genera el instalador en dist/
```

- [decisiones.md](decisiones.md): qué se decidió, por qué y qué resultados dio
- [docs/archivos.md](docs/archivos.md): qué hace cada archivo
- [docs/diseno.md](docs/diseno.md): colores, tipografías y reglas visuales
- [docs/investigacion.md](docs/investigacion.md): investigación previa sobre prompts

Proyecto personal. No es un producto de Anthropic.
