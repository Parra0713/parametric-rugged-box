# Rugged Box

[English](README.md) · **Español** · [Русский](README.ru.md)

**Generador paramétrico de cajas de alta resistencia imprimibles en 3D (FDM).**
Defines el espacio interior y obtienes, en tiempo real, una caja completa con
bisagras, cierres autobloqueantes, junta hermética y compartimentos, lista
para imprimir **sin soportes y sin tornillería**.

**[Abrir el generador en el navegador](https://parra0713.github.io/parametric-rugged-box/?lang=es)** · [Descargar la última versión](https://github.com/Parra0713/parametric-rugged-box/releases/latest)

[![Licencia: MIT](https://img.shields.io/badge/licencia-MIT-blue.svg)](LICENSE)
[![Versión](https://img.shields.io/github/v/release/Parra0713/parametric-rugged-box?label=versión)](https://github.com/Parra0713/parametric-rugged-box/releases/latest)
![Sin instalación](https://img.shields.io/badge/instalación-ninguna-brightgreen.svg)
![Funciona sin internet](https://img.shields.io/badge/funciona-sin%20internet-brightgreen.svg)
![Español · English · Русский](https://img.shields.io/badge/idiomas-Español%20·%20English%20·%20Русский-blue.svg)

![Animación: la caja gira, suelta los cierres, abre la tapa y los cajones y vuelve a cerrarse](docs/img/presentation.webp)

## Contenido

- [Galería](#galería)
- [Características](#características)
- [Empezar](#empezar)
- [Cómo se usa](#cómo-se-usa)
- [Impresión](#impresión)
- [Desarrollo](#desarrollo)
- [Cómo funciona](#cómo-funciona)
- [Contribuir](#contribuir)
- [Licencia y créditos](#licencia-y-créditos)

## Galería

Todas las imágenes salen tal cual del generador: la misma app con otros ajustes.

![Despiece de la caja](docs/img/exploded.webp)

**Todo es impreso.** Base, tapa, cierres autobloqueantes, pasadores (impresos o de filamento) y junta de TPU. Sin tornillos y sin soportes.

![Cuatro cajas apiladas, de la L abajo a la XS arriba, a escala real](docs/img/sizes.webp)

**Cuatro clases de tamaño, cada una con su mecánica.** XS y S (menos de 90 mm por fuera) llevan una bisagra y un cierre, con pasadores de filamento y tapones de pinza. M lleva dos de cada con pasadores impresos. L lleva pasadores de Ø5, cierres más anchos, más bisagras si es larga y la junta en tramos cuando no cabe en la cama.

| | |
|---|---|
| <img src="docs/img/patterns.webp" alt="Seis cajas con distintos patrones de tapa"><br>**Seis diseños de tapa.** Lisa, hexagonal, estriada, reforzada en cruz y dos sci-fi, grabados o en relieve, y tu propio logo en SVG. | <img src="docs/img/colors.webp" alt="La misma caja en tres combinaciones de color"><br>**Tus colores.** Elige el color de filamento de cada pieza. Las placas se pueden agrupar por color y el LEEME los apunta. |
| <img src="docs/img/shapes.webp" alt="Una caja diminuta, una octogonal y una grande"><br>**De 20 a 380 mm.** Esquinas redondeadas u octogonales. Bisagras y cierres se escalan con la caja, y las grandes llevan más. | <img src="docs/img/stack.webp" alt="Dos cajas apiladas"><br>**Apilable.** Los nervios de la tapa encajan en las ranuras de debajo de la caja de arriba, rectos o siguiendo el patrón. |
| <img src="docs/img/compartments.webp" alt="Compartimentos en la base y en la tapa, con sus tapas abiertas"><br>**Compartimentos.** En la base, en la tapa o en las dos, con tapas abatibles y traba de clic o magnética. | <img src="docs/img/pockets.webp" alt="Inserto con huecos para un destornillador, dos llaves y un flexómetro"><br>**Huecos a medida.** Calca cada objeto en SVG a escala 1:1. Se acomodan en la caja más pequeña posible, con huecos para los dedos. |
| <img src="docs/img/gridfinity.webp" alt="Una caja con placa Gridfinity dentro y dos cajas apiladas sobre pies Gridfinity"><br>**Gridfinity.** Placa base interior para bins estándar, pies debajo y una rejilla aparte en la tapa para apilar cajas. | <img src="docs/img/plates.webp" alt="Base y tapa impresas inclinadas en una cama pequeña, con aletas de soporte"><br>**Se adapta a tu impresora.** ¿No cabe en la cama? Se imprime en diagonal o inclinada, con aletas de soporte ya en el STL. |

¿Vas a compartir el proyecto? Hay una imagen lista en [inglés](docs/img/social-en.jpg), [español](docs/img/social-es.jpg) y [ruso](docs/img/social-ru.jpg) (1280 × 640).

## Características

**La caja**

- Medidas **interiores** como entrada, con fondo propio para la base y la tapa.
- Bisagras de nudillos y **cierres de gancho autobloqueantes**, escalados
  solos según el tamaño (de 20 a 380 mm).
- Sellado con **junta de TPU impresa**, **cordón de filamento TPU de 1,75 mm**
  (no hay que imprimir la junta), laberinto doble o lengüeta simple.
- Esquinas redondeadas u **octogonales**, nervios de esquina, **apilable**
  (nervios rectos o el propio patrón de la tapa como nervios) y compatible
  con **Gridfinity**: placa base interior, pies o las dos cosas, con la
  altura justa para bins de N unidades y el tamaño en **columnas y filas**
  de celdas (la caja se ajusta sola). Con pies, la caja entera (bisagras y
  cierres incluidos) cabe en sus celdas y no invade las de al lado. Apilable
  con pies Gridfinity: una rejilla de 42 mm aparte se encaja en la tapa y en
  ella apoya la caja de arriba o cualquier bin Gridfinity. Con una sola fila
  o columna la rejilla sale en trozos, cada uno sujeto con dos espigas.
- Tapa lisa, hexagonal, estriada, reforzada en cruz o con dos patrones sci-fi
  (circuito y radial), grabados o en relieve, y **tu logo en SVG**.
- **Modo ahorro de material**: paredes mínimas o pared nervada (ligera o tan
  rígida como la caja normal).

**El contenido**

- La base y la tapa llevan, cada una por separado: nada, un **inserto en
  blanco**, un **inserto con huecos a medida** de tus objetos o
  **compartimentos** con tapas interiores. Cualquier combinación.
- Huecos a medida desde el **calco SVG** de cada objeto (escala 1:1). Si son
  varios, se acomodan solos en el menor espacio, con huecos para los dedos.
- Tapas interiores con bisagra de pivotes, pozo para el dedo y traba
  **de clic** o **magnética** (imanes de disco a presión del tamaño que
  elijas, con la cantidad sugerida o la que quieras).

**La impresión**

- Todas las piezas salen **orientadas y sin soportes**: agujeros en gota,
  voladizos ≤ 45° y puentes ≤ 10 mm.
- Si una pieza no cabe plana, se coloca **en diagonal** con mouse ears de
  retiro fácil o **inclinada** con bisel de contacto, aletas y soportes
  incluidos en el STL.
- **Test de tolerancias**: piezas de prueba que reproducen cada unión en su
  orientación real de impresión; el resultado se guarda como perfil de tu
  impresora.
- Ranura de sombra que disimula la línea de contracción entre fondo y paredes.

**La aplicación**

- Un único archivo `.html`: sin instalación y sin conexión a internet.
- Vista 3D montada, en despiece o en placas, con apertura animada, corte de
  sección y un menú «Mostrar» para ocultar el suelo o cualquier pieza.
- Guarda la configuración de la caja (ajustes, objetos y logo) en un archivo
  y ábrela después, o copia un enlace.
- Ayuda ilustrada y animada en los ajustes más confusos (el «?» junto a
  cada uno).
- Interfaz al estilo de macOS: buscador de ajustes (Ctrl/⌘ K), marca y
  restablecer por ajuste, deshacer con nombre, «Mis cajas», pantalla completa,
  paneles de ancho ajustable y 23 impresoras con su icono.
- Español, inglés y ruso (añadir otro idioma es sencillo), deshacer y rehacer,
  modo claro y oscuro, accesible con teclado.
- **Un color por pieza** (colores de filamento habituales o el que quieras) y
  placas repartidas a tu gusto: las mínimas, por color, por material,
  equilibradas o una pieza por placa.
- Exporta STL por pieza o por placa y un `LEEME.txt` con los ajustes del
  slicer, el montaje y todo lo que hay que comprar o cortar aparte.

Capturas de la aplicación:

| | |
|---|---|
| ![Cierres empotrados](docs/captura-cierres.png) | ![Impresión inclinada con aletas](docs/impresion-inclinada.png) |
| ![Compartimentos con imanes](docs/compartimentos-imanes.png) | ![Octógono en placas](docs/octogono-placas.png) |

## Empezar

### En el navegador

Abre **https://parra0713.github.io/parametric-rugged-box/?lang=es**. Nada se
envía a ningún servidor: la caja se calcula en tu navegador y tus ajustes se
guardan solo en él. El idioma sigue al de tu navegador; se cambia en la
menú «Más» o con `?lang=es` / `?lang=en` / `?lang=ru`.

### Sin conexión

1. Descarga `rugged-box-vX.Y.Z.html` de la
   [última versión](https://github.com/Parra0713/parametric-rugged-box/releases/latest).
2. Ábrelo con doble clic en Chrome, Edge o Firefox.

Todo el programa, incluido el motor de geometría, va dentro de ese archivo.

### Desde el código

Requiere [Node.js](https://nodejs.org/) 20 o superior.

```bash
git clone https://github.com/Parra0713/parametric-rugged-box.git
cd parametric-rugged-box
npm install
npm run dev      # http://localhost:5173 con recarga automática
npm run build    # genera dist/rugged-box.html
```

## Cómo se usa

1. **Caja**: escribe el espacio interior que necesitas y la forma.
2. **Contenido**: elige qué lleva la base y qué lleva la tapa. Para huecos a
   medida, añade el calco SVG de cada objeto.
3. **Tapa**: patrón y logo.
4. **Mecánica**: tipo de sellado y robustez (automática por defecto).
5. **Impresión**: tu cama y, una vez por impresora y material, el test de
   tolerancias.
6. **Exportar…**: revisa los archivos y abre las placas en tu slicer.

La tarjeta de la derecha resume la caja. Bajo las medidas salen, de un
vistazo, los avisos y las sugerencias (por ejemplo, cómo hacer que quepa
plana) y lo que hace falta además de lo impreso (imanes, cordón, filamento
para pasadores); al pulsar uno se abre su explicación. Debajo, un mosaico por
cada sección de detalle: medidas para diseñar insertos, cama, mecánica,
acabado, piezas y registro.

## Impresión

| Pieza | Material | Recomendación |
|---|---|---|
| Base y tapa | PETG, ASA o PLA | Capa de 0,2 mm, 4–6 paredes, 15–25 % gyroid. La tapa, con la cara decorada sobre la cama. |
| Cierres | PETG | Acostados, como se exportan; 5 paredes o más. |
| Pasadores | PETG o PLA | Acostados sobre la cara plana, 100 % de relleno. |
| Junta impresa | TPU 95A | Lenta, 100 % de relleno. Con «cordón» no se imprime: se corta filamento. |
| Tapas interiores | PETG o PLA | Cara exterior sobre la cama, 3 paredes o más. |
| Insertos | PLA | 2 paredes, 0 % de relleno. |

Cada exportación incluye un `LEEME.txt` con los ajustes y los pasos de montaje
de esa caja en concreto.

## Desarrollo

```bash
npm test               # geometría, cama, montaje, rendimiento, memoria, interfaz y traducciones
npm run test:sweep     # barrido de 20 a 380 mm (resultado en logs/)
npm run test:org       # compartimentos: cierran, abren 0–95°, sin soportes
npm run test:ui        # interfaz en un navegador real (requiere Playwright)
npm run i18n           # comprobación de traducciones
npm run renders        # imágenes del README (docs/img), ver scripts/renders.mjs
```

```
index.html, src/main.js, src/viewer.js   interfaz y vista 3D (three.js)
src/i18n/                                idiomas: es.js (origen), en.js, ru.js
src/worker.js, src/engineClient.js       hilos de geometría
src/engine/params.js                     parámetros, esquema de la interfaz y cotas
src/engine/engine.js                     orquestador de piezas y ayudas de impresión
src/engine/*.js                          bisagras, cierres, junta, tapa, insertos,
                                         compartimentos, calibración, inclinación
src/packer.js, src/content.js            acomodo de objetos y lectura de calcos
tests/                                   pruebas en Node y en navegador
docs/                                    diseño técnico y guía de interfaz
```

## Cómo funciona

La geometría se construye con [manifold-3d](https://github.com/elalish/manifold)
(el motor CSG que también usa OpenSCAD) compilado a WebAssembly, en hilos
aparte para que la interfaz no se congele. Cada cambio produce primero una
vista rápida (~0,1 s) y luego el modelo completo al soltar el control.

El detalle de cada decisión (geometría de la bisagra, cierre autobloqueante,
dimensionado de la junta, impresión inclinada, modo ahorro, calibración,
compartimentos y trabas) está en **[docs/DISENO.md](docs/DISENO.md)**.

## Contribuir

Se agradecen issues y pull requests. Antes de abrir uno:

- Ejecuta `npm test` y, si tocas `src/engine/`, también `npm run test:sweep`.
- Si cambias la interfaz, sigue la
  [guía de interfaz](docs/GUIA-INTERFAZ.md) y pasa `npm run test:ui`.
- Una función nueva añade su caso a `tests/budget.test.mjs` (presupuesto de
  rendimiento).
- Todo texto nuevo de la interfaz va en `src/i18n/locales/es.js` y `en.js`.
- Comentarios y mensajes de commit, en español.

### Añadir un idioma

1. `npm run i18n:new -- fr` crea `src/i18n/locales/fr.js` con todas las
   claves, partiendo del texto en inglés.
2. Tradúcelo con las palabras que usan los makers en ese idioma (las de los
   slicers y los foros: paredes, relleno, brim, voladizo…). Lo que no
   traduzcas se muestra en inglés.
3. Añade una línea en `LOCALES` de `src/i18n/index.js`.
4. `npm run i18n` y `npm test` deben pasar.

### Publicar una versión

Sube `version` en `package.json` y `VERSION` en `src/engine/params.js`,
compila (`npm run build`), escribe sus notas en `docs/releases/vX.Y.Z.md` y
súbelo a `main`. La etiqueta, la release y la página se crean solas.

## Licencia y créditos

[MIT](LICENSE).

Ideas y referencias de la comunidad: la
[Rugged Storage Box de Whity](https://printables.com/model/637028-rugged-storage-box-parametric-and-customizable),
la [Gridfinity Rugged Storage Box](https://www.printables.com/model/757297-gridfinity-rugged-storage-box-parametric-and-custo),
la [Parametric Tough Box](https://www.printables.com/model/731210-parametric-tough-box),
[Gridfinity](https://gridfinity.xyz/) de Zack Freedman y
[gridfinity-rebuilt-openscad](https://github.com/kennetek/gridfinity-rebuilt-openscad),
las [aletas de soporte](https://github.com/gittrahan/support-fins/wiki) de
M. Trahan y las
[Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/)
de Apple. Lista completa en [docs/DISENO.md](docs/DISENO.md#fuentes).
