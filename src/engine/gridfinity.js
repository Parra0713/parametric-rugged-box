/**
 * gridfinity.js — Pies de anclaje Gridfinity (estándar de Zack Freedman).
 *
 * Perfil de un pie (desde la cama hacia arriba), celda de 42 mm:
 *   0.00 → 0.80 mm : chaflán 45°   35.6 → 37.2 mm   (r 0.8 → 1.6)
 *   0.80 → 2.60 mm : vertical      37.2 mm          (r 1.6)
 *   2.60 → 4.75 mm : chaflán 45°   37.2 → 41.5 mm   (r 1.6 → 3.75)
 * Encaja en cualquier placa base Gridfinity estándar.
 */
import { CS, roundRect, prism, frustum, unionAll, circle, poly } from './geo.js';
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
/**
 * Rectángulo de la caja metido `d` mm en los lados con reborde (D.gsRim) y
 * sin límite en los demás.
 */
function rimRect(D, d) {
  const r = D.gsRim.s, big = 1000, lim = (on, h) => (on ? h - d : big);
  const x0 = -lim(r[0], D.Lo / 2), x1 = lim(r[1], D.Lo / 2), y0 = -lim(r[2], D.Wo / 2), y1 = lim(r[3], D.Wo / 2);
  return poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
}

/**
 * Zona permitida (sólido convexo) para los huecos de la rejilla o para los
 * pies de la base en los lados con reborde: una cara a 45° que en la base
 * llega a la pared a ras del fondo (z = 0) y entra hacia abajo; la de la
 * rejilla es la misma, con la caja de arriba asentada, más la holgura de
 * apilado. null si no hay reborde.
 */
export function gsRimClip(D, which) {
  if (!D.gfStack || !D.gsRim?.s.some(Boolean)) return null;
  if (which === 'feet') return frustum(rimRect(D, D.gfH + 1), -D.gfH - 1, rimRect(D, -0.5), 0.5);
  // Rejilla: z del fondo de la caja de arriba; a la altura z la cara está a (zf − z) − holgura de la pared.
  const zf = D.Hb + D.Hl + D.gsSeat, za = D.Hb + D.Hl - 2, zb = zf + 2;
  return frustum(rimRect(D, zf - za - D.sclr), za, rimRect(D, zf - zb - D.sclr), zb);
}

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
  // Con reborde (una sola fila o columna) los huecos no llegan al borde.
  const clip = gsRimClip(D, 'grid');
  let holes = unionAll(D.gfFeetCells.map(([x, y]) => cell.translate([x, y, 0])));
  if (clip) holes = holes.intersect(clip);
  // Planta de la rejilla: su cara de abajo (más arriba los huecos solo
  // crecen). Si los huecos la parten (caja más estrecha que un hueco), solo
  // quedan los trozos con espigas (derive: D.gsPegs); las tiras de menos de
  // 2 líneas del borde no cuentan como unión ni se imprimen.
  const ar = roundRect(36.3, 36.3, 1.15, seg);
  let aHoles = CS().union(D.gfFeetCells.map(([x, y]) => ar.translate([x, y])));
  if (clip) aHoles = aHoles.intersect(rimRect(D, D.gsRim.w0));
  let plan = rrOffset(D, D.t).subtract(aHoles);
  if (D.gsPegs.length) {
    const m = D.lw, open = plan.offset(-m, 'Round', 2, seg).offset(m, 'Round', 2, seg);
    const dot = (p) => roundRect(0.2, 0.2, 0, 4).translate([p[0], p[1]]);
    const kept = open.decompose().filter((pc) => D.gsPegs.some((p) => pc.intersect(dot(p)).area() > 0));
    plan = plan.intersect(CS().union(kept).offset(m + 0.01, 'Round', 2, seg));
  }
  let g = prism(plan, z0, zg).subtract(holes);
  // Espigas con punta en chaflán (entran solas en su agujero).
  const { d, h } = D.gsPeg, r = d / 2;
  const peg = prism(circle(0, 0, r, seg), z0 - h + 0.4, z0 + 0.01).add(frustum(circle(0, 0, r - 0.4, seg), z0 - h, circle(0, 0, r, seg), z0 - h + 0.4));
  if (D.gsPegs.length) g = g.add(unionAll(D.gsPegs.map(([x, y]) => peg.translate([x, y, 0]))));
  return g;
}
