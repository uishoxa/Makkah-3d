// Prepares models/Ornamental-Ceiling.glb for the walkable scene and writes
// models/Ornamental-Ceiling-scene.glb. Run it again after the source changes.
//
//   npm i --prefix <any folder> @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
//   node ornamental-ceiling.mjs <source.glb> <target.glb>       (from a copy in that folder)
//
// - Faces that point straight up are left out. Nobody below can see them.
// - Limestone, sandstone and dark mouldings become one mesh with their colours
//   per vertex. Its faint grain is left out. The three carved plates keep their
//   own artwork.
// - The 144 small arches of the side walls stay as artwork on their plate only.
// - Meshes are simplified within four millimetres.
// - Every vertex is darkened by the part of the room that the coffer hides from
//   it, because no light casts shadows under a roof.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';

const [source, target] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(source), root = doc.getRoot(), buffer = root.listBuffers()[0];
await MeshoptSimplifier.ready;
const ERROR = .004, HALF = 3.2;

const mesh = name => root.listMeshes().find(m => m.listPrimitives()[0].getMaterial().getName() === name);
function read(name) {
  const p = mesh(name).listPrimitives()[0], get = s => {
    const a = p.getAttribute(s), n = a.getElementSize(), out = new Float32Array(a.getCount() * n), e = [];
    for (let i = 0; i < a.getCount(); i++) out.set(a.getElement(i, e), i * n);
    return out;
  };
  const g = {P: get('POSITION'), N: get('NORMAL'), T: get('TEXCOORD_0'), I: []}, index = p.getIndices().getArray();
  for (let t = 0; t < index.length; t += 3)
    if (![0, 1, 2].every(k => g.N[index[t + k] * 3 + 1] > .999)) g.I.push(index[t], index[t + 1], index[t + 2]);
  g.tint = p.getMaterial().getBaseColorFactor().slice(0, 3);
  return g;
}
const STONE = ['Carved ivory limestone', 'Sandstone inlay', 'Recessed mouldings'];
const PLATES = ['Stone tracery', 'Arcade relief', 'Ceiling roundel'];
const all = Object.fromEntries([...STONE, ...PLATES].map(name => [name, read(name)]));

// Lowest surface over a grid of 6 mm, as seen from the floor.
const SIZE = 1072, CELL = 2 * HALF / SIZE, low = new Float32Array(SIZE * SIZE).fill(3);
{
  const seen = new Uint8Array(SIZE * SIZE);
  for (const {P, I} of Object.values(all)) for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map(k => { const i = I[t + k] * 3; return [(P[i] + HALF) / CELL - .5, (P[i + 2] + HALF) / CELL - .5, P[i + 1]]; });
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (Math.abs(area) < 1e-9) continue;
    const span = k => [Math.max(0, Math.ceil(Math.min(a[k], b[k], c[k]))), Math.min(SIZE - 1, Math.floor(Math.max(a[k], b[k], c[k])))];
    const [x0, x1] = span(0), [z0, z1] = span(1);
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const v = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (z - a[1])) / area, w = ((b[0] - a[0]) * (z - a[1]) - (x - a[0]) * (b[1] - a[1])) / area;
      if (v < -1e-6 || w < -1e-6 || v + w > 1 + 1e-6) continue;
      const y = a[2] + v * (b[2] - a[2]) + w * (c[2] - a[2]), at = z * SIZE + x;
      if (!seen[at] || y < low[at]) { low[at] = y; seen[at] = 1; }
    }
  }
}
// Share of the light from below that reaches a point, by its horizon in 16 directions.
function open(x, y, z) {
  let sum = 0;
  for (let k = 0; k < 16; k++) {
    const a = (k + .5) * Math.PI / 8, c = Math.cos(a), s = Math.sin(a);
    let slope = 0;
    for (let r = .018; r < 2.2; r *= 1.28) {
      const i = Math.floor((x + c * r + HALF) / CELL), j = Math.floor((z + s * r + HALF) / CELL);
      if (i < 0 || j < 0 || i >= SIZE || j >= SIZE) break;
      slope = Math.max(slope, (y - .004 - low[j * SIZE + i]) / r);
    }
    sum += 1 / (1 + slope * slope);
  }
  return sum / 16;
}
const shade = (P, i, tint) => {
  const light = .42 + .58 * open(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
  // Light that has bounced inside the stone is a little warmer.
  return [tint[0] * light, tint[1] * light ** 1.08, tint[2] * light ** 1.2];
};

// The plates are single quads. A grid of 30 cm holds the shade and lets the
// builder bend them along the vault.
function divide(g, size) {
  const out = {P: [], N: [], T: [], I: [], tint: g.tint}, known = new Map();
  const add = (P, N, T) => {
    const key = [...P, ...T].map(v => Math.round(v * 1e5)).join();
    if (!known.has(key)) { known.set(key, out.P.length / 3); out.P.push(...P); out.N.push(...N); out.T.push(...T); }
    return known.get(key);
  };
  const get = (a, n, i) => [...a.subarray(i * n, i * n + n)], half = (a, b) => a.map((v, j) => (v + b[j]) / 2);
  const mid = (a, b) => ({P: half(a.P, b.P), N: half(a.N, b.N), T: half(a.T, b.T)});
  // Halve the longest edge until all are short. Neighbours cut a shared edge at
  // the same place, so the grid has no cracks.
  const split = (a, b, c) => {
    const [ab, bc, ca] = [[a, b], [b, c], [c, a]].map(([u, v]) => Math.hypot(...u.P.map((w, j) => w - v.P[j]))), long = Math.max(ab, bc, ca);
    if (long <= size) { out.I.push(...[a, b, c].map(v => add(v.P, v.N, v.T))); return; }
    if (ab === long) { const m = mid(a, b); split(a, m, c); split(m, b, c); }
    else if (bc === long) { const m = mid(b, c); split(a, b, m); split(a, m, c); }
    else { const m = mid(c, a); split(a, b, m); split(m, b, c); }
  };
  for (let t = 0; t < g.I.length; t += 3)
    split(...[0, 1, 2].map(k => { const i = g.I[t + k]; return {P: get(g.P, 3, i), N: get(g.N, 3, i), T: get(g.T, 2, i)}; }));
  return out;
}

// The 144 small arches of the side walls hold most of the triangles, and the
// plate behind them carries the same arches as artwork. Only that plate stays.
function withoutArcade(g) {
  const ids = new Map(), parent = [], find = i => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  const id = i => {
    const key = [0, 1, 2].map(k => Math.round(g.P[i * 3 + k] * 1e4)).join();
    if (!ids.has(key)) { ids.set(key, parent.length); parent.push(parent.length); }
    return ids.get(key);
  };
  for (let t = 0; t < g.I.length; t += 3) for (const k of [1, 2]) parent[find(id(g.I[t]))] = find(id(g.I[t + k]));
  const boxes = new Map();
  for (const i of g.I) {
    const key = find(id(i)), b = boxes.get(key) ?? [9, 9, 9, -9, -9, -9];
    for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], g.P[i * 3 + k]); b[k + 3] = Math.max(b[k + 3], g.P[i * 3 + k]); }
    boxes.set(key, b);
  }
  const small = b => b[1] > 3.54 && b[4] < 4.06 && b[3] - b[0] < .5 && b[5] - b[2] < .5;
  const I = [];
  for (let t = 0; t < g.I.length; t += 3) if (!small(boxes.get(find(id(g.I[t]))))) I.push(g.I[t], g.I[t + 1], g.I[t + 2]);
  return {...g, I};
}
function simplify(source) {
  const g = withoutArcade(source), P = Float32Array.from(g.P), I = Uint32Array.from(g.I), scale = MeshoptSimplifier.getScale(P, 3);
  const [index] = MeshoptSimplifier.simplifyWithAttributes(I, P, 3, Float32Array.from(g.N), 3, [.002, .002, .002].map(w => w / scale), null, 0, ERROR / scale, ['Permissive']);
  return {...g, I: index};
}
function compact(list) {
  const out = {P: [], N: [], T: [], C: [], I: []};
  for (const g of list) {
    const known = new Map();
    for (const i of g.I) {
      if (!known.has(i)) {
        known.set(i, out.P.length / 3);
        for (const [k, n] of [['P', 3], ['N', 3], ['T', 2]]) for (let j = 0; j < n; j++) out[k].push(g[k][i * n + j]);
        out.C.push(...shade(g.P, i, g.tint));
      }
      out.I.push(known.get(i));
    }
  }
  return out;
}
function write(mesh, g, plate) {
  const p = mesh.listPrimitives()[0], accessor = (type, a) => doc.createAccessor().setType(type).setArray(a).setBuffer(buffer);
  p.setAttribute('POSITION', accessor('VEC3', Float32Array.from(g.P))).setAttribute('NORMAL', accessor('VEC3', Float32Array.from(g.N)));
  p.setAttribute('TEXCOORD_0', plate ? accessor('VEC2', Float32Array.from(g.T)) : null);
  if (!plate) p.getMaterial().setBaseColorTexture(null);
  p.setAttribute('COLOR_0', accessor('VEC3', Uint8Array.from(g.C, v => Math.round(Math.min(1, v) * 255))).setNormalized(true));
  p.setIndices(accessor('SCALAR', g.P.length / 3 < 65536 ? Uint16Array.from(g.I) : Uint32Array.from(g.I)));
  p.getMaterial().setBaseColorFactor([1, 1, 1, 1]);
  console.log(p.getMaterial().getName(), g.I.length / 3, 'triangles', g.P.length / 3, 'vertices');
}
write(mesh(STONE[0]), compact(STONE.map(name => simplify(all[name]))));
for (const name of PLATES) write(mesh(name), compact([name === 'Ceiling roundel' ? all[name] : divide(all[name], .3)]), true);
for (const name of STONE.slice(1)) {
  const gone = mesh(name);
  for (const n of root.listNodes()) if (n.getMesh() === gone) n.dispose();
  gone.dispose();
}
await doc.transform(prune());
await io.write(target, doc);
