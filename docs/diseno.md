# Diseño

**La idea:** una mesa de trabajo y, sobre ella, una hoja con margen. "Consigna" es lo que se escribe para que otro haga un trabajo, y se corrige con resaltadores.

## Colores

| Nombre | Claro | Oscuro | Uso |
|---|---|---|---|
| Mesa | `#dbe5ee` | `#0d1828` | Fondo |
| Mesa honda | `#c9d6e2` | `#1c2c43` | Selección y bloques de código |
| Papel | `#ffffff` | `#172740` | Hoja, campos y botones |
| Tinta | `#14233b` | `#e6edf6` | Texto |
| Birome | `#1d3fc4` | `#9db4ff` | Acción principal y enlaces |
| Margen | `#e58a9c` | `#8d4a5a` | Línea de la hoja |

Cada sección tiene su resaltador, igual en la lista y en la hoja: objetivo amarillo, contexto celeste, referencias violeta, alcance verde, restricciones rosa, enfoque naranja, verificación turquesa y entrega oliva. No se usan como decoración.

## Tipografías

- **Bricolage Grotesque** para títulos.
- **Atkinson Hyperlegible Next** para todo lo demás. Fue creada para personas con baja visión y distingue bien letras y números parecidos.

Las dos están incluidas en la app, así que no se descarga nada.

## Reglas

- Una sola acción principal por zona.
- Texto en minúscula normal. Los errores dicen qué pasó y qué hacer.
- Los avisos aparecen arriba, en la barra, para no tapar botones.
- El color nunca es la única señal.

## Movimiento

| Momento | Movimiento | Motivo |
|---|---|---|
| Llega una consigna nueva | El resaltador recorre la hoja una vez, en orden de lectura | Muestra qué cambió y cómo leerlo |
| Señalar una sección | Se resalta su parte en la hoja | Une los dos lados |
| Tocar un botón | Se achica un 3 % durante 120 ms | Confirma el toque |
| Abrir un diálogo | Aparece en 180 ms | Evita un salto brusco |
| Cambiar de vista, `Ctrl+K`, pestañas | Ninguno | Se usan todo el día: animarlos los haría lentos |

Con "reducir movimiento" en Windows o con el modo liviano, las animaciones se apagan.
