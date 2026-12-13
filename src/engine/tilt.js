/**
 * tilt.js — Impresión inclinada cuando la pieza no cabe plana en la cama.
 *
 * Estrategia (tres frentes, optimizando material, tiempo y fiabilidad):
 *
 * 1. ÁNGULO: se prefiere 45°. Una caja abierta inclinada 45° sobre un eje
 *    horizontal deja fondo y paredes a 45°, el límite de voladizo que FDM
 *    imprime sin soporte. Si 45° no cabe en X×Y×Z se elige el ángulo factible
 *    más cercano a 45°, con el eje que acorta la dimensión que no cabía.
 *
 * 2. CORTE DIAGONAL DE CONTACTO: inclinada, la caja apoyaría en una arista
 *    (contacto lineal → se despega en las primeras capas). Se recorta esa
 *    arista con un plano paralelo a la cama hasta lograr una franja plana de
 *    apoyo de ≥ 8–15 mm, sin llegar a la cavidad: se conserva al menos un
 *    espesor de pared bajo el corte. El chaflán resultante forma parte del
 *    diseño (arista biselada, típica de maletines rugerizados).
 *
 * 3. ALETAS DE SOPORTE (en vez de cuña maciza o árboles):
 *    - Láminas verticales de 2 líneas en planos perpendiculares al eje de
 *      inclinación: siguen exactamente la cara inferior de la pieza.
 *    - Separación de una holgura con la pieza; solo unos "dientes" de una
 *      línea, cada 6 mm, tocan la pieza (se rompen limpio).
 *    - Aletas en ambos extremos (soporte perimetral) y repartidas por el
 *      interior cada ~25 mm: las caras a ≤ 45° se sostienen solas, las aletas
 *      dan estabilidad lateral (la pieza inclinada tiende a volcar).
 *    - Pie ensanchado de 2 capas en la base de cada aleta (adherencia).
 *    Resultado típico: 5–15 % del material de una cuña de soporte.
 */
import { CS, M, prism, mark, release } from './geo.js';

/* ---------- Matrices ---------- */
export function mul4(a, b) {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
    for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}
/** Inversa de una matriz rígida (rotación + traslación). */
export function invRigid(m) {
  const r = [m[0], m[4], m[8], 0, m[1], m[5], m[9], 0, m[2], m[6], m[10], 0, 0, 0, 0, 1];
  const t = [m[12], m[13], m[14]];
  r[12] = -(r[0] * t[0] + r[4] * t[1] + r[8] * t[2]);
  r[13] = -(r[1] * t[0] + r[5] * t[1] + r[9] * t[2]);
  r[14] = -(r[2] * t[0] + r[6] * t[1] + r[10] * t[2]);
  return r;
}
export const Tm = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
export function rotAxis(axis, deg) {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return axis === 'X'
    ? [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]
    : [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1];
}

/* ---------- 2. Corte diagonal de contacto ---------- */

/**
 * Área de los agujeros "grandes" de una sección: un agujero tan largo como la
 * pieza indica que el corte ya alcanzó la cavidad. Los huecos pequeños
 * (celdas del grabado, ranuras de sombra, taladros) no cuentan.
 */
function bigHoleArea(cs, minArea) {
  if (cs.isEmpty()) return 0;
  let a = 0;
  for (const c of cs.toPolygons()) {
    let s = 0;
    for (let i = 0; i < c.length; i++) { const [x0, y0] = c[i], [x1, y1] = c[(i + 1) % c.length]; s += x0 * y1 - x1 * y0; }
    s /= 2;
    if (s < -minArea) a += -s;
  }
  return a;
}

/**
 * Recorta la arista inferior de la pieza inclinada `R` (z ≥ zmin).
 * @param axisLen longitud de la pieza a lo largo del eje de inclinación
 * @param RB      sólido en el que buscar la cavidad (por defecto R)
 * @returns {h, width} altura del corte sobre zmin y ancho de la franja
 */
export function contactCut(R, zmin, axisLen, t, lh, RB = R) {
  const target = Math.min(15, Math.max(6, 0.06 * axisLen));
  // (Cada corte se libera en cuanto se mide: son decenas de secciones.)
  const m0 = mark();
  const width = (h) => { const w = R.slice(zmin + h).area() / axisLen; release(m0); return w; };
  // Altura a la que el corte alcanzaría la cavidad (aparece un agujero).
  const minA = 2 * axisLen;
  let hBreach = 30;
  for (let h = 0.4; h < 30; h += 0.4) {
    const breach = bigHoleArea(RB.slice(zmin + h), minA) > 0;
    release(m0);
    if (breach) { hBreach = h; break; }
  }
  const hMax = Math.max(0, hBreach - t * 1.2);               // deja ≥ 1 pared bajo el corte
  let lo = 0, hi = hMax;
  if (width(hi) < target) lo = hi;                           // no llega: corta lo máximo seguro
  for (let k = 0; k < 18 && hi - lo > 0.05; k++) {
    const mid = (lo + hi) / 2;
    if (width(mid) >= target) hi = mid; else lo = mid;
  }
  let h = Math.round(Math.min(hi, hMax) / lh) * lh;           // en capas enteras
  if (h < lh) h = 0;
  return { h, width: h > 0 ? Math.round(width(h) * 10) / 10 : 0, target };
}

/* ---------- 3. Aletas de soporte ---------- */

/**
 * Región bajo la envolvente inferior de una sección 2D P (u horizontal,
 * v vertical): columnas bajo cualquier arista menos el barrido hacia arriba.
 */
function shadowBelow(P) {
  const b = P.bounds();
  const big = b.max[1] + 100;
  const up = [], down = [];
  for (const poly0 of P.toPolygons()) {
    for (let i = 0; i < poly0.length; i++) {
      const [x0, y0] = poly0[i], [x1, y1] = poly0[(i + 1) % poly0.length];
      if (Math.abs(x1 - x0) < 1e-6) continue;
      const [a, c] = x0 < x1 ? [[x0, y0], [x1, y1]] : [[x1, y1], [x0, y0]];
      up.push([a, c, [c[0], big], [a[0], big]]);              // barrido hacia arriba
      down.push([[a[0], 0], [c[0], 0], c, a]);                // columna hasta la cama
    }
  }
  // Solo columnas que tienen pieza encima, y por debajo de su punto más bajo.
  const below = CS().ofPolygons(down, 'Positive');
  return below.subtract(CS().ofPolygons(up, 'Positive').add(P));
}

/**
 * Aletas bajo la pieza inclinada R (ya apoyada en z = 0).
 * @param axis eje de inclinación ('X' o 'Y'): las aletas son perpendiculares
 */
export function supportFins(R, axis, lw, lh, opt = {}) {
  const bb = R.boundingBox();
  const ax = axis === 'X' ? 0 : 1;
  const a0 = bb.min[ax], a1 = bb.max[ax];
  const len = a1 - a0;
  const spacing = opt.spacing > 0 ? opt.spacing : 40;
  const n = Math.max(3, Math.ceil(len / spacing) + 1);
  const thick = 2 * lw;                 // 2 líneas
  const gap = opt.gap > 0 ? opt.gap : Math.max(0.25, lh * 1.5); // holgura con la pieza
  const pitch = opt.pitch > 0 ? opt.pitch : 6;
  // Dientes de UNA línea que se quedan a `contact` de la pieza, sin solaparla:
  // el laminador los arrima lo justo para sujetar y se separan limpios. (Antes
  // eran del grueso de la aleta y entraban 0.05 mm en la pieza: se soldaban.)
  const toothT = lw;
  const contact = Math.max(0, Math.min(opt.contact ?? 0.1, gap - 0.1));
  // Huella de las dos primeras capas de la pieza con un margen de una línea:
  // ni el pie ni la aleta la tocan (se fundían con el bisel de apoyo y
  // dejaban una cicatriz en la cara que apoya). Se crea antes de la primera
  // marca: sobrevive a las liberaciones del bucle.
  const gapB = Math.max(0.5, lw);
  const bot = R.slice(lh / 2).add(R.slice(1.5 * lh)).offset(gapB, 'Round', 2, 16);
  const botKeep = bot.isEmpty() ? null : prism(bot, -1, 2 * lh + 0.01);
  const reachF = opt.reach > 0 ? opt.reach / 100 : null;   // null = hasta el centro de masa
  // Transformación que lleva el plano de la aleta a "horizontal" para cortar:
  //  eje X → planos x = cte → (x,y,z)→(y,z,x) ; eje Y → (x,y,z)→(x,z,−y).
  const toSlice = axis === 'X'
    ? [0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1]
    : [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1];
  const back = invRigid(toSlice);
  const Rs = R.transform(toSlice);
  const fins = [];
  let vol = 0;
  let m0 = mark();
  for (let i = 0; i < n; i++) {
    // Lo de la aleta anterior (secciones, celosía, dientes) ya no hace falta.
    release(m0, fins);
    m0 = mark();
    const pos = a0 + 3 + ((len - 6) * i) / (n - 1);
    const h = axis === 'X' ? pos : -pos;
    const P = Rs.slice(h);
    if (P.isEmpty()) continue;
    // La aleta tiene grueso: hacia los extremos redondeados de la pieza, la
    // sección a ±grueso/2 asoma más que la del plano central y la aleta se
    // metía en ella. La holgura se mide contra todas, y la sombra (lo que
    // queda bajo la pieza) también: con la sombra del plano central, la
    // holgura de las otras secciones dejaba trozos de aleta colgando en el
    // aire (OrcaSlicer: "floating regions").
    const at = (d) => Rs.slice(h + d);
    const Pw = P.add(at(-thick / 2 - gap)).add(at(-thick / 2)).add(at(thick / 2)).add(at(thick / 2 + gap));
    const sh = shadowBelow(Pw);
    const keep = sh.subtract(Pw.offset(gap, 'Round', 2, 16));
    // Estabilidad sin desperdicio: basta con que las aletas lleguen un poco
    // más allá de la vertical del centro de masa (las caras a ≤ 45° se
    // sostienen solas). El material de una aleta crece con el cuadrado de su
    // altura, así que recortarla aquí ahorra ~60 %.
    const pb0 = P.bounds();
    const w = pb0.max[0] - pb0.min[0], uc = (pb0.min[0] + pb0.max[0]) / 2;
    let vmin = Infinity, ulow = uc;
    for (const c of P.toPolygons()) for (const [u, v] of c) if (v < vmin) { vmin = v; ulow = u; }
    // Límite: centro de masa + 15 % del ancho, o el % fijado por el usuario
    // medido desde la arista de apoyo.
    const lim = reachF != null
      ? (ulow <= uc ? pb0.min[0] + reachF * w : pb0.max[0] - reachF * w)
      : (ulow <= uc ? uc + 0.15 * w : uc - 0.15 * w);
    const reach = ulow <= uc
      ? CS().square([lim - (pb0.min[0] - 5), pb0.max[1] + 10], false).translate([pb0.min[0] - 5, -1])
      : CS().square([pb0.max[0] + 5 - lim, pb0.max[1] + 10], false).translate([lim, -1]);
    // Restos de menos de 1 mm de ancho no sirven como aleta.
    let fin = keep.intersect(reach).offset(-0.5, 'Square').offset(0.5, 'Square');
    if (fin.isEmpty()) continue;
    // Aligerado en celosía (diagonales a 45°: se imprimen sin puentes):
    // se conserva un marco y el borde superior completo. Cada capa corta la
    // celosía en horizontal: entre dos rombos vecinos quedan `node` mm (antes,
    // con rombos de 8 cada 12, 0.7 mm: menos de una línea con boquilla de
    // 0.6–0.8, y la aleta se partía por esos cuellos).
    const frame = Math.max(2.5, 3 * lw);
    const inner = fin.offset(-frame, 'Square');
    if (!inner.isEmpty()) {
      const ib = inner.bounds(), cells = [];
      const node = Math.max(2.5, 4 * lw);
      const pitch = 12 * Math.max(1, lw / 0.6), side = (pitch - node) / Math.SQRT2;
      for (let u = ib.min[0] - pitch; u <= ib.max[0] + pitch; u += pitch)
        for (let v = ib.min[1] - pitch; v <= ib.max[1] + pitch; v += pitch)
          cells.push(CS().square([side, side], true).rotate(45).translate([u, v]));
      // Solo rombos ENTEROS: uno recortado por el marco se juntaba con su
      // vecino y el nudo entre ambos quedaba como una punta hacia abajo en
      // el aire. Entero, cada hueco tiene su techo a 45° y ningún nudo cuelga.
      const full = cells.filter((c) => c.subtract(inner).area() < 1e-3);
      if (full.length) fin = fin.subtract(CS().union(full));
    }
    // Dientes de contacto: tiras de 1 línea cada `pitch` mm que cruzan la
    // holgura hasta `contact` de la pieza (medida en su propio grueso).
    const pb = P.bounds();
    const bars = [];
    for (let u = Math.ceil(pb.min[0] / pitch) * pitch; u <= pb.max[0]; u += pitch) bars.push(CS().square([lw, pb.max[1] + 5], false).translate([u - lw / 2, 0]));
    let teeth = null;
    if (bars.length && contact < gap) {
      const Pt = P.add(at(-toothT / 2)).add(at(toothT / 2));
      const band = Pw.offset(gap + 0.3, 'Round', 2, 16).subtract(Pt.offset(contact, 'Round', 2, 16));
      // Solo junto a la parte útil de la aleta (no dientes sueltos).
      teeth = band.intersect(CS().union(bars)).intersect(fin.offset(gap + 0.6, 'Square'));
      // Solo los dientes que nacen SOBRE la aleta: uno al lado de su borde
      // (donde se corta por el alcance) la toca de lado pero empieza más
      // abajo, en el aire.
      const own = teeth.decompose().filter((c) => !c.intersect(fin).isEmpty());
      teeth = own.length ? CS().union(own) : null;
    }
    // Pie: dos capas, 6 mm de ancho total, bajo la aleta.
    const foot = fin.intersect(CS().square([pb.max[0] - pb.min[0] + 20, 2 * lh], false).translate([pb.min[0] - 10, 0]));
    const finSolid = prism(fin, h - thick / 2, h + thick / 2);
    const footSolid = prism(foot.offset(1.5, 'Square').intersect(CS().square([1e4, 2 * lh], false).translate([-5e3, 0])), h - 3, h + 3);
    let s = finSolid.add(footSolid);
    if (teeth) s = s.add(prism(teeth, h - toothT / 2, h + toothT / 2));
    s = s.transform(back);
    if (botKeep) s = s.subtract(botKeep);
    // Solo lo que nace en la cama: un diente o una astilla que la holgura
    // deja suelta flotaría (OrcaSlicer: "floating regions").
    const bits = s.decompose();
    const keepB = bits.filter((c) => c.volume() > 0.5 && c.boundingBox().min[2] < 0.6 * lh);
    if (keepB.length < bits.length) s = M().compose(keepB);
    if (!keepB.length) continue;
    vol += s.volume();
    fins.push(s);
  }
  release(m0, fins);
  if (!fins.length) return null;
  return { solid: M().union(fins), volume: Math.round(vol), count: fins.length, gap };
}

/** Volumen de una cuña maciza equivalente (para comparar el ahorro). */
export function wedgeVolume(R, lh) {
  const bb = R.boundingBox();
  let v = 0;
  // Volumen bajo la envolvente inferior ≈ Σ capas del área de la sombra.
  const step = Math.max(lh * 5, (bb.max[2] - bb.min[2]) / 60);
  const m0 = mark();
  for (let z = step / 2; z < bb.max[2]; z += step) {
    const s = R.slice(z);
    if (!s.isEmpty()) v += s.hull().area() * step;
    release(m0);
  }
  return Math.round(Math.max(0, v - R.volume()));
}


/* ---------- 4. Voladizos de partes salientes (bisagras, cierres) ---------- */

/**
 * Detector de voladizos por capas.
 *
 * Una capa k está soportada si cada punto queda a ≤ step·tan(θ) de la capa
 * anterior (θ = ángulo máximo de voladizo, 50° por defecto: imprimible sin
 * soporte en PLA/PETG con buena ventilación). Lo que no cumple es un voladizo
 * o una "isla" que empezaría en el aire (típico del primer borde de un nudillo
 * o de una mejilla de cierre cuando la caja se inclina 45°).
 *
 * Se corta como el slicer: una sección por capa (step = altura de capa), a
 * media altura de cada capa. Con un paso mayor, un voladizo más bajo que el
 * paso caía entre dos cortes y el slicer lo marcaba aunque aquí pasara.
 * Cada capa deja TIRAS (lo que sobresale de la anterior más de
 * step·tan θ). En una cara algo más tendida que θ son muy finas (a 55° y
 * capa de 0.4, 0.1 mm): antes se borraban como astillas (< lw/2) y la cara
 * entera quedaba sin soporte. Ahora solo se quita el ruido del teselado y las
 * tiras se agrupan en ZONAS (capas seguidas que se tocan); lo que cuenta es la
 * zona entera:
 *  - una zona que empieza en el aire (isla) siempre se soporta;
 *  - un labio pegado a la pieza más estrecho que `lipW` (≈ 2 líneas, ≥ 1.5 mm) se
 *    imprime solo: p. ej. el reborde de 0.8 mm de las celdas del patrón de la
 *    tapa, que generaba columnas de 145 mm para sostener una ceja de 2 capas;
 *  - menos de `minArea` mm² en toda la zona, tampoco.
 * @param R       sólido en orientación de impresión (z ≥ 0)
 * @param helper  sólido que ya da soporte (aletas), o null
 * Las ayudas (aletas, soportes) se separan de la pieza a propósito para que
 * se desprendan (`helperGap`, en vertical y en horizontal): su capa de debajo
 * cuenta como apoyo a través de esa holgura, como el «top Z distance» de los
 * soportes del slicer.
 * @param opt     { step: altura de capa, lw: ancho de línea, angle, minArea, helperGap, lipW }
 * @returns [{ z (base de la capa del voladizo), region: CrossSection, area }]
 */
export function overhangRegions(R, helper, opt = {}) {
  const step = opt.step || 0.2;
  const lw = opt.lw || 0.45;
  const noise = 0.02;                       // radio de limpieza: solo ruido del teselado
  const tanT = Math.tan(((opt.angle || 50) * Math.PI) / 180);
  const minA = opt.minArea || 3;            // mm² por zona: menos es una punta que el slicer cubre con un puente corto ("remove small overhangs")
  const lipW = opt.lipW ?? Math.max(1.5, 2 * lw);
  const bb = R.boundingBox();
  const g = helper ? Math.max(0, opt.helperGap || 0) : 0;
  // Cientos de capas (una por capa de impresión), cada una con sus cortes y
  // desplazamientos: se libera lo de cada capa al acabarla (solo siguen vivos
  // el corte anterior y las tiras encontradas). Era el mayor consumo de
  // memoria de toda la caja.
  const raw = [], kept = [];
  // Lo que sostiene la capa z: la capa anterior de la pieza y, a través de
  // su holgura, la de las ayudas.
  const below = (z, r, n = 1) => {
    if (!helper) return r;
    const h = helper.slice(Math.max(step / 2, z - n * step - g));
    return h.isEmpty() ? r : r.add(g ? h.offset(g, 'Round', 2, 12) : h);
  };
  // Filtro de astillas sin perder pendientes: lo que sobresale respecto a N = 5
  // capas más abajo (con N veces la tolerancia) son tiras N veces más anchas
  // en una cara tendida; ahí, lo más fino que media línea es un escalón de
  // una sola capa o ruido (p. ej. el borde de 0.2 mm sobre los pies
  // Gridfinity) y se descarta. De cada capa se conserva solo lo que cae dentro.
  const N = 5, sliver = lw / 4;
  const m0 = mark();
  const hist = [R.slice(step / 2)];                      // cortes de las últimas capas (primera capa)
  let k = 0;
  for (let z = step * 1.5; z < bb.max[2] - 0.01; z += step, k++) {
    const cur = R.slice(z);
    if (!cur.isEmpty()) {
      const reach = below(z, hist[hist.length - 1]).offset(step * tanT, 'Round', 2, 12);
      let U = cur.subtract(reach);
      U = U.offset(-noise, 'Square').offset(noise, 'Square');
      const wholes = U.decompose();
      let sig = null;
      if (wholes.length) {
        const n = Math.min(N, hist.length);
        const ref = n === 1 ? reach : below(z, hist[hist.length - n], n).offset(n * step * tanT, 'Round', 2, 12);
        sig = cur.subtract(ref).offset(-sliver, 'Square').offset(sliver + noise, 'Square');
      }
      for (const whole of wholes) {
        // Isla: no toca nada de lo que la sostiene (empieza en el aire). Se
        // decide con la tira entera, antes de recortarla.
        const island = whole.offset(0.05, 'Square').intersect(reach).isEmpty();
        for (const piece of whole.intersect(sig).decompose()) {
          const a = piece.area();
          if (a < 0.05) continue;
          raw.push({ k, z: z - step / 2, region: piece, area: a, island, b: piece.bounds() });   // z = base de la capa: el soporte acaba en un límite de capa
          kept.push(piece);
        }
      }
    }
    hist.push(cur);
    if (hist.length > N) hist.shift();
    release(m0, [...hist, ...kept]);
  }
  // Zonas: unión de tiras de capas consecutivas que se tocan (union‑find).
  const par = raw.map((_, i) => i);
  const find = (i) => (par[i] === i ? i : (par[i] = find(par[i])));
  const near = (a, b, d) => a.min[0] - d <= b.max[0] && b.min[0] - d <= a.max[0] && a.min[1] - d <= b.max[1] && b.min[1] - d <= a.max[1];
  // Dos tiras seguidas de una pendiente quedan separadas por la tolerancia de una capa.
  const join = step * tanT + 0.1;
  let p0 = 0;                                            // primera tira de la capa anterior
  for (let i = 0, j0 = 0; i < raw.length; i++) {
    if (i > 0 && raw[i].k !== raw[i - 1].k) { p0 = j0; j0 = i; }
    for (let j = p0; j < j0; j++) {
      if (raw[j].k !== raw[i].k - 1 || !near(raw[i].b, raw[j].b, join)) continue;
      if (!raw[i].region.offset(join, 'Square').intersect(raw[j].region).isEmpty()) par[find(i)] = find(j);
    }
    release(m0, kept);
  }
  const zones = new Map();
  raw.forEach((r, i) => { const z = find(i); if (!zones.has(z)) zones.set(z, []); zones.get(z).push(r); });
  const out = [];
  for (const zs of zones.values()) {
    const area = zs.reduce((s, r) => s + r.area, 0);
    if (area < minA) continue;
    if (!zs.some((r) => r.island)) {
      // Labio pegado a la pieza: se soporta solo si su huella es más ancha que
      // lipW. En una pendiente, entre las tiras de dos capas queda justo la
      // tolerancia de una capa: se cierra antes de medir.
      const d = (step * tanT) / 2 + 0.05;
      const fp = CS().union(zs.map((r) => r.region.offset(d, 'Square')));
      const ok = !fp.offset(-lipW / 2 - d, 'Square').isEmpty();
      release(m0, kept);
      if (!ok) continue;
    }
    for (const r of zs) out.push({ z: r.z, region: r.region, area: r.area });
  }
  out.sort((a, b) => a.z - b.z);
  release(m0, out.map((r) => r.region));
  return out;
}

/** Ancho inscrito de una sección 2D, hasta `cap` (búsqueda binaria). */
function inscribed(cs, cap) {
  if (!cs.offset(-cap / 2, 'Round', 2, 12).isEmpty()) return cap;
  let lo = 0, hi = cap / 2;
  for (let i = 0; i < 10; i++) { const m = (lo + hi) / 2; if (cs.offset(-m, 'Round', 2, 12).isEmpty()) hi = m; else lo = m; }
  return 2 * lo;
}

/**
 * Altura a la que apoya una columna de huella `foot` que acaba en `top`: la
 * cara superior de la pieza más alta que cubre ≥ 90 % de la huella por debajo
 * de `from` (la tira más baja del voladizo: por encima, la huella es la
 * propia pieza que sobresale), o 0 (cama).
 */
function landing(R, foot, from, top, lh) {
  const fa = foot.area();
  if (fa <= 0) return 0;
  const m0 = mark();
  const Rc = R.intersect(prism(foot, 0, top));
  let land = 0;
  if (!Rc.isEmpty()) {
    for (let z = from - lh / 2; z > lh; z -= lh) {
      const s = Rc.slice(z);
      if (!s.isEmpty() && s.area() >= 0.9 * fa) { land = Math.ceil((z + lh / 2) / lh) * lh; break; }
    }
  }
  release(m0);
  return land;
}

/**
 * Soportes locales para los voladizos detectados.
 *
 * Estrategia (equivale a los soportes "de rejilla con interfaz" de un slicer,
 * pero generados en el modelo, solo donde hacen falta):
 *  - Columna vertical bajo cada voladizo, hasta la cama o hasta la superficie
 *    de la pieza que haya debajo (separación de 1 capa en Z y ≥ 0.4 mm en
 *    XY, más con boquillas gruesas), con un ancho mínimo y engordada si es
 *    esbelta (alto > 12 × ancho), y pie ensanchado si es alta.
 *  - Interior en rejilla de paredes de 2 líneas cada `pitch` mm (ligera y
 *    rígida), con una interfaz maciza de 2 capas arriba (superficie plana para
 *    que el voladizo apoye) y un pie macizo de 2 capas abajo (adherencia).
 *  - La separación de 1 capa con la pieza hace que se desprendan a mano.
 */
export function overhangSupports(R, regions, lw, lh, opt = {}) {
  if (!regions.length) return null;
  const gapZ = opt.gapZ ?? lh;
  // Holgura lateral y paso de la rejilla, a escala de la boquilla: con 0.8 mm
  // una holgura de 0.4 se cierra con el aplastado de la línea (se suelda) y
  // una rejilla de 3 mm con paredes de 1.6 deja celdas de 1.4: un bloque.
  const gapXY = opt.gapXY ?? Math.max(0.4, 0.6 * lw);
  const pitch = Math.max(opt.pitch || 3, 5 * lw);
  // Columna exenta: ancho mínimo y esbeltez máxima (alto / ancho). Las tiras
  // de 1.4 mm y 145 mm de alto oscilaban y caían a mitad de impresión.
  const wMin = Math.max(2.4, 4 * lw);
  const slender = opt.slender ?? 12;
  // Un voladizo inclinado da una tira por capa. Las tiras seguidas y que se
  // tocan se agrupan (hasta 2 líneas de alto, el espesor mínimo de pared:
  // así la columna nunca atraviesa la pieza) y cada grupo es UNA columna
  // hasta su tira más alta; la resta de la pieza de abajo le da la forma
  // escalonada. Mucha menos geometría que una columna por capa.
  const span = opt.span ?? 2 * lw;
  const groups = [];
  for (const r of [...regions].sort((a, b) => a.z - b.z)) {
    const near = r.region.offset(0.5, 'Square');
    const g = groups.find((q) => r.z - q.z1 <= lh * 1.01 && r.z - q.z0 <= span && !q.last.intersect(near).isEmpty());
    if (g) { g.parts.push(r.region); g.z1 = r.z; g.last = r.region; }
    else groups.push({ z0: r.z, z1: r.z, last: r.region, parts: [r.region] });
  }
  const cols = [], foots = [];
  for (const g of groups) {
    const top = g.z1 - gapZ;
    let foot = CS().union(g.parts).offset(0.3, 'Square');
    if (top >= lh * 0.99) {
      // ¿Dónde apoya? Si la pieza cubre (casi) toda la huella más abajo, la
      // columna nace sobre ella; si no, baja hasta la cama. (Una columna que
      // atravesaba la pieza quedaba troceada en astillas al restarla.)
      const land = landing(R, foot, g.z0 - gapZ, top, lh);
      const hgt = top - land;
      // Ancho mínimo y esbeltez: se engorda la huella hasta que su ancho
      // inscrito llegue a max(wMin, alto / slender); la rejilla la aligera.
      const need = Math.max(wMin, hgt / slender);
      const w = inscribed(foot, need);
      if (w < need) foot = foot.offset((need - w) / 2, 'Round', 2, 16);
      // Incluso un voladizo a 0.4 mm de la cama necesita algo debajo: 1–2
      // capas de soporte actúan como una mini‑balsa local.
      cols.push(prism(foot, land, top));
      // Pie ensanchado de 2 capas (adherencia) en las columnas altas que nacen en la cama.
      if (land === 0 && top > 6 * wMin) cols.push(prism(foot.offset(Math.max(2, 3 * lw), 'Round', 2, 16), 0, Math.min(top, 2 * lh)));
      foots.push(foot);
    }
    // Si empieza en la 2.ª capa no cabe la separación: una capa pegada a la
    // pieza (como un brim por debajo) para que no se imprima en el aire.
    else if (g.z0 >= lh * 0.99) cols.push(prism(foot, 0, g.z0));
  }
  if (!cols.length) return null;
  const m0 = mark();
  let S = M().union(cols);
  // Holgura con la pieza: solo el trozo de pieza que rodea las columnas
  // (sus huellas engordadas), así las uniones son pequeñas y rápidas.
  // Un solo prisma con la huella de todos (unión en 2D, barata) en vez de uno
  // por voladizo: con una sección por capa salen muchas zonas pequeñas.
  const used = regions.filter((r) => r.z - gapZ >= lh * 0.99);
  const near = used.length ? R.intersect(prism(CS().union(foots.map((f) => f.offset(1.5 + Math.max(2, 3 * lw), 'Square'))), -1, Math.max(...used.map((r) => r.z)) + 2)) : null;
  if (near && !near.isEmpty()) {
    // Holgura con la pieza (encima y a los cuatro lados): seis restas
    // pequeñas, una tras otra y evaluando cada una. Unir antes las seis
    // copias casi coincidentes de la pieza era lo más lento de los soportes.
    for (const d of [[0, 0, 0], [0, 0, gapZ], [gapXY, 0, 0], [-gapXY, 0, 0], [0, gapXY, 0], [0, -gapXY, 0]]) {
      S = S.subtract(near.translate(d));
      S.numTri();
    }
  }
  if (S.isEmpty()) return null;
  // Descarta restos sueltos minúsculos.
  const parts = S.decompose().filter((p) => p.volume() > 2);
  if (!parts.length) return null;
  S = M().compose(parts);                 // ya son disjuntas: sin booleana
  const b = S.boundingBox();
  release(m0, [S]);                       // el trozo de pieza y las restas, fuera
  // Rejilla de paredes de 2 líneas.
  const t = 2 * lw;
  const strips = [];
  for (let x = Math.floor(b.min[0] / pitch) * pitch; x <= b.max[0]; x += pitch)
    strips.push(CS().square([t, b.max[1] - b.min[1] + 2], false).translate([x - t / 2, b.min[1] - 1]));
  for (let y = Math.floor(b.min[1] / pitch) * pitch; y <= b.max[1]; y += pitch)
    strips.push(CS().square([b.max[0] - b.min[0] + 2, t], false).translate([b.min[0] - 1, y - t / 2]));
  // Aligerado: se vacía cada celda de la rejilla dejando el pie (2 capas) y
  // la piel de arriba (2 capas, siguiendo la pieza). El hueco es el propio
  // soporte bajado 2 capas, dentro de las celdas y por encima del pie: una
  // intersección y una resta. (Antes: rejilla ∩ S, piel y pie por separado y
  // su unión, llena de caras coincidentes: +95 MB de pico y el doble de
  // tiempo para el mismo sólido.)
  const plan = S.project().offset(0.5, 'Square');
  const voids = prism(plan.subtract(CS().union(strips)), 2 * lh, b.max[2] + 1);
  let solid = S.subtract(S.translate([0, 0, -2 * lh]).intersect(voids));
  // El vaciado puede dejar astillas sueltas sin volumen (a ras de la pieza):
  // fuera. (Los huecos interiores salen con volumen negativo: se quedan.)
  // Se restan (compose con los huecos interiores, de volumen negativo, hace
  // abortar a manifold 3.5: soportes enormes de 400 trozos lo provocaban).
  const bits = solid.decompose();
  const slivers = bits.filter((p) => { const v = p.volume(); return v >= 0 && v <= 2; });
  if (slivers.length) solid = solid.subtract(M().compose(slivers));
  return { solid, volume: Math.round(solid.volume()), count: parts.length, fullVolume: Math.round(S.volume()) };
}
