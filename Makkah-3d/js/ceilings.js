import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { relief } from './textures.js';

// The carved ceiling of the prayer halls. Every bay is a copy of
// models/Ornamental-Ceiling.glb, read from the lighter -scene file that
// tools/ornamental-ceiling.mjs writes. The source is a square of 6.4 m. Its rim
// hangs at y = RIM and the surfaces rise above it.
// Neighbouring coffers share one border: SEAM is the middle of the band that
// carries the corner roundels.
const HALF = 3.2, RIM = 2.983, SEAM = 2.815;
const {abs, min, max, log, sign, sin, cos, PI, round, hypot} = Math;

// Halls: the rim sits just above the inscription and the field stops 3 cm below
// the roof slab at 17.26 m. The recess is therefore 0.55 m deep, half as deep as
// in the model, and the baked shade keeps the look of the full depth. Nine
// coffers of 5 m fill a bay. The middle one carries the lamp.
const FOOT = 16.68, INNER = 7.9, RISE = .435, PLATE = 17.191;

export function prepareCoffer(scene) {
  scene.updateWorldMatrix(true, true);
  const parts = [];
  scene.traverse(mesh => {
    if (!mesh.isMesh) return;
    const {name, map} = mesh.material, stone = name === 'Carved ivory limestone';
    // The file interleaves its attributes and packs the colours. The builders
    // merge and weld plain arrays only.
    const geometry = new THREE.BufferGeometry().setIndex(mesh.geometry.index);
    for (const [key, size] of [['position', 3], ['normal', 3], ['color', 3], ...stone ? [] : [['uv', 2]]]) {
      const from = mesh.geometry.attributes[key], array = new Float32Array(from.count * size);
      for (let i = 0; i < from.count; i++) for (let k = 0; k < size; k++) array[i * size + k] = from.getComponent(i, k);
      geometry.setAttribute(key, new THREE.BufferAttribute(array, size));
    }
    geometry.applyMatrix4(mesh.matrixWorld);
    const material = new THREE.MeshStandardMaterial({name, map, vertexColors: true, roughness: .74});
    if (!stone) {
      // glTF textures start at the top, unlike the canvas maps relief() expects.
      const maps = relief(map, 2.2);
      for (const texture of Object.values(maps)) texture.flipY = false;
      material.normalScale.y = -1;
      Object.assign(material, maps);
    }
    returned(material);
    parts.push({stone, material, geometry});
  });
  // A flat margin behind the rim closes the slots between the corner roundels.
  const {material} = parts.find(part => part.stone), y = RIM + .055, a = HALF, b = 2.5, v = [], index = [];
  for (const [p, q] of [[[-a, -a], [a, -b]], [[-a, b], [a, a]], [[-a, -b], [-b, b]], [[b, -b], [a, b]]]) {
    const k = v.length / 3;
    v.push(p[0], y, p[1], q[0], y, p[1], q[0], y, q[1], p[0], y, q[1]);
    index.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  parts.push({stone: true, material, geometry: carvedPlane(v, index, null, [.80, .69, .55])});
  return {parts, stone: material, tracery: parts.find(part => part.material.name === 'Stone tracery').material};
}

// Light returned by the marble floor. It follows the carved colour and shade,
// at the strength that the earlier ceiling had.
function returned(material) {
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
      'totalEmissiveRadiance = diffuseColor.rgb * vec3(.28, .225, .17);');
  };
  material.customProgramCacheKey = () => 'carved-ceiling';
}

// Level surface that faces the floor, with the colour the carved finishes expect.
export function carvedPlane(vertices, indices, at, tint = [.94, .82, .67]) {
  const geometry = new THREE.BufferGeometry(), n = vertices.length / 3, uv = [], normal = [], color = [];
  for (let i = 0; i < n; i++) {
    if (at) uv.push(...at(vertices[i * 3], vertices[i * 3 + 1], vertices[i * 3 + 2]));
    normal.push(0, -1, 0);
    color.push(...tint);
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  if (at) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geometry.setIndex(indices);
  return geometry;
}

// Tiles that fill a bay: as square as possible, and close to six metres.
function tiling(width, depth) {
  let best = null;
  for (let i = 1; i < 5; i++) for (let j = 1; j < 5; j++) {
    const cost = abs(log(width * j / (depth * i))) + .3 * abs(log(width / i * 2 / 6));
    if (!best || cost < best.cost) best = {i, j, cost};
  }
  return best;
}

export function hallCoffers(Assembly, m, coffer) {
  // The carving is cut into groups of about four bays with their own levels of
  // detail. The plates and edges are light and need few draws.
  const stones = new Assembly('Zone 1 • carved coffers'), plates = new Assembly('Zone 1 • coffer plates');
  stones.clusterExtent = 30;
  plates.clusterExtent = 100;
  // Each coffer ends at its seams. The outer half of the border and of its
  // roundels follows separately along the edges of the bay.
  const edges = ['sides', 'corners'].map(name => {
    const pair = [new Assembly('Zone 1 • carved coffer ' + name), new Assembly('Zone 1 • coffer plate ' + name)];
    pair[0].clusterExtent = pair[1].clusterExtent = 100;
    return pair;
  });
  for (const {stone, material, geometry} of coffer.parts) {
    const cut = slice(slice(geometry, [-SEAM, SEAM], 0), [-SEAM, SEAM], 2).translate(0, -RIM, 0);
    const add = (part, test) => { const piece = pick(cut, test); if (piece) part.add(material, piece); };
    add(stone ? stones : plates, (x, z) => abs(x) < SEAM && abs(z) < SEAM);
    add(edges[0][stone ? 0 : 1], (x, z) => abs(x) < SEAM && z > SEAM);
    add(edges[1][stone ? 0 : 1], (x, z) => x > SEAM && z > SEAM);
  }
  const frames = new Assembly('Zone 1 • coffer margins');
  for (let k = 0; k < 4; k++) frames.add(m.plaster, new THREE.PlaneGeometry(16.8, .52).rotateX(PI / 2),
    8.14 * sin(k * PI / 2), FOOT + .05, 8.14 * cos(k * PI / 2), k * PI / 2);
  const roses = new Assembly('Zone 1 • ceiling roses');
  roses.drum(m.brass, .34, 1, 0, 1, 16);
  roses.drum(m.brass, 1.06, 1.06, .86, .93, 16);

  const bays = [], hung = [], known = new Map();
  const local = (bay, p) => {
    const x = p.x - bay.p.x, z = p.y - bay.p.y, c = cos(bay.yaw), s = sin(bay.yaw);
    return [x * c - z * s, x * s + z * c];
  };
  const world = (p, yaw, x, z) => new THREE.Vector2(p.x + x * cos(yaw) + z * sin(yaw), p.y - x * sin(yaw) + z * cos(yaw));

  function bay(p, yaw, width, depth) {
    const w = INNER * width / 18, d = INNER * depth / 18, {i, j} = tiling(w, d), lip = HALF - SEAM;
    const sx = w / (i * SEAM + lip), sz = d / (j * SEAM + lip), tiles = [];
    const put = (parts, x, z, k) => {
      const turned = k % 2 === 1, q = world(p, yaw, x, z);
      for (const part of parts) part.place(q, yaw + k * PI / 2, turned ? sz : sx, RISE, turned ? sx : sz, FOOT);
    };
    frames.place(p, yaw, width / 18, 1, depth / 18);
    for (let a = 0; a < i; a++) for (let b = 0; b < j; b++) {
      const x = (2 * a + 1 - i) * SEAM * sx, z = (2 * b + 1 - j) * SEAM * sz;
      put([stones, plates], x, z, 0);
      // Quarter turns, starting at the side that faces +z.
      const outer = [b === j - 1, a === i - 1, b === 0, a === 0];
      outer.forEach((edge, k) => {
        if (edge) put(edges[0], x, z, k);
        if (edge && outer[(k + 1) % 4]) put(edges[1], x, z, k);
      });
      tiles.push({x, z, sx, sz});
    }
    bays.push({p, yaw, w, d, tiles, open: [8.2 * width / 18, 8.2 * depth / 18]});
  }

  // Height of the carving over a point of the model.
  function surface(x, z) {
    const key = round(x * 200) + ',' + round(z * 200);
    if (!known.has(key)) known.set(key, coffer.parts.reduce((low, {geometry: {index, attributes: {position: v}}}) => {
      for (let t = 0; t < index.count; t += 3) {
        const [a, b, c] = [index.getX(t), index.getX(t + 1), index.getX(t + 2)];
        const ax = v.getX(a), az = v.getZ(a), bx = v.getX(b) - ax, bz = v.getZ(b) - az, cx = v.getX(c) - ax, cz = v.getZ(c) - az;
        const area = bx * cz - cx * bz;
        if (abs(area) < 1e-9) continue;
        const u = ((x - ax) * cz - cx * (z - az)) / area, w = (bx * (z - az) - (x - ax) * bz) / area;
        if (u >= 0 && w >= 0 && u + w <= 1) low = min(low, v.getY(a) + u * (v.getY(b) - v.getY(a)) + w * (v.getY(c) - v.getY(a)));
      }
      return low;
    }, Infinity));
    return known.get(key);
  }
  function height(p) {
    for (const bay of bays) {
      const [x, z] = local(bay, p);
      if (abs(x) > bay.w || abs(z) > bay.d) continue;
      const tile = bay.tiles.find(t => abs(x - t.x) <= t.sx * HALF + 1e-6 && abs(z - t.z) <= t.sz * HALF + 1e-6);
      const y = surface((x - tile.x) / tile.sx, (z - tile.z) / tile.sz);
      return FOOT + ((y < 9 ? y : RIM) - RIM) * RISE;
    }
    return PLATE;
  }

  // Fittings are hung once every bay is known. A rose closes each rod against
  // the stone, at the height of the carving there.
  const ROSE = {tiers: [.46, .40], lantern: [.42, .34], pendant: [.29, .46], rings: [.17, .16]};
  function hang() {
    for (const {p, yaw, kind, halo, spread} of hung) {
      const [radius, tall] = ROSE[kind];
      const points = kind !== 'rings' ? [p] : [5.23, 3.38].flatMap(r => Array.from({length: 8}, (_, k) =>
        world(p, yaw, .64 * r * sin(k * PI / 4), .64 * r * cos(k * PI / 4))));
      for (const q of points) roses.place(q, yaw, radius, tall, radius, height(q) - tall + .03);
      halo.place(p, yaw, spread, 1, spread, height(p) - .10 - 17.05);
    }
  }
  return {
    parts: [stones, plates, ...edges.flat(), frames, roses], bay, hang, height,
    fixture(p, yaw, kind, halo, spread) { hung.push({p: p.clone(), yaw, kind, halo, spread}); },
    openings: () => bays.map(({p, yaw, open: [w, d]}) => [[-w, -d], [w, -d], [w, d], [-w, d]].map(([x, z]) => world(p, yaw, x, z)))
  };
}

// One coffer bent along a vault. `at(run)` gives a point of the vault profile as
// [z, y] with its inward normal [nz, ny]. The rim stands `lift` in front of the
// profile and the field lies `deep` behind the rim. The roundels stay round:
// only the straight parts between them stretch to fill width and length.
export function bendCoffer(coffer, stone, {x, run, at, lift, deep}) {
  const wide = x[1] - x[0], long = run[1] - run[0], s = min(wide, long) / 2 / HALF, k = deep / 1.27;
  const map = (t, half) => {
    const a = abs(t), i = .85, o = 2.43, far = half - (HALF - o) * s;
    return sign(t) * (a <= i ? a * s : a >= o ? half - (HALF - a) * s : i * s + (a - i) / (o - i) * (far - i * s));
  };
  const step = .30 / s, cuts = [-2.43, -.85, .85, 2.43];
  for (let z = -HALF + step; z < HALF; z += step) cuts.push(z);
  const list = coffer.parts.filter(part => part.stone === stone).map(({material, geometry}) => {
    const cut = slice(geometry, cuts.sort((a, b) => a - b)), {position: p, normal: n} = cut.attributes;
    for (let i = 0; i < p.count; i++) {
      const along = (run[0] + run[1]) / 2 + map(p.getZ(i), long / 2), {z, y, nz, ny} = at(along);
      const d = lift - (p.getY(i) - RIM) * k;
      p.setXYZ(i, (x[0] + x[1]) / 2 + map(p.getX(i), wide / 2), y + ny * d, z + nz * d);
      const a = n.getX(i) / s, b = -n.getY(i) / k, c = n.getZ(i) / s, l = hypot(a, b, c);
      n.setXYZ(i, a / l, (b * ny + c * nz) / l, (b * nz - c * ny) / l);
    }
    return {material, geometry: cut};
  });
  if (!stone) return list;
  return [{material: coffer.stone, geometry: mergeGeometries(list.map(part => part.geometry))}];
}

// The triangles of a loose list whose centre passes a test, or null.
function pick(geometry, test) {
  const {position: p} = geometry.attributes, kept = [];
  for (let i = 0; i < p.count; i += 3)
    if (test((p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3)) kept.push(i, i + 1, i + 2);
  if (!kept.length) return null;
  const result = new THREE.BufferGeometry();
  for (const [name, {array, itemSize}] of Object.entries(geometry.attributes))
    result.setAttribute(name, new THREE.BufferAttribute(Float32Array.from({length: kept.length * itemSize}, (_, k) => array[kept[Math.floor(k / itemSize)] * itemSize + k % itemSize]), itemSize));
  return result;
}

// Cut every triangle at the given planes across one axis.
function slice(geometry, cuts, axis = 2) {
  const names = Object.keys(geometry.attributes), sizes = names.map(name => geometry.attributes[name].itemSize);
  const width = sizes.reduce((a, b) => a + b), out = [];
  const read = i => names.flatMap((name, k) => Array.from({length: sizes[k]}, (_, j) => geometry.attributes[name].getComponent(i, j)));
  // Both neighbours of an edge must cut it at the same point, bit for bit.
  const cross = (a, b, z) => {
    if (a[axis] > b[axis]) [a, b] = [b, a];
    const t = (z - a[axis]) / (b[axis] - a[axis]), v = a.map((value, i) => value + t * (b[i] - value));
    v[axis] = z;
    return v;
  };
  const {index} = geometry, at = i => index ? index.getX(i) : i;
  for (let t = 0; t < (index ?? geometry.attributes.position).count; t += 3) {
    let rest = [read(at(t)), read(at(t + 1)), read(at(t + 2))];
    const emit = poly => { for (let i = 2; i < poly.length; i++) out.push(...poly[0], ...poly[i - 1], ...poly[i]); };
    const high = max(...rest.map(v => v[axis])), low = min(...rest.map(v => v[axis]));
    for (const z of cuts) {
      if (z <= low + 1e-6 || z >= high - 1e-6) continue;
      const below = [], above = [];
      rest.forEach((a, i) => {
        const b = rest[(i + 1) % rest.length];
        if (a[axis] <= z) below.push(a);
        if (a[axis] >= z) above.push(a);
        if (a[axis] < z && b[axis] > z || a[axis] > z && b[axis] < z) { const c = cross(a, b, z); below.push(c); above.push(c); }
      });
      emit(below);
      rest = above;
    }
    emit(rest);
  }
  const result = new THREE.BufferGeometry(), count = out.length / width;
  let offset = 0;
  names.forEach((name, k) => {
    const array = new Float32Array(count * sizes[k]);
    for (let i = 0; i < count; i++) for (let j = 0; j < sizes[k]; j++) array[i * sizes[k] + j] = out[i * width + offset + j];
    result.setAttribute(name, new THREE.BufferAttribute(array, sizes[k]));
    offset += sizes[k];
  });
  return result;
}
