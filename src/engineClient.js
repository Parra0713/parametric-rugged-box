/**
 * engineClient.js — Tres hilos de geometría con política "último pedido gana".
 *
 *   A, B  → vista rápida mientras se edita (calidad 'draft'): cada hilo
 *           construye la mitad de las piezas (A: base, junta, inserto;
 *           B: tapa, cierres, pasadores) y se unen con `mergeResults`.
 *   R     → modelo completo ('preview') cuando el usuario se detiene, y la
 *           exportación ('final'). Con ≥ 4 núcleos el modelo completo se
 *           reparte entre R (grupo A) y R2 (grupo B), y con ≥ 6 núcleos las
 *           tapas interiores van a un tercer hilo R3 (grupo C). Va en su propio hilo para que el cálculo
 *           largo (ayudas de impresión de cajas grandes) nunca retrase la
 *           vista rápida.
 *
 * En cada hilo solo se calcula un pedido a la vez y, al terminar, se salta al
 * más reciente: nunca se acumula trabajo atrasado. Los pedidos de
 * exportación tienen su propia cola y no los reemplaza la vista previa.
 *
 * Entrega progresiva (modelo completo): si a alguna pieza le faltan ayudas de
 * impresión que no están en caché, cada hilo manda antes el modelo sin ellas
 * (`partial`) y luego el completo; `onPartial` recibe la unión de lo último
 * de cada hilo en cuanto todos han mandado algo.
 *
 * Si un hilo falla (error de WASM, memoria), se descarta, se crea otro y el
 * pedido en curso se repite una vez: un fallo puntual ya no deja la vista
 * congelada sin aplicar los cambios.
 *
 * El Worker se incrusta en el propio HTML (?worker&inline, formato clásico),
 * por lo que funciona también abriendo el archivo con doble clic (file://).
 */
import EngineWorker from './worker.js?worker&inline';
import { mergeResults } from './engine/merge.js';

const mergeAll = (rs) => rs.reduce((a, b) => mergeResults(a, b));

let seq = 0;

class Lane {
  constructor(name) {
    this.name = name;
    this.busy = null;                      // pedido en curso
    this.slots = { final: null, normal: null };
    this.spawn();
  }

  spawn() {
    this.worker?.terminate();
    this.worker = new EngineWorker();
    this.worker.onmessage = (e) => this._done(e.data);
    this.worker.onerror = (e) => {
      e.preventDefault?.();
      this._done({ id: this.busy?.id, ok: false, fatal: true, error: 'El hilo de geometría falló: ' + (e.message || 'error desconocido') });
    };
  }

  /** kind: 'normal' (reemplazable) | 'final' (exportación, no se reemplaza). */
  run(kind, job) {
    return new Promise((resolve) => {
      const old = this.slots[kind];
      if (old && kind === 'normal') old.resolve({ superseded: true });
      if (old && kind === 'final') { this.slots[kind] = null; old.resolve({ superseded: true }); }
      this.slots[kind] = { ...job, id: ++seq, resolve, tries: 0, kind };
      this._pump();
    });
  }

  _pump() {
    if (this.busy) return;
    const job = this.slots.final || this.slots.normal;
    if (!job) return;
    if (job === this.slots.final) this.slots.final = null; else this.slots.normal = null;
    this.busy = job;
    const { resolve, tries, kind, onPartial, ...msg } = job;
    this.worker.postMessage(msg);
  }

  _done(msg) {
    const job = this.busy;
    if (!job || msg.id !== job.id) return;
    if (msg.partial) { job.onPartial?.(msg); return; }   // sigue ocupado: falta el completo
    this.busy = null;
    if (!msg.ok && msg.fatal) {
      this.spawn();
      // Reintenta una vez si no hay ya un pedido más nuevo esperando.
      const newer = this.slots.normal || this.slots.final;
      if (job.tries < 1 && !newer) {
        this.slots[job.kind] = { ...job, tries: job.tries + 1 };
        this._pump();
        return;
      }
    }
    job.resolve(msg);
    this._pump();
  }
}

export class EngineClient {
  constructor() {
    this.A = new Lane('A');
    this.B = new Lane('B');
    this.R = new Lane('R');
    // Con 4 núcleos o más, el modelo completo también se reparte en dos
    // hilos (R: grupo A, R2: grupo B): llega ~40 % antes al soltar el control.
    // Con menos núcleos competiría con la vista rápida: un solo hilo.
    const cores = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 2;
    this.R2 = cores >= 4 ? new Lane('R2') : null;
    // Con 6 o más, las tapas interiores (con sus ayudas, ~1 s cada una en
    // cajas grandes) se calculan aparte: la mitad más lenta ya no las lleva.
    this.R3 = cores >= 6 ? new Lane('R3') : null;
  }

  /**
   * Modelo completo repartido entre R, R2 y R3 (según núcleos). `onPartial`
   * recibe la vista sin las ayudas que faltan mientras se calculan.
   */
  async _split(kind, base, onPartial) {
    const lanes = !this.R2 ? [[this.R, undefined]]
      : this.R3 ? [[this.R, 'A'], [this.R2, 'B'], [this.R3, 'C']]
        : [[this.R, 'A'], [this.R2, 'B']];
    const split3 = !!this.R3;
    const last = lanes.map(() => null);
    let done = false;
    const emit = () => {
      if (done || !onPartial || last.some((m) => !m) || !last.some((m) => m.partial)) return;
      onPartial({ ok: true, partial: true, r: mergeAll(last.map((m) => m.r)) });
    };
    const res = await Promise.all(lanes.map(([lane, only], i) => lane.run(kind, {
      ...base, only, split3, progressive: !!onPartial,
      onPartial: (m) => { last[i] = m; emit(); },
    }).then((m) => { if (m.ok) { last[i] = m; emit(); } return m; })));
    done = true;
    const bad = res.find((m) => m.superseded) || res.find((m) => !m.ok);
    if (bad) return bad.superseded ? { superseded: true } : bad;
    return { ok: true, r: mergeAll(res.map((m) => m.r)) };
  }

  /** Vista rápida repartida en dos hilos. */
  async draft(P, svg) {
    const q = { ...P, quality: 'draft' };
    const [a, b] = await Promise.all([
      this.A.run('normal', { P: q, svg, normals: true, only: 'A' }),
      this.B.run('normal', { P: q, svg, normals: true, only: 'B' }),
    ]);
    if (a.superseded || b.superseded) return { superseded: true };
    if (!a.ok) return a;
    if (!b.ok) return b;
    return { ok: true, r: mergeResults(a.r, b.r) };
  }

  /** Modelo completo para la vista (calidad 'preview'), con entrega progresiva. */
  refine(P, svg, onPartial) {
    return this._split('normal', { P: { ...P, quality: 'preview' }, svg, normals: true }, onPartial);
  }

  /** Probetas del test de holguras (cola de exportación: no las reemplaza la vista previa). */
  calibration(P, plan) {
    return this.R.run('final', { P, calib: plan });
  }

  /** Modelo final para exportar (no lo reemplaza la vista previa). */
  final(P, svg) {
    return this._split('final', { P: { ...P, quality: 'final' }, svg, normals: false });
  }
}
