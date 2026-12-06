/**
 * help.js — Ilustraciones de la ayuda ampliada de los ajustes (issue #4).
 *
 * Cada ajuste confuso tiene un texto largo (`help.<clave>` en los
 * diccionarios) y aquí un esquema SVG: cortes y vistas en planta sin texto
 * (sirven para cualquier idioma), con los colores del visor tomados de
 * variables CSS (clases `f-*` en style.css). La parte animada lleva una
 * clase `fa-*`: un bucle corto que solo corre mientras la ayuda está abierta;
 * con «reducir movimiento» se ve la figura fija, que ya es el estado final.
 *
 * Marco de dibujo: viewBox 240 × 120, y hacia abajo. Corte típico: base
 * (U gris) y tapa (U invertida naranja) unidas a y = 52.
 */

const r = (x, y, w, h, c, rx = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}"${rx ? ` rx="${rx}"` : ''} class="${c}"/>`;
const p = (d, c) => `<path d="${d}" class="${c}"/>`;
const c = (cx, cy, rr, cl) => `<circle cx="${cx}" cy="${cy}" r="${rr}" class="${cl}"/>`;
const g = (cl, ...kids) => `<g class="${cl}">${kids.join('')}</g>`;
const tx = (x, y, s, cl = 'f-txt', anchor = 'middle') => `<text x="${x}" y="${y}" text-anchor="${anchor}" class="${cl}">${s}</text>`;
/** Cota vertical y horizontal (línea con topes). */
const dimV = (x, y0, y1) => p(`M${x - 4} ${y0}H${x + 4}M${x} ${y0}V${y1}M${x - 4} ${y1}H${x + 4}`, 'f-dim');
const dimH = (x0, x1, y) => p(`M${x0} ${y - 4}V${y + 4}M${x0} ${y}H${x1}M${x1} ${y - 4}V${y + 4}`, 'f-dim');
/** Hexágono de lados planos arriba y abajo. */
const hexPts = (cx, cy, rr) => Array.from({ length: 6 }, (_, i) => {
  const a = (Math.PI / 3) * i;
  return `${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`;
}).join(' ');
const hex = (cx, cy, rr, cl) => `<polygon points="${hexPts(cx, cy, rr)}" class="${cl}"/>`;

/** Corte de base (U) entre x0 y x1, fondo en yb, borde en yt, pared t. */
const baseU = (x0, x1, yt, yb, t = 6, cl = 'f-base') => p(`M${x0} ${yt}V${yb}H${x1}V${yt}H${x1 - t}V${yb - t}H${x0 + t}V${yt}Z`, cl);
/** Corte de tapa (U invertida) entre x0 y x1, techo en yt, borde en yb. */
const lidU = (x0, x1, yt, yb, t = 6, cl = 'f-lid') => p(`M${x0} ${yb}V${yt}H${x1}V${yb}H${x1 - t}V${yt + t}H${x0 + t}V${yb}Z`, cl);

export const FIGS = {
  /* ---------------- Caja ---------------- */
  // Tapa plana: la tapa baja hasta quedarse en la banda; el objeto llena la base.
  lidMin: () => [
    baseU(40, 200, 52, 108),
    r(52, 60, 136, 42, 'f-obj', 4),
    g('fa-squash', lidU(40, 200, 26, 52)),
    dimV(214, 40, 52),
  ],
  // Octógono: las esquinas que no caben en la cama se recortan a 45°.
  cornerCut: () => [
    r(70, 10, 100, 100, 'f-bed'),
    // Caja larga en diagonal: el rectángulo se sale de la cama; el octógono cabe.
    g('fa-fade', p('M59.9 28.2 L88.2 -0.1 L180.1 91.8 L151.8 120.1 Z', 'f-ghost')),
    p('M69.8 18.3 L78.3 9.8 L98.1 9.8 L170.2 81.9 L170.2 101.7 L161.7 110.2 L141.9 110.2 L69.8 38.1 Z', 'f-lidfill'),
  ],
  // Nervios de esquina: refuerzos verticales por fuera de cada esquina.
  cornerRibs: () => [
    r(60, 24, 120, 72, 'f-basefill', 10),
    g('fa-pop', ...[[60, 24], [180, 24], [60, 96], [180, 96]].map(([x, y]) => c(x, y, 9, 'f-acc'))),
    r(60, 24, 120, 72, 'f-basefill', 10),
  ],
  // Modo ahorro: la pared pasa de 6 a 4 líneas de extrusión (sin relleno).
  eco: () => [
    ...[0, 1, 2, 3].map((i) => r(84 + i * 14, 14, 12, 92, 'f-line-x', 6)),
    g('fa-fade', ...[4, 5].map((i) => r(84 + i * 14, 14, 12, 92, 'f-line-x f-dashed', 6))),
    dimH(84, 140, 112),
  ],
  // Nervado: piel fina de 3 líneas con nervios verticales hacia fuera.
  ecoDesign: () => [
    r(20, 20, 200, 16, 'f-basefill'),
    r(20, 76, 200, 9, 'f-basefill'),
    g('fa-pop', ...[30, 70, 110, 150, 190].map((x) => r(x, 85, 12, 16, 'f-acc'))),
  ],
  // Banda: la franja que rodea la unión y lleva bisagras y cierres.
  bandH: () => [
    r(50, 58, 140, 50, 'f-basefill', 3),
    r(50, 18, 140, 30, 'f-lidfill', 3),
    g('fa-pulse', r(44, 40, 152, 22, 'f-band', 3)),
    dimV(210, 40, 62),
  ],
  // Vuelo de la banda: cuánto sobresale de la pared (y el chaflán de 45° bajo ella).
  bandProud: () => [
    r(90, 10, 14, 100, 'f-basefill'),
    p('M104 40 H130 V64 L120 74 H104 Z', 'f-acc'),
    dimH(104, 130, 32),
    p('M120 74 L130 64', 'f-dim'),
  ],
  // Apilable: la base de una caja encaja sobre la tapa de otra igual.
  stackable: () => [
    r(60, 76, 120, 34, 'f-basefill', 3), r(60, 62, 120, 14, 'f-lidfill', 3),
    ...[80, 110, 140].map((x) => r(x, 57, 20, 5, 'f-acc')),
    g('fa-drop', r(60, 22, 120, 34, 'f-basefill', 3), r(60, 8, 120, 14, 'f-lidfill', 3)),
  ],
  // Nervios de apilado: rectos o el propio patrón de la tapa.
  stackRibs: () => [
    r(20, 20, 90, 80, 'f-lidfill', 8),
    ...[40, 60, 80].map((y) => r(28, y - 2, 74, 4, 'f-rib')),
    r(130, 20, 90, 80, 'f-lidfill', 8),
    g('fa-pop', ...[[152, 44], [175, 57], [198, 44], [152, 70], [198, 70], [175, 83], [175, 31]].map(([x, y]) => hex(x, y, 12, 'f-hexrib'))),
  ],
  // Placa Gridfinity interior: huecos en el suelo donde encajan los pies del bin.
  gfPlate: () => [
    baseU(30, 210, 30, 110),
    p('M36 104 V88 H44 L52 100 H82 L90 88 H98 L106 100 H136 L144 88 H152 L160 100 H190 L198 88 H204 V104 Z', 'f-plate'),
    g('fa-drop', p('M98 40 H144 V88 L136 100 H106 L98 88 Z', 'f-bin')),
  ],
  // Altura en unidades de 7 mm (+ labio de apilado del bin).
  gfUnits: () => [
    p('M90 104 L96 98 H144 L150 104 Z', 'f-plate'),
    p('M92 98 V30 H148 V98 Z', 'f-bin'),
    p('M92 30 V22 H100 V30 M140 30 V22 H148 V30', 'f-bin'),
    g('fa-pop', ...[0, 1, 2].map((i) => p(`M160 ${98 - i * 22.7}H172`, 'f-dim'))),
    p('M166 98 V30', 'f-dim'), p('M160 30H172', 'f-dim'),
    p('M80 14 H160', 'f-line f-dashed'),
  ],
  // Pies Gridfinity: la caja se apoya y se sujeta en una placa base.
  gfFeet: () => [
    p('M30 112 V92 H40 L50 102 H110 L120 92 H128 L138 102 H198 L208 92 H210 V112 Z', 'f-plate'),
    g('fa-drop', r(40, 30, 160, 58, 'f-basefill', 3), p('M48 88 H112 L104 100 H56 Z M128 88 H192 L184 100 H136 Z', 'f-basefill')),
  ],

  /* ---------------- Contenido ---------------- */
  // Pared entre objetos: lo que queda entre dos huecos del inserto.
  objSpacing: () => [
    r(30, 20, 180, 80, 'f-insert', 6),
    r(44, 34, 64, 52, 'f-hole', 14),
    r(132, 34, 64, 52, 'f-hole', 22),
    g('fa-pulse', r(108, 34, 24, 52, 'f-band')),
    dimH(108, 132, 108),
  ],
  // Qué lleva cada mitad: nada, inserto en blanco, con huecos o compartimentos.
  insertMode: () => [
    baseU(8, 60, 40, 100, 4),
    baseU(68, 120, 40, 100, 4), r(74, 50, 40, 46, 'f-insert'),
    baseU(128, 180, 40, 100, 4), r(134, 50, 40, 46, 'f-insert'), r(142, 50, 24, 26, 'f-hole', 6),
    baseU(188, 240, 40, 100, 4), ...[202, 214, 226].map((x) => r(x, 50, 3, 46, 'f-basefill')),
    g('fa-pop', r(192, 44, 44, 4, 'f-panel')),
  ],
  // Tapa interior: gira sobre sus pivotes y cierra los compartimentos.
  orgCover: () => [
    baseU(40, 200, 34, 104),
    ...[80, 120, 160].map((x) => r(x - 2, 46, 4, 52, 'f-basefill')),
    g('fa-swing', r(46, 38, 148, 6, 'f-panel', 2)),
    c(48, 41, 3.5, 'f-pin'),
  ],
  // Traba: imanes de disco a presión cara con cara (o un clic mecánico).
  orgLatch: () => [
    r(150, 30, 14, 80, 'f-basefill'),
    r(136, 40, 14, 12, 'f-basefill'),
    r(140, 42, 8, 8, 'f-magnet'),
    g('fa-drop', r(40, 24, 112, 6, 'f-panel', 2), r(136, 30, 14, 10, 'f-panel'), r(140, 32, 8, 6, 'f-magnet')),
  ],
  // Tolerancia del objeto: el juego entre el objeto y su hueco.
  pocketTol: () => [
    r(40, 20, 160, 80, 'f-insert', 6),
    r(70, 34, 100, 52, 'f-hole', 18),
    g('fa-pulse', r(76, 40, 88, 40, 'f-obj', 14)),
    dimH(164, 170, 60),
  ],

  /* ---------------- Tapa ---------------- */
  // Acabado: grabado (celdas hundidas) o en relieve (nervios que sobresalen).
  relief: () => [
    p('M10 50 H110 V80 H10 Z', 'f-lidfill'),
    ...[22, 52, 82].map((x) => r(x, 50, 20, 8, 'f-hole')),
    p('M130 50 H230 V80 H130 Z', 'f-lidfill'),
    g('fa-pop', ...[130, 160, 190, 220].map((x) => r(x, 42, 10, 8, 'f-lidfill'))),
  ],
  // Grosor de línea: el ancho de los nervios entre celdas del patrón.
  patternRib: () => [
    r(30, 14, 180, 92, 'f-lidfill', 8),
    ...[[90, 40], [150, 40], [120, 77], [60, 77], [180, 77]].map(([x, y]) => hex(x, y, 22, 'f-hole')),
    g('fa-pulse', p('M112 40 L128 40', 'f-dimbold')),
  ],

  /* ---------------- Mecánica ---------------- */
  // Robustez: la mecánica crece con la caja (XS, S, M, L).
  sizeClass: () => [
    ...[[40, 7], [90, 10], [148, 14], [206, 19]].map(([x, rr]) => c(x, 60, rr, 'f-lidfill') + c(x, 60, rr * 0.35, 'f-hole')),
    tx(40, 104, 'XS'), tx(90, 104, 'S'), tx(148, 104, 'M'), tx(206, 104, 'L'),
  ],
  // Pasadores: trozo de filamento de 1,75 mm o pasador impreso a presión.
  pinMode: () => [
    ...[0, 1, 2, 3, 4].map((i) => r(40 + i * 32, 44, 30, 32, (i % 2 ? 'f-lidfill' : 'f-basefill'), 4)),
    g('fa-slide', r(20, 58, 200, 4, 'f-pinline', 2)),
  ],
  // Tolerancia de pasadores: el juego por lado entre pasador y agujero.
  clearance: () => [
    r(70, 20, 100, 80, 'f-basefill', 6),
    c(120, 60, 26, 'f-hole'),
    g('fa-pulse', c(120, 60, 22, 'f-pinfill')),
    dimH(142, 146, 60),
  ],
  // Junta: el cordón o la junta de TPU se aprieta en la ranura al cerrar.
  sealMode: () => [
    p('M40 110 V40 H90 V50 H104 V40 H200 V110 Z', 'f-basefill'),
    c(97, 49, 6, 'f-tpu'),
    g('fa-press', p('M40 16 V36 H93 V44 H101 V36 H200 V16 Z', 'f-lidfill')),
  ],
  // Compresión: cuánto se aplasta la junta al cerrar (25 % por defecto).
  gasketCompression: () => [
    c(80, 60, 22, 'f-tpu'),
    g('fa-squeeze', c(170, 60, 22, 'f-tpu')),
    p('M140 30 H200 M140 90 H200', 'f-line f-dashed'),
  ],
  // Precarga del cierre: lo que el gancho monta sobre el retén.
  latchPre: () => [
    r(30, 20, 80, 90, 'f-basefill'), r(30, 14, 80, 20, 'f-lidfill'),
    r(110, 22, 10, 8, 'f-lidfill'),
    g('fa-swingLatch', p('M116 110 V32 H134 V46 H126 V110 Z', 'f-latch')),
    r(110, 26, 10, 4, 'f-acc'),
  ],

  /* ---------------- Impresión ---------------- */
  // Ayudas de impresión: orejas en las esquinas de una pieza en diagonal.
  printAids: () => [
    r(60, 6, 120, 108, 'f-bed'),
    p('M84 30 L108 12 L172 92 L148 110 Z', 'f-basefill'),
    g('fa-pop', ...[[84, 30], [108, 12], [172, 92], [148, 110]].map(([x, y]) => c(x, y, 9, 'f-aid'))),
  ],
  // Puente máximo: tramo en el aire sin soporte (≤ 10 mm sale bien).
  maxBridge: () => [
    r(20, 50, 12, 50, 'f-basefill'), r(80, 50, 12, 50, 'f-basefill'),
    r(20, 44, 72, 6, 'f-lidfill'),
    r(140, 50, 12, 50, 'f-basefill'), r(208, 50, 12, 50, 'f-basefill'),
    g('fa-sag', p('M140 44 H220 V50 H140 Z', 'f-lidfill f-dashed')),
    tx(56, 116, '≤ 10 mm', 'f-txt f-oktxt'), tx(180, 116, '> 10 mm', 'f-txt f-errtxt'),
  ],
  // Línea de contracción: una ranura en V justo donde cambia el área de la capa.
  shadowLine: () => [
    r(40, 20, 160, 90, 'f-basefill', 4),
    g('fa-fade', p('M40 82 H200', 'f-shrink')),
    g('fa-pop', p('M40 78 L44 82 L40 86 M200 78 L196 82 L200 86', 'f-vgroove'), p('M40 82 H200', 'f-vline')),
  ],
  // Ajustar a la impresora: paredes de líneas enteras y alturas de capas enteras.
  snapToPrinter: () => [
    ...[0, 1, 2].map((i) => r(40 + i * 16, 20, 14, 80, 'f-line-x', 7)),
    r(88, 20, 8, 80, 'f-line-x f-dashed', 4),
    ...[0, 1, 2].map((i) => r(146 + i * 16, 20, 14, 80, 'f-line-x', 7)),
    g('fa-pop', p('M70 10 L102 110', 'f-errline'), p('M180 108 l6 6 l12 -14', 'f-okline')),
  ],
};

/** ¿Tiene este ajuste ayuda ilustrada? */
export const hasFig = (k) => Object.prototype.hasOwnProperty.call(FIGS, k);

/** SVG de la ilustración (cadena), decorativo: el texto ya lo explica. */
export function figSVG(k) {
  return `<svg class="help-fig" viewBox="0 0 240 120" aria-hidden="true" focusable="false">${FIGS[k]().join('')}</svg>`;
}

/** Ajustes que comparten ficha con otro (mismo concepto en la otra mitad). */
export const HELP_ALIAS = { lidMode: 'insertMode', orgBCover: 'orgCover' };
