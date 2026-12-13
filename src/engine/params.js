/**
 * params.js — Parámetros de usuario, esquema de la interfaz y derivación de
 * todas las cotas internas de la caja.
 *
 * Filosofía:
 *   - El usuario define el ESPACIO ÚTIL INTERIOR de la base y de la tapa (lo
 *     que importa para los insertos). Todo lo exterior se calcula a partir de él.
 *   - `derive()` es una función pura: devuelve un objeto `D` con TODAS las
 *     cotas finales. La geometría solo lee de `D`; la interfaz muestra
 *     exactamente las mismas cifras con las que se modela.
 *   - Marco interno: X = lado LARGO (bisagras detrás, cierres delante). Si el
 *     usuario pide un ancho mayor que el largo, se modela girado y `D.rot90`
 *     indica al visor/exportador que lo devuelva a su orientación.
 *
 * Unidades: milímetros y grados.
 */

import { orgBase, orgLayout, contentModes } from './orgLayout.js';
import { M as Msg } from '../i18n/msg.js';

export { contentModes };

/** Versión de la aplicación (la misma que package.json; va en el LEEME y en el registro). */
export const VERSION = '7.8.3';

/* ------------------------------------------------------------------------ */
/*  Valores por defecto                                                     */
/* ------------------------------------------------------------------------ */

export const DEFAULTS = {
  // --- Espacio interior útil ---
  innerL: 120,          // largo interior
  innerW: 80,           // ancho interior
  baseDepth: 35,        // profundidad interior de la base
  lidDepth: 15,         // profundidad interior de la tapa
  lidMin: false,        // tapa lo más plana posible (objetos a ras del borde)
  innerR: 3,            // radio de las esquinas interiores (inner_corner_radius)
  cornerCut: 0,         // recorte de esquinas a 45° (octógono alargado), 0 = rectángulo

  // --- Ahorro de material ---
  eco: false,           // modo ahorro: mínimos seguros, misma mecánica y cierre
  ecoDesign: 'min',     // 'min' (mismo diseño, mínimos) | 'rib' (piel fina + nervios)

  // --- Pared y fondos ---
  wall: 2.7,            // espesor de pared (6 líneas de 0.45 mm)
  floor: 2.0,           // espesor del fondo de la base
  top: 2.0,             // espesor del techo de la tapa
  bandH: 5,             // altura mínima de la banda de unión
  bandProud: 0,         // vuelo de la banda sobre la pared (0 = automático)
  cornerRibs: true,     // nervios/parachoques verticales en las esquinas

  // --- Mecánica ---
  sizeClass: 'auto',    // 'auto' | 'XS' | 'S' | 'M' | 'L'
  pinMode: 'auto',      // 'auto' | 'filament' | 'printed'
  clearance: 0.25,      // holgura radial pasador impreso ↔ agujero horizontal (bisagra, orejetas), Ø ≤ 3
  clearanceL: 0.25,     // ídem para pasador grande Ø ≥ 5 (entre Ø3 y Ø5 se interpola)
  tiltAdd: 0,           // holgura extra por lado de los agujeros si la pieza se imprime inclinada
  latchPre: 0.15,       // precarga del gancho del cierre sobre el retén
  filClr: 0.125,        // holgura radial filamento 1.75 ↔ agujero horizontal (agujero 2.0)
  axialGap: 0.4,        // holgura axial entre nudillos/orejetas
  sealClr: 0.25,        // holgura por lado lengüeta ↔ ranura
  stackClr: 0.3,        // holgura de apilado (pie ↔ marco)
  hingeCount: 0,        // 0 = automático
  latchCount: 0,        // 0 = automático

  // --- Cierre hermético ---
  sealMode: 'tpu',      // 'tpu' (junta impresa) | 'cord' (cordón de filamento TPU 1.75) | 'labyrinth' | 'simple'
  gasketCompression: 0.25,

  // --- Anti línea de contracción ---
  floorChamfer: 2.4,    // chaflán interior 45° suelo/pared y techo/pared
  shadowLine: true,     // ranuras de sombra en las alturas críticas
  snapToPrinter: true,  // ajustar cotas a capas y anchos de extrusión enteros
  lineWidth: 0.45,      // ancho de extrusión de las paredes
  holeComp: 0.15,       // compensación de agujeros verticales en piezas sueltas (cierre, tapones)
  layerH: 0.2,          // altura de capa

  // --- Ecosistema ---
  gfFeet: false,        // pies Gridfinity bajo la caja (va sobre una placa base)
  gfPlate: false,       // placa base Gridfinity dentro (bins dentro); combinable con los pies
  gfUnits: 0,           // altura interior para bins de N unidades de 7 mm (0 = la de los ajustes)
  gfLip: true,          // los bins llevan labio de apilado (+4.4 mm)
  gfCols: 0,            // columnas Gridfinity a lo largo (0 = las que quepan en el largo elegido)
  gfRows: 0,            // filas Gridfinity a lo ancho (0 = las que quepan en el ancho elegido)
  stackable: false,     // apilable: la base de una encaja sobre la tapa de otra
  stackRibs: 'lines',   // nervios de apilado: 'lines' (rectos) | 'pattern' (el patrón de la tapa) | 'gridfinity' (rejilla Gridfinity en la tapa, pies en la base)

  // --- Tapa artística ---
  pattern: 'hex',       // 'smooth' | 'hex' | 'stripes' | 'cross' | 'circuit' | 'radial'
  relief: 'engrave',    // 'engrave' (grabado) | 'emboss' (relieve)
  patternDepth: 0.8,
  patternSize: 11.5,    // celda de 9.9 mm: puente < 10 mm al imprimir boca abajo
  patternRib: 1.6,
  patternMargin: 5,
  stripeAngle: 45,
  patternSeed: 7,       // semilla del patrón "circuito"
  svgSize: 60,
  svgRotate: 0,
  svgOffsetX: 0,
  svgOffsetY: 0,

  // --- Impresora ---
  bedPreset: 'ad5m',
  bedX: 220,
  bedY: 220,
  bedZ: 220,
  plateMode: 'compact', // reparto en placas (vista «Placas» y exportación): compact | color | material | balanced | single
  partColors: '',       // color de cada pieza: solo los cambios («lid=d32f2f;base=1f1f1f»), ver src/colors.js
  printAids: 'auto',    // 'auto' | 'off': orejas, bisel de contacto y aletas
  aidsInPart: true,     // incluir las ayudas en el STL de la pieza
  finSpacing: 0,        // separación entre aletas (0 = automática ≈ 40 mm)
  finReach: 0,          // alcance de las aletas en % del ancho (0 = hasta el centro de masa)
  toothPitch: 6,        // paso de los dientes de contacto
  toothGap: 0.1,        // separación diente‑pieza (0 = tocando)
  finGap: 0,            // holgura aleta‑pieza (0 = 1.5 capas)

  // --- Contenido de cada mitad: 'off' | 'blank' | 'pockets' | 'org' ---
  // (cualquier combinación: inserto en la base y compartimentos en la tapa,
  //  compartimentos en las dos, inserto con huecos en la tapa…)
  insertMode: 'off',    // BASE: nada | inserto en blanco | inserto con huecos (contenido SVG) | compartimentos
  lidMode: 'off',       // TAPA: ídem

  // --- Compartimentos de la tapa ---
  orgCols: 6,           // columnas (a lo largo del lado largo)
  orgRows: 3,           // filas (lado corto)
  orgMinL: 0,           // largo mínimo de celda (0 = repartir el interior); la caja crece si hace falta
  orgMinW: 0,           // ancho mínimo de celda
  orgDepth: 0,          // altura de las celdas (0 = la que dé la tapa); la tapa crece si hace falta
  orgCover: 'single',   // 'single' | 'row' | 'cell' | 'none': tapas interiores
  orgScoop: true,       // fondo con chaflán para recoger piezas pequeñas

  // --- Compartimentos de la base (mismos ajustes, independientes) ---
  orgBCols: 3,
  orgBRows: 2,
  orgBMinL: 0,
  orgBMinW: 0,
  orgBDepth: 0,         // 0 = la que dé la base; la base crece si hace falta
  orgBCover: 'single',
  orgBScoop: true,

  // --- Traba de las tapas interiores ---
  orgLatch: 'snap',     // 'snap' (mecánica, clic) | 'magnet' (imanes de disco)
  magnetD: 6,           // diámetro del imán
  magnetH: 2, magnetCount: 0,           // altura del imán

  // --- Insertos interiores ---
  insertH: 0,           // altura del inserto de la base (0 = auto: profundidad de la base − 0.5)
  insertTol: 0.3,       // holgura inserto ↔ caja
  pocketTol: 0.6,       // holgura objeto ↔ alojamiento
  insertDeck: 1.6,      // espesor de la cubierta
  fingerCount: 'auto',  // 'auto' (2) | '0' | '1' | '2'
  fingerD: 20,          // diámetro del hueco para dedos
  fingerPos: 0,         // posición a lo largo del eje mayor del objeto (−100…100 %)

  // --- Soportes ---
  overhangSupports: true, // soportes automáticos en voladizos de partes salientes
  overhangAngle: 50,    // ángulo máximo de voladizo sin soporte
  maxBridge: 10,        // puente más largo sin soporte (Orca/Bambu: 10 mm por defecto)
  supportPitch: 3,      // paso de la rejilla de los soportes

  // --- Contenido (SVG calcado de la pieza real) ---
  objClearance: 1.0,    // margen extra entre los huecos y la pared del inserto
  objRotate: 0,         // (obsoleto) giro manual del contenido
  objSpacing: 3,        // pared mínima entre alojamientos
  objRotateAllow: true, // el acomodo puede girar los objetos 90/180/270°
  contentFit: 'auto',   // 'auto' = la caja se ajusta al contenido | 'manual'

  // --- Calidad ---
  quality: 'preview',
};

/**
 * Modo ahorro de material: transforma los parámetros (solo REDUCE, nunca
 * añade material) manteniendo toda la mecánica, el cierre y la impresión sin
 * soportes. Con `eco` apagado devuelve P tal cual (cero cambios).
 *
 *  - Pared: 4 líneas, mínimo 1.6 mm (el mismo suelo que usa el optimizador
 *    de cama por rigidez y estanqueidad). Antes 6 líneas.
 *  - Fondo y techo: 5 capas, mínimo 1.0 mm (6 capas / 1.2 mm en cajas de más
 *    de 190 mm). La regla de 2 líneas/capas sigue cumpliéndose.
 *  - Banda: vuelo máximo 2.4 mm (la junta sigue cabiendo; ver optimizador).
 *  - Sin nervios de esquina (parachoques), chaflán interior 1.2 mm.
 *  - Patrón grabado: sigue grabado, con piel mínima (≥ 0.9 mm en capas
 *    enteras) bajo las celdas en vez de 1.2 mm. Antes pasaba a
 *    relieve, que impreso boca abajo deja la cara colgando (puentes en toda
 *    la cara y ménsula en el borde) y además pesa más.
 *  - Inserto: cubierta de 1.0 mm (5 capas) y nervios cada 60 mm.
 *  - Organizador: divisores de 2 líneas y tapa interior de 3 líneas.
 * La mecánica (bisagras, cierres, pasadores, junta, holguras calibradas) no
 * se toca: sus cotas dependen de la clase de tamaño, no de estos ajustes.
 */
export function ecoParams(P) {
  if (!P || !P.eco || P._eco) return P;
  const lw = P.lineWidth || 0.45, lh = P.layerH || 0.2;
  const Q = { ...P, _eco: true };
  const ch = [];
  const lower = (k, v, label) => {
    v = Math.round(v * 100) / 100;
    if (Q[k] > v + 1e-9) { ch.push(Msg('eco.lower', { what: Msg(`what.${label}`), from: Q[k], to: v })); Q[k] = v; }
  };
  const big = Math.max(P.innerL, P.innerW) > 190;
  // Nervado: piel de 3 líneas (mínimo para que sea estanca) y la rigidez la
  // ponen los nervios verticales (ver wallRibs en derive).
  const rib = (P.ecoDesign === 'rib' || P.ecoDesign === 'ribStiff') && !P.stackable;
  if (rib) Q._ecoRib = P.ecoDesign === 'ribStiff' ? 'stiff' : 'light';
  Q._wall0 = P.wall;
  lower('wall', rib ? Math.max(3 * lw, 1.2) : Math.max(4 * lw, 1.6), 'wall');
  lower('floor', Math.max((big ? 6 : 5) * lh, big ? 1.2 : 1.0), 'floor');
  lower('top', Math.max((big ? 6 : 5) * lh, big ? 1.2 : 1.0), 'top');
  if (Q.floorChamfer > 1.2) lower('floorChamfer', 1.2, 'floorChamfer');
  if (Q.cornerRibs) { Q.cornerRibs = false; ch.push(Msg('eco.noCornerRibs')); }
  // Patrón grabado: se mantiene el grabado (el relieve, impreso boca abajo,
  // deja toda la cara colgando sobre los nervios) pero con piel mínima bajo
  // las celdas (ver derive).
  if (Q.relief === 'engrave' && Q.pattern !== 'smooth' && !Q.stackable) Q._ecoEngrave = true;
  {
    const cm = contentModes(Q);
    if ([cm.base, cm.lid].some((m) => m === 'blank' || m === 'pockets')) lower('insertDeck', Math.max(5 * lh, 1.0), 'insertDeck');
  }
  Q._ecoChanges = ch;
  return Q;
}

/** Parámetros antiguos → nuevos (para enlaces y localStorage previos). */
export function migrate(saved) {
  const s = { ...saved };
  if (s.innerH !== undefined && s.baseDepth === undefined) {
    const f = s.lidFrac ?? 0.3;
    s.baseDepth = Math.round(s.innerH * (1 - f));
    s.lidDepth = Math.round(s.innerH * f);
  }
  // v7.5: dos interruptores (pies y placa interior) en vez de un selector.
  if (s.gridfinity !== undefined) {
    const g = s.gridfinity === true ? 'feet' : s.gridfinity;
    if (s.gfFeet === undefined) s.gfFeet = g === 'feet' || g === 'both';
    if (s.gfPlate === undefined) s.gfPlate = g === 'baseplate' || g === 'both';
    delete s.gridfinity;
  }
  if (s.patternSize === 12) s.patternSize = 11.5;   // antiguo valor por defecto (celda > 10 mm)
  // v7.3: un selector por mitad en vez de `lidOrg` / `insertLid`.
  if (s.lidMode === undefined && (s.lidOrg || s.insertLid)) s.lidMode = s.lidOrg ? 'org' : 'blank';
  delete s.lidOrg; delete s.insertLid;
  delete s.innerH; delete s.lidFrac;
  // v7.7: apilable + pies Gridfinity = apilado Gridfinity (antes los pies se omitían).
  if (s.stackable && s.gfFeet) s.stackRibs = 'gridfinity';
  else if (s.stackable && s.stackRibs === 'gridfinity') s.gfFeet = true;
  return s;
}

/** Camas de impresión conocidas (X, Y, Z en mm). */
/**
 * Impresoras conocidas: volumen útil (mm) y cinemática (`kind`: 'corexy' =
 * la cama solo baja, cabezal en X/Y dentro de un marco cerrado; 'bedslinger'
 * = la cama se mueve en Y, estilo i3). La cinemática solo cambia el icono de
 * la pestaña «Impresión». Las claves antiguas (ad5m, a1mini, x1, mk4,
 * ender3, k1max) no cambian: las cajas guardadas las siguen usando.
 * Fuente: hojas de especificaciones de cada fabricante (2024–2026).
 */
export const BED_PRESETS = {
  ad5m:     { name: 'FlashForge Adventurer 5M / 5M Pro', x: 220, y: 220, z: 220, kind: 'corexy' },
  a1mini:   { name: 'Bambu Lab A1 mini',                 x: 180, y: 180, z: 180, kind: 'bedslinger' },
  a1:       { name: 'Bambu Lab A1',                      x: 256, y: 256, z: 256, kind: 'bedslinger' },
  x1:       { name: 'Bambu Lab X1 / P1 / P2S',           x: 256, y: 256, z: 256, kind: 'corexy' },
  h2d:      { name: 'Bambu Lab H2D',                     x: 300, y: 320, z: 325, kind: 'corexy' },
  h2s:      { name: 'Bambu Lab H2S',                     x: 340, y: 320, z: 340, kind: 'corexy' },
  mini:     { name: 'Prusa MINI+',                       x: 180, y: 180, z: 180, kind: 'bedslinger' },
  mk4:      { name: 'Prusa MK4 / MK4S',                  x: 250, y: 210, z: 220, kind: 'bedslinger' },
  coreone:  { name: 'Prusa Core One',                    x: 250, y: 220, z: 270, kind: 'corexy' },
  prusaxl:  { name: 'Prusa XL',                          x: 360, y: 360, z: 360, kind: 'corexy' },
  ender3:   { name: 'Creality Ender 3 / V3 SE',          x: 220, y: 220, z: 250, kind: 'bedslinger' },
  k1:       { name: 'Creality K1 / K1C',                 x: 220, y: 220, z: 250, kind: 'corexy' },
  k1max:    { name: 'Creality K1 Max',                   x: 300, y: 300, z: 300, kind: 'corexy' },
  k2plus:   { name: 'Creality K2 Plus',                  x: 350, y: 350, z: 350, kind: 'corexy' },
  neptune4: { name: 'Elegoo Neptune 4 / 4 Pro',          x: 225, y: 225, z: 265, kind: 'bedslinger' },
  centauri: { name: 'Elegoo Centauri Carbon',            x: 256, y: 256, z: 256, kind: 'corexy' },
  kobra3:   { name: 'Anycubic Kobra 3',                  x: 250, y: 250, z: 260, kind: 'bedslinger' },
  kobras1:  { name: 'Anycubic Kobra S1',                 x: 250, y: 250, z: 250, kind: 'corexy' },
  q1pro:    { name: 'Qidi Q1 Pro',                       x: 245, y: 245, z: 240, kind: 'corexy' },
  plus4:    { name: 'Qidi Plus4',                        x: 305, y: 305, z: 280, kind: 'corexy' },
  sv08:     { name: 'Sovol SV08',                        x: 350, y: 350, z: 345, kind: 'corexy' },
  voron350: { name: 'Voron 2.4 (350)',                   x: 350, y: 350, z: 340, kind: 'corexy' },
  custom:   { name: 'Personalizada',                     x: 220, y: 220, z: 220, kind: 'custom' },
};

/* ------------------------------------------------------------------------ */
/*  Esquema de la interfaz (la UI se genera automáticamente)                */
/* ------------------------------------------------------------------------ */

/**
 * Pestañas de la interfaz, en el orden del flujo de trabajo.
 *   caja → contenido → tapa → mecánica → impresión
 */
export const TABS = [
  ['caja', 'Caja', 'Medidas, forma y estructura'],
  ['contenido', 'Contenido', 'Objetos e insertos a medida'],
  ['tapa', 'Tapa', 'Patrón y logo'],
  ['mecanica', 'Mecánica', 'Bisagras, cierres y sellado'],
  ['impresion', 'Impresión', 'Impresora, soportes y acabado'],
];

/**
 * Cada grupo pertenece a una pestaña. Los controles con `adv: true` solo se
 * muestran en "Modo experto"; `hint` es una ayuda de una línea; `when(P)`
 * (en un control o en un grupo) lo oculta cuando no aplica.
 */
const FILL_OPTIONS = [['off', 'Nada'], ['blank', 'Inserto en blanco'], ['pockets', 'Inserto con huecos para los objetos'], ['org', 'Compartimentos']];
const COVER_OPTIONS = [['single', 'Una para todos los compartimentos'], ['row', 'Una por fila'], ['cell', 'Una por compartimento'], ['none', 'Sin tapa interior']];
const orgOn = (side) => (P) => contentModes(P)[side] === 'org';
const insOn = (side) => (P) => ['blank', 'pockets'].includes(contentModes(P)[side]);
const patOn = (P) => P.pattern !== 'smooth' && (!P.stackable || P.stackRibs === 'pattern');
const anyInsert = (P) => insOn('base')(P) || insOn('lid')(P);
const anyPockets = (P) => { const m = contentModes(P); return m.base === 'pockets' || m.lid === 'pockets'; };
const anyOrgCover = (P) => { const m = contentModes(P); return (m.base === 'org' && P.orgBCover !== 'none') || (m.lid === 'org' && P.orgCover !== 'none'); };

export const SCHEMA = [
  /* ---------------- Caja ---------------- */
  { tab: 'caja', id: 'size', group: 'Medidas interiores', items: [
    { k: 'innerL', label: 'Largo', type: 'range', min: 20, max: 400, step: 0.5, unit: 'mm', hint: 'Espacio útil, sin paredes', when: (P) => !(gfGridOn(P) && P.gfCols > 0) },
    { k: 'innerW', label: 'Ancho', type: 'range', min: 20, max: 400, step: 0.5, unit: 'mm', when: (P) => !(gfGridOn(P) && P.gfRows > 0) },
    { k: 'baseDepth', label: 'Profundidad de la base', type: 'range', min: 5, max: 250, step: 0.5, unit: 'mm', when: (P) => !(P.gfPlate && P.gfUnits > 0) },
    { k: 'lidDepth', label: 'Profundidad de la tapa', type: 'range', min: 0, max: 120, step: 0.5, unit: 'mm' },
    { k: 'lidMin', label: 'Tapa lo más plana posible', type: 'toggle', hint: 'Para objetos que quedan a ras del borde' },
  ]},
  { tab: 'caja', id: 'shape', group: 'Forma', items: [
    { k: 'innerR', label: 'Radio de las esquinas', type: 'range', min: 0.5, max: 20, step: 0.5, unit: 'mm' },
    { k: 'cornerCut', label: 'Esquinas recortadas (octógono)', type: 'range', min: 0, max: 80, step: 0.5, unit: 'mm', hint: 'Ayuda a que una caja larga quepa en la cama' },
    { k: 'cornerRibs', label: 'Nervios de esquina', type: 'toggle' },
  ]},
  { tab: 'caja', id: 'walls', group: 'Paredes', items: [
    { k: 'eco', label: 'Modo ahorro de material', type: 'toggle',
      hint: 'Mínimo filamento con la misma mecánica y cierre: paredes y fondos mínimos seguros, banda estrecha, grabado con piel mínima…' },
    { k: 'ecoDesign', label: 'Diseño del modo ahorro', type: 'select', when: (P) => !!P.eco, options: [
      ['min', 'Mínimos (mismo diseño)'], ['rib', 'Nervado ligero (máximo ahorro)'], ['ribStiff', 'Nervado rígido (como la caja normal)']],
      hint: 'Nervado: pared de 3 líneas con nervios verticales. Ligero ahorra más; rígido iguala a la caja normal' },
    { k: 'wall', label: 'Pared', type: 'range', min: 1.2, max: 5, step: 0.05, unit: 'mm' },
    { k: 'floor', label: 'Fondo', type: 'range', min: 1.2, max: 5, step: 0.1, unit: 'mm', adv: true },
    { k: 'top', label: 'Techo de la tapa', type: 'range', min: 1.2, max: 5, step: 0.1, unit: 'mm', adv: true },
    { k: 'bandH', label: 'Altura de la banda', type: 'range', min: 3, max: 12, step: 0.5, unit: 'mm', adv: true },
    { k: 'bandProud', label: 'Vuelo de la banda (0 = auto)', type: 'range', min: 0, max: 8, step: 0.1, unit: 'mm', adv: true },
  ]},
  { tab: 'caja', id: 'stack', group: 'Apilado y Gridfinity', gridfinity: true, items: [
    { k: 'stackable', label: 'Apilable', type: 'toggle', hint: 'La base encaja sobre la tapa de otra caja igual' },
    { k: 'stackRibs', label: 'Nervios de apilado', type: 'select', when: (P) => !!P.stackable, options: [
      ['lines', 'Rectos (la tapa queda lisa)'], ['pattern', 'Con el patrón de la tapa'], ['gridfinity', 'Gridfinity (rejilla en la tapa, pies en la base)']],
      hint: 'Con el patrón, la tapa conserva el diseño elegido en la pestaña Tapa. Gridfinity: una rejilla aparte se encaja en la tapa y la caja de arriba apoya en ella con sus pies' },
    { k: 'gfPlate', label: 'Placa Gridfinity interior', type: 'toggle', hint: 'Bins Gridfinity dentro de la base' },
    { k: 'gfUnits', label: 'Altura para bins (0 = libre)', type: 'range', min: 0, max: 20, step: 1, unit: 'u', when: (P) => !!P.gfPlate,
      hint: 'Unidades de 7 mm: la base se ajusta para que el bin quepa justo' },
    { k: 'gfLip', label: 'Bins con labio de apilado', type: 'toggle', adv: true, when: (P) => !!P.gfPlate && P.gfUnits > 0 },
    { k: 'gfCols', label: 'Columnas (a lo largo, 0 = libre)', type: 'range', min: 0, max: 9, step: 1, unit: '', when: (P) => !!gfGridOn(P),
      hint: 'Celdas de 42 mm: el largo interior se ajusta solo' },
    { k: 'gfRows', label: 'Filas (a lo ancho, 0 = libre)', type: 'range', min: 0, max: 9, step: 1, unit: '', when: (P) => !!gfGridOn(P),
      hint: 'Celdas de 42 mm: el ancho interior se ajusta solo' },
    { k: 'gfFeet', label: 'Pies Gridfinity', type: 'toggle', hint: 'La caja se sujeta en una placa base Gridfinity; con apilable, apila sobre la rejilla de la tapa' },
  ]},

  /* ---------------- Contenido ---------------- */
  { tab: 'contenido', id: 'objects', group: 'Objetos', content: true, items: [
    { k: 'contentFit', label: 'Tamaño de la caja', type: 'select', options: [
      ['auto', 'Ajustarlo al contenido'], ['manual', 'Usar las medidas de la pestaña Caja']] },
    { k: 'objSpacing', label: 'Pared entre objetos', type: 'range', min: 1.2, max: 10, step: 0.2, unit: 'mm', hint: 'Más pared = inserto más rígido' },
    { k: 'objRotateAllow', label: 'Permitir girar objetos', type: 'toggle', hint: 'Giros de 90° y 180° para encajarlos mejor' },
    { k: 'objClearance', label: 'Margen hasta la pared', type: 'range', min: 0, max: 10, step: 0.5, unit: 'mm', adv: true },
  ]},
  // Qué lleva cada mitad. Los ajustes de cada opción solo aparecen cuando
  // esa opción está elegida (`when`): la interfaz enseña lo que aplica.
  { tab: 'contenido', id: 'base', group: 'En la base', items: [
    { k: 'insertMode', label: 'La base lleva', type: 'select', options: FILL_OPTIONS },
    { k: 'orgBCols', label: 'Columnas (lado largo)', type: 'range', min: 1, max: 20, step: 1, unit: '', when: orgOn('base') },
    { k: 'orgBRows', label: 'Filas (lado corto)', type: 'range', min: 1, max: 12, step: 1, unit: '', when: orgOn('base') },
    { k: 'orgBCover', label: 'Tapa interior', type: 'select', options: COVER_OPTIONS, when: orgOn('base'),
      hint: 'Con bisagra de pivotes: sin piezas sueltas' },
    { k: 'orgBMinL', label: 'Largo mínimo de cada celda (0 = repartir)', type: 'range', min: 0, max: 150, step: 0.5, unit: 'mm', when: orgOn('base'), hint: 'Si no caben, la caja crece' },
    { k: 'orgBMinW', label: 'Ancho mínimo de cada celda (0 = repartir)', type: 'range', min: 0, max: 150, step: 0.5, unit: 'mm', when: orgOn('base') },
    { k: 'orgBDepth', label: 'Altura de las celdas (0 = la de la base)', type: 'range', min: 0, max: 200, step: 0.5, unit: 'mm', when: orgOn('base'), hint: 'Si no caben, la base crece' },
    { k: 'orgBScoop', label: 'Fondo inclinado para recoger piezas', type: 'toggle', adv: true, when: orgOn('base') },
    { k: 'insertH', label: 'Altura del inserto (0 = auto)', type: 'range', min: 0, max: 200, step: 0.5, unit: 'mm', adv: true, when: insOn('base') },
  ]},
  { tab: 'contenido', id: 'lid', group: 'En la tapa', items: [
    { k: 'lidMode', label: 'La tapa lleva', type: 'select', options: FILL_OPTIONS },
    { k: 'orgCols', label: 'Columnas (lado largo)', type: 'range', min: 1, max: 20, step: 1, unit: '', when: orgOn('lid') },
    { k: 'orgRows', label: 'Filas (lado corto)', type: 'range', min: 1, max: 12, step: 1, unit: '', when: orgOn('lid') },
    { k: 'orgCover', label: 'Tapa interior', type: 'select', options: COVER_OPTIONS, when: orgOn('lid'),
      hint: 'Con bisagra de pivotes: sin piezas sueltas' },
    { k: 'orgMinL', label: 'Largo mínimo de cada celda (0 = repartir)', type: 'range', min: 0, max: 150, step: 0.5, unit: 'mm', when: orgOn('lid'), hint: 'Si no caben, la caja crece' },
    { k: 'orgMinW', label: 'Ancho mínimo de cada celda (0 = repartir)', type: 'range', min: 0, max: 150, step: 0.5, unit: 'mm', when: orgOn('lid') },
    { k: 'orgDepth', label: 'Altura de las celdas (0 = la de la tapa)', type: 'range', min: 0, max: 120, step: 0.5, unit: 'mm', when: orgOn('lid'), hint: 'Si no caben, la tapa crece' },
    { k: 'orgScoop', label: 'Fondo inclinado para recoger piezas', type: 'toggle', adv: true, when: orgOn('lid') },
  ]},
  { tab: 'contenido', id: 'latch', group: 'Traba de las tapas interiores', when: (P) => anyOrgCover(P), items: [
    { k: 'orgLatch', label: 'Traba', type: 'select', options: [
      ['snap', 'Mecánica (clic)'], ['magnet', 'Magnética (imanes)']],
      hint: 'Mecánica: sin piezas extra. Magnética: una pareja de imanes de disco por punto de cierre, a presión' },
    { k: 'magnetD', label: 'Diámetro del imán', type: 'range', min: 2, max: 20, step: 0.5, unit: 'mm', when: (P) => P.orgLatch === 'magnet',
      hint: 'La medida nominal del imán de disco (p. ej. 6 × 2): el alojamiento ya lleva su ajuste a presión' },
    { k: 'magnetH', label: 'Altura del imán', type: 'range', min: 0.5, max: 6, step: 0.5, unit: 'mm', when: (P) => P.orgLatch === 'magnet',
      hint: 'Si la tapa va a cargar tornillería pesada, mejor imanes de 8 × 3 o mayores' },
    { k: 'magnetCount', label: 'Imanes por tapa interior', type: 'select', when: (P) => P.orgLatch === 'magnet',
      options: [[0, 'Automático (los sugeridos)'], [1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6']],
      hint: 'Son parejas: cada punto lleva un imán en la caja y otro en la tapa interior. El resumen dice cuántos se sugieren y por qué' },
  ]},
  { tab: 'contenido', id: 'inserts', group: 'Insertos', when: (P) => anyInsert(P), items: [
    { k: 'fingerCount', label: 'Huecos para los dedos', type: 'select', options: [
      ['auto', 'Automático (2)'], ['0', 'Ninguno'], ['1', 'Uno'], ['2', 'Dos']], when: (P) => anyPockets(P) },
    { k: 'fingerD', label: 'Tamaño del hueco para dedo', type: 'range', min: 10, max: 40, step: 1, unit: 'mm', when: (P) => anyPockets(P) },
    { k: 'pocketTol', label: 'Tolerancia del objeto', type: 'range', min: 0, max: 3, step: 0.05, unit: 'mm', cal: true, hint: 'Juego entre el objeto y su hueco', when: (P) => anyPockets(P) },
    { k: 'insertTol', label: 'Tolerancia con la caja', type: 'range', min: 0, max: 1.5, step: 0.025, unit: 'mm', cal: true, adv: true },
    { k: 'insertDeck', label: 'Espesor de la cubierta', type: 'range', min: 0.8, max: 4, step: 0.2, unit: 'mm', adv: true },
    { k: 'fingerPos', label: 'Posición de los huecos', type: 'range', min: -100, max: 100, step: 5, unit: '%', adv: true, when: (P) => anyPockets(P) },
  ]},

  /* ---------------- Tapa ---------------- */
  { tab: 'tapa', id: 'lidDesign', group: 'Diseño de la tapa', items: [
    { k: 'pattern', label: 'Patrón', type: 'select', when: (P) => !P.stackable || P.stackRibs === 'pattern', options: [
      ['smooth', 'Liso'], ['hex', 'Hexagonal'], ['stripes', 'Estriado'], ['cross', 'Reforzado cruzado'],
      ['circuit', 'Sci-fi: circuito'], ['radial', 'Sci-fi: radial']] },
    { k: 'relief', label: 'Acabado', type: 'select', when: (P) => !P.stackable, options: [
      ['engrave', 'Grabado (recomendado)'], ['emboss', 'En relieve']] },
    { k: 'patternSize', when: patOn, label: 'Tamaño del patrón', type: 'range', min: 4, max: 40, step: 0.5, unit: 'mm' },
    { k: 'patternDepth', label: 'Profundidad', type: 'range', min: 0.4, max: 2, step: 0.1, unit: 'mm', adv: true, when: (P) => !P.stackable },
    { k: 'patternRib', when: patOn, label: 'Grosor de línea', type: 'range', min: 0.8, max: 5, step: 0.1, unit: 'mm', adv: true },
    { k: 'patternMargin', when: (P) => patOn(P) && !P.stackable, label: 'Margen al borde', type: 'range', min: 2, max: 20, step: 0.5, unit: 'mm', adv: true },
    { k: 'stripeAngle', label: 'Ángulo', type: 'range', min: 0, max: 180, step: 5, unit: '°', adv: true, when: (P) => patOn(P) && P.pattern === 'stripes' },
    { k: 'patternSeed', label: 'Variante', type: 'range', min: 1, max: 999, step: 1, unit: '', adv: true, when: (P) => patOn(P) && P.pattern === 'circuit' },
  ]},
  { tab: 'tapa', id: 'logo', group: 'Logo', svg: true, items: [
    { k: 'svgSize', label: 'Tamaño', type: 'range', min: 5, max: 100, step: 1, unit: '%' },
    { k: 'svgRotate', label: 'Giro', type: 'range', min: -180, max: 180, step: 1, unit: '°' },
    { k: 'svgOffsetX', label: 'Mover en X', type: 'range', min: -150, max: 150, step: 0.5, unit: 'mm', adv: true },
    { k: 'svgOffsetY', label: 'Mover en Y', type: 'range', min: -150, max: 150, step: 0.5, unit: 'mm', adv: true },
  ]},

  /* ---------------- Mecánica ---------------- */
  { tab: 'mecanica', id: 'mech', group: 'Bisagras y cierres', items: [
    { k: 'sizeClass', label: 'Robustez', type: 'select', options: [
      ['auto', 'Automática según tamaño'], ['XS', 'XS — ultrapequeña (< 50 mm)'], ['S', 'S — pequeña'], ['M', 'M — mediana'], ['L', 'L — grande']],
      hint: 'Escala bisagras y cierres; automática elige XS por debajo de 50 mm exteriores' },
    { k: 'pinMode', label: 'Pasadores', type: 'select', options: [
      ['auto', 'Automático'], ['filament', 'Trozo de filamento de 1,75 mm'], ['printed', 'Impresos (a presión)']],
      hint: 'Automático usa filamento en cajas pequeñas y en las que se imprimen inclinadas' },
    { k: 'hingeCount', label: 'Bisagras (0 = auto)', type: 'range', min: 0, max: 4, step: 1, unit: '', adv: true },
    { k: 'latchCount', label: 'Cierres (0 = auto)', type: 'range', min: 0, max: 4, step: 1, unit: '', adv: true },
    { k: 'clearance', label: 'Tolerancia de pasadores impresos', type: 'range', min: 0.05, max: 0.5, step: 0.025, unit: 'mm', cal: true, hint: 'Viene del perfil de calibración (pestaña Impresión)' },
    { k: 'filClr', label: 'Tolerancia del filamento', type: 'range', min: 0, max: 0.4, step: 0.025, unit: 'mm', cal: true, adv: true },
    { k: 'axialGap', label: 'Tolerancia entre nudillos', type: 'range', min: 0.2, max: 0.8, step: 0.05, unit: 'mm', cal: true, adv: true },
  ]},
  { tab: 'mecanica', id: 'seal', group: 'Sellado', items: [
    { k: 'sealMode', label: 'Junta entre tapa y base', type: 'select', options: [
      ['tpu', 'Junta de TPU impresa (hermético)'], ['cord', 'Cordón de filamento TPU 1,75 (hermético, sin imprimir)'],
      ['labyrinth', 'Laberinto doble'], ['simple', 'Lengüeta simple']],
      hint: 'Cordón: se corta un trozo de filamento TPU y se mete en la ranura; no hay que imprimir la junta' },
    { k: 'gasketCompression', label: 'Compresión de la junta', type: 'range', min: 0.15, max: 0.35, step: 0.01, unit: '', adv: true,
      when: (P) => P.sealMode === 'tpu' || P.sealMode === 'cord' },
    { k: 'sealClr', label: 'Tolerancia de la lengüeta', type: 'range', min: 0.05, max: 0.6, step: 0.025, unit: 'mm', cal: true, adv: true },
  ]},

  /* ---------------- Impresión ---------------- */
  { tab: 'impresion', id: 'printer', group: 'Impresora', items: [
    // Las opciones son nombres de impresoras: no se traducen (salvo «custom»).
    { k: 'bedPreset', label: 'Modelo', type: 'select', names: true,
      options: Object.entries(BED_PRESETS).map(([k, v]) => [k, v.name]) },
    { k: 'bedX', label: 'Cama X', type: 'range', min: 100, max: 500, step: 1, unit: 'mm', adv: true },
    { k: 'bedY', label: 'Cama Y', type: 'range', min: 100, max: 500, step: 1, unit: 'mm', adv: true },
    { k: 'bedZ', label: 'Altura Z', type: 'range', min: 100, max: 500, step: 1, unit: 'mm', adv: true },
    { k: 'lineWidth', label: 'Ancho de línea', type: 'range', min: 0.3, max: 1, step: 0.01, unit: 'mm', adv: true },
    { k: 'layerH', label: 'Altura de capa', type: 'range', min: 0.08, max: 0.6, step: 0.02, unit: 'mm', adv: true },
    { k: 'plateMode', label: 'Organizar las placas', type: 'select', options: [
      ['compact', 'Menos placas'], ['color', 'Por color'], ['material', 'Por material y ajustes'],
      ['balanced', 'Repartidas por igual'], ['single', 'Una pieza por placa']],
      hint: 'Se exporta igual que se ve en la vista «Placas»' },
  ]},
  // Perfil de calibración: estos valores son de la IMPRESORA y el material,
  // no del diseño. Se guardan aparte (perfil persistente) y se aplican a
  // todas las cajas; el test de holguras los mide (ver src/engine/calib.js).
  { tab: 'impresion', id: 'calib', group: 'Calibración de tolerancias', calib: true, items: [
    { k: 'filClr', label: 'Filamento en bisagra', type: 'range', min: 0, max: 0.4, step: 0.025, unit: 'mm', cal: true,
      hint: 'Tolerancia por lado del filamento de 1,75 en los agujeros de la caja' },
    { k: 'clearance', label: 'Pasador impreso (Ø3)', type: 'range', min: 0.05, max: 0.5, step: 0.025, unit: 'mm', cal: true,
      hint: 'Tolerancia por lado del pasador impreso en bisagras y orejetas' },
    { k: 'clearanceL', label: 'Pasador impreso grande (Ø5)', type: 'range', min: 0.05, max: 0.5, step: 0.025, unit: 'mm', cal: true,
      hint: 'Cajas grandes; entre Ø3 y Ø5 se interpola' },
    { k: 'tiltAdd', label: 'Extra si se imprime inclinada', type: 'range', min: -0.2, max: 0.4, step: 0.025, unit: 'mm', cal: true,
      hint: 'Se suma a los agujeros de bisagra y cierre cuando la caja no cabe plana' },
    { k: 'latchPre', label: 'Precarga del cierre', type: 'range', min: 0, max: 0.5, step: 0.025, unit: 'mm', cal: true,
      hint: 'Cuánto aprieta el gancho sobre el retén' },
    { k: 'holeComp', label: 'Agujeros verticales (cierre, tapones)', type: 'range', min: 0, max: 0.6, step: 0.025, unit: 'mm', cal: true,
      hint: 'Cuánto se agrandan para compensar que salen más pequeños' },
    { k: 'sealClr', label: 'Lengüeta en la ranura', type: 'range', min: 0.05, max: 0.6, step: 0.025, unit: 'mm', cal: true },
    { k: 'axialGap', label: 'Entre nudillos', type: 'range', min: 0.2, max: 0.8, step: 0.025, unit: 'mm', cal: true, adv: true },
    { k: 'stackClr', label: 'Apilado', type: 'range', min: 0.1, max: 0.8, step: 0.025, unit: 'mm', cal: true, adv: true },
    { k: 'insertTol', label: 'Inserto en la caja', type: 'range', min: 0, max: 1.5, step: 0.025, unit: 'mm', cal: true, adv: true },
    { k: 'pocketTol', label: 'Objeto en su hueco', type: 'range', min: 0, max: 3, step: 0.05, unit: 'mm', cal: true, adv: true },
  ]},
  { tab: 'impresion', id: 'supports', group: 'Soportes y adherencia', items: [
    { k: 'printAids', label: 'Ayudas de impresión', type: 'select', options: [
      ['auto', 'Automáticas (recomendado)'], ['nofins', 'Sin aletas'], ['off', 'Ninguna']],
      hint: 'Orejas en diagonal; bisel, aletas y soportes si va inclinada' },
    { k: 'aidsInPart', label: 'Soportes dentro del STL de la pieza', type: 'toggle' },
    { k: 'overhangSupports', label: 'Soportar partes que sobresalen', type: 'toggle', adv: true },
    { k: 'overhangAngle', label: 'Voladizo máximo sin soporte', type: 'range', min: 40, max: 65, step: 1, unit: '°', adv: true },
    { k: 'maxBridge', label: 'Puente máximo sin soporte', type: 'range', min: 5, max: 20, step: 0.5, unit: 'mm', adv: true, hint: 'Orca/Bambu soportan puentes > 10 mm: el diseño se mantiene por debajo' },
    { k: 'supportPitch', label: 'Densidad de soportes (paso)', type: 'range', min: 2, max: 8, step: 0.5, unit: 'mm', adv: true },
    { k: 'finSpacing', when: (P) => P.printAids === 'auto', label: 'Separación de aletas (0 = auto)', type: 'range', min: 0, max: 80, step: 1, unit: 'mm', adv: true },
    { k: 'finReach', when: (P) => P.printAids === 'auto', label: 'Alcance de aletas (0 = auto)', type: 'range', min: 0, max: 100, step: 5, unit: '%', adv: true },
    { k: 'toothPitch', when: (P) => P.printAids === 'auto', label: 'Paso de dientes de aleta', type: 'range', min: 3, max: 15, step: 0.5, unit: 'mm', adv: true },
    { k: 'toothGap', when: (P) => P.printAids === 'auto', label: 'Separación de los dientes', type: 'range', min: 0, max: 0.4, step: 0.05, unit: 'mm', adv: true,
      hint: 'Más separación, más fácil de quitar; a 0 tocan la pieza' },
    { k: 'finGap', when: (P) => P.printAids === 'auto', label: 'Tolerancia de aleta (0 = auto)', type: 'range', min: 0, max: 1, step: 0.05, unit: 'mm', adv: true },
  ]},
  { tab: 'impresion', id: 'finish', group: 'Acabado (línea de contracción)', items: [
    { k: 'shadowLine', label: 'Ranuras que ocultan la línea', type: 'toggle' },
    { k: 'floorChamfer', label: 'Chaflán interior', type: 'range', min: 0, max: 8, step: 0.2, unit: 'mm', adv: true },
    { k: 'snapToPrinter', label: 'Ajustar medidas a capas y líneas', type: 'toggle', adv: true },
  ]},
];

/* ------------------------------------------------------------------------ */
/*  Tabla de mecánica adaptativa                                            */
/* ------------------------------------------------------------------------ */

/**
 * Por clase de tamaño.
 *  - Bisagra S: filamento 1.75 mm (extruido continuo, sin uniones entre capas,
 *    ~3× más resistente a flexión que un pasador impreso del mismo Ø).
 *  - Bisagra M/L: pasador impreso ACOSTADO (capas a lo largo del eje).
 *  - Cierre: pasador propio más fino (lleva menos carga que la bisagra) para
 *    que el barril quepa dentro de la carcasa y el cierre sea corto.
 *  - Vuelo de banda pequeño: la banda solo aloja la junta; los bloques de
 *    cierre y bisagra son refuerzos locales (proporción "maletín").
 */
const MECH = {
  // XS (ultrapequeña, < 50 mm por fuera): todo a escala, sin bajar de los
  // mínimos de impresión (≥ 3.5 líneas alrededor de cada agujero, placas de
  // 4 capas, cotas de 2 líneas). Ver la tabla comparativa en el README.
  XS: { pinD: 2.5, latchPin: 'filament', latchPinD: 2.5, plate: 1.6, latchW: 7, cheek: 2.4, kth: 1.6, bo: 1.8, hinges: 1, latches: 1,
    rkWall: 1.6, rlWall: 1.3, tl: 1.8, hGap: 0.4, hh: 1.6, bandHlMin: 2.4, kd0: 1.3 },
  S: { pinD: 3.0, latchPin: 'filament', latchPinD: 3.0, plate: 2.0, latchW: 10, cheek: 3.0, kth: 2.0, bo: 2.4, hinges: 1, latches: 1 },
  M: { pinD: 3.5, latchPin: 'printed', latchPinD: 3.0, plate: 2.4, latchW: 14, cheek: 3.5, kth: 2.4, bo: 3.0, hinges: 2, latches: 2 },
  L: { pinD: 5.0, latchPin: 'printed', latchPinD: 3.5, plate: 3.0, latchW: 20, cheek: 4.5, kth: 3.0, bo: 3.6, hinges: 2, latches: 2 },
};

/* ------------------------------------------------------------------------ */
/*  Derivación                                                              */
/* ------------------------------------------------------------------------ */

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const r2 = (v) => Math.round(v * 100) / 100;

/**
 * Calcula todas las cotas de la caja.
 * @param {object} P parámetros de usuario (DEFAULTS + cambios)
 * @returns {object} D cotas derivadas + avisos
 */
export function derive(P) {
  P = ecoParams(P);
  const warn = [];
  const D = { warn, snapped: [] };
  D.eco = !!P._eco;
  D.ecoChanges = [...(P._ecoChanges || [])];
  // Columnas y filas Gridfinity fijan el interior (la interfaz ya lo sincroniza
  // en P; aquí se aplica igual para que el motor y las pruebas den lo mismo).
  const gs = gfGridSize(P);
  if (gs) {
    for (const [k, v, n, msg] of [['innerL', gs.L, gs.cols, 'snap.gfCols'], ['innerW', gs.W, gs.rows, 'snap.gfRows']]) {
      if (v != null && Math.abs(v - P[k]) > 1e-6) D.snapped.push(Msg(msg, { from: r2(P[k]), to: v, n }));
    }
    P = { ...P, innerL: gs.L ?? P.innerL, innerW: gs.W ?? P.innerW };
  }

  /* ---- Ajuste a la impresora (frente 2 contra la línea de contracción) ---- */
  // Paredes = número entero de líneas de extrusión: el slicer las imprime
  // solo como perímetros, sin relleno ni "gap fill" pegado al perímetro
  // exterior, que es lo que transmite la contracción del relleno macizo a la
  // superficie visible. Espesores horizontales = número entero de capas.
  const lw = P.lineWidth, lh = P.layerH;
  const snapW = (v) => (P.snapToPrinter ? Math.max(3, Math.round(v / lw)) * lw : v);
  const snapH = (v) => (P.snapToPrinter ? Math.max(1, Math.round(v / lh)) * lh : v);
  const note = (name, a, b) => { if (Math.abs(a - b) > 1e-6) D.snapped.push(Msg('snap.value', { what: Msg(`what.${name}`), from: r2(a), to: r2(b) })); };
  D.lw = lw; D.lh = lh;

  /* ---- Orientación: mecánica siempre en el lado largo ---- */
  D.rot90 = P.innerW > P.innerL;
  D.Li = D.rot90 ? P.innerW : P.innerL;
  D.Wi = D.rot90 ? P.innerL : P.innerW;
  // Qué lleva cada mitad (inserto, compartimentos o nada).
  D.content = contentModes(P);
  // Compartimentos (tapa y/o base): si las celdas mínimas no caben, la caja crece.
  const OB = orgBase(P, lw, 'lid');
  let OBb = orgBase(P, lw, 'base');
  if (OBb && gfWant(P).plate) {
    warn.push(Msg('warn.orgVsBaseplate'));
    OBb = null; D.content = { ...D.content, base: 'off' };
  }
  for (const [O1, where] of [[OB, Msg('side.lid')], [OBb, Msg('side.base')]]) {
    if (!O1) continue;
    if (O1.needL > D.Li + 1e-6) { D.snapped.push(Msg('snap.orgLength', { from: r2(D.Li), to: O1.needL, n: O1.cols, where })); D.Li = O1.needL; }
    if (O1.needW > D.Wi + 1e-6) { D.snapped.push(Msg('snap.orgWidth', { from: r2(D.Wi), to: O1.needW, n: O1.rows, where })); D.Wi = O1.needW; }
  }

  D.t = r2(snapW(P.wall)); note('wall', P.wall, D.t);
  D.t0 = P._wall0 != null ? r2(snapW(P._wall0)) : D.t;      // pared sin modo ahorro
  D.ri = clamp(P.innerR, 0.5, Math.min(D.Li, D.Wi) / 2 - 0.5);
  // Esquinas recortadas: pierna del chaflán sobre el rectángulo interior.
  D.cham = r2(clamp(P.cornerCut || 0, 0, Math.min(D.Li, D.Wi) / 2 - D.ri - 1));
  if (D.cham < 1) D.cham = 0;
  D.innerOutline = D.cham > 0 ? octagonPts(D.Li, D.Wi, D.cham)
    : [[-D.Li / 2, -D.Wi / 2], [D.Li / 2, -D.Wi / 2], [D.Li / 2, D.Wi / 2], [-D.Li / 2, D.Wi / 2]];
  D.ro = D.ri + D.t;
  D.Lo = D.Li + 2 * D.t;
  D.Wo = D.Wi + 2 * D.t;

  /* ---- Clase de tamaño ---- */
  const maxDim = Math.max(D.Lo, D.Wo);
  D.cls = P.sizeClass !== 'auto' ? P.sizeClass : maxDim < 50 ? 'XS' : maxDim < 90 ? 'S' : maxDim < 200 ? 'M' : 'L';
  const Mx = MECH[D.cls];
  // Inclinada (P._tilted, lo decide build): en automático, filamento. Nudillo
  // y orejetas mucho más pequeños (L: radio 5.5 → 3.2 mm): menos saliente
  // colgando de la pared a 45° y sin cabeza de pasador que montar en diagonal.
  D.pinMode = P.pinMode !== 'auto' ? P.pinMode : D.cls === 'S' || D.cls === 'XS' || P._tilted ? 'filament' : 'printed';
  D.clr = P.clearance;
  D.ag = P.axialGap;

  // Bisagra
  // Holguras de la impresora (perfil de calibración, ver calib.js).
  D.filClr = clamp(P.filClr ?? 0.125, 0, 0.4);
  D.sealClr = clamp(P.sealClr ?? 0.25, 0.05, 0.6);
  // Holgura del pasador impreso según su diámetro: medida en Ø3 (clearance)
  // y Ø5 (clearanceL), interpolada entre ambos.
  const clrAt = (d) => {
    const a = P.clearance ?? 0.25, b = P.clearanceL ?? a;
    return r2(a + (b - a) * clamp((d - 3) / 2, 0, 1));
  };
  // Pieza impresa INCLINADA (no cabe plana; lo decide engine.js con
  // fitsFlat): los agujeros de bisagras y orejetas quedan a ~45°, ni
  // horizontales ni verticales, y llevan su holgura extra medida (tiltAdd).
  D.tilted = !!P._tilted;
  D.tiltAdd = D.tilted ? r2(clamp(P.tiltAdd ?? 0, -0.2, 0.4)) : 0;
  const filClr0 = D.filClr;                       // sin inclinar (piezas sueltas)
  D.filClr = r2(clamp(D.filClr + D.tiltAdd, 0, 0.6));
  if (D.pinMode === 'filament') { D.pinD = 1.75; D.holeD = r2(1.75 + 2 * D.filClr); }
  else { D.pinD = Mx.pinD; D.clr = r2(Math.max(0.02, clrAt(Mx.pinD) + D.tiltAdd)); D.holeD = r2(Mx.pinD + 2 * D.clr); }
  D.clrH = D.pinMode === 'filament' ? D.filClr : D.clr;
  // Piezas sueltas (cierre y tapones): sus agujeros se imprimen VERTICALES,
  // y un agujero vertical sale 0.1–0.3 mm más pequeño (perímetros que
  // tiran hacia dentro + pata de elefante en la primera capa). holeComp se
  // suma al diámetro. Los agujeros de base y tapa (horizontales, teardrop)
  // no lo necesitan.
  D.holeComp = r2(clamp(P.holeComp ?? 0.15, 0, 0.6));
  // Tapón tipo pinza: agujero 0.2 mm por debajo del filamento (+ compensación)
  // con una ranura lateral: la pared se abre y agarra sin exigir una medida
  // exacta del agujero.
  D.capHoleD = r2(1.75 - 0.2 + D.holeComp);
  D.rk = r2(D.holeD / 2 + Math.max(Mx.rkWall ?? 2.2, D.pinD * 0.55));
  // Distancia del eje a la banda (palanca): la del pasador impreso de la
  // clase aunque el pasador sea de filamento (nudillo más pequeño). Más cerca,
  // la raíz de la lengüeta se desplaza ~tl²/4a al abrir y en cajas M/L
  // rozaba la ranura con holguras de junta justas.
  D.rkLever = D.pinMode === 'filament' && (D.cls === 'M' || D.cls === 'L')
    ? r2(Math.max(D.rk, Mx.pinD / 2 + clrAt(Mx.pinD) + Math.max(Mx.rkWall ?? 2.2, Mx.pinD * 0.55))) : D.rk;

  // Cierre (pasador propio)
  D.latchPinMode = P.pinMode === 'filament' ? 'filament' : P.pinMode === 'printed' ? 'printed' : P._tilted ? 'filament' : Mx.latchPin;
  if (D.latchPinMode === 'filament') { D.latchPinD = 1.75; D.latchHoleD = r2(1.75 + 2 * D.filClr); }
  else {
    D.latchPinD = Mx.latchPinD;
    D.clrL = r2(Math.max(0.02, clrAt(Mx.latchPinD) + D.tiltAdd));
    D.latchHoleD = r2(Mx.latchPinD + 2 * D.clrL);
  }
  D.clrL ??= D.filClr;
  // El cierre es una pieza suelta que se imprime SIEMPRE de lado: su barril
  // no lleva la holgura de inclinación de las orejetas de la caja.
  const latchHole0 = D.latchPinMode === 'filament' ? 1.75 + 2 * filClr0 : D.latchPinD + 2 * (D.clrL - D.tiltAdd);
  D.rl = r2(D.latchHoleD / 2 + Math.max(Mx.rlWall ?? 1.6, D.latchPinD * 0.45));
  // Agujero del barril del CIERRE (pieza suelta, agujero vertical al imprimir):
  // ajuste de giro (pasador + 2·holgura) + compensación.
  D.latchBoreD = r2(latchHole0 + D.holeComp);

  /* ---- Banda ---- */
  D.bo = r2(P.bandProud > 0 ? P.bandProud : D.eco ? Math.min(Mx.bo, 2.4) : Mx.bo);
  if (D.eco) {
    // Con la pared fina, la cara de unión debe seguir dejando ≥ 2 líneas a
    // cada lado de la ranura de la junta/lengüeta: si no, crece la banda
    // (más barato que engrosar toda la pared).
    const bo0 = P.bandProud > 0 ? P.bandProud : Mx.bo;
    const Fmin = r2((P.sealMode === 'tpu' ? 2.4 : P.sealMode === 'cord' ? 2.2 : 2.0) + 2 * Math.max(0.9, 2 * lw) + 0.05);
    if (D.t + D.bo < Fmin) D.bo = r2(Fmin - D.t);
    if (D.bo !== bo0) D.ecoChanges.push(Msg('eco.band', { from: bo0, to: D.bo, grew: D.bo > bo0 }));
  }
  D.F = r2(D.t + D.bo);              // ancho de la cara de unión

  /* ---- Sellado ---- */
  D.sealMode = P.sealMode;
  D.tl = Mx.tl ?? 2.4;               // longitud de la lengüeta
  if (D.sealMode === 'tpu') {
    // Juntas estáticas: compresión 20–30 % y llenado del alojamiento ≤ 85 %
    // (elastómero casi incompresible): gkw ≤ 0.85·gw·(1−c).
    D.c = clamp(P.gasketCompression, 0.15, 0.35);
    D.gw = r2(clamp(0.48 * D.F, 2.4, 4.0));
    D.gkw = r2(Math.max(1.3, 0.85 * D.gw * (1 - D.c) * 0.95));
    D.gkh = r2(snapH(1.8));
    D.gap = r2(D.gkh * (1 - D.c));
    D.gd = r2(D.tl + D.gap);
    D.fill = r2((D.gkw * D.gkh) / (D.gw * D.gap));
    D.grooves = [{ off: D.F / 2, w: D.gw }];
  } else if (D.sealMode === 'cord') {
    // Junta de CORDÓN: un trozo de filamento TPU de 1.75 mm sin imprimir
    // (como el cordón tórico de las cajas comerciales). Mismas reglas que la
    // junta impresa: compresión 20–30 % (la fija el tope duro cara con cara)
    // y llenado del alojamiento ≤ 85 %.
    D.c = clamp(P.gasketCompression, 0.15, 0.35);
    D.cordD = 1.75;
    const area = (Math.PI * D.cordD ** 2) / 4;
    D.gap = r2(D.cordD * (1 - D.c));
    D.gw = r2(clamp(area / (0.85 * D.gap), 2.0, 3.0));
    D.gd = r2(D.tl + D.gap);
    D.fill = r2(area / (D.gw * D.gap));
    D.grooves = [{ off: D.F / 2, w: D.gw }];
  } else if (D.sealMode === 'labyrinth') {
    // Doble ranura solo si cabe sin bajar de 2 líneas: paredes entre ranuras
    // ≥ 2 líneas y punta de cada lengüeta (gw − 2·clr − 0.4) ≥ 2 líneas.
    // Antes, con banda estrecha, quedaban paredes de 0.1–0.7 mm y lengüetas
    // de 0.7 mm (se transparentan y se parten).
    const wmin = Math.max(0.9, 2 * lw);
    const gwMin = r2(wmin + 0.4 + 2 * D.sealClr);
    D.gd = r2(D.tl + 0.5);
    if (3 * wmin + 2 * gwMin <= D.F + 1e-6) {
      const gw2 = r2(clamp((D.F - 3 * wmin) / 2, gwMin, 3.0));
      const w = (D.F - 2 * gw2) / 3;
      D.gw = gw2;
      D.grooves = [{ off: w + gw2 / 2, w: gw2 }, { off: D.F - w - gw2 / 2, w: gw2 }];
    } else {
      D.gw = r2(clamp(0.45 * D.F, Math.max(2.0, gwMin), 3.6));
      D.grooves = [{ off: D.F / 2, w: D.gw }];
      D.snapped.push(Msg('snap.singleLabyrinth', { band: r2(D.F), need: r2(3 * wmin + 2 * gwMin) }));
    }
  } else {
    D.gw = r2(clamp(0.45 * D.F, 2.0, 3.6));
    D.gd = r2(D.tl + 0.5);
    D.grooves = [{ off: D.F / 2, w: D.gw }];
  }
  D.tw = r2(D.gw - 2 * D.sealClr);
  D.bandH = r2(snapH(Math.max(P.bandH, D.gd + 1.5)));

  /* ---- Cierre empotrado (sección en s = distancia hacia fuera) ----
   *  sw: cara de la pared · sb: cara de la banda · sp: eje del cierre
   *  skt: punta del retén · spi/sh: caras interior/exterior de la placa
   *  Condición de autobloqueo: el centro del contacto gancho‑retén queda
   *  FUERA del eje (s mayor) → la reacción de la junta cierra el cierre.  */
  D.lt = Mx.plate;
  D.kth = Mx.kth;
  D.kc = 0.6;
  D.pre = r2(clamp(P.latchPre ?? 0.15, 0, 0.5));   // precarga gancho ↔ retén (calibrable)
  D.cheekW = Mx.cheek;
  D.sw = D.Wi / 2 + D.t;
  D.sb = D.sw + D.bo;
  D.sp = r2(D.sw + 0.6 + D.rl);
  // Filamento: el eje queda por fuera de la cara de la banda/nervios de
  // esquina (sb) con holgura, para poder meter el trozo de filamento recto.
  if (D.latchPinMode === 'filament') D.sp = r2(Math.max(D.sp, D.sb + 0.9 + 0.2));
  D.skt = r2(Math.max(D.sb + (Mx.kd0 ?? 1.6), 2 * (D.sp + 0.4) - D.sb - 0.3 + D.kc));
  D.kd = r2(D.skt - D.sb);
  D.spi = r2(D.skt + 0.4);
  D.sh = r2(D.spi + D.lt);
  D.hh = Math.max(Mx.hh ?? 2.0, D.lt);
  // y en el marco interno (frente = −Y)
  D.yw = -D.sw; D.yfb = -D.sb; D.yp = -D.sp;
  // Techo del hueco del barril bajo la ranura de la junta: antes quedaba una
  // membrana de 0.5 mm (2.5 capas) que se transparentaba y podía partirse,
  // justo donde la junta empuja. Mínimo 6 capas / 3 líneas.
  D.mem = r2(Math.max(1.2, 6 * lh, 3 * lw));

  /* ---- Montaje real de los pasadores del cierre ----
   * El tapón del filamento (o la cabeza del pasador impreso) se apoya en la
   * cara exterior de la mejilla, justo bajo la banda. Antes el chaflán de 45°
   * de la banda invadía ese sitio (tapones imposibles de montar). Se baja el
   * eje lo justo para que el elemento de retención (radio R + holgura) libre
   * el chaflán y la cara inferior de la banda. Cotas relativas a Hb = 0.  */
  D.capR = 2.0;                                   // tapón Ø4 (agujero ciego 1.70)
  {
    const R = (D.latchPinMode === 'filament' ? D.capR : pinHeadR(D.latchPinD)) + 0.25;
    const zb = -D.bandH, zc = zb - D.bo, zp0 = -D.gd - D.mem - 0.5 - D.rl;
    let zp = Math.min(zp0, zc + (D.sp - D.sw) - Math.SQRT2 * R);          // chaflán a 45°
    const dy = D.sp - D.sb;
    if (dy < R) zp = Math.min(zp, zb - Math.sqrt(R * R - Math.max(0, dy) ** 2));   // cara inferior
    D.zpDrop = r2(Math.max(0, zp0 - zp));
  }

  /* ---- Anti hull‑line ---- */
  D.fc = r2(snapH(clamp(P.floorChamfer, 0, Math.min(D.Li, D.Wi) / 4)));
  if (P.floorChamfer === 0) D.fc = 0;
  D.shadow = !!P.shadowLine;
  // Profundidad de la V: 0.5 mm, pero la pared que queda detrás conserva
  // 2 líneas (0.9 mm) aunque sea fina (modo ahorro nervado: piel de 1.35).
  D.shadowV = r2(Math.min(0.5, D.t - 0.9));
  if (D.shadowV < 0.3) D.shadow = false;

  /* ---- Tapa artística / apilado ---- */
  D.pattern = P.pattern;
  D.relief = P.relief;
  D.pd = P.patternDepth;
  // Apilado Gridfinity: apilable + pies Gridfinity (o elegido en «Nervios de
  // apilado»). La tapa lleva una rejilla Gridfinity y la caja de arriba apila
  // con sus pies; el apilado clásico (marco + pie con ranuras) no se usa.
  const gfStackWant = gfStackOn(P);
  D.stack = !!P.stackable && !gfStackWant;
  if (gfStackWant) D.pattern = 'smooth';         // la cara de la tapa es la rejilla
  D.hs = 2.0;                        // altura del marco de apilado
  D.sclr = r2(clamp(P.stackClr ?? 0.3, 0.1, 0.8));   // holgura de apilado (calibrable)
  D.db = 1.6;                        // bisel de 45° del borde superior de la tapa (bajo zTop)
  D.fwT = 1.6;                       // ancho de la cara superior del marco
  D.chB = 0.4;                       // chaflán exterior inferior de la base (apilable)
  D.frameIn = r2(D.t - D.db - D.hs - D.fwT);   // offset de la cara interior del marco
  D.sFoot = r2(D.frameIn - D.sclr);           // offset del pie de la base
  // Puente máximo sin soporte: Orca/Bambu Studio soportan cualquier puente
  // de más de 10 mm (por defecto). Toda zona en el aire de una pieza impresa
  // plana se diseña por debajo de este valor.
  D.maxBridge = clamp(P.maxBridge || 10, 4, 30);
  // Interfaz de apilado (v6.2, ver lidRelief en pattern.js y buildBase):
  //
  //        base de arriba:  pared recta hasta la cama ─┐
  //        faldón (cara interior a 45°) ──────────►  ╲ │
  //        canal oculto (techo = puente ~1.9 mm) ─►  ▔▔│
  //        pie ───────────►  ███  ┌──╱  ← marco: cara exterior a 45° (asiento cónico)
  //        tapa de abajo:  piel ──┘ ╱    nervios dentro del marco
  //                               ╱ ← bisel de 45° del borde de la tapa (db)
  //
  //  tapa → bisel de 45° en el borde que sube hasta el marco + nervios
  //         paralelos al lado largo a altura hs. Boca abajo: marco y nervios
  //         apoyan en la cama, todo lo demás crece a 45° o puentea ≤ 8 mm.
  //  base → la pared baja RECTA hasta la cama (bisagras y cierres intactos,
  //         igual que sin apilado); por debajo, un faldón con cara interior a
  //         45° y un canal donde entra el marco, y el pie con ranuras para los
  //         nervios. El asiento cónico centra y bloquea en X e Y.
  //  (Antes el pie se ensanchaba con un cono de 45° que recortaba la mecánica
  //   en bases poco profundas: hasta el 90 % de bisagra y orejetas.)
  D.hf = r2(D.hs + 0.3);             // altura del pie (> hs: apoya en la piel, no en el marco)
  D.rw = r2(Math.max(1.2, 3 * P.lineWidth));   // ancho de nervio
  D.gwS = r2(D.rw + 1.0);           // ancho de ranura del pie (0.5 mm por lado)
  // Nervios de apilado: rectos o el patrón de la tapa (ver stackRibSection).
  const ribMode = D.stack && P.stackRibs === 'pattern' && P.pattern !== 'smooth' ? 'pattern' : 'lines';
  D.stackRibs = { xs: [], ys: [], mode: ribMode, w: ribMode === 'pattern' ? r2(Math.max(D.rw, P.patternRib)) : D.rw };
  const engr = !D.stack && P.relief === 'engrave' && D.pattern !== 'smooth';
  // Grabado: bajo cada celda queda una piel de 1.2 mm (modo ahorro: el
  // mínimo de 2 líneas, 0.9 mm, en capas enteras; la tapa queda como una
  // placa con retícula de nervios, más rígida que una lisa del mismo peso).
  const skin = P._ecoEngrave ? Math.ceil(0.9 / lh - 1e-6) * lh : 1.2;
  D.topT = r2(snapH(engr ? Math.max(P.top, D.pd + skin) : P.top));
  // Apilado Gridfinity: espigas de Ø4 × 1.4 de la rejilla en agujeros ciegos
  // de la tapa (holgura del pasador impreso + compensación de agujero
  // vertical); el techo deja ≥ 1 mm bajo cada agujero.
  D.gsPeg = { d: 4, h: 1.4, hole: r2(4 + 2 * D.clr + D.holeComp), depth: 1.6 };
  // Espiga pequeña (Ø3): para los trozos estrechos de una rejilla partida.
  D.gsPegS = { d: 3, h: 1.4, hole: r2(3 + 2 * D.clr + D.holeComp), depth: 1.6 };
  if (gfStackWant && D.topT < D.gsPeg.depth + 1) {
    const from = D.topT;
    D.topT = r2(Math.ceil((D.gsPeg.depth + 1) / lh - 1e-6) * lh);
    D.snapped.push(Msg('snap.gfTopRoof', { from, to: D.topT }));
  }
  if (P._ecoEngrave) D.ecoChanges.push(Msg('eco.engrave', { skin: r2(D.topT - D.pd), top: D.topT }));
  D.floor = r2(snapH(P.floor)); note('floor', P.floor, D.floor);

  /* ---- Gridfinity ---- */
  // Pies (bajo la caja, sobre el contorno exterior) y placa interior (sobre
  // el contorno interior) son independientes: cada uno tiene su rejilla.
  const gw = gfWant(P);
  D.gfH = 4.75;                      // altura de los pies
  D.gbH = 4.65;                      // altura de la placa base interior
  const gfGrid = (feet) => {
    if (feet) {
      // Huella: celdas de la placa base que ocupa la caja ENTERA (banda de la
      // junta, bisagras y cierres), como un bin de N·42 − 0.5: así no invade
      // las celdas vecinas. La rejilla se centra en esa huella y lleva un pie
      // en cada celda cuyo centro queda a menos de 8 mm fuera de la pared: los
      // del borde se recortan por ella (≥ 10 mm de pie, sigue encajando en su
      // hueco) y el fondo no necesita un chaflán largo donde no hay pies.
      const R = gfReach(D, Mx);
      const nx = Math.max(1, Math.ceil((2 * R.x + 0.5) / 42 - 1e-6)), ny = Math.max(1, Math.ceil((R.yp + R.yn + 0.5) / 42 - 1e-6));
      const yc = r2((R.yp - R.yn) / 2);
      const outl = octagonPts(D.Lo, D.Wo, D.cham ? D.cham + D.t * (Math.SQRT2 - 1) : 0);
      const cells = [];
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        const cx = r2((i - (nx - 1) / 2) * 42), cy = r2(yc + (j - (ny - 1) / 2) * 42);
        if (insideConvex(outl, cx, cy, -8)) cells.push([cx, cy]);
      }
      return { nx, ny, yc, cells };
    }
    const nx = Math.floor(D.Li / 42 + 1e-6), ny = Math.floor(D.Wi / 42 + 1e-6);
    if (nx < 1 || ny < 1) return { nx, ny, cells: [], small: true };
    // Celdas que caben enteras dentro del contorno interior (rectángulo u octógono).
    const cells = [];
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const cx = (i - (nx - 1) / 2) * 42, cy = (j - (ny - 1) / 2) * 42;
      if ([[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([a, b]) => insideConvex(D.innerOutline, cx + a * 21, cy + b * 21, 0.25))) cells.push([cx, cy]);
    }
    return { nx, ny, cells };
  };
  const gFeet = (gw.feet || gfStackWant) && !D.stack ? gfGrid(true) : null;
  const gPlate = gw.plate ? gfGrid(false) : null;
  for (const [g, where] of [[gFeet, 'feet'], [gPlate, 'plate']]) {
    if (!g) continue;
    if (g.small) warn.push(Msg('warn.gfTooSmall', { where: Msg(`gf.${where}`) }));
    else if (!g.cells.length) warn.push(Msg('warn.gfNoCells', { where: Msg(`gf.${where}`) }));
  }
  D.gfFeet = !!gFeet?.cells.length;
  D.gfPlate = !!gPlate?.cells.length;
  D.gfFeetCells = D.gfFeet ? gFeet.cells : [];
  // Huella en la placa base (columnas a lo largo, filas a lo ancho, como el usuario la ve).
  D.gfFoot = D.gfFeet ? { nx: gFeet.nx, ny: gFeet.ny, yc: gFeet.yc, cols: D.rot90 ? gFeet.ny : gFeet.nx, rows: D.rot90 ? gFeet.nx : gFeet.ny } : null;
  D.gfNx = D.gfPlate ? gPlate.nx : 0;
  D.gfNy = D.gfPlate ? gPlate.ny : 0;
  D.gfCells = D.gfPlate ? gPlate.cells : [];
  // Apilado Gridfinity: rejilla de huecos sobre la tapa en las celdas de los pies.
  D.gfStack = gfStackWant && D.gfFeet;
  if (gfStackWant && !D.gfFeet) warn.push(Msg('warn.gfStackNone'));
  if (D.gfStack) {
    // Hueco estándar (perfil de la placa base, 4.65) con la boca de 42 mm a gsS
    // sobre la cara de la tapa y 0.65 de holgura bajo el pie; la rejilla se
    // corta 0.4 por arriba (crestas de 0.8 entre celdas: la tapa se imprime
    // apoyada en ellas). El pie asienta con la caja a gsSeat: 0.25 bajo la
    // boca, como en una placa base (los dos chaflanes del pie tocan los del
    // hueco), + 0.03 por el facetado de los radios; ningún pie toca el fondo.
    D.gsS = r2(D.gbH + 0.65);
    D.gsH = r2(D.gsS - 0.4);
    D.gsSeat = r2(D.gsS - 0.22);
    // Puntos de anclaje: espigas bajo la rejilla (pieza aparte, impresa boca
    // abajo: apuntan hacia arriba) que entran en agujeros ciegos de la cara de
    // la tapa. Van en lo macizo de la rejilla (fuera de los huecos), lo más
    // repartidas posible: una hacia cada esquina.
    // Del borde de la tapa: radio del agujero + su chaflán (0.4) + bisel de la
    // tapa (0.5) + 1.2 mm de pared.
    const pr = D.gsPeg.d / 2, edge = D.gsPeg.hole / 2 + 2.1;
    const outl = octagonPts(D.Lo, D.Wo, D.cham ? D.cham + D.t * (Math.SQRT2 - 1) : 0);
    const clear = 18.15 + pr + 0.8;
    // Huecos de la rejilla en una red de 42: para cada punto bastan las 4
    // celdas que lo rodean (más lejos, ningún hueco llega).
    const [ox, oy] = D.gfFeetCells[0];
    const ci = D.gfFeetCells.map(([cx, cy]) => [Math.round((cx - ox) / 42), Math.round((cy - oy) / 42)]);
    const i0 = Math.min(...ci.map((c) => c[0])), j0 = Math.min(...ci.map((c) => c[1]));
    const gi = Math.max(...ci.map((c) => c[0])) - i0 + 1, gj = Math.max(...ci.map((c) => c[1])) - j0 + 1;
    const occ = new Uint8Array(gi * gj);
    for (const [a, b] of ci) occ[(a - i0) * gj + b - j0] = 1;
    // Distancia (por ejes) al centro del hueco más cercano que tenga cada eje
    // en cuenta: se recorren las 4 celdas vecinas y se llama a `fn(dx, dy)`.
    const around = (x, y, fn) => {
      const a0 = Math.floor((x - ox) / 42) - i0, b0 = Math.floor((y - oy) / 42) - j0;
      for (let a = a0; a <= a0 + 1; a++) {
        if (a < 0 || a >= gi) continue;
        for (let b = b0; b <= b0 + 1; b++) {
          if (b < 0 || b >= gj || !occ[a * gj + b]) continue;
          if (fn(Math.abs(x - ox - (a + i0) * 42), Math.abs(y - oy - (b + j0) * 42))) return true;
        }
      }
      return false;
    };
    const hitCell = (x, y, cx, cy) => around(x, y, (dx, dy) => dx < cx && dy < cy);
    const rect = !(D.cham > 0);
    const inOutl = (x, y, mg) => (rect ? Math.abs(x) <= D.Lo / 2 - mg && Math.abs(y) <= D.Wo / 2 - mg : insideConvex(outl, x, y, mg));
    // Trozos de la rejilla: si la caja es más estrecha que un hueco (una sola
    // fila o columna), los huecos la parten. Lo macizo es lo que queda en su
    // cara de abajo (hueco de 36.3 r1.15; más arriba los huecos solo crecen),
    // a 2 líneas del borde y de los huecos: un cuello más fino no cuenta.
    const st = 0.5, m = D.lw, x0 = -Math.floor(D.Lo / 2) - 2, y0 = -Math.floor(D.Wo / 2) - 2;
    const nx = Math.ceil((D.Lo / 2 + 2 - x0) / st) + 1, ny = Math.ceil((D.Wo / 2 + 2 - y0) / st) + 1;
    const rc = D.ri + D.t, hl = D.Li / 2 - D.ri, hw = D.Wi / 2 - D.ri, hm = (1.15 + m) ** 2;
    const shr = rect ? null : octagonPts(D.Li - 2 * D.ri, D.Wi - 2 * D.ri, Math.max(0, D.cham - D.ri * (2 - Math.SQRT2)));
    const edgeS = D.gsPegS.hole / 2 + 2.1, clearS = 18.15 + D.gsPegS.d / 2 + 0.8;
    const lab = new Int32Array(nx * ny), cand = new Uint8Array(nx * ny);
    for (let a = 0; a < nx; a++) {
      const x = x0 + a * st;
      for (let b = 0; b < ny; b++) {
        const y = y0 + b * st;
        const dOut = rect ? Math.hypot(Math.max(Math.abs(x) - hl, 0), Math.max(Math.abs(y) - hw, 0)) : distConvex(shr, x, y);
        if (dOut > rc - m) continue;
        if (around(x, y, (dx, dy) => Math.max(dx - 17, 0) ** 2 + Math.max(dy - 17, 0) ** 2 <= hm)) continue;
        lab[a * ny + b] = -1;
        // Sitio para una espiga redonda (mismos puntos que la cuadrícula de 0.5).
        // Sitio para una espiga (1 = Ø4, 2 = Ø3; mismos puntos que la cuadrícula de 0.5).
        if (inOutl(x, y, edge) && !hitCell(x, y, clear, clear)) cand[a * ny + b] |= 1;
        if (inOutl(x, y, edgeS) && !hitCell(x, y, clearS, clearS)) cand[a * ny + b] |= 2;
      }
    }
    const pieces = [];
    for (let k = 0; k < lab.length; k++) {
      if (lab[k] !== -1) continue;
      const q = [k], own = [], ownS = [];
      let sx = 0, sy = 0, n = 0;
      lab[k] = pieces.length + 1;
      while (q.length) {
        const c = q.pop(), a = Math.floor(c / ny), b = c % ny;
        sx += a; sy += b; n++;
        if (cand[c] & 1) own.push(c);
        if (cand[c] & 2) ownS.push(c);
        for (const e of [c - ny, c + ny, b > 0 ? c - 1 : -1, b < ny - 1 ? c + 1 : -1]) {
          if (e < 0 || e >= lab.length || lab[e] !== -1) continue;
          lab[e] = lab[k]; q.push(e);
        }
      }
      const xy = (list) => list.sort((u, v) => u - v).map((c) => [x0 + Math.floor(c / ny) * st, y0 + (c % ny) * st]);   // orden de la búsqueda por columnas
      pieces.push({ cand: xy(own), candS: xy(ownS) });
    }
    // Espigas de cada trozo: una hacia cada esquina. Un trozo con UNA sola
    // espiga giraría sobre ella: lleva dos de Ø3 más juntas (un agujero, su
    // chaflán y 1.2 mm entre ellas; en una barra de 20 mm entre dos huecos,
    // a ~12 mm: gira < 3° con la holgura). Una espiga hexagonal no sirve: con
    // la holgura del agujero, sus esquinas no tocan y gira libre. Un trozo
    // sin sitio para dos (tiras finas del borde) se descarta.
    const sMin = D.gsPegS.hole + 0.8 + 1.2;
    const pegs = [];
    let nPieces = 0;
    for (const pc of pieces) {
      const own = [];
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        let best = null, bv = -Infinity;
        for (const c of pc.cand) { const v = sx * c[0] + sy * c[1]; if (v > bv) { bv = v; best = c; } }
        if (best && own.every(([x, y]) => Math.hypot(x - best[0], y - best[1]) > 15)) own.push(best);
      }
      if (own.length < 2 && pc.candS.length) {
        // Dos espigas Ø3 ([x, y, 3]): la pareja más separada de los extremos del trozo.
        // Extremos a lo largo de cada eje, centrados en el otro (pareja alineada).
        const n = pc.candS.length, mx = pc.candS.reduce((t, c) => t + c[0], 0) / n, my = pc.candS.reduce((t, c) => t + c[1], 0) / n;
        const ext = [];
        for (const [sx, sy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          let best = null, bv = -Infinity;
          for (const c of pc.candS) { const v = sx * c[0] + sy * c[1] - 1e-3 * Math.abs(sx ? c[1] - my : c[0] - mx); if (v > bv) { bv = v; best = c; } }
          ext.push(best);
        }
        let pair = null, pd = sMin;
        for (const u of ext) for (const v of ext) { const d = Math.hypot(u[0] - v[0], u[1] - v[1]); if (d >= pd) { pd = d; pair = [u, v]; } }
        own.length = 0;
        if (pair) own.push([...pair[0], 3], [...pair[1], 3]);
      }
      if (own.length < 2) continue;
      nPieces++;
      pegs.push(...own);
    }
    D.gsPegs = pegs;
    D.gsPieces = nPieces;
    // Sin ningún trozo anclable (solo tiras finas a los lados): sin rejilla.
    if (!nPieces) { D.gfStack = false; warn.push(Msg('warn.gfStackNarrow')); }
  }
  D.floorTop = r2(D.floor + (D.gfPlate ? D.gbH : 0) + (D.stack ? D.hf : 0));   // suelo útil
  // Pies: fuera de la rejilla el fondo sube a 45° desde los pies (envolvente
  // que crece en cuadrado). El chaflán interior crece lo justo para que el
  // suelo conserve ≥ 1.2 mm sobre ella a lo largo de todo el chaflán.
  const fcUser = D.fc;              // la tapa no lo necesita: conserva el del usuario
  let gfCut = 0;                    // altura del chaflán de los pies en la cara exterior de delante/detrás
  // Contorno interior convexo: dentro, la distancia al borde es la menor a sus rectas.
  const outl = D.innerOutline;
  const lines = outl.map(([ax, ay], k) => {
    const [bx, by] = outl[(k + 1) % outl.length], l = Math.hypot(bx - ax, by - ay) || 1;
    let nx = -(by - ay) / l, ny = (bx - ax) / l;
    if (nx * (ax + bx) + ny * (ay + by) > 0) { nx = -nx; ny = -ny; }     // hacia dentro
    return [nx, ny, -(nx * ax + ny * ay), ax, ay, bx, by, l];
  });
  const edgeD = (x, y) => { let m = Infinity; for (const [nx, ny, c] of lines) m = Math.min(m, nx * x + ny * y + c); return m; };
  // Placa interior: el chaflán no debe invadir las celdas (los bins de los
  // bordes chocarían). Rectángulo: margen de cada lado; octógono: distancia de
  // las esquinas de cada celda a las rectas del contorno.
  let fcMax = r2(Math.min(D.Li, D.Wi) / 4);
  if (D.gfPlate) {
    const m = D.cham > 0
      ? Math.min(...D.gfCells.flatMap(([cx, cy]) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => edgeD(cx + a * 21, cy + b * 21)))) + 0.25
      : Math.min((D.Li - D.gfNx * 42) / 2, (D.Wi - D.gfNy * 42) / 2) + 0.25;
    fcMax = Math.max(0, Math.min(fcMax, r2(m - 0.1)));
    D.fc = Math.min(D.fc, fcMax);
  }
  // Pies: fuera de la rejilla el fondo sube a 45° desde los pies (envolvente
  // que crece en cuadrado). El chaflán interior crece lo justo para que el
  // suelo conserve ≥ 1.2 mm sobre ella; si no basta (placa en un octógono),
  // se engruesa el suelo.
  if (D.gfFeet) {
    const cells = D.gfFeetCells;
    // Misma forma que gridfinityEnvelope: celda de 42 con las esquinas del
    // borde de la rejilla redondeadas (r 4) y crecida a 45°.
    const has = (x, y) => cells.some(([a, b]) => Math.abs(a - x) < 0.5 && Math.abs(b - y) < 0.5);
    const round = cells.map(([cx, cy]) => [1, -1].map((sx) => [1, -1].map((sy) => !(has(cx + 42 * sx, cy) && has(cx, cy + 42 * sy)))));
    const env = (x, y) => {
      let m = Infinity;
      cells.forEach(([cx, cy], k) => {
        const dx = x - cx, dy = y - cy, ux = Math.abs(dx) - 17, uy = Math.abs(dy) - 17;
        const v = ux > 0 && uy > 0 && round[k][dx < 0 ? 1 : 0][dy < 0 ? 1 : 0] ? Math.hypot(ux, uy) + 17 : Math.max(Math.abs(dx), Math.abs(dy));
        if (v < m) m = v;
      });
      return Math.max(0, m - 21);
    };
    for (let x = -D.Lo / 2; x <= D.Lo / 2 + 1e-6; x += 2) gfCut = Math.max(gfCut, env(x, D.Wo / 2), env(x, -D.Wo / 2));
    const samples = [];
    for (const [nx, ny, , ax, ay, bx, by, len] of lines) {
      const n = Math.max(1, Math.ceil(len / 2));
      for (let q = 0; q <= n; q++) samples.push([ax + (bx - ax) * q / n, ay + (by - ay) * q / n, nx, ny]);
    }
    const minV = 1.2 * Math.SQRT2;   // 1.2 mm perpendiculares a 45°
    // Suelo en (x, y): ft + lo que sube el chaflán a esa distancia del contorno.
    const ok = (fc, ft) => samples.every(([x, y, nx, ny]) => {
      for (let d = 0; d <= fc + 1; d += 1) {
        const px = x + d * nx, py = y + d * ny, e = env(px, py);
        // Sobre los pies (e = 0) el fondo es plano: vale el suelo pedido aunque
        // sea fino (modo ahorro); los 1.2 mm solo cuentan donde el fondo sube.
        if (e <= Math.max(0, ft - minV)) break;   // más adentro los pies quedan aún más cerca
        if (ft + Math.max(0, fc - edgeD(px, py)) - e < minV) return false;
      }
      return true;
    });
    // El suelo solo sube con el chaflán o el grosor: búsqueda binaria (derive va en cada cambio).
    const bisect = (f, lo, hi) => { while (hi - lo > 0.1) { const mid = (lo + hi) / 2; if (f(mid)) hi = mid; else lo = mid; } return hi; };
    if (!ok(D.fc, D.floorTop)) {
      if (ok(fcMax, D.floorTop)) D.fc = r2(Math.min(fcMax, snapH(bisect((v) => ok(v, D.floorTop), D.fc, fcMax) + 0.05)));
      else {
        D.fc = fcMax;
        const add = bisect((v) => ok(fcMax, D.floorTop + v), 0, 60);
        const from = D.floor;
        D.floor = r2(snapH(D.floor + add + 0.05));
        D.floorTop = r2(D.floor + (D.gfPlate ? D.gbH : 0));
        D.snapped.push(Msg('snap.gfFloor', { from, to: D.floor }));
      }
    }
  }
  if (D.stack) {
    // Nervios paralelos al lado largo (menos nervios y ranuras más largas y
    // rectas en la base), con paso ≤ 0.8·maxBridge + nervio entre bordes.
    const inW = D.Wi + 2 * D.frameIn;
    const pitch = 0.8 * D.maxBridge + D.rw;
    const n = Math.max(0, Math.ceil(inW / pitch) - 1);
    D.stackRibs.ys = Array.from({ length: n }, (_, i) => r2(-inW / 2 + (inW * (i + 1)) / (n + 1)));
    D.stackRibs.xs = [];
    D.stackRibs.pitch = r2(inW / (n + 1));
  }

  /* ---- Alturas ---- */
  // Base: el barril del cierre va bajo el fondo de la ranura; se necesita
  // sitio para él y su orejeta.
  const latchNeed = D.gd + D.mem + 0.5 + 2 * D.rl + 0.8 + D.zpDrop;
  // Pies: las orejetas del cierre y la bisagra nacen de la pared por encima
  // del chaflán de los pies (debajo no tendrían en qué apoyarse).
  const mechNeed = gfCut > 0 ? gfCut + latchNeed + 0.2 + (D.sh - D.sw + 0.3) + 1 : 0;
  const DbMin = r2(Math.max(latchNeed - D.floorTop, D.fc + 2, 5, mechNeed - D.floorTop));
  let Db = P.baseDepth;
  if (Db < DbMin) { warn.push(Msg('warn.baseMin', { mm: DbMin })); Db = DbMin; }
  if (OBb) {
    // Celdas + tapa interior + holgura hasta el borde.
    const need = Math.max(OBb.needDl, r2(OBb.g0 + OBb.ct + 5));
    if (need > Db + 1e-6) { D.snapped.push(Msg('snap.orgDepth', { where: Msg('side.base'), from: r2(Db), to: need })); Db = need; }
  }
  D.Hb = r2(snapH(D.floorTop + Db));
  D.Db = r2(D.Hb - D.floorTop);

  // Tapa: banda + retén. Altura mínima para alojar el retén y la carcasa.
  D.bandHl = r2(snapH(Math.max(Mx.bandHlMin ?? 3.0, D.kth + 1.0)));
  // Sobre la banda cabe su chaflán de 45° entero (vuelo bo) + el bisel del
  // borde superior (0.5 mm; apilable: db): la tapa se imprime boca abajo y,
  // si no cabían, la banda quedaba en ménsula a 90° (tapa mínima).
  const HlMin = r2(D.bandHl + Math.max(1.6, D.bo + (D.stack ? D.db : 0.5)));
  const DlMin = r2(Math.max(0, HlMin - D.topT));
  let Dl = P.lidMin ? DlMin : P.lidDepth;
  if (Dl < DlMin) { if (!P.lidMin) warn.push(Msg('warn.lidMin', { mm: DlMin })); Dl = DlMin; }
  if (OB) {
    // Celdas + tapa interior + holgura hasta el borde.
    const need = Math.max(OB.needDl, r2(OB.g0 + OB.ct + 5));
    if (need > Dl + 1e-6) { D.snapped.push(Msg('snap.orgDepth', { where: Msg('side.lid'), from: r2(Dl), to: need })); Dl = need; }
  }
  D.Hl = r2(snapH(D.topT + Dl));
  D.Dl = r2(D.Hl - D.topT);
  D.lidMin = DlMin;

  // Altura para bins Gridfinity de N unidades: el bin apoya en el fondo de
  // los huecos de la placa (floorTop − gbH) y mide 7·N mm (+ 4.4 de labio).
  // La base sola lo aloja (al abrir no asoma nada); la tapa queda como esté.
  if (D.gfPlate && P.gfUnits > 0) {
    const u = Math.round(P.gfUnits);
    const need = r2(GF_UNIT * u + (P.gfLip ? GF_LIP : 0) - D.gbH + GF_TOP_CLR);
    const want = Math.max(DbMin, need);
    const Hb = r2(Math.ceil((D.floorTop + want) / lh - 1e-6) * lh);
    const Db1 = r2(Hb - D.floorTop);
    if (Math.abs(Db1 - D.Db) > 1e-6) D.snapped.push(Msg('snap.gfHeight', { u, from: r2(D.Db), to: Db1 }));
    D.Hb = Hb; D.Db = Db1;
  }
  D.fcl = r2(Math.max(0, Math.min(fcUser, D.Dl - 0.4)));  // chaflán interior de la tapa

  /* ---- Cierre: alturas ---- */
  D.zp = r2(D.Hb - D.gd - D.mem - 0.5 - D.rl - D.zpDrop);   // eje del barril (0.5 de holgura bajo el techo)
  D.zkt = r2(D.Hb + D.bandHl);               // cara superior del retén
  D.zc = r2(D.zkt - D.pre);                  // cara de agarre del gancho

  /* ---- Bisagra ---- */
  D.hGap = Mx.hGap ?? 0.5;
  D.yb = D.Wi / 2 + D.F;                     // cara trasera de la banda
  D.ya = r2(D.yb + D.hGap + D.rkLever);
  // Eje a la altura de la PUNTA de la lengüeta: al abrir, la lengüeta sale
  // casi vertical de la ranura (cinemática en hinge.js).
  D.za = r2(D.Hb - D.tl);
  D.Lband = D.Li + 2 * D.F;
  D.Wband = D.Wi + 2 * D.F;

  /* ---- Presupuesto de longitud del lado largo ----
   * Prioridad: la mecánica nunca desaparece. Primero se calculan los mínimos
   * funcionales de bisagra y cierre; los nervios de esquina ceden longitud
   * (se acortan o se omiten) antes de recortar la mecánica.            */
  const minKl = r2(Math.max(4, 1.6 * D.pinD));          // nudillo más corto admisible
  const minHinge = 3 * minKl + 2 * D.ag;
  const minCheek = 2.4;
  const minLatch = 6 + 2 * (D.ag + minCheek);
  const needMin = Math.max(minHinge, minLatch);
  const avail0 = D.Lo - 2 * (D.ro + 2) - 2 * D.cham;    // tramo recto del lado largo
  D.ribs = !!P.cornerRibs && D.cham === 0;
  if (P.cornerRibs && D.cham > 0) D.snapped.push(Msg('snap.ribsOctagon'));
  let cw = clamp(0.08 * Math.min(D.Lo, D.Wo) + 4, 5, 12);
  if (D.ribs) {
    cw = Math.min(cw, (avail0 - needMin) / 2);
    if (cw < 2.5) { D.ribs = false; cw = 0; warn.push(Msg('warn.shortNoRibs')); }
  } else cw = 0;
  D.cw = r2(cw);
  let avail = avail0 - 2 * cw;
  if (avail < needMin) {
    // La mecánica puede invadir el inicio del radio de esquina.
    avail = Math.max(avail, D.Lo - 2 * (0.5 * D.ro + 1));
    if (avail < needMin) {
      warn.push(Msg('warn.tooShort', { mm: Math.ceil(needMin + D.ro + 2) }));
      avail = needMin;
    }
  }
  D.avail = r2(avail);

  // Bisagras
  let nH = P.hingeCount > 0 ? P.hingeCount : D.Lo > 300 ? 3 : Mx.hinges;
  let Lh = nH === 1 ? Math.min(0.6 * D.Lo, 70) : clamp(0.22 * D.Lo, 26, 60);
  while (nH > 1 && nH * Math.max(Lh, minHinge) + (nH - 1) * 8 > avail) nH--;
  Lh = clamp(Math.min(Lh, (avail - 8 * (nH - 1)) / nH), minHinge, 1e9);
  if (nH === 1) Lh = Math.max(Lh, Math.min(avail, 0.5 * D.Lo));   // cajas pequeñas: usa el largo disponible
  // Con 3+ bisagras y pasador impreso, la central se monta por un hueco entre
  // bisagras: ese hueco debe admitir el pasador entero (cabeza incluida).
  if (nH >= 3 && D.pinMode === 'printed') {
    const pinNeed = (len) => len + 0.2 + 1.5 + Math.max(1.6, 0.45 * D.pinD) + 3;
    const gap = (len) => { const xs = spread(nH, avail, len); return xs[1] - xs[0] - len; };
    while (Lh > minHinge + 1 && gap(Lh) < pinNeed(Lh)) Lh -= 1;
  }
  let nk = 5;
  let kl = (Lh - (nk - 1) * D.ag) / nk;
  if (kl < Math.max(minKl, 6)) { nk = 3; kl = (Lh - 2 * D.ag) / 3; }
  D.hinge = { n: nH, len: r2(Lh), nk, kl: r2(kl), xs: spread(nH, avail, Lh) };

  // Cierres
  let nL = P.latchCount > 0 ? P.latchCount : D.Lo > 300 ? 3 : Mx.latches;
  D.latchW = Mx.latchW;
  let span = D.latchW + 2 * (D.ag + D.cheekW);
  while (nL > 1 && nL * span + (nL - 1) * 10 > avail) nL--;
  if (span > avail) {
    D.cheekW = r2(Math.max(minCheek, Math.min(D.cheekW, (avail - 6) / 2 - D.ag)));
    D.latchW = r2(Math.max(6, avail - 2 * (D.ag + D.cheekW)));
    span = D.latchW + 2 * (D.ag + D.cheekW);
  }
  D.latch = { n: nL, span: r2(span), xs: spread(nL, avail, span) };

  // Margen de montaje: entre el extremo de cada mecanismo y el nervio de
  // esquina quedan ≥ 6 mm libres (tapón 2.4 + empuje 2.2 + holgura) para
  // colocar tapones y meter el filamento/pasador. Los nervios ceden.
  if (D.ribs) {
    const acc = 6;
    const maxEnd = Math.max(...D.hinge.xs.map((x) => Math.abs(x) + D.hinge.len / 2),
      ...D.latch.xs.map((x) => Math.abs(x) + D.latch.span / 2));
    const cwMax = D.Lo / 2 - D.ro - maxEnd - acc;
    if (cwMax < D.cw) {
      if (cwMax < 2.5) { D.ribs = false; D.cw = 0; D.snapped.push(Msg('snap.ribsDropped')); }
      else { D.cw = r2(cwMax); D.snapped.push(Msg('snap.ribsShort', { mm: D.cw })); }
    }
  }

  /* ---- Lado por el que se monta cada pasador ----
   * headSide = lado de la cabeza (−1 = −X, +1 = +X): el pasador impreso entra
   * por ese lado y necesita ese tramo del eje libre en toda su longitud.
   *  - Bisagras: cabezas hacia los extremos de la caja (nunca atravesando la
   *    otra bisagra), donde el eje queda fuera de banda y nervios.
   *  - Cierres: el eje pasa bajo la banda y junto a los nervios de esquina;
   *    se elige el lado con recorrido libre suficiente (hacia el centro si
   *    hay otro cierre lejos). Si ninguno basta, la cabeza va hacia fuera y
   *    se abre un canal de montaje en el nervio de esquina (grooves).   */
  D.hinge.headSide = D.hinge.xs.map((x) => (x > 1e-6 ? 1 : -1));
  {
    const headT = Math.max(1.6, 0.45 * D.latchPinD);
    D.latch.pinLen = r2(D.latch.span + 1.2 + 0.3 + headT);
    const need = D.latch.pinLen + 3;
    const ribStart = D.ribs ? D.Lo / 2 - D.ro - D.cw : Infinity;
    const xs = D.latch.xs, h = D.latch.span / 2;
    D.latch.headSide = []; D.latch.grooves = [];
    xs.forEach((x, i) => {
      const freeL = i > 0 ? (x - h) - (xs[i - 1] + h) : (x - h) + ribStart;
      const freeR = i < xs.length - 1 ? (xs[i + 1] - h) - (x + h) : ribStart - (x + h);
      let side = freeL >= need ? -1 : freeR >= need ? 1 : 0;
      if (freeL >= need && freeR >= need) side = x > 1e-6 ? -1 : 1;   // hacia el centro
      if (!side) {
        side = x > 1e-6 ? 1 : -1;                                      // hacia fuera + canal
        if (D.latchPinMode === 'printed' && D.ribs) D.latch.grooves.push({ x: x + side * h, side });
      }
      D.latch.headSide.push(side);
    });
  }

  /* ---- Nervios de pared (modo ahorro nervado) ---- */
  D.wallRibs = P._ecoRib ? wallRibs(D, P, lw) : null;
  if (P._ecoRib && !D.wallRibs) {
    D.ecoChanges.push(Msg('eco.noRibs'));
  } else if (D.wallRibs) {
    const R = D.wallRibs;
    D.ecoChanges.push(Msg('eco.ribs', { w: R.w, h: R.h, pitch: R.pitch, n: R.n, stiff: Math.round(100 * R.stiff), ref: P._ecoRib === 'stiff' ? 'normal' : 'four' }));
  }

  // Rigidez a flexión de la pared frente a la de la caja sin ahorro.
  if (D.eco) {
    const R = D.wallRibs;
    D.ecoStiff = r2((R ? ribbedI(D.t, R.w, R.h, R.pitch) : D.t ** 3 / 12) / (D.t0 ** 3 / 12));
  }

  /* ---- Pies Gridfinity / origen vertical ---- */
  D.z0 = D.gfFeet ? D.gfH : 0;

  /* ---- Medidas exteriores (en orientación del usuario) ---- */
  const extL = r2(D.Lband);
  const extW = r2(D.ya + D.rk + D.sh + 1.2);
  D.outerL = D.rot90 ? extW : extL;
  D.outerW = D.rot90 ? extL : extW;
  D.outerH = r2(D.z0 + D.Hb + D.Hl + (D.stack ? D.hs : D.gfStack ? D.gsH : D.relief === 'emboss' ? D.pd : 0));

  /* ---- Medidas para diseñar insertos (orientación del usuario) ---- */
  D.inner = {
    L: r2(P.innerL), W: r2(P.innerW),
    inner_corner_radius: r2(D.ri),
    baseDepth: r2(D.Db),
    lidDepth: r2(D.Dl),
    closedHeight: r2(D.Db + D.Dl),
    cornerCut: r2(D.cham),
    floorChamfer: r2(D.fc),
    lidChamfer: r2(D.fcl),
  };
  if (D.gfPlate) {
    const free = D.Db;                 // bins que caben en la base (sin contar la tapa)
    // Bins que caben: el bin apoya en el fondo de los huecos (gbH por debajo del suelo útil).
    const fit = (lip) => Math.max(0, Math.floor((free + D.gbH - GF_TOP_CLR - (lip ? GF_LIP : 0)) / GF_UNIT + 1e-6));
    D.inner.gridfinity = { cells: D.gfCells.length, nx: D.rot90 ? D.gfNy : D.gfNx, ny: D.rot90 ? D.gfNx : D.gfNy,
      freeHeight: r2(free), units: fit(P.gfLip), lip: !!P.gfLip };
  }

  // Calidad: 'draft' mientras se edita (vista rápida: menos segmentos, sin
  // ranuras de sombra ni ayudas de impresión), 'preview' al soltar (modelo
  // completo) y 'final' para exportar.
  D.draft = P.quality === 'draft';
  D.seg = P.quality === 'final' ? 96 : D.draft ? 20 : 40;
  // Compartimentos: D.org (tapa) y D.orgB (base, misma distribución en el
  // "marco de tapa"; el motor la gira 180° — ver orgLayout.js).
  for (const [key, side, where, OBx] of [['org', 'lid', Msg('side.lid'), OB], ['orgB', 'base', Msg('side.base'), OBb]]) {
    let O = OBx ? orgLayout(D, P, side) : null;
    if (O && (O.cellL < 5 || O.cellW < 5 || O.depth < 3)) {
      warn.push(Msg('warn.orgCellsTooSmall', { where, l: O.cellL, w: O.cellW, d: O.depth }));
      O = null;
    }
    if (O && O.magnetWarn) warn.push(Msg('warn.magnetFallback', { where, why: O.magnetWarn }));
    if (O && O.magnetInfo && O.magnetInfo.note) warn.push(Msg('warn.magnetCount', { where, note: O.magnetInfo.note }));
    D[key] = O;
    if (!O && D.content[side] === 'org') D.content = { ...D.content, [side]: 'off' };
  }
  return D;
}

/** Radio de la cabeza del pasador impreso (pins.js usa el mismo). */
export const pinHeadR = (d) => 0.875 * d;

/** Octógono alargado (rectángulo L×W con esquinas recortadas c a 45°), antihorario. */
export function octagonPts(L, W, c) {
  const x = L / 2, y = W / 2;
  return [[-x + c, -y], [x - c, -y], [x, -y + c], [x, y - c], [x - c, y], [-x + c, y], [-x, y - c], [-x, -y + c]];
}

/** Qué Gridfinity se pide (admite el selector antiguo `gridfinity`). */
/**
 * Interior que fijan columnas y filas Gridfinity, o null. Con la placa interior
 * cada lado es N·42 + 0.5 (celdas enteras con 0.25 de holgura); solo con pies,
 * el exterior ocupa N celdas de una placa base (N·42 − 0.4: lo de un bin, 42·N − 0.5,
 * más 0.1 de margen para que la celda entre entera; pared ajustada a
 * líneas). Columnas = a lo largo (innerL), filas = a lo ancho (innerW).
 * `P` ya con el modo ahorro aplicado (su pared es la que cuenta).
 */
export function gfGridSize(P) {
  const on = gfGridOn(P);
  const cols = Math.round(P.gfCols || 0), rows = Math.round(P.gfRows || 0);
  if (!on || (cols < 1 && rows < 1)) return null;
  const lw = P.lineWidth || 0.45;
  const t = r2(P.snapToPrinter ? Math.max(3, Math.round(P.wall / lw)) * lw : P.wall);
  if (on === 'plate') {
    const side = (n) => (n < 1 ? null : r2(n * 42 + 0.5));
    return { L: side(cols), W: side(rows), cols, rows, on };
  }
  // Solo pies: la caja ENTERA (banda, bisagras, cierres) cabe en N·42 − 0.5,
  // como un bin. Lo que sobresale depende de la propia caja: se ajusta
  // derivándola unas veces (crece 1:1 con el interior). Se memoriza: derive
  // va en cada cambio y el contenido o el inserto no cambian el resultado.
  const mk = JSON.stringify(P, (k, v) => (GF_SIZE_SKIP.has(k) || (k === 'innerL' && cols >= 1) || (k === 'innerW' && rows >= 1) ? undefined : v));
  const hit = gfSizeMemo.get(mk);
  if (hit) return { ...hit };
  const res = gfFeetSize(P, cols, rows, t, on);
  gfSizeMemo.set(mk, res);
  if (gfSizeMemo.size > 16) gfSizeMemo.delete(gfSizeMemo.keys().next().value);
  return { ...res };
}
const gfSizeMemo = new Map();
// Lo que no cambia el tamaño de la caja (contenido, insertos, ayudas de impresión, vista).
const GF_SIZE_SKIP = new Set(['contentPolys', 'contentObjects', 'insertMode', 'insertH', 'insertTol', 'pocketTol', 'insertDeck',
  'fingerCount', 'fingerD', 'fingerPos', 'objClearance', 'objRotate', 'objSpacing', 'objRotateAllow', 'partColors', 'plateMode', 'quality']);
function gfFeetSize(P, cols, rows, t, on) {
  const fl = (v) => Math.floor(v * 10 + 1e-6) / 10;
  let L = cols >= 1 ? fl(cols * 42 - 0.5 - 2 * (t + 3)) : P.innerL, W = rows >= 1 ? fl(rows * 42 - 0.5 - 24) : P.innerW;
  for (let k = 0; k < 6; k++) {
    const D = derive({ ...P, gfCols: 0, gfRows: 0, innerL: Math.max(10, L), innerW: Math.max(10, W) });
    const R = gfReach(D);
    const ex = 2 * R.x - D.Li, ey = R.yp + R.yn - D.Wi;
    const [eL, eW] = D.rot90 ? [ey, ex] : [ex, ey];
    const L2 = cols >= 1 ? fl(cols * 42 - 0.5 - eL) : L, W2 = rows >= 1 ? fl(rows * 42 - 0.5 - eW) : W;
    if (Math.abs(L2 - L) < 0.05 && Math.abs(W2 - W) < 0.05) break;
    // Si oscila (salta de clase de tamaño), se queda con el menor: siempre cabe.
    L = k < 3 ? L2 : Math.min(L, L2); W = k < 3 ? W2 : Math.min(W, W2);
  }
  return { L: cols >= 1 ? Math.max(10, L) : null, W: rows >= 1 ? Math.max(10, W) : null, cols, rows, on };
}
/**
 * Alcance de la caja cerrada en el marco interno (X = lado largo): banda en
 * ±X, bisagras en +Y y cierres en −Y. Es lo que ocupa sobre una placa base.
 */
export function gfReach(D, Mx = {}) {
  return { x: D.Li / 2 + D.F, yp: D.Wi / 2 + D.F + (Mx.hGap ?? D.hGap ?? 0.5) + (D.rkLever ?? D.rk) + D.rk, yn: D.sh + 1.2 };
}
/**
 * ¿Apila con Gridfinity? Apilable con pies Gridfinity (se pone solo) o con
 * «Nervios de apilado» = Gridfinity (la interfaz enciende entonces los pies).
 */
export function gfStackOn(P) {
  return !!P.stackable && (gfWant(P).feet || P.stackRibs === 'gridfinity');
}
/** Qué rejilla fijan columnas y filas: 'plate' (placa interior), 'feet' (solo pies) o null. */
export function gfGridOn(P) {
  const w = gfWant(P);
  return w.plate ? 'plate' : w.feet || gfStackOn(P) ? 'feet' : null;
}
export function gfWant(P) {
  const g = P.gridfinity;
  return { feet: !!P.gfFeet || g === 'feet' || g === 'both' || g === true, plate: !!P.gfPlate || g === 'baseplate' || g === 'both' };
}

/** Gridfinity: unidad de altura, labio de apilado de los bins y holgura bajo el techo. */
export const GF_UNIT = 7, GF_LIP = 4.4, GF_TOP_CLR = 0.5;

/** Punto dentro de un polígono convexo antihorario (con margen m hacia dentro). */
export function insideConvex(pts, px, py, m = 0) {
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length];
    const ex = x1 - x0, ey = y1 - y0, l = Math.hypot(ex, ey);
    if ((ex * (py - y0) - ey * (px - x0)) / l < m) return false;
  }
  return true;
}

/** Distancia de un punto a un polígono convexo antihorario (0 dentro). */
export function distConvex(pts, px, py) {
  if (insideConvex(pts, px, py)) return 0;
  let d = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length];
    const ex = x1 - x0, ey = y1 - y0, l2 = ex * ex + ey * ey;
    const u = l2 ? Math.max(0, Math.min(1, ((px - x0) * ex + (py - y0) * ey) / l2)) : 0;
    d = Math.min(d, Math.hypot(px - x0 - u * ex, py - y0 - u * ey));
  }
  return d;
}

/** Reparte n elementos de longitud `len` dentro de `avail`, centrados. */
function spread(n, avail, len) {
  if (n <= 1) return [0];
  const half = Math.max(0, (avail - len) / 2);
  const edge = Math.min(half, Math.max(len / 2 + 4, avail * 0.32));
  const xs = [];
  for (let i = 0; i < n; i++) xs.push(r2(-edge + (2 * edge * i) / (n - 1)));
  return xs;
}

/**
 * Rigidez a flexión por mm de ancho (mm⁴/mm) de una pared de piel `t` con
 * nervios de `w` × `h` cada `p` mm por un lado (placa nervada "difuminada":
 * eje neutro común, Steiner). Flexión que curva la pared en vertical (el
 * vano corto de una pared de caja: entre fondo y banda), la que rigidizan
 * unos nervios verticales.
 */
export function ribbedI(t, w, h, p) {
  const As = t, Ar = (w * h) / p;
  const ys = t / 2, yr = t + h / 2;
  const yb = (As * ys + Ar * yr) / (As + Ar);
  return t ** 3 / 12 + As * (ys - yb) ** 2 + (w * h ** 3 / 12) / p + Ar * (yr - yb) ** 2;
}

/**
 * Nervios verticales de pared para el modo ahorro "nervado".
 * Reglas (diseño de nervios en plástico, adaptadas a FDM):
 *  - ancho = 2 líneas (≥ 50–60 % de la piel, mínimo imprimible y sin
 *    rechupes en FDM), alto = vuelo de la banda (≤ 3 × piel): la envolvente
 *    de la caja no cambia y los nervios sostienen el chaflán de la banda;
 *  - separación ≥ 2 × piel; se elige la MAYOR que iguala la rigidez de la
 *    pared maciza de 4 líneas (ribbedI), con tope de 40 mm;
 *  - nunca en las esquinas, ni frente a bisagras y cierres (± margen), ni en
 *    el camino de pasadores y tapones (se recortan alrededor de cada eje).
 * Devuelve null si no hay sitio o la banda es demasiado estrecha.
 */
function wallRibs(D, P, lw) {
  const w = r2(2 * lw), h = r2(D.bo), t = D.t;
  // Objetivo de rigidez: "ligero" = la pared maciza de 4 líneas (la de los
  // mínimos); "rígido" = la pared normal, la que tendría sin modo ahorro.
  const t4 = P._ecoRib === 'stiff' ? Math.max(D.t0, 4 * lw, 1.6) : Math.max(4 * lw, 1.6);
  if (h < 1.2 || D.stack) return null;
  const target = t4 ** 3 / 12;
  // Tope de separación: la piel entre dos nervios es una placa apoyada en
  // ellos; para que no sea más flexible que la pared original en su vano
  // (fondo → banda, H) su vano p cumple p⁴/t³ ≤ H⁴/t4³ → p ≤ H·(t/t4)^¾.
  const H = Math.max(10, D.Hb - D.bandH - D.bo);
  const pMax = clamp(H * (t / t4) ** 0.75, 12, 40);
  let pitch = 0;
  // Separación mínima: hueco entre nervios ≥ 2 × piel (regla de diseño).
  for (let p = Math.floor(pMax * 2) / 2; p >= 2 * t + w; p -= 0.5) if (ribbedI(t, w, h, p) >= target) { pitch = p; break; }
  if (!pitch) return null;
  const m = 2.5 + D.bo;                                   // margen frente a la mecánica
  const ex = D.Lo / 2 - D.ro - D.cham - 1 - w / 2, ey = D.Wo / 2 - D.ro - D.cham - 1 - w / 2;
  const spots = (half) => {
    if (half <= 0) return [];
    const n = Math.floor((2 * half) / pitch);
    const x0 = -(n * pitch) / 2;
    return Array.from({ length: n + 1 }, (_, i) => r2(x0 + i * pitch));
  };
  const blocked = (x, list, len) => list.some((xc) => Math.abs(x - xc) < len / 2 + m);
  const hingeSide = Math.sign(D.ya) || 1, latchSide = Math.sign(D.yp) || -1;
  const long = [];
  for (const side of [1, -1]) {
    for (const x of spots(ex)) {
      if (side === hingeSide && blocked(x, D.hinge.xs, D.hinge.len)) continue;
      if (side === latchSide && blocked(x, D.latch.xs, D.latch.span)) continue;
      long.push([x, side]);
    }
  }
  const short = [];
  for (const side of [1, -1]) for (const y of spots(ey)) short.push([y, side]);
  const n = long.length + short.length;
  if (!n) return null;
  // Ejes de pasadores/tapones: tubo libre a lo largo de X.
  const R = Math.max(D.capR ?? 2, pinHeadR(D.pinD), pinHeadR(D.latchPinD)) + 1.5;
  return { w, h, pitch: r2(pitch), long, short, n, axes: [[D.ya, D.za], [D.yp, D.zp]], axisR: r2(R),
    stiff: ribbedI(t, w, h, pitch) / target };
}
