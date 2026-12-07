/**
 * Pruebas del optimizador de cama: node tests/bedfit.test.mjs
 *  - Una caja larga y estrecha que no cabe en X ni en Y pero sí en diagonal
 *    debe girarse el ángulo mínimo necesario.
 *  - Una caja que no cabe ni en diagonal debe proponer una inclinación.
 *  - Modos de reparto en placas: sin solapes, dentro de la cama y fieles a su criterio.
 *  - Reparto en tres hilos y entrega progresiva: mismo resultado que una pasada.
 *  - Colores por pieza: solo se guardan los cambios válidos.
 */
import Module from 'manifold-3d';
import { init, build } from '../src/engine/engine.js';
import { DEFAULTS } from '../src/engine/params.js';
import { transformVerts, hull2D, fitAngle, tiltSolve, rotatedExtent, arrangePlates } from '../src/bedfit.js';
import { mergeResults } from '../src/engine/merge.js';

await init(Module);
let fails = 0;
const check = (ok, msg) => { console.log(`${ok ? '  ✔' : '  ✘'} ${msg}`); if (!ok) fails++; };
const bed = { x: 220, y: 220, z: 220 };

function fitOf(P, id) {
  const r = build({ ...DEFAULTS, ...P }, null, { normals: false });
  const p = r.parts.find((q) => q.id === id);
  const xyz = transformVerts(p.mesh.vert, p.mesh.numProp, p.print);
  const hull = hull2D(xyz);
  return { hull, xyz, fit: fitAngle(hull, bed.x, bed.y) };
}

console.log('▶ Caja 120×80 (cabe recta)');
let f = fitOf({}, 'base');
check(f.fit.ok && f.fit.angle === 0, `modo ${f.fit.mode}`);

console.log('▶ Caja 225×20 (solo cabe en diagonal en 220×220)');
f = fitOf({ innerL: 225, innerW: 20, innerH: 40 }, 'base');
check(f.fit.ok && f.fit.mode === 'diagonal', `modo ${f.fit.mode}, ángulo ${f.fit.angle}°`);
const e = rotatedExtent(f.hull, f.fit.angle);
check(e.w <= bed.x && e.h <= bed.y, `huella girada ${e.w.toFixed(1)} × ${e.h.toFixed(1)} mm`);

console.log('▶ Tapa de caja 250×170 (no cabe plana)');
f = fitOf({ innerL: 250, innerW: 170, baseDepth: 30, lidDepth: 10, printAids: 'off' }, 'lid');
check(!f.fit.ok, 'detecta que no cabe plana');
const t = tiltSolve(f.xyz, bed);
check(t.ok, `sugerencia: ${t.ok ? `inclinar ${t.alpha}° sobre ${t.axis} y girar ${t.angle}° en Z (con soportes)` : 'ninguna'}`);

console.log('▶ Misma tapa con ayudas automáticas (45° + corte de contacto + aletas)');
{
  const r = build({ ...DEFAULTS, innerL: 250, innerW: 170, baseDepth: 30, lidDepth: 10 }, null, { normals: false });
  const lid = r.parts.find((q) => q.id === 'lid');
  check(!!lid.tilt && lid.tilt.symmetric && lid.tilt.alpha === 45 && lid.aids.some((a) => a.name.startsWith('Aletas')), `tapa inclinada ${lid.tilt?.alpha}° con ${lid.aids.map((a) => a.name).join(' + ')}`);
  check(lid.tilt.contact * 190 >= 500, `franja de contacto ${lid.tilt.contact} mm ≈ ${Math.round(lid.tilt.contact * 190)} mm² (corte ${lid.tilt.cut} mm)`);
  check(lid.tilt.finVol < 0.15 * lid.tilt.wedgeVol, `aletas ${lid.tilt.finVol} mm³ vs cuña ${lid.tilt.wedgeVol} mm³ (${Math.round(100 * lid.tilt.finVol / lid.tilt.wedgeVol)} %)`);
  const xyz = transformVerts(lid.mesh.vert, lid.mesh.numProp, lid.print);
  let zmin = Infinity; for (let i = 2; i < xyz.length; i += 3) zmin = Math.min(zmin, xyz[i]);
  const ff = fitAngle(hull2D(xyz), bed.x - 4, bed.y - 4);
  check(ff.ok && Math.abs(zmin) < 0.01, `cabe tras inclinar (${ff.mode}), apoyada en z=0`);
}

console.log('▶ Optimizador: caja larga que solo cabe plana recortando esquinas');
{
  const { optimize } = await import('../src/optimizer.js');
  const P = { ...DEFAULTS, innerL: 250.5, innerW: 46 };
  const o = optimize(P, 11.5);
  check(o.status === 'option' && o.best.P.cornerCut > 0 && o.best.P.cornerCut <= 11.5, `propone ${o.best?.changes.join(' + ')}`);
  const r = build({ ...o.best.P, printAids: 'off' }, null, { normals: false });
  const base = r.parts.find((q) => q.id === 'base');
  const ff = fitAngle(hull2D(transformVerts(base.mesh.vert, base.mesh.numProp, base.print)), bed.x - 4, bed.y - 4);
  check(ff.ok, `la geometría real cabe plana tras aplicarlo (${ff.mode} ${ff.angle}°)`);
}

console.log('▶ Placas: cinco modos de reparto');
{
  const B = { x: 216, y: 216 };
  const rect = (w, h) => [[0, 0], [w, 0], [w, h], [0, h]];
  const items = [];
  const groups = ['rigid', 'rigid', 'flex', 'insert'];
  const sizes = [[150, 90], [150, 90], [140, 60], [100, 70], [60, 40], [60, 40], [80, 30], [120, 50]];
  sizes.forEach(([w, h], i) => {
    const hull = rect(w, h);
    items.push({ partId: `p${i}`, hull, fit: fitAngle(hull, B.x, B.y), group: groups[i % 4] });
  });
  const res = {};
  for (const mode of ['compact', 'color', 'material', 'balanced', 'single']) {
    const pls = arrangePlates(items, B, mode);
    res[mode] = pls;
    let ok = pls.flatMap((p) => p.items).length === items.length;
    for (const pl of pls) {
      const r = pl.items.map((it) => ({ x0: it.x, y0: it.y, x1: it.x + it.ext.w, y1: it.y + it.ext.h }));
      for (const a of r) if (a.x0 < -1e-6 || a.y0 < -1e-6 || a.x1 > B.x + 1e-6 || a.y1 > B.y + 1e-6) ok = false;
      for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) {
        const a = r[i], b = r[j];
        if (a.x0 < b.x1 - 1e-6 && b.x0 < a.x1 - 1e-6 && a.y0 < b.y1 - 1e-6 && b.y0 < a.y1 - 1e-6) ok = false;
      }
    }
    check(ok, `${mode}: ${pls.length} placas, todo dentro y sin solapes`);
  }
  const n = (m) => res[m].length;
  check(['color', 'material', 'balanced', 'single'].every((m) => n('compact') <= n(m)), 'compact usa el mínimo de placas');
  check(res.material.every((p) => p.items.every((it) => it.group === p.group)), 'material: cada placa de un solo grupo');
  check(res.single.every((p) => p.items.length === 1), 'single: una pieza por placa');
  const load = (pls) => { const a = pls.map((p) => p.items.reduce((s, it) => s + it.ext.w * it.ext.h, 0)); return Math.max(...a) - Math.min(...a); };
  check(n('balanced') === n('compact') && load(res.balanced) <= load(res.compact) + 1e-6, `balanced: ${n('balanced')} placas, desequilibrio ${Math.round(load(res.balanced))} ≤ ${Math.round(load(res.compact))} mm²`);
}

console.log('▶ Tres hilos: tapas de compartimentos aparte (grupo C)');
{
  const P = { ...DEFAULTS, innerL: 150, innerW: 100, baseDepth: 40, lidDepth: 22, orgCols: 3, orgRows: 2, orgCover: 'row', orgBCols: 3, orgBRows: 2, orgBCover: 'row', lidMode: 'org', insertMode: 'org', printAids: 'off' };
  const sig = (r) => r.parts.map((p) => `${p.id}:${p.mesh.vert.length}:${p.mesh.tri.length}`).sort().join('|');
  const one = build(P, null, { normals: false });
  const parts = ['A', 'B', 'C'].map((g) => build(P, null, { normals: false, only: g, split3: true }));
  check(sig(one) === sig(parts.reduce((a, b) => mergeResults(a, b))), `A+B+C = una pasada (${one.parts.length} piezas)`);
  check(parts[2].parts.length > 0 && parts[2].parts.every((p) => p.id === 'orgPanel'), `C solo lleva tapas interiores (${parts[2].parts.length})`);
}

console.log('▶ Entrega progresiva: modelo primero, ayudas después');
{
  const P = { ...DEFAULTS, quality: 'preview', innerL: 251.5, innerW: 60 };
  const r1 = build(P, null, { normals: false, noAids: true });
  const pend = r1.parts.filter((p) => p.aidsPending);
  check(pend.length > 0 && pend.every((p) => p.aids.length === 0), `sin ayudas: ${pend.length} piezas pendientes`);
  const r2 = build(P, null, { normals: false });
  check(r2.parts.filter((p) => pend.some((q) => q.id === p.id)).every((p) => p.aids.length > 0 && !p.aidsPending), 'pasada completa: ayudas listas');
  const r3 = build(P, null, { normals: false, noAids: true });
  check(r3.parts.every((p) => !p.aidsPending), 'repetida sin ayudas: ya salen de la caché');
}

console.log('▶ Colores por pieza: guardar solo los cambios');
{
  const { parseColors, serializeColors, colorOf, BASE_COLORS, paletteKey } = await import('../src/colors.js');
  const s = serializeColors({ lid: '#D32F2F', base: BASE_COLORS.base, pins: 'nada', gasket: '1fa5ff' });
  check(s === 'lid=d32f2f;gasket=1fa5ff', `texto guardado «${s}» (sin originales ni valores rotos)`);
  check(colorOf(s, 'lid') === '#d32f2f' && colorOf(s, 'latchPin') === BASE_COLORS.pins && colorOf('', 'base') === BASE_COLORS.base, 'color de cada pieza (pasadores por su grupo)');
  check(Object.keys(parseColors('lid=zzz;foo=123456;base=1F1F1F')).join() === 'base', 'ignora grupos y códigos que no entiende');
  check(paletteKey('#D32F2F') === 'red' && paletteKey('#123456') === null, 'nombra los colores de la paleta');
}

console.log(fails ? `\n✘ ${fails} fallos` : '\n✔ Optimizador de cama correcto');
process.exit(fails ? 1 : 0);
