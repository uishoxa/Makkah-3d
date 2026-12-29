import * as THREE from 'three';
import { reflection, surface, wornCarpet } from './textures.js';

// The GLB uses only part of the overhead image. Repeat that exact rectangle
// so the blank margins of the source never appear between adjacent rugs.
export function prepareCarpet(model) {
  const tile = new THREE.Box3().setFromObject(model, true).getSize(new THREE.Vector3());
  const pile = model.getObjectByName('01_|_Floral_pile');
  const binding = model.getObjectByName('03_|_Olive_cord_binding').material;
  const {map, normalMap, normalScale} = pile.material;
  const {roughnessMap} = surface('carpet', map);
  roughnessMap.flipY = map.flipY;
  pile.material = wornCarpet(new THREE.MeshPhysicalMaterial({
    name: pile.material.name, map, normalMap, normalScale, roughnessMap,
    sheen: .28, sheenColor: 0x66603c, sheenRoughness: .75
  }));
  model.traverse(mesh => {
    if (mesh.isMesh) Object.assign(mesh.material, reflection(.14), {metalness: 0, roughness: .99});
  });
  const uv = pile.geometry.attributes.uv, bounds = new THREE.Box2(), p = new THREE.Vector2();
  for (let i = 0; i < uv.count; i++) bounds.expandByPoint(p.fromBufferAttribute(uv, i));
  const lift = .015;
  return {model, tile, lift, height: lift + tile.y, pile: pile.material, binding, bounds};
}

// The nave uses the full instanced model. Fit its pile and bound edges to
// the other blocks, including the tapered Riwaq bays, without repeating
// the 14,400-triangle tuft grid thousands of times. All share the same maps.
export function carpetRows(name, carpet) {
  const {pile, binding, height, lift, bounds: {min, max}} = carpet;
  const faces = [], texels = [], sides = [], cords = [], floors = [];
  function block(a, b, c, d, cols, rows, level = 0, instanced = false) {
    const y = level + height;
    // Two upward triangles per block in the height grid, even for instances.
    for (const p of [a, d, b, b, d, c]) floors.push(p.x, y, p.y);
    if (instanced) return;
    const corners = [a, b, c, d];
    for (let i = 0; i < 4; i++) {
      const p = corners[i], q = corners[(i + 1) % 4], bottom = level + lift;
      sides.push(p.x, y, p.y, q.x, y, q.y, q.x, bottom, q.y, p.x, bottom, p.y);
      const length = p.distanceTo(q) / .06;
      cords.push(0, 0, length, 0, length, 1, 0, 1);
    }
    for (let row = 0; row < rows; row++) {
      const left = a.clone().lerp(d, row / rows), right = b.clone().lerp(c, row / rows);
      const endL = a.clone().lerp(d, (row + 1) / rows), endR = b.clone().lerp(c, (row + 1) / rows);
      for (let i = 0; i < cols; i++) {
        const u = i / cols, v = (i + 1) / cols;
        for (const p of [left.clone().lerp(right, u), endL.clone().lerp(endR, u),
                         endL.clone().lerp(endR, v), left.clone().lerp(right, v)]) faces.push(p.x, y, p.y);
        texels.push(min.x, min.y, min.x, max.y, max.x, max.y, max.x, min.y);
      }
    }
  }
  function finish(root) {
    function panels(vertices, uv, material) {
      const index = [], g = new THREE.BufferGeometry();
      for (let i = 0; i < vertices.length / 3; i += 4) index.push(i, i + 1, i + 2, i, i + 2, i + 3);
      g.setIndex(index);
      g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, material);
      mesh.name = name;
      mesh.receiveShadow = true;
      root.add(mesh);
    }
    panels(faces, texels, pile);
    panels(sides, cords, binding);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(floors, 3));
    const walk = new THREE.Mesh(g, pile);
    walk.name = name + ' • walking surface';
    walk.visible = false;
    root.add(walk);
    return walk;
  }
  return {block, finish};
}
