# Guía de diseño de la interfaz

La interfaz de Rugged Box sigue el diseño y la filosofía de Apple (*Human
Interface Guidelines*): la herramienta se aparta y queda la caja. Esta guía
explica **por qué** la interfaz es como es y fija unas pocas reglas firmes.
Todo lo demás (distribución, componentes, tamaños, colores concretos) se
puede replantear si el resultado es más claro, más cómodo o más ligero: basta
con que sea coherente en toda la app y quede escrito aquí.

`node tests/ui-guide.test.mjs` comprueba lo que se puede medir sin navegador
(está en `npm test`); `npm run test:ui` lo comprueba en un navegador real.

---

## Reglas firmes

No se negocian, se cambie lo que se cambie:

1. **Offline y privada**: un solo archivo que funciona sin red; nada se sube
   ni se pide a un servidor. Lo que se guarda va al `localStorage` del
   navegador o a un archivo que el usuario descarga.
2. **Nada se pierde**: cada función y cada personalización que existe sigue
   existiendo tras un rediseño (puede cambiar de sitio, no desaparecer).
3. **Deshacer siempre** (Ctrl/⌘+Z, Ctrl/⌘+Mayús+Z y sus botones;
   `remember()` ANTES de cambiar `state.P`). Lo reversible no pregunta: se
   hace y se ofrece «Deshacer». Lo irreversible se confirma con `sheet()` y
   el verbo en el botón. **Prohibido `alert`/`confirm`/`prompt`.**
4. **Para todo el mundo**: teclado completo con foco visible, nombre
   accesible en cada control, 44 px con el dedo, claro y oscuro, «reducir
   movimiento», «más contraste», contraste AA (texto ≥ 4,5:1) y sin
   desplazamiento horizontal en 390 px.
5. **Ligera**: el visor dibuja solo cuando algo cambia, la geometría va en
   hilos, el panel no se repinta al escribir y **todo lo que se crea se
   libera** (diálogos, menús, temporizadores, URLs, geometrías; historial
   con tope).
6. **Tres idiomas**: ningún texto escrito a mano en `main.js`; todo pasa por
   `t()` con claves en `es`, `en` y `ru`.

## Principios

### 1. La caja es la protagonista *(deferencia)*

El visor ocupa casi toda la ventana. Lo demás se aparta: el inspector a la
derecha, la barra arriba y, sobre el visor, solo capas translúcidas
(tarjeta de resultado, barra de vista, avisos) que dejan ver la caja detrás.
El resultado está a la vista sin buscarlo: la tarjeta flotante dice el
espacio útil, si cabe plana, cuántas placas y los avisos.

### 2. Claro antes que denso *(claridad)*

Tipografía del sistema (`--font`), 13 px de base y nunca menos de 11 px
(solo en rótulos de iconos). Jerarquía por tamaño y peso, nunca MAYÚSCULAS
ni monoespaciada (salvo el registro). Frase normal, sin punto final en
etiquetas. Palabras del usuario («compartimentos», «espacio útil»), nunca
del motor (`orgB`, «grupo A»). Cifras tabulares, con su unidad pegada.

### 3. Un acento y color con significado *(claridad)*

El naranja de la tapa es lo interactivo seleccionado y la acción principal
(una por pantalla: «Exportar…»). Verde, ámbar y rojo son estado y siempre
van con texto. Los colores se definen una vez en `:root` con
`light-dark(claro, oscuro)` y los componentes solo usan variables.

### 4. Poco a la vez, todo a mano *(sencillez, flexibilidad)*

Revelación progresiva: lo básico a la vista; lo que depende de otra opción
aparece con ella (`when`, se oculta, no se pone en gris); lo avanzado
(`adv`) detrás de «Más ajustes» **en su propia sección**, sin un
interruptor global que lo abra todo. El buscador encuentra cualquier ajuste
(también los avanzados) en cualquier pestaña. Nada tiene que ser difícil de
encontrar, pero nada tiene que estar siempre delante.

### 5. Se toca y se ve *(manipulación directa)*

Sin botón «Aplicar». Deslizador y campo son el mismo valor; las flechas
suben y bajan (Mayús × 10, Alt ÷ 10). Cada cambio se ve en el siguiente
fotograma (vista rápida) y se afina solo; un indicador discreto dice qué
pasa. Lo lento llega por partes. Lo que se ve en «Placas» es lo que se
exporta.

### 6. El usuario manda *(agencia)*

Deshacer con nombre («Deshacer Largo»). Cada ajuste cambiado se marca y
tiene su «Restablecer»; la pestaña dice si dentro hay cambios. Abrir,
guardar y copiar el enlace de una caja, y «Mis cajas» guardadas en el
navegador. El inspector se puede ocultar para ver la caja a pantalla
completa. Apariencia automática, clara u oscura.

### 7. Lo de siempre, donde siempre *(familiaridad)*

| Dato | Control |
| --- | --- |
| Sí / no | Interruptor (`role="switch"`) |
| Una entre varias | Menú desplegable (segmentos si son 2–4 vistas) |
| Número | Deslizador + campo con unidad |
| Acción | Botón con verbo («…» si pide algo más) |
| Secciones del trabajo | Pestañas del inspector (icono + nombre) |
| Opciones de vista | Botón de icono en la barra del visor que abre un menú |
| Explicación larga | Botón «?» que abre su ficha ilustrada |

Una cosa se llama igual en el inspector, los avisos, el LEEME y los
archivos. Orden del trabajo: caja → contenido → tapa → mecánica → impresión.
Los menús son popovers nativos (`menuFor`): se cierran con clic fuera o Esc,
devuelven el foco, las flechas recorren las opciones y su contenido se crea
al abrir y se borra al cerrar. Los atajos son los habituales (⌘K buscar,
⌘E exportar, ⌘S guardar, ⌘O abrir, 1–3 vistas, F encuadrar, ? ver
atajos).

### 8. Informar sin interrumpir *(responsabilidad)*

`toast()` para lo puntual, avisos en la tarjeta de resultado, mensajes que
dicen qué pasa y qué hacer. Lo que hay que comprar o cortar (imanes, cordón,
filamento), con cantidades, en el resumen y en el LEEME. Un sitio vacío
invita a actuar.

### 9. Oficio *(artesanía, deleite)*

Rejilla de 4 px; radios `--r-s` / `--r-m` / `--r-l` (8 / 12 / 18).
Movimiento de 150–250 ms que explica un cambio; las ilustraciones de la
ayuda (`fa-*`) son la única excepción (bucle lento solo con la ficha
abierta; fija con «reducir movimiento»). El deleite es que todo encaje a la
primera.

---

## Estructura de la ventana

- **Barra de la ventana** (`header.top`): marca, nombre y medidas de la caja
  con el estado debajo; vistas (Montada · Despiece · Placas) en el centro;
  deshacer/rehacer, buscar, ocultar los ajustes, pantalla completa, menú
  «Más» (abrir, guardar, copiar enlace, mis cajas, STL por pieza,
  restablecer, apariencia, idioma, atajos) y el botón principal «Exportar…».
- **Inspector** (`#params`, a la izquierda, donde se lee primero): buscador,
  cinco pestañas de icono y listas agrupadas (estilo Ajustes de iOS/macOS).
  Cada sección se pliega y tiene su «Más ajustes». El icono de «Impresión»
  es la impresora elegida, compuesto con sus rasgos (`PRINTER_LOOK` en
  main.js): cerrada con cristal tintado o marco abierto con escuadras (CoreXY),
  pórtico en U o una sola columna con brazo y la cama saliendo (cama móvil),
  unidad multicolor encima, doble boquilla, cabezales aparcados (cambiador de
  herramientas) y cama más o menos ancha según su tamaño; boquilla para la
  personalizada. La lista se desvanece en el borde por el que hay más
  contenido (borde de desplazamiento, como las listas de macOS/iOS 26) y su
  barra es fina y discreta hasta pasar por encima: nunca un corte seco.
- **Visor** (`.stage`): barra de vista flotante con iconos (abrir, espacio
  útil, corte, mostrar, colores, placas, vistas estándar y encuadrar),
  indicador de cálculo y notificaciones.
- **Tarjeta de resultado** (`#info`, flota a la derecha del visor, que corre
  su centro para no quedar debajo): bajo las medidas, una fila por cada tipo
  de aviso o sugerencia (ámbar = aviso, acento = sugerencia como «imprimir
  plana», gris = lo que hay que tener además), con su primera línea; se ven
  también con la tarjeta plegada y al pulsarlas se baja a su recuadro, que
  destella. Luego el resumen y los recuadros completos; debajo, un
  índice de mosaicos con cada sección de detalle y su dato clave (medidas
  para diseñar insertos, cama, mecánica, acabado, piezas, registro…) que
  abre una a la vez.
- **Anchos**: el inspector y la tarjeta tienen un asa (arrastrar, flechas,
  Inicio o doble clic para el original); el ancho se recuerda.
- **Hoja «Exportar»**: lo que se va a descargar (placas con su contenido y
  nombre de archivo, piezas sueltas, LEEME y configuración), el modo de
  reparto, piezas con soportes juntas o aparte, y los botones «Descargar
  ZIP» y «STL por pieza…».
- En pantallas estrechas el inspector baja bajo el visor; en un móvil, todo
  en una columna con el visor arriba.

## Calidad de vida: qué se valoró y qué se hizo

Revisadas en slicers (PrusaSlicer, OrcaSlicer, Bambu Studio, Cura), en el
Customizer de OpenSCAD, en generadores de cajas (boxes.py, Gridfinity) y en
las apps de Apple (Ajustes, Keynote, Freeform). Valor para quien diseña una
caja frente a coste en código y en recursos:

| Función | Dónde se ve | Valor | Coste | Decisión |
| --- | --- | --- | --- | --- |
| Buscar un ajuste (todas las pestañas, también avanzados) | Prusa/Orca, Ajustes de Apple | Alto: 105 ajustes en 5 pestañas | Bajo | Hecho (⌘K, ⌘F o «/») |
| Marca de ajuste cambiado + restablecer cada uno | Prusa/Orca (candado), Cura (punto) | Alto: saber qué se tocó | Bajo | Hecho; las pestañas llevan un punto |
| Deshacer con nombre | macOS («Deshacer escritura») | Medio | Muy bajo | Hecho (título del botón) |
| Atajos de teclado y hoja de atajos | Todas | Medio | Bajo | Hecho (`?`) |
| Vistas estándar (iso, frente, arriba, lado) | Orca/Bambu (0–6), CAD | Medio | Muy bajo | Hecho (menú de la barra del visor; 0 = isométrica) |
| Ocultar el inspector | macOS (barra lateral) | Medio: ver la caja grande | Muy bajo | Hecho (⌘⌥I) |
| Arrastrar archivos a la ventana (SVG, configuración) | Slicers | Medio | Bajo | Hecho: SVG → contenido (con «Usar como logo»), JSON → abrir |
| Mis cajas guardadas en el navegador | Presets de los slicers, Customizer | Medio | Bajo (texto en localStorage, tope 24) | Hecho |
| Apariencia automática / clara / oscura | macOS | Bajo-medio | Bajo con `light-dark()` | Hecho |
| Hoja de exportación con vista previa de archivos | Bambu (enviar placa) | Alto: lo que se ve es lo que se baja | Bajo (usa el reparto ya calculado) | Hecho |
| Flechas con Mayús / Alt en campos numéricos | CAD, Figma | Medio | Muy bajo | Hecho |
| Cota dibujada sobre el visor | CAD | Medio | Medio (geometría y texto en three.js) | Aplazado: las medidas ya van en la tarjeta |
| Arrastrar la etiqueta para cambiar el valor | Blender, Figma | Bajo: ya hay deslizador | Medio | Descartado |
| Recorrido de bienvenida | Apps de consumo | Bajo: la caja por defecto ya sale | Medio | Descartado |
| Anchos ajustables del inspector y del resumen | macOS (vistas divididas) | Medio | Bajo | Hecho (asas con teclado) |
| Pantalla completa | macOS | Medio | Muy bajo (API del navegador) | Hecho |
| Plantillas de inicio (tornillería, herramientas…) | Customizer | Medio | Medio (diseñar y probar cada una) | Aplazado |

---

## Lista de comprobación antes de dar por bueno un cambio de interfaz

1. ¿Se entiende sin documentación? ¿Texto de usuario, en frase normal?
2. ¿El ajuste nuevo tiene buen valor por defecto, `when` si depende de otra
   opción y `adv` si casi nadie lo toca? ¿Lo encuentra el buscador?
3. ¿Se ve el efecto al instante? ¿Se puede deshacer?
4. ¿Funciona con teclado y con el dedo, con foco visible y nombre accesible?
5. ¿Se lee en claro y en oscuro (AA)? ¿Solo variables de `:root`?
6. ¿Avisa sin bloquear? ¿Libera lo que crea (abrir y cerrar 20 veces no deja
   nodos ni memoria)?
7. ¿Claves en `es`, `en` y `ru`? `npm run i18n` en verde.
8. `node tests/ui-guide.test.mjs` y, tras `npm run build`, `npm run test:ui`.

## Idiomas: hablar como se habla en el hobby

La interfaz usa las palabras de los slicers (PrusaSlicer, Orca, Bambu
Studio, Cura) y de los foros de impresión 3D, no traducciones de
diccionario. Mismo nombre para lo mismo en panel, avisos, README y archivos.

| Español | English | Evitar |
|---|---|---|
| slicer | slicer | laminador |
| tolerancia | clearance / tolerance | holgura |
| pieza de prueba, test de tolerancias | test piece, tolerance test | probeta |
| paredes, capas superiores/inferiores | walls, top/bottom layers | perímetros (en textos al usuario) |
| relleno (gyroid) | infill (gyroid) | |
| brim, raft, mouse ears | brim, raft, mouse ears | balsa, borde |
| voladizo, puente | overhang, bridge | |
| tapa, base, cierre, bisagra, nudillos, pasador | lid, base, latch, hinge, knuckles, pin | |
| junta, lengüeta, ranura | gasket, tongue, groove | |
| tapa interior, compartimentos | compartment lid, compartments | |
| inserto, huecos, hueco para el dedo | insert, cutouts, finger cutout | |
| ajuste a presión | press-fit | |
| línea de contracción | shrink line | |

Reglas de forma: frase normal (sentence case) en ambos idiomas; en inglés,
ortografía de EE. UU. y «25%» sin espacio; en español, coma decimal y
«25 %». Las cifras pasan por `fmtN`/`mm`/`dims`, que ya aplican el formato
del idioma.

## Variables de diseño (`src/style.css`)

| Variable | Uso |
| --- | --- |
| `--bg`, `--surface`, `--stage` | Ventana · listas, campos y hojas · fondo del visor |
| `--sidebar` | Fondo del inspector |
| `--fill`, `--fill-2` | Relleno de controles · pulsado y pista del deslizador |
| `--line` | Separadores de 1 px |
| `--text`, `--text-2`, `--text-3` | Texto principal, secundario y rótulos de iconos |
| `--accent`, `--accent-fill`, `--on-accent` | Acento en texto · en rellenos · texto sobre el relleno |
| `--ok`, `--warn`, `--err` (+ `-bg`) | Estado, siempre con texto |
| `--material`, `--shadow`, `--shadow-l` | Capas translúcidas y su sombra |
| `--r-s`, `--r-m`, `--r-l` | Radios 8 / 12 / 18 |

Cada color se escribe una vez: `light-dark(claro, oscuro)`. La apariencia
la decide el sistema salvo que el usuario elija otra (`data-theme` en
`<html>` cambia `color-scheme`).

Fuente: Apple, *Human Interface Guidelines* (principios, barras de
herramientas, barras laterales e inspectores, accesibilidad, color,
tipografía, movimiento, alertas y deshacer).
