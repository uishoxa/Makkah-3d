import * as THREE from 'three';

// Spatial culling and level of detail for the finished scene.
//
// The builders describe each module as one batch that may span the whole
// mosque. `partition` runs once, last, and cuts those batches into compact
// clusters with exact bounds. `select` then runs before every pass with that
// pass's own camera: it drops clusters outside the view and picks geometry
// whose largest departure from the original stays below a set number of
// pixels. Nothing is hidden because of its distance.
//
// The original batches stay in the scene for the GLB export and for code that
// finds a mesh by name. They draw nothing once their clusters exist.

// Largest departure from the original surface at each level, in metres before
// the scale of the instance.
const STEPS = [.006, .02, .06, .18, .5];
const LEVELS = STEPS.length + 1;
const { min, max, abs, ceil, hypot, sqrt } = Math;

// ---------------------------------------------------------------------------
// Geometry

const size = geometry => (geometry.index ?? geometry.attributes.position).count / 3;

function indexed(array, vertices) {
  return new THREE.BufferAttribute(vertices > 65535 ? new Uint32Array(array) : new Uint16Array(array), 1);
}

// Share the vertices of a triangle soup that agree in every attribute, bit by
// bit. The picture is identical and the GPU shades each vertex once.
function weld(geometry) {
  if (geometry.index) return geometry;
  const list = Object.values(geometry.attributes), count = list[0].count;
  if (list.some(a => !(a.array instanceof Float32Array))) return geometry;
  const bits = list.map(a => new Uint32Array(a.array.buffer, a.array.byteOffset, a.array.length));
  let slots = 1024;
  while (slots < count * 2) slots *= 2;
  const table = new Int32Array(slots).fill(-1), order = new Uint32Array(count), kept = [];
  for (let i = 0; i < count; i++) {
    let hash = 0;
    for (let a = 0; a < list.length; a++) for (let n = list[a].itemSize, k = i * n; k < (i + 1) * n; k++) hash = Math.imul(hash ^ bits[a][k], 0x9e3779b1) ^ hash >>> 15;
    search: for (let slot = (hash ^ hash >>> 13) & slots - 1; ; slot = slot + 1 & slots - 1) {
      const at = table[slot];
      if (at < 0) { table[slot] = order[i] = kept.length; kept.push(i); break; }
      const from = kept[at];
      for (let a = 0; a < list.length; a++) for (let n = list[a].itemSize, k = 0; k < n; k++)
        if (bits[a][i * n + k] !== bits[a][from * n + k]) continue search;
      order[i] = at;
      break;
    }
  }
  if (kept.length > count * .9) return geometry;
  const result = new THREE.BufferGeometry();
  result.name = geometry.name;
  for (const name in geometry.attributes) {
    const { array, itemSize, normalized } = geometry.attributes[name], packed = new Float32Array(kept.length * itemSize);
    for (let i = 0; i < kept.length; i++) for (let k = 0; k < itemSize; k++) packed[i * itemSize + k] = array[kept[i] * itemSize + k];
    result.setAttribute(name, new THREE.BufferAttribute(packed, itemSize, normalized));
  }
  result.setIndex(indexed(order, kept.length));
  result.boundingBox = geometry.boundingBox;
  result.boundingSphere = geometry.boundingSphere;
  return result;
}

// Metres of surface per unit of texture coordinate.
function textureScale({ attributes: { position: p, uv }, index }) {
  if (!uv || !index) return 0;
  let area = 0, flat = 0;
  const skip = 3 * max(1, Math.floor(index.count / 3 / 400));
  for (let i = 0; i + 2 < index.count; i += skip) {
    const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
    const x = p.getX(b) - p.getX(a), y = p.getY(b) - p.getY(a), z = p.getZ(b) - p.getZ(a);
    const u = p.getX(c) - p.getX(a), v = p.getY(c) - p.getY(a), w = p.getZ(c) - p.getZ(a);
    area += hypot(y * w - z * v, z * u - x * w, x * v - y * u);
    flat += abs((uv.getX(b) - uv.getX(a)) * (uv.getY(c) - uv.getY(a)) - (uv.getX(c) - uv.getX(a)) * (uv.getY(b) - uv.getY(a)));
  }
  return flat > 0 ? sqrt(area / flat) : 0;
}

// Plain arrays for one geometry, ready to move to a worker.
function brief(full) {
  const { position, normal, uv, color } = full.attributes, count = position.count;
  const list = [normal, uv, color].filter(Boolean), width = list.reduce((n, a) => n + a.itemSize, 0);
  const extra = new Float32Array(count * width), metres = textureScale(full);
  let offset = 0;
  for (const { array, itemSize } of list) {
    for (let i = 0; i < count; i++) for (let k = 0; k < itemSize; k++) extra[i * width + offset + k] = array[i * itemSize + k];
    offset += itemSize;
  }
  return {
    position: new Float32Array(position.array), extra, width, steps: STEPS,
    radius: full.boundingSphere.radius,
    index: full.index ? new Uint32Array(full.index.array) : Uint32Array.from({ length: count }, (_, i) => i),
    // Shading, texture and colour count as distance: a level may not bend a
    // highlight or slide a pattern further than it may move the surface.
    weights: STEPS.map(step => [...normal ? [step * .8, step * .8, step * .8] : [],
      ...new Array(uv?.itemSize ?? 0).fill(metres * .5), ...new Array(color?.itemSize ?? 0).fill(step * 2)])
  };
}

// Every level reads the vertices of the first and only brings its own index.
// A level that saves little repeats the one before it.
function fill(levels, found) {
  const full = levels[0];
  found.forEach((index, i) => {
    if (!index) { levels[i + 1] = levels[i]; return; }
    const next = levels[i + 1] = new THREE.BufferGeometry();
    next.name = full.name;
    for (const name in full.attributes) next.setAttribute(name, full.attributes[name]);
    next.setIndex(indexed(index, full.attributes.position.count));
    next.boundingBox = full.boundingBox;
    next.boundingSphere = full.boundingSphere;
  });
}

// Fill all ladders on spare processor cores while the page uploads textures.
// Without workers the page does it, and without WebAssembly only the levels
// are missing. Culling works all the same.
async function refine(ladders) {
  const jobs = ladders.sort((a, b) => size(b[0]) - size(a[0])), url = new URL('./simplify.js', import.meta.url);
  let next = 0, workers = [];
  const run = worker => new Promise((resolve, reject) => {
    let levels;
    const give = () => {
      if (next >= jobs.length) { worker.terminate(); resolve(); return; }
      levels = jobs[next++];
      const job = brief(levels[0]);
      worker.postMessage(job, [job.position.buffer, job.extra.buffer, job.index.buffer]);
    };
    worker.onmessage = ({ data }) => { fill(levels, data.levels); give(); };
    worker.onerror = event => { event.preventDefault(); next = 0; reject(new Error('No worker')); };
    give();
  });
  try {
    for (let i = Math.max(1, min(4, (navigator.hardwareConcurrency ?? 4) - 1)); i--;) workers.push(new Worker(url, { type: 'module' }));
    await Promise.all(workers.map(run));
  } catch {
    for (const worker of workers) worker.terminate();
    try {
      const { ready, reduce } = await import('./simplify.js');
      await ready;
      for (const levels of jobs) {
        fill(levels, reduce(brief(levels[0])));
        await new Promise(resolve => setTimeout(resolve));
      }
    } catch (error) { console.info('Full geometry only', error); }
  }
}

// ---------------------------------------------------------------------------
// Clusters

// Halve the longest side of the set at its median until each part is small
// enough to be worth a draw of its own.
function halve(centres, ids, weight, limit, extent, out) {
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  for (const i of ids) for (let k = 0; k < 3; k++) {
    low[k] = min(low[k], centres[i * 3 + k]);
    high[k] = max(high[k], centres[i * 3 + k]);
  }
  const spans = low.map((v, k) => high[k] - v), axis = spans.indexOf(max(...spans));
  if (ids.length < 2 || ids.length * weight <= limit || spans[axis] <= extent) { out.push(ids); return; }
  const sorted = Array.from(ids).sort((a, b) => centres[a * 3 + axis] - centres[b * 3 + axis] || a - b);
  // Cut at the widest gap near the middle, so that a bay stays whole.
  let cut = sorted.length >> 1, best = -1;
  for (let i = ceil(sorted.length * .3); i <= sorted.length * .7; i++) {
    if (!i || i >= sorted.length) continue;
    const gap = centres[sorted[i] * 3 + axis] - centres[sorted[i - 1] * 3 + axis];
    if (gap > best + 1e-3) { best = gap; cut = i; }
  }
  halve(centres, sorted.slice(0, cut), weight, limit, extent, out);
  halve(centres, sorted.slice(cut), weight, limit, extent, out);
}

const still = mesh => mesh.onBeforeRender === THREE.Object3D.prototype.onBeforeRender &&
  mesh.onAfterRender === THREE.Object3D.prototype.onAfterRender && !Array.isArray(mesh.material) &&
  !mesh.children.length && !mesh.customDepthMaterial && !mesh.morphTargetInfluences &&
  (!mesh.isInstancedMesh || mesh.instanceMatrix.usage === THREE.StaticDrawUsage) &&
  !Object.values(mesh.geometry.attributes).some(a => a.isInstancedBufferAttribute || a.isInterleavedBufferAttribute);

// `skip` holds meshes that move or answer raycasts. `close` is a root whose
// parts are held to a third of the usual tolerance. `limit` is the number of
// triangles a cluster may hold and `extent` the size in metres below which a
// cluster is not cut any further.
export function partition(scene, skip = [], { close, limit = 10000, extent = 40 } = {}) {
  scene.updateMatrixWorld(true);
  const near = new Set();
  close?.traverse(node => near.add(node));
  const omit = new Set(skip), meshes = [], use = new Map();
  scene.traverse(mesh => {
    if (!mesh.isMesh || omit.has(mesh) || !still(mesh)) return;
    meshes.push(mesh);
    use.set(mesh.geometry, (use.get(mesh.geometry) ?? 0) + size(mesh.geometry) * (mesh.isInstancedMesh ? mesh.count : 1));
  });
  // Levels are worth their memory only where they save a fair share of work.
  const ladders = new Map(), worth = [];
  for (const [geometry, triangles] of use) {
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    const full = weld(geometry);
    const levels = new Array(LEVELS).fill(full);
    ladders.set(geometry, levels);
    if (triangles > 2500 && size(full) >= 24) worth.push(levels);
  }

  const parts = [], world = new THREE.Matrix4(), box = new THREE.Box3(), scale = new THREE.Vector3(), centre = new THREE.Vector3();
  function add(mesh, bounds, levels, factor, original = levels[0]) {
    mesh.frustumCulled = false;                    // tested here, against the exact box
    parts.push({ mesh, mask: mesh.layers.mask, levels, factor: near.has(mesh) || near.has(mesh.parent) ? 3 * factor : factor, original, bounds: bounds.clone(),
      level: new Uint8Array(4), layered: false });
  }
  for (const mesh of meshes) {
    const { geometry } = mesh, levels = ladders.get(geometry);
    const single = !mesh.isInstancedMesh || mesh.count === 1, triangles = size(geometry);
    const pose = i => { if (mesh.isInstancedMesh) { mesh.getMatrixAt(i, world); world.premultiply(mesh.matrixWorld); } else world.copy(mesh.matrixWorld); return world; };
    const stretch = () => { const e = world.elements; return max(hypot(e[0], e[1], e[2]), hypot(e[4], e[5], e[6]), hypot(e[8], e[9], e[10])); };

    if (single) {
      pose(0);
      const whole = geometry.boundingBox.clone().applyMatrix4(world), factor = stretch();
      whole.getSize(scale);
      if (triangles > limit * 1.5 && max(scale.x, scale.y, scale.z) > extent * 1.5 && !mesh.material.transparent) {
        // One large surface: sectors share its vertices and split its index.
        const { position } = geometry.attributes, index = geometry.index;
        const at = index ? i => index.getX(i) : i => i, centres = new Float32Array(triangles * 3), ids = [];
        for (let t = 0; t < triangles; t++) {
          centre.set(0, 0, 0);
          for (let k = 0; k < 3; k++) centre.add(scale.fromBufferAttribute(position, at(t * 3 + k)));
          centre.multiplyScalar(1 / 3).applyMatrix4(world).toArray(centres, t * 3);
          ids.push(t);
        }
        const groups = [];
        halve(centres, ids, 1, limit * 3, extent, groups);
        for (const group of groups) {
          const cut = new THREE.BufferGeometry(), order = new Uint32Array(group.length * 3);
          group.sort((a, b) => a - b).forEach((t, i) => { for (let k = 0; k < 3; k++) order[i * 3 + k] = at(t * 3 + k); });
          for (const name in geometry.attributes) cut.setAttribute(name, geometry.attributes[name]);
          cut.setIndex(new THREE.BufferAttribute(position.count > 65535 ? order : new Uint16Array(order), 1));
          cut.name = geometry.name;
          cut.boundingBox = new THREE.Box3();
          for (const i of order) cut.boundingBox.expandByPoint(centre.fromBufferAttribute(position, i));
          cut.boundingSphere = cut.boundingBox.getBoundingSphere(new THREE.Sphere());
          const piece = attach(mesh, mesh.isInstancedMesh ? new THREE.InstancedMesh(cut, mesh.material, 1) : new THREE.Mesh(cut, mesh.material));
          if (piece.isInstancedMesh) {
            piece.instanceMatrix.array.set(mesh.instanceMatrix.array.subarray(0, 16));
            if (mesh.instanceColor) piece.instanceColor = mesh.instanceColor;
            piece.boundingSphere = cut.boundingSphere.clone().applyMatrix4(world.fromArray(mesh.instanceMatrix.array));
            pose(0);
          }
          add(piece, box.copy(cut.boundingBox).applyMatrix4(world), new Array(LEVELS).fill(cut), factor);
        }
        mesh.layers.mask = 0;
      } else {
        if (mesh.isInstancedMesh && !mesh.boundingSphere) mesh.computeBoundingSphere();
        add(mesh, whole, levels, factor, geometry);
      }
      continue;
    }

    const centres = new Float32Array(mesh.count * 3), ids = [];
    for (let i = 0; i < mesh.count; i++) {
      centre.copy(geometry.boundingSphere.center).applyMatrix4(pose(i)).toArray(centres, i * 3);
      ids.push(i);
    }
    const groups = [];
    // Panes and glows keep one batch, so their blending order does not change.
    if (mesh.material.transparent) groups.push(ids);
    else halve(centres, ids, triangles, limit, geometry.userData.clusterExtent ?? extent, groups);
    for (const group of groups) {
      let target = mesh, factor = 0;
      const bounds = new THREE.Box3();
      for (const i of group) {
        bounds.union(box.copy(geometry.boundingBox).applyMatrix4(pose(i)));
        factor = max(factor, stretch());
      }
      if (groups.length > 1) {
        target = attach(mesh, new THREE.InstancedMesh(geometry, mesh.material, group.length));
        if (mesh.instanceColor) target.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(group.length * 3), 3);
        group.sort((a, b) => a - b).forEach((from, to) => {
          target.instanceMatrix.array.set(mesh.instanceMatrix.array.subarray(from * 16, from * 16 + 16), to * 16);
          if (mesh.instanceColor) target.instanceColor.array.set(mesh.instanceColor.array.subarray(from * 3, from * 3 + 3), to * 3);
        });
        target.computeBoundingSphere();
      } else if (!mesh.boundingSphere) mesh.computeBoundingSphere();
      add(target, bounds, levels, factor, geometry);
    }
    if (groups.length > 1) mesh.layers.mask = 0;
  }
  function attach(mesh, piece) {
    piece.name = mesh.name;
    piece.userData.cluster = true;                 // the export reads the original instead
    piece.layers.mask = mesh.layers.mask;
    for (const field of ['castShadow', 'receiveShadow', 'renderOrder']) piece[field] = mesh[field];
    piece.matrixAutoUpdate = false;
    mesh.add(piece);
    piece.matrixWorld.copy(mesh.matrixWorld);
    return piece;
  }
  const ready = refine(worth).then(() => {
    for (const part of parts) part.layered = part.levels.some(g => g !== part.levels[0]);
  });
  return { ready, ...selector(parts) };
}

function selector(parts) {
  const n = parts.length, boxes = new Float32Array(n * 6);
  parts.forEach(({ bounds: b }, i) => boxes.set([b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z], i * 6));
  const clip = new THREE.Matrix4(), eye = new THREE.Vector3(), planes = new Float64Array(20);
  let tolerance = 1;

  // `lane` keeps the level of each cluster per kind of pass, so that a mirror
  // does not disturb the hysteresis of the main view.
  function select(camera, height, lane = 0, coarser = 1) {
    clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const e = clip.elements;
    // Left, right, bottom, top and near. A mirror bends its far plane, and
    // nothing in the site lies beyond the real one.
    for (let p = 0; p < 5; p++) {
      const row = p < 2 ? 0 : p < 4 ? 1 : 2, sign = p % 2 ? -1 : 1;
      for (let k = 0; k < 4; k++) planes[p * 4 + k] = e[3 + k * 4] + sign * e[row + k * 4];
    }
    eye.setFromMatrixPosition(camera.matrixWorld);
    const { x, y, z } = eye, flat = camera.isOrthographicCamera;
    const zoom = height / 2 * camera.projectionMatrix.elements[5], allowed = tolerance * coarser;
    const seen = camera.layers.mask;
    for (let i = 0; i < n; i++) {
      const part = parts[i], { mesh } = part;
      if (!(part.mask & seen)) { mesh.layers.mask = 0; continue; }
      const o = i * 6, x0 = boxes[o], y0 = boxes[o + 1], z0 = boxes[o + 2], x1 = boxes[o + 3], y1 = boxes[o + 4], z1 = boxes[o + 5];
      let inside = true;
      for (let p = 0; p < 20; p += 4) {
        const a = planes[p], b = planes[p + 1], c = planes[p + 2];
        if (a * (a > 0 ? x1 : x0) + b * (b > 0 ? y1 : y0) + c * (c > 0 ? z1 : z0) + planes[p + 3] < 0) { inside = false; break; }
      }
      if (!inside) { mesh.layers.mask = 0; continue; }
      mesh.layers.mask = part.mask;
      if (!part.layered) continue;
      let level = 0;
      if (allowed > 0) {
        const dx = max(x0 - x, 0, x - x1), dy = max(y0 - y, 0, y - y1), dz = max(z0 - z, 0, z - z1);
        const pixels = part.factor * (flat ? zoom : zoom / max(.05, sqrt(dx * dx + dy * dy + dz * dz)));
        const before = part.level[lane];
        while (level < STEPS.length && STEPS[level] * pixels < allowed * (level < before ? 1 : .8)) level++;
      }
      part.level[lane] = level;
      const geometry = part.levels[level];
      if (mesh.geometry !== geometry) mesh.geometry = geometry;
    }
  }
  // Everything at one level, for a shadow capture or the warm-up. Without a
  // level, the geometry the builders made, for an export.
  function all(level) {
    for (let i = 0; i < n; i++) {
      const { mesh, mask, levels, original } = parts[i];
      mesh.layers.mask = mask;
      mesh.geometry = level === undefined ? original : levels[level];
    }
  }
  // `select` writes every mask again, so either may be called at any time.
  return { parts, select, all, setTolerance(value) { tolerance = value; } };
}
