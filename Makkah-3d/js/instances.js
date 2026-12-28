import * as THREE from 'three';

// Call after the last matrix write, including each animated door update.
// Three reuses the box, sphere and scratch transforms after the first call.
export function finishInstances(mesh, roomSpanning = false) {
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.computeBoundingBox();
  if (roomSpanning) mesh.frustumCulled = false;
}

function signature(geometry) {
  let hash = 7;
  const mix = array => {
    for (let i = 0; i < array.length; i++) hash = (Math.imul(hash, 31) + Math.round(array[i] * 1e4)) | 0;
  };
  const names = Object.keys(geometry.attributes).sort();
  for (const name of names) mix(geometry.attributes[name].array);
  if (geometry.index) mix(geometry.index.array);
  return names.map(name => name + geometry.attributes[name].count + '/' + geometry.attributes[name].itemSize).join() +
    ':' + (geometry.index?.count ?? 0) + ':' + geometry.groups.length + ':' + hash;
}

const plain = mesh => !mesh.children.length && !Object.keys(mesh.userData).length &&
  mesh.onBeforeRender === THREE.Object3D.prototype.onBeforeRender && !Array.isArray(mesh.material);
const draw = mesh => [mesh.material.uuid, mesh.layers.mask, mesh.castShadow, mesh.receiveShadow,
  mesh.renderOrder, mesh.visible, mesh.frustumCulled].join();

// Run once, after every pass that selects meshes by name or splits materials.
// Equal modules built by different assemblies share one geometry buffer.
// Batches of the same module under one parent become a single draw, and so do
// loose copies inside the named `kits`. Poses are preserved exactly.
export function shareModules(scene, kits = [], keep = []) {
  scene.updateMatrixWorld(true);
  const skip = new Set(keep), pool = new Map(), prints = new Map(), batches = new Map(), loose = new Map();
  const report = {geometries: 0, draws: 0};
  scene.traverse(mesh => {
    if (!mesh.isMesh || skip.has(mesh) || mesh.morphTargetInfluences) return;
    const own = mesh.geometry;
    if (Object.values(own.attributes).some(a => a.isInterleavedBufferAttribute || a.isInstancedBufferAttribute)) return;
    if (!prints.has(own)) prints.set(own, signature(own));
    const print = prints.get(own);
    if (!pool.has(print)) pool.set(print, own);
    else if (pool.get(print) !== own && plain(mesh)) { mesh.geometry = pool.get(print); report.geometries++; }
    if (!plain(mesh)) return;
    const kit = !mesh.isInstancedMesh && kits.find(name => mesh.parent.name === name);
    if (mesh.isInstancedMesh ? mesh.instanceColor : !kit) return;
    const table = kit ? loose : batches;
    const key = [print, draw(mesh), kit || mesh.parent.uuid].join('|');
    if (!table.has(key)) table.set(key, []);
    table.get(key).push(mesh);
  });
  const pose = new THREE.Matrix4(), base = new THREE.Matrix4();
  for (const [table, single] of [[batches, false], [loose, true]]) for (const list of table.values()) {
    // Doors and other moving batches hold a dynamic matrix buffer.
    if (list.length < 2 || list.some(mesh => !single && mesh.instanceMatrix.usage !== THREE.StaticDrawUsage)) continue;
    const first = list[0], home = single ? commonParent(list) : first.parent;
    const total = list.reduce((n, mesh) => n + (single ? 1 : mesh.count), 0);
    const merged = new THREE.InstancedMesh(first.geometry, first.material, total);
    merged.name = first.name || first.parent.name;
    merged.layers.mask = first.layers.mask;
    for (const field of ['castShadow', 'receiveShadow', 'renderOrder', 'visible']) merged[field] = first[field];
    base.copy(home.matrixWorld).invert();
    let i = 0;
    for (const mesh of list) for (let k = 0; k < (single ? 1 : mesh.count); k++) {
      if (single) pose.identity(); else mesh.getMatrixAt(k, pose);
      merged.setMatrixAt(i++, pose.premultiply(mesh.matrixWorld).premultiply(base));
    }
    for (const mesh of list) mesh.removeFromParent();
    home.add(merged);
    finishInstances(merged, !first.frustumCulled);
    report.draws += list.length - 1;
  }
  return report;
}

function commonParent(list) {
  for (let node = list[0].parent; node; node = node.parent)
    if (list.every(mesh => { let p = mesh; while (p && p !== node) p = p.parent; return p; })) return node;
}
