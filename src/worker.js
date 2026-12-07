/**
 * worker.js — Hilo de geometría. Toda la CSG ocurre aquí para que la vista 3D
 * y los controles sigan a 60 fps mientras se recalcula el modelo.
 * Las mallas se devuelven como ArrayBuffer transferibles (sin copia).
 *
 * Mensaje: { id, P, svg, normals, only, split3, progressive }
 *          (only: 'A' | 'B' | 'C' | undefined; split3: tapas interiores en C)
 *          o { id, P, calib: plan } para el test de holguras (calib.js)
 * Respuesta: { id, ok, r } o { id, ok: false, error, fatal }. Con
 * `progressive`, si a alguna pieza le faltan ayudas que no están en caché,
 * antes llega { id, ok, partial: true, r } con el modelo sin ellas.
 * `fatal` indica
 * que el módulo WASM quedó en mal estado (desbordamiento de memoria, abort):
 * el cliente descarta este hilo y crea otro.
 */
import Module from 'manifold-3d';
import wasmUrl from 'manifold-3d/manifold.wasm?url';
import { init, build } from './engine/engine.js';
import { buildCalibration } from './engine/calib.js';

const ready = init(Module, wasmUrl);

self.onmessage = async (e) => {
  const { id, P, svg, normals, only, split3, progressive, calib } = e.data;
  const send = (r, partial) => {
    const transfer = [];
    for (const p of r.parts) {
      transfer.push(p.mesh.vert.buffer, p.mesh.tri.buffer);
      for (const a of p.aids || []) transfer.push(a.mesh.vert.buffer, a.mesh.tri.buffer);
    }
    self.postMessage({ id, ok: true, partial, r }, transfer);
  };
  try {
    await ready;
    // Test de holguras: mismas piezas/mallas que una caja, otro generador.
    if (calib) { send(buildCalibration(P, calib), false); return; }
    const opt = { normals, only, split3 };
    if (progressive) {
      // Primera pasada: geometría (con cachés de base, tapa, insertos) y solo
      // las ayudas ya calculadas. Si falta alguna, se enseña ya el modelo y la
      // segunda pasada reutiliza todo lo anterior y añade lo que falta.
      const r1 = build(P, svg, { ...opt, noAids: true });
      if (!r1.parts.some((p) => p.aidsPending)) { send(r1, false); return; }
      send(r1, true);
    }
    send(build(P, svg, opt), false);
  } catch (err) {
    const fatal = err instanceof WebAssembly.RuntimeError || /out of bounds|unreachable|Aborted|out of memory/i.test(String(err));
    self.postMessage({ id, ok: false, error: String(err?.stack || err), fatal });
  }
};
