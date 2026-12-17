import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

// Blender 4.3 ignores EXT_materials_bump. Preserve the original height
// image in that extension and also expose dedicated relief maps as normals.
function reliefNormals(heightMap) {
  const { width: w, height: h } = heightMap.image;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', {willReadFrequently: true});
  ctx.drawImage(heightMap.image, 0, 0);
  const pixels = ctx.getImageData(0, 0, w, h).data;
  const result = ctx.createImageData(w, h);
  const wrapX = heightMap.wrapS === THREE.RepeatWrapping;
  const wrapY = heightMap.wrapT === THREE.RepeatWrapping;
  for (let y = 0; y < h; y++) {
    const top = (y ? y - 1 : wrapY ? h - 1 : 0) * w;
    const bottom = (y < h - 1 ? y + 1 : wrapY ? 0 : h - 1) * w;
    for (let x = 0; x < w; x++) {
      const left = x ? x - 1 : wrapX ? w - 1 : 0;
      const right = x < w - 1 ? x + 1 : wrapX ? 0 : w - 1;
      const dx = (pixels[4*(y*w+left)] - pixels[4*(y*w+right)]) / 255;
      const dy = (pixels[4*(bottom+x)] - pixels[4*(top+x)]) / 255;
      const scale = 127.5 / Math.sqrt(1 + dx*dx + dy*dy);
      const i = 4 * (y*w+x);
      result.data[i] = 127.5 + dx*scale;
      result.data[i+1] = 127.5 + dy*scale;
      result.data[i+2] = 127.5 + scale;
      result.data[i+3] = 255;
    }
  }
  ctx.putImageData(result, 0, 0);
  const normal = new THREE.CanvasTexture(canvas);
  normal.wrapS = heightMap.wrapS;
  normal.wrapT = heightMap.wrapT;
  normal.repeat.copy(heightMap.repeat);
  normal.offset.copy(heightMap.offset);
  return normal;
}

// Shader-only reflections, contact masks and additive lamp sprites have no
// physical surface to bake. Keep the actual marble beneath those effects.
function bakingMaterial(source, normals) {
  if (source.blending === THREE.AdditiveBlending) return null;
  if (source.isShaderMaterial) {
    const stone = source.uniforms.rockMap?.value;
    if (!stone) return null;
    const map = stone.clone();
    map.repeat.setScalar(4.5 * .134); // Mas'a deck UVs are in 4.5 m units
    map.rotation = -Math.atan2(.6, .8);
    return new THREE.MeshStandardMaterial({name: 'Mas’a marble', map, roughness: .28});
  }
  if (source.isMeshMatcapMaterial) {
    // Matcaps encode view-space highlights. Sample the metal's midtone
    // instead of projecting the studio reflection onto the model's UVs.
    const image = source.matcap.image;
    const [r,g,b] = image.getContext('2d').getImageData(image.width/2, image.height/4, 1, 1).data;
    const color = new THREE.Color().setRGB(r/255, g/255, b/255, THREE.SRGBColorSpace);
    return new THREE.MeshStandardMaterial({
      color: source.vertexColors ? source.color : color, vertexColors: source.vertexColors,
      roughness: .24, metalness: .9
    });
  }
  // Standard/physical clones retain the original canvas maps, UV transforms,
  // alpha masks, roughness and metallic factors without WebGL shader hooks.
  const material = source.clone();
  const height = material.bumpMap;
  if (height?.isCanvasTexture && height !== material.map && !material.normalMap) {
    if (!normals.has(height)) normals.set(height, reliefNormals(height));
    material.normalMap = normals.get(height);
    material.normalScale.setScalar(material.bumpScale);
  }
  if (material.side === THREE.BackSide) material.side = THREE.DoubleSide;
  return material;
}

export async function exportGLB(target, roots) {
  const portal = target === 'abraj-portal';
  const selected = {
    'kaaba-hijr': [roots.kaaba],
    'safa-marwah': [roots.masa],
    'abraj-portal': [roots.abraj],
    'mosque-complex': Object.values(roots)
  }[target];
  const materials = new Map(), geometries = new Map(), normals = new Map();

  // GLTFExporter may temporarily replace normal attributes. Give it its own
  // geometry containers while sharing immutable buffers and texture pixels.
  function geometryFor(source) {
    if (!geometries.has(source)) {
      const geometry = new THREE.BufferGeometry();
      geometry.setIndex(source.index);
      for (const name of ['position', 'normal', 'uv', 'color']) {
        if (source.hasAttribute(name)) geometry.setAttribute(name, source.getAttribute(name));
      }
      geometries.set(source, geometry);
    }
    return geometries.get(source);
  }

  function copy(source) {
    if (!source.visible || source.isLight || source.isCamera) return;
    let node;
    if (source.isMesh) {
      const count = portal ? source.userData.podiumCount : source.count;
      if ((portal || source.isInstancedMesh) && !count) return;
      const original = source.material;
      if (!materials.has(original)) materials.set(original, bakingMaterial(original, normals));
      const material = materials.get(original);
      if (!material) return;
      const geometry = geometryFor(source.geometry);
      // Supply a consistent tangent basis for the generated relief maps.
      // computeTangents needs an index, including on triangle soup.
      if (material.normalMap && !geometry.hasAttribute('tangent')) {
        if (!geometry.index) geometry.setIndex(Array.from({length: geometry.attributes.position.count}, (_, i) => i));
        geometry.computeTangents();
        // A collapsed UV edge on a carved return has no U direction.
        // Give those vertices a unit tangent perpendicular to the normal.
        const {normal, tangent} = geometry.attributes;
        const t = new THREE.Vector3(), n = new THREE.Vector3();
        for (let i = 0; i < tangent.count; i++) {
          if (t.fromBufferAttribute(tangent, i).lengthSq() > .99) continue;
          n.fromBufferAttribute(normal, i);
          if (Math.abs(n.x) > Math.abs(n.z)) t.set(-n.y, n.x, 0);
          else t.set(0, -n.z, n.y);
          if (!t.lengthSq()) t.set(1, 0, 0);
          t.normalize();
          tangent.setXYZW(i, t.x, t.y, t.z, 1);
        }
      }
      if (source.isInstancedMesh) {
        // Freeze moving doors before the asynchronous image encodes begin.
        // The exporter writes EXT_mesh_gpu_instancing for shared components.
        node = new THREE.InstancedMesh(geometry, material, count);
        node.instanceMatrix.array.set(source.instanceMatrix.array.subarray(0, count * 16));
      } else {
        node = new THREE.Mesh(geometry, material);
      }
    } else {
      node = new THREE.Group();
    }
    node.name = portal ? source.name.replace('Royal Clock Tower and six hotel wings', 'Abraj podium') : source.name;
    node.matrixAutoUpdate = false;
    if (source.matrixAutoUpdate) node.matrix.compose(source.position, source.quaternion, source.scale);
    else node.matrix.copy(source.matrix);
    for (const child of source.children) {
      const part = copy(child);
      if (part) node.add(part);
    }
    if (node.isMesh || node.children.length) return node;
  }

  const snapshot = new THREE.Scene();
  snapshot.name = target;
  for (const root of selected) snapshot.add(copy(root));
  return new GLTFExporter().parseAsync(snapshot, { binary: true });
}
