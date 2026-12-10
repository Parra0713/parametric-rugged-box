/**
 * studio.js — Renders de presentación (README). Solo para `scripts/renders.mjs`:
 * se carga en la app servida por Vite y usa el mismo three.js que el visor.
 *
 *   snapshot(viewer)        → copia de lo que muestra el visor (geometría propia)
 *   render(items, opt)      → WebP (data URL) con luz de estudio, sombra suave y
 *                             oclusión ambiental, sobre fondo degradado.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

const groupOf = (id) => (id === 'hingePin' || id === 'latchPin' || id === 'cap' ? 'pins' : id === 'gfTop' ? 'lid' : id);

/** Plástico impreso: mate, con un brillo suave. */
function plastic(src, id) {
  const pin = id.includes('Pin') || id === 'cap';
  return new THREE.MeshPhysicalMaterial({
    color: src.color.clone(),
    roughness: id === 'gasket' ? 0.8 : pin ? 0.38 : 0.52,
    metalness: pin ? 0.35 : 0,
    clearcoat: id === 'gasket' ? 0 : 0.15,
    clearcoatRoughness: 0.6,
    side: THREE.DoubleSide,
  });
}

/** Copia del contenido del visor, con su giro (rot90) aplicado. */
export function snapshot(viewer, o = {}) {
  const g = new THREE.Group();
  const beds = [], boxes = [];
  viewer.root.updateMatrixWorld(true);
  const ids = new Map(Object.entries(viewer.materials).map(([id, m]) => [m, id]));
  for (const c of viewer.root.children) {
    if (!c.isMesh) continue;
    const aid = c.material === viewer._aid;
    if (c.material?.transparent && !aid) continue;     // volumen útil, contorno del contenido
    const id = ids.get(c.material) ?? 'part';
    const bed = c.geometry.type === 'PlaneGeometry';
    const mat = plastic(c.material, id);
    if (bed) Object.assign(mat, { color: new THREE.Color(o.bedColor ?? 0x2f3236), roughness: 0.75, clearcoat: 0 });
    if (aid) Object.assign(mat, { color: new THREE.Color(0x5aa9ff), transparent: true, opacity: 0.7, clearcoat: 0 });
    const m = new THREE.Mesh(c.geometry.clone(), mat);
    m.matrixAutoUpdate = false;
    m.matrix.copy(c.matrixWorld);
    m.castShadow = !bed; m.receiveShadow = true;
    g.add(m);
    (bed ? beds : boxes).push(m);
  }
  // Placas sin piezas (las de las piezas ocultas) fuera.
  if (o.dropEmptyBeds && viewer.mode === 'print' && viewer.layout) {
    const parts = Object.fromEntries(viewer.data.parts.map((p) => [p.key, p]));
    const full = new Set(viewer.layout.plates.map((pl, k) => pl.items.some((it) => parts[it.partId] && !viewer.hidden.has(groupOf(parts[it.partId].id))) ? k : -1));
    for (const b of beds) {
      const k = Math.round((b.matrix.elements[12] - viewer.bed.x / 2) / (viewer.bed.x + 40));
      if (!full.has(k)) g.remove(b);
    }
  }
  return g;
}

/** Trazado de un rectángulo redondeado en un canvas 2D. */
function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

/**
 * items: [{ group, pos: [x, y, z], rotZ }]
 * opt: { w, h, dir: [x, y, z] (de la caja a la cámara), fov, pad, bg: [arriba, abajo],
 *        radius, ss (supermuestreo), target: [x, y, z] opcional }
 */
export function render(items, opt = {}) {
  const W = opt.w ?? 1600, H = opt.h ?? 1000, ss = opt.ss ?? 2;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(W * ss, H * ss, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = opt.exposure ?? 0.9;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;
  scene.environmentIntensity = opt.env ?? 0.75;

  const root = new THREE.Group();
  for (const it of items) {
    const holder = new THREE.Group();
    holder.add(it.group);
    if (it.drop) { const b = new THREE.Box3().setFromObject(it.group); it.group.position.z -= b.min.z; }
    holder.position.set(...(it.pos || [0, 0, 0]));
    holder.rotation.z = it.rotZ || 0;
    root.add(holder);
  }
  scene.add(root);
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const c = opt.target ? new THREE.Vector3(...opt.target) : box.getCenter(new THREE.Vector3());

  // Sombra suave en un suelo invisible.
  const R = Math.max(size.x, size.y, size.z);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(R * 12, R * 12), new THREE.ShadowMaterial({ opacity: opt.shadow ?? 0.22 }));
  ground.position.set(c.x, c.y, box.min.z - 0.02);
  ground.receiveShadow = true;
  scene.add(ground);

  const key = new THREE.DirectionalLight(0xffffff, opt.key ?? 2.0);
  const kd = new THREE.Vector3(...(opt.light || [-0.55, -0.35, 1])).normalize();
  key.position.copy(c).addScaledVector(kd, R * 3);
  key.target.position.copy(c);
  key.castShadow = true;
  key.shadow.mapSize.set(4096, 4096);
  key.shadow.radius = opt.softness ?? 14;
  key.shadow.blurSamples = 25;
  key.shadow.bias = -0.0004;
  const sc = key.shadow.camera;
  sc.left = sc.bottom = -R * 1.2; sc.right = sc.top = R * 1.2; sc.near = R * 0.5; sc.far = R * 6;
  scene.add(key, key.target);
  const fill = new THREE.DirectionalLight(0xdfe8ff, 0.5);
  fill.position.copy(c).add(new THREE.Vector3(R * 2, R * 1.5, R * 1.2));
  scene.add(fill);

  // Cámara: encuadre por la caja (las 8 esquinas proyectadas caben en pantalla).
  const cam = new THREE.PerspectiveCamera(opt.fov ?? 26, W / H, 1, 1e5);
  cam.up.set(0, 0, 1);
  const dir = new THREE.Vector3(...(opt.dir || [-0.75, -1, 0.7])).normalize();
  const pad = opt.pad ?? 0.1;
  // Puntos de las mallas (una muestra) para encuadrar lo que de verdad se ve.
  const corners = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    const pa = o.geometry.attributes.position, step = Math.max(1, Math.floor(pa.count / 4000));
    for (let i = 0; i < pa.count; i += step) corners.push(new THREE.Vector3().fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld));
  });
  let d = R * 3;
  if (opt.dist) {
    const f = new THREE.Vector3((box.min.x + box.max.x) / 2, box.min.y, box.min.z + (opt.lift ?? 0.5) * size.z);
    cam.position.copy(f).addScaledVector(dir, opt.dist); cam.lookAt(f);
    d = opt.dist; c.copy(f);
  }
  for (let i = 0; i < (opt.dist ? 0 : 30); i++) {
    cam.position.copy(c).addScaledVector(dir, d);
    cam.lookAt(c);
    cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    let m = 0;
    for (const p of corners) { const q = p.clone().project(cam); m = Math.max(m, Math.abs(q.x), Math.abs(q.y)); }
    d *= m / (1 - pad);
    if (Math.abs(m - (1 - pad)) < 0.002) break;
  }
  // Centrado fino: lleva el centro de las esquinas proyectadas al centro.
  let mn = [1e9, 1e9], mx = [-1e9, -1e9];
  for (const p of corners) { const q = p.clone().project(cam); mn = [Math.min(mn[0], q.x), Math.min(mn[1], q.y)]; mx = [Math.max(mx[0], q.x), Math.max(mx[1], q.y)]; }
  if (!opt.dist) cam.setViewOffset(W, H, ((mn[0] + mx[0]) / 2) * W / 2 + (opt.shift?.[0] ?? 0) * W, -((mn[1] + mx[1]) / 2) * H / 2 + (opt.shift?.[1] ?? 0) * H, W, H);
  cam.near = d / 50; cam.far = d * 10; cam.updateProjectionMatrix();

  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(1);
  composer.setSize(W * ss, H * ss);
  composer.addPass(new RenderPass(scene, cam));
  if (opt.ao !== false) {
    const ao = new GTAOPass(scene, cam, W * ss, H * ss);
    ao.updateGtaoMaterial({ radius: R * 0.03, distanceExponent: 1.5, thickness: R * 0.02, scale: 1, samples: 16 });
    ao.blendIntensity = opt.aoStrength ?? 0.9;
    composer.addPass(ao);
  }
  composer.addPass(new OutputPass());
  composer.render();

  // Fondo degradado con esquinas redondeadas y la imagen reducida (supermuestreo).
  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  const ctx = out.getContext('2d');
  if (opt.bg !== null) {
    const [a, b] = opt.bg || ['#f7f7f9', '#e3e5ea'];
    const gr = ctx.createRadialGradient(W * 0.5, H * 0.38, 0, W * 0.5, H * 0.45, Math.hypot(W, H) * 0.62);
    gr.addColorStop(0, a); gr.addColorStop(1, b);
    rrect(ctx, 0, 0, W, H, opt.radius ?? 28);
    ctx.fillStyle = gr; ctx.fill(); ctx.save(); ctx.clip();
  }
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(renderer.domElement, 0, 0, W, H);
  if (opt.bg !== null) ctx.restore();
  // Puntos de referencia en pantalla (para rótulos): bajo el frente de cada objeto.
  const anchors = items.map((it) => {
    const b = new THREE.Box3().setFromObject(it.group);
    const px = (v) => { const q = v.project(cam); return [(q.x + 1) / 2 * W, (1 - q.y) / 2 * H]; };
    const a = px(new THREE.Vector3((b.min.x + b.max.x) / 2, b.min.y, b.min.z));
    a.right = px(new THREE.Vector3(b.max.x, b.min.y, (b.min.z + b.max.z) / 2));
    return a;
  });
  composer.dispose?.(); env.dispose(); pmrem.dispose(); renderer.dispose(); renderer.forceContextLoss();
  if (opt.canvas) return { canvas: out, anchors };
  return out.toDataURL('image/webp', opt.quality ?? 0.9);
}

/**
 * Composición de varios paneles con textos (una salida por idioma).
 * spec: { w, h, bg: [a, b], radius, format, quality,
 *         panels: [{ rect: [x, y, w, h], items, opt, card }],
 *         texts: { idioma: [ { t, x, y, size, weight, color, align, font, chip, bg, anchor: [panel, item, dy] } ] } }
 */
export function compose(spec) {
  const sc = spec.scale ?? 1;
  const W = Math.round(spec.w * sc), H = Math.round(spec.h * sc);
  const done = spec.panels.map((p) => render(p.items, { ...p.opt, w: Math.round(p.rect[2] * sc), h: Math.round(p.rect[3] * sc), bg: null, canvas: true, ss: spec.ss }));
  done.forEach((d) => { d.anchors = d.anchors.map((a) => Object.assign([a[0] / sc, a[1] / sc], { right: [a.right[0] / sc, a.right[1] / sc] })); });
  const out = {};
  for (const [lang, texts] of Object.entries(spec.texts || { '': [] })) {
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    const [a, b] = spec.bg || ['#f7f7f9', '#e3e5ea'];
    const gr = ctx.createRadialGradient(W * 0.6, H * 0.4, 0, W * 0.55, H * 0.5, Math.hypot(W, H) * 0.65);
    gr.addColorStop(0, a); gr.addColorStop(1, b);
    rrect(ctx, 0, 0, W, H, (spec.radius ?? 0) * sc);
    ctx.fillStyle = gr; ctx.fill(); ctx.save(); ctx.clip();
    ctx.scale(sc, sc);
    if (spec.backdrop) for (const b of spec.backdrop) { rrect(ctx, ...b.rect, b.r ?? 0); ctx.fillStyle = b.color; ctx.fill(); }
    spec.panels.forEach((p, i) => {
      const [x, y, w, h] = p.rect;
      if (p.card) {
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.08)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 6;
        rrect(ctx, x, y, w, h, p.r ?? 22); ctx.fillStyle = p.card === true ? 'rgba(255,255,255,0.6)' : p.card; ctx.fill();
        ctx.restore();
      }
      ctx.drawImage(done[i].canvas, x, y, w, h);
    });
    const font = (t) => `${t.weight ?? 600} ${t.size ?? 24}px ${t.font ?? '"Segoe UI Variable Display", "Segoe UI", Inter, system-ui, sans-serif'}`;
    for (const t of texts) {
      let { x, y } = t;
      if (t.anchor) {
        const [pi, ii, dy = 0, dx = 0, side] = t.anchor;
        const [ax, ay] = side === 'right' ? done[pi].anchors[ii].right : done[pi].anchors[ii];
        x = spec.panels[pi].rect[0] + ax + dx; y = spec.panels[pi].rect[1] + ay + dy;
      }
      if (t.box) { rrect(ctx, x, y, t.box[0], t.box[1], t.r ?? 0); ctx.fillStyle = t.color; ctx.fill(); continue; }
      ctx.font = font(t);
      ctx.textBaseline = 'alphabetic';
      if (t.chips) {
        // Fila de etiquetas que salta de línea al llegar a maxW.
        const sz = t.size ?? 20, pad = sz * 0.75, hh = sz * 2, gap = t.gap ?? 10;
        let cx = x, cy = y;
        for (const c of t.chips) {
          const tw = ctx.measureText(c).width + 2 * pad;
          if (cx > x && cx + tw > x + t.maxW) { cx = x; cy += hh + gap; }
          rrect(ctx, cx, cy - hh * 0.7, tw, hh, hh / 2);
          ctx.fillStyle = t.bg ?? 'rgba(255,255,255,0.1)'; ctx.fill();
          if (t.border) { ctx.strokeStyle = t.border; ctx.lineWidth = 1.5; ctx.stroke(); }
          ctx.fillStyle = t.color ?? '#fff'; ctx.textAlign = 'left';
          ctx.fillText(c, cx + pad, cy);
          cx += tw + gap;
        }
        continue;
      }
      if (t.maxW) {
        // Texto en varias líneas.
        const words = t.t.split(' '), lines = [];
        let line = '';
        for (const w of words) { const tt = line ? line + ' ' + w : w; if (ctx.measureText(tt).width > t.maxW && line) { lines.push(line); line = w; } else line = tt; }
        lines.push(line);
        ctx.fillStyle = t.color ?? '#1d1d1f'; ctx.textAlign = t.align ?? 'left';
        lines.forEach((l, i) => ctx.fillText(l, x, y + i * (t.size ?? 24) * (t.lh ?? 1.25)));
        continue;
      }
      if (t.chip) {
        const pad = (t.size ?? 24) * 0.62, tw = ctx.measureText(t.t).width, hh = (t.size ?? 24) * 1.9;
        const x0 = t.align === 'center' ? x - tw / 2 - pad : x;
        rrect(ctx, x0, y - hh * 0.68, tw + 2 * pad, hh, hh / 2);
        ctx.fillStyle = t.bg ?? 'rgba(255,255,255,0.12)'; ctx.fill();
        if (t.border) { ctx.strokeStyle = t.border; ctx.lineWidth = 1.5; ctx.stroke(); }
        ctx.fillStyle = t.color ?? '#fff'; ctx.textAlign = 'left';
        ctx.fillText(t.t, x0 + pad, y);
        t._w = tw + 2 * pad;
        continue;
      }
      ctx.fillStyle = t.color ?? '#1d1d1f';
      ctx.textAlign = t.align ?? 'left';
      ctx.fillText(t.t, x, y);
    }
    ctx.restore();
    out[lang] = cv.toDataURL(spec.format === 'jpeg' ? 'image/jpeg' : 'image/webp', spec.quality ?? 0.9);
  }
  return out;
}


/**
 * Animación: abre y cierra la caja que tiene el visor mientras la cámara gira.
 * opt: { w, h, ss, frames, keys: [[fotograma, apertura 0–1], …], az: [centro, amplitud] (grados),
 *        elev, pad, bg, quality, fov }. Devuelve los fotogramas WebP (base64, opacos).
 */
export function animate(viewer, opt = {}) {
  const W = opt.w ?? 960, H = opt.h ?? 540, ss = opt.ss ?? 1, N = opt.frames ?? 120;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(W * ss, H * ss, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = opt.exposure ?? 0.9;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;
  scene.environmentIntensity = opt.env ?? 0.75;

  // Las mallas comparten la geometría del visor; materiales en caché por pieza.
  const mats = new Map();
  const ids = new Map(Object.entries(viewer.materials).map(([id, m]) => [m, id]));
  const holder = new THREE.Group();
  scene.add(holder);
  const pose = (t) => {
    viewer.setOpen(t);
    viewer.root.updateMatrixWorld(true);
    holder.clear();
    for (const c of viewer.root.children) {
      if (!c.isMesh || c.material?.transparent) continue;
      if (!mats.has(c.material)) mats.set(c.material, plastic(c.material, ids.get(c.material) ?? 'part'));
      const m = new THREE.Mesh(c.geometry, mats.get(c.material));
      m.matrixAutoUpdate = false; m.matrix.copy(c.matrixWorld);
      m.castShadow = m.receiveShadow = true;
      holder.add(m);
    }
    holder.updateMatrixWorld(true);
  };

  // Encuadre: caja abierta (la más alta), para todos los ángulos del giro.
  const ease = (x) => x < 0.5 ? 2 * x * x : 1 - 2 * (1 - x) * (1 - x);
  const keys = opt.keys ?? [[0, 0], [N, 0]];
  const openAt = (f) => {
    for (let i = 1; i < keys.length; i++) {
      const [f0, a] = keys[i - 1], [f1, b] = keys[i];
      if (f <= f1) return a + (b - a) * ease(Math.min(1, Math.max(0, (f - f0) / Math.max(1, f1 - f0))));
    }
    return keys[keys.length - 1][1];
  };
  const [az0, azA] = opt.az ?? [-35, 18];
  const dirAt = (f) => { const a = (az0 + azA * Math.sin(2 * Math.PI * f / N)) * Math.PI / 180; return new THREE.Vector3(Math.sin(a), -Math.cos(a), opt.elev ?? 0.62).normalize(); };
  pose(1);
  const box = new THREE.Box3().setFromObject(holder);
  pose(0); box.union(new THREE.Box3().setFromObject(holder));
  const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const R = Math.max(size.x, size.y, size.z);
  const cam = new THREE.PerspectiveCamera(opt.fov ?? 26, W / H, 1, 1e5);
  cam.up.set(0, 0, 1);
  // Puntos de las mallas abierta y cerrada (una muestra) para encuadrar lo que se ve.
  const corners = [];
  for (const t of [0, 1]) {
    pose(t);
    holder.traverse((o) => {
      if (!o.isMesh) return;
      const pa = o.geometry.attributes.position, step = Math.max(1, Math.floor(pa.count / 3000));
      for (let i = 0; i < pa.count; i += step) corners.push(new THREE.Vector3().fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld));
    });
  }
  let d = R * 3;
  for (const f of [0, N / 4, N / 2, (3 * N) / 4]) {
    const dir = dirAt(f);
    for (let i = 0; i < 25; i++) {
      cam.position.copy(c).addScaledVector(dir, d); cam.lookAt(c); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
      let m = 0;
      for (const p of corners) { const q = p.clone().project(cam); m = Math.max(m, Math.abs(q.x), Math.abs(q.y)); }
      const want = 1 - (opt.pad ?? 0.08);
      if (m <= want && Math.abs(m - want) < 0.003) break;
      d *= m / want;
    }
  }
  cam.near = d / 50; cam.far = d * 10; cam.updateProjectionMatrix();

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(R * 12, R * 12), new THREE.ShadowMaterial({ opacity: opt.shadow ?? 0.22 }));
  ground.position.set(c.x, c.y, box.min.z - 0.02); ground.receiveShadow = true;
  scene.add(ground);
  const key = new THREE.DirectionalLight(0xffffff, opt.key ?? 2.0);
  key.position.copy(c).addScaledVector(new THREE.Vector3(-0.55, -0.35, 1).normalize(), R * 3);
  key.target.position.copy(c);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 14; key.shadow.blurSamples = 20; key.shadow.bias = -0.0004;
  const sc = key.shadow.camera;
  sc.left = sc.bottom = -R * 1.2; sc.right = sc.top = R * 1.2; sc.near = R * 0.5; sc.far = R * 6;
  scene.add(key, key.target);
  const fill = new THREE.DirectionalLight(0xdfe8ff, 0.5);
  fill.position.copy(c).add(new THREE.Vector3(R * 2, R * 1.5, R * 1.2));
  scene.add(fill);

  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(1); composer.setSize(W * ss, H * ss);
  composer.addPass(new RenderPass(scene, cam));
  const ao = new GTAOPass(scene, cam, W * ss, H * ss);
  ao.updateGtaoMaterial({ radius: R * 0.03, distanceExponent: 1.5, thickness: R * 0.02, scale: 1, samples: 12 });
  ao.blendIntensity = 0.9;
  composer.addPass(ao);
  composer.addPass(new OutputPass());

  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  const ctx = out.getContext('2d');
  const [ga, gb] = opt.bg || ['#f7f7f9', '#e3e5ea'];
  const gr = ctx.createRadialGradient(W * 0.5, H * 0.38, 0, W * 0.5, H * 0.45, Math.hypot(W, H) * 0.62);
  gr.addColorStop(0, ga); gr.addColorStop(1, gb);
  const frames = [];
  for (let f = 0; f < N; f++) {
    pose(openAt(f));
    cam.position.copy(c).addScaledVector(dirAt(f), d); cam.lookAt(c); cam.updateMatrixWorld();
    composer.render();
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(renderer.domElement, 0, 0, W, H);
    frames.push(out.toDataURL('image/webp', opt.quality ?? 0.75).split(',')[1]);
  }
  holder.clear();
  for (const m of mats.values()) m.dispose();
  composer.dispose?.(); env.dispose(); pmrem.dispose(); renderer.dispose(); renderer.forceContextLoss();
  return frames;
}
