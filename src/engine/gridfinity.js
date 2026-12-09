/**
 * gridfinity.js — Pies de anclaje Gridfinity (estándar de Zack Freedman).
 *
 * Perfil de un pie (desde la cama hacia arriba), celda de 42 mm:
 *   0.00 → 0.80 mm : chaflán 45°   35.6 → 37.2 mm   (r 0.8 → 1.6)
 *   0.80 → 2.60 mm : vertical      37.2 mm          (r 1.6)
 *   2.60 → 4.75 mm : chaflán 45°   37.2 → 41.5 mm   (r 1.6 → 3.75)
 * Encaja en cualquier placa base Gridfinity estándar.
 */
import { roundRect, prism, frustum, unionAll, circle, poly } from './geo.js';
import { rrOffset } from './seal.js';

export const GF_PITCH = 42;
export const GF_H = 4.75;

/** Un pie centrado en el origen, ocupando z ∈ [−4.75, 0]. */
export function foot(seg) {
  const a = roundRect(35.6, 35.6, 0.8, seg);
  const b = roundRect(37.2, 37.2, 1.6, seg);
  const c = roundRect(41.5, 41.5, 3.75, seg);
  return unionAll([
    frustum(a, 0, b, 0.8),
    prism(b, 0.8, 2.6),
    frustum(b, 2.6, c, GF_H),
    prism(c, GF_H - 0.01, GF_H + 0.3),   // solape con el fondo de la caja
  ]).translate([0, 0, -GF_H]);
}

/** Matriz de pies nx × ny centrada bajo la caja. */
export function gridfinityFeet(D) {
  const f = foot(D.seg);
  const out = D.gfFeetCells.map(([x, y]) => f.translate([x, y, 0]));
  return unionAll(out);
}

/**
 * Envolvente de apoyo sobre los pies: en cada altura z (desde la cara de
 * arriba de los pies) el contorno de los pies crecido z mm. Lo que quede
 * fuera colgaría a más de 45°: el fondo de la caja se recorta con esto y
 * gana un chaflán que nace de los pies (sin repisa volando).
 */
export function gridfinityEnvelope(D, h) {
  // Celda entera (42 mm). Las esquinas que dan al borde de la rejilla se
  // redondean como el pie (r 4 = 3.75 + 0.25): ni en las esquinas ni entre dos
  // pies del borde vuela un rincón del fondo sobre su radio. Cada celda se recorta por la
  // pared: lo que sobresale de ella (banda, nervios de esquina) sube a 45°
  // desde la cara de la pared aunque la celda siga más allá.
  const wall = rrOffset(D, D.t);
  const has = (x, y) => D.gfFeetCells.some(([a, b]) => Math.abs(a - x) < 0.5 && Math.abs(b - y) < 0.5);
  const n = Math.max(4, Math.round(D.seg / 4));
  return unionAll(D.gfFeetCells.map(([x, y]) => {
    const pts = [];
    for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]]) {
      if (has(x + 42 * sx, y) && has(x, y + 42 * sy)) { pts.push([x + 21 * sx, y + 21 * sy]); continue; }
      const ox = x + 17 * sx, oy = y + 17 * sy;
      for (let k = 0; k <= n; k++) { const t = (a0 + (90 * k) / n) * Math.PI / 180; pts.push([ox + 4 * Math.cos(t), oy + 4 * Math.sin(t)]); }
    }
    const top = poly(pts).intersect(wall);
    if (top.isEmpty()) return null;
    return frustum(top, -0.01, top.offset(h, 'Miter', 4), h);   // caras planas: sin astillas contra el radio de la pared
  }).filter(Boolean));
}

/**
 * Rejilla de la tapa para el apilado Gridfinity: placa base abierta (sin
 * fondo) del contorno de la tapa, con un hueco estándar en cada celda de los
 * pies y espigas de anclaje debajo. Se imprime boca abajo (las bocas sobre la
 * cama): los perfiles suben a 45° y no hay ningún techo. La boca de cada
 * hueco queda a gsS sobre la tapa y la rejilla se corta 0.4 por arriba
 * (crestas de 0.8 entre celdas). En las celdas del borde el hueco se abre por
 * el lado: los pies de la caja de arriba llegan recortados igual.
 */
export function gridfinityTop(D) {
  const z0 = D.Hb + D.Hl, S = z0 + D.gsS, zg = z0 + D.gsH, seg = D.seg;
  const a = roundRect(36.3, 36.3, 1.15, seg), b = roundRect(37.7, 37.7, 1.85, seg), c = roundRect(42, 42, 4, seg);
  const cell = unionAll([
    prism(a, z0 - 1, S - 4.65 + 0.01),
    frustum(a, S - 4.65, b, S - 3.95),
    prism(b, S - 3.95, S - 2.15),
    frustum(b, S - 2.15, c, S),
    prism(c, S - 0.01, S + 1),
  ]);
  const holes = unionAll(D.gfFeetCells.map(([x, y]) => cell.translate([x, y, 0])));
  let g = prism(rrOffset(D, D.t), z0, zg).subtract(holes);
  // Espigas con punta en chaflán (entran solas en su agujero).
  const { d, h } = D.gsPeg, r = d / 2;
  const peg = prism(circle(0, 0, r, seg), z0 - h + 0.4, z0 + 0.01).add(frustum(circle(0, 0, r - 0.4, seg), z0 - h, circle(0, 0, r, seg), z0 - h + 0.4));
  if (D.gsPegs.length) g = g.add(unionAll(D.gsPegs.map(([x, y]) => peg.translate([x, y, 0]))));
  return g;
}
