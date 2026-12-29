// Prepares models/Hajar-al-Aswad-Corner.glb for the walkable scene and writes
// models/Hajar-al-Aswad-Corner-scene.glb. Run it again after the source changes.
//
//   npm i --prefix <any folder> @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp
//   node black-stone-corner.mjs <source.glb> <target.glb>       (from a copy in that folder)
//
// - The source corner is turned by about three degrees. Its two silk faces are
//   fitted with lines, and the model is moved so that they meet the walls of
//   the Kaaba: afterwards both lie on z = -|x|, with the sharp corner at x = 0.
// - The section is cropped above the Shadherwan. The lower part of the gold
//   band and the granite is mirrored, so the opening reaches the hem.
// - The silk patch, its hem and cord and the marble block are left out. The
//   Kiswah and the Shadherwan of the scene take their place.
// - Meshes are simplified within a quarter of a millimetre.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const [source, target] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(source), root = doc.getRoot();
await MeshoptSimplifier.ready;

const mesh = key => root.listMeshes().find(m => m.getName().startsWith(key));
function read(key) {
  // Colours are stored as normalised integers, which getElement decodes.
  const p = mesh(key).listPrimitives()[0], get = s => {
    const a = p.getAttribute(s), n = a.getElementSize(), out = new Float32Array(a.getCount() * n), e = [];
    for (let i = 0; i < a.getCount(); i++) out.set(a.getElement(i, e), i * n);
    return out;
  };
  return {P: Float32Array.from(get('POSITION')), N: Float32Array.from(get('NORMAL')), T: Float32Array.from(get('TEXCOORD_0')),
    C: Float32Array.from(get('COLOR_0')), I: Uint32Array.from(p.getIndices().getArray())};
}
const SIZE = {P: 3, N: 3, T: 2, C: 3};

// Least-squares line z = m |x| + c through the outer face of the silk.
const silk = read('04');
const wall = side => {
  let n = 0, sx = 0, sz = 0, sxx = 0, sxz = 0;
  for (let i = 0; i < silk.P.length; i += 3) {
    const x = silk.P[i] * side, z = silk.P[i + 2];
    if (silk.N[i + 2] < .45 || x < .38 || x > .55) continue;
    n++; sx += x; sz += z; sxx += x * x; sxz += x * z;
  }
  const m = (n * sxz - sx * sz) / (n * sxx - sx * sx);
  return {m: m * side, c: (sz - m * sx) / n, angle: Math.atan(-m)};
};
const left = wall(-1), right = wall(1);
const cx = (right.c - left.c) / (left.m - right.m), cz = left.m * cx + left.c;
const turn = (right.angle - left.angle) / 2, cos = Math.cos(turn), sin = Math.sin(turn);
console.log({corner: [cx, cz], turnDegrees: turn * 180 / Math.PI, included: 180 - (left.angle + right.angle) * 180 / Math.PI});
function seat(g) {
  for (const [a, ox, oz] of [[g.P, cx, cz], [g.N, 0, 0]]) for (let i = 0; i < a.length; i += 3) {
    const x = a[i] - ox, z = a[i + 2] - oz;
    a[i] = x * cos - z * sin; a[i + 2] = x * sin + z * cos;
  }
  return g;
}

// Cut with the half-space f(vertex) >= 0, interpolating every attribute.
function clip(g, f) {
  const out = {P: [], N: [], T: [], C: [], I: []}, kept = new Map();
  const push = at => { for (const k in SIZE) out[k].push(...at[k]); return out.P.length / 3 - 1; };
  const vertex = i => Object.fromEntries(Object.entries(SIZE).map(([k, n]) => [k, [...g[k].subarray(i * n, i * n + n)]]));
  const keep = i => { if (!kept.has(i)) kept.set(i, push(vertex(i))); return kept.get(i); };
  const h = Float32Array.from({length: g.P.length / 3}, (_, i) => f(g.P[i * 3], g.P[i * 3 + 1], g.P[i * 3 + 2]));
  for (let t = 0; t < g.I.length; t += 3) {
    const tri = [g.I[t], g.I[t + 1], g.I[t + 2]], poly = [];
    for (let k = 0; k < 3; k++) {
      const a = tri[k], b = tri[(k + 1) % 3];
      if (h[a] >= 0) poly.push(keep(a));
      if (h[a] >= 0 !== h[b] >= 0) {
        const key = a < b ? a + '_' + b : b + '_' + a;
        if (!kept.has(key)) {
          const s = h[a] / (h[a] - h[b]), A = vertex(a), B = vertex(b);
          kept.set(key, push(Object.fromEntries(Object.keys(SIZE).map(k => [k, A[k].map((v, i) => v + (B[k][i] - v) * s)]))));
        }
        poly.push(kept.get(key));
      }
    }
    for (let k = 2; k < poly.length; k++) out.I.push(poly[0], poly[k - 1], poly[k]);
  }
  for (const k in out) out[k] = k === 'I' ? Uint32Array.from(out[k]) : Float32Array.from(out[k]);
  return out;
}
function mirrored(g, at) {
  const m = {P: g.P.slice(), N: g.N.slice(), T: g.T, C: g.C, I: g.I.slice()};
  for (let i = 1; i < m.P.length; i += 3) { m.P[i] = 2 * at - m.P[i]; m.N[i] = -m.N[i]; }
  for (let i = 0; i < m.I.length; i += 3) [m.I[i], m.I[i + 1]] = [m.I[i + 1], m.I[i]];
  return m;
}
function join(a, b) {
  const base = a.P.length / 3, out = {};
  for (const k in SIZE) out[k] = Float32Array.from([...[a[k], b[k]].flatMap(v => Array.from(v))]);
  out.I = Uint32Array.from([...a.I, ...Array.from(b.I, i => i + base)]);
  return out;
}

// The opening is widest here, where its edge runs straight down.
const WIDEST = -.205, FOOT = -.64;
const extend = (g, at) => {
  const top = clip(g, (x, y) => y - at);
  return clip(join(top, mirrored(top, at)), (x, y) => y - FOOT);
};
const parts = {
  '01': [read('01'), .00006], '02': [read('02'), .00006],
  '03': [extend(clip(clip(seat(read('03')), (x, y, z) => .40 - Math.abs(x)), (x, y) => .405 - y), -.385), .0003],
  '05': [extend(seat(read('05')), WIDEST), .00016],
  '06': [extend(seat(read('06')), WIDEST), .00016],
  '07': [extend(seat(read('07')), WIDEST), .00016],
};
for (const k of ['01', '02']) seat(parts[k][0]);

// Middle of the padded band on each side, as [distance from the bisector, y].
const outline = {}, band = parts['05'][0].P;
for (const [name, side] of [['left', -1], ['right', 1]]) {
  outline[name] = [];
  for (let y = FOOT + .005; y < .45; y += .015) {
    let near = 9, far = -9;
    for (let i = 0; i < band.length; i += 3) if (Math.abs(band[i + 1] - y) < .006 && band[i] * side > -.002) {
      near = Math.min(near, band[i] * side); far = Math.max(far, band[i] * side);
    }
    if (far > 0) outline[name].push([+((Math.max(0, near) + far) / 2).toFixed(4), +y.toFixed(4)]);
  }
}

let before = 0, after = 0;
for (const m of root.listMeshes()) {
  const key = m.getName().slice(0, 2), p = m.listPrimitives()[0];
  if (!parts[key]) { for (const n of root.listNodes()) if (n.getMesh() === m) n.dispose(); m.dispose(); continue; }
  const [g, error] = parts[key], radius = MeshoptSimplifier.getScale(g.P, 3);
  before += g.I.length / 3;
  const extra = new Float32Array(g.P.length / 3 * 6);
  for (let i = 0; i < extra.length / 6; i++) extra.set([...g.N.subarray(i * 3, i * 3 + 3), ...g.C.subarray(i * 3, i * 3 + 3)], i * 6);
  const [index] = MeshoptSimplifier.simplifyWithAttributes(g.I, g.P, 3, extra, 6, [.0015, .0015, .0015, .002, .002, .002].map(w => w / radius * 1),
    null, 0, error / radius, []);
  const [remap, unique] = MeshoptSimplifier.compactMesh(index);
  after += index.length / 3;
  const write = (semantic, type, a, n) => {
    const out = new Float32Array(unique * n);
    for (let i = 0; i < remap.length; i++) if (remap[i] !== 0xffffffff) out.set(a.subarray(i * n, i * n + n), remap[i] * n);
    p.setAttribute(semantic, doc.createAccessor().setType(type).setArray(out).setBuffer(root.listBuffers()[0]));
  };
  write('POSITION', 'VEC3', g.P, 3); write('NORMAL', 'VEC3', g.N, 3); write('TEXCOORD_0', 'VEC2', g.T, 2); write('COLOR_0', 'VEC3', g.C, 3);
  p.setAttribute('TANGENT', null);
  p.setIndices(doc.createAccessor().setType('SCALAR').setArray(unique < 65536 ? Uint16Array.from(index) : index).setBuffer(root.listBuffers()[0]));
  console.log(m.getName(), g.I.length / 3, '->', index.length / 3);
}
await doc.transform(prune());
for (const t of root.listTextures()) {
  // The silver and the stone keep their full maps. The rest is halved.
  const {width} = await sharp(t.getImage()).metadata();
  if (width < 1024 || /^(Silver|Stone)/.test(t.getName())) continue;
  const image = sharp(t.getImage()).resize(width / 2);
  t.setImage(new Uint8Array(await (t.getMimeType() === 'image/png' ? image.png({compressionLevel: 9}) : image.jpeg({quality: 90})).toBuffer()));
  console.log(t.getName(), width, t.getImage().length);
}
root.listNodes().find(n => n.getName() === 'Hajar al-Aswad').setExtras({outline,
  note: 'Made by tools/black-stone-corner.mjs from Hajar-al-Aswad-Corner.glb. Metres, +Y up. The walls are z = -|x|.'});
await io.write(target, doc);
console.log(before, '->', after, JSON.stringify(outline));
