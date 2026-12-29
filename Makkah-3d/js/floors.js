import * as THREE from 'three';

// Height lookup for the walk. Every upward-facing floor triangle is sorted
// into a grid of 4 m squares once, so that a step tests a handful of
// triangles instead of all of them. It answers exactly what a vertical ray
// through the floors would.
const CELL = 4;

export function floorIndex(meshes) {
  const corners = [], owner = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  meshes.forEach((mesh, id) => {
    mesh.updateWorldMatrix(true, false);
    const { index, attributes: { position } } = mesh.geometry, count = index ? index.count : position.count;
    const at = index ? i => index.getX(i) : i => i;
    for (let i = 0; i < count; i += 3) {
      a.fromBufferAttribute(position, at(i)).applyMatrix4(mesh.matrixWorld);
      b.fromBufferAttribute(position, at(i + 1)).applyMatrix4(mesh.matrixWorld);
      c.fromBufferAttribute(position, at(i + 2)).applyMatrix4(mesh.matrixWorld);
      n.crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize();
      if (!(n.y > .7)) continue;                   // walls, risers and undersides
      corners.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      owner.push(id);
      x0 = Math.min(x0, a.x, b.x, c.x); x1 = Math.max(x1, a.x, b.x, c.x);
      z0 = Math.min(z0, a.z, b.z, c.z); z1 = Math.max(z1, a.z, b.z, c.z);
    }
  });
  const points = new Float64Array(corners), wide = Math.ceil((x1 - x0) / CELL) + 1, deep = Math.ceil((z1 - z0) / CELL) + 1;
  const starts = new Uint32Array(wide * deep + 1), span = [0, 0, 0, 0];
  function cells(t) {
    const o = t * 9;
    span[0] = Math.floor((Math.min(points[o], points[o + 3], points[o + 6]) - x0) / CELL);
    span[1] = Math.floor((Math.max(points[o], points[o + 3], points[o + 6]) - x0) / CELL);
    span[2] = Math.floor((Math.min(points[o + 2], points[o + 5], points[o + 8]) - z0) / CELL);
    span[3] = Math.floor((Math.max(points[o + 2], points[o + 5], points[o + 8]) - z0) / CELL);
  }
  // Whether a triangle can reach a square, by the separating edges.
  function touches(t, i, k) {
    const o = t * 9, px = x0 + (i + .5) * CELL, pz = z0 + (k + .5) * CELL;
    for (let e = 0; e < 3; e++) {
      const p = o + e * 3, q = o + (e + 1) % 3 * 3, ex = points[q] - points[p], ez = points[q + 2] - points[p + 2];
      // Seen from above, the inside of an upward face lies on this side.
      if (ez * (px - points[p]) - ex * (pz - points[p + 2]) + (Math.abs(ex) + Math.abs(ez)) * (CELL / 2 + .01) < 0) return false;
    }
    return true;
  }
  const visit = write => {
    for (let t = 0; t < owner.length; t++) {
      cells(t);
      const [i0, i1, k0, k1] = span;
      for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) if (touches(t, i, k)) write(k * wide + i, t);
    }
  };
  visit(cell => { starts[cell + 1]++; });
  for (let i = 1; i < starts.length; i++) starts[i] += starts[i - 1];
  const list = new Uint32Array(starts[starts.length - 1]), fill = starts.slice();
  visit((cell, t) => { list[fill[cell]++] = t; });

  const hit = { y: 0, object: null };
  // The highest floor at (x, z) between two heights, or null. `accept` may
  // turn a floor down at that height. The result object is reused.
  return function find(x, z, low, high, accept) {
    const i = Math.floor((x - x0) / CELL), k = Math.floor((z - z0) / CELL);
    if (i < 0 || k < 0 || i >= wide || k >= deep) return null;
    hit.object = null;
    for (let s = starts[k * wide + i], end = starts[k * wide + i + 1]; s < end; s++) {
      const t = list[s], o = t * 9;
      const ax = points[o] - x, az = points[o + 2] - z, bx = points[o + 3] - x, bz = points[o + 5] - z, cx = points[o + 6] - x, cz = points[o + 8] - z;
      const u = bz * cx - bx * cz, v = cz * ax - cx * az, w = az * bx - ax * bz;
      if (u < 0 || v < 0 || w < 0) continue;
      const sum = u + v + w;
      if (!(sum > 0)) continue;
      const y = (u * points[o + 1] + v * points[o + 4] + w * points[o + 7]) / sum;
      if (y < low || y > high || hit.object && y <= hit.y || !accept(meshes[owner[t]], y)) continue;
      hit.y = y;
      hit.object = meshes[owner[t]];
    }
    return hit.object ? hit : null;
  };
}
