/**
 * main.js — Interfaz: pestañas de parámetros, contenido a medida (varios
 * objetos con acomodo automático), comunicación con el motor, panel de
 * resultados y exportación.
 */
import { DEFAULTS, SCHEMA, TABS, BED_PRESETS, VERSION, migrate, contentModes, ecoParams, gfGridSize, gfGridOn } from './engine/params.js';
import { EngineClient } from './engineClient.js';
import { Viewer, partGroup } from './viewer.js';
import { BASE_COLORS, PALETTE, parseColors, serializeColors, colorOf, paletteKey, normHex } from './colors.js';
import { hasFig, figSVG, HELP_ALIAS } from './help.js';
import { parseSVG, placeSVG } from './svg.js';
import { transformVerts, hull2D, fitAngle, tiltChoose, arrangePlates, rotatedExtent } from './bedfit.js';
import { stlBinary, mergeMeshes, zipStore, download } from './export.js';
import { parseContentSVG, maxCornerCut } from './content.js';
import { pack } from './packer.js';
import { optimize, fitsFlat } from './optimizer.js';
import { derive } from './engine/params.js';
import { CAL_KEYS, calibPlan, applyResults } from './engine/calib.js';
import { loadProfiles, saveProfiles, activeProfile, addProfile, removeProfile, setManual, setFromTest, resetProfile } from './calibProfile.js';
import { t, tm, isMsg, has, lang, langs, setLang, detectLang, onLang, fmtN, mm, dims, tabText, groupText, itemText, optionText, unitText } from './i18n/index.js';

/* ------------------------------------------------------------------ */
/*  Estado                                                            */
/* ------------------------------------------------------------------ */
const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || '');
const STORE = 'ruggedbox.params.v1';
const STORE_SVG = 'ruggedbox.svg.v1';
const STORE_OBJ = 'ruggedbox.content.v1';      // v4: un solo objeto (se migra)
const STORE_OBJS = 'ruggedbox.objects.v1';     // v6: lista de objetos
const STORE_UI = 'ruggedbox.ui.v1';

// Idioma: el elegido, el de la dirección (?lang=) o el del navegador.
setLang(detectLang(), { persist: false });

const safeGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const safeSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } };
const safeDel = (k) => { try { localStorage.removeItem(k); } catch { /* idem */ } };

function loadParams() {
  let saved = {};
  try {
    if (location.hash.length > 1) saved = JSON.parse(decodeURIComponent(location.hash.slice(1)));
    else saved = JSON.parse(safeGet(STORE) || '{}');
  } catch { saved = {}; }
  saved = migrate(saved);
  const P = { ...DEFAULTS };
  for (const k of Object.keys(DEFAULTS)) if (k in saved) P[k] = saved[k];
  // Columnas y filas Gridfinity mandan sobre el largo y el ancho guardados.
  const g = gfGridSize(ecoParams(P));
  if (g?.L != null) P.innerL = g.L;
  if (g?.W != null) P.innerW = g.W;
  return P;
}

// Preferencias de la interfaz: pestaña, ajustes avanzados, grupos abiertos,
// suelo visible y piezas ocultas en el visor.
const UI0 = { tab: 'caja', expert: false, open: {}, more: {}, grid: true, hidden: [], theme: 'auto', inspector: true, cardMin: false };
const ui = (() => { try { return { ...UI0, ...JSON.parse(safeGet(STORE_UI) || '{}') }; } catch { return { ...UI0 }; } })();
if (!Array.isArray(ui.hidden)) ui.hidden = [];
if (!ui.more || typeof ui.more !== 'object') ui.more = {};
const saveUi = () => safeSet(STORE_UI, JSON.stringify(ui));

const state = {
  P: loadParams(),
  calib: null,              // perfiles de calibración de holguras
  calibView: false,         // el visor muestra el test de holguras
  calibResult: null, calibMsg: null,
  svgRaw: null, svgName: '', svgText: '',
  objects: [],              // [{ name, text, raw, qty }]
  packed: null,             // resultado del acomodo
  result: null, layout: null,
};

// Objetos guardados (y migración del contorno único de la v4).
try {
  const list = JSON.parse(safeGet(STORE_OBJS) || 'null');
  if (Array.isArray(list)) state.objects = list.map((o) => ({ ...o, raw: parseContentSVG(o.text) }));
  else {
    const one = JSON.parse(safeGet(STORE_OBJ) || 'null');
    if (one) state.objects = [{ name: one.name, text: one.text, qty: 1, raw: parseContentSVG(one.text) }];
  }
} catch { state.objects = []; }
try {
  const s = safeGet(STORE_SVG);
  if (s) { const o = JSON.parse(s); state.svgText = o.text; state.svgName = o.name; state.svgRaw = parseSVG(o.text); }
} catch { /* SVG guardado inválido: se ignora */ }

// Perfil de calibración: sus valores mandan sobre los de la caja (son de la
// impresora). Al primer arranque se crea con lo que hubiera guardado.
state.calib = loadProfiles(state.P, t('cal.defaultProfile'));
function applyProfile() {
  const v = activeProfile(state.calib).values;
  for (const k of CAL_KEYS) state.P[k] = v[k];
}
applyProfile();

const saveObjects = () => safeSet(STORE_OBJS, JSON.stringify(state.objects.map(({ name, text, qty }) => ({ name, text, qty }))));

const engine = new EngineClient();
const viewer = new Viewer(document.getElementById('viewport'));
viewer.setGrid(ui.grid !== false);
/** Color de una pieza (por su id del motor) y de todos los grupos. */
const partHex = (id) => colorOf(state.P.partColors, id);
const colorMap = () => Object.fromEntries(Object.keys(BASE_COLORS).map((g) => [g, colorOf(state.P.partColors, g)]));
viewer.setColors(colorMap());
viewer.hidden = new Set(ui.hidden);
// La tarjeta de resultado flota sobre el visor, a la derecha (en pantallas
// anchas): el centro de la vista se corre para que la caja no quede debajo,
// y su asa de anchura la acompaña en altura.
{
  const card = document.getElementById('info');
  const sync = () => {
    const floating = getComputedStyle(card).position === 'absolute' && card.children.length;
    viewer.setInset(floating && !card.classList.contains('min') ? card.offsetWidth + 12 : 0);
    document.querySelector('.layout').style.setProperty('--card-h', `${card.offsetHeight}px`);
    document.getElementById('sizeCard').hidden = !floating;
  };
  new ResizeObserver(sync).observe(card);
  new MutationObserver(sync).observe(card, { attributes: true, attributeFilter: ['class'] });
}
// Apariencia: la del sistema salvo que el usuario elija clara u oscura
// (`data-theme` cambia `color-scheme`; los colores van con light-dark()).
const mq = matchMedia('(prefers-color-scheme: dark)');
const THEMES = ['auto', 'light', 'dark'];
function applyTheme() {
  const th = THEMES.includes(ui.theme) ? ui.theme : 'auto';
  if (th === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = th;
  viewer.setTheme(th === 'dark' || (th === 'auto' && mq.matches));
}
applyTheme();
mq.addEventListener?.('change', applyTheme);

/* ------------------------------------------------------------------ */
/*  Utilidades DOM                                                    */
/* ------------------------------------------------------------------ */
const $ = (s, r = document) => r.querySelector(s);
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== null && v !== false) e.setAttribute(k, v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(k));
  return e;
};

/* ------------------------------------------------------------------ */
/*  Respuesta sin interrumpir: notificaciones breves y hojas propias  */
/*  (guía de interfaz: nunca alert / confirm / prompt del navegador)  */
/* ------------------------------------------------------------------ */

/**
 * Notificación breve sobre el visor; se va sola. Con `action` ofrece un
 * botón (p. ej. "Deshacer"). Como mucho tres a la vez.
 */
function toast(text, { action, onAction, kind = 'info', ms } = {}) {
  const box = $('#toasts');
  while (box.children.length >= 3) box.firstChild._close(true);
  const node = el('div', { class: 'toast ' + kind, role: kind === 'err' ? 'alert' : 'status' }, el('span', { class: 'msg' }, text));
  let timer = 0;
  node._close = (now) => {
    clearTimeout(timer);
    if (now) { node.remove(); return; }
    node.classList.add('out');
    timer = setTimeout(() => node.remove(), 200);
  };
  if (action) node.append(el('button', { class: 'sm plain', onclick: () => { node._close(true); onAction?.(); } }, action));
  box.append(node);
  timer = setTimeout(() => node._close(), ms ?? (action ? 7000 : kind === 'err' ? 6000 : 3500));
  return node;
}

/**
 * Hoja de confirmación o de texto (diálogo propio, accesible con teclado:
 * Esc cancela, Intro acepta). Devuelve una promesa: `true`/`false`, o el
 * texto escrito (null si se cancela) cuando lleva `input`.
 * Solo para lo que NO se puede deshacer; lo demás se hace y se ofrece
 * "Deshacer".
 */
function sheet({ title, message, confirm = t('ui.ok'), cancel = t('ui.cancel'), destructive = false, input = null }) {
  return new Promise((resolve) => {
    const field = input !== null ? el('input', { type: 'text', value: input, 'aria-label': title }) : null;
    const bCancel = el('button', { type: 'button', value: 'cancel' }, cancel);
    const bOk = el('button', { type: 'submit', value: 'ok', class: destructive ? 'danger' : 'primary' }, confirm);
    const form = el('form', { method: 'dialog' }, el('h3', {}, title), message ? el('p', {}, message) : null, field,
      el('div', { class: 'btns' }, bCancel, bOk));
    const dlg = el('dialog', { class: 'sheet' }, form);
    bCancel.addEventListener('click', () => dlg.close('cancel'));
    dlg.addEventListener('close', () => {
      const ok = dlg.returnValue === 'ok';
      dlg.remove();
      resolve(field ? (ok && field.value.trim() ? field.value.trim() : null) : ok);
    });
    document.body.append(dlg);
    dlg.showModal();
    // Lo seguro por defecto: en una acción destructiva el foco va a "Cancelar".
    if (field) { field.focus(); field.select(); } else (destructive ? bCancel : bOk).focus();
  });
}

/* ------------------------------------------------------------------ */
/*  Deshacer / rehacer                                                */
/* ------------------------------------------------------------------ */
/*
 * Historial de los parámetros de la caja (no de la calibración, que es de
 * la impresora y tiene su propio perfil). Cada entrada es el JSON completo
 * de los parámetros (~3 kB); se guardan como mucho 100. Los cambios
 * seguidos del mismo control (arrastrar un deslizador) cuentan como uno.
 */
const hist = { undo: [], redo: [], key: null, t: 0 };
const HIST_MAX = 100;
function snapshot() {
  const o = { ...state.P };
  for (const k of CAL_KEYS) delete o[k];
  return JSON.stringify(o);
}
/** Llamar ANTES de cambiar `state.P`. */
function remember(key = null) {
  const now = performance.now();
  if (key && key === hist.key && now - hist.t < 1200) { hist.t = now; return; }
  const s = snapshot();
  // Cada paso guarda qué ajuste cambió: «Deshacer Largo».
  if (hist.undo[hist.undo.length - 1]?.s !== s) hist.undo.push({ s, k: key });
  if (hist.undo.length > HIST_MAX) hist.undo.shift();
  hist.redo.length = 0;
  hist.key = key; hist.t = now;
  updateHist();
}
function restore(s) {
  const o = JSON.parse(s);
  const P = { ...DEFAULTS };
  for (const k of Object.keys(DEFAULTS)) if (k in o) P[k] = o[k];
  state.P = P;
  applyProfile();
  hist.key = null;
  buildParams();
  runPack(true);
  schedule();
  persistSoon();
  updateHist();
}
function undo() {
  if (!hist.undo.length) return;
  const e = hist.undo.pop();
  hist.redo.push({ s: snapshot(), k: e.k });
  restore(e.s);
}
function redo() {
  if (!hist.redo.length) return;
  const e = hist.redo.pop();
  hist.undo.push({ s: snapshot(), k: e.k });
  restore(e.s);
}
/** Nombre visible de un ajuste del esquema (para «Deshacer Largo»). */
function keyLabel(k) {
  for (const g of SCHEMA) for (const it of g.items) if (it.k === k) return itemText(g, it);
  return null;
}
function updateHist() {
  const u = $('#btnUndo'), r = $('#btnRedo');
  u.disabled = !hist.undo.length;
  r.disabled = !hist.redo.length;
  const name = (e) => (e?.k ? keyLabel(e.k) : null);
  const nu = name(hist.undo[hist.undo.length - 1]), nr = name(hist.redo[hist.redo.length - 1]);
  u.title = nu ? t('ui.undoNamed', { name: nu }) : t(IS_MAC ? 'ui.undoKeyMac' : 'ui.undoKey');
  r.title = nr ? t('ui.redoNamed', { name: nr }) : t(IS_MAC ? 'ui.redoKeyMac' : 'ui.redoKey');
}

/* ------------------------------------------------------------------ */
/*  Panel de ajustes: pestañas + grupos + ajustes avanzados           */
/* ------------------------------------------------------------------ */
const controls = {};

/** Pinta el tramo recorrido de un deslizador (variable CSS --p). */
function paintRange(r) {
  const min = Number(r.min || 0), max = Number(r.max || 100);
  r.style.setProperty('--p', `${max > min ? Math.min(100, Math.max(0, ((Number(r.value) - min) / (max - min)) * 100)) : 0}%`);
}
document.addEventListener('input', (e) => { if (e.target.type === 'range') paintRange(e.target); });

/** ¿Se muestra este ajuste (o grupo) con los parámetros actuales? */
const applies = (x) => !x.when || x.when(state.P);
/** Avanzados: a la vista con «Más ajustes» de su sección (o con todos abiertos). */
const advOpen = (g) => ui.expert || ui.more[g.id] === true;
const visibleItems = (g) => g.items.filter((it) => applies(it) && (advOpen(g) || !it.adv));
/** Huella de lo visible en la pestaña actual: si cambia, se repinta el panel. */
const visSig = () => (query ? 'q' : '') + SCHEMA.filter((g) => (query || g.tab === ui.tab) && applies(g)).map((g) => g.group + ':' + g.items.filter(applies).map((it) => it.k).join(',')).join('|');

/* Iconos de las pestañas del inspector (trazo de 1,6 como los de la barra). */
const TAB_ICONS = {
  caja: '<path d="M3 7.5 10 4l7 3.5v6L10 17l-7-3.5z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M3 7.5 10 11l7-3.5M10 11v6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
  contenido: '<rect x="2.5" y="3.5" width="15" height="13" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="5" y="6" width="4.5" height="8" rx="1" fill="currentColor" opacity=".5"/><circle cx="13.3" cy="8.2" r="2.1" fill="currentColor" opacity=".5"/>',
  tapa: '<rect x="2.5" y="9" width="15" height="7.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M2.5 6.5h15" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M8 3.5h4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  mecanica: '<circle cx="10" cy="10" r="2.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10 2.5v2.6M10 14.9v2.6M2.5 10h2.6M14.9 10h2.6M4.7 4.7l1.8 1.8M13.5 13.5l1.8 1.8M4.7 15.3l1.8-1.8M13.5 6.5l1.8-1.8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  // Impresión: el icono es la impresora elegida (ver printerIcon).
  impresion: null,
};
/* Icono de la pestaña «Impresión»: se compone con los rasgos de la impresora elegida.
 * frame: closed (cerramiento, cristal tintado) | open (marco a la vista) | gantry (cama móvil,
 * pórtico en U) | arm (cama móvil con una sola columna, brazo en voladizo).
 * heads: 1 | 2 (doble boquilla) | 'tc' (cambiador de herramientas: cabezales aparcados arriba).
 * ams: unidad multicolor encima. Lo que no está aquí sale de `kind` (BED_PRESETS). */
const PRINTER_LOOK = {
  ad5m: { frame: 'open' }, a1mini: { frame: 'arm' }, a1: { frame: 'gantry' },
  x1: { frame: 'closed', ams: true }, h2d: { frame: 'closed', ams: true, heads: 2 }, h2s: { frame: 'closed', ams: true },
  mini: { frame: 'arm' }, mk4: { frame: 'gantry' }, coreone: { frame: 'closed' }, prusaxl: { frame: 'open', heads: 'tc' },
  ender3: { frame: 'gantry' }, k1: { frame: 'closed' }, k1max: { frame: 'closed' }, k2plus: { frame: 'closed', ams: true },
  neptune4: { frame: 'gantry' }, centauri: { frame: 'closed' }, kobra3: { frame: 'gantry' }, kobras1: { frame: 'closed', ams: true },
  q1pro: { frame: 'closed' }, plus4: { frame: 'closed' }, sv08: { frame: 'open' }, voron350: { frame: 'closed' },
};
const ST = 'fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round"';
/** Boquilla colgando de un eje a la altura y, centrada en x. */
const nozzle = (x, y) => `<path d="M${x - 1.2} ${y}v2.4l1.2 1.4 1.2-1.4V${y}" ${ST} stroke-width="1.4"/>`;
/** Ancho de la cama en el icono, de lo/hi según el ancho real (180 → 360 mm). */
const bedW = (b, lo, hi) => +(lo + (hi - lo) * Math.min(1, Math.max(0, ((b?.x ?? 220) - 180) / 180))).toFixed(1);
function printerIcon(id) {
  const b = BED_PRESETS[id], k = b?.kind || 'custom';
  const L = PRINTER_LOOK[id] || { frame: k === 'corexy' ? 'closed' : k === 'bedslinger' ? 'gantry' : null };
  if (!L.frame) // Personalizada: una boquilla depositando una línea.
    return `<path d="M6.5 3h7v3.8l-2.3 2.7H8.8L6.5 6.8z" ${ST} stroke-width="1.6"/><path d="M10 9.5v3.5M3.5 15.5h13" ${ST} stroke-width="1.6"/>`;
  if (L.frame === 'gantry' || L.frame === 'arm') {
    const g = L.frame === 'arm'
      ? `<path d="M4.5 16V3.5M4.5 8H14" ${ST} stroke-width="1.6"/>` + nozzle(11.5, 8)  // una columna y brazo
      : `<path d="M5 16V3.5h10V16M5 8h10" ${ST} stroke-width="1.6"/>` + nozzle(10, 8); // pórtico en U
    // La cama sobresale por delante y por detrás (es la que se mueve).
    const w = bedW(b, 12.5, 16.4);
    return g + `<path d="M${10 - w / 2} 14.5h${w}" ${ST} stroke-width="1.9"/><path d="M3.5 17.5h13" ${ST} stroke-width="1.4"/>`;
  }
  // CoreXY: marco, pórtico arriba y la cama dentro, que solo baja.
  const top = L.ams ? 6 : 2.5, gy = top + 4.3;
  const h = 17.5 - top;
  // Cerrada: esquinas redondas y cristal tintado. Abierta: perfiles rectos con escuadras y patas.
  let s = L.frame === 'closed'
    ? `<rect x="3" y="${top}" width="14" height="${h}" rx="1.8" fill="currentColor" fill-opacity=".16" stroke="currentColor" stroke-width="1.6"/>`
    : `<rect x="3" y="${top}" width="14" height="${h - 1}" rx=".4" ${ST} stroke-width="1.6"/><path d="M3 ${top + 2.6}l2.6-2.6M17 ${top + 2.6}l-2.6-2.6M3.8 ${top + h - 1}v1.3M16.2 ${top + h - 1}v1.3" ${ST} stroke-width="1.3"/>`;
  if (L.ams) s += `<rect x="4.5" y="1.5" width="11" height="3.2" rx="1" ${ST} stroke-width="1.4"/><circle cx="7.6" cy="3.1" r=".7" fill="currentColor"/><circle cx="10" cy="3.1" r=".7" fill="currentColor"/><circle cx="12.4" cy="3.1" r=".7" fill="currentColor"/>`;
  s += `<path d="M3 ${gy}h14" ${ST} stroke-width="1.6"/>`;
  if (L.heads === 2) s += nozzle(7.6, gy) + nozzle(12.4, gy);
  else s += nozzle(10, gy);
  if (L.heads === 'tc') s += [5.6, 8.6, 11.4, 14.4].filter((x) => Math.abs(x - 10) > 1).map((x) => `<rect x="${x - 0.9}" y="${top + 1.1}" width="1.8" height="1.6" rx=".4" fill="currentColor"/>`).join('');
  const w = bedW(b, 7, 11);
  return s + `<path d="M${10 - w / 2} 14.2h${w}" ${ST} stroke-width="1.8"/>`;
}
const printerName = () => { const b = BED_PRESETS[state.P.bedPreset]; return b && state.P.bedPreset !== 'custom' ? b.name : t('s.printer.bedPreset.o.custom', null, b?.name); };
const tabIcon = (id) => TAB_ICONS[id] ?? printerIcon(state.P.bedPreset);
const svgIcon = (inner, cls = 'ico') => { const s = el('span', { class: cls, 'aria-hidden': 'true' }); s.innerHTML = `<svg viewBox="0 0 20 20">${inner}</svg>`; return s; };

/** ¿Este ajuste está cambiado respecto al valor inicial? (la calibración es del perfil). */
const isChanged = (k) => !CAL_KEYS.includes(k) && k in DEFAULTS && state.P[k] !== DEFAULTS[k];
/** Pestañas con algún ajuste cambiado (punto en la pestaña). */
const changedTabs = () => new Set(SCHEMA.filter((g) => g.items.some((it) => isChanged(it.k))).map((g) => g.tab));

/** Búsqueda de ajustes: sin acentos ni mayúsculas, en el idioma actual y en español. */
let query = '';
const fold1 = (x) => String(x ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function matches(g, it, q) {
  const hay = [itemText(g, it), itemText(g, it, 'hint'), it.label, it.hint, groupText(g), g.group,
    ...(it.options || []).flatMap(([v, txt]) => [txt, optionText(g, it, v, txt)])];
  return q.split(/\s+/).filter(Boolean).every((w) => hay.some((h) => fold1(h).includes(w)));
}

/** Cabecera fija del inspector: buscador + pestañas (se crea una vez). */
function inspectorHead(root) {
  let head = $('.insp-head', root);
  if (head) return head;
  helpLayer = root.appendChild(el('div', { class: 'help-layer' }));
  const search = el('input', { type: 'search', id: 'search', class: 'search', autocomplete: 'off', spellcheck: 'false' });
  search.addEventListener('input', () => { query = fold1(search.value.trim()); buildParams(); });
  search.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && search.value) { search.value = ''; query = ''; buildParams(); e.stopPropagation(); }
    if (e.key === 'Enter') $('#params .insp-body input:not([type=search]), #params .insp-body select')?.focus();
  });
  head = el('div', { class: 'insp-head' },
    el('label', { class: 'searchbox' }, svgIcon('<circle cx="8.5" cy="8.5" r="5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="m12.3 12.3 4.2 4.2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>'), search),
    el('div', { class: 'tabs', role: 'tablist' }));
  root.append(head, el('div', { class: 'insp-body scroll-edge' }));
  return head;
}

function buildParams() {
  const root = $('#params');
  const head = inspectorHead(root);
  const body = $('.insp-body', root);
  const scroll = body.scrollTop;
  for (const k of Object.keys(controls)) delete controls[k];
  helpLayer.replaceChildren();
  body.replaceChildren();
  const search = $('#search', head);
  search.placeholder = t('ui.search');
  search.setAttribute('aria-label', t('ui.searchTitle'));
  // Pestañas (el flujo de trabajo, de izquierda a derecha): icono + nombre y
  // un punto si dentro hay ajustes cambiados.
  const dirty = changedTabs();
  const tabs = $('.tabs', head);
  tabs.setAttribute('aria-label', t('ui.sections'));
  tabs.replaceChildren(...TABS.map((tb) => {
    const id = tb[0], on = !query && ui.tab === id;
    const title = id === 'impresion' ? `${tabText(tb, 'sub')} · ${printerName()}` : tabText(tb, 'sub');
    return el('button', { class: on ? 'on' : '', role: 'tab', title, 'aria-selected': String(on), 'data-tab': id,
      onclick: () => { ui.tab = id; saveUi(); if (query) { query = ''; search.value = ''; } buildParams(); $(`#params [data-tab="${id}"]`)?.focus(); } },
    svgIcon(tabIcon(id)), el('span', { class: 'tlbl' }, tabText(tb)), dirty.has(id) ? el('span', { class: 'tdot', title: t('ui.tabChanged') }) : null);
  }));

  if (query) {
    // Resultados de todas las pestañas, avanzados incluidos (solo lo que aplica).
    let n = 0;
    for (const g of SCHEMA.filter(applies)) {
      const items = g.items.filter((it) => applies(it) && matches(g, it, query));
      const whole = fold1(groupText(g)).includes(query) || fold1(g.group).includes(query);
      if (!items.length && !whole) continue;
      const card = el('div', { class: 'group-body' });
      if (whole) appendSpecial(card, g);
      for (const it of items) card.append(control(g, it));
      if (!card.children.length) continue;
      n += items.length || 1;
      const tb = TABS.find(([id]) => id === g.tab);
      body.append(el('section', { class: 'group found' }, el('h2', { class: 'ghead' }, groupText(g), el('span', { class: 'gtab' }, tabText(tb))), card));
    }
    // Lo que coincide pero no aplica con lo elegido ahora: se dice dónde aparecería.
    const off = [...new Set(SCHEMA.filter((g) => g.items.some((it) => matches(g, it, query) && !(applies(g) && applies(it)))).map(groupText))];
    if (off.length) body.append(el('div', { class: 'empty' }, el('b', {}, t('ui.searchOff', { n: off.length })), t('ui.searchOffWhere', { list: off.join(', ') })));
    if (!n && !off.length) body.append(el('div', { class: 'empty' }, el('b', {}, t('ui.noResults', { q: search.value.trim() })), t('ui.noResultsHint')));
  } else {
    body.append(el('p', { class: 'tabsub' }, tabText(TABS.find(([id]) => id === ui.tab) || TABS[0], 'sub')));
    for (const g of SCHEMA.filter((x) => x.tab === ui.tab && applies(x))) {
      const card = el('div', { class: 'group-body' });
      appendSpecial(card, g);
      const items = visibleItems(g);
      for (const it of items) card.append(control(g, it));
      // «Más ajustes» de esta sección: dice cuántos hay y se recuerda abierto.
      const adv = g.items.filter((it) => applies(it) && it.adv).length;
      if (adv && !ui.expert) {
        const open = ui.more[g.id] === true;
        card.append(el('button', { class: 'morebtn', 'aria-expanded': String(open), onclick: () => {
          ui.more[g.id] = !open; saveUi(); buildParams(); $(`#params [data-more="${g.id}"]`)?.focus();
        }, 'data-more': g.id }, open ? t('ui.lessSettings') : t('ui.moreSettings', { n: adv })));
      }
      if (!card.children.length) continue;
      const key = g.id;
      const open = ui.open[key] !== false;
      const det = el('details', { class: 'group', ...(open ? { open: '' } : {}) }, el('summary', {}, groupText(g)), card);
      det.addEventListener('toggle', () => { ui.open[key] = det.open; saveUi(); });
      body.append(det);
    }
  }
  body.scrollTop = scroll;
  lastVis = visSig();
}
/** Controles propios de algunas secciones (objetos, logo, Gridfinity, calibración). */
function appendSpecial(card, g) {
  if (g.content) card.append(contentControl());
  if (g.svg) card.append(svgControl());
  // Con columnas y filas elegidas el interior ya va en celdas enteras.
  if (g.gridfinity && !(gfGridOn(state.P) && state.P.gfCols > 0 && state.P.gfRows > 0)) card.append(gridfinitySnap());
  if (g.calib) card.append(calibControl());
}
/** Marca de «cambiado» de cada ajuste a la vista y punto de las pestañas (sin repintar). */
function refreshChanged() {
  for (const [k, c] of Object.entries(controls)) c.row?.classList.toggle('changed', isChanged(k));
  const dirty = changedTabs();
  for (const b of document.querySelectorAll('#params .tabs [data-tab]')) {
    const has = dirty.has(b.dataset.tab), dot = $('.tdot', b);
    if (has && !dot) b.append(el('span', { class: 'tdot', title: t('ui.tabChanged') }));
    else if (!has && dot) dot.remove();
  }
}
/** Icono y nombre de la impresora en su pestaña (sin repintar el panel). */
function refreshPrinterTab() {
  const b = $('#params .tabs [data-tab="impresion"]');
  if (!b) return;
  const tb = TABS.find(([id]) => id === 'impresion');
  b.title = `${tabText(tb, 'sub')} · ${printerName()}`;
  b.querySelector('.ico').innerHTML = `<svg viewBox="0 0 20 20">${tabIcon('impresion')}</svg>`;
}
let lastVis = '';
let helpLayer = null;

/**
 * Ayuda ampliada (issue #4): botón «?» junto a la etiqueta que abre una ficha
 * con un esquema animado y una explicación más larga. Solo en los ajustes
 * que la tienen (ilustración en help.js y texto `help.<clave>`).
 */
function helpButton(it, label) {
  const hk = HELP_ALIAS[it.k] ?? it.k;
  if (!hasFig(hk) || !has(`help.${hk}`)) return null;
  const id = `help-${it.k}`;
  const btn = el('button', { type: 'button', class: 'help', popovertarget: id, 'aria-haspopup': 'dialog', 'aria-expanded': 'false',
    'aria-label': t('help.about', { name: label }), title: t('help.about', { name: label }) }, '?');
  // Se nombra con su título (no con aria-label: repetiría el del control).
  const pop = el('div', { id, class: 'menu help-pop material', popover: '', role: 'dialog', 'aria-labelledby': `${id}-t` });
  helpLayer.append(pop);
  menuFor(btn, pop, () => {
    pop.innerHTML = figSVG(hk);
    pop.append(el('h4', { id: `${id}-t` }, label), ...[].concat(t(`help.${hk}`)).map((x) => el('p', {}, x)));
  });
  return btn;
}

function control(g, it) {
  const v = state.P[it.k];
  const label = itemText(g, it), hintTxt = itemText(g, it, 'hint');
  const hint = hintTxt ? el('div', { class: 'hint' }, hintTxt) : null;
  const help = helpButton(it, label);
  // Restablecer este ajuste (solo se ve si está cambiado): como el candado de los slicers.
  const reset = CAL_KEYS.includes(it.k) ? null : el('button', { type: 'button', class: 'reset', title: t('ui.resetOne', { name: label }), 'aria-label': t('ui.resetOne', { name: label }),
    onclick: (e) => {
      e.preventDefault();
      const d = DEFAULTS[it.k];
      controls[it.k]?.set(d);
      setParam(it.k, d);
      controls[it.k]?.el?.focus({ preventScroll: true });
    } });
  if (reset) reset.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4.5 8.5a6 6 0 1 1 1.3 5.6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M4 4.5v4h4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const mark = (row) => { row.dataset.k = it.k; row.classList.toggle('changed', isChanged(it.k)); controls[it.k].row = row; return row; };
  if (it.type === 'range') {
    const range = el('input', { type: 'range', min: it.min, max: it.max, step: it.step, value: v, 'aria-label': label });
    const num = el('input', { type: 'number', min: it.min, max: it.max, step: it.step, value: v, inputmode: 'decimal', 'aria-label': `${label}${it.unit ? ` (${unitText(it.unit)})` : ''}` });
    paintRange(range);
    const sync = (val, src) => {
      const x = Math.min(it.max * 4, Math.max(it.min, Number(val)));
      if (!Number.isFinite(x)) return;
      if (src !== range) { range.value = x; paintRange(range); }
      if (src !== num) num.value = x;
      setParam(it.k, x);
    };
    range.addEventListener('input', () => sync(range.value, range));
    // El campo numérico se aplica mientras se escribe (antes solo al salir
    // del campo, y parecía que el cambio no se aplicaba). Valores a medio
    // escribir o fuera de rango se ignoran hasta confirmar con Intro/salir.
    num.addEventListener('input', () => {
      const x = Number(num.value);
      if (num.value === '' || !Number.isFinite(x) || x < it.min || x > it.max * 4) return;
      range.value = x; paintRange(range);
      if (state.P[it.k] !== x) setParam(it.k, x);
    });
    num.addEventListener('change', () => sync(num.value, num));
    // Flechas: un paso; con Mayús × 10 y con Alt ÷ 10 (como en los programas de CAD).
    num.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      const st = Number(it.step) * (e.shiftKey ? 10 : e.altKey ? 0.1 : 1) * (e.key === 'ArrowUp' ? 1 : -1);
      const dec = Math.max(0, -Math.floor(Math.log10(Math.abs(st) || 1) - 1e-9));
      sync(Math.min(it.max, Math.max(it.min, Number((Number(num.value) + st).toFixed(Math.min(4, dec))))), null);
    });
    controls[it.k] = { el: range, set: (x) => { range.value = x; num.value = x; paintRange(range); } };
    return mark(el('div', { class: 'field' },
      el('div', { class: 'lbl' }, label, help, it.cal ? calTag(it.k) : null, reset),
      el('span', { class: 'num' }, num, it.unit ? el('span', { class: 'unit', 'aria-hidden': 'true' }, unitText(it.unit)) : null), range, hint));
  }
  if (it.type === 'select') {
    const sel = el('select', { 'aria-label': label }, it.options.map(([val, txt]) => el('option', { value: val, ...(String(val) === String(v) ? { selected: '' } : {}) }, optionText(g, it, val, txt))));
    sel.addEventListener('change', () => setParam(it.k, sel.value));
    controls[it.k] = { el: sel, set: (x) => { sel.value = x; } };
    return mark(el('div', { class: 'field sel' }, el('div', { class: 'lbl' }, label, help, reset), sel, hint));
  }
  const cb = el('input', { type: 'checkbox', class: 'switch', role: 'switch', 'aria-label': label, ...(v ? { checked: '' } : {}) });
  cb.addEventListener('change', () => setParam(it.k, cb.checked));
  controls[it.k] = { el: cb, set: (x) => { cb.checked = !!x; } };
  // La fila entera activa el interruptor (etiqueta), salvo el «?» y «Restablecer».
  return mark(el('label', { class: 'field tog' }, el('span', { class: 'lbl' }, label, help, reset), cb, hint));
}

/* ------------------------------------------------------------------ */
/*  Contenido: varios objetos (calcos SVG 1:1) con acomodo automático */
/* ------------------------------------------------------------------ */
function contentControl() {
  const file = el('input', { type: 'file', accept: '.svg,image/svg+xml', multiple: '', hidden: '' });
  const add = el('button', { class: 'sm' }, t('content.add'));
  add.addEventListener('click', () => file.click());
  file.addEventListener('change', async () => { const fs = [...file.files]; file.value = ''; await addObjects(fs); });

  const list = el('div', { class: 'objlist' });
  if (!state.objects.length) {
    list.append(el('div', { class: 'empty' },
      el('b', {}, t('content.emptyTitle')), t('content.emptyBody')));
  }
  state.objects.forEach((o, i) => {
    const thumb = el('div', { class: 'thumb' }, el('img', { alt: '', src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(o.text) }));
    const qty = el('div', { class: 'qty' },
      el('span', { class: 'small' }, t('content.qty')),
      el('button', { class: 'sm', 'aria-label': t('content.less', { name: o.name }), ...(o.qty <= 1 ? { disabled: '' } : {}), onclick: () => { o.qty = Math.max(1, o.qty - 1); saveObjects(); buildParams(); contentChanged(); } }, '−'),
      el('span', { 'aria-live': 'polite' }, String(o.qty)),
      el('button', { class: 'sm', 'aria-label': t('content.more', { name: o.name }), onclick: () => { o.qty = Math.min(50, o.qty + 1); saveObjects(); buildParams(); contentChanged(); } }, '+'));
    // Quitar no pregunta: se hace y se ofrece deshacerlo.
    const del = el('button', { class: 'plain sm', title: t('content.removeOne', { name: o.name }), 'aria-label': t('content.removeOne', { name: o.name }), onclick: () => {
      state.objects.splice(i, 1); saveObjects(); buildParams(); contentChanged();
      toast(t('content.removed', { name: o.name }), { action: t('ui.undo'), onAction: () => { state.objects.splice(Math.min(i, state.objects.length), 0, o); saveObjects(); buildParams(); contentChanged(); } });
    } }, t('ui.remove'));
    list.append(el('div', { class: 'obj' }, thumb,
      el('div', { class: 'objinfo' }, el('div', { class: 'name' }, o.name), el('div', { class: 'small' }, dims(o.raw.w.toFixed(1), o.raw.h.toFixed(1)))),
      qty, del));
  });
  const status = el('div', { class: 'small packinfo', id: 'packInfo' }, packText());
  const again = state.objects.length ? el('button', { class: 'sm', onclick: () => { contentChanged(true); } }, t('content.repack')) : null;
  return el('div', { class: 'svgbox' }, el('div', { class: 'row' }, add, again, file), list, status);
}

function packText() {
  const k = state.packed;
  if (!state.objects.length) return '';
  if (!k) return t('content.noFit');
  return t('content.packed', { n: k.placed.length, size: dims(Math.round(k.w), Math.round(k.h)) });
}

/** Margen entre la huella del contenido y la cara interior de la caja. */
function contentMargin() {
  const P = state.P;
  return (P.insertTol ?? 0.3) + 2 * P.lineWidth + 0.8 + (P.objClearance || 0);
}

/**
 * Recalcula el acomodo. Con "Ajustarlo al contenido" la caja toma el tamaño
 * del acomodo (+ márgenes); en manual se acomoda dentro de las medidas dadas.
 */
let packKey = '';
function runPack(force) {
  const P = state.P;
  if (!state.objects.length) { state.packed = null; packKey = ''; return; }
  const m = contentMargin();
  const manual = P.contentFit === 'manual';
  const L = Math.max(P.innerL, P.innerW), W = Math.min(P.innerL, P.innerW);
  const opt = {
    spacing: P.objSpacing, pocketTol: P.pocketTol, fingerCount: Object.values(contentModes(P)).includes('pockets') ? P.fingerCount : '0',
    fingerD: P.fingerD, fingerPos: P.fingerPos, rotate: P.objRotateAllow,
    ...(manual ? { stripW: L - 2 * m, maxH: W - 2 * m } : {}),
  };
  // ¿Cabe plana la caja que resultaría de un acomodo w × h? (huella exacta
  // de la caja con su mecánica; cuesta ~1 ms y se cachea por tamaño).
  const fitCache = new Map();
  opt.fitsBed = (w, h) => {
    const k2 = `${Math.round(w)}x${Math.round(h)}`;
    if (!fitCache.has(k2)) fitCache.set(k2, fitsFlat(derive({ ...P, innerL: w + 2 * m, innerW: h + 2 * m }), { x: P.bedX, y: P.bedY }).ok);
    return fitCache.get(k2);
  };
  const key = JSON.stringify([state.objects.map((o) => [o.name, o.qty, o.raw.w, o.raw.h]), opt, P.bedX, P.bedY, P.wall, P.cornerCut]);
  if (!force && key === packKey) return;
  packKey = key;
  state.packed = pack(state.objects.map((o) => ({ polys: o.raw.polys, qty: o.qty })), opt);
  if (state.packed && !manual) {
    const nl = Math.ceil((state.packed.w + 2 * m) * 2) / 2, nw = Math.ceil((state.packed.h + 2 * m) * 2) / 2;
    if (nl !== P.innerL || nw !== P.innerW) {
      P.innerL = nl; P.innerW = nw;
      controls.innerL?.set(nl); controls.innerW?.set(nw);
    }
  }
}

/** El contenido acomodado en el marco interno del motor (lado largo en X). */
function contentPayload() {
  const k = state.packed;
  if (!k) return { contentObjects: null };
  const rot = state.P.innerW > state.P.innerL;
  const f = rot ? ([x, y]) => [y, -x] : (p) => p;
  return { contentObjects: k.placed.map((q) => ({ polys: q.polys.map((p) => p.map(f)), notches: q.notches.map(f) })) };
}

function contentChanged(force) {
  runPack(force);
  const pi = $('#packInfo');
  if (pi) pi.textContent = packText();
  setParam('innerL', state.P.innerL);
}

/**
 * Apilado Gridfinity: apilable con pies Gridfinity ⇔ «Nervios de apilado» =
 * Gridfinity. Elegirlo en el menú enciende los pies (para elegir columnas y
 * filas); encender los pies (o apilable con pies) lo elige; volver a otros
 * nervios quita los pies y apagar los pies vuelve a los nervios rectos.
 * Va en el mismo paso de deshacer que el cambio que lo provoca.
 */
function linkGfStack(k) {
  const P = state.P, set = (kk, v) => { if (P[kk] !== v) { P[kk] = v; controls[kk]?.set(v); } };
  if (k === 'stackRibs') { if (P.stackable) set('gfFeet', P.stackRibs === 'gridfinity'); }
  else if (k === 'gfFeet') { if (P.stackable) set('stackRibs', P.gfFeet ? 'gridfinity' : P.stackRibs === 'gridfinity' ? 'lines' : P.stackRibs); }
  else if (k === 'stackable' && P.stackable && P.gfFeet) set('stackRibs', 'gridfinity');
  else if (k === 'stackable' && P.stackable && P.stackRibs === 'gridfinity') set('gfFeet', true);
}

/**
 * Columnas y filas Gridfinity fijan el interior (gfGridSize, con la pared del
 * modo ahorro si está activo): se copia a `innerL`/`innerW` para que el
 * acomodo, el logo y el resto vean la misma caja que el motor. ¿Cambió algo?
 */
function syncGfGrid() {
  const g = gfGridSize(ecoParams(state.P));
  let changed = false;
  if (g) for (const [k, v] of [['innerL', g.L], ['innerW', g.W]]) {
    if (v == null || state.P[k] === v) continue;
    state.P[k] = v; controls[k]?.set(v); changed = true;
  }
  return changed;
}

/** Botón: pasa el interior a columnas y filas Gridfinity enteras (las más cercanas). */
function gridfinitySnap() {
  const b = el('button', { class: 'sm' }, t('content.gridfinitySnap'));
  b.addEventListener('click', () => {
    remember();
    // Sin nada de Gridfinity elegido, lo natural es la placa interior.
    if (!state.P.gfPlate && !state.P.gfFeet) state.P.gfPlate = true;
    const plate = gfGridOn(state.P) === 'plate';
    for (const [k, n] of [['gfCols', 'innerL'], ['gfRows', 'innerW']]) {
      if (!(state.P[k] > 0)) state.P[k] = Math.min(9, Math.max(1, Math.round((state.P[n] - (plate ? 0.5 : 0)) / 42)));
    }
    setParam('gfCols', state.P.gfCols);
  });
  return b;
}

/** Añade calcos SVG como objetos del contenido (botón o arrastrar a la ventana). */
async function addObjects(files) {
  const errs = [];
  for (const f of files) {
    try {
      const text = await f.text();
      state.objects.push({ name: f.name.replace(/\.svg$/i, ''), text, qty: 1, raw: parseContentSVG(text) });
    } catch (e) { errs.push(`${f.name}: ${errText(e)}`); }
  }
  if (errs.length) toast(t('content.readError', { n: errs.length, list: errs.join('\n') }), { kind: 'err', ms: 9000 });
  // Con objetos, lo natural es un inserto con sus huecos: en la base si
  // está libre; si no, en la tapa.
  const cm = contentModes(state.P);
  if (state.objects.length && cm.base !== 'pockets' && cm.lid !== 'pockets') {
    const k = cm.base === 'off' ? 'insertMode' : cm.lid === 'off' ? 'lidMode' : null;
    if (k) { remember(); state.P[k] = 'pockets'; }
  }
  saveObjects();
  buildParams();
  contentChanged();
}

/** Logo de la tapa desde un archivo SVG. */
async function setLogo(f) {
  const text = await f.text();
  try {
    state.svgRaw = parseSVG(text); state.svgText = text; state.svgName = f.name;
    safeSet(STORE_SVG, JSON.stringify({ name: f.name, text }));
    schedule();
    return true;
  } catch (e) { toast(t('logo.readError', { name: f.name, error: errText(e) }), { kind: 'err' }); return false; }
}

function svgControl() {
  const file = el('input', { type: 'file', accept: '.svg,image/svg+xml', hidden: '' });
  const thumb = el('div', { class: 'thumb' });
  const name = el('div', { class: 'name' }, state.svgName || t('logo.none'));
  const clear = el('button', { class: 'ghost sm' }, t('ui.remove'));
  const pick = el('button', { class: 'sm' }, t('logo.pick'));
  const refresh = () => {
    name.textContent = state.svgName || t('logo.none');
    thumb.innerHTML = '';
    if (state.svgText) {
      // Miniatura: se inserta como imagen (sin ejecutar scripts del SVG).
      thumb.append(el('img', { alt: '', src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(state.svgText) }));
    }
    clear.hidden = !state.svgText;
  };
  pick.addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    const f = file.files[0];
    file.value = '';
    if (f && await setLogo(f)) refresh();
  });
  clear.addEventListener('click', () => {
    const old = { raw: state.svgRaw, text: state.svgText, name: state.svgName };
    state.svgRaw = null; state.svgText = ''; state.svgName = '';
    safeDel(STORE_SVG); refresh(); schedule();
    toast(t('logo.removed'), { action: t('ui.undo'), onAction: () => {
      state.svgRaw = old.raw; state.svgText = old.text; state.svgName = old.name;
      safeSet(STORE_SVG, JSON.stringify({ name: old.name, text: old.text }));
      if (ui.tab === 'tapa') buildParams();
      schedule();
    } });
  });
  refresh();
  return el('div', { class: 'svgbox' },
    el('div', { class: 'row' }, thumb, el('div', { style: 'min-width:0;flex:1' }, name), pick, clear, file),
    el('div', { class: 'small' }, t('logo.help')));
}

/* ------------------------------------------------------------------ */
/*  Parámetros                                                        */
/* ------------------------------------------------------------------ */
const PACK_KEYS = new Set(['bedPreset', 'bedX', 'bedY', 'objSpacing', 'pocketTol', 'fingerCount', 'fingerD', 'fingerPos', 'objRotateAllow', 'contentFit', 'insertMode', 'lidMode', 'objClearance', 'insertTol']);

function setParam(k, v) {
  // Historial: solo cambios reales de la caja (la calibración va en su perfil).
  if (state.P[k] !== v && !CAL_KEYS.includes(k)) remember(k);
  state.P[k] = v;
  if (CAL_KEYS.includes(k)) { setManual(state.calib, k, v); refreshCalTags(); }
  if (k === 'bedPreset' && v !== 'custom') {
    const b = BED_PRESETS[v];
    Object.assign(state.P, { bedX: b.x, bedY: b.y, bedZ: b.z });
    for (const kk of ['bedX', 'bedY', 'bedZ']) controls[kk]?.set(state.P[kk]);
  } else if (['bedX', 'bedY', 'bedZ'].includes(k)) {
    state.P.bedPreset = 'custom';
    controls.bedPreset?.set('custom');
  }
  linkGfStack(k);
  const resized = syncGfGrid();
  if (PACK_KEYS.has(k) || (state.P.contentFit === 'manual' && (resized || k === 'innerL' || k === 'innerW'))) {
    runPack();
    const pi = $('#packInfo');
    if (pi) pi.textContent = packText();
  }
  // Revelación progresiva: si este cambio enseña u oculta ajustes, se
  // repinta el panel y el foco vuelve al control que se estaba usando.
  if (visSig() !== lastVis) {
    buildParams();
    controls[k]?.el?.focus({ preventScroll: true });
  }
  if (k === 'partColors') recolor(); else if (LAYOUT_KEYS.has(k)) relayout(); else schedule();
  refreshChanged();
  if (k === 'bedPreset' || k === 'bedX' || k === 'bedY' || k === 'bedZ') refreshPrinterTab();
  persistSoon();
}

/*
 * Guardar en localStorage y en la URL en cada evento del deslizador (60/s)
 * es caro y los navegadores limitan history.replaceState (Safari lanza una
 * excepción tras 100 llamadas en 30 s, Chrome las ignora): se agrupa.
 */
let persistTimer = 0;
function persistSoon() {
  clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    const own = { ...state.P };
    for (const k of CAL_KEYS) delete own[k];                // van en el perfil, no en la caja
    safeSet(STORE, JSON.stringify(own));
    try { history.replaceState(null, '', '#' + encodeURIComponent(JSON.stringify(diffFromDefaults()))); } catch { /* límite del navegador */ }
  }, 400);
}

function diffFromDefaults() {
  const o = {};
  for (const [k, v] of Object.entries(state.P)) if (DEFAULTS[k] !== v && !CAL_KEYS.includes(k)) o[k] = v;
  return o;
}

/* ------------------------------------------------------------------ */
/*  Reconstrucción                                                    */
/* ------------------------------------------------------------------ */
/*
 * Dos pasadas por cada cambio:
 *   1. Vista rápida ('draft', dos hilos en paralelo): sale en el siguiente
 *      fotograma, con menos segmentos y sin ayudas de impresión.
 *   2. Modelo completo ('preview', tercer hilo) cuando el usuario lleva un
 *      momento sin tocar nada. Sustituye a la vista rápida sin parpadeo.
 * `rev` numera los cambios: nunca se muestra un resultado más viejo que el
 * que ya está en pantalla (ni una vista rápida encima del modelo completo de
 * la misma revisión).
 */
let rev = 0;
// lvl: 0 vista rápida · 1 modelo completo sin las ayudas que faltan · 2 completo.
let shown = { rev: -1, full: false, lvl: 0 };
let draftRaf = 0, fullTimer = 0;
const FULL_DELAY = 280; // ms sin cambios antes de calcular el modelo completo

function schedule() {
  rev++;
  cancelAnimationFrame(draftRaf);
  draftRaf = requestAnimationFrame(rebuildDraft);
  clearTimeout(fullTimer);
  fullTimer = setTimeout(rebuildFull, FULL_DELAY);
  updateBusy();
}

/** Parámetros que solo cambian el reparto en placas: no tocan la geometría. */
const LAYOUT_KEYS = new Set(['plateMode', 'partColors']);

function payload() {
  const P = { ...state.P, ...contentPayload() };
  for (const k of LAYOUT_KEYS) delete P[k];               // el motor no los usa: no invalidan sus cachés
  return { P, svg: placeSVG(state.svgRaw, state.P) };
}

/** Rehace el reparto en placas con el modelo actual (sin recalcular la geometría). */
function relayout() {
  updatePlatesBtn();
  viewer.setColors(colorMap());
  if (!state.result) return;
  state.layout = computeLayout(state.result);
  if (!state.calibView) viewer.setData(state.result, state.layout, bed(), contentPolys());
  if (shown.full) renderInfo(); else renderInfoLight();
}

/** Color de cada pieza: el visor al momento; placas y panel en el siguiente fotograma. */
let recolorRaf = 0;
function recolor() {
  viewer.setColors(colorMap());
  updateColorsBtn();
  cancelAnimationFrame(recolorRaf);
  recolorRaf = requestAnimationFrame(() => {
    if (!state.result) return;
    if (state.P.plateMode === 'color') { relayout(); return; }
    if (shown.full) renderInfo(); else renderInfoLight();
  });
}

async function rebuildDraft() {
  // En la vista de placas la vista rápida no sirve (sin inclinación ni
  // ayudas): se espera al modelo completo.
  if (viewer.mode === 'print' && state.result) return;
  const my = rev;
  const { P, svg } = payload();
  const msg = await engine.draft(P, svg);
  if (msg.superseded) return;
  apply(msg, my, 0);
}


async function rebuildFull() {
  const my = rev;
  const { P, svg } = payload();
  // Entrega progresiva: el modelo llega antes que las ayudas de impresión
  // que no estén en caché (las piezas son las definitivas; solo faltan ellas).
  const msg = await engine.refine(P, svg, (part) => apply(part, my, 1));
  if (msg.superseded) return;
  apply(msg, my, 2);
}

function apply(msg, r, lvl) {
  const full = lvl === 2;
  if (r < shown.rev || (r === shown.rev && shown.lvl >= lvl)) { updateBusy(); return; }
  if (!msg.ok) {
    // Un error de la vista rápida se ignora si el modelo completo va a llegar.
    if (!full && r === rev) { updateBusy(); return; }
    setStatus('err', t('status.failed', { error: msg.error.split('\n')[0] })); console.error(msg.error);
    shown = { rev: r, full, lvl };
    updateBusy();
    return;
  }
  shown = { rev: r, full, lvl };
  const t0 = performance.now();
  state.result = msg.r;
  state.layout = computeLayout(msg.r);
  viewer.setColors(colorMap());
  if (!state.calibView) viewer.setData(msg.r, state.layout, bed(), contentPolys());
  updateShowBtn();
  updateColorsBtn();
  const tris = msg.r.parts.reduce((s, p) => s + p.tris * p.instances.length, 0);
  if (full) {
    updateContent();
    renderInfo();
  } else {
    renderInfoLight();
  }
  const sp = $('#sectionPos');
  sp.min = -Math.ceil(msg.r.D.Lband / 2); sp.max = Math.ceil(msg.r.D.Lband / 2);
  paintRange(sp);
  const uiMs = Math.round(performance.now() - t0);
  // Estado discreto: qué se ve y cuánto tardó; el detalle, al pasar el ratón.
  state.statusInfo = { full, lvl, ms: msg.r.ms, ui: uiMs, tris };
  showStatusInfo();
  updateBusy();
}

/** Indicador: "Calculando…" si lo visible está desfasado; "Afinando…" si es la vista rápida. */
function updateBusy() {
  const busy = $('#busy');
  if (shown.rev < rev) { busy.textContent = t('ui.computing'); busy.hidden = false; busy.dataset.kind = 'calc'; }
  else if (!shown.full) { busy.textContent = t(shown.lvl === 1 ? 'ui.aidsPending' : 'ui.refining'); busy.hidden = false; busy.dataset.kind = 'draft'; }
  else busy.hidden = true;
}

/** Contorno del contenido para el visor (marco interno). */
function contentPolys() {
  const pay = contentPayload().contentObjects;
  return pay ? pay.flatMap((q) => q.polys) : null;
}

/** Aplica una opción del optimizador (solo cambia los parámetros implicados). */
function applyOption(a) {
  remember();
  for (const k of ['cornerCut', 'cornerRibs', 'bandProud', 'wall']) {
    if (state.P[k] !== a.P[k]) { state.P[k] = a.P[k]; controls[k]?.set(a.P[k]); }
  }
  setParam('wall', state.P.wall);
}

/** Contenido en el visor + recorte de esquina máximo + optimizador de cama. */
function updateContent() {
  const D = state.result?.D;
  const fp = state.packed?.footprint;
  const rot = state.P.innerW > state.P.innerL;
  const fpi = fp ? (rot ? fp.map((p) => p.map(([x, y]) => [y, -x])) : fp) : null;
  state.cmax = fpi && D ? maxCornerCut(fpi, D.Li, D.Wi, contentMargin() - 0.5) : null;
  state.opt = optimize(state.P, state.cmax);
}

/** Estado del último modelo (se vuelve a escribir si cambia el idioma). */
function showStatusInfo() {
  const s = state.statusInfo;
  if (!s) return;
  setStatus('ok', s.full ? t('status.upToDate', { s: (s.ms + s.ui) / 1000 }) : t(s.lvl === 1 ? 'status.noAids' : 'status.draft'),
    t(s.full ? 'status.detailFull' : 'status.detailDraft', { ms: s.ms, ui: s.ui, tris: s.tris }));
}

/** Texto de un error: los de lectura de SVG llegan como clave. */
const errText = (e) => (has(e?.message) ? t(e.message) : String(e?.message ?? e));

function setStatus(kind, text, detail = '') {
  const s = $('#status');
  s.className = 'status ' + kind;
  s.title = detail;
  $('#statusText').textContent = text;
}

const bed = () => ({ x: state.P.bedX, y: state.P.bedY, z: state.P.bedZ });
const EDGE = 2; // mm libres en el borde de la cama

/*
 * Reparto en placas. El modo (`P.plateMode`) es un parámetro de la caja: la
 * vista «Placas» y la exportación llaman a esta misma función con el mismo
 * resultado, así que lo que se ve es lo que se exporta.
 */
const PLATE_MODES = ['compact', 'color', 'material', 'balanced', 'single'];
/** Grupo de una pieza para los modos por color y por material. */
function plateGroup(mode, id) {
  if (mode === 'color') return partHex(id);
  if (mode === 'material') return id === 'gasket' ? 'flex' : id === 'insert' || id === 'insertLid' ? 'insert' : 'rigid';
  return null;
}
const GROUP_ORDER = { rigid: 0, flex: 1, insert: 2 };

/** Orienta cada pieza en la cama y empaqueta todas las copias en placas. */
function computeLayout(res) {
  const B = bed();
  const mode = PLATE_MODES.includes(state.P.plateMode) ? state.P.plateMode : 'compact';
  const fits = {};
  const items = [];
  for (const p of res.parts) {
    const xyz = transformVerts(p.mesh.vert, p.mesh.numProp, p.print);
    let zMax = 0;
    for (let i = 2; i < xyz.length; i += 3) if (xyz[i] > zMax) zMax = xyz[i];
    const hull = hull2D(xyz);
    // Margen de 2 mm por lado respecto al borde de la cama.
    const fit = fitAngle(hull, B.x - 2 * EDGE, B.y - 2 * EDGE);
    const tilt = fit.ok ? null : tiltChoose(xyz, B);
    fits[p.key] = { ...fit, tilt, tooTall: zMax > B.z, height: zMax };
    const solo = (p.aids && p.aids.length) || p.tilt;
    const group = plateGroup(mode, p.id);
    for (let k = 0; k < p.instances.length; k++) {
      items.push({ partId: p.key, id: p.id, angle: fit.angle, fit, label: p.name, solo, hull, group });
    }
    fits[p.key].aids = (p.aids || []).map((a) => a.name);
  }
  // Piezas con ayudas (orejas, bisel, aletas): solas y CENTRADAS en su placa,
  // que es la colocación con la que el motor recortó las ayudas a la cama.
  const solo = items.filter((it) => it.solo).map((it) => {
    const e = rotatedExtent(it.hull, it.angle);
    return { group: it.group, items: [{ partId: it.partId, angle: it.angle, tx: B.x / 2 - (e.x0 + e.w / 2), ty: B.y / 2 - (e.y0 + e.h / 2) }] };
  });
  const packed = arrangePlates(items.filter((it) => !it.solo), { x: B.x - 2 * EDGE, y: B.y - 2 * EDGE }, mode).map((pl) => ({
    group: pl.group,
    items: pl.items.map((it) => ({ partId: it.partId, angle: it.angle, tx: it.x - it.ext.x0 + EDGE, ty: it.y - it.ext.y0 + EDGE })),
  }));
  let plates = [...solo, ...packed];
  if (mode === 'color' || mode === 'material') {
    // Cada tanda junta (sin cambiar de filamento ni de perfil entre placas).
    const rank = (g) => (mode === 'material' ? GROUP_ORDER[g] ?? 9 : items.findIndex((it) => it.group === g));
    plates = plates.map((pl, i) => ({ pl, i })).sort((a, b) => rank(a.pl.group) - rank(b.pl.group) || a.i - b.i).map((x) => x.pl);
  }
  return { fits, plates, mode };
}

/** Contenido de una placa en palabras: «Base, Cierre ×2». */
function plateContents(pl, byId) {
  const n = new Map();
  for (const it of pl.items) n.set(it.partId, (n.get(it.partId) || 0) + 1);
  return [...n].map(([k, c]) => pname(byId[k]) + (c > 1 ? ` ×${c}` : '')).join(', ');
}
/** Nombre de archivo seguro a partir de la tanda. */
const tagSlug = (s) => s.toLowerCase().replace(/[\s,/()·]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');

/** Nombre corto de la tanda de una placa (modos por color y por material). */
function plateTag(layout, pl, byId) {
  if (layout.mode === 'material') return t(`plates.g.${pl.group}`);
  if (layout.mode === 'color') {
    // Un color de la paleta se nombra («rojo»); uno propio, por sus piezas.
    const k = paletteKey(pl.group);
    return k ? t(`color.${k}`) : [...new Set(pl.items.map((it) => t(`show.${partGroup(byId[it.partId].id)}`)))].join(', ');
  }
  return '';
}

/* ------------------------------------------------------------------ */
/*  Panel de resultados                                               */
/* ------------------------------------------------------------------ */
// Cifras (fmtN, mm, dims) en el formato del idioma: src/i18n/index.js.
const NB = '\u00a0';                       // espacio duro: la unidad no se separa de su cifra
/** Nombre visible de una pieza. */
const pname = (p) => tm(p.label) || p.name;
/** Fecha corta en el idioma actual. */
const fdate = (d, time = false) => new Date(d)[time ? 'toLocaleString' : 'toLocaleDateString'](lang());

function kv(rows) {
  // Una fila por dato (cada una reparte su ancho: una etiqueta larga no
  // estrecha los valores de las demás).
  return el('dl', { class: 'kv' }, rows.map(([k, v, hl]) => el('div', {}, el('dt', {}, k), el('dd', { class: hl ? 'hl' : '' }, v))));
}

/** Tarjeta plegable con estado recordado. */
function fold(id, title, ...body) {
  const open = ui.open['info:' + id] === true;
  const d = el('details', { class: 'fold', 'data-fold': id, ...(open ? { open: '' } : {}) }, el('summary', {}, title), ...body);
  d.addEventListener('toggle', () => { ui.open['info:' + id] = d.open; saveUi(); });
  return d;
}

function orientShort(p) {
  const f = state.layout.fits[p.key];
  if (p.tilt) return t('orient.tilted', { a: p.tilt.alpha });
  return modeText(f);
}

/** Cómo va en la cama (los modos de bedfit.js son códigos internos). */
function modeText(f) {
  if (!f.ok) return t('orient.noFit');
  if (f.mode === 'diagonal') return t('orient.diagonal', { a: Math.round(f.angle) });
  return t(f.mode === 'recta' ? 'orient.flat' : 'orient.rotated');
}

/** Vista rápida: el panel de medidas se marca como pendiente hasta el modelo completo. */
function renderInfoLight() {
  $('#info').classList.add('stale');
}

/**
 * Ajustes del laminador para el modo ahorro: la pared ya es un número exacto
 * de líneas (todo perímetro, sin relleno) y fondo/techo un número exacto de
 * capas, así que basta un relleno bajo para las zonas gruesas (mecánica,
 * banda, nervios). Mismos valores en la ficha y en el LEEME.
 */
function ecoSlicer(D) {
  const per = Math.max(2, Math.round(D.t / D.lw));
  const shell = Math.max(3, Math.ceil(Math.min(D.floor ?? 1, D.topT ?? 1) / D.lh - 1e-6));
  return [
    [t('info.eco.walls'), t('info.eco.wallsVal', { n: per, t: mm(D.t) })],
    [t('info.eco.shells'), t('info.eco.shellsVal', { n: shell })],
    [t('info.eco.infill'), t('info.eco.infillVal')],
    [t('info.eco.mech'), t('info.eco.mechVal')],
  ];
}

/** Gramos (PLA) de un resultado. */
const grams = (parts) => Math.round(parts.reduce((s, p) => s + p.volume * p.instances.length, 0) / 1000 * 1.24);
/** Firma de la caja sin el modo ahorro (para comparar con/sin). */
const ecoSig = () => JSON.stringify({ ...state.P, eco: false, ecoDesign: null, ...contentPayload() });

function renderInfo() {
  const { D, parts } = state.result;
  // Material sin el modo ahorro para la misma caja (el último modelo
  // completo sin ahorro con los mismos parámetros).
  if (!D.eco) state.ecoRef = { sig: ecoSig(), g: grams(parts) };
  $('#info').classList.remove('stale');
  const I = D.inner;
  const info = $('#info');
  info.innerHTML = '';

  /* --- Resumen: lo primero que se lee es el espacio útil --- */
  const big = parts.filter((p) => ['base', 'lid', 'gfTop', 'insert', 'insertLid'].includes(p.id));
  const tilted = parts.filter((p) => p.tilt);
  const diag = big.some((p) => !p.tilt && state.layout.fits[p.key]?.mode === 'diagonal');
  const printChip = tilted.length ? ['warn', t('info.printsTilted')] : diag ? ['ok', t('info.fitsDiagonal')] : ['ok', t('info.fitsFlat')];
  const vol = parts.reduce((s, p) => s + p.volume * p.instances.length, 0);
  const nPl = state.layout.plates.length;
  // Qué lleva cada mitad (en palabras del usuario, no del motor).
  const halfText = (side) => {
    const mode = D.content[side], O = side === 'base' ? D.orgB : D.org, ins = side === 'base' ? D.insert : D.insertLid;
    if (mode === 'org' && O) return t('info.half.org', { n: O.cols * O.rows, size: dims(O.cellL, O.cellW, O.depth) });
    if (mode === 'pockets') return ins && ins.pockets ? t('info.half.pockets', { n: ins.pockets }) : t('info.half.pocketsEmpty');
    if (mode === 'blank') return t('info.half.blank');
    return null;
  };
  const coverText = (O) => t(`info.cover.${O.cover}`, { n: O.panels.length });
  const covers = [[t('sideShort.base'), D.orgB], [t('sideShort.lid'), D.org]].filter(([, O]) => O && O.has);
  // Medidas exteriores en la barra de la ventana (el título de la caja).
  $('#boxDims').textContent = dims(D.outerL, D.outerW, D.outerH);
  info.classList.toggle('min', !!ui.cardMin);
  const minBtn = el('button', { class: 'icon cardmin', 'aria-expanded': String(!ui.cardMin), title: t(ui.cardMin ? 'info.expand' : 'info.collapse'), 'aria-label': t(ui.cardMin ? 'info.expand' : 'info.collapse'),
    onclick: () => { ui.cardMin = !ui.cardMin; saveUi(); renderInfo(); $('#info .cardmin')?.focus(); } });
  minBtn.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 8 5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  // Avisos y sugerencias a la vista: una fila por tipo bajo el título (también
  // con la tarjeta plegada); al pulsarla se baja hasta su recuadro, que destella.
  const alerts = el('div', { class: 'alerts', role: 'group', 'aria-label': t('info.alertsLabel') });
  info.append(el('section', {},
    el('div', { class: 'cardhead' }, el('div', { class: 'headline' }, dims(I.L, I.W)), minBtn),
    el('div', { class: 'small' }, t('info.usable', { base: mm(I.baseDepth), lid: mm(I.lidDepth) })), alerts,
    el('div', { class: 'chips' },
      el('span', { class: 'chip ' + printChip[0] }, printChip[1]),
      el('span', { class: 'chip' }, t('info.plates', { n: nPl })),
      unmeasured().length
        ? el('button', { class: 'chip warn', title: t('info.calOpen'), onclick: () => { ui.tab = 'impresion'; saveUi(); buildParams(); } }, t('info.calMissing'))
        : el('span', { class: 'chip ok', title: activeProfile(state.calib).name }, t('info.calOk'))),
    kv([
      [t('info.outside'), dims(D.outerL, D.outerW, D.outerH)],
      [t('info.material'), t('info.grams', { g: Math.round(vol / 1000 * 1.24) })],
      ...(halfText('base') ? [[t('info.inBase'), halfText('base')]] : []),
      ...(halfText('lid') ? [[t('info.inLid'), halfText('lid')]] : []),
      ...covers.map(([n, O]) => [t('info.innerLids', { side: n }), coverText(O)]),
    ])));

  /* --- Avisos y sugerencias: junto al resultado, sin interrumpir --- */
  const notes = el('section', { class: 'plainwrap' });
  const addAlert = (cls, title, text, node) => {
    const b = el('button', { class: 'alert ' + cls, title: text ? `${title}: ${text}` : title },
      el('span', { class: 'adot', 'aria-hidden': 'true' }), el('strong', {}, title), text ? el('span', { class: 'atext' }, text) : '');
    b.addEventListener('click', () => {
      if (ui.cardMin) { ui.cardMin = false; saveUi(); renderInfo(); return $(`#info .callout[data-note="${node.dataset.note}"]`)?.scrollIntoView({ block: 'nearest' }); }
      node.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      node.classList.remove('flash'); void node.offsetWidth; node.classList.add('flash');
    });
    alerts.append(b);
  };
  if (D.warn.length) {
    const box = el('div', { class: 'callout warn', 'data-note': 'warn' }, el('h3', {}, t('info.warnTitle', { n: D.warn.length })),
      el('ul', {}, D.warn.map((w) => el('li', {}, tm(w)))));
    notes.append(box);
    addAlert('warn', t('info.alertWarn', { n: D.warn.length }), tm(D.warn[0]), box);
  }
  // Lo que hay que tener además de lo impreso (imanes, cordón, filamento).
  const extra = [];
  const fl0 = D.filament || {};
  const mags = [D.org, D.orgB].filter((O) => O && O.latch === 'magnet');
  if (mags.length) {
    const n = 2 * mags.reduce((s, O) => s + O.magnets.length, 0);
    extra.push(t('info.extra.magnets', { n, size: dims(mags[0].magnet.d, mags[0].magnet.h) }));
    // Sugerencia de cantidad (estimación): fuerza de una pareja frente a la
    // carga de una tapa interior con las celdas medio llenas de tornillería.
    const mi = mags.map((O) => O.magnetInfo).sort((u, v) => v.suggested - u.suggested)[0];
    const put = Math.min(...mags.flatMap((O) => O.magnetInfo.placed));
    extra.push(t('info.extra.magnetPlan', { put, asked: !!mi.asked, suggested: mi.suggested, pull: mi.pull, load: mi.load, few: !!mi.asked && put < mi.suggested }));
  }
  if (D.cord) extra.push(t('info.extra.cord', { len: mm(D.cord.length) }));
  if (fl0.hinge) extra.push(t('info.extra.hinge', { n: fl0.hingeQty, len: mm(fl0.hinge) }));
  if (fl0.latch) extra.push(t('info.extra.latch', { n: fl0.latchQty, len: mm(fl0.latch) }));
  if (extra.length) {
    const box = el('div', { class: 'callout', 'data-note': 'extra' }, el('h3', {}, t('info.extraTitle')), el('ul', {}, extra.map((x) => el('li', {}, x))));
    notes.append(box);
    addAlert('need', t('info.extraTitle'), extra[0], box);
  }

  /* --- Modo ahorro --- */
  if (D.eco) {
    const g = grams(parts);
    const ref = state.ecoRef && state.ecoRef.sig === ecoSig() ? state.ecoRef.g : null;
    notes.append(el('div', { class: 'callout ok' }, el('h3', {}, ref ? t('info.eco.saved', { g: ref - g, pct: Math.round(100 * (1 - g / ref)) }) : t('info.eco.active')),
      kv([
        ...(ref ? [[t('info.eco.weight'), `${fmtN(ref)}${NB}${unitText('g')} → ${fmtN(g)}${NB}${unitText('g')}`, true]] : []),
        [t('info.eco.changes'), D.ecoChanges.length ? D.ecoChanges.map(tm).join(', ') : t('info.eco.none')],
        ...(D.ecoStiff != null ? [[t('info.eco.stiff'), t('info.eco.stiffVal', { pct: Math.round(100 * D.ecoStiff), low: D.ecoStiff < 0.6 }), D.ecoStiff >= 0.95]] : []),
        ...ecoSlicer(D),
      ]),
      el('p', { class: 'small', style: 'margin-top:6px' }, t('info.eco.note'))));
  }

  /* --- Acciones sugeridas: imprimir plana --- */
  const o = state.opt;
  if (o && o.status === 'option') {
    const box = el('div', { class: 'callout tip', 'data-note': 'flat' }, el('h3', {}, t('info.flat.title')),
      el('p', { class: 'small' }, t('info.flat.body')));
    o.alts.forEach((a, i) => {
      const btn = el('button', { class: i ? 'sm' : 'sm primary' }, t('ui.apply'));
      btn.addEventListener('click', () => { applyOption(a); toast(t('info.flat.applied'), { action: t('ui.undo'), onAction: undo }); });
      box.append(el('div', { class: 'opt' },
        el('div', { style: 'flex:1' }, a.changes.map(tm).join(' + '),
          el('div', { class: 'small' }, a.fit.mode === 'diagonal' ? t('info.flat.diagonal', { a: Math.round(a.fit.angle) }) : t('info.flat.fits'))), btn));
    });
    notes.append(box);
    addAlert('tip', t('info.flat.title'), t('info.alertOptions', { n: o.alts.length }), box);
  }
  if (notes.children.length) info.append(notes);

  /* --- Detalles: un índice de mosaicos (qué hay y su dato clave, de un
   * vistazo) y debajo la sección elegida: contenido, medidas para diseñar
   * insertos, cama, mecánica, acabado, piezas y registro. --- */
  const tiles = el('div', { class: 'tiles', role: 'group', 'aria-label': t('info.details') });
  const more = el('div', { class: 'more-body' });
  info.append(el('section', { class: 'details' }, el('h3', {}, t('info.details')), tiles, more));

  /* --- Contenido --- */
  if (state.objects.length) {
    const k = state.packed;
    const n = state.objects.reduce((s, x) => s + x.qty, 0);
    const where = ['base', 'lid'].filter((s) => D.content[s] === 'pockets').map((s) => t(`side.${s}`));
    const nNotch = (D.insert?.notches.length ?? 0) + (D.insertLid?.notches.length ?? 0);
    more.append(fold('content', t('info.content'),
      kv([
        [t('info.objects'), t('info.objectsVal', { n, types: state.objects.length })],
        [t('info.packing'), k ? dims(Math.round(k.w), Math.round(k.h)) : t('info.noFit'), !!k],
        [t('info.pockets'), where.length ? t('info.pocketsVal', { where, notches: nNotch }) : t('info.pocketsNone')],
        ...(state.cmax != null ? [[t('info.maxCorner'), mm(state.cmax)]] : []),
      ])));
  }

  /* --- Detalles plegables --- */
  const copy = el('button', { class: 'sm' }, t('info.copyJson'));
  copy.addEventListener('click', async (e) => {
    e.preventDefault();
    try { await navigator.clipboard.writeText(JSON.stringify(I, null, 2)); toast(t('info.copied')); }
    catch { toast(t('info.copyFailed'), { kind: 'err' }); }
  });
  more.append(fold('inner', t('info.innerTitle'),
    kv([
      [t('info.lxw'), dims(I.L, I.W), true],
      [t('info.cornerR'), mm(I.inner_corner_radius), true],
      [t('info.depths'), `${fmtN(I.baseDepth)} / ${mm(I.lidDepth)}`],
      [t('info.closedH'), mm(I.closedHeight), true],
      [t('info.chamfers'), `${fmtN(I.floorChamfer)} / ${mm(I.lidChamfer)}`],
      ...(I.cornerCut ? [[t('info.cornerCut'), mm(I.cornerCut)]] : []),
      ...(I.gridfinity ? [['Gridfinity', t('info.gfVal', { cells: I.gridfinity.cells, u: I.gridfinity.units }), true]] : []),
      ...(D.gfFoot ? [[t('info.gfFoot'), t('info.gfFootVal', { cols: D.gfFoot.cols, rows: D.gfFoot.rows, n: D.gfFeetCells.length })]] : []),
    ]),
    el('p', { class: 'small', style: 'margin-top:8px' }, t('info.ownInsert', { l: mm(I.L - 0.4), w: mm(I.W - 0.4), r: mm(I.inner_corner_radius), c: mm(I.floorChamfer) })),
    el('div', { class: 'right' }, copy)));

  const B = bed();
  more.append(fold('bed', t('info.bedTitle', { size: dims(B.x, B.y) }),
    kv(parts.map((p) => [`${pname(p)}${p.instances.length > 1 ? ' ×' + p.instances.length : ''}`, orientShort(p) +
      ((state.layout.fits[p.key].aids || []).length ? t('info.withAids') : '')])),
    ...tilted.map((p) => el('p', { class: 'small' }, t('info.tiltDetail', {
      name: pname(p), a: p.tilt.alpha, axis: p.tilt.axis, cut: fmtN(p.tilt.cut), contact: fmtN(p.tilt.contact), fins: p.tilt.finCount,
      pct: Math.round(100 * p.tilt.finVol / Math.max(1, p.tilt.wedgeVol)), ov: p.tilt.ovCount || 0 }))),
    el('p', { class: 'small', style: 'margin-top:8px' }, t('info.platesHint', { n: nPl, mode: plateModeText(state.layout.mode) })),
    kv(state.layout.plates.map((pl, k) => {
      const byId = Object.fromEntries(parts.map((p) => [p.key, p]));
      const tag = plateTag(state.layout, pl, byId);
      return [t('info.plateN', { n: k + 1 }) + (tag ? ` · ${tag}` : ''), plateContents(pl, byId)];
    }))));

  const fl = D.filament || {};
  more.append(fold('mech', t('info.mechTitle'),
    kv([
      [t('info.size'), has(`info.size.${D.cls}`, 'es') ? t(`info.size.${D.cls}`) : D.cls],
      [t('info.hinges'), t('info.hingesVal', { n: D.hinge.n, k: D.hinge.nk, len: mm(D.hinge.len) })],
      [t('info.latches'), t('info.latchesVal', { n: D.latch.n, w: mm(D.latchW) })],
      [t('info.hingePin'), fl.hinge ? t('info.pinFil', { n: fl.hingeQty, len: mm(fl.hinge) }) : t('info.pinPrinted', { d: mm(D.pinD) })],
      [t('info.latchPin'), fl.latch ? t('info.pinFil', { n: fl.latchQty, len: mm(fl.latch) }) : t('info.pinPrinted', { d: mm(D.latchPinD) })],
      ...(D.sealMode === 'tpu' ? [[t('info.gasket'), t('info.gasketTpu', { size: dims(D.gkw, D.gkh), c: Math.round(D.c * 100) })]]
        : D.sealMode === 'cord' ? [[t('info.gasket'), t('info.gasketCord', { d: mm(D.cordD), c: Math.round(D.c * 100) })], [t('info.groove'), t('info.grooveVal', { size: dims(D.gw, D.gd), fill: Math.round(D.fill * 100) })]]
          : [[t('info.seal'), t(D.sealMode === 'labyrinth' ? 'info.seal.labyrinth' : 'info.seal.simple')]]),
      ...covers.map(([n, O]) => [t('info.innerLatch', { side: n }), O.latch === 'magnet'
        ? t('info.innerLatch.magnet', { n: O.magnets.length, size: dims(O.magnet.d, O.magnet.h) }) : t('info.innerLatch.snap')]),
    ])));

  const hl = D.hullLine || [];
  more.append(fold('hull', t('info.hullTitle'),
    hl.length ? kv(hl.map((h) => [t('info.hullAt', { part: t(`part.${h.part}`), z: mm(h.z) }), t('info.hullVal', { drop: h.drop, how: t(`info.hull.${h.masked}`) }), h.masked !== 'no'])) : el('p', { class: 'small' }, t('info.hullNone')),
    el('p', { class: 'small', style: 'margin-top:8px' }, (D.snapped.length ? t('info.snapped', { list: D.snapped.map(tm).join(', ') }) : '') + t('info.slicerNote'))));

  more.append(fold('parts', t('info.partsTitle', { n: parts.length }),
    el('table', { class: 'parts' }, el('tbody', {}, parts.map((p) => el('tr', {},
      el('td', {}, el('span', { class: 'sw', style: `background:${partHex(p.id)}` }), `${pname(p)}${p.instances.length > 1 ? ` × ${p.instances.length}` : ''}`,
        el('div', { class: 'small' }, t(`mat.${p.id}`, null, p.material))),
      el('td', {}, `${fmtN((p.volume / 1000).toFixed(1))}${NB}${unitText('cm3')}`)))))));

  // Registro de la construcción (también descargable para depurar).
  const logBtn = el('button', { class: 'sm' }, t('info.logDownload'));
  logBtn.addEventListener('click', () => download(JSON.stringify({
    fecha: new Date().toISOString(), version: VERSION, parametros: state.P,
    objetos: state.objects.map((x) => ({ nombre: x.name, cantidad: x.qty, w: x.raw.w, h: x.raw.h })),
    logo: state.svgName || null, avisos: D.warn.map(tm), registro: D.log,
    piezas: parts.map((p) => ({ id: p.key, nombre: p.name, tri: p.tris, comp: p.components, vol: p.volume, estado: p.status, inclinada: p.tilt || null })),
  }, null, 2), t('file.log', { t: Date.now() }), 'application/json'));
  more.append(fold('log', t('info.logTitle'),
    el('pre', { class: 'log' }, (D.log || []).join('\n')), el('div', { class: 'right', style: 'margin-top:8px' }, logBtn),
    el('p', { class: 'small' }, `Rugged Box ${VERSION}`)));

  // Mosaicos: título + dato clave; abren su sección (una a la vez).
  const nObj = state.objects.reduce((s2, x) => s2 + x.qty, 0);
  const sub = {
    content: t('info.objectsVal', { n: nObj, types: state.objects.length }),
    inner: dims(I.L, I.W, I.closedHeight),
    bed: t('info.plates', { n: nPl }),
    mech: t('info.sub.mech', { h: D.hinge.n, l: D.latch.n }),
    hull: (D.hullLine || []).length ? t('info.sub.lines', { n: D.hullLine.length }) : t('info.sub.none'),
    parts: t('info.grams', { g: grams(parts) }),
    log: `${(D.log || []).length} · ${VERSION}`,
  };
  const secs = [...more.children].filter((d) => d.matches('details.fold'));
  const tileOf = new Map();
  for (const d of secs) {
    const tile = el('button', { class: 'tile', 'aria-expanded': String(d.open), 'data-sec': d.dataset.fold, onclick: () => {
      const open = !d.open;
      // El evento `toggle` llega después (asíncrono): el estado accesible se fija ya, en el mismo clic.
      for (const x of secs) { x.open = x === d && open; tileOf.get(x).setAttribute('aria-expanded', String(x.open)); }
    } }, el('span', { class: 'tt' }, d.querySelector('summary').textContent), el('span', { class: 'tv' }, sub[d.dataset.fold] ?? ''));
    tileOf.set(d, tile);
    d.addEventListener('toggle', () => tile.setAttribute('aria-expanded', String(d.open)));
    tiles.append(tile);
  }
}

/* ------------------------------------------------------------------ */
/*  Calibración de holguras (perfil persistente + test adaptativo)    */
/* ------------------------------------------------------------------ */
const srcText = (src) => t(`cal.src.${['test', 'derived', 'manual'].includes(src) ? src : 'default'}`);
const calName = (k) => t(`cal.name.${k}`);
const fmt = (v) => `${fmtN(v, 3)} mm`;

function calTag(k) {
  const src = activeProfile(state.calib).src[k];
  return el('span', { class: 'caltag ' + (src || 'def'), 'data-calk': k, title: t('cal.tagTitle') }, srcText(src));
}
function refreshCalTags() {
  const p = activeProfile(state.calib);
  for (const tg of document.querySelectorAll('[data-calk]')) {
    const src = p.src[tg.dataset.calk];
    t.className = 'caltag ' + (src || 'def');
    t.textContent = srcText(src);
  }
}

/** Holguras que usa la caja ACTUAL y que el perfil aún no ha medido. */
function unmeasured() {
  const p = activeProfile(state.calib);
  const keys = new Set(calibPlan(state.P, { mode: 'box' }).tests.map((t) => t.key));
  keys.add('axialGap');
  // El pasador impreso de esta caja depende de Ø3 y/o Ø5 (interpolado).
  if (keys.has('clearance')) { const D = derive(state.P); const d = Math.max(D.pinD, D.latchPinD); if (d > 3.01) keys.add('clearanceL'); if (Math.min(D.pinD, D.latchPinD) >= 5) keys.delete('clearance'); }
  return [...keys].filter((k) => p.src[k] !== 'test' && p.src[k] !== 'derived');
}

function calibControl() {
  const st = state.calib, p = activeProfile(st);
  const box = el('div', { class: 'calib' });

  // --- Perfil (impresora + material) ---
  const sel = el('select', { 'aria-label': t('cal.profile') },
    Object.entries(st.profiles).map(([id, q]) => el('option', { value: id, ...(id === st.active ? { selected: '' } : {}) }, q.name)));
  sel.addEventListener('change', () => { st.active = sel.value; saveProfiles(st); applyProfile(); state.calibMsg = null; buildParams(); schedule(); });
  const bNew = el('button', { class: 'sm', title: t('cal.newTitle'), onclick: async () => {
    const name = await sheet({ title: t('cal.newSheet'), message: t('cal.newSheetMsg'), input: t('cal.copyName', { name: p.name }), confirm: t('cal.create') });
    if (!name) return;
    addProfile(st, name, p); applyProfile(); buildParams(); schedule();
  } }, t('cal.new'));
  const bRen = el('button', { class: 'sm', onclick: async () => {
    const name = await sheet({ title: t('cal.renameSheet'), input: p.name, confirm: t('cal.renameOk') });
    if (!name) return;
    p.name = name; saveProfiles(st); buildParams();
  } }, t('cal.rename'));
  const bDel = Object.keys(st.profiles).length > 1 ? el('button', { class: 'sm danger', onclick: async () => {
    if (!await sheet({ title: t('cal.deleteSheet', { name: p.name }), message: t('cal.deleteMsg'), confirm: t('cal.deleteOk'), destructive: true })) return;
    removeProfile(st, st.active); applyProfile(); buildParams(); schedule();
  } }, t('cal.delete')) : null;
  box.append(el('div', { class: 'row calrow' }, sel, bNew, bRen, bDel));

  const missing = unmeasured();
  box.append(el('div', { class: 'small' },
    p.calibrated ? t('cal.calibrated', { date: fdate(p.calibrated) }) : t('cal.uncalibrated'),
    missing.length ? el('span', { class: 'warnTxt' }, t('cal.missing', { list: missing.map(calName).join(', ') })) : t('cal.allMeasured')));

  // --- Resultado de la última aplicación ---
  if (state.calibMsg) {
    const m = state.calibMsg;
    box.append(el('div', { class: 'callout ok calmsg' },
      el('strong', {}, m.changes.length ? t('cal.updated') : t('cal.noChange')),
      m.changes.length ? el('ul', {}, m.changes.map((c) => el('li', {}, t('cal.change', { name: calName(c.k), from: fmt(c.from), to: fmt(c.to), why: c.why })))) : null,
      m.retest ? el('div', { class: 'warnTxt' }, m.autoPlan
        ? t('cal.retestAuto', { ids: m.retestIds.join(', '), n: m.retestIds.length })
        : t('cal.retest')) : null,
      el('div', { class: 'right' }, el('button', { class: 'sm', onclick: () => { state.calibMsg = null; buildParams(); } }, t('ui.gotIt')))));
  }

  // --- Test ---
  if (!p.plan) {
    const fine = el('input', { type: 'checkbox', ...(p.calibrated ? { checked: '' } : {}) });
    const modeU = el('input', { type: 'radio', name: 'calmode', value: 'universal', checked: '' });
    const modeB = el('input', { type: 'radio', name: 'calmode', value: 'box' });
    const go = el('button', { class: 'sm primary', onclick: () => {
      const plan = calibPlan(state.P, { fine: fine.checked, mode: modeB.checked ? 'box' : 'universal' });
      plan.P = { ...state.P };
      p.plan = plan; p.choices = {}; saveProfiles(st);
      state.calibMsg = null;
      buildParams();
      showCalib();
    } }, t('cal.generate'));
    // Esta caja usa holguras que el perfil no ha medido: test solo de esas.
    const goMissing = missing.length && p.calibrated ? el('button', { class: 'sm', onclick: () => {
      const plan = calibPlan(state.P, { fine: fine.checked, mode: 'box', onlyKeys: missing });
      if (!plan.tests.length) { toast(t('cal.noTestFor')); return; }
      plan.P = { ...state.P };
      p.plan = plan; p.choices = {}; saveProfiles(st);
      state.calibMsg = null;
      buildParams();
      showCalib();
    } }, t('cal.onlyMissing', { list: missing.map(calName).join(', ') })) : null;
    box.append(
      el('p', { class: 'small' }, t('cal.intro')),
      el('label', { class: 'chk' }, modeU, t('cal.modeUniversal')),
      el('label', { class: 'chk' }, modeB, t('cal.modeBox')),
      el('label', { class: 'chk' }, fine, t('cal.fine')),
      el('div', { class: 'row' }, go, goMissing));
  } else {
    const plan = p.plan;
    const info = state.calibResult?.info;
    box.append(el('div', { class: 'small' },
      t('cal.planLine', { date: fdate(plan.created), summary: plan.summary, step: fmtN(plan.step, 3) }),
      info ? t('cal.planInfo', { g: info.grams, min: info.minutes, w: info.size[0], h: info.size[1] }) : ''));
    box.append(el('div', { class: 'row' },
      el('button', { class: 'sm', onclick: showCalib }, state.calibView ? t('cal.refresh') : t('cal.view3d')),
      el('button', { class: 'sm', onclick: downloadCalib }, t('ui.calDownload')),
      el('button', { class: 'sm danger', onclick: async () => {
        if (!await sheet({ title: t('cal.discardSheet'), message: t('cal.discardMsg'), confirm: t('cal.discardOk'), destructive: true })) return;
        p.plan = null; p.choices = {}; saveProfiles(st); hideCalib(); buildParams();
      } }, t('cal.discard'))));
    box.append(el('div', { class: 'small' }, t('cal.markBest')));
    for (const ts of plan.tests) {
      const name = 'cal_' + ts.id;
      const pre = ts.key === 'latchPre';
      const opt = (val, txt, title) => el('label', { class: 'calopt', title },
        el('input', { type: 'radio', name, value: String(val), ...(String(p.choices[ts.id]) === String(val) ? { checked: '' } : {}),
          onchange: () => { p.choices[ts.id] = val; saveProfiles(st); } }), txt);
      box.append(el('div', { class: 'caltest' },
        el('div', { class: 'lbl' }, el('strong', {}, `${ts.id} · ${tm(ts.label)}`)),
        el('div', { class: 'hint' }, tm(ts.how)),
        el('div', { class: 'calopts' },
          ts.variants.map((v) => opt(v.n, String(v.n), v.d ? t('cal.varHole', { d: fmtN(v.d, 3), v: fmtN(v.value, 3) }) : v.w ? t('cal.varSlot', { w: fmtN(v.w, 3), v: fmtN(v.value, 3) }) : t(pre ? 'cal.varPre' : 'cal.varTol', { v: fmtN(v.value, 3) }))),
          opt('tight', t(pre ? 'cal.tightPre' : 'cal.tight'), t(pre ? 'cal.tightPreTitle' : 'cal.tightTitle')),
          opt('loose', t(pre ? 'cal.loosePre' : 'cal.loose'), t(pre ? 'cal.loosePreTitle' : 'cal.looseTitle')))));
    }
    box.append(el('div', { class: 'row' }, el('button', { class: 'sm primary', onclick: () => {
      if (!Object.values(p.choices).some((c) => c != null && c !== '')) { toast(t('cal.markFirst')); return; }
      const res = applyResults(plan, p.choices, p.values);
      const choices = { ...p.choices };
      setFromTest(st, res, plan, choices);
      applyProfile();
      // Probetas fuera de rango: se genera solo de esas un test nuevo,
      // centrado en el valor ya desplazado (las demás no se reimprimen).
      if (res.retestIds && res.retestIds.length) {
        const again = calibPlan(state.P, { fine: plan.fine, mode: plan.mode, only: res.retestIds });
        if (again.tests.length) {
          again.P = { ...state.P };
          const q = activeProfile(st);
          q.plan = again; q.choices = {}; saveProfiles(st);
          res.autoPlan = true;
        }
      }
      state.calibMsg = res;
      hideCalib();
      buildParams();
      schedule();
    } }, t('cal.applyResults'))));
  }
  box.append(el('div', { class: 'row' }, el('button', { class: 'linkbtn', onclick: async () => {
    if (!await sheet({ title: t('cal.resetSheet'), message: t('cal.resetMsg', { name: p.name }), confirm: t('cal.resetOk'), destructive: true })) return;
    resetProfile(st); applyProfile(); state.calibMsg = null; buildParams(); schedule();
  } }, t('cal.reset'))));
  return box;
}

/** Construye las probetas y las muestra en el visor (con barra para volver). */
async function showCalib() {
  const p = activeProfile(state.calib);
  if (!p.plan) return;
  setStatus('ok', t('status.calBuilding'));
  const msg = await engine.calibration(p.plan.P || state.P, p.plan);
  if (!msg.ok) { setStatus('err', t('status.calFailed', { error: String(msg.error).split('\n')[0] })); console.error(msg.error); return; }
  state.calibResult = msg.r;
  state.calibView = true;
  viewer.setData(msg.r, computeLayout(msg.r), bed(), null);
  viewer.fit();
  const bar = $('#calbar');
  bar.hidden = false;
  state.calBarInfo = { g: msg.r.info.grams, min: msg.r.info.minutes, n: msg.r.parts.length };
  $('#calbarText').textContent = t('status.calBar', state.calBarInfo);
  setStatus('ok', t('status.calReady'));
  if (ui.tab === 'impresion') buildParams();
}

function hideCalib() {
  if (!state.calibView) return;
  state.calibView = false;
  $('#calbar').hidden = true;
  if (state.result) { viewer.setData(state.result, state.layout, bed(), contentPolys()); viewer.fit(); }
}

/** ZIP con el STL del test (todas las probetas colocadas) y el LEEME con la tabla. */
async function downloadCalib() {
  const p = activeProfile(state.calib);
  if (!p.plan) return;
  const msg = await engine.calibration(p.plan.P || state.P, p.plan);
  if (!msg.ok) { toast(t('cal.buildFailed', { error: String(msg.error).split('\n')[0] }), { kind: 'err' }); return; }
  const r = msg.r, B = bed();
  const meshes = r.parts.map((q) => {
    const xyz = transformVerts(q.mesh.vert, q.mesh.numProp, q.instances[0]);
    for (let i = 0; i < xyz.length; i += 3) { xyz[i] -= r.info.size[0] / 2; xyz[i + 1] -= r.info.size[1] / 2; }
    return { xyz, tri: q.mesh.tri };
  });
  const all = mergeMeshes(meshes);
  const lines = [...t('cal.readme', {
    profile: p.name, date: fdate(p.plan.created, true), summary: tm(p.plan.summary),
    g: r.info.grams, min: r.info.minutes, w: r.info.size[0], h: r.info.size[1], bx: B.x, by: B.y,
  })];
  for (const ts of p.plan.tests) {
    lines.push(`${ts.id} · ${tm(ts.label)}`, `   ${tm(ts.how)}`);
    for (const v of ts.variants) lines.push(t('cal.readmeVar', { n: v.n, d: v.d, w: v.w, v: v.value, cap: v.cap, pre: ts.key === 'latchPre' }));
    lines.push('');
  }
  lines.push(t('cal.readmeEnd'));
  const files = [
    { name: t('file.calStl'), data: stlBinary(all.xyz, all.tri, 'tolerance test') },
    { name: t('file.readme'), data: lines.join('\r\n') },
  ];
  download(zipStore(files), t('file.calZip', { name: p.name.replace(/[^\w.-]+/g, '_') }));
}

/* ------------------------------------------------------------------ */
/*  Exportación                                                       */
/* ------------------------------------------------------------------ */
async function finalBuild() {
  const { P, svg } = payload();
  const msg = await engine.final(P, svg);
  if (msg.superseded) throw new Error(t('export.superseded'));
  if (!msg.ok) throw new Error(msg.error);
  return msg.r;
}

/** Malla de una pieza en orientación de impresión, girada y centrada. */
function printMesh(p, angle) {
  const xyz = transformVerts(p.mesh.vert, p.mesh.numProp, p.print);
  const a = (angle * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity;
  for (let i = 0; i < xyz.length; i += 3) {
    const x = xyz[i], y = xyz[i + 1];
    xyz[i] = c * x - s * y; xyz[i + 1] = s * x + c * y;
    x0 = Math.min(x0, xyz[i]); x1 = Math.max(x1, xyz[i]);
    y0 = Math.min(y0, xyz[i + 1]); y1 = Math.max(y1, xyz[i + 1]);
    z0 = Math.min(z0, xyz[i + 2]);
  }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  for (let i = 0; i < xyz.length; i += 3) { xyz[i] -= cx; xyz[i + 1] -= cy; xyz[i + 2] -= z0; }
  // Ayudas (orejas, aletas): misma rotación y desplazamiento que la pieza.
  const aids = (p.aids || []).map((ad) => {
    const v = transformVerts(ad.mesh.vert, ad.mesh.numProp, IDENT);
    for (let i = 0; i < v.length; i += 3) {
      const x = v[i], y = v[i + 1];
      v[i] = c * x - s * y - cx; v[i + 1] = s * x + c * y - cy; v[i + 2] -= z0;
    }
    return { xyz: v, tri: ad.mesh.tri };
  });
  return { xyz, tri: p.mesh.tri, w: x1 - x0, h: y1 - y0, aids };
}
const IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

/** Nombre de archivo de una pieza, en el idioma de la interfaz. */
const fileName = (p) => t(`file.${p.id}`) + (p.id === 'orgPanel' && p.side === 'base' ? t('file.baseSuffix') : '') + (p.key !== p.id ? '_' + (Number(p.key.replace(/\D/g, '')) + 1) : '');

async function exportZip() {
  try {
    const r = await finalBuild();
    const layout = computeLayout(r);
    const files = [];
    for (const p of r.parts) {
      const m = printMesh(p, layout.fits[p.key].angle);
      const dir = t('file.partsDir');
      files.push({ name: `${dir}/${fileName(p)}_x${p.instances.length}.stl`, data: stlBinary(m.xyz, m.tri, p.id) });
      if (m.aids.length) {
        if (state.P.aidsInPart) {
          // Pieza + ayudas en un único STL, ya colocadas para imprimir.
          const all = mergeMeshes([{ xyz: m.xyz, tri: m.tri }, ...m.aids]);
          files[files.length - 1] = { name: `${dir}/${fileName(p)}_x${p.instances.length}${t('file.withSupports')}.stl`, data: stlBinary(all.xyz, all.tri, p.id) };
        } else {
          const ag = mergeMeshes(m.aids);
          files.push({ name: `${dir}/${fileName(p)}${t('file.aids')}.stl`, data: stlBinary(ag.xyz, ag.tri, p.id + ' aids') });
        }
      }
    }
    const B = bed();
    const byId = Object.fromEntries(r.parts.map((p) => [p.key, p]));
    layout.plates.forEach((pl, k) => {
      const place = (src, it) => {
        const a = (it.angle * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
        for (let i = 0; i < src.length; i += 3) {
          const x = src[i], y = src[i + 1];
          src[i] = c * x - s * y + it.tx - B.x / 2;
          src[i + 1] = s * x + c * y + it.ty - B.y / 2;
        }
        return src;
      };
      const meshes = pl.items.flatMap((it) => {
        const p = byId[it.partId];
        const out = [{ xyz: place(transformVerts(p.mesh.vert, p.mesh.numProp, p.print), it), tri: p.mesh.tri }];
        for (const ad of p.aids || []) out.push({ xyz: place(transformVerts(ad.mesh.vert, ad.mesh.numProp, IDENT), it), tri: ad.mesh.tri });
        return out;
      });
      const mg = mergeMeshes(meshes);
      const tag = plateTag(layout, pl, byId);
      files.push({ name: `${t('file.platesDir')}/${t('file.plate', { n: k + 1 })}${tag ? '_' + tagSlug(tag) : ''}.stl`, data: stlBinary(mg.xyz, mg.tri, `plate ${k + 1}`) });
    });
    files.push({ name: t('file.readme'), data: readme(r, layout) });
    files.push({ name: t('file.params'), data: JSON.stringify(configData(), null, 2) });
    files.push({ name: t('file.inner'), data: JSON.stringify(r.D.inner, null, 2) });
    const I = r.D.inner;
    const zipName = `rugged-box_${I.L}x${I.W}x${I.closedHeight}.zip`;
    download(zipStore(files), zipName);
    toast(t('export.done', { zip: zipName, n: r.parts.length }));
    return true;
  } catch (e) {
    toast(t('export.failed', { error: String(e.message).split('\n')[0] }), { kind: 'err' });
    return false;
  }
}

function orientText(f, p) {
  if (p.tilt) return t('readme.orient.tilted', { a: p.tilt.alpha, axis: p.tilt.axis, cut: p.tilt.cut, contact: p.tilt.contact, fins: p.tilt.finCount,
    vol: (p.tilt.finVol / 1000).toFixed(1), pct: Math.round(100 * p.tilt.finVol / Math.max(1, p.tilt.wedgeVol)) });
  if (!f.ok) return t('readme.orient.noFit');
  return modeText(f) + ((p.aids || []).length ? ' + ' + p.aids.map((a) => tm(a.label) || a.name).join(', ') : '');
}

function readme(r, layout) {
  const D = r.D;
  const fl = D.filament || {};
  const orgs = [['lid', D.org], ['base', D.orgB]].filter(([, O]) => O && O.has);
  const mags = orgs.filter(([, O]) => O.latch === 'magnet');
  const L = (x) => (Array.isArray(x) ? x : [x]);            // una clave puede dar varias líneas
  // Lo que hay que tener además de lo impreso.
  const extra = [];
  if (mags.length) extra.push(t('readme.extra.magnets', { n: 2 * mags.reduce((s, [, O]) => s + O.magnets.length, 0), d: mags[0][1].magnet.d, h: mags[0][1].magnet.h }));
  if (D.cord) extra.push(t('readme.extra.cord', { len: D.cord.length }));
  if (fl.hinge) extra.push(t('readme.extra.hinge', { n: fl.hingeQty, len: fl.hinge }));
  if (fl.latch) extra.push(t('readme.extra.latch', { n: fl.latchQty, len: fl.latch }));
  const lines = [
    t('readme.title'),
    '='.repeat(50), '',
    t('readme.made', { v: VERSION }),
    t('readme.inner', { l: D.inner.L, w: D.inner.W, h: D.inner.closedHeight, r: D.inner.inner_corner_radius }),
    t('readme.outer', { l: D.outerL, w: D.outerW, h: D.outerH }), '',
    t('readme.parts'),
    ...r.parts.map((p) => `  - ${pname(p)} × ${p.instances.length}  [${t(`mat.${p.id}`, null, p.material)}]  → ${orientText(layout.fits[p.key], p)}`),
    '',
    ...(() => {
      // Solo los colores elegidos: los originales son los de la app, no un filamento.
      const ch = parseColors(state.P.partColors);
      const gs = [...new Set(r.parts.map((p) => partGroup(p.id)))].filter((g) => ch[g]);
      return gs.length ? [t('readme.colors'), ...gs.map((g) => `  - ${t(`show.${g}`)}: ${colorText(ch[g])}`), ''] : [];
    })(),
    t('readme.plates', { mode: plateModeText(layout.mode) }),
    ...(() => {
      const byId = Object.fromEntries(r.parts.map((p) => [p.key, p]));
      return layout.plates.map((pl, k) => { const tag = plateTag(layout, pl, byId); return `  - ${t('file.plate', { n: k + 1 })}${tag ? '_' + tagSlug(tag) : ''}.stl: ${plateContents(pl, byId)}`; });
    })(),
    '',
    ...(extra.length ? [t('readme.extra'), ...extra, ''] : []),
    t('readme.settings'),
    t('readme.s.body', { lh: D.lh, lw: D.lw, t: D.t, lines: Math.round(D.t / D.lw) }),
    ...L(t('readme.s.shrink')),
    ...L(t('readme.s.aids')),
    t('readme.s.latch'),
    t('readme.s.pins'),
    ...(D.sealMode === 'tpu' ? [t('readme.s.gasket')] : []),
    ...(orgs.length ? [t('readme.s.innerLids')] : []),
    t('readme.s.lid'),
    t('readme.s.noSupports', { mm: D.maxBridge ?? 10 }), '',
    ...(D.eco ? [t('readme.eco'),
      t('readme.eco.changes', { list: D.ecoChanges.map(tm).join(', ') || t('info.eco.none') }),
      ...ecoSlicer(D).map(([k, v]) => `  - ${k}: ${v}.`),
      t('readme.eco.mech'), ''] : []),
    t('readme.assembly'),
    ...(D.sealMode === 'tpu' ? [t('readme.a.tpu')]
      : D.cord ? L(t('readme.a.cord', { len: D.cord.length, gw: D.gw, c: Math.round(D.c * 100) }))
        : [t('readme.a.noGasket')]),
    ...L(t('readme.a.hinge')),
    t('readme.a.latch'),
  ];
  if (orgs.length) {
    lines.push(...L(t('readme.a.innerLids', { sides: orgs.map(([n]) => t(`sideShort.${n}`)) })));
    if (mags.length) lines.push(...L(t('readme.a.magnets', { d: mags[0][1].magnet.d, h: mags[0][1].magnet.h })));
  }
  const sideTxt = (x, s) => t(Math.abs(x) < 1e-6 ? (s < 0 ? 'readme.side.left' : 'readme.side.right') : s * x < 0 ? 'readme.side.center' : 'readme.side.end');
  if (!fl.latch && D.latch.headSide) lines.push(t('readme.a.latchSide', { sides: D.latch.xs.map((x, i) => sideTxt(x, D.latch.headSide[i])).filter((v, i, a) => a.indexOf(v) === i).join(' / ') }));
  if (fl.hinge) lines.push(t('readme.a.filHinge', { n: fl.hingeQty, len: fl.hinge }));
  if (fl.latch) lines.push(t('readme.a.filLatch', { n: fl.latchQty, len: fl.latch }));
  if (fl.hinge || fl.latch) lines.push(...L(t('readme.a.caps', { hc: D.holeComp ?? 0.15 })));
  if (D.stack) lines.push(t('readme.a.stack'));
  if (D.gfStack) lines.push(t('readme.a.gfStack', { n: D.gfFeetCells.length, pegs: D.gsPegs.length, parts: D.gsPieces }));
  if (D.gfPlate) lines.push(t('readme.a.gf', { nx: D.inner.gridfinity.nx, ny: D.inner.gridfinity.ny, u: D.inner.gridfinity.units }));
  if (D.warn.length) lines.push('', t('readme.warnings'), ...D.warn.map((w) => '  ! ' + tm(w)));
  return lines.join('\r\n');
}

async function exportSingles() {
  // Hoja propia: se crea al abrir y se elimina al cerrar (no deja nada en
  // memoria: las mallas de calidad final solo viven mientras está abierta).
  const dlg = document.body.appendChild(el('dialog', { class: 'sheet', 'aria-label': t('stl.dialog') }));
  dlg.addEventListener('close', () => dlg.remove());
  const close = () => el('div', { class: 'btns' }, el('button', { class: 'primary', onclick: () => dlg.close() }, t('ui.done')));
  dlg.append(el('h3', {}, t('stl.title')), el('p', {}, t('stl.building')));
  dlg.showModal();
  try {
    const r = await finalBuild();
    if (!dlg.isConnected) return;                 // se cerró mientras se generaba
    const layout = computeLayout(r);
    dlg.innerHTML = '';
    const list = el('div', { class: 'list' });
    for (const p of r.parts) {
      list.append(el('div', {},
        el('span', {}, `${pname(p)}${p.instances.length > 1 ? ` × ${p.instances.length}` : ''}`),
        el('button', { class: 'sm', 'aria-label': t('stl.download', { name: pname(p) }), onclick: () => {
          const m = printMesh(p, layout.fits[p.key].angle);
          const all = state.P.aidsInPart && m.aids.length ? mergeMeshes([{ xyz: m.xyz, tri: m.tri }, ...m.aids]) : m;
          download(stlBinary(all.xyz, all.tri, p.id), `${fileName(p)}.stl`, 'model/stl');
        } }, t('ui.download'))));
    }
    dlg.append(el('h3', {}, t('stl.title')), el('p', {}, t('stl.ready')), list, close());
  } catch (e) {
    dlg.innerHTML = '';
    dlg.append(el('h3', {}, t('stl.failed')), el('p', {}, String(e.message).split('\n')[0]), close());
  }
}

/* ------------------------------------------------------------------ */
/*  Menús emergentes: «Mostrar» (suelo y piezas) y «Configuración»    */
/* ------------------------------------------------------------------ */
/*
 * Botón con popovertarget + popover nativo: el navegador se ocupa de abrir y
 * cerrar (clic fuera, Esc) y de devolver el foco al botón. El contenido se
 * crea al abrir y se elimina al cerrar; las flechas recorren las opciones.
 */
function placeMenu(btn, menu) {
  const r = btn.getBoundingClientRect(), m = menu.getBoundingClientRect();
  const left = Math.min(innerWidth - m.width - 8, Math.max(8, r.left + r.width / 2 - m.width / 2));
  const up = r.top - m.height - 8, down = r.bottom + 8;
  // En la barra del visor (abajo) se abre hacia arriba; en la cabecera, hacia abajo.
  const top = btn.closest('.toolbar') ? (up >= 8 ? up : down) : (down + m.height <= innerHeight - 8 ? down : Math.max(8, up));
  menu.style.left = `${Math.round(left)}px`; menu.style.top = `${Math.round(top)}px`;
}
function menuFor(btn, menu, fill) {
  menu.addEventListener('beforetoggle', (e) => { if (e.newState === 'open') fill(); });
  menu.addEventListener('toggle', (e) => {
    const open = e.newState === 'open';
    btn.setAttribute('aria-expanded', String(open));
    if (open) { placeMenu(btn, menu); menu.querySelector('input, button')?.focus(); } else menu.replaceChildren();
  });
  menu.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const items = [...menu.querySelectorAll('input, button')];
    const i = items.indexOf(document.activeElement);
    items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
    e.preventDefault();
  });
}
/** Fila con interruptor (estilo Centro de control: el estado se ve en el propio interruptor). */
function menuSwitch(label, on, onChange, color) {
  const cb = el('input', { type: 'checkbox', class: 'switch', role: 'switch', ...(on ? { checked: '' } : {}) });
  const row = el('label', { class: 'menu-row' + (on ? '' : ' off') }, color ? el('span', { class: 'sw', style: `background:${color}` }) : null, el('span', { class: 'lbl' }, label), cb);
  cb.addEventListener('change', () => { row.classList.toggle('off', !cb.checked); onChange(cb.checked); });
  return row;
}

/* --- Mostrar: suelo y piezas --- */
const GROUPS = ['base', 'lid', 'latch', 'gasket', 'pins', 'insert', 'insertLid', 'orgPanel'];
/** Grupos de piezas del modelo actual, en orden de montaje. */
const shownGroups = () => { const parts = state.result?.parts || []; return GROUPS.filter((g) => parts.some((p) => partGroup(p.id) === g)); };
function setHidden(list) {
  ui.hidden = list; saveUi();
  viewer.setHidden(list);
  updateShowBtn();
}
function updateShowBtn() {
  const n = shownGroups().filter((g) => ui.hidden.includes(g)).length;
  // Botón de icono: el número de piezas ocultas va en su insignia y en su nombre.
  $('#btnShowText').textContent = n ? String(n) : '';
  $('#btnShow').setAttribute('aria-label', n ? t('ui.showHidden', { n }) : t('ui.show'));
}
function fillShowMenu() {
  const m = $('#showMenu');
  m.replaceChildren(menuSwitch(t('ui.ground'), ui.grid !== false, (v) => { ui.grid = v; saveUi(); viewer.setGrid(v); updateShowBtn(); }));
  const groups = shownGroups();
  // «Mostrar todas» solo cuando hay algo oculto (aparece y desaparece al momento).
  const sep = el('hr'), all = el('button', { class: 'menu-item', onclick: () => {
    setHidden([]); fillShowMenu(); placeMenu($('#btnShow'), m); m.querySelector('input')?.focus();
  } }, t('ui.showAll'));
  const sync = () => { sep.hidden = all.hidden = !groups.some((g) => ui.hidden.includes(g)); };
  if (groups.length) {
    m.append(el('hr'), el('div', { class: 'menu-sub' }, t('ui.parts')));
    for (const g of groups) {
      const p = state.result.parts.find((x) => partGroup(x.id) === g);
      m.append(menuSwitch(t(`show.${g}`), !ui.hidden.includes(g),
        (v) => { setHidden(v ? ui.hidden.filter((x) => x !== g) : [...ui.hidden, g]); sync(); }, partHex(p.id)));
    }
  }
  m.append(sep, all);
  sync();
}
menuFor($('#btnShow'), $('#showMenu'), fillShowMenu);

/* --- Configuración: guardar y abrir la caja (ajustes, objetos y logo) --- */
// La calibración no viaja: es de la impresora (perfil propio), no de la caja.
const CONFIG_KIND = 'rugged-box-config';
function configData() {
  const params = {};
  for (const [k, v] of Object.entries(state.P)) if (!CAL_KEYS.includes(k)) params[k] = v;
  return { kind: CONFIG_KIND, version: VERSION, params,
    objects: state.objects.map(({ name, text, qty }) => ({ name, text, qty })),
    logo: state.svgText ? { name: state.svgName, text: state.svgText } : null };
}
function exportConfig() {
  const name = t('file.config', { l: fmtFile(state.P.innerL), w: fmtFile(state.P.innerW) });
  download(JSON.stringify(configData(), null, 2), name, 'application/json');
  toast(t('config.saved', { name }));
}
const fmtFile = (v) => Math.round(v);
/** Lee un archivo de configuración (o el parámetros.json de un ZIP) y lo aplica; se puede deshacer. */
async function importConfig(file) {
  let o = null;
  try { o = JSON.parse(await file.text()); } catch { o = null; }
  const own = o && o.kind === CONFIG_KIND;
  const raw = own ? o.params : o;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) { toast(t('config.badFile', { name: file.name }), { kind: 'err' }); return; }
  const saved = migrate(raw);
  const P = { ...DEFAULTS };
  let n = 0;
  for (const k of Object.keys(DEFAULTS)) {
    if (k in saved && !CAL_KEYS.includes(k) && typeof saved[k] === typeof DEFAULTS[k]) { P[k] = saved[k]; n++; }
  }
  if (!n) { toast(t('config.badFile', { name: file.name }), { kind: 'err' }); return; }
  // Objetos y logo (solo en el formato propio; un parámetros.json no los trae).
  const objects = [], skipped = [];
  for (const x of own && Array.isArray(o.objects) ? o.objects : []) {
    try { objects.push({ name: String(x.name), text: String(x.text), qty: Math.max(1, Math.min(50, Math.round(Number(x.qty) || 1))), raw: parseContentSVG(String(x.text)) }); }
    catch { skipped.push(String(x?.name ?? '?')); }
  }
  let logo = null;
  if (own && o.logo?.text) { try { logo = { raw: parseSVG(String(o.logo.text)), text: String(o.logo.text), name: String(o.logo.name || '') }; } catch { skipped.push(String(o.logo.name || 'SVG')); } }
  const prev = { objects: state.objects, raw: state.svgRaw, text: state.svgText, name: state.svgName };
  const setContent = (objs, lg) => {
    state.objects = objs; saveObjects();
    state.svgRaw = lg?.raw ?? null; state.svgText = lg?.text ?? ''; state.svgName = lg?.name ?? '';
    if (state.svgText) safeSet(STORE_SVG, JSON.stringify({ name: state.svgName, text: state.svgText })); else safeDel(STORE_SVG);
  };
  remember();
  state.P = P;
  syncGfGrid();
  applyProfile();                       // las tolerancias siguen siendo las de la impresora
  if (own) setContent(objects, logo);
  buildParams(); runPack(true); schedule(); persistSoon();
  toast(t('config.loaded', { name: file.name, skipped: skipped.length }), { action: t('ui.undo'), onAction: () => {
    if (own) setContent(prev.objects, prev);
    undo();
  } });
}
async function copyLink() {
  const url = location.href.split('#')[0] + '#' + encodeURIComponent(JSON.stringify(diffFromDefaults()));
  try { await navigator.clipboard.writeText(url); toast(t('config.linkCopied')); }
  catch { toast(t('config.linkFailed'), { kind: 'err' }); }
}
/* --- Mis cajas: configuraciones guardadas en este navegador --- */
const STORE_BOXES = 'ruggedbox.boxes.v1';
const BOXES_MAX = 24;
const loadBoxes = () => { try { const l = JSON.parse(safeGet(STORE_BOXES) || '[]'); return Array.isArray(l) ? l : []; } catch { return []; } };
const saveBoxes = (l) => safeSet(STORE_BOXES, JSON.stringify(l.slice(0, BOXES_MAX)));
async function saveToBoxes() {
  const name = await sheet({ title: t('boxes.saveTitle'), message: t('boxes.saveBody'), confirm: t('boxes.save'), input: t('boxes.defaultName', { l: fmtFile(state.P.innerL), w: fmtFile(state.P.innerW) }) });
  if (!name) return;
  const list = loadBoxes().filter((b) => b.name !== name);
  list.unshift({ name, date: Date.now(), data: configData() });
  saveBoxes(list);
  toast(t('boxes.saved', { name, n: Math.min(list.length, BOXES_MAX) }));
}
function openBox(b) {
  importConfig(new File([JSON.stringify(b.data)], b.name + '.json'));
}
function removeBox(i) {
  const list = loadBoxes();
  const [b] = list.splice(i, 1);
  saveBoxes(list);
  toast(t('boxes.removed', { name: b.name }), { action: t('ui.undo'), onAction: () => { const l = loadBoxes(); l.splice(Math.min(i, l.length), 0, b); saveBoxes(l); } });
}

/* --- Restablecer la caja (no pregunta: se puede deshacer) --- */
function resetBox() {
  if (snapshot() === JSON.stringify(Object.fromEntries(Object.entries(DEFAULTS).filter(([k]) => !CAL_KEYS.includes(k))))) { toast(t('reset.already')); return; }
  remember();
  state.P = { ...DEFAULTS };
  applyProfile();                     // la calibración de la impresora se conserva
  safeDel(STORE);
  try { history.replaceState(null, '', location.pathname); } catch { /* límite del navegador */ }
  buildParams();
  runPack(true);
  schedule();
  toast(t('reset.done'), { action: t('ui.undo'), onAction: undo });
}

/* --- Ocultar el inspector: la caja a toda la ventana --- */
function setInspector(on) {
  ui.inspector = on; saveUi();
  document.body.classList.toggle('no-inspector', !on);
  $('#btnInspector').setAttribute('aria-pressed', String(on));
}
function focusSearch() {
  if (!ui.inspector) setInspector(true);
  const s = $('#search');
  s?.focus(); s?.select();
}

/* --- Más: abrir y guardar, mis cajas, exportación, apariencia, idioma y atajos --- */
const configFile = el('input', { type: 'file', accept: '.json,application/json', hidden: '' });
configFile.addEventListener('change', () => { const f = configFile.files[0]; configFile.value = ''; if (f) importConfig(f); });
document.body.append(configFile);
function fillMoreMenu() {
  const m = $('#moreMenu');
  const item = (id, text, fn, extra) => el('button', { class: 'menu-item', id, onclick: () => { m.hidePopover(); fn(); } }, el('span', { class: 'txt' }, text), extra ? el('kbd', {}, extra) : null);
  const mod = IS_MAC ? '⌘' : 'Ctrl+';
  const boxes = loadBoxes();
  const boxRows = boxes.map((b, i) => el('div', { class: 'menu-line' },
    el('button', { class: 'menu-item', onclick: () => { m.hidePopover(); openBox(b); } }, el('span', { class: 'txt' }, b.name, el('small', {}, fdate(b.date, true)))),
    el('button', { class: 'icon plain sm', title: t('boxes.remove', { name: b.name }), 'aria-label': t('boxes.remove', { name: b.name }), onclick: () => { removeBox(i); fillMoreMenu(); placeMenu($('#btnMore'), m); m.querySelector('button')?.focus(); } }, '×')));
  // Apariencia: segmentos (automática, clara, oscura).
  const theme = el('div', { class: 'seg', role: 'radiogroup', 'aria-label': t('ui.appearance') }, THEMES.map((th) => el('button', {
    class: (ui.theme || 'auto') === th ? 'on' : '', role: 'radio', 'aria-checked': String((ui.theme || 'auto') === th),
    onclick: () => { ui.theme = th; saveUi(); applyTheme(); fillMoreMenu(); m.querySelector('.seg .on')?.focus(); } }, t(`ui.theme.${th}`))));
  const langSel = el('select', { id: 'lang', class: 'lang', 'aria-label': t('ui.language') }, langs().map(({ code, name }) => el('option', { value: code, ...(code === lang() ? { selected: '' } : {}) }, name)));
  langSel.addEventListener('change', () => setLang(langSel.value));
  m.replaceChildren(
    item('mOpen', t('config.open'), () => configFile.click(), mod + 'O'),
    item('mSave', t('config.save'), exportConfig, mod + 'S'),
    item('mLink', t('config.copyLink'), copyLink),
    el('hr'),
    el('div', { class: 'menu-sub' }, t('boxes.title')),
    ...boxRows,
    item('mBoxSave', t('boxes.saveItem'), saveToBoxes),
    el('hr'),
    item('mStl', t('ui.stlPerPart') + '…', exportSingles),
    item('mReset', t('ui.resetBox'), resetBox),
    el('hr'),
    el('div', { class: 'menu-field' }, el('span', { class: 'lbl' }, t('ui.appearance')), theme),
    el('div', { class: 'menu-field' }, el('span', { class: 'lbl' }, t('ui.language')), langSel),
    menuSwitch(t('ui.allAdvanced'), !!ui.expert, (v) => { ui.expert = v; saveUi(); buildParams(); }),
    item('mKeys', t('keys.title'), showShortcuts, '?'),
    el('hr'), el('div', { class: 'menu-note' }, t('config.note')));
}
menuFor($('#btnMore'), $('#moreMenu'), fillMoreMenu);

/* --- Vistas estándar --- */
const VIEWS = ['iso', 'front', 'top', 'right', 'back', 'left'];
function fillViewsMenu() {
  const m = $('#viewsMenu');
  m.replaceChildren(el('div', { class: 'menu-sub' }, t('views.title')),
    ...VIEWS.map((v, i) => el('button', { class: 'menu-item', onclick: () => { m.hidePopover(); viewer.fit(v); } }, el('span', { class: 'txt' }, t(`views.${v}`)), i ? null : el('kbd', {}, '0'))));
}
menuFor($('#btnViews'), $('#viewsMenu'), fillViewsMenu);

/* --- Atajos de teclado (hoja) --- */
function showShortcuts() {
  const mod = IS_MAC ? '⌘' : 'Ctrl+';
  const rows = [
    [mod + 'Z', t('ui.undo')], [IS_MAC ? '⇧⌘Z' : t('keys.redoWin'), t('ui.redo')],
    [mod + 'K', t('ui.searchTitle')], [mod + 'E', t('ui.export')], [mod + 'S', t('config.save')], [mod + 'O', t('config.open')],
    [IS_MAC ? '⌥⌘I' : 'Ctrl+Alt+I', t('ui.inspectorTitle')],
    ['1 · 2 · 3', t('keys.views')], ['F', t('ui.fit')], ['0', t('views.iso')],
    ['I', t('ui.interior')], ['X', t('ui.section')], ['G', t('ui.ground')], ['?', t('keys.title')],
    [t('keys.arrows'), t('keys.arrowsDo')],
  ];
  const dlg = document.body.appendChild(el('dialog', { class: 'sheet', 'aria-label': t('keys.title') }));
  dlg.addEventListener('close', () => dlg.remove());
  const done = el('button', { class: 'primary', onclick: () => dlg.close() }, t('ui.done'));
  dlg.append(el('h3', {}, t('keys.title')),
    el('dl', { class: 'keys' }, rows.map(([k, v]) => el('div', {}, el('dt', {}, el('kbd', {}, k)), el('dd', {}, v)))),
    el('div', { class: 'btns' }, done));
  dlg.showModal();
  done.focus();
}

/* --- Organizar las placas (vista «Placas») --- */
const PLATE_ITEM = (() => { for (const g of SCHEMA) for (const it of g.items) if (it.k === 'plateMode') return [g, it]; return null; })();
const plateModeLabel = () => itemText(PLATE_ITEM[0], PLATE_ITEM[1]);
const plateModeText = (v) => optionText(PLATE_ITEM[0], PLATE_ITEM[1], v, Object.fromEntries(PLATE_ITEM[1].options)[v]);
function updatePlatesBtn() {
  $('#btnPlatesText').textContent = plateModeText(state.P.plateMode || 'compact');
}
function fillPlatesMenu() {
  const m = $('#platesMenu');
  const cur = state.P.plateMode || 'compact';
  m.replaceChildren(
    el('div', { class: 'menu-sub' }, t('plates.menu')),
    ...PLATE_MODES.map((v) => el('button', { class: 'menu-item radio', role: 'menuitemradio', 'aria-checked': String(v === cur), onclick: () => {
      m.hidePopover();
      if (v === cur) return;
      setParam('plateMode', v);
      controls.plateMode?.set(v);
      updatePlatesBtn();
    } },
    el('span', { class: 'ck', 'aria-hidden': 'true' }, '✓'),
    el('span', { class: 'txt' }, plateModeText(v), el('small', {}, t(`plates.d.${v}`))))),
    el('hr'), el('div', { class: 'menu-note' }, t('plates.note')));
}
menuFor($('#btnPlates'), $('#platesMenu'), fillPlatesMenu);

/* --- Colores: paleta sencilla y control total --- */
/** Nombre de un color: el de la paleta («Rojo») o su código («#3a7bd5»). */
const colorText = (hex) => { const k = paletteKey(hex); return k ? t(`color.${k}`) : normHex(hex); };
function updateColorsBtn() {
  const n = Object.keys(parseColors(state.P.partColors)).length;
  $('#btnColorsText').textContent = n ? String(n) : '';
  $('#btnColors').setAttribute('aria-label', n ? t('colors.btnN', { n }) : t('colors.btn'));
}
function setPartColor(g, hex) {
  const o = parseColors(state.P.partColors);
  if (hex) o[g] = hex; else delete o[g];
  const v = serializeColors(o);
  if (v !== state.P.partColors) setParam('partColors', v);
}
function fillColorsMenu() {
  const m = $('#colorsMenu');
  const groups = shownGroups();
  const cur = parseColors(state.P.partColors);
  const adv = !!ui.colorAdv;
  const rows = groups.map((g) => {
    const name = t(`show.${g}`);
    const base = BASE_COLORS[g];
    // «Original» primero y luego la paleta; el marcado es el color actual.
    const opts = [['original', base], ...PALETTE];
    const now = cur[g] || base;
    const sw = opts.map(([k, hex]) => {
      const on = k === 'original' ? !cur[g] : cur[g] === hex;
      return el('button', { class: 'cswatch', role: 'radio', 'aria-checked': String(on), title: k === 'original' ? t('colors.original') : t(`color.${k}`),
        'aria-label': k === 'original' ? t('colors.original') : t(`color.${k}`), 'data-g': g, 'data-k': k, style: `--c:${hex}`,
        onclick: () => { setPartColor(g, k === 'original' ? null : hex); refill(g, k); } });
    });
    const row = el('div', { class: 'color-row' },
      el('div', { class: 'color-name' }, el('span', { class: 'sw', style: `background:${now}` }), el('span', { class: 'lbl' }, name),
        adv ? null : el('span', { class: 'color-val' }, cur[g] ? colorText(cur[g]) : t('colors.original'))),
      el('div', { class: 'palette', role: 'radiogroup', 'aria-label': name }, sw));
    if (adv) {
      // Control total: selector del sistema y código hexadecimal, los dos el mismo valor.
      const pick = el('input', { type: 'color', value: now, 'aria-label': t('colors.custom', { part: name }) });
      const hexIn = el('input', { type: 'text', class: 'hex', value: now, maxlength: '7', spellcheck: 'false', 'aria-label': t('colors.hex', { part: name }) });
      const live = (hex) => {
        row.querySelector('.sw').style.background = hex;
        for (const b of row.querySelectorAll('.cswatch')) b.setAttribute('aria-checked', String(b.dataset.k === 'original' ? hex === base : PALETTE.some(([k, h]) => k === b.dataset.k && h === hex)));
      };
      pick.addEventListener('input', () => { hexIn.value = pick.value; live(pick.value); setPartColor(g, pick.value === base ? null : pick.value); });
      hexIn.addEventListener('input', () => {
        const hex = normHex(hexIn.value);
        hexIn.classList.toggle('bad', !hex);
        if (!hex) return;
        pick.value = hex; live(hex); setPartColor(g, hex === base ? null : hex);
      });
      hexIn.addEventListener('blur', () => { hexIn.value = pick.value; hexIn.classList.remove('bad'); });
      row.append(el('div', { class: 'color-adv' }, pick, hexIn));
    }
    return row;
  });
  const reset = el('button', { class: 'menu-item', onclick: () => { setParam('partColors', ''); refill(); } }, t('colors.reset'));
  reset.hidden = !Object.keys(cur).length;
  m.replaceChildren(
    el('div', { class: 'menu-sub' }, t('colors.menu')),
    ...(rows.length ? rows : [el('div', { class: 'menu-note' }, t('colors.none'))]),
    el('hr'),
    menuSwitch(t('colors.adv'), adv, (v) => { ui.colorAdv = v; saveUi(); refill(); }),
    reset,
    el('div', { class: 'menu-note' }, t('colors.note')));
  // Rehace el menú abierto sin perder el foco (la muestra o el interruptor que se tocó).
  function refill(g, k) {
    const focus = g ? `.cswatch[data-g="${g}"][data-k="${k}"]` : 'input[role=switch]';
    fillColorsMenu();
    placeMenu($('#btnColors'), m);
    m.querySelector(focus)?.focus();
  }
}
menuFor($('#btnColors'), $('#colorsMenu'), fillColorsMenu);

/* ------------------------------------------------------------------ */
/*  Barra del visor                                                   */
/* ------------------------------------------------------------------ */
$('#modeSeg').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  for (const x of $('#modeSeg').children) { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', String(x === b)); }
  viewer.setMode(b.dataset.mode);
  // "Abrir" solo tiene sentido con la caja montada: se muestra lo que aplica.
  $('#openWrap').hidden = b.dataset.mode !== 'assembled';
  $('#btnPlates').hidden = b.dataset.mode !== 'print';
  updatePlatesBtn();
});
$('#open').addEventListener('input', (e) => viewer.setOpen(Number(e.target.value)));
$('#inner').addEventListener('change', (e) => viewer.setInterior(e.target.checked));
const section = () => {
  $('#sectionPos').hidden = !$('#section').checked;
  viewer.setSection($('#section').checked, Number($('#sectionPos').value));
};
$('#section').addEventListener('change', section);
$('#sectionPos').addEventListener('input', section);
$('#btnFit').addEventListener('click', () => viewer.fit());
$('#calBack').addEventListener('click', hideCalib);
$('#calDl').addEventListener('click', downloadCalib);
$('#btnZip').addEventListener('click', exportSheet);
$('#btnSearch').addEventListener('click', focusSearch);
$('#btnInspector').addEventListener('click', () => setInspector(!ui.inspector));
setInspector(ui.inspector !== false);

/* --- Anchos del inspector y del resumen: arrastrar el asa, flechas o doble clic --- */
const SIZES = { insp: { v: '--insp-w', def: 340, min: 260, max: 560, sign: 1 }, card: { v: '--card-w', def: 300, min: 240, max: 520, sign: -1 } };
function setSize(which, px, save = true) {
  const S = SIZES[which];
  const w = Math.round(Math.min(S.max, Math.max(S.min, px)));
  document.querySelector('.layout').style.setProperty(S.v, `${w}px`);
  const h = $(which === 'insp' ? '#sizeInsp' : '#sizeCard');
  h.setAttribute('aria-valuenow', String(w)); h.setAttribute('aria-valuemin', String(S.min)); h.setAttribute('aria-valuemax', String(S.max));
  if (save) { ui[which + 'W'] = w; saveUi(); }
  return w;
}
for (const which of ['insp', 'card']) {
  const S = SIZES[which];
  const h = $(which === 'insp' ? '#sizeInsp' : '#sizeCard');
  setSize(which, ui[which + 'W'] || S.def, false);
  h.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    h.setPointerCapture(e.pointerId);
    h.classList.add('drag');
    const x0 = e.clientX, w0 = ui[which + 'W'] || S.def;
    const move = (ev) => setSize(which, w0 + S.sign * (ev.clientX - x0), false);
    const up = (ev) => {
      h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up);
      h.classList.remove('drag');
      setSize(which, w0 + S.sign * (ev.clientX - x0));
    };
    h.addEventListener('pointermove', move); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
  });
  h.addEventListener('dblclick', () => setSize(which, S.def));
  h.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: -16, ArrowRight: 16 }[e.key];
    if (d) { e.preventDefault(); setSize(which, (ui[which + 'W'] || S.def) + S.sign * d * (e.shiftKey ? 4 : 1)); }
    else if (e.key === 'Home' || e.key === 'Enter') { e.preventDefault(); setSize(which, S.def); }
  });
}

/* --- Pantalla completa --- */
const fullBtn = $('#btnFull');
fullBtn.hidden = !document.fullscreenEnabled;
fullBtn.addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen?.(); else document.documentElement.requestFullscreen?.().catch(() => toast(t('ui.fullscreenFailed'), { kind: 'err' }));
});
document.addEventListener('fullscreenchange', () => fullBtn.setAttribute('aria-pressed', String(!!document.fullscreenElement)));
$('#btnUndo').addEventListener('click', undo);
$('#btnRedo').addEventListener('click', redo);

/** Cambia de vista como si se pulsara su segmento. */
const setView = (mode) => $(`#modeSeg [data-mode="${mode}"]`)?.click();
/** ¿El foco está en un campo donde las teclas escriben? */
const typing = (tg) => tg && (tg.isContentEditable || tg.tagName === 'TEXTAREA' || tg.tagName === 'SELECT'
  || (tg.tagName === 'INPUT' && !['checkbox', 'radio', 'range', 'button'].includes(tg.type)));
// Atajos: Ctrl/⌘+Z y Ctrl/⌘+Mayús+Z (o Ctrl+Y); en un campo de texto manda
// el deshacer del propio campo. Teclas sueltas solo fuera de los campos.
document.addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) return;
  const key = e.key.toLowerCase();
  const tg = e.target;
  if (e.ctrlKey || e.metaKey) {
    if (e.altKey) { if (e.code === 'KeyI') { e.preventDefault(); setInspector(!ui.inspector); } return; }
    if (key === 'z' || key === 'y') {
      if (typing(tg) && tg.type !== 'search' && tg.tagName !== 'SELECT') return;
      e.preventDefault();
      if (key === 'y' || e.shiftKey) redo(); else undo();
      return;
    }
    const act = { k: focusSearch, f: focusSearch, e: exportSheet, s: exportConfig, o: () => configFile.click() }[key];
    if (act && !e.shiftKey) { e.preventDefault(); act(); }
    return;
  }
  if (e.altKey || typing(tg) || document.querySelector(':popover-open')) return;
  if (key === '/') { e.preventDefault(); focusSearch(); return; }
  if (e.key === '?') { e.preventDefault(); showShortcuts(); return; }
  if (e.shiftKey) return;
  const views = { 1: 'assembled', 2: 'exploded', 3: 'print' };
  if (views[key]) { setView(views[key]); return; }
  if (key === '0') { viewer.fit('iso'); return; }
  if (key === 'f') { viewer.fit(); return; }
  if (key === 'i') { $('#inner').click(); return; }
  if (key === 'x') { $('#section').click(); return; }
  if (key === 'g') { ui.grid = ui.grid === false; saveUi(); viewer.setGrid(ui.grid); updateShowBtn(); }
});
for (const r of document.querySelectorAll('.toolbar input[type=range]')) paintRange(r);

/* ------------------------------------------------------------------ */
/*  Arrastrar archivos a la ventana: SVG → contenido, JSON → abrir    */
/* ------------------------------------------------------------------ */
let dragDepth = 0;
const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
window.addEventListener('dragenter', (e) => { if (!hasFiles(e)) return; dragDepth++; $('#dropHint').hidden = false; });
window.addEventListener('dragleave', (e) => { if (!hasFiles(e)) return; if (--dragDepth <= 0) { dragDepth = 0; $('#dropHint').hidden = true; } });
window.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
window.addEventListener('drop', async (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  dragDepth = 0; $('#dropHint').hidden = true;
  const files = [...e.dataTransfer.files];
  const json = files.find((f) => /\.json$/i.test(f.name) || f.type === 'application/json');
  if (json) { importConfig(json); return; }
  const svgs = files.filter((f) => /\.svg$/i.test(f.name) || f.type === 'image/svg+xml');
  if (!svgs.length) { toast(t('drop.unknown'), { kind: 'err' }); return; }
  const n0 = state.objects.length;
  const P0 = { insertMode: state.P.insertMode, lidMode: state.P.lidMode };
  await addObjects(svgs);
  const added = state.objects.length - n0;
  if (!added) return;
  // Un solo SVG puede ser el logo de la tapa: se ofrece cambiarlo de sitio.
  if (svgs.length === 1) {
    const f = svgs[0];
    toast(t('drop.added', { n: added }), { action: t('drop.asLogo'), onAction: async () => {
      state.objects.splice(n0, added); saveObjects();
      Object.assign(state.P, P0);
      await setLogo(f);
      buildParams(); contentChanged();
    } });
  } else toast(t('drop.added', { n: added }));
});

/* ------------------------------------------------------------------ */
/*  Hoja «Exportar»: lo que se va a descargar, tal cual                */
/* ------------------------------------------------------------------ */
function exportSheet() {
  if (document.querySelector('dialog[open]')) return;
  const dlg = document.body.appendChild(el('dialog', { class: 'sheet wide', 'aria-label': t('exp.title') }));
  dlg.addEventListener('close', () => dlg.remove());
  const list = el('div', { class: 'explist' });
  const head = el('p', { class: 'small' });
  const fill = () => {
    list.replaceChildren();
    const r = state.result, L = state.layout;
    if (!r || !L) { head.textContent = t('exp.pending'); return; }
    const byId = Object.fromEntries(r.parts.map((p) => [p.key, p]));
    head.textContent = t('exp.summary', { plates: L.plates.length, parts: r.parts.length });
    L.plates.forEach((pl, k) => {
      const tag = plateTag(L, pl, byId);
      const hexes = [...new Set(pl.items.map((it) => partHex(byId[it.partId].id)))];
      list.append(el('div', { class: 'exprow' },
        el('span', { class: 'swatches', 'aria-hidden': 'true' }, hexes.slice(0, 4).map((h) => el('span', { class: 'sw', style: `background:${h}` }))),
        el('div', { class: 'expinfo' },
          el('div', { class: 'name' }, t('info.plateN', { n: k + 1 }) + (tag ? ` · ${tag}` : '')),
          el('div', { class: 'small' }, plateContents(pl, byId)),
          el('div', { class: 'small file' }, `${t('file.platesDir')}/${t('file.plate', { n: k + 1 })}${tag ? '_' + tagSlug(tag) : ''}.stl`))));
    });
    list.append(el('div', { class: 'exprow extra' }, el('div', { class: 'expinfo' },
      el('div', { class: 'name' }, t('exp.also')),
      el('div', { class: 'small' }, t('exp.alsoList', { n: r.parts.length, readme: t('file.readme'), params: t('file.params') })))));
  };
  // Reparto en placas: el mismo ajuste que el menú «Placas» y el inspector.
  const mode = el('select', { 'aria-label': plateModeLabel() }, PLATE_MODES.map((v) => el('option', { value: v, ...(v === (state.P.plateMode || 'compact') ? { selected: '' } : {}) }, plateModeText(v))));
  mode.addEventListener('change', () => { setParam('plateMode', mode.value); controls.plateMode?.set(mode.value); updatePlatesBtn(); fill(); });
  const aids = el('input', { type: 'checkbox', class: 'switch', role: 'switch', 'aria-label': keyLabel('aidsInPart'), ...(state.P.aidsInPart ? { checked: '' } : {}) });
  aids.addEventListener('change', () => { setParam('aidsInPart', aids.checked); controls.aidsInPart?.set(aids.checked); });
  const zip = el('button', { class: 'primary' }, t('exp.zip'));
  zip.addEventListener('click', async () => {
    zip.disabled = true; zip.textContent = t('ui.exporting');
    const ok = await exportZip();
    if (ok && dlg.open) dlg.close();
    else if (dlg.isConnected) { zip.disabled = false; zip.textContent = t('exp.zip'); }
  });
  const stl = el('button', { onclick: () => { dlg.close(); exportSingles(); } }, t('ui.stlPerPart') + '…');
  const cancel = el('button', { class: 'plain', onclick: () => dlg.close() }, t('ui.cancel'));
  fill();
  dlg.append(el('h3', {}, t('exp.title')), head,
    el('div', { class: 'expopts' },
      el('label', { class: 'field sel' }, el('span', { class: 'lbl' }, plateModeLabel()), mode),
      el('label', { class: 'field tog' }, el('span', { class: 'lbl' }, keyLabel('aidsInPart')), aids)),
    list,
    el('p', { class: 'small' }, t('exp.note')),
    el('div', { class: 'btns' }, cancel, stl, zip));
  dlg.showModal();
  zip.focus();
}
/* ------------------------------------------------------------------ */
/*  Idioma                                                            */
/* ------------------------------------------------------------------ */
/** Textos fijos de index.html: data-i18n (texto), data-i18n-title, data-i18n-aria. */
function translateStatic() {
  for (const n of document.querySelectorAll('[data-i18n]')) n.textContent = t(n.dataset.i18n);
  for (const n of document.querySelectorAll('[data-i18n-title]')) n.title = t(n.dataset.i18nTitle);
  for (const n of document.querySelectorAll('[data-i18n-aria]')) n.setAttribute('aria-label', t(n.dataset.i18nAria));
  updateHist();
  document.querySelector('meta[name=description]')?.setAttribute('content', t('app.description'));
}
// Cambiar de idioma no recalcula nada: los mensajes del motor ya son claves.
onLang(() => {
  const ls = $('#lang'); if (ls) ls.value = lang();
  translateStatic();
  updateShowBtn();
  updatePlatesBtn();
  updateColorsBtn();
  buildParams();
  if (state.result && shown.full) renderInfo(); else if (state.objects.length) updateContent();
  showStatusInfo();
  if (state.calBarInfo) $('#calbarText').textContent = t('status.calBar', state.calBarInfo);
  updateBusy();
});
translateStatic();

buildParams();
if (state.objects.length) runPack(true);
schedule();

// Acceso para depuración y pruebas automatizadas.
// Asidero para las pruebas de interfaz (tests/ui.e2e.mjs): estado, visor e
// historial, y un recuento de lo que debe mantenerse estable (fugas).
window.__rugged = {
  state, ui, viewer, setParam, exportSheet, showShortcuts, contentChanged, buildParams, hist, undo, redo, toast, configData, importConfig,
  stats: () => ({
    geometries: viewer.renderer.info.memory.geometries,
    textures: viewer.renderer.info.memory.textures,
    nodes: document.getElementsByTagName('*').length,
    dialogs: document.querySelectorAll('dialog').length,
    toasts: document.querySelectorAll('.toast').length,
    undo: hist.undo.length,
  }),
};
