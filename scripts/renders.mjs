/**
 * renders.mjs — Imágenes del README (docs/img/*.webp).
 *
 *   node scripts/renders.mjs            todas
 *   node scripts/renders.mjs sizes gf   solo las que contengan esos nombres
 *   --ss=1 borrador rápido · --scale=0.5 composiciones a media resolución
 *   --opts=archivo.mjs --out=carpeta    propuestas aparte (ver la función de --opts)
 *
 * Levanta la app con Vite, carga cada configuración con `importConfig` (lo
 * mismo que «Abrir…»), copia lo que enseña el visor y lo dibuja con luz de
 * estudio (scripts/render/studio.js). Necesita Playwright (devDependency).
 */
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const outDir = arg('out') ? join(root, arg('out')) : join(root, 'docs', 'img');
const scale = Number(arg('scale') || 1);
mkdirSync(outDir, { recursive: true });
const svg = (f) => readFileSync(join(root, 'examples', f), 'utf8');
const want = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const ss = Number(process.argv.find((a) => a.startsWith('--ss='))?.slice(5) || 2);

// Colores de filamento (paleta de la app) para variar las cajas.
const C = {
  black: '1f1f1f', white: 'f2f2f0', grey: '8a8f94', red: 'd32f2f', orange: 'ef6c00', yellow: 'f9c80e',
  green: '2e9d4f', lightBlue: '4fb3e8', blue: '1e63c6', purple: '7b3fb5', olive: '5f6b3a', sand: 'c9b48a',
};
const colors = (o) => Object.entries(o).map(([g, c]) => `${g}=${C[c] ?? c}`).join(';');

// ── Configuraciones ─────────────────────────────────────────────────────────
// view: { mode: 'assembled' | 'exploded' | 'print', open: 0–1 }
const M = {
  exploded: { p: { innerL: 140, innerW: 90, baseDepth: 40, lidDepth: 16, pattern: 'stripes' }, view: { mode: 'exploded' } },
  patSmooth: { p: { innerL: 110, innerW: 75, baseDepth: 30, lidDepth: 14, pattern: 'smooth', partColors: colors({ lid: 'blue', base: 'black', latch: 'white' }) }, logo: 'logo-ejemplo.svg' },
  patHex: { p: { innerL: 110, innerW: 75, baseDepth: 30, lidDepth: 14, pattern: 'hex', partColors: colors({ lid: 'orange', base: 'black' }) } },
  patStripes: { p: { innerL: 110, innerW: 75, baseDepth: 30, lidDepth: 14, pattern: 'stripes', partColors: colors({ lid: 'yellow', base: 'black', latch: 'black' }) } },
  patCross: { p: { innerL: 110, innerW: 75, baseDepth: 30, lidDepth: 14, pattern: 'cross', partColors: colors({ lid: 'olive', base: 'olive', latch: 'black', pins: 'black' }) } },
  patCircuit: { p: { innerL: 110, innerW: 75, baseDepth: 30, lidDepth: 14, pattern: 'circuit', partColors: colors({ lid: 'lightBlue', base: 'white', latch: 'grey' }) } },
  patRadial: { p: { innerL: 110, innerW: 75, baseDepth: 30, lidDepth: 14, pattern: 'radial', relief: 'emboss', partColors: colors({ lid: 'red', base: 'grey', latch: 'black' }) } },
  sizeXS: { p: { innerL: 40, innerW: 28, baseDepth: 18, lidDepth: 8, pattern: 'smooth', partColors: colors({ lid: 'yellow', base: 'black', latch: 'black' }) } },
  sizeOct: { p: { innerL: 150, innerW: 100, baseDepth: 45, lidDepth: 16, cornerCut: 18, pattern: 'hex', partColors: colors({ lid: 'green', base: 'black' }) } },
  sizeL: { p: { innerL: 300, innerW: 200, baseDepth: 90, lidDepth: 25, pattern: 'cross', hingeCount: 3, partColors: colors({ lid: 'black', base: 'black', latch: 'orange' }) } },
  orgBase: { p: { innerL: 150, innerW: 100, baseDepth: 40, lidDepth: 15, insertMode: 'org', orgBCols: 4, orgBRows: 3, orgBCover: 'row', orgLatch: 'magnet', partColors: colors({ lid: 'blue', base: 'white', latch: 'blue', orgPanel: 'lightBlue' }) }, view: { open: 1 } },
  orgLid: { p: { innerL: 150, innerW: 100, baseDepth: 40, lidDepth: 22, lidMode: 'org', orgCols: 5, orgRows: 3, orgCover: 'single', insertMode: 'blank', partColors: colors({ lid: 'purple', base: 'black', orgPanel: 'white', insert: 'grey' }) }, view: { open: 1 } },
  pockets: {
    p: { baseDepth: 30, lidDepth: 14, insertMode: 'pockets', contentFit: 'auto', partColors: colors({ lid: 'red', base: 'black', insert: 'sand' }) },
    objects: [['destornillador.svg', 1], ['llave-160.svg', 1], ['llave-110.svg', 1], ['cinta.svg', 1]], view: { open: 1 },
  },
  gfPlate: { p: { gfPlate: true, gfCols: 4, gfRows: 2, gfUnits: 6, lidDepth: 15, partColors: colors({ lid: 'grey', base: 'black', latch: 'orange' }) }, view: { open: 1 } },
  gfStackLow: { p: { gfFeet: true, stackable: true, gfCols: 4, gfRows: 3, baseDepth: 40, lidDepth: 12, pattern: 'smooth', partColors: colors({ lid: 'black', base: 'black', latch: 'yellow' }) } },
  gfStackTop: { p: { gfFeet: true, stackable: true, gfCols: 4, gfRows: 3, baseDepth: 25, lidDepth: 12, pattern: 'smooth', partColors: colors({ lid: 'yellow', base: 'yellow', latch: 'black' }) } },
  stackLow: { p: { innerL: 140, innerW: 95, baseDepth: 40, lidDepth: 14, stackable: true, stackRibs: 'lines', pattern: 'hex', partColors: colors({ lid: 'orange', base: 'black' }) } },
  stackTop: { p: { innerL: 140, innerW: 95, baseDepth: 30, lidDepth: 14, stackable: true, stackRibs: 'lines', pattern: 'hex', partColors: colors({ lid: 'black', base: 'orange', latch: 'black' }) } },
  colA: { p: { innerL: 120, innerW: 80, baseDepth: 35, lidDepth: 15, cornerCut: 10, partColors: colors({ lid: 'white', base: 'white', latch: 'red', gasket: 'red', pins: 'grey' }) } },
  colB: { p: { innerL: 120, innerW: 80, baseDepth: 35, lidDepth: 15, cornerCut: 10, partColors: colors({ lid: 'olive', base: 'olive', latch: 'black', gasket: 'black' }) } },
  colC: { p: { innerL: 120, innerW: 80, baseDepth: 35, lidDepth: 15, cornerCut: 10, partColors: colors({ lid: 'purple', base: 'black', latch: 'lightBlue' }) } },
  // Inserto a medida en la base y cajones en la tapa (presentación y redes).
  pocketsOrg: {
    p: { baseDepth: 30, lidDepth: 22, insertMode: 'pockets', contentFit: 'auto', lidMode: 'org', orgCols: 4, orgRows: 2, orgCover: 'row', pattern: 'hex', patternSize: 10,
      partColors: colors({ lid: 'red', base: 'black', insert: 'sand', orgPanel: 'white' }) },
    objects: [['destornillador.svg', 1], ['llave-160.svg', 1], ['llave-110.svg', 1], ['cinta.svg', 1]], logo: 'logo-ejemplo.svg', view: { open: 1 },
  },
  // Tamaños: mismos colores para que se note solo la escala y la mecánica.
  cXS: { p: { innerL: 32, innerW: 22, baseDepth: 16, lidDepth: 8, pattern: 'smooth' } },
  cS: { p: { innerL: 70, innerW: 46, baseDepth: 26, lidDepth: 10, pattern: 'hex', patternSize: 8 } },
  cM: { p: { innerL: 140, innerW: 90, baseDepth: 42, lidDepth: 15, pattern: 'hex' } },
  cL: { p: { innerL: 300, innerW: 200, baseDepth: 90, lidDepth: 25, pattern: 'hex', patternSize: 16, hingeCount: 3 } },
  xsOpen: { p: { innerL: 32, innerW: 22, baseDepth: 16, lidDepth: 8, pattern: 'smooth' }, view: { open: 1 } },
  lOpen: { p: { innerL: 300, innerW: 200, baseDepth: 90, lidDepth: 25, pattern: 'hex', patternSize: 16, hingeCount: 3 }, view: { open: 1 } },
  plates: { p: { innerL: 230, innerW: 140, baseDepth: 50, lidDepth: 18, bedPreset: 'a1mini', pattern: 'hex' }, view: { mode: 'print', hide: ['gasket', 'pins', 'latch'] } },
};

// ── Imágenes ────────────────────────────────────────────────────────────────
// items: [modelo, [x, y, z], giroZ (grados)]; z = 'stack:<modelo de abajo>' apila.
const SHOTS = {
  // Presentación (lo primero del README): WebP animado que se reproduce solo.
  presentation: {
    anim: 'pocketsOrg', file: 'presentation.webp', fps: 15,
    opt: { w: 800, h: 450, frames: 120, keys: [[0, 0], [14, 0], [56, 0.75], [74, 1], [90, 1], [117, 0]], az: [-28, 16], elev: 0.6, pad: 0.06, quality: 0.72 },
  },
  exploded: { items: [['exploded']], opt: { w: 1400, h: 1000, dir: [-0.7, -1, 0.55] } },
  patterns: {
    items: [['patSmooth', [0, 0]], ['patHex', [160, 0]], ['patStripes', [320, 0]], ['patCross', [0, 125]], ['patCircuit', [160, 125]], ['patRadial', [320, 125]]],
    opt: { w: 1600, h: 1000, dir: [-0.35, -0.9, 1.25], pad: 0.05 },
  },
  shapes: { items: [['sizeXS', [-150, -150]], ['sizeOct', [-10, -150]], ['sizeL', [250, 50]]], opt: { w: 1600, h: 900, dir: [-0.7, -1, 0.65], pad: 0.05 } },
  compartments: { items: [['orgBase', [0, 0]], ['orgLid', [210, 40]]], opt: { w: 1600, h: 950, dir: [-0.45, -1, 0.95], pad: 0.05 } },
  pockets: { items: [['pockets']], opt: { w: 1400, h: 950, dir: [-0.4, -1, 1.1] } },
  gridfinity: { items: [['gfPlate', [0, 0]], ['gfStackLow', [240, 30]], ['gfStackTop', [240, 30, 'stack:gfStackLow,45']]], opt: { w: 1600, h: 1000, dir: [-0.5, -1, 0.95], pad: 0.05 } },
  stack: { items: [['stackLow', [0, 0]], ['stackTop', [0, 0, 'stack:stackLow']]], opt: { w: 1200, h: 1000, dir: [-0.75, -1, 0.55] } },
  colors: { items: [['colA', [0, 0]], ['colB', [165, 0]], ['colC', [330, 0]]], opt: { w: 1600, h: 800, dir: [-0.6, -1, 0.7], pad: 0.05 } },
  plates: { items: [['plates']], opt: { w: 1600, h: 900, dir: [-0.3, -1, 1.1], pad: 0.05, shadow: 0.15 } },
  sizes: {
    compose: true, w: 1600, h: 1000, radius: 28,
    panels: [{ rect: [0, 0, 1600, 1000], items: [
      ['cL', [0, 0]], ['cM', [0, 0, 'stack:cL']], ['cS', [0, 0, 'stack:cL,stack:cM']], ['cXS', [0, 0, 'stack:cL,stack:cM,stack:cS']],
    ], opt: { dir: [-0.7, -1, 0.32], pad: 0.07, fov: 24, shift: [-0.04, 0] } }],
    texts: { '': ['L', 'M', 'S', 'XS'].map((t, i) => ({ t, chip: true, anchor: [0, i, 8, 34, 'right'], size: 24, weight: 700, bg: '#1d1d1f', color: '#fff' })) },
  },
  social: {
    compose: true, w: 1280, h: 640, format: 'jpeg', quality: 0.92, file: (l) => `social-${l}.jpg`,
    bg: ['#3a3d45', '#141518'],
    panels: [{ rect: [0, 150, 1280, 450], items: [
      ['gfStackLow', [-340, 120]], ['gfStackTop', [-340, 120, 'stack:gfStackLow']], ['pocketsOrg', [0, 40]], ['orgBase', [330, 110]],
      ['patCircuit', [-260, -160]], ['sizeXS', [-85, -175]], ['patRadial', [90, -165]], ['patSmooth', [265, -145]],
    ], opt: { dir: [0, -1, 0.75], pad: 0.02, shadow: 0.45, fov: 22 } }],
    texts: Object.fromEntries(Object.entries({
      en: 'Parametric 3D-printable rugged boxes · no supports · no hardware · Gridfinity',
      es: 'Cajas rugged paramétricas imprimibles en 3D · sin soportes · sin tornillería · Gridfinity',
      ru: 'Параметрические прочные коробки для 3D-печати · без поддержек · без крепежа · Gridfinity',
    }).map(([l, sub]) => [l, [
      { t: 'Rugged Box', x: 640, y: 92, size: 58, weight: 700, color: '#fff', align: 'center' },
      { t: sub, x: 640, y: 134, size: 21, weight: 400, color: '#c7cad1', align: 'center' },
      { t: 'parra0713.github.io/parametric-rugged-box', x: 640, y: 620, size: 16, weight: 500, color: '#8e939c', align: 'center' },
    ]])),
  },
};

// Propuestas aparte (--opts=archivo.mjs que exporta { M, SHOTS } o una función (M, SHOTS) → { M, SHOTS }): solo esas.
if (arg('opts')) {
  const extra = await import(new URL('file:///' + join(root, arg('opts')).replace(/\\/g, '/')).href);
  const ex = typeof extra.default === 'function' ? extra.default(M, SHOTS) : extra;
  Object.assign(M, ex.M || {});
  for (const k of Object.keys(SHOTS)) delete SHOTS[k];
  Object.assign(SHOTS, ex.SHOTS);
}
/** Une fotogramas WebP (con pérdida, opacos) en un WebP animado en bucle. */
function animatedWebp(frames, W, H, ms) {
  const u24 = (v) => Buffer.from([v & 255, (v >> 8) & 255, (v >> 16) & 255]);
  const chunk = (id, data) => {
    const h = Buffer.alloc(8); h.write(id, 0, 'ascii'); h.writeUInt32LE(data.length, 4);
    return Buffer.concat([h, data, data.length & 1 ? Buffer.alloc(1) : Buffer.alloc(0)]);
  };
  const body = [chunk('VP8X', Buffer.concat([Buffer.from([0x02, 0, 0, 0]), u24(W - 1), u24(H - 1)])),
    chunk('ANIM', Buffer.from([0, 0, 0, 0, 0, 0]))];
  for (const f of frames) {
    // Del fotograma solo valen ALPH y VP8/VP8L (el VP8X y el perfil ICC del canvas sobran).
    const parts = [];
    for (let o = 12; o + 8 <= f.length;) {
      const id = f.toString('ascii', o, o + 4), n = f.readUInt32LE(o + 4), end = o + 8 + n + (n & 1);
      if (id === 'ALPH' || id === 'VP8 ' || id === 'VP8L') parts.push(f.subarray(o, end));
      o = end;
    }
    body.push(chunk('ANMF', Buffer.concat([u24(0), u24(0), u24(W - 1), u24(H - 1), u24(ms), Buffer.from([0x02]), ...parts])));
  }
  const all = Buffer.concat(body);
  const head = Buffer.alloc(12); head.write('RIFF', 0, 'ascii'); head.writeUInt32LE(all.length + 4, 4); head.write('WEBP', 8, 'ascii');
  return Buffer.concat([head, all]);
}

const shots = Object.entries(SHOTS).filter(([k]) => !want.length || want.some((w) => k.includes(w)));
const itemsOf = (s) => s.anim ? [[s.anim]] : s.compose ? s.panels.flatMap((p) => p.items) : s.items;
const needed = [...new Set(shots.flatMap(([, s]) => itemsOf(s).map((i) => i[0])))];

const server = await createServer({ root, logLevel: 'error', server: { port: 5199, open: false, strictPort: false } });
await server.listen();
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('pageerror', (e) => console.error('[página]', e.message));
const idle = () => page.waitForFunction(() => document.querySelector('#status')?.classList.contains('ok') && document.querySelector('#busy')?.hidden && window.__rugged?.state?.result, null, { timeout: 600000 });

try {
  await page.goto(url + '?lang=en');
  await idle();
  await page.evaluate(async () => { window.__studio = await import('/scripts/render/studio.js'); window.__snaps = {}; });
  const info = {};
  let current = null;
  const load = async (name) => {
    if (current === name) return;
    current = name;
    const m = M[name];
    const t0 = Date.now();
    const cfg = {
      kind: 'rugged-box-config', params: m.p,
      objects: (m.objects || []).map(([f, qty]) => ({ name: f, text: svg(f), qty })),
      logo: m.logo ? { name: m.logo, text: svg(m.logo) } : null,
    };
    await page.evaluate(async (txt) => {
      window.__prev = window.__rugged.state.result;
      await window.__rugged.importConfig(new File([txt], 'render.json'));
    }, JSON.stringify(cfg));
    await page.waitForFunction(() => window.__rugged.state.result !== window.__prev, null, { timeout: 600000 });
    await idle();
    // Por si llegó antes la vista rápida: espera a que no cambie en 1,5 s.
    for (;;) {
      const r0 = await page.evaluate(() => (window.__r0 = window.__rugged.state.result, 1));
      await page.waitForTimeout(1500);
      await idle();
      if (await page.evaluate(() => window.__r0 === window.__rugged.state.result)) break;
    }
    info[name] = await page.evaluate(({ name, view }) => {
      const { viewer, state } = window.__rugged;
      viewer.setMode(view.mode || 'assembled');
      viewer.setOpen(view.open ?? 0);
      viewer.setSection(false, 0);
      viewer.setHidden(view.hide || []);
      window.__snaps[name] = window.__studio.snapshot(viewer, { dropEmptyBeds: true });
      viewer.setHidden([]);
      const D = state.result.D;
      return { floor: D.floorTop, stackZ: D.Hb + D.Hl + (D.gfStack ? D.gsSeat : 0), parts: state.result.parts.map((p) => p.id).join(','), outer: [D.Lo, D.Wo, D.outerH] };
    }, { name, view: m.view || {} });
    console.log(`${name}: ${((Date.now() - t0) / 1000).toFixed(1)} s · ${info[name].outer.map((v) => v.toFixed(0)).join('×')} · ${info[name].parts}`);
  };
  for (const name of needed) await load(name);
  // z: número o lista «stack:A,in:B,+5» (sobre la tapa de A, en el fondo de B, +5 mm).
  const zOf = (z) => typeof z !== 'string' ? z : z.split(',').reduce((acc, t) => {
    const [kind, n] = t.split(':');
    return acc + (kind === 'stack' ? info[n].stackZ : kind === 'in' ? info[n].floor : Number(kind));
  }, 0);
  const place = (list) => list.map(([name, pos = [0, 0, 0], rot = 0, extra = {}]) => {
    const [x, y, z = 0] = pos;
    return { name, pos: [x, y, zOf(z)], rotZ: rot * Math.PI / 180, ...extra };
  });
  for (const [k, s] of shots) {
    const t0 = Date.now();
    if (s.anim) {
      await load(s.anim);
      const frames = await page.evaluate((opt) => window.__studio.animate(window.__rugged.viewer, opt), { ss, ...s.opt });
      const buf = animatedWebp(frames.map((b) => Buffer.from(b, 'base64')), s.opt.w, s.opt.h, Math.round(1000 / s.fps));
      writeFileSync(join(outDir, s.file), buf);
      console.log(`→ ${s.file} (${frames.length} fotogramas, ${(buf.length / 1e6).toFixed(2)} MB, ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
      continue;
    }
    if (s.compose) {
      const spec = { ...s, ss, scale: (s.scale ?? 1) * scale, file: undefined, panels: s.panels.map((p) => ({ ...p, items: place(p.items) })) };
      const res = await page.evaluate((spec) => {
        spec.panels.forEach((p) => { p.items = p.items.map((i) => ({ ...i, group: window.__snaps[i.name].clone() })); });
        return window.__studio.compose(spec);
      }, spec);
      for (const [lang, url] of Object.entries(res)) {
        const f = s.file ? s.file(lang) : `${k}.webp`;
        writeFileSync(join(outDir, f), Buffer.from(url.split(',')[1], 'base64'));
        console.log(`→ ${f}`);
      }
      console.log(`  (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
      continue;
    }
    const items = place(s.items);
    const dataUrl = await page.evaluate(({ items, opt }) => window.__studio.render(
      items.map((i) => ({ ...i, group: window.__snaps[i.name].clone() })), opt), { items, opt: { ss, ...s.opt } });
    writeFileSync(join(outDir, `${k}.webp`), Buffer.from(dataUrl.split(',')[1], 'base64'));
    console.log(`→ ${k}.webp (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  }
} finally {
  await browser.close();
  await server.close();
}
