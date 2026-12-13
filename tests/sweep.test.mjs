/**
 * Barrido de regresión en TODA la gama de tamaños (de 20 mm a 380 mm).
 *
 *   node tests/sweep.test.mjs                 # barrido completo
 *   node tests/sweep.test.mjs --quick         # 6 configuraciones representativas
 *   node tests/sweep.test.mjs --chunk=1/3     # un trozo (casos intercalados; lo usa npm run test:all)
 *   node tests/sweep.test.mjs --filter=apil   # solo casos cuyo nombre contenga…
 *
 * Por cada configuración comprueba:
 *   1. Todas las piezas: malla válida y UN solo sólido (sin trozos sueltos).
 *   2. Mecánica mínima (nudillo ≥ 4 mm, cierre ≥ 6 mm).
 *   3. Caja cerrada sin interferencias; apertura 0–180° sin choques.
 *   4. Cierres: sin choque con la base al girar 0–80°.
 *   5. Inclinada: la mecánica conserva el 100 % de su volumen tras el bisel y
 *      no quedan voladizos sin soporte (contando aletas y soportes).
 *   6. Apilable: asienta sin interferencia y bloquea desplazamientos de 0.6 mm.
 *   7. Insertos: encajan sin interferencia y no invaden el contenido.
 *   8. Montaje real: pasadores y tapones no se solapan con la caja y se pueden
 *      colocar (camino libre); el filamento entra recto.
 *  10. Mecánica completa en base y tapa (nada la recorta).
 *  12. Agujeros de cierre y tapones con holgura, compensación y chaflán.
 *  11. Espesor mínimo de 2 líneas (sin membranas que se transparenten).
 *   9. Sin soportes: en las piezas planas ningún puente > puente máximo (10 mm).
 * Escribe el detalle en logs/sweep-<fecha>.log y un resumen en logs/sweep-latest.json.
 */
import Module from 'manifold-3d';
import { mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { init, build, _internal } from '../src/engine/engine.js';
import { DEFAULTS, derive } from '../src/engine/params.js';
import { M, CS } from '../src/engine/geo.js';
import { overhangRegions } from '../src/engine/tilt.js';
import { foot } from '../src/engine/gridfinity.js';
import { pack } from '../src/packer.js';
import { pinChecks, bridgeChecks, mechChecks, thicknessChecks, printFitChecks } from './lib/assembly.mjs';
import { tm } from '../src/i18n/index.js';

await init(Module);

/** Islas que empiezan en el aire, capa a capa (como el aviso de OrcaSlicer). Menos de media línea al cuadrado no se extruye. */
function floating(S, lh, lw) {
  const out = [];
  const top = S.boundingBox().max[2];
  let prev = S.slice(lh / 2);
  for (let z = 1.5 * lh; z < top; z += lh) {
    const s = S.slice(z);
    for (const isl of s.decompose()) {
      if (isl.area() < (lw * lw) / 2 || !isl.intersect(prev.offset(0.05)).isEmpty()) continue;
      out.push({ z: +z.toFixed(2), a: +isl.area().toFixed(2) });
    }
    prev = s;
  }
  return out;
}
const { hinges, latches, buildBase, buildLid } = _internal;

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? true]; }));
mkdirSync('logs', { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
// Un trozo (--chunk=k/n) escribe su propio registro y resumen: los trozos
// corren a la vez (scripts/test-all.mjs) y empiezan en el mismo segundo.
const part = args.chunk ? `-${String(args.chunk).replace('/', 'de')}` : '';
const logFile = `logs/sweep-${stamp}${part}.log`;
writeFileSync(logFile, `Rugged Box — barrido ${new Date().toISOString()}\n`);
const say = (s) => { console.log(s); appendFileSync(logFile, s + '\n'); };

/* ---------- Casos ---------- */
const SIZES = [
  [20, 20, 10, 4], [30, 25, 15, 5], [45, 30, 18, 6], [60, 40, 21, 9], [90, 60, 30, 10],
  [120, 80, 35, 15], [160, 100, 40, 15], [200, 140, 45, 15], [250, 170, 30, 10],
  [300, 200, 28, 12], [380, 260, 60, 20],
];
// Contenido sintético: elipse alargada al 70 % del interior.
const ellipse = (L, W) => Array.from({ length: 48 }, (_, i) => {
  const a = (i / 48) * 2 * Math.PI; return [0.35 * L * Math.cos(a), 0.3 * W * Math.sin(a)];
});
const VARIANTS = [
  ['octógono', (L, W) => ({ cornerCut: Math.round(0.2 * Math.min(L, W)) })],
  ['apilable', () => ({ stackable: true })],
  ['gridfinity interior', () => ({ gfPlate: true })],
  ['laberinto + tapa mínima', () => ({ sealMode: 'labyrinth', lidMin: true })],
  ['inserto en blanco + tapa', () => ({ insertMode: 'blank', lidMode: 'blank' })],
  ['inserto con alojamiento', (L, W) => ({ insertMode: 'pockets', contentPolys: [ellipse(L, W)] })],
  ['radial + relieve', () => ({ pattern: 'radial', relief: 'emboss' })],
];
let cases = [];
SIZES.forEach(([L, W, bd, ld], i) => {
  const base = { innerL: L, innerW: W, baseDepth: bd, lidDepth: ld };
  cases.push({ name: `${L}×${W} estándar`, p: base });
  const [vn, vf] = VARIANTS[i % VARIANTS.length];
  cases.push({ name: `${L}×${W} ${vn}`, p: { ...base, ...vf(L, W) } });
});
// Varios objetos acomodados automáticamente (como en la interfaz).
{
  const wr = (L, hw) => { const p = []; for (let i = 0; i <= 16; i++) { const a = Math.PI / 2 + (i / 16) * Math.PI; p.push([hw * 1.6 * Math.cos(a), hw * 1.6 * Math.sin(a)]); } p.push([L - 12, -hw * 0.55], [L, -hw * 0.9], [L, hw * 0.9], [L - 12, hw * 0.55]); return p; };
  const objs = [{ polys: [wr(140, 9)], qty: 2 }, { polys: [wr(90, 7)], qty: 1 }, { polys: [ellipse(60, 60)], qty: 1 }];
  const opt = { spacing: 3, pocketTol: 0.6, fingerCount: 'auto', fingerD: 20, fingerPos: 0, rotate: true };
  const k = pack(objs, opt);
  const m = 0.3 + 0.9 + 0.8 + 1;
  cases.push({ name: 'varios objetos acomodados', p: { innerL: Math.ceil(k.w + 2 * m), innerW: Math.ceil(k.h + 2 * m), baseDepth: 30, lidDepth: 10,
    insertMode: 'pockets', contentObjects: k.placed.map((q) => ({ polys: q.polys, notches: q.notches })) } });
}
// Casos girados (ancho > largo) y del barrido rápido.
cases.push({ name: '25×120 girada', p: { innerL: 25, innerW: 120, baseDepth: 20, lidDepth: 5 } });
// Pasadores forzados (montaje real) y apilado en más formas.
cases.push({ name: '45×30 pasadores impresos', p: { innerL: 45, innerW: 30, baseDepth: 18, lidDepth: 6, pinMode: 'printed' } });
cases.push({ name: '160×100 filamento + laberinto', p: { innerL: 160, innerW: 100, baseDepth: 40, lidDepth: 15, pinMode: 'filament', sealMode: 'labyrinth' } });
cases.push({ name: '320×220 impresos (3 bisagras)', p: { innerL: 320, innerW: 220, baseDepth: 40, lidDepth: 15, pinMode: 'printed' } });
cases.push({ name: '120×80 apilable + octógono', p: { stackable: true, cornerCut: 18 } });
// Clase XS (ultrapequeña): toda la combinatoria que rompía la mecánica.
for (const [L, W, bd, ld] of [[20, 20, 5, 15], [25, 18, 8, 3], [35, 30, 12, 5]]) {
  for (const [vn, v] of [['', {}], [' apilable + tapa mínima', { stackable: true, lidMin: true }], [' laberinto + impresos', { sealMode: 'labyrinth', pinMode: 'printed' }]])
    cases.push({ name: `XS ${L}×${W}×${bd}${vn}`, p: { innerL: L, innerW: W, baseDepth: bd, lidDepth: ld, ...v } });
}
cases.push({ name: 'XS 20×40 girada + octógono', p: { innerL: 20, innerW: 40, baseDepth: 10, lidDepth: 4, cornerCut: 4 } });
cases.push({ name: 'XS forzada en 60×40', p: { innerL: 60, innerW: 40, baseDepth: 15, lidDepth: 5, sizeClass: 'XS' } });
cases.push({ name: '60×40 apilable + filamento', p: { innerL: 60, innerW: 40, baseDepth: 21, lidDepth: 9, stackable: true } });
// Perfiles de calibración en los extremos que puede dar el test de holguras:
// toda la mecánica debe seguir montando y abriendo con ellos.
const LOOSE = { filClr: 0.25, clearance: 0.4, clearanceL: 0.45, tiltAdd: 0.2, holeComp: 0.35, sealClr: 0.45, axialGap: 0.6, stackClr: 0.5, latchPre: 0.05, insertTol: 0.5, pocketTol: 0.8 };
const TIGHT = { filClr: 0.05, clearance: 0.1, clearanceL: 0.1, tiltAdd: -0.05, holeComp: 0, sealClr: 0.1, axialGap: 0.25, stackClr: 0.15, latchPre: 0.3, insertTol: 0.15, pocketTol: 0.45 };
cases.push({ name: 'perfil holgado M apilable + laberinto', p: { stackable: true, sealMode: 'labyrinth', ...LOOSE } });
cases.push({ name: 'perfil holgado S filamento', p: { innerL: 60, innerW: 40, baseDepth: 21, lidDepth: 9, ...LOOSE } });
cases.push({ name: 'perfil justo M impresos + inserto', p: { pinMode: 'printed', insertMode: 'blank', ...TIGHT } });
cases.push({ name: 'perfil justo XS', p: { innerL: 25, innerW: 25, baseDepth: 12, lidDepth: 5, ...TIGHT } });
cases.push({ name: 'perfil holgado L inclinada', p: { innerL: 210, innerW: 160, baseDepth: 40, lidDepth: 15, ...LOOSE } });
// Boquilla de 0.8 y capa de 0.4: holguras y anchos de las ayudas a escala.
cases.push({ name: 'boquilla 0,8 L inclinada con insertos', p: { innerL: 230, innerW: 150, baseDepth: 40, lidDepth: 20, insertMode: 'pockets', lidMode: 'pockets', contentPolys: [ellipse(230, 150)], lineWidth: 0.8, layerH: 0.4 } });
cases.push({ name: 'perfil justo L inclinada', p: { innerL: 230, innerW: 150, baseDepth: 40, lidDepth: 15, ...TIGHT } });
// Cama 250×210: antes se inclinaba 85° sobre X (nudillos horizontales, cientos de cm³ de soportes).
cases.push({ name: 'L inclinada en cama 250×210', p: { innerL: 240, innerW: 180, baseDepth: 45, lidDepth: 15, bedX: 250, bedY: 210, bedZ: 220 } });
// Organizador en la tapa: toda la mecánica de la caja debe seguir intacta.
cases.push({ name: 'organizador herramienta 6×3 una tapa', p: { innerL: 205, innerW: 100, baseDepth: 30, lidMode: 'org', orgCols: 6, orgRows: 3, orgMinL: 33, orgMinW: 32, orgDepth: 26 } });
cases.push({ name: 'organizador S 3×2 por celda', p: { innerL: 60, innerW: 40, baseDepth: 21, lidDepth: 12, lidMode: 'org', orgCols: 3, orgRows: 2, orgCover: 'cell' } });
// Modo ahorro de material: misma mecánica, cierre e impresión sin soportes.
cases.push({ name: 'ahorro M estándar', p: { eco: true } });
cases.push({ name: 'ahorro S filamento', p: { innerL: 60, innerW: 40, baseDepth: 21, lidDepth: 9, eco: true } });
cases.push({ name: 'ahorro XS 25×25', p: { innerL: 25, innerW: 25, baseDepth: 12, lidDepth: 5, eco: true } });
cases.push({ name: 'ahorro L inclinada', p: { innerL: 240, innerW: 170, baseDepth: 40, lidDepth: 15, eco: true } });
// Nervios de apilado con el patrón de la tapa y Gridfinity combinado.
cases.push({ name: 'apilable nervios hexagonales', p: { stackable: true, stackRibs: 'pattern', pattern: 'hex' } });
cases.push({ name: 'apilable octógono nervios radiales', p: { stackable: true, stackRibs: 'pattern', pattern: 'radial', cornerCut: 18 } });
cases.push({ name: 'apilable XS nervios hexagonales', p: { innerL: 25, innerW: 25, baseDepth: 12, lidDepth: 5, stackable: true, stackRibs: 'pattern', pattern: 'hex' } });
cases.push({ name: 'Gridfinity pies M', p: { gfFeet: true, innerL: 150, innerW: 100 } });
cases.push({ name: 'Gridfinity pies nervado', p: { gfFeet: true, innerL: 168.5, innerW: 84.5, eco: true, ecoDesign: 'rib', cornerRibs: true } });
cases.push({ name: 'Gridfinity pies octógono', p: { gfFeet: true, innerL: 200, innerW: 120, cornerCut: 25 } });
cases.push({ name: 'Gridfinity pies + placa 3u', p: { gfPlate: true, gfFeet: true, gfUnits: 3, innerL: 168.5, innerW: 84.5 } });
cases.push({ name: 'Gridfinity octógono pies + placa', p: { gfPlate: true, gfFeet: true, innerL: 200, innerW: 120, cornerCut: 25 } });
// Columnas y filas Gridfinity: el interior (placa) o el exterior (solo pies) va en celdas enteras.
cases.push({ name: 'Gridfinity placa 4×2 columnas y filas', p: { gfPlate: true, gfCols: 4, gfRows: 2 } });
cases.push({ name: 'Gridfinity placa 2×3 (gira) 3u', p: { gfPlate: true, gfCols: 2, gfRows: 3, gfUnits: 3 } });
cases.push({ name: 'Gridfinity pies 3×2 columnas y filas', p: { gfFeet: true, gfCols: 3, gfRows: 2 } });
cases.push({ name: 'Gridfinity pies + ahorro mínimo', p: { gfFeet: true, eco: true } });
cases.push({ name: 'Gridfinity pies + ahorro octógono + placa', p: { gfFeet: true, gfPlate: true, eco: true, innerL: 200, innerW: 120, cornerCut: 25 } });
cases.push({ name: 'Gridfinity pies 4×3 ahorro nervado', p: { gfFeet: true, gfCols: 4, gfRows: 3, eco: true, ecoDesign: 'rib' } });
// Apilado Gridfinity: rejilla en la tapa, pies con ranuras en la base.
cases.push({ name: 'apilado Gridfinity 3×2', p: { stackable: true, gfFeet: true, gfCols: 3, gfRows: 2 } });
cases.push({ name: 'apilado Gridfinity elegido en el menú', p: { stackable: true, stackRibs: 'gridfinity', innerL: 160, innerW: 110 } });
cases.push({ name: 'apilado Gridfinity 1 columna', p: { stackable: true, gfFeet: true, gfCols: 1, gfRows: 3 } });
cases.push({ name: 'apilado Gridfinity 2×1', p: { stackable: true, gfFeet: true, gfCols: 2, gfRows: 1 } });
cases.push({ name: 'apilado Gridfinity 1×1 (sin rejilla)', p: { stackable: true, gfFeet: true, gfCols: 1, gfRows: 1 } });
cases.push({ name: 'apilado Gridfinity octógono', p: { stackable: true, gfFeet: true, innerL: 200, innerW: 120, cornerCut: 25 } });
cases.push({ name: 'apilado Gridfinity + placa interior 3u', p: { stackable: true, gfFeet: true, gfPlate: true, gfUnits: 3, gfCols: 4, gfRows: 2 } });
cases.push({ name: 'apilado Gridfinity ahorro nervado 4×3', p: { stackable: true, gfFeet: true, gfCols: 4, gfRows: 3, eco: true, ecoDesign: 'rib', cornerRibs: true } });
cases.push({ name: 'ahorro apilable + laberinto + Gridfinity', p: { stackable: true, sealMode: 'labyrinth', gfPlate: true, innerL: 168.5, innerW: 84.5, eco: true } });
cases.push({ name: 'ahorro organizador herramienta + inserto', p: { innerL: 200, innerW: 100, baseDepth: 30, bandProud: 2.4, lidMode: 'org', orgCols: 6, orgRows: 3, orgMinL: 33, orgMinW: 32, orgDepth: 26, insertMode: 'blank', eco: true } });
// Modo ahorro nervado (piel de 3 líneas + nervios verticales): mismos criterios.
const rib = { eco: true, ecoDesign: 'rib' };
cases.push({ name: 'nervado M estándar', p: { ...rib } });
cases.push({ name: 'nervado S filamento', p: { innerL: 60, innerW: 40, baseDepth: 21, lidDepth: 9, ...rib } });
cases.push({ name: 'nervado XS 25×25', p: { innerL: 25, innerW: 25, baseDepth: 12, lidDepth: 5, ...rib } });
cases.push({ name: 'nervado L inclinada', p: { innerL: 240, innerW: 170, baseDepth: 40, lidDepth: 15, ...rib } });
cases.push({ name: 'nervado octógono + pasadores impresos', p: { innerL: 160, innerW: 90, cornerCut: 15, pinMode: 'printed', latchPinMode: 'printed', ...rib } });
cases.push({ name: 'nervado laberinto + 3 cierres', p: { innerL: 320, innerW: 120, baseDepth: 40, sealMode: 'labyrinth', ...rib } });
cases.push({ name: 'nervado organizador por celda + inserto', p: { innerL: 200, innerW: 100, baseDepth: 30, bandProud: 2.4, lidMode: 'org', orgCols: 6, orgRows: 3, orgMinL: 33, orgMinW: 32, orgDepth: 26, orgCover: 'cell', insertMode: 'blank', ...rib } });
cases.push({ name: 'nervado apilable (cae a mínimos)', p: { stackable: true, ...rib } });
// Relieve impreso boca abajo: todo el contorno apoya en la cama (sin ménsulas).
cases.push({ name: 'relieve hex con nervios de esquina', p: { relief: 'emboss', pattern: 'hex', cornerRibs: true } });
cases.push({ name: 'relieve + nervado rígido', p: { relief: 'emboss', pattern: 'cross', eco: true, ecoDesign: 'ribStiff' } });
cases.push({ name: 'ahorro grabado octógono', p: { eco: true, pattern: 'hex', cornerCut: 15, innerL: 160, innerW: 90 } });
const ribS = { eco: true, ecoDesign: 'ribStiff' };
cases.push({ name: 'nervado rígido M estándar', p: { ...ribS } });
cases.push({ name: 'nervado rígido XS 25×25', p: { innerL: 25, innerW: 25, baseDepth: 12, lidDepth: 5, ...ribS } });
cases.push({ name: 'nervado rígido L inclinada + pasadores impresos', p: { innerL: 240, innerW: 170, baseDepth: 40, lidDepth: 15, pinMode: 'printed', latchPinMode: 'printed', ...ribS } });
cases.push({ name: 'nervado rígido herramienta + organizador + inserto', p: { innerL: 200, innerW: 100, baseDepth: 30, bandProud: 2.4, lidMode: 'org', orgCols: 6, orgRows: 3, orgMinL: 33, orgMinW: 32, orgDepth: 26, insertMode: 'blank', ...ribS } });
cases.push({ name: 'nervado rígido octógono + laberinto', p: { innerL: 160, innerW: 90, cornerCut: 15, sealMode: 'labyrinth', ...ribS } });
cases.push({ name: 'organizador apilable octógono por fila', p: { innerL: 160, innerW: 90, cornerCut: 15, stackable: true, lidMode: 'org', orgCols: 5, orgRows: 3, orgCover: 'row' } });
// v7.3 — Contenido en cualquier mitad: compartimentos en la base, en las dos,
// insertos con huecos en la tapa; traba magnética; junta de cordón.
cases.push({ name: 'base con compartimentos 4×2 una tapa', p: { innerL: 140, innerW: 90, baseDepth: 40, insertMode: 'org', orgBCols: 4, orgBRows: 2 } });
cases.push({ name: 'base con compartimentos por celda + tapa con inserto', p: { innerL: 150, innerW: 100, baseDepth: 35, lidDepth: 14, insertMode: 'org', orgBCols: 3, orgBRows: 2, orgBCover: 'cell', lidMode: 'blank' } });
cases.push({ name: 'compartimentos en base y tapa + imanes 6×2', p: { innerL: 150, innerW: 100, baseDepth: 40, lidDepth: 22, insertMode: 'org', orgBCols: 3, orgBRows: 2, orgBCover: 'row', lidMode: 'org', orgCols: 3, orgRows: 2, orgCover: 'row', orgLatch: 'magnet' } });
cases.push({ name: 'base apilable con compartimentos sin tapa interior', p: { innerL: 126, innerW: 84, baseDepth: 36, stackable: true, insertMode: 'org', orgBCols: 3, orgBRows: 2, orgBCover: 'none' } });
cases.push({ name: 'ahorro base con compartimentos + imanes 8×3', p: { innerL: 160, innerW: 110, baseDepth: 40, insertMode: 'org', orgBCols: 3, orgBRows: 2, orgBCover: 'cell', orgLatch: 'magnet', magnetD: 8, magnetH: 3, eco: true } });
cases.push({ name: 'L inclinada con compartimentos en la base', p: { innerL: 240, innerW: 170, baseDepth: 45, lidDepth: 15, insertMode: 'org', orgBCols: 5, orgBRows: 3, orgBCover: 'row' } });
cases.push({ name: 'imanes herramienta por celda en la tapa', p: { innerL: 205, innerW: 100, baseDepth: 30, lidMode: 'org', orgCols: 6, orgRows: 3, orgMinL: 33, orgMinW: 32, orgDepth: 26, orgCover: 'cell', orgLatch: 'magnet' } });
cases.push({ name: 'huecos para objetos en la tapa y en la base', p: { innerL: 160, innerW: 100, baseDepth: 30, lidDepth: 20, insertMode: 'pockets', lidMode: 'pockets', contentPolys: [ellipse(160, 100)] } });
cases.push({ name: 'huecos para objetos solo en la tapa', p: { innerL: 120, innerW: 80, lidDepth: 18, lidMode: 'pockets', contentPolys: [ellipse(120, 80)] } });
cases.push({ name: 'parámetros antiguos (lidOrg + insertLid)', p: { innerL: 120, innerW: 80, lidDepth: 18, lidOrg: true, orgCols: 3, orgRows: 2, insertLid: true, insertMode: 'blank' } });
cases.push({ name: 'tapas interiores inclinadas (no caben planas)', p: { innerL: 290, innerW: 150, baseDepth: 40, lidDepth: 25, lidMode: 'org', orgCols: 6, orgRows: 3, insertMode: 'org', orgBCols: 4, orgBRows: 2, orgBCover: 'row' } });
cases.push({ name: 'imanes elegidos (3 por tapa)', p: { innerL: 180, innerW: 100, lidDepth: 22, lidMode: 'org', orgCols: 4, orgRows: 2, orgLatch: 'magnet', magnetCount: 3 } });
cases.push({ name: 'cordón TPU M estándar', p: { sealMode: 'cord' } });
cases.push({ name: 'cordón TPU XS 25×25', p: { innerL: 25, innerW: 25, baseDepth: 12, lidDepth: 5, sealMode: 'cord' } });
cases.push({ name: 'cordón TPU L inclinada + apilable', p: { innerL: 240, innerW: 170, baseDepth: 40, lidDepth: 15, stackable: true, sealMode: 'cord' } });
cases.push({ name: 'cordón TPU ahorro nervado octógono', p: { innerL: 160, innerW: 90, cornerCut: 15, sealMode: 'cord', eco: true, ecoDesign: 'rib' } });
if (args.quick) cases = cases.filter((c) => /^(20×20|60×40|120×80|250×170|380×260) estándar|apilable|alojamiento|varios|impresos \(|^XS 20×20×5/.test(c.name)).slice(0, 12);
if (args.filter) cases = cases.filter((c) => c.name.includes(args.filter));
if (args.chunk) {
  // Intercalado (caso 1, 1 + n, 1 + 2n…): las cajas grandes, que van
  // seguidas en la lista, se reparten entre todos los trozos.
  const [k, n] = String(args.chunk).split('/').map(Number);
  cases = cases.filter((_, i) => i % n === k - 1);
}

/* ---------- Utilidades ---------- */
const toMan = (mesh, mat) => { const m = new (M())({ numProp: mesh.numProp, vertProperties: mesh.vert, triVerts: mesh.tri }); return mat ? m.transform(mat) : m; };
const rotX = (man, deg, y, z) => man.translate([0, -y, -z]).rotate([deg, 0, 0]).translate([0, y, z]);
let fails = 0, checks = 0;
const summary = [];

for (const c of cases) {
  const P = { ...DEFAULTS, ...c.p };
  const res = { name: c.name, fails: [], ms: 0 };
  const check = (ok, msg) => { checks++; if (!ok) { fails++; res.fails.push(msg); } appendFileSync(logFile, `   ${ok ? '✔' : '✘'} ${msg}\n`); };
  say(`\n▶ ${c.name}`);
  let r;
  try {
    const t0 = performance.now();
    r = build(P, null, { normals: false });
    res.ms = Math.round(performance.now() - t0);
  } catch (e) {
    check(false, `build lanzó: ${String(e).slice(0, 200)}`);
    summary.push(res); continue;
  }
  appendFileSync(logFile, r.D.log.map((l) => '   · ' + l).join('\n') + '\n');
  if (r.D.warn.length) appendFileSync(logFile, `   avisos: ${r.D.warn.map(tm).join(' | ')}\n`);
  // Los tramos centrales de una junta dividida son dos tiras rectas (una por lado).
  // La rejilla Gridfinity de una tapa más estrecha que un hueco va en trozos.
  for (const p of r.parts) check(p.status === 'NoError' && p.components <= (p.id === 'gasket' ? 2 : p.id === 'gfTop' ? r.D.gsPieces : 1), `${p.name}: ${p.status}, ${p.components} sólido(s)`);
  check(r.D.hinge.kl >= 4 && r.D.latchW >= 6, `mecánica mínima: nudillo ${r.D.hinge.kl}, cierre ${r.D.latchW}`);
  // Columnas y filas Gridfinity: exactamente esas celdas (placa) o esos pies.
  if (P.gfCols > 0 && P.gfRows > 0) {
    const plate = !!P.gfPlate, n = P.gfCols * P.gfRows;
    const nx = r.D.rot90 ? P.gfRows : P.gfCols, ny = r.D.rot90 ? P.gfCols : P.gfRows;
    // Placa: celdas del interior; solo pies: celdas que ocupa la caja entera.
    const got = plate ? r.D.gfCells.length : r.D.gfFoot.cols * r.D.gfFoot.rows;
    check(got === n && (plate ? r.D.gfNx === nx && r.D.gfNy === ny && r.D.inner.gridfinity.nx === P.gfCols : r.D.gfFoot.cols === P.gfCols && r.D.gfFeetCells.length > 0),
      `Gridfinity ${P.gfCols}×${P.gfRows}: ${got} celdas${plate ? '' : ` ocupadas, ${r.D.gfFeetCells.length} pies`} (interior ${r.D.inner.L} × ${r.D.inner.W} mm)`);
  }
  // Huella Gridfinity: la caja cerrada entera (banda, bisagras, cierres,
  // pasadores) cabe en sus celdas como un bin (N·42 − 0.5): no invade las vecinas.
  if (r.D.gfFeet) {
    const F = r.D.gfFoot, hx = (F.nx * 42 - 0.5) / 2, hy = (F.ny * 42 - 0.5) / 2;
    let ox = 0, oy = 0;
    for (const pt of r.parts) {
      if (pt.id === 'gfTop' || pt.id === 'gasket') continue;
      const v = pt.mesh.vert, k = pt.mesh.numProp;
      for (const m of pt.instances) for (let i = 0; i < v.length; i += k) {
        const x = m[0] * v[i] + m[4] * v[i + 1] + m[8] * v[i + 2] + m[12], y = m[1] * v[i] + m[5] * v[i + 1] + m[9] * v[i + 2] + m[13];
        ox = Math.max(ox, Math.abs(x) - hx); oy = Math.max(oy, Math.abs(y - F.yc) - hy);
      }
    }
    check(ox <= 0.02 && oy <= 0.02, `huella Gridfinity ${F.cols}×${F.rows} celdas: la caja entera cabe (sobra X ${(-ox).toFixed(2)}, Y ${(-oy).toFixed(2)} mm)`);
  }

  // Tapas interiores sin el apriete de los resaltes de clic (para medir
  // choques). OJO: build() libera al terminar todo lo creado en WASM, así
  // que va ANTES de construir la base y la tapa de esta comprobación.
  const rsOrg = r.parts.some((q) => q.id === 'orgPanel') ? build({ ...P, _orgNoSnap: true }, null, { normals: false }) : null;

  // Mismas cotas que usó el motor (si predijo impresión inclinada, con tiltAdd).
  const D = derive(r.D.tilted ? { ...P, _tilted: true } : P);
  D.tiltLid = r.D.tiltLid;                 // mejillas de la tapa en cartela (lo decide el motor)
  const H = hinges(D), L = latches(D);
  const base = buildBase(D, P, H, L, []);
  const lid = buildLid(D, P, H, L, null, []).lid;
  const vClosed = base.intersect(lid).volume();
  check(vClosed < 0.05, `cerrada: ${vClosed.toFixed(3)} mm³`);
  let worst = 0;
  for (let a = 15; a <= 180; a += 15) worst = Math.max(worst, base.intersect(rotX(lid, -a, D.ya, D.za)).volume());
  check(worst < 0.05, `apertura 0–180°: ${worst.toFixed(3)} mm³`);
  let wl = 0;
  for (const x of D.latch.xs) for (let a = 0; a <= 80; a += 20) wl = Math.max(wl, rotX(L.latch.translate([x, 0, 0]), a, D.yp, D.zp).intersect(base).volume());
  check(wl < 0.05, `cierres 0–80°: ${wl.toFixed(3)} mm³`);

  // Inclinada: mecánica intacta + voladizos cubiertos.
  const spans = [...D.hinge.xs.map((x) => [x, D.hinge.len / 2]), ...D.latch.xs.map((x) => [x, D.latch.span / 2])];
  const zone = M().union(spans.map(([x, h]) => M().cube([2 * h, 1000, 1000]).translate([x - h, -500, -500])))
    .subtract(M().cube([1000, D.Wo + 2 * D.bo + 0.2, 1000], true));
  for (const [id, ref] of [['base', base], ['lid', lid]]) {
    const pt = r.parts.find((q) => q.id === id);
    if (!pt.tilt) continue;
    const m = toMan(pt.mesh);
    const a = ref.intersect(zone).volume(), b = m.intersect(zone).volume();
    check(a - b <= Math.max(1, 0.01 * a), `${pt.name} inclinada ${pt.tilt.alpha}°: mecánica conservada (${b.toFixed(0)}/${a.toFixed(0)} mm³)`);
    const R = toMan(pt.mesh, pt.print);
    const helpers = pt.aids.map((x) => toMan(x.mesh));
    const helper = helpers.length ? M().union(helpers) : null;
    // Como lo ve el slicer: una sección por capa (2° de margen sobre el ángulo).
    const left = overhangRegions(R, helper, { angle: 52, step: D.lh, lw: D.lw, minArea: 4, helperGap: Math.max(0.4, D.lh * 1.5, P.finGap || 0) });
    const area = left.reduce((s, x) => s + x.area, 0);
    check(area < 20, `${pt.name}: voladizo sin soporte restante ${area.toFixed(0)} mm²`);
    // Autosoportada: solo ángulos en los que fondo y paredes se sostienen, y
    // la caja (banda, bisagras, cierres) sin soportes: como mucho los restos
    // de las esquinas del bisel de apilado.
    check(pt.tilt.alpha >= 42 && pt.tilt.alpha <= 48 && pt.tilt.axis === 'Y', `${pt.name}: ${pt.tilt.alpha}° sobre ${pt.tilt.axis} (42–48° sobre Y)`);
    check((pt.tilt.ovVol ?? 0) <= 500, `${pt.name}: soportes ${pt.tilt.ovVol ?? 0} mm³ (≤ 500: se sostiene sola)`);
    // Sin regiones flotantes (aviso de OrcaSlicer "floating regions"): en
    // ninguna capa aparece un trozo que no toque nada de la capa de abajo,
    // ni en la pieza ni en sus ayudas.
    const fl = floating(helper ? R.add(helper) : R, D.lh, D.lw);
    check(!fl.length, `${pt.name} + ayudas: sin regiones flotantes${fl.length ? ` (${fl.slice(0, 3).map((f) => `${f.a} mm² a z ${f.z}`).join(', ')})` : ''}`);
  }
  // Ayudas de toda pieza inclinada (también insertos): no se meten en la
  // pieza (se soldarían: cicatriz al quitarlas), las columnas de soporte no
  // son esbeltas (alto ≤ 14 × ancho: las finas caían a mitad de impresión) y
  // los insertos quedan sin voladizos sueltos.
  for (const pt of r.parts) {
    if (!pt.tilt || !pt.aids.length) continue;
    const R = toMan(pt.mesh, pt.print);
    for (const a of pt.aids) {
      const A = toMan(a.mesh);
      const v = A.intersect(R).volume();
      check(v < 0.5, `${pt.name}: ${a.name} sin solaparse con la pieza (${v.toFixed(2)} mm³)`);
      if (!/^Soportes/.test(a.name)) continue;
      let worst = 0;
      for (const c of A.decompose()) {
        if (c.volume() < 1) continue;                     // huecos internos del aligerado y astillas sin volumen
        const b = c.boundingBox(), w = Math.min(b.max[0] - b.min[0], b.max[1] - b.min[1]);
        worst = Math.max(worst, (b.max[2] - b.min[2]) / Math.max(w, 1e-3));
      }
      check(worst <= 14, `${pt.name}: columnas de soporte no esbeltas (alto/ancho ${worst.toFixed(1)})`);
    }
    if (pt.id === 'insert' || pt.id === 'insertLid') {
      const helper = M().union(pt.aids.map((x) => toMan(x.mesh)));
      const left = overhangRegions(R, helper, { angle: 52, step: D.lh, lw: D.lw, minArea: 4, helperGap: Math.max(0.4, D.lh * 1.5, P.finGap || 0) });
      const area = left.reduce((s, x) => s + x.area, 0);
      check(area < 20, `${pt.name}: voladizo sin soporte restante ${area.toFixed(0)} mm²`);
    }
  }

  // Apilable (clásico o Gridfinity: la caja de arriba asienta sobre sus pies).
  if (D.stack || D.gfStack) {
    // Gridfinity: la caja de arriba asienta en la rejilla (pieza aparte sobre la tapa).
    const gt = r.parts.find((q) => q.id === 'gfTop');
    const grid = gt ? toMan(gt.mesh) : null;
    const top = grid ? lid.add(grid) : lid;
    const zTop = D.Hb + D.Hl + (D.gfStack ? D.gsSeat : 0);
    const v0 = base.translate([0, 0, zTop]).intersect(top).volume();
    const vx = base.translate([0.6, 0, zTop]).intersect(top).volume();
    const vy = base.translate([0, 0.6, zTop]).intersect(top).volume();
    // Gridfinity con la tapa más estrecha que el fondo de un hueco (36.3): los
    // huecos la cruzan de lado a lado y en ese eje nada sujeta la caja de
    // arriba (así se queda: un reborde haría la rejilla incompatible con otros
    // accesorios Gridfinity). Se exige el otro eje.
    const openX = D.gfStack && D.Lo <= 36.3 + 2 * D.lw, openY = D.gfStack && D.Wo <= 36.3 + 2 * D.lw;
    check(v0 < 0.05 && (vx > 1 || openX) && (vy > 1 || openY) && !(openX && openY),
      `apilado: asienta (${v0.toFixed(2)}) y bloquea X (${openX ? 'libre: tapa más estrecha que el hueco' : vx.toFixed(0)}) e Y (${openY ? 'libre: tapa más estrecha que el hueco' : vy.toFixed(0)})`);
    if (D.gfStack) {
      check(!!grid, 'apilado Gridfinity: rejilla de la tapa como pieza aparte');
      if (grid) {
        // Encaja en la tapa (espigas en sus agujeros) y la tapa abre con ella.
        const vg = grid.intersect(lid).volume();
        check(vg < 0.05 && D.gsPegs.length >= 1, `rejilla Gridfinity: ${D.gsPegs.length} espigas en la tapa sin interferencia (${vg.toFixed(3)} mm³)`);
        // Cada trozo (la rejilla se parte si la tapa es más estrecha que un
        // hueco) lleva sus espigas, no gira sobre ellas y no sobra ninguno: ni
        // tiras finas del borde.
        const z0 = D.Hb + D.Hl, tip = D.gsPeg.h - 0.2;
        const comps = grid.decompose();
        let bad = 0, loose = 0, minV = Infinity;
        for (const c of comps) {
          minV = Math.min(minV, c.volume());
          const own = D.gsPegs.filter(([x, y]) => c.intersect(M().cube([0.2, 0.2, 0.2], true).translate([x, y, z0 - tip])).volume() > 0);
          if (own.length < 2) { bad++; continue; }
          const b = c.boundingBox(), cx = (b.min[0] + b.max[0]) / 2, cy = (b.min[1] + b.max[1]) / 2;
          const turn = c.translate([-cx, -cy, 0]).rotate([0, 0, 4]).translate([cx, cy, 0]);
          if (turn.intersect(lid).volume() < 0.01) loose++;
        }
        check(comps.length === D.gsPieces && !bad && !loose && minV > 50,
          `rejilla Gridfinity: ${comps.length} trozo(s) (${D.gsPieces} previstos), todos con 2+ espigas (${bad} con menos) y sin girar (${loose} giran), el menor de ${minV.toFixed(0)} mm³`);
        let wg = 0;
        for (let a = 15; a <= 180; a += 15) wg = Math.max(wg, base.intersect(rotX(grid, -a, D.ya, D.za)).volume());
        check(wg < 0.05, `rejilla Gridfinity: la tapa abre 0–180° sin que toque la base (${wg.toFixed(3)} mm³)`);
        // Un bin Gridfinity estándar (pie entero, sin recortar) asienta en cada
        // celda entera de la rejilla y queda sujeto.
        const outl = r.D.gfFeetCells.filter(([x, y]) => Math.abs(x) + 20.75 <= D.Lo / 2 - 0.3 && Math.abs(y) + 20.75 <= D.Wo / 2 - 0.3);
        if (outl.length) {
          const f = foot(D.seg);
          let vs = 0, vm = Infinity;
          for (const [x, y] of outl) {
            vs = Math.max(vs, f.translate([x, y, zTop]).intersect(grid).volume());
            vm = Math.min(vm, f.translate([x + 0.6, y, zTop]).intersect(grid).volume(), f.translate([x, y + 0.6, zTop]).intersect(grid).volume());
          }
          check(vs < 0.05 && vm > 0.5, `bin Gridfinity estándar en ${outl.length} celda(s) de la rejilla: asienta (${vs.toFixed(3)}) y no se desliza (${vm.toFixed(1)} mm³)`);
        }
      }
    }
  }

  // Apilado Gridfinity sin sitio para anclar la rejilla: sin rejilla y con aviso.
  if (r.D.warn.some((w) => w.k === 'warn.gfStackNarrow')) {
    check(!r.parts.some((q) => q.id === 'gfTop') && !r.D.gfStack, 'apilado Gridfinity: tapa sin sitio para anclar la rejilla → sin rejilla, con aviso');
  }

  // Insertos.
  for (const id of ['insert', 'insertLid']) {
    const pt = r.parts.find((q) => q.id === id);
    if (!pt) continue;
    const m = toMan(pt.mesh);
    const v = m.intersect(id === 'insert' ? base : lid).volume();
    check(v < 0.05, `${pt.name}: encaja sin interferencia (${v.toFixed(3)} mm³)`);
    const cps = P.contentObjects ? P.contentObjects.flatMap((o) => o.polys) : P.contentPolys;
    const mode = r.D.content[id === 'insert' ? 'base' : 'lid'];
    if (mode === 'pockets' && cps) {
      // El contenido (mismo sitio en el mundo para las dos mitades) cabe en su hueco.
      const [za, zb] = id === 'insert' ? [D.floorTop + 0.5, D.Hb - 0.5] : [D.Hb + 0.5, D.Hb + D.Dl - 0.5];
      const obj = M().union(cps.map((p) => CS().ofPolygons([p], 'EvenOdd').extrude(zb - za).translate([0, 0, za])));
      const vo = m.intersect(obj).volume();
      check(vo < 0.05 && pt.volume > 0, `${pt.name}: el contenido cabe en su alojamiento (${vo.toFixed(3)} mm³)`);
    }
  }
  // Tapas interiores (de la tapa y de la base): en su sitio no chocan con
  // ninguna mitad ni con los insertos; los resaltes de clic sí aprietan.
  {
    const pp = r.parts.filter((q) => q.id === 'orgPanel');
    if (pp.length) {
      const z0 = r.assembly.z0;
      const all = M().union(rsOrg.parts.filter((q) => q.id === 'orgPanel').flatMap((q) => q.instances.map((inst) => toMan(q.mesh, inst).translate([0, 0, -z0]))));
      const others = r.parts.filter((q) => q.id === 'insert' || q.id === 'insertLid').map((q) => toMan(q.mesh));
      const v = all.intersect(base).volume() + all.intersect(lid).volume() + others.reduce((a, o) => a + all.intersect(o).volume(), 0);
      check(v < 0.05, `tapas interiores (${pp.reduce((a, q) => a + q.instances.length, 0)}): cerradas sin interferencia (${v.toFixed(3)} mm³)`);
      const sides = new Set(pp.map((q) => q.side));
      check((!r.D.org || !r.D.org.has || sides.has('lid')) && (!r.D.orgB || !r.D.orgB.has || sides.has('base')), `tapas interiores en ${[...sides].join(' y ')}`);
    }
    for (const side of ['base', 'lid']) {
      const O = side === 'base' ? r.D.orgB : r.D.org;
      if (P.orgLatch === 'magnet' && O && O.has) check(O.latch === 'magnet' && O.magnets.length >= O.panels.length, `traba magnética (${side}): ${O.magnets.length} parejas de imanes en ${O.panels.length} tapas interiores`);
    }
    // Ayudas de cama también en las tapas interiores: si no caben planas van
    // inclinadas con aletas (sin bisel: es una placa) y el eje intacto.
    for (const q of pp) {
      const fitsFlat = !!q.place;
      check(Array.isArray(q.aids) && (fitsFlat || (q.tilt && q.tilt.cut === 0 && q.aids.some((a) => /Aletas/.test(a.name)))), `${q.name}: ${fitsFlat ? 'cabe plana' : `inclinada ${q.tilt?.alpha}° con ${q.aids.map((a) => a.name.split(' (')[0]).join(' + ')}`}`);
    }
    if (P.sealMode === 'cord') {
      check(!r.parts.some((q) => q.id === 'gasket') && r.D.cord && r.D.cord.length > 2 * (D.Li + D.Wi) * 0.9 && D.gd - D.tl > 0.6 * 1.75 && D.gd - D.tl < 0.9 * 1.75 && D.fill <= 0.95,
        `junta de cordón: sin pieza impresa, ${r.D.cord?.length} mm de filamento, ranura ${D.gw}×${D.gd} mm, llenado ${Math.round(D.fill * 100)} %`);
    }
  }
  // Montaje real de pasadores y tapones + impresión plana sin soportes.
  for (const x of mechChecks(D, H, L, base, lid)) check(x.ok, x.msg);
  for (const x of thicknessChecks(D, base, lid)) check(x.ok, x.msg);
  for (const x of pinChecks(r, D, base, lid)) check(x.ok, x.msg);
  for (const x of printFitChecks(r, D)) check(x.ok, x.msg);
  for (const x of bridgeChecks(r, r.D.maxBridge)) check(x.ok, x.msg);
  say(`  ${res.fails.length ? '✘ ' + res.fails.join(' | ') : '✔ correcto'} (${res.ms} ms)`);
  summary.push(res);
  _internal.cleanup();
}

const out = { fecha: new Date().toISOString(), casos: summary.length, comprobaciones: checks, fallos: fails, detalle: summary };
writeFileSync(`logs/sweep-latest${part}.json`, JSON.stringify(out, null, 2));
say(`\n${fails ? '✘' : '✔'} ${summary.length} casos, ${checks} comprobaciones, ${fails} fallos — registro: ${logFile}`);
process.exit(fails ? 1 : 0);
