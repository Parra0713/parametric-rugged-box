/**
 * latch.js — Cierres de gancho EMPOTRADOS y autobloqueantes.
 *
 * Sección YZ (frente a la izquierda; s = distancia hacia fuera de la pared):
 *
 *            ┌┐ ← labio para la uña (sobresale 1.2 mm)
 *       ┌────┘│      mejilla de la tapa (chaflán 45° arriba)
 *       │ ▄▄▄▄│◄─ gancho: apoya 0.15 mm bajo la cara del retén (precarga)
 *       │ ████│◄─ retén: barra horizontal entre las dos mejillas (puente)
 *  ─────┼─────┼── cara de unión
 *       │  █  │◄─ placa del cierre, al ras de las mejillas
 *       │  ●  │◄─ barril + pasador, en un hueco bajo la banda
 *       └─────┘   mejilla/orejeta de la base (chaflán 45° abajo)
 *
 *  - Empotrado: la cara exterior de la placa coincide con la de las mejillas
 *    (sh), así el cierre queda protegido y no se engancha.
 *  - Corto: el barril sube hasta debajo del fondo de la ranura de la junta,
 *    dejando un techo de ≥ 1.2 mm / 3 líneas (D.mem) que no se transparenta
 *    ni se parte (se abre un hueco local en la banda), ~25 % más corto que un
 *    cierre colgado bajo la banda.
 *  - Autobloqueo: el centro del contacto gancho‑retén queda fuera del eje
 *    (skt calculado en params.js). La reacción de la junta empuja el cierre
 *    contra su tope; para abrirlo hay que comprimir más la junta.
 *  - Impresión: el cierre se imprime de lado (perfil sobre la cama); el retén
 *    de la tapa es un puente entre las mejillas (la tapa se imprime boca
 *    abajo) y el techo del hueco de la base es otro puente.
 */
import { CS, M, poly, circle, teardrop, yzExtrude, unionAll, prism } from './geo.js';

const rect = (u0, u1, v0, v1) => poly([[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);

/** Perfil del cierre en posición cerrada (u = Y, v = Z mundo). */
export function latchProfile(D) {
  const { sp, zp, rl, spi, sh, sb, zc, hh } = D;
  const barrel = circle(-sp, zp, rl, D.seg);
  // Brazo solo por encima del eje: al abrir, nada barre hacia la pared.
  const armHull = CS().hull([barrel, rect(-sh, -spi, zp, zp + rl)]);
  const arm = armHull.intersect(rect(-sh - 1, -sp + rl + 1, zp, zp + rl + 1)).add(barrel);
  const plate = rect(-sh, -spi, zp, zc + hh);
  const yIn = -(sb + 0.3);
  let hook = rect(-sh, yIn, zc, zc + hh);
  const ch = 0.35;
  hook = hook.subtract(poly([[yIn + 0.1, zc - 0.1], [yIn - ch, zc - 0.1], [yIn + 0.1, zc + ch]]));
  const lip = poly([[-sh + 0.01, zc + hh], [-sh - 1.2, zc + hh], [-sh - 1.2, zc + hh - 1.0], [-sh + 0.01, zc + hh - 2.2]]);
  return CS().union([arm, plate, hook, lip]).subtract(circle(-sp, zp, (D.latchBoreD ?? D.latchHoleD) / 2, D.seg));
}

/** Mejilla de la base (orejeta que sostiene el barril). */
function baseCheekProfile(D) {
  const { sw, sh, zp, rl, Hb } = D;
  const u0 = -(sw - 0.8);
  const zbo = zp - rl - 1.0;                       // borde inferior exterior
  const zbi = zbo - (sh - sw + 0.3);               // 45° hacia la pared
  const p = poly([[u0, Hb], [-sh + 0.6, Hb], [-sh, Hb - 0.6], [-sh, zbo], [u0, zbi]]);
  return p.intersect(rect(-sh - 1, u0 + 1, 0, Hb + 1));
}

/**
 * Mejilla de la tapa. Si la tapa va inclinada sobre Y (`D.tiltLid`), su
 * cara superior y la del extremo que baja quedan a 45° hacia abajo y se juntan en una arista horizontal que
 * sale de la pared sin nada debajo (el slicer le pone soporte). Entonces la
 * mejilla es una cartela: baja a 45° desde la pared (`cheekRamp`); el retén
 * sigue entero.
 */
function lidCheekProfile(D) {
  const { sw, sh, zkt, hh, Hb, Hl } = D;
  const u0 = -(sw - 0.8);
  const zct = zkt + hh - 1.2;
  let p = poly([[u0, Hb], [-sh, Hb], [-sh, zct], [u0, zct + (sh - sw + 0.3)]])
    .intersect(rect(-sh - 1, u0 + 1, Hb - 1, Hb + Hl - 0.01));
  if (D.tiltLid) {
    const { uw, zT } = cheekRamp(D);
    p = p.intersect(poly([[u0 + 1, Hb - 1], [u0 + 1, zT], [-uw, zT], [-uw - (zT - Hb + 1), Hb - 1]]));
  }
  return p;
}

/** Rampa de las mejillas de la tapa inclinada: cara exterior de la pared y techo. */
function cheekRamp(D) {
  return { uw: D.Wi / 2 + D.t, zT: D.Hb + D.Hl - 0.01 };
}

/**
 * Pie de las orejetas de la base inclinada. El fondo de cada orejeta y la
 * cara de su extremo que baja (+X) quedan a 45° hacia abajo y se juntan en
 * una arista horizontal que sale de la pared sin nada debajo. Una placa del
 * alto del suelo del hueco del barril (`z0`: el barril pasa 1.2 mm por
 * encima) une las dos orejetas, y en el extremo exterior una cuña igual de
 * fina nace en la pared (1.5:1 en planta): la arista sube desde la pared.
 * Queda por debajo del pasador: no estorba al montarlo.
 */
function lugFoot(D, a, b) {
  const z0 = D.zp - D.rl - 1.2;
  const h = Math.min(z0, 2);
  if (h < 2 * D.lh) return null;
  const { sw, sh, zp, rl } = D;
  const u0 = -(sw - 0.8), uw = D.Wi / 2 + D.t;
  // Borde exterior del fondo de la orejeta (su chaflán corta z = 0). En
  // cajas altas no llega al fondo (acaba en chaflán contra la pared): no
  // hay arista horizontal.
  const zbo = zp - rl - 1.0, sl = (sh - sw + 0.3) / (sh - sw + 0.8);
  if (zbo - (sh - sw + 0.3) >= 0) return null;
  const uL = zbo > 0 ? sh - zbo / sl : sh;
  if (uL - uw < 0.5) return null;
  const plate = yzExtrude(baseCheekProfile(D).intersect(rect(-sh - 1, u0 + 1, -1, h)), a, b);
  const xe = b + D.cheekW, xMax = D.Li / 2 - Math.max(D.ri, D.cham || 0);
  const k = Math.min(1.5, (xMax - xe) / (uL - uw + 0.5));
  if (k < 0.8) return plate;
  const wedge = poly([[xe - 0.01, -(uw - 0.5)], [xe + k * (uL - uw + 0.5), -(uw - 0.5)], [xe - 0.01, -uL]]);
  return unionAll([plate, prism(wedge, 0, h)]);
}

/** Retén: barra con chaflán de entrada en la arista exterior superior. */
function keeperProfile(D) {
  const { sb, skt, kc, kth, zkt } = D;
  return poly([
    [-(sb - 0.5), zkt], [-(skt - kc), zkt], [-skt, zkt - kc],
    [-skt, zkt - kth], [-(sb - 0.5), zkt - kth],
  ]);
}

/**
 * Cuerpo del cierre con chaflanes de entrada de 0.4 mm en los dos extremos
 * del agujero del barril: guían el filamento/pasador y el de la cara que va
 * sobre la cama anula la pata de elefante que cerraba el agujero.
 */
function latchBody(D, w) {
  const body = yzExtrude(latchProfile(D), -w / 2, w / 2);
  const r = (D.latchBoreD ?? D.latchHoleD) / 2, c = 0.4;
  const cone = M().cylinder(c + 0.01, r + c, r, D.seg);          // eje +Z: ancho abajo
  const atNeg = cone.rotate([0, 90, 0]).translate([-w / 2 - 0.01, -D.sp, D.zp]);   // abre hacia −X
  const atPos = cone.rotate([0, -90, 0]).translate([w / 2 + 0.01, -D.sp, D.zp]);   // abre hacia +X
  return body.subtract(atNeg).subtract(atPos);
}

/**
 * Geometría de cierres.
 * @returns {{lugs, lugHoles, pockets, lidCheeks, keepers, latch}}
 */
export function latches(D) {
  const bc = baseCheekProfile(D), lc = lidCheekProfile(D), kp = keeperProfile(D);
  const w = D.latchW;
  const lugs = [], lidCheeks = [], keepers = [], holes = [], pockets = [];
  for (const xc of D.latch.xs) {
    const a = xc - w / 2 - D.ag, b = xc + w / 2 + D.ag;
    for (const [x0, x1] of [[a - D.cheekW, a], [b, b + D.cheekW]]) {
      lugs.push(yzExtrude(bc, x0, x1));
      lidCheeks.push(yzExtrude(lc, x0, x1));
    }
    if (D.tilted) lugs.push(lugFoot(D, a, b));
    let keeper = yzExtrude(kp, a - D.cheekW, b + D.cheekW);
    if (D.tiltLid) {
      // Inclinada: el extremo +X del retén (el que baja) asoma de la cartela;
      // su techo sería otra arista horizontal. Se recorta en planta (1.5:1)
      // desde donde la rampa de la mejilla pasa por debajo de su techo.
      const { uw, zT } = cheekRamp(D);
      const uK = uw + (zT - D.zkt), uM = D.sh + 2, xe = b + D.cheekW, k = 1.5;
      const wedge = poly([[xe + 1, -uK], [xe + 1, -uM], [xe - k * (uM - uK), -uM], [xe, -uK]]);
      keeper = keeper.subtract(prism(wedge, D.Hb - 1, zT + 1));
    }
    keepers.push(keeper);
    holes.push(yzExtrude(teardrop(-D.sp, D.zp, D.latchHoleD / 2, true, D.seg), a - D.cheekW - 1, b + D.cheekW + 1));
    // Hueco para el barril bajo el fondo de la ranura (entre las mejillas).
    // Su techo, junto a la pared, se imprimía como un puente de ~14 mm entre
    // las mejillas (o una ménsula de 2 mm desde la pared): ahora la esquina
    // interior‑superior baja en chaflán de 45° desde la pared (sin voladizo),
    // tanto como permite el barril (≥ 0.4 mm de holgura a su giro).
    const yin = -(D.sw + 0.3), yout = -D.sh - 2, z0 = D.zp - D.rl - 1.2, top = D.Hb - D.gd - D.mem;
    const depth = yin + D.Wi / 2 + D.F;                       // del hueco a la cara de la banda
    const cMax = yin + top + D.sp - D.zp - Math.SQRT2 * (D.rl + 0.4);
    const c = Math.max(0, Math.min(depth, cMax, top - z0 - 0.5));
    pockets.push(yzExtrude(c > 0.3
      ? poly([[yout, z0], [yin, z0], [yin, top - c], [yin - c, top], [yout, top]])
      : rect(yout, yin, z0, top), a, b));
  }
  return {
    lugs: unionAll(lugs),
    lugHoles: unionAll(holes),
    pockets: unionAll(pockets),
    lidCheeks: unionAll(lidCheeks),
    keepers: unionAll(keepers),
    latch: latchBody(D, w),
  };
}

