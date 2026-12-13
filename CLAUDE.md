# CLAUDE.md — Rugged Box

Generador web paramétrico de cajas tipo *rugged box* imprimibles en FDM.
Comentarios y mensajes de commit van **en español**. La interfaz está en
español (idioma de origen), inglés y ruso: ver «Idiomas». Unidades: milímetros y
grados.

## Comandos

```bash
npm run dev          # servidor Vite con recarga (http://localhost:5173)
npm run build        # dist/rugged-box.html: UN archivo autocontenido (doble clic)
npm run test:all     # TODO (npm test + barrido completo) en paralelo: ~2,5 min en vez de ~9; budget al final, solo
npm test             # geometría + cama + montaje real (~2 min)
npm run test:org     # compartimentos (tapa y base, clic o imanes): cierra, abre 0–95°, sin soportes
npm run test:guide   # guía de interfaz: contraste AA, textos, sin alert/confirm, recursos liberados
npm run test:ui      # interfaz en Chromium (tras `npm run build`; se omite si no hay Playwright)
npm run test:calib   # test de holguras: plan adaptativo, probetas imprimibles, resultados y perfiles
npm run test:perf    # memoria WASM (fugas y pico por construcción), reparto A/B, vista rápida y cachés (~3 min)
npm run test:budget  # presupuestos de tiempo por función + línea base (~2 min)
npm run eco:compare  # comparativa del modo ahorro: gramos de laminador, rigidez y tiempo
node tests/budget.test.mjs --update      # guardar la línea base (tests/perf-baseline.json)
npm run test:assembly   # mecánica completa, pasadores montables, puentes ≤ 10 mm, apilado (~45 s)
npm run test:quick   # barrido rápido de tamaños (7 casos, ~15 s)
npm run test:sweep   # barrido completo de 20 a 380 mm (~25 casos, ~30 s–2 min)
npm run renders      # imágenes del README (docs/img/*.webp): `node scripts/renders.mjs sizes gf` solo esas; `--ss=1` borrador rápido. `presentation` es el WebP animado del principio del README (~15 min)
node tests/sweep.test.mjs --chunk=1/3   # trocear en máquinas lentas
node tests/sweep.test.mjs --filter=apil # solo casos cuyo nombre contenga…
```

Los barridos escriben `logs/sweep-<fecha>.log` (detalle por caso, incluido el
registro interno del motor) y `logs/sweep-latest.json` (resumen). **Ejecuta
`npm run test:sweep` (o `npm run test:all`, que lo incluye) antes de cada
commit que toque `src/engine/`.** `test:all` trocea el barrido (`--chunk=k/n`,
casos intercalados; cada trozo con su registro) y deja la salida de cada
prueba en `logs/test-all/`; opciones `--jobs=N`, `--sweep=N`, `--quick`,
`--no-sweep`, `--no-budget`, `--only=a,b`.

## Arquitectura

| Archivo | Responsabilidad |
|---|---|
| `src/engine/params.js` | `DEFAULTS`, `SCHEMA` (la UI se genera de aquí), `derive(P)` → objeto `D` con TODAS las cotas. Función pura. |
| `src/engine/geo.js` | Primitivas sobre manifold-3d, `installGC`/`cleanup` (memoria WASM). |
| `src/engine/seal.js` | `rrOffset(D, d)`: contorno interior desplazado (rectángulo u octógono). Ranuras, lengüetas, junta, `stackLines`. |
| `src/engine/hinge.js`, `latch.js`, `pins.js` | Mecánica. Lado de montaje de cada pasador: `D.hinge.headSide`, `D.latch.headSide` (params.js). |
| `src/engine/pattern.js` | Patrones de tapa, logo SVG, interfaz de apilado. |
| `src/engine/insert.js` | Insertos de la base y de la tapa (`baseInsert`, `lidInsert`: en blanco / con alojamientos + huecos para dedos; mismo núcleo `insertCore`). |
| `src/engine/tilt.js` | Impresión inclinada: bisel de contacto, aletas, detector de voladizos y soportes. |
| `src/engine/engine.js` | Orquestador `build(P, svg, opt)`; ayudas de impresión (`addAids`); registro `D.log`. |
| `src/bedfit.js`, `src/optimizer.js` | Cama: rotación/diagonal/inclinación; optimizador "imprimir plana". |
| `src/content.js` | SVG calcado del contenido (unidades reales, recorte máx. de esquina). |
| `src/packer.js` | Acomodo automático de varios objetos (gravedad sobre rejilla de 1 mm, giros 90/180/270°, huecos para dedos compartibles, prefiere cajas que quepan planas). Pura JS. |
| `src/main.js`, `viewer.js`, `worker.js` | UI, vista three.js (render bajo demanda, vistas estándar), hilo de geometría. Menús «Mostrar» (suelo y grupos de piezas, `partGroup`), «Más» (guardar/abrir JSON `rugged-box-config`, copiar enlace, mis cajas, apariencia, idioma, atajos) y hoja «Exportar». |
| `src/help.js` | Ayuda ampliada: esquemas SVG animados (`FIGS`) de 20–30 ajustes; su texto es `help.<clave>` en cada idioma. |
| `src/style.css`, `docs/GUIA-INTERFAZ.md` | Variables de diseño y componentes; la guía de interfaz (obligatoria, ver abajo). |
| `src/engine/orgLayout.js`, `organizer.js` | Compartimentos en tapa y base: `contentModes(P)` (qué lleva cada mitad), `orgBase(P, lw, side)` (dimensionado, en `derive`), `orgLayout(D, P, side)` → `D.org` (tapa) / `D.orgB` (base): celdas, ejes, tapas interiores, pozos, imanes. Geometría: `orgCavity(D, O, zB)`, `orgMech(D, O)` (bloques, pilares, cortes) y `orgPanel(D, O, p)`. |
| `src/engine/calib.js`, `src/calibProfile.js` | Test de holguras: `calibPlan` (puro), `buildCalibration` (probetas, hilo R), `applyResults` (puro); perfiles persistentes. |
| `src/engineClient.js`, `src/engine/merge.js` | Hilos: A + B (vista rápida `draft`, cada uno media caja: `build(P, svg, { only })`) y R/R2/R3 (modelo completo `preview` y exportación `final`, repartidos por grupos). `mergeResults` une los grupos. |

## Convenciones y trampas conocidas

- **Marco interno**: X = lado LARGO (bisagras en +Y, cierres en −Y), fondo del
  cuerpo de la base en z = 0. Si `innerW > innerL` se modela girado
  (`D.rot90`) y el visor lo gira; el SVG del logo/contenido se rota en
  `svg.js` / `content.js`.
- Cada pieza: `mesh` (marco nativo), `print` (nativo → impresión, columna
  mayor), `instances` (nativo → ensamblaje), `aids` (ayudas ya en impresión).
  La tapa se imprime volteada (`print[5] < 0`: invierte Y).
- **Toda la forma sale de `rrOffset`**: no dibujes contornos con
  `roundRect` directamente o el octógono dejará de propagarse.
- **Bisel de contacto (inclinada)**: NUNCA debe tocar la mecánica →
  `mechanicsKeepOut`. Un bisel sin esa protección recortaba nudillos y
  mejillas (piezas "incompletas o raras").
- Las cotas derivadas que dependan de la impresora se ajustan a líneas/capas
  (`snapW`, `snapH`).
- `baseCache` reutiliza la base: añade a `LID_ONLY` cualquier parámetro nuevo
  que NO afecte a la base (si afecta, no lo añadas). Lo que solo afecta a
  veces va aparte en la clave (`holeComp` con imanes en la base en
  `baseKey`; los `orgB*` que agrandan la caja en `lidKey`). El logo entra
  en `lidKey` con su contenido (`svgSig`).
- El contenido viaja dentro de `P` hacia el worker: `P.contentObjects =
  [{ polys, notches }]` (acomodado por `packer.js`, marco interno). El motor
  no acomoda: solo recorta huecos y huecos para dedos donde le dicen.
  `P.contentPolys` (un objeto) se mantiene por compatibilidad y pruebas.
- La UI se genera de `SCHEMA` (pestaña `tab`, `adv` = tras «Más
  ajustes» de su sección, `hint` = ayuda de una línea sin punto final, `when: (P) =>
  bool` en un ajuste o en un grupo = solo se muestra cuando aplica). No
  añadas controles a mano en `main.js`. `SCHEMA` lleva funciones: no viaja
  a los hilos (solo `P`).
- Las ayudas de impresión (`addAids`) se aplican a base, tapa, insertos y tapas interiores; el
  parámetro `G` describe el contorno y si hay mecánica que proteger.
- Memoria WASM: todo objeto creado se libera en `cleanup()` al final de
  `build`; no guardes `Manifold`/`CrossSection` entre llamadas. En las
  pruebas, un `build()` extra va ANTES de crear tus propios `Manifold`: al
  terminar libera también los tuyos (uso tras liberar = el proceso muere). `installGC`
  envuelve el prototipo REAL de las instancias (no `W.Manifold.prototype`,
  que es otro objeto): si no, nada encadenado se libera (~30 MB por
  reconstrucción, el hilo acaba en "memory access out of bounds").
  `CrossSection.extrude/revolve` se reemplazan porque manifold‑3d no libera
  su vector de polígonos. `tests/perf.test.mjs` vigila la memoria.
- **Pico de memoria** (la memoria WASM nunca se devuelve: cada hilo se queda
  con su máximo): `mark()` / `release(m, keep)` de geo.js liberan antes de
  tiempo lo creado desde una marca. `build` lo hace al acabar cada pieza
  (malla + ayudas hechas) y `addAidsRaw`/tilt.js en cada etapa y en cada
  capa de sus bucles. Reglas: (1) todo lo que se use DESPUÉS de un
  `release` va en `keep` o se creó antes de la marca (H y L se crean antes
  de todas); (2) una caché de geometría que viva toda la construcción se
  marca con `pin()` (p. ej. la forma del octógono en `rrOffset`); (3) usar
  un objeto liberado lanza "Cannot pass deleted object": ejecuta el barrido
  completo tras tocar esto. `tests/mempeak.test.mjs` mide el pico de cada
  caja en un proceso nuevo y tiene presupuesto (205 mm, 18 tapas interiores,
  inclinada: 375 → 145 MB).
- Detector de voladizos (`overhangRegions`): una sección por capa de
  impresión (`step = D.lh`, a media capa, como el slicer; antes 0.6 mm y se
  escapaban voladizos que el slicer sí veía). Las ayudas apoyan a través de
  su holgura (`helperGap` = hueco de las aletas). Las tiras de cada capa se
  filtran contra lo que sobresale respecto a 5 capas más abajo (ahí una
  pendiente da tiras 5× más anchas; < lw/2 = escalón de una capa o ruido) y
  se agrupan en ZONAS (capas seguidas a ≤ una tolerancia de capa): una isla
  siempre se soporta; un labio pegado más estrecho que `lipW` (≥ 1.5 mm,
  2 líneas) o una zona de < 3 mm², no. Antes se borraba todo lo de < lw/2 por
  capa y con boquilla gruesa no veía caras de hasta ~70°. Devuelve `z` = base
  de la capa (el soporte acaba en límite de capa). El barrido comprueba lo
  que queda igual, capa a capa.
- Aletas: dientes de UNA línea que se quedan a `toothGap` (0.1) de la pieza;
  holgura medida en todo el grueso de la aleta; ni aleta ni pie tocan la
  huella de las 2 primeras capas (+ 1 línea); celosía con cuellos ≥ 4 líneas.
  Regiones flotantes (aviso «floating regions» de Orca): la sombra se calcula
  sobre la aleta ya recortada (`shadowBelow(Pw)`), solo se quitan rombos
  ENTEROS de la celosía (los recortados dejaban puntas de nudo colgando),
  los dientes se quedan solo si tocan su aleta y, de cada capa del pie, solo
  los trozos que llegan a la cama.
- Insertos inclinados: el chaflán de su borde de apoyo (y la pared que lo
  sigue por dentro) queda horizontal en un extremo; `addAidsRaw` quita esa
  ceja (rebaje / pared recta) en vez de soportarla.
- Soportes de voladizos (`overhangSupports`): las tiras de capas seguidas
  que se tocan se agrupan en UNA columna (hasta 2 líneas de alto) y la resta
  de la pieza la escalona; si el voladizo empieza en la 2.ª capa, una capa
  pegada debajo. Cada columna apoya en la pieza si esta cubre ≥ 90 % de su
  huella por debajo del voladizo (`landing`); si no, en la cama. Ancho mínimo
  4 líneas y alto ≤ 12 × ancho (se engorda), pie ensanchado si es alta;
  holgura XY ≥ 0.6·lw y rejilla ≥ 5·lw. La holgura con la pieza se
  resta en seis pasos evaluados (no la unión de seis copias casi iguales) y
  el aligerado es UN hueco (el soporte bajado 2 capas ∩ celdas de la
  rejilla), no rejilla + piel + pie unidos: mismas caras coincidentes =
  doble de tiempo y +95 MB.
- Calidades: `draft` (vista rápida: `D.seg` 20, sin `criticalLayers` ni
  `addAids`), `preview` (40) y `final` (96). Lo que se omita en `draft` debe
  ser un detalle que llega con el modelo completo, nunca mecánica.
- Grupos de `build(…, { only })`: A = base, junta, inserto de la base,
  tapas interiores de la TAPA; B = tapa, cierre, pasadores, tapones, inserto
  de la tapa, tapas interiores de la BASE (cada hilo lleva una mitad y las
  tapas interiores de la otra: van parejos). Una pieza nueva
  va en uno de los dos (si no, la vista rápida no la muestra) y la prueba de
  reparto de `perf.test.mjs` comprueba que A + B = completo.
- Cachés en engine.js: `baseCache` (LID_ONLY), `lidCache` (todo salvo
  NOT_LID: contenido, insertos, ayudas), `solidMemo` (inserto, tapas
  interiores, relieve de la tapa; SIEMPRE devuelve el sólido rehecho desde la
  malla guardada, para que acierto y fallo den la misma triangulación),
  `aidsMemo` (huella de la malla + `AID_KEYS`) y `critMemo`. Si una pieza
  empieza a leer un parámetro nuevo, revisa LID_ONLY / NOT_LID / su clave:
  `perf.test.mjs` prueba cada parámetro de esas listas.
- El modelo completo ('preview') y la exportación ('final') se reparten en
  dos hilos (R: grupo A, R2: grupo B) si `navigator.hardwareConcurrency ≥ 4`
  y en tres con ≥ 6 núcleos (R3: grupo C = tapas interiores de compartimentos,
  `build(..., { split3: true })`; sin `split3` van en A/B como siempre).
- Entrega progresiva (`progressive` en worker.js): primero
  `build(..., { noAids: true })` (las piezas cuyas ayudas no están en
  `aidsMemo` salen con `aids: []` y `aidsPending`) y, si hace falta, la pasada
  completa. main.js pinta el parcial con `shown.lvl = 1` y lo sustituye el
  completo (`lvl = 2`). No se reutiliza el sólido entre pasadas: rehecho desde
  la malla cambia la triangulación y los soportes ya no serían idénticos.
- Reparto en placas: `arrangePlates(items, bed, mode)` en bedfit.js con
  `P.plateMode` (compact | color | material | balanced | single). Es un
  parámetro de vista: está en `LAYOUT_KEYS` de main.js, no se manda al motor y
  cambiarlo solo recoloca (`relayout`). La vista «Placas» y la exportación
  usan el mismo `computeLayout`.
- Color de cada pieza: `src/colors.js` (`BASE_COLORS`, `PALETTE`, `partGroup`).
  Va por grupo del menú «Mostrar» y se guarda en `P.partColors` como texto
  con solo los cambios («lid=d32f2f;base=1f1f1f»), que también es de
  `LAYOUT_KEYS`: `recolor()` pinta el visor (`viewer.setColors`) sin
  recalcular y, con placas «Por color», rehace el reparto. Los STL no llevan
  color; el LEEME anota los elegidos.
- **Rendimiento de cada función nueva**: añade su entrada en `FEATURES` de
  `tests/budget.test.mjs` (con presupuesto de vista rápida, cambio de tapa,
  cambio de contenido y modelo completo, en ms de la máquina de referencia),
  ejecuta `node tests/budget.test.mjs --update` y sube
  `tests/perf-baseline.json` en el mismo commit. La prueba falla si se pasa
  del presupuesto o empeora > 50 % frente a la línea base.
- **Modo ahorro** (`eco`, `ecoParams` en params.js): solo transforma
  parámetros que REDUCEN material (pared 4 líneas ≥ 1.6, fondo/techo 5–6
  capas, banda ≤ 2.4 pero con ≥ 2 líneas a cada lado de la ranura, sin
  nervios de esquina, grabado con piel mínima bajo las celdas (`_ecoEngrave`; antes relieve: dejaba la cara colgando), inserto y organizador
  finos). Nunca toca mecánica ni holguras; con `eco: false` es la identidad.
  `ecoDesign`: 'min' | 'rib' (ligero) | 'ribStiff' (rígido) → `P._ecoRib`,
  piel de 3 líneas y `D.wallRibs` (params.js `wallRibs`/`ribbedI`; geometría
  `wallRibZone`/`wallRibAxes` en engine.js). Los nervios no salen de rr(F),
  evitan esquinas, mecánica ± (2.5 + bo) y un tubo alrededor de cada eje.
  Con apilable cae a mínimos.
- `src/engine/estimate.js`: gramos de laminador (perímetros, capas sólidas,
  relleno, capa a capa) y minutos aproximados. Úsalo (no el volumen
  macizo) para comparar diseños; `tests/estimate.test.mjs` lo valida.
- **Inclinada = autosoportada**: `tiltChoose` solo prueba 42–48°
  (`TILT_MIN`/`TILT_MAX`, bedfit.js) y, con mecánica, solo el eje Y; si no
  cabe, no se inclina (lo registra `D.log`). `addAidsRaw` adapta el extremo
  que baja: banda en escuadra (su chaflán sería un techo; `contactCut` busca
  la cavidad sin ese relleno, `RB`), sin chaflán interior, y con `D.tilted`
  no hay ranura en V de contracción (`masked: 'tilted'`). La arista
  exterior de esa banda en escuadra es una línea horizontal: la sostienen
  columnas de 2 líneas cada ≤ 8 mm hasta el borde que apoya (apilable: se
  queda el chaflán). Los nervios de pared y de esquina bajan a 45° salvo en
  ese extremo (`downEndX`), donde llegan enteros a la cama. Si la mecánica
  entra en la zona del bisel de los lados largos, solo se biselan los
  extremos (la tira respetada colgaría). `anchorBevelTips` pone un pilar de
  pocas capas bajo las puntas que empiezan en el aire en los primeros 3 mm
  (los nervios del pie apilable, separados de la pared por su canal):
  quitarlas dejaba fondos planos que pedían soporte. Apilable: el bisel del
  borde superior de la tapa separaba la pared de las mejillas del cierre;
  se rellena ese hueco (`cheekFill`). Un bloque que sale de la pared con
  cara plana arriba/abajo y extremo vertical forma, al inclinar, una QUILLA:
  dos caras a 45° que se juntan en una arista horizontal en ménsula (Orca le
  pone soporte aunque no haya islas). Por eso, si la tapa se inclina
  (`D.tiltLid`, que predice `build` con la huella y el alto de la tapa: con
  la caja demasiado grande para la cama se queda plana), sus mejillas del
  cierre son cartelas a 45° desde la pared y el extremo +X del retén se
  recorta en planta; y la base inclinada lleva `lugFoot` (latch.js): placa
  bajo el hueco del barril que une las orejetas y cuña fina 1.5:1 en el
  extremo exterior. Las pruebas que rehacen `latches(D)` copian
  `D.tiltLid = r.D.tiltLid`. En automático,
  inclinada = pasadores de filamento (`P._tilted` en `derive`); en M/L con
  filamento el eje conserva la palanca del pasador impreso (`D.rkLever`):
  más cerca, la lengüeta rozaba la ranura al abrir con holguras justas. El
  barrido exige 42–48° sobre Y, ≤ 500 mm³ de soportes en base y tapa y
  ninguna isla que empiece en el aire (≥ lw²/2) en pieza + ayudas.
- **Holguras = perfil de la impresora** (`CAL_KEYS` en calib.js: filClr,
  clearance (Ø3), clearanceL (Ø5, se interpola por diámetro), tiltAdd,
  holeComp, sealClr, axialGap, stackClr, latchPre, insertTol, pocketTol).
  Cada probeta reproduce su unión EN LA ORIENTACIÓN DE IMPRESIÓN de la caja
  (tabla al principio de calib.js). `build` predice con `fitsFlat` si la
  caja irá inclinada y re-deriva con `P._tilted` → `D.tilted`/`D.tiltAdd`
  solo en agujeros de bisagra y orejetas (el barril del cierre, pieza suelta
  de lado, no). Las pruebas que comparan con `derive` deben usar el mismo
  `_tilted` que el motor (ver sweep).
  Sus valores vienen del perfil activo, no de los parámetros guardados de la
  caja ni del enlace. Una holgura nueva: añádela a `CAL_KEYS`/`CAL_LIMITS`,
  al grupo "Calibración de holguras" del SCHEMA (`cal: true`) y, si se puede
  medir, a `calibPlan`/`applyResults`. Usa `D.filClr` (filamento), `D.clr`
  (pasador impreso), `D.sealClr` (lengüeta), `D.sclr` (apilado): no
  reutilices una para otra cosa.
- **Contenido de cada mitad**: `D.content = { base, lid }` con 'off' |
  'blank' | 'pockets' | 'org' (de `insertMode` y `lidMode`; los antiguos
  `lidOrg`/`insertLid` se siguen aceptando y `migrate` los convierte). OJO:
  `D.fill` es el llenado de la junta, no esto.
- **Compartimentos en la base** (`D.orgB`): es el organizador de la tapa
  calculado en el "marco de tapa" y girado 180° sobre el eje X del plano de
  unión (`orgFlip(D)`: y → −y, z → 2·Hb − z). TODO lo de organizer.js y
  orgLayout.js se escribe una sola vez en el marco de tapa; nunca dupliques
  código "para la base". Sus tapas interiores usan la misma malla e
  impresión, con `side: 'base'`, clave `orgPanelB{k}`, instancias
  `T(z0)·orgFlip·T(dx,dy)` y eje reflejado; el visor no les aplica el giro
  de la tapa. Las pruebas llevan la base al marco de tapa con el mismo giro.
  Con placa Gridfinity en la base no hay compartimentos (aviso).
- **Traba magnética** (`orgLatch: 'magnet'`, `magnetD`, `magnetH`; cotas en
  `MAG`): parejas de imanes cara con cara a 0.4 mm, uno en un pilar del
  cuerpo (`O.magnets`, sobre un divisor o en la esquina junto al borde
  libre, tras la ranura de desacople) y otro en un resalte de la tapa
  interior (`p.magnets`). Alojamiento ciego con 6 nervios y chaflán
  (`magnetPocket`, se construye una vez y se copia; en `draft`, cilindro
  liso). El resalte y su hueco no pasan de la cara del carril ni del divisor
  vecino (`m.yc`, `m.xa/xb`): si no, adelgazan la pared de al lado. Reparto
  simétrico respecto a la pestaña. Sin sitio → `O.magnetWarn` y clic.
  Cantidad por tapa interior: `magnetCount` (0 = automático). La sugerencia
  sale de `magnetPull(d, h)` (fuerza estimada de una pareja) y `coverLoad`
  (celdas medio llenas de tornillería); `O.magnetInfo` lo resume para la
  interfaz y avisa si lo pedido no cabe. Son estimaciones: dilo así.
- **Traba mecánica** (`orgLatch: 'snap'`): resaltes de fricción en los
  faldones (±X) más un RETÉN en el borde libre (`detentSpots`,
  `O.detI`/`O.detK`): resalte a 45° en la cara +Y del faldón que salta a una
  muesca en V de la pared exterior y queda sin tensión. Solo en tapas
  interiores cuyo borde libre da a la pared exterior (un carril intermedio
  lleva el canal del eje siguiente: no admite muesca). Nervio de agarre
  bajo la pestaña, dentro del pozo.
- Las tapas interiores pasan por `addAids` como las demás piezas (impresión
  centrada; orejas, o inclinada con aletas y soportes). `G.noCut`: sin
  bisel de contacto (una placa fina apoya en su canto).
- **Junta de cordón** (`sealMode: 'cord'`): filamento TPU Ø1.75 crudo;
  `D.gap` = Ø·(1 − c), `D.gw` para llenar ≤ 85 %, sin pieza `gasket`;
  `D.cord.length` (grupo A) = perímetro del eje de la ranura + 1 %.
- La cuadrícula de celdas va sobre una rejilla de 0.01 mm desde la misma
  esquina (orgLayout): así las tapas interiores iguales tienen la MISMA
  firma y se agrupan. No metas medias centésimas (p. ej. `wd / 2` sin
  redondear) en posiciones de tapas, bloques o pozos.
- En `D` solo van datos (se serializa a JSON): nada de objetos WASM. Las
  celdas guardan `c.wells`/`c.mags` (índices y posiciones), no secciones.
- **Organizador**: con la caja cerrada las celdas se abren hacia la base y
  las tapas interiores (`orgPanel`) van entre `D.org.zp0` y `zp1`,
  por encima del borde (`g0`). Bisagra de PIVOTES: eje Ø3 (holgura P3) en el
  borde de la tapa interior, cuyos extremos (`p.ax0/ax1`, caras `p.pivots`)
  entran `ORG.pinE` en agujeros cerrados en gota de bloques de pivote
  (`D.org.blocks`: de pared, con `s` = ±1, o `mid` entre celdas). Montaje:
  ranura desde +Y de `pinE − lip` + embocadura a 45° en planta; el canal del
  eje en el carril está abierto hacia +Y (la tapa interior se desliza). Los
  agujeros y ranuras se restan a toda la tapa (el pivote sobresale de zp1).
  Pozos para el dedo (`D.org.wells`) dentro de la huella de cada tapa
  interior y del interior (en octógono se corren hacia el centro); las
  celdas que pisan (`c.wells`) se recortan con un divisor
  alrededor y su fondo inclinado se hace sin la muesca y luego se resta.
  Ranura de desacople `O.gap` (1 línea) entre divisores/carriles y la pared,
  de zp1 a zi − 0.6; las esquinas de celda contra la pared, en ángulo recto.
  En octógono, lo que queda fuera de la cuerda a la altura del eje se
  rellena (`cell.lim`). Para probar choques usa `_orgNoSnap` (la
  interferencia del resalte de clic es a propósito). Tapas interiores
  agrupadas por firma (engine.js): si añades algo que distinga dos tapas
  (pozos ajenos, muescas), inclúyelo en la firma o se reutilizará la geometría
  equivocada.
- **Orejas anti‑warping** (`earsDetached`): separadas de la huella de las
  dos primeras capas por `max(0.4, lw)` y unidas con 3 puentes de 1 capa
  perpendiculares al contorno. No las fundas con la pieza.
- **Calibración parcial**: `calibPlan(P, { only: [ids] })` o `{ onlyKeys }`;
  `applyResults` devuelve `retestIds` (probetas fuera de rango) y la UI
  genera el test solo con esas.
- `frustum(a, z0, b, z1)` es una ENVOLVENTE CONVEXA: solo para secciones
  convexas (offsets de `rrOffset`). Para chaflanes de formas cualquiera
  (alojamientos de insertos) usa `steppedChamfer`. El frustum se comía la
  cubierta entre alojamientos.
- **Línea de contracción** (`criticalLayers` → ranura en V `vGroove`): la V
  se coloca en la caída de área (fondo → paredes). Con fondos/techos finos
  (modo ahorro) la línea cae a ~1 mm de la cama: la V se sube lo justo para
  no tocar el chaflán del borde (+1 capa) si la línea sigue dentro de ella.
  Profundidad `D.shadowV` = min(0.5, t − 0.9): la pared detrás conserva 2
  líneas.
- **Sin soportes**: toda pieza plana debe quedar con puentes ≤ `D.maxBridge`
  (10 mm, límite de Orca/Bambu). La tapa se imprime boca abajo: cualquier
  cavidad de su cara superior es un techo → `limitBridges` en pattern.js.
- **Mecánica completa**: cualquier recorte global de la base o la tapa
  (pie de apilado, biseles, envolventes) puede comerse bisagras y cierres SIN
  provocar colisiones, así que las pruebas de choque no lo ven. `mechChecks`
  exige que todo lo que la mecánica tiene por fuera de la banda esté entero.
  El apilado ya no recorta la base por fuera: la pared baja recta.
- **Espesor mínimo**: nada por debajo de 2 líneas. Las membranas cortas en
  un sentido y largas en otro (techo del hueco del barril bajo la ranura de
  la junta, `D.mem` ≥ 1.2 mm) solo se ven en el corte longitudinal adecuado:
  `thicknessChecks` corta en XY, YZ y XZ. El laberinto doble solo se usa si
  cabe con paredes y puntas de lengüeta de 2 líneas; si no, una ranura.
- **Agujeros verticales de piezas sueltas** (cierre, tapones) salen más
  pequeños: usa `D.latchBoreD` / `D.capHoleD`, que ya incluyen `D.holeComp`.
  Los agujeros de base y tapa son horizontales (teardrop) y no la llevan.
- Clases de tamaño en `MECH` (params.js): XS < 50 mm, S < 90, M < 200, L.
  Las cotas de la mecánica que dependen de la clase (`rkWall`, `rlWall`, `tl`,
  `hGap`, `hh`, `bandHlMin`, `kd0`) se leen con `Mx.x ?? valor de S/M/L`.
- **Montaje real**: un pasador/tapón no solo debe no solaparse; tiene que
  poder llegar a su sitio. Ver `tests/lib/assembly.mjs` (`pinChecks`). La
  cabeza del pasador impreso va en `headSide` (params.js); con `side > 0` la
  instancia se gira 180° en Z.
- **Gridfinity**: dos interruptores independientes, `gfFeet` (pies, rejilla
  sobre el contorno EXTERIOR → `D.gfFeetCells`) y `gfPlate` (placa interior,
  contorno interior → `D.gfCells`, `D.gfNx/gfNy`); se pueden combinar. El
  antiguo `gridfinity: 'off'|'baseplate'|'feet'` lo convierte `migrate` y
  `gfWant(P)` lo sigue aceptando. `gfUnits` (> 0) re-deriva `D.Hb` para
  bins de N·7 mm (+ `GF_LIP` 4.4 si `gfLip`) que apoyan en el fondo de los
  huecos (`floorTop − gbH`) con `GF_TOP_CLR` de margen; la base sola aloja
  el bin (el hueco de la tapa no cuenta, tampoco en `inner.gridfinity.units`).
  Con pies, el fondo fuera de la rejilla sube a 45° desde ellos:
  `gridfinityEnvelope` (celdas de 42 crecidas a inglete) recorta la carcasa,
  la banda y los nervios (NO la mecánica: la recortaría). `derive` amplía
  `D.fc` (búsqueda binaria; con placa, tope = distancia de las celdas al
  contorno) para dejar ≥ 1.2 mm de suelo sobre el chaflán, engruesa el
  suelo si no basta (`snap.gfFloor`) y sube `DbMin` para que las orejetas
  nazcan por encima del chaflán (`gfCut`). La tapa conserva el chaflán del
  usuario (`fcUser`). **Columnas y filas** (`gfCols` a lo largo = `innerL`,
  `gfRows` a lo ancho = `innerW`; 0 = libre): `gfGridSize(P)` da el interior
  (placa: N·42 + 0.5; solo pies: la caja ENTERA cabe en N·42 − 0.5, se
  ajusta derivando unas veces) y `derive` lo aplica al principio
  (`snap.gfCols/gfRows`). La interfaz lo copia a `innerL`/`innerW`
  (`syncGfGrid` en main.js) para que acomodo y logo vean la misma caja; con
  la rejilla fijada, Largo/Ancho se ocultan.
- **Huella Gridfinity** (pies): la caja ocupa en la placa base las celdas que
  cubre ENTERA, banda de la junta, bisagras y cierres incluidos
  (`gfReach(D)`: ±X = Li/2 + F, +Y = bisagra ya + rk, −Y = cierre sh + 1.2),
  como un bin de N·42 − 0.5: no invade las celdas vecinas. `D.gfFoot` = { nx,
  ny, yc (centro en Y: bisagra y cierre no salen igual), cols, rows }. Lleva
  pie cada celda de esa rejilla cuyo centro queda a < 8 mm fuera de la pared;
  los del borde se recortan por la pared (`rr(t)`). `gridfinityEnvelope`
  recorta cada celda por la pared (lo de fuera, nervios de esquina y banda,
  sube a 45° desde ella) y redondea (r 4, como el pie) las esquinas que dan al
  borde de la rejilla; el `env` de `derive` usa la misma forma. Con placa
  interior la caja ocupa más celdas de las que tiene dentro (lo dice el
  resumen: `info.gfFoot`). El barrido comprueba la huella con todas las piezas.
- **Apilado Gridfinity** (`gfStackOn(P)`: apilable + pies, o `stackRibs:
  'gridfinity'`; `migrate` y `linkGfStack` en main.js mantienen las dos cosas
  a la par): `D.gfStack`, con `D.stack = false` (ni marco ni pie clásico).
  La rejilla es una PIEZA APARTE (`gfTop`, grupo B, `gridfinityTop`): placa
  base abierta del contorno `rr(t)` de la tapa, alto `gsH`, con un hueco
  estándar por celda de los pies (boca a `gsS`, 0.65 de holgura bajo el pie).
  Se imprime boca abajo: perfiles a 45° y sin techos (los nervios dentro de
  los huecos, de 7.7.0, impedían usar bins normales). Se ancla con espigas
  Ø4 (`D.gsPeg`, `D.gsPegs`: en lo macizo de la rejilla, una hacia cada
  esquina) en agujeros ciegos de la cara de la tapa (`lidRelief`); el techo
  sube si no deja 1 mm bajo ellos (`snap.gfTopRoof`). Los pies de la base son
  estándar. La caja de arriba asienta a `gsSeat` sobre la cara de la tapa
  (0.25 bajo la boca + 0.03 por el facetado), y también un bin estándar en
  cada celda entera (lo comprueba el barrido). En la vista va con la tapa
  (viewer.js) y en el grupo de color de la tapa. Sin celdas de pies no apila
  (`warn.gfStackNone`).
  **Trozos**: con una sola fila o columna la tapa es más estrecha que un
  hueco y los huecos parten la rejilla. `derive` busca los trozos (planta de
  la cara de abajo, huecos de 36.3; cuellos de < 2 líneas no unen) y da a
  cada uno ≥ 2 espigas: las Ø4 de siempre o, en un trozo estrecho, dos Ø3
  alineadas (`D.gsPegS`, entrada `[x, y, 3]`). Una sola espiga lo dejaría
  girar, y una hexagonal de 4 mm gira libre en su agujero con holgura. Los
  trozos sin sitio para dos se descartan (`gridfinityTop` los quita); sin
  ninguno, sin rejilla (`warn.gfStackNarrow`). `D.gsPieces` = trozos. En el eje
  estrecho nada sujeta la caja de arriba: se acepta (un reborde la haría
  incompatible con otros accesorios Gridfinity; probado en 7.8.2 y retirado).
- **Nervios de apilado** (`stackRibs`): `D.stackRibs.mode` 'lines' |
  'pattern'. `stackRibSection(D, P)` (pattern.js) da la MISMA sección a la
  tapa (nervios) y a la base de encima (ranuras = nervios + (gwS − rw)/2;
  islas del pie de < 2 líneas fuera). Con 'pattern' la base depende del
  patrón: `baseKey` añade sus parámetros. `limitBridges` garantiza que
  ningún hueco entre nervios pase de `maxBridge`.
- Evita importaciones circulares (p. ej. `pattern.js` ↔ `engine.js`): las
  utilidades compartidas van en `seal.js` o `geo.js`.

## Guía de interfaz

`docs/GUIA-INTERFAZ.md` (filosofía de las *Human Interface Guidelines* de
Apple). Fija seis **reglas firmes** y deja libre el resto del diseño, siempre
que sea coherente y quede escrito en la guía:

1. **Offline y privada**: nada se sube; un solo archivo.
2. **Nada se pierde**: un rediseño mueve funciones, no las quita.
3. **Deshacer siempre** (`remember()` ANTES de cambiar `state.P`); lo
   reversible no pregunta (se hace + «Deshacer»); lo irreversible con
   `sheet()`. **Prohibido `alert`/`confirm`/`prompt`**.
4. **Accesible**: teclado y foco visible, nombre accesible, 44 px con el
   dedo, claro/oscuro, movimiento reducido, contraste AA, sin
   desplazamiento horizontal en 390 px.
5. **Ligera**: render bajo demanda, geometría en hilos y **todo lo que se
   crea se libera** (diálogos, menús, temporizadores, URLs, geometrías;
   historial con tope).
6. **Tres idiomas**: textos con `t()` en `es`, `en` y `ru`.

Estructura actual: barra de ventana unificada (vistas, deshacer, buscar,
pantalla completa, menú «Más», «Exportar…»), inspector a la izquierda
(`#params`: buscador, pestañas de icono, secciones con «Más ajustes» propio,
marca de cambiado y restablecer por ajuste), visor con barra de vista y
tarjeta de resultado (`#info`, a la derecha, con índice de mosaicos de
detalle) flotantes, asas de anchura y hoja de exportación. Impresoras en
`BED_PRESETS` (params.js) con `kind` (corexy | bedslinger | custom); el
icono de la pestaña «Impresión» se compone con `kind` y los rasgos de
`PRINTER_LOOK` (main.js: marco, cabezales, unidad multicolor). Impresora
nueva = su entrada en los dos. Colores solo como variables
de `:root` con `light-dark()`.

Cifras en los textos: `fmtN`/`mm()`/`dims()` de `src/i18n/index.js`
(separador decimal del idioma y espacio duro antes de la unidad).
`tests/ui-guide.test.mjs` y `tests/ui.e2e.mjs` (asidero `window.__rugged`)
comprueban las reglas firmes; un ajuste nuevo debe pasar ambos.

## Idiomas (i18n)

- **Español = origen.** Textos de ajustes (label, hint, opciones) en
  `SCHEMA` (`params.js`); el resto en `src/i18n/locales/es.js`. Cada idioma
  es un archivo en `locales/` y una línea en `LOCALES` (`src/i18n/index.js`).
  Si falta una clave: idioma actual → inglés → español.
- **El motor no escribe frases.** Avisos, ajustes automáticos, cambios del
  modo ahorro, nombres de pieza y textos de calibración son mensajes
  `Msg('clave', {datos})` (`src/i18n/msg.js`; en el motor se importa como
  `M as Msg` porque `M` es Manifold). La interfaz los escribe con `tm()`.
  Así el idioma cambia sin recalcular y las cachés no dependen del idioma.
- **La interfaz** usa `t('clave', {datos})`; textos fijos de `index.html`
  con `data-i18n`, `data-i18n-title`, `data-i18n-aria`. Nada de frases
  escritas a mano en `main.js` (lo comprueba `ui-guide`).
- **Texto nuevo = clave en `es.js`, `en.js` y `ru.js`** (ajuste nuevo: solo su
  traducción `s.<grupo>.<k>` en `en.js`; cada grupo de SCHEMA tiene `id`).
  Valores: texto con huecos `{x}` o función `(p, h) => …` para plurales y
  frases opcionales (`h.pl`, `h.list`, `h.mm`, `h.dims`, `h.tm`).
- **Vocabulario del hobby**: el de los slicers y foros (`docs/GUIA-INTERFAZ.md`,
  «Idiomas»). En español: slicer, tolerancia, pieza de prueba, paredes,
  relleno, brim/raft, mouse ears. En inglés: lid, latch, hinge, knuckles,
  clearance, walls, infill, overhang, bridge…
- `npm run i18n` comprueba claves, huecos y claves usadas; `npm run i18n:new
  -- fr` crea la plantilla de un idioma nuevo. El registro técnico
  (`D.log`) sigue en español: es para depurar.

## Criterios de validación (los comprueba el barrido)

1. Piezas con malla válida y un solo sólido (la junta dividida admite 2 tiras).
2. Caja cerrada sin interferencias; apertura 0–180° y cierres 0–80° sin choques.
3. Inclinada: 42–48° sobre Y, base y tapa sin soportes (≤ 500 mm³),
   mecánica intacta y sin voladizos > 50° sin soporte (insertos incluidos); ninguna ayuda se mete en la pieza y ninguna columna de soporte
   pasa de 14 × su ancho (también con boquilla de 0.8 y capa de 0.4); capa a
   capa, ni la pieza ni sus ayudas tienen regiones flotantes.
4. Apilable: asienta sin interferencia y bloquea ±0.6 mm en X e Y, también
   con bases poco profundas.
5. Insertos: sin interferencia con la caja ni con el contenido.
6. Pasadores y tapones: no se solapan con la caja, la tapa abre sin tocarlos,
   tienen camino de montaje libre y el filamento entra recto.
7. Piezas planas: ningún puente/voladizo más ancho que `maxBridge` y ninguna
   ménsula a 90° en el borde (zona sin apoyo que toca el contorno de la capa;
   p. ej. la tapa en relieve, impresa boca abajo, debe apoyar todo su contorno).
8. Mecánica completa en base y tapa (`mechChecks`).
9. Espesor mínimo de 2 líneas (0.9 mm) en base y tapa, lengüetas incluidas
   (`thicknessChecks`: cortes XY, YZ por la mecánica y XZ por la banda).
10. Piezas sueltas: agujero del cierre con holgura + `holeComp` y chaflán en
   las dos caras; tapón tipo pinza (`printFitChecks`).
11. Rendimiento (`perf.test.mjs` + `mempeak.test.mjs` + `budget.test.mjs`):
   la memoria WASM no crece al reconstruir y su pico por construcción cumple
   su presupuesto, A + B = build completo, la vista rápida da piezas
   válidas, las cachés (base, tapa, ayudas) devuelven lo mismo que
   recalcular y cada función cumple su presupuesto de tiempo.
12. Test de holguras (`calib.test.mjs`): universal = siempre 8 probetas;
   "esta caja" se adapta y su valor central es la cota real; probetas
   válidas, en la orientación de su unión, sin voladizos > 50°, < 30 g; los
   resultados (B/F conservan el diámetro medido, P desplaza Ø3/Ø5) se
   aplican y persisten. El barrido incluye perfiles extremos, también en
   cajas inclinadas.
13. Compartimentos, en la tapa, en la base o en las dos
   (`organizer.test.mjs` + casos del barrido): celdas ≥ lo pedido, cerrada
   sin solapes con tapa/base/inserto/otras tapas interiores, cada tapa
   interior abre 0–95° sin chocar, clic del eje y del faldón, pozos dentro
   del interior, sin voladizos > 50°, cabe en la cama, sin piezas sueltas.
14. Modo ahorro (casos "ahorro" y "nervado" del barrido): mismos criterios
   1–13 con pared, fondo y techo mínimos o piel nervada.
15. Traba magnética: alojamientos del diámetro y alto pedidos en cuerpo y
   tapa interior, libres para el imán, con nervios, pared ≥ 2 líneas y piel
   bajo el imán; caras a 0.4 mm; reparto simétrico; sin resaltes de clic.
16. Junta de cordón: sin pieza de junta, compresión 10–40 %, llenado
   ≤ 95 %, longitud a cortar coherente con el perímetro.
17. Interfaz (`ui-guide.test.mjs`, `ui.e2e.mjs`): las reglas firmes
   medibles, y ni el visor, ni el documento, ni la memoria de JS crecen
   tras 24 cambios completos.

## Repositorio

Git, rama `main`, remoto `origin` en GitHub
(`Parra0713/parametric-rugged-box`). Mensajes de commit en español, de una línea, cortos y en tono
natural, sin líneas Co-Authored-By ni enlaces a sesiones. No se
suben `node_modules/`, `scratch/`, `logs/` ni archivos de entorno o claves
(ver `.gitignore`). `dist/rugged-box.html` SÍ se sube (es la app lista para
usar): compílala (`npm run build`) en el mismo commit que cambie `src/`.
Publicación: `.github/workflows/pages.yml` copia `dist/rugged-box.html` a
GitHub Pages en cada push que la cambie; `release.yml` crea la etiqueta y
la release (con la app adjunta) al llegar a `main` unas notas nuevas en
`docs/releases/vX.Y.Z.md` (versión de `package.json`; escritas en tono
natural, sin aire de IA). También con una etiqueta `vX.Y.Z` o a mano desde
Actions. Desde la nube no se pueden subir etiquetas: basta con las notas.
