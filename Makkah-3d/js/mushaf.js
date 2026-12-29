import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// The mushafs on every shelf are copies of models/quran_3d_free.glb, "Quran 3D
// Free" by 3drec (CC BY 4.0, see models/CREDITS.md). A closed volume lies flat
// in the file. `prepareMushaf` stands it up: spine towards +Z, front cover
// towards -X, foot at y = 0. The model is 236 mm tall and 29 mm thick. The
// shelves hold the thicker printing of the same size, so THICK widens it.
const THICK = 1.4;

export function prepareMushaf(scene) {
  scene.updateWorldMatrix(true, true);
  const stand = new THREE.Matrix4().set(0, -THICK, 0, 0,  0, 0, 1, 0,  -1, 0, 0, 0,  0, 0, 0, 1);
  const parts = [], box = new THREE.Box3();
  scene.traverse(mesh => {
    if (!mesh.isMesh) return;
    let geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld).applyMatrix4(stand);
    for (const name of Object.keys(geometry.attributes))
      if (!['position', 'normal', 'uv'].includes(name)) geometry.deleteAttribute(name);
    const cover = /tex/.test(mesh.material.name);
    if (cover) geometry = gildSpine(geometry.toNonIndexed());
    geometry.computeBoundingBox();
    box.union(geometry.boundingBox);
    parts.push({geometry, material: new THREE.MeshStandardMaterial({
      name: cover ? 'Mushaf cover' : 'Mushaf pages', map: mesh.material.map, side: mesh.material.side,
      roughness: cover ? .48 : .8
    })});
  });
  const size = box.getSize(new THREE.Vector3()), centre = box.getCenter(new THREE.Vector3());
  for (const {geometry} of parts) geometry.translate(-centre.x, -box.min.y, -centre.z);
  return {parts, thick: size.x, height: size.y, deep: size.z};
}

// The spine of the file is plain black. Lay the border of its own cover along
// it, so a row of closed volumes still reads as gilded mushafs.
function gildSpine(geometry) {
  const {position: p, normal: n, uv} = geometry.attributes;
  geometry.computeBoundingBox();
  const {min, max} = geometry.boundingBox;
  for (let i = 0; i < p.count; i += 3) {
    if (n.getZ(i) + n.getZ(i + 1) + n.getZ(i + 2) < 2.1) continue;
    if (Math.max(p.getZ(i), p.getZ(i + 1), p.getZ(i + 2)) < max.z - .012) continue;
    for (let k = i; k < i + 3; k++) uv.setXY(k,
      THREE.MathUtils.lerp(.006, .128, (p.getX(k) - min.x) / (max.x - min.x)),
      THREE.MathUtils.lerp(.985, .015, (p.getY(k) - min.y) / (max.y - min.y)));
  }
  return mergeVertices(geometry);
}

// Fill one tier of a shelf that faces +Z. Most volumes show their spines.
// `faced` of them stand cover-out, with a second copy behind, and move along
// from tier to tier.
export function shelve(part, mushaf, {width, base, front, scale = 1, faced = 2, tier = 0}) {
  const thick = mushaf.thick * scale, deep = mushaf.deep * scale, broad = deep + .014;
  const pitch = thick + .0012, count = Math.floor((width - faced * broad) / pitch);
  const slack = (width - faced * broad - count * pitch) / (faced + 1);
  const place = (x, z, yaw, lean, lift = 0) => {
    const matrix = new THREE.Matrix4().makeRotationY(yaw).scale(new THREE.Vector3(scale, scale, scale))
      .premultiply(new THREE.Matrix4().makeRotationX(lean)).setPosition(x, base + lift, z);
    for (const {geometry, material} of mushaf.parts) part.add(material, geometry.clone().applyMatrix4(matrix));
  };
  // Runs of spines on both sides of the covers, uneven so that tiers differ.
  const share = [[.34, .32], [.18, .50], [.42, .30], [.24, .34]][tier % 4], runs = [];
  for (let i = 0, left = count; i <= faced; i++) {
    const n = i === faced ? left : Math.min(left, Math.round(count * (faced > 1 ? share[i] : [.5, .3, .62, .4][tier % 4])));
    runs.push(n); left -= n;
  }
  let x = -width / 2;
  runs.forEach((n, run) => {
    x += slack / 2;
    for (let i = 0; i < n; i++, x += pitch) place(x + pitch / 2, front - deep / 2 - .003 * ((i * 5 + tier + run) % 3), 0, 0);
    x += slack / 2;
    if (run === faced) return;
    const middle = x + broad / 2;
    place(middle, front - thick / 2 - .012, Math.PI / 2, -.07, .0015);
    place(middle, front - thick * 1.5 - .034, Math.PI / 2, 0);
    x += broad;
  });
}
