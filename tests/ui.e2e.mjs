/**
 * Interfaz en un navegador real (Chromium con Playwright):
 *   npm run build && npm run test:ui
 *
 * Comprueba la guía de interfaz (docs/GUIA-INTERFAZ.md) sobre
 * dist/rugged-box.html, el archivo que usa la gente:
 *  1. Carga sin errores en claro y en oscuro.
 *  2. Revelación progresiva: cada ajuste aparece cuando aplica.
 *  3. Deshacer / rehacer (botones y teclado); restablecer se puede deshacer.
 *  4. Nunca un diálogo del navegador; las hojas propias se cierran con Esc y
 *     no dejan nada en el documento.
 *  5. Accesibilidad: todo control con nombre, foco que vuelve al control
 *     usado, objetivos táctiles de 44 px, movimiento reducido, sin
 *     desplazamiento horizontal en un móvil.
 *  6. Contenido en cualquier mitad: piezas esperadas en cada combinación.
 *  7. Fugas: tras muchos cambios, ni las geometrías del visor, ni los nodos
 *     del documento, ni la memoria de JS crecen.
 *
 * Si Playwright no está instalado, la prueba se omite (no falla): el resto
 * de la batería no lo necesita.
 */
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch {
  console.log('Prueba de interfaz omitida: Playwright no está instalado (npm i -D playwright && npx playwright install chromium).');
  process.exit(0);
}
const file = fileURLToPath(new URL('../dist/rugged-box.html', import.meta.url));
if (!existsSync(file)) { console.log('Falta dist/rugged-box.html: ejecuta antes `npm run build`.'); process.exit(1); }
const url = 'file://' + file;

let fails = 0;
const check = (ok, msg) => { console.log(`${ok ? '  ✔' : '  ✘'} ${msg}`); if (!ok) fails++; };
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--expose-gc'] });
const problems = [];
const open = async (opts = {}) => {
  // Navegador en español salvo que se pida otro idioma (sección «Idiomas»).
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-ES', ...opts });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  page.on('pageerror', (e) => problems.push('excepción: ' + e.message));
  page.on('dialog', (d) => { problems.push(`diálogo del navegador (${d.type()}): ${d.message()}`); d.dismiss(); });
  await page.goto(url);
  await idle(page);
  return { ctx, page };
};
/** Espera a que el modelo completo esté al día. */
const idle = (page) => page.waitForFunction(() => document.querySelector('#status')?.classList.contains('ok') && document.querySelector('#busy')?.hidden, null, { timeout: 180000 });
const parts = (page) => page.evaluate(() => window.__rugged.state.result.parts.map((p) => `${p.id}${p.side === 'base' ? ':base' : ''}`));
const P = (page, k) => page.evaluate((key) => window.__rugged.state.P[key], k);
const visible = (page, label) => page.locator(`[aria-label^="${label}"]`).first().isVisible().catch(() => false);
const tab = (page, id) => page.click(`[data-tab="${id}"]`);
/** El diálogo se elimina en su evento `close` (asíncrono): se espera a que no quede ninguno. */
const noDialogs = (page) => page.waitForFunction(() => !document.querySelector('dialog'), null, { timeout: 2000 }).then(() => true, () => false);

/* 1. Carga -------------------------------------------------------- */
console.log('Carga');
for (const colorScheme of ['light', 'dark']) {
  const { ctx, page } = await open({ colorScheme });
  const st = await page.evaluate(() => ({ text: document.querySelector('#statusText').textContent, bg: getComputedStyle(document.body).backgroundColor, n: window.__rugged.state.result.parts.length }));
  check(st.n >= 5 && /Al día/.test(st.text), `${colorScheme === 'light' ? 'claro' : 'oscuro'}: caja lista (${st.n} piezas, «${st.text}», fondo ${st.bg})`);
  await ctx.close();
}

const { ctx, page } = await open();

/* 2. Revelación progresiva ---------------------------------------- */
console.log('\nSe enseña solo lo que aplica');
await tab(page, 'contenido');
check(!(await visible(page, 'Columnas')) && !(await visible(page, 'Traba')) && !(await visible(page, 'Diámetro del imán')), 'sin compartimentos no hay columnas, traba ni imanes');
await page.selectOption('select[aria-label="La tapa lleva"]', 'org');
check(await visible(page, 'Columnas') && await visible(page, 'Traba'), 'compartimentos en la tapa: aparecen sus ajustes y la traba');
check(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')) === 'La tapa lleva', 'al repintar el panel, el foco vuelve al control usado');
await page.selectOption('select[aria-label="Traba"]', 'magnet');
check(await visible(page, 'Diámetro del imán') && await visible(page, 'Altura del imán'), 'traba magnética: aparecen diámetro y altura del imán');
await idle(page);
const pm = await page.evaluate(() => { const O = window.__rugged.state.result.D.org; return { latch: O.latch, n: O.magnets.length, d: O.magnet.d, h: O.magnet.h }; });
check(pm.latch === 'magnet' && pm.n >= 1 && pm.d === 6 && pm.h === 2, `la caja lleva ${pm.n} parejas de imanes de ${pm.d} × ${pm.h} mm`);
check(/imanes de disco/.test(await page.locator('#info').innerText()), 'el resumen dice cuántos imanes hacen falta');

/* 6. Cualquier combinación ---------------------------------------- */
console.log('\nContenido en cualquier mitad');
await page.selectOption('select[aria-label="La base lleva"]', 'org');
await idle(page);
let ids = await parts(page);
check(ids.includes('orgPanel') && ids.includes('orgPanel:base') && !ids.includes('insert'), `compartimentos en las dos mitades (${ids.join(', ')})`);
await page.selectOption('select[aria-label="La tapa lleva"]', 'blank');
await idle(page);
ids = await parts(page);
check(ids.includes('orgPanel:base') && ids.includes('insertLid') && !ids.includes('orgPanel'), 'compartimentos en la base + inserto en la tapa');
await page.selectOption('select[aria-label="La base lleva"]', 'blank');
await page.selectOption('select[aria-label="La tapa lleva"]', 'org');
await idle(page);
ids = await parts(page);
check(ids.includes('insert') && ids.includes('orgPanel') && !ids.includes('orgPanel:base'), 'inserto en la base + compartimentos en la tapa');
await tab(page, 'mecanica');
await page.selectOption('select[aria-label="Junta entre tapa y base"]', 'cord');
await idle(page);
ids = await parts(page);
check(!ids.includes('gasket') && /filamento TPU/.test(await page.locator('#info').innerText()), 'junta de cordón: sin pieza de junta y con la longitud a cortar en el resumen');

/* 3. Deshacer / rehacer ------------------------------------------- */
console.log('\nEl usuario manda');
check(await P(page, 'sealMode') === 'cord' && !(await page.isDisabled('#btnUndo')), 'hay historial tras los cambios');
await page.click('#btnUndo');
check(await P(page, 'sealMode') !== 'cord' && !(await page.isDisabled('#btnRedo')), 'Deshacer vuelve al sellado anterior');
await page.click('#btnRedo');
check(await P(page, 'sealMode') === 'cord', 'Rehacer lo recupera');
await page.locator('#viewport').click({ position: { x: 400, y: 420 } });
await page.keyboard.press('Control+z');
check(await P(page, 'sealMode') !== 'cord', 'Ctrl+Z deshace');
await page.keyboard.press('Control+Shift+z');
check(await P(page, 'sealMode') === 'cord', 'Ctrl+Mayús+Z rehace');
// Arrastrar un deslizador = un solo paso.
await tab(page, 'caja');
const before = await page.evaluate(() => window.__rugged.hist.undo.length);
for (const v of [130, 140, 150, 160]) await page.evaluate((x) => { const r = document.querySelector('input[type=range][aria-label="Largo"]'); r.value = x; r.dispatchEvent(new Event('input', { bubbles: true })); }, v);
check(await P(page, 'innerL') === 160 && (await page.evaluate(() => window.__rugged.hist.undo.length)) === before + 1, 'arrastrar un deslizador cuenta como un paso del historial');
await page.click('#btnUndo');
check(await P(page, 'innerL') === 120, 'y se deshace de una vez (160 → 120 mm)');
// Restablecer (menú «Más») no pregunta y se puede deshacer.
const more = async (id) => { await page.click('#btnMore'); await page.click(`#moreMenu #${id}`); };
await more('mReset');
check(await P(page, 'sealMode') === 'tpu' && await page.locator('.toast button').count() === 1, 'Restablecer actúa sin preguntar y ofrece «Deshacer»');
await page.click('.toast button');
check(await P(page, 'sealMode') === 'cord' && await P(page, 'lidMode') === 'org', 'deshacer el restablecimiento devuelve la caja');

/* 4. Hojas propias ------------------------------------------------- */
console.log('\nSin diálogos del navegador');
await tab(page, 'impresion');
await page.locator('button:has-text("Nuevo…")').click();
check(await page.locator('dialog.sheet[open]').count() === 1 && await page.evaluate(() => document.activeElement?.tagName) === 'INPUT', 'la hoja «Nuevo perfil» se abre con el foco en el nombre');
await page.keyboard.press('Escape');
check(await noDialogs(page), 'Esc la cierra y no queda en el documento');
await more('mStl');
await page.locator('dialog.sheet .list').waitFor({ timeout: 180000 });
const nRows = await page.locator('dialog.sheet .list > div').count();
await page.locator('dialog.sheet button:has-text("Hecho")').click();
check(nRows >= 5 && await noDialogs(page), `«STL por pieza»: ${nRows} piezas listadas; al cerrar no queda nada`);

/* 4b. Menús «Mostrar» y «Configuración» ---------------------------- */
console.log('\nMostrar piezas y suelo; guardar y abrir la configuración');
const meshes = () => page.evaluate(() => window.__rugged.viewer.root.children.filter((c) => c.isMesh).length);
await page.click('#btnShow');
const until = (fn) => page.waitForFunction(fn, null, { timeout: 2000 }).then(() => true, () => false);
check(await until(() => document.querySelector('#showMenu').matches(':popover-open') && document.querySelector('#btnShow').getAttribute('aria-expanded') === 'true'
  && document.activeElement?.closest('#showMenu') !== null), '«Mostrar» abre su menú con el foco dentro');
await page.locator('#showMenu .menu-row').first().click();
check(await page.evaluate(() => !window.__rugged.viewer.grid.visible), 'el interruptor «Suelo» oculta la rejilla');
const m0 = await meshes();
await page.locator('#showMenu .menu-row:has-text("Tapa")').first().click();
check(await meshes() < m0 && /1/.test(await page.textContent('#btnShow')), `ocultar la tapa la quita del visor (${m0} → ${await meshes()} mallas) y el botón lo dice`);
check(await page.isVisible('#showMenu button:has-text("Mostrar todas")'), '«Mostrar todas las piezas» aparece en cuanto hay algo oculto');
await page.locator('#showMenu button:has-text("Mostrar todas")').click();
await page.locator('#showMenu .menu-row').first().click();
check(await meshes() === m0 && await page.evaluate(() => window.__rugged.viewer.grid.visible), 'todo vuelve a verse');
await page.keyboard.press('Escape');
check(await until(() => !document.querySelector('#showMenu').matches(':popover-open') && !document.querySelector('#showMenu').children.length
  && document.activeElement?.id === 'btnShow'), 'Esc cierra el menú, lo vacía y devuelve el foco al botón');
const cfg = await page.evaluate(() => JSON.stringify(window.__rugged.configData()));
await page.evaluate(() => window.__rugged.setParam('innerL', 177));
await page.evaluate((txt) => window.__rugged.importConfig(new File([txt], 'caja.json')), cfg);
await page.waitForFunction(() => document.querySelector('.toast')?.textContent.includes('caja.json'));
check(await P(page, 'innerL') !== 177 && JSON.parse(cfg).kind === 'rugged-box-config', 'abrir una configuración guardada recupera la caja');
await page.locator('.toast button:has-text("Deshacer")').last().click();
check(await P(page, 'innerL') === 177, '«Deshacer» tras abrirla devuelve la caja anterior');
await page.evaluate(() => window.__rugged.importConfig(new File(['no es json'], 'x.json')));
check(await page.evaluate(() => [...document.querySelectorAll('.toast.err')].some((n) => n.textContent.includes('x.json'))), 'un archivo que no es una configuración lo dice sin tocar nada');
await tab(page, 'caja');
const nHelp = await page.locator('#params button.help').count();
await page.locator('#params button.help').first().click();
check(nHelp >= 3 && await until(() => { const p = document.querySelector('.help-pop:popover-open'); return !!p && !!p.querySelector('svg.help-fig') && p.querySelectorAll('p').length >= 1; }),
  `el «?» abre la ficha con ilustración y explicación (${nHelp} ajustes con ayuda en Caja)`);
await page.keyboard.press('Escape');
check(await until(() => !document.querySelector('.help-pop:popover-open') && [...document.querySelectorAll('.help-pop')].every((p) => !p.children.length)), 'Esc cierra la ficha y la vacía');
check(await noDialogs(page), 'sin diálogos del navegador');

/* 4c. Calidad de vida ---------------------------------------------- */
console.log('\nCalidad de vida');
await page.fill('#search', 'pared');
const found = await page.locator('#params .found .field').count();
check(found >= 2 && !(await page.isVisible('#params .tabs .on')), `el buscador encuentra ajustes de todas las pestañas («pared»: ${found})`);
await page.press('#search', 'Escape');
check(await page.inputValue('#search') === '' && await page.isVisible('#params .tabs .on'), 'Esc vacía la búsqueda y vuelve a la pestaña');
await tab(page, 'caja');
await page.evaluate(() => window.__rugged.setParam('innerW', 95));
check(await page.isVisible('[data-k="innerW"].changed button.reset') && await page.isVisible('#params [data-tab="caja"] .tdot'), 'un ajuste cambiado se marca, con su «Restablecer», y la pestaña lleva un punto');
check(/Ancho/.test(await page.getAttribute('#btnUndo', 'title')), `«Deshacer» dice qué deshace («${await page.getAttribute('#btnUndo', 'title')}»)`);
await page.click('[data-k="innerW"] button.reset');
check(await P(page, 'innerW') === 80 && !(await page.isVisible('[data-k="innerW"].changed')), '«Restablecer» vuelve al valor inicial de ese ajuste');
const nMore = await page.locator('#params .morebtn').count();
const f0 = await page.locator('#params .field').count();
await page.locator('#params .morebtn').first().click();
check(nMore >= 1 && await page.locator('#params .field').count() > f0 && await page.getAttribute('#params .morebtn >> nth=0', 'aria-expanded') === 'true', `«Más ajustes» abre los avanzados de su sección (${nMore} secciones con más ajustes)`);
await page.locator('#params .morebtn').first().click();
await page.locator('#viewport').click({ position: { x: 400, y: 420 } });
await page.keyboard.press('?');
check(await page.locator('dialog.sheet dl.keys').count() === 1, '«?» enseña los atajos de teclado');
await page.keyboard.press('Escape');
check(await noDialogs(page), 'y Esc la cierra sin dejar nada');
await page.click('#btnZip');
await page.locator('dialog.sheet .exprow').first().waitFor();
const rows = await page.locator('dialog.sheet .exprow').count();
check(rows >= 3 && /placa_1/.test(await page.locator('dialog.sheet').innerText()), `«Exportar…» enseña las placas y sus archivos (${rows} filas)`);
await page.keyboard.press('Escape');
check(await noDialogs(page), 'la hoja de exportación se cierra con Esc');
const side = await page.evaluate(() => ({ p: document.querySelector('#params').getBoundingClientRect().left, c: document.querySelector('#info').getBoundingClientRect().right }));
check(side.p === 0 && side.c > 1300, `ajustes a la izquierda y resumen a la derecha (${side.p} / ${Math.round(side.c)} px)`);
const icon = () => page.innerHTML('#params [data-tab="impresion"] .ico');
await page.evaluate(() => window.__rugged.setParam('bedPreset', 'ad5m'));
const iCore = await icon();
await page.evaluate(() => window.__rugged.setParam('bedPreset', 'a1'));
const iBed = await icon();
const iconOf = async (id) => { await page.evaluate((v) => window.__rugged.setParam('bedPreset', v), id); return icon(); };
const looks = new Set([await iconOf('a1mini'), await iconOf('x1'), await iconOf('h2d'), await iconOf('prusaxl'), await iconOf('k1')]);
await page.evaluate(() => window.__rugged.setParam('bedPreset', 'ad5m'));
check(looks.size === 5, 'cada familia de impresora tiene su icono (brazo, multicolor, doble boquilla, cambiador, cerrada)');
check(iCore !== iBed && /A1|Adventurer/.test(await page.getAttribute('#params [data-tab="impresion"]', 'title')), 'el icono de «Impresión» es el de la impresora elegida (CoreXY o cama móvil)');
{
  // Avisos y sugerencias arriba de la tarjeta, visibles sin bajar.
  const L0 = await P(page, 'innerL'), W0 = await P(page, 'innerW'), B0 = await P(page, 'bedPreset');
  for (const [k, v] of [['bedPreset', 'a1mini'], ['innerL', 170], ['innerW', 120]]) await page.evaluate(([k, v]) => window.__rugged.setParam(k, v), [k, v]);
  await idle(page);
  await page.waitForSelector('#info .alert.tip', { timeout: 60000 }).catch(() => {});
  const al = await page.evaluate(() => [...document.querySelectorAll('#info .alert')].map((b) => ({ c: b.className, y: b.getBoundingClientRect().bottom, h: innerHeight })));
  check(al.some((a) => /tip/.test(a.c)) && al.every((a) => a.y < 300), `avisos y sugerencia «imprimir plana» arriba de la tarjeta (${al.length} filas: ${al.map((a) => a.c + "@" + Math.round(a.y)).join(", ")})`);
  await page.locator('#info .alert.tip').click();
  check(await page.waitForSelector('#info .callout.tip.flash', { timeout: 2000 }).then(() => true, () => false), 'al pulsar la fila se llega a su recuadro y destella');
  for (const [k, v] of [['innerL', L0], ['innerW', W0], ['bedPreset', B0]]) await page.evaluate(([k, v]) => window.__rugged.setParam(k, v), [k, v]);
  await idle(page);
  const mask = await page.evaluate(() => getComputedStyle(document.querySelector('#params .insp-body')).maskImage);
  check(/gradient/.test(mask), 'la lista de ajustes se desvanece en el borde al desplazar (sin corte seco)');
}
{
  // Gridfinity: columnas y filas solo con la rejilla activa; fijan el interior.
  await tab(page, 'caja');
  const hidden0 = !(await visible(page, 'Columnas (a lo largo'));
  await page.evaluate(() => window.__rugged.setParam('gfPlate', true));
  const shown = await visible(page, 'Columnas (a lo largo') && await visible(page, 'Filas (a lo ancho');
  await page.evaluate(() => { window.__rugged.setParam('gfCols', 3); window.__rugged.setParam('gfRows', 2); });
  await idle(page);
  const g = await page.evaluate(() => { const { P, result: { D } } = window.__rugged.state; return { L: P.innerL, W: P.innerW, cells: D.gfCells.length }; });
  check(hidden0 && shown && g.L === 126.5 && g.W === 84.5 && g.cells === 6 && !(await visible(page, 'Largo')),
    `Gridfinity 3 × 2: interior ${g.L} × ${g.W} mm con ${g.cells} celdas; el largo y el ancho los fija la rejilla`);
  for (let i = 0; i < 3; i++) await page.evaluate(() => window.__rugged.undo());
  await idle(page);
  check(!(await P(page, 'gfPlate')) && (await P(page, 'gfCols')) === 0, 'deshacer devuelve la caja sin Gridfinity');
  // Apilado Gridfinity: elegirlo enciende los pies; pies + apilable lo eligen solo.
  await page.evaluate(() => { window.__rugged.setParam('stackable', true); window.__rugged.setParam('stackRibs', 'gridfinity'); });
  const byMenu = { feet: await P(page, 'gfFeet'), cols: await visible(page, 'Columnas (a lo largo') };
  await page.evaluate(() => window.__rugged.setParam('stackRibs', 'lines'));
  const off = await P(page, 'gfFeet');
  await page.evaluate(() => window.__rugged.setParam('gfFeet', true));
  const auto = await P(page, 'stackRibs');
  await idle(page);
  const gs = await page.evaluate(() => { const D = window.__rugged.state.result.D; return { gf: D.gfStack, stack: D.stack, cells: D.gfFeetCells.length }; });
  check(byMenu.feet === true && byMenu.cols && off === false && auto === 'gridfinity' && gs.gf && !gs.stack && gs.cells > 0,
    `apilado Gridfinity: el menú enciende los pies y pies + apilable lo eligen solo (${gs.cells} celdas en la tapa)`);
  for (let i = 0; i < 4; i++) await page.evaluate(() => window.__rugged.undo());
  await idle(page);
  check(!(await P(page, 'stackable')) && !(await P(page, 'gfFeet')), 'deshacer devuelve la caja sin apilar');
}
const nTiles = await page.locator('#info .tile').count();
await page.locator('#info .tile[data-sec="inner"]').click();
check(nTiles >= 5 && await page.isVisible('#info [data-fold="inner"] .kv') && await page.getAttribute('#info .tile[data-sec="inner"]', 'aria-expanded') === 'true', `el resumen enseña de un vistazo ${nTiles} secciones de detalle y abre la elegida`);
await page.locator('#info .tile[data-sec="inner"]').click();
const w0 = await page.evaluate(() => document.querySelector('#params').offsetWidth);
await page.focus('#sizeInsp');
await page.keyboard.press('ArrowRight');
await page.keyboard.press('ArrowRight');
const w1 = await page.evaluate(() => document.querySelector('#params').offsetWidth);
await page.dblclick('#sizeInsp');
check(w1 === w0 + 32 && await page.evaluate(() => document.querySelector('#params').offsetWidth) === w0, `el ancho de los ajustes se cambia con el asa (${w0} → ${w1} px) y doble clic lo devuelve`);
check(await page.isVisible('#btnFull'), 'botón de pantalla completa');
await page.click('#btnInspector');
check(!(await page.isVisible('#params')) && await page.getAttribute('#btnInspector', 'aria-pressed') === 'false', 'el inspector se oculta para ver la caja a toda la ventana');
await page.click('#btnInspector');
check(await page.isVisible('#params'), 'y vuelve');
await page.click('#btnMore');
await page.locator('#moreMenu .seg button').nth(2).click();
const dk = await page.evaluate(() => ({ th: document.documentElement.dataset.theme, bg: getComputedStyle(document.body).backgroundColor }));
await page.locator('#moreMenu .seg button').nth(0).click();
check(dk.th === 'dark' && /\(28, 28, 30\)/.test(dk.bg) && await page.evaluate(() => !document.documentElement.dataset.theme), `apariencia elegida a mano (oscura: fondo ${dk.bg}) y de vuelta a automática`);
await page.keyboard.press('Escape');
await more('mBoxSave');
await page.locator('dialog.sheet input').fill('Caja de prueba');
await page.keyboard.press('Enter');
await noDialogs(page);
await page.click('#btnMore');
check(await page.locator('#moreMenu .menu-line:has-text("Caja de prueba")').count() === 1, '«Mis cajas» guarda la caja en el navegador y la lista');
await page.keyboard.press('Escape');
const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="30mm" height="20mm" viewBox="0 0 30 20"><rect width="30" height="20"/></svg>';
const n0 = await page.evaluate(() => window.__rugged.state.objects.length);
await page.evaluate((txt) => {
  const dt = new DataTransfer(); dt.items.add(new File([txt], 'pieza.svg', { type: 'image/svg+xml' }));
  for (const type of ['dragenter', 'dragover', 'drop']) window.dispatchEvent(new DragEvent(type, { dataTransfer: dt, bubbles: true, cancelable: true }));
}, svg);
await page.waitForFunction((n) => window.__rugged.state.objects.length === n + 1, n0);
check(await page.isHidden('#dropHint') && await page.locator('.toast button:has-text("Usar como logo")').count() === 1, 'soltar un SVG en la ventana lo añade al contenido y ofrece usarlo como logo');
await page.locator('.toast button:has-text("Usar como logo")').click();
check(await page.waitForFunction((n) => window.__rugged.state.objects.length === n && window.__rugged.state.svgName === 'pieza.svg', n0, { timeout: 3000 }).then(() => true, () => false), '«Usar como logo» lo pasa a la tapa');
await idle(page);

/* 5. Accesibilidad ------------------------------------------------- */
console.log('\nPara todo el mundo');
for (const t of ['caja', 'contenido', 'tapa', 'mecanica', 'impresion']) {
  await tab(page, t);
  const unnamed = await page.evaluate(() => [...document.querySelectorAll('button, select, input:not([type=file]), summary')].filter((e) => {
    if (e.closest('[hidden]')) return false;
    const name = e.getAttribute('aria-label') || e.getAttribute('title') || e.textContent.trim() || e.closest('label')?.textContent.trim();
    return !name;
  }).map((e) => e.outerHTML.slice(0, 80)));
  check(!unnamed.length, `pestaña ${t}: todos los controles tienen nombre${unnamed.length ? ' — ' + unnamed.join(' | ') : ''}`);
}
await tab(page, 'caja');
await page.keyboard.press('Tab');
const ring = await page.evaluate(() => { const e = document.activeElement; const s = getComputedStyle(e); return { tag: e.tagName, w: parseFloat(s.outlineWidth), style: s.outlineStyle }; });
check(ring.w >= 2 && ring.style !== 'none', `foco visible con teclado (${ring.tag}, anillo de ${ring.w} px)`);
check(await page.evaluate(() => document.querySelectorAll('input.switch[role=switch]').length >= 2 && !!document.querySelector('#status[role=status]')), 'interruptores con role="switch" y estado en vivo');
await page.click('label.tgl:has(#section)');
check(await page.isVisible('#sectionPos'), 'la posición del corte aparece solo con el corte activo');
await page.click('label.tgl:has(#section)');
check(!(await page.isVisible('#sectionPos')), 'y se oculta al quitarlo');
await ctx.close();

{
  // Móvil: dedo (objetivos de 44 px), sin desplazamiento horizontal.
  const { ctx: c2, page: p2 } = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const m = await p2.evaluate(() => ({
    over: document.scrollingElement.scrollWidth - innerWidth,
    btn: Math.min(...[...document.querySelectorAll('.actions button')].filter((x) => x.offsetParent).map((b) => b.getBoundingClientRect().height)),
    sel: Math.min(...[...document.querySelectorAll('.seg button')].map((b) => b.getBoundingClientRect().height)),
    coarse: matchMedia('(pointer: coarse)').matches,
  }));
  check(m.over <= 0, `móvil de 390 px: sin desplazamiento horizontal (${m.over} px)`);
  check(!m.coarse || (m.btn >= 44 && m.sel >= 36), `con el dedo: botones de ${Math.round(m.btn)} px y segmentos de ${Math.round(m.sel)} px`);
  await c2.close();
  const { ctx: c3, page: p3 } = await open({ reducedMotion: 'reduce' });
  const dur = await p3.evaluate(() => parseFloat(getComputedStyle(document.querySelector('input.switch'), '::after').transitionDuration));
  check(dur < 0.01, `«reducir movimiento»: transiciones de ${dur * 1000} ms`);
  await c3.close();
}

/* 7. Fugas --------------------------------------------------------- */
console.log('\nFugas de memoria y rendimiento de la interfaz');
{
  const { ctx: c4, page: p4 } = await open();
  const cycle = async (i) => {
    await p4.evaluate((k) => {
      const R = window.__rugged;
      R.setParam('innerL', 110 + (k % 5) * 12);
      R.setParam('lidMode', ['off', 'org', 'blank'][k % 3]);
      R.setParam('insertMode', ['off', 'blank', 'org'][k % 3]);
      R.setParam('orgLatch', k % 2 ? 'magnet' : 'snap');
      R.viewer.setMode(['assembled', 'exploded', 'print'][k % 3]);
      R.viewer.setOpen((k % 4) / 3);
      R.toast('prueba ' + k);
    }, i);
    await idle(p4);
  };
  const measure = () => p4.evaluate(async () => {
    for (const t of [...document.querySelectorAll('.toast')]) t._close(true);
    window.gc?.(); await new Promise((r) => setTimeout(r, 150)); window.gc?.();
    return { ...window.__rugged.stats(), heap: performance.memory ? performance.memory.usedJSHeapSize / 1048576 : 0 };
  });
  for (let i = 0; i < 6; i++) await cycle(i);           // calentamiento (cachés llenas)
  await cycle(0);                                       // se mide siempre en el MISMO estado
  const a = await measure();
  const t0 = Date.now();
  for (let i = 6; i < 30; i++) await cycle(i);
  const dt = (Date.now() - t0) / 24;
  await cycle(0);
  const b = await measure();
  check(b.geometries === a.geometries && b.textures === a.textures, `visor: ${a.geometries} → ${b.geometries} geometrías tras 24 reconstrucciones (mismo estado; texturas ${b.textures})`);
  check(b.nodes === a.nodes && b.dialogs === 0 && b.toasts === 0, `documento: ${a.nodes} → ${b.nodes} nodos, ${b.dialogs} diálogos, ${b.toasts} notificaciones`);
  check(b.undo <= 100, `historial acotado (${b.undo} pasos ≤ 100)`);
  check(!a.heap || b.heap - a.heap < 25, `memoria de JS: ${a.heap.toFixed(1)} → ${b.heap.toFixed(1)} MB (crece ${(b.heap - a.heap).toFixed(1)} MB < 25)`);
  console.log(`    (${Math.round(dt)} ms por cambio completo, con modelo afinado, en esta máquina)`);
  // La interfaz responde mientras se calcula: el clic no espera al motor.
  const lag = await p4.evaluate(async () => {
    window.__rugged.setParam('innerL', 171);
    const t = performance.now();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return performance.now() - t;
  });
  check(lag < 250, `la interfaz no se bloquea al cambiar un ajuste (2 fotogramas en ${Math.round(lag)} ms)`);
  await idle(p4);
  await c4.close();
}

/* 8. Idiomas ------------------------------------------------------- */
console.log('\nIdiomas');
{
  // Un navegador en inglés abre en inglés; con todo desplegado no queda español
  // (salvo el registro técnico, que es para depurar).
  const { ctx: c5, page: p5 } = await open({ locale: 'en-US' });
  await p5.evaluate(() => {
    const R = window.__rugged;
    for (const [k, v] of Object.entries({ insertMode: 'org', lidMode: 'pockets', orgBCover: 'cell', orgLatch: 'magnet', sealMode: 'cord', pinMode: 'filament', eco: true })) R.setParam(k, v);
  });
  await idle(p5);
  const scan = () => p5.evaluate(() => {
    const out = [];
    window.__rugged.ui.expert = true;
    for (const tb of document.querySelectorAll('#params [data-tab]')) { tb.click(); out.push(document.querySelector('#params').innerText); }
    document.querySelectorAll('#info details').forEach((d) => { d.open = true; });
    const info = document.querySelector('#info').cloneNode(true);
    info.querySelectorAll('[data-fold="log"]').forEach((n) => n.remove());
    out.push(info.innerText, document.querySelector('header').innerText, document.querySelector('.toolbar').innerText);
    document.querySelectorAll('[title],[aria-label]').forEach((n) => out.push(n.title || '', n.getAttribute('aria-label') || ''));
    document.querySelectorAll('option').forEach((o) => out.push(o.textContent));
    return { lang: document.documentElement.lang, text: out.join('\n') };
  });
  const en = await scan();
  const left = [...new Set(en.text.split('\n').filter((l) => /[áéíóúñ¿¡]|\b(de|del|la|las|el|los|con|para|una?|tapa|caja)\b/i.test(l) && !/Español/.test(l)))];
  check(en.lang === 'en' && !left.length, `navegador en inglés: interfaz en inglés${left.length ? ' — quedan: ' + left.slice(0, 4).join(' | ') : ''}`);
  // Cambio desde el selector: inmediato, sin recalcular, y se recuerda.
  const before = await p5.evaluate(() => window.__rugged.state.result);
  await p5.click('#btnMore');
  await p5.selectOption('#lang', 'es');
  await p5.keyboard.press('Escape');
  const es = await scan();
  const same = await p5.evaluate(() => window.__rugged.state.result).then((r) => JSON.stringify(r?.D?.inner) === JSON.stringify(before?.D?.inner));
  const leftEn = [...new Set(es.text.split('\n').filter((l) => /\b(the|with|lid|box|settings?|width|hinges?|latch(es)?)\b/i.test(l) && !/English|Rugged Box|Gridfinity/.test(l)))];
  check(es.lang === 'es' && !leftEn.length, `al elegir español todo cambia${leftEn.length ? ' — quedan: ' + leftEn.slice(0, 4).join(' | ') : ''}`);
  check(await p5.evaluate(() => localStorage.getItem('ruggedbox.lang')) === 'es' && same && !(await p5.isVisible('#busy')), 'el idioma elegido se recuerda y no se recalcula la caja');
  await c5.close();
}

check(!problems.length, `sin errores de consola ni diálogos del navegador${problems.length ? ' — ' + [...new Set(problems)].slice(0, 4).join(' | ') : ''}`);
await browser.close();
console.log(fails ? `\n${fails} FALLOS` : '\nTodo correcto');
process.exit(fails ? 1 : 0);
