/**
 * colors.js — Color de cada pieza (visor, placas «Por color» y LEEME).
 *
 * El color va por grupo de piezas (los mismos del menú «Mostrar»: los
 * pasadores y tapones juntos). Solo se guardan los cambios, en
 * `P.partColors` como texto corto («lid=d32f2f;base=1f1f1f»): así entra en el
 * historial, en el enlace y en la configuración sin tocar el motor.
 */
/** Grupo de una pieza (visibilidad y color): pasadores y tapones van juntos. */
export const partGroup = (id) => (id === 'hingePin' || id === 'latchPin' || id === 'cap' ? 'pins' : id === 'gfTop' ? 'lid' : id);

/** Colores de la app (los de siempre): el «Original» de cada grupo. */
export const BASE_COLORS = {
  insert: '#7fb3d5', insertLid: '#a9cce3', orgPanel: '#9fd3c7',
  base: '#343a3f', lid: '#d9601a', latch: '#e8b10c', gasket: '#1fa596', pins: '#c8cbce',
};

/** Paleta sencilla: colores de filamento habituales, bien distintos entre sí. */
export const PALETTE = [
  ['black', '#1f1f1f'], ['white', '#f2f2f0'], ['grey', '#8a8f94'], ['red', '#d32f2f'],
  ['orange', '#ef6c00'], ['yellow', '#f9c80e'], ['green', '#2e9d4f'], ['lightBlue', '#4fb3e8'],
  ['blue', '#1e63c6'], ['purple', '#7b3fb5'], ['pink', '#e2588f'], ['brown', '#8d5a3b'],
];

const HEX = /^#?([0-9a-f]{6})$/i;
/** «#AbC123» o «abc123» → «#abc123»; si no es un color, null. */
export const normHex = (s) => { const m = HEX.exec(String(s ?? '').trim()); return m ? '#' + m[1].toLowerCase() : null; };

/** Texto guardado → { grupo: '#rrggbb' } (ignora lo que no entienda). */
export function parseColors(s) {
  const o = {};
  for (const kv of String(s || '').split(';')) {
    const [g, v] = kv.split('=');
    const hex = normHex(v);
    if (g && hex && g in BASE_COLORS) o[g] = hex;
  }
  return o;
}

/** { grupo: color } → texto guardado, sin los que coinciden con el original. */
export function serializeColors(o) {
  return Object.keys(BASE_COLORS)
    .filter((g) => o[g] && normHex(o[g]) && normHex(o[g]) !== BASE_COLORS[g])
    .map((g) => `${g}=${normHex(o[g]).slice(1)}`).join(';');
}

/** Color de una pieza (por su id del motor) con los cambios de `partColors`. */
export function colorOf(partColors, id) {
  const g = partGroup(id);
  return parseColors(partColors)[g] || BASE_COLORS[g] || '#999999';
}

/** Clave de la paleta de un color, o null si es un color propio. */
export const paletteKey = (hex) => PALETTE.find(([, h]) => h === normHex(hex))?.[0] ?? null;
