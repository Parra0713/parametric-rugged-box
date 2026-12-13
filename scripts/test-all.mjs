/**
 * Todas las pruebas a la vez: `npm test` + el barrido completo, en paralelo.
 *
 *   npm run test:all                  # todo (≈ 2–2,5 min con 12 hilos; en serie ≈ 9)
 *   npm run test:all -- --jobs=6      # procesos a la vez (por defecto: hilos − 1)
 *   npm run test:all -- --sweep=8     # trozos del barrido (por defecto 6)
 *   npm run test:all -- --quick       # barrido rápido en vez del completo
 *   npm run test:all -- --no-sweep    # sin barrido
 *   npm run test:all -- --no-budget   # sin presupuestos de tiempo
 *   npm run test:all -- --only=sweep,organizer
 *
 * Cada archivo de pruebas es un proceso con su propio WASM: no comparten
 * nada y pueden ir a la vez sin cambiar lo que comprueban. El barrido se
 * trocea (casos intercalados, --chunk=k/n). La salida de cada uno va a
 * logs/test-all/<nombre>.log y al final se ve qué falló.
 *
 * `budget` mide tiempos: con la CPU cargada saldría falseado, así que va AL
 * FINAL y solo. `mempeak` mide la memoria de su propio proceso: puede ir a la vez.
 */
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { mkdirSync, createWriteStream, readFileSync, writeFileSync, readdirSync, unlinkSync, existsSync } from 'node:fs';

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? true]; }));
const jobsMax = Math.max(1, Number(args.jobs) || availableParallelism() - 1);
const nSweep = Math.max(1, Number(args.sweep) || 6);
const only = args.only ? String(args.only).split(',') : null;

// [nombre, archivo, argumentos, segundos aprox. en serie (para lanzar primero lo largo)]
let jobs = [
  ['organizer', 'tests/organizer.test.mjs', [], 90],
  ['perf', 'tests/perf.test.mjs', [], 75],
  ['assembly', 'tests/assembly.test.mjs', [], 43],
  ['mempeak', 'tests/mempeak.test.mjs', [], 19],
  ['geometry', 'tests/geometry.test.mjs', [], 12],
  ['bedfit', 'tests/bedfit.test.mjs', [], 6],
  ['calib', 'tests/calib.test.mjs', [], 2],
  ['estimate', 'tests/estimate.test.mjs', [], 1],
  ['i18n', 'scripts/i18n.mjs', ['check'], 1],
  ['ui-guide', 'tests/ui-guide.test.mjs', [], 1],
];
if (args.quick) jobs.push(['sweep', 'tests/sweep.test.mjs', ['--quick'], 15]);
else if (!args['no-sweep']) for (let k = 1; k <= nSweep; k++) jobs.push([`sweep ${k}/${nSweep}`, 'tests/sweep.test.mjs', [`--chunk=${k}/${nSweep}`], 264 / nSweep]);
if (only) jobs = jobs.filter(([n]) => only.some((o) => n === o || n.startsWith(o + ' ')));
jobs.sort((a, b) => b[3] - a[3]);
const budget = !args['no-budget'] && (!only || only.includes('budget'));

mkdirSync('logs/test-all', { recursive: true });
const t0 = performance.now();
const secs = (ms) => (ms / 1000).toFixed(1).padStart(5) + ' s';
const results = [];

function run([name, file, extra]) {
  return new Promise((resolve) => {
    const log = `logs/test-all/${name.replace(/[ /]/g, '-')}.log`;
    const out = createWriteStream(log);
    const t = performance.now();
    const p = spawn(process.execPath, [file, ...extra], { stdio: ['ignore', 'pipe', 'pipe'] });
    let tail = '';
    const keep = (d) => { out.write(d); tail = (tail + d).slice(-4000); };
    p.stdout.on('data', keep);
    p.stderr.on('data', keep);
    p.on('close', (code) => {
      out.end();
      const r = { name, code, ms: performance.now() - t, log, tail };
      results.push(r);
      console.log(`${code === 0 ? '✔' : '✘'} ${name.padEnd(12)} ${secs(r.ms)}${code === 0 ? '' : `  → ${log}`}`);
      resolve(r);
    });
  });
}

console.log(`Pruebas en paralelo: ${jobs.length} procesos, hasta ${jobsMax} a la vez${budget ? ', y luego budget solo' : ''}\n`);
const queue = [...jobs];
await Promise.all(Array.from({ length: Math.min(jobsMax, queue.length) }, async () => {
  while (queue.length) await run(queue.shift());
}));
const tPar = performance.now() - t0;
if (budget) {
  console.log('\n(budget, solo: mide tiempos)');
  await run(['budget', 'tests/budget.test.mjs', [], 44]);
}

// Resumen del barrido: une los de los trozos en logs/sweep-latest.json.
const parts = existsSync('logs') ? readdirSync('logs').filter((f) => /^sweep-latest-\d+de\d+\.json$/.test(f) && f.endsWith(`de${nSweep}.json`)) : [];
if (!args.quick && parts.length) {
  const all = parts.map((f) => JSON.parse(readFileSync(`logs/${f}`, 'utf8')));
  const sum = (k) => all.reduce((s, x) => s + x[k], 0);
  writeFileSync('logs/sweep-latest.json', JSON.stringify({ fecha: new Date().toISOString(), trozos: all.length, casos: sum('casos'), comprobaciones: sum('comprobaciones'), fallos: sum('fallos'), detalle: all.flatMap((x) => x.detalle) }, null, 2));
  for (const f of parts) unlinkSync(`logs/${f}`);
  console.log(`\nBarrido: ${sum('casos')} casos, ${sum('comprobaciones')} comprobaciones, ${sum('fallos')} fallos (logs/sweep-latest.json)`);
}

const bad = results.filter((r) => r.code !== 0);
for (const r of bad) console.log(`\n── ${r.name} (salida ${r.code}) — final de ${r.log}:\n${r.tail.split('\n').slice(-15).join('\n')}`);
const serial = results.reduce((s, r) => s + r.ms, 0);
console.log(`\n${bad.length ? '✘' : '✔'} ${results.length - bad.length}/${results.length} correctos en ${secs(performance.now() - t0)} (en paralelo ${secs(tPar).trim()}; uno tras otro serían ${secs(serial).trim()})`);
process.exit(bad.length ? 1 : 0);
