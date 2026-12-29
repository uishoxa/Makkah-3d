import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { reflection, relief } from './textures.js';
import { prepareCarpet } from './carpets.js';

export async function loadHallModels(renderer) {
  const loader = new GLTFLoader();
  const [carpet, pillar, ornament] = await Promise.all([
    loader.loadAsync('./models/Carpet.glb'),
    loader.loadAsync('./models/Marble-pillar.glb'),
    loader.loadAsync('./models/Ornamental-Ceiling-and-Chandelier.glb')
  ]);
  const anisotropy = renderer.capabilities.getMaxAnisotropy();
  for (const {scene} of [carpet, pillar, ornament]) scene.traverse(mesh => {
    if (!mesh.isMesh) return;
    for (const value of Object.values(mesh.material)) {
      if (value?.isTexture) value.anisotropy = anisotropy;
    }
  });

  // Select the pendant explicitly. Falling back to the scene would put a
  // square ceiling through the octagonal well. GLTFLoader sanitises spaces.
  const chandelier = ornament.scene.getObjectByName('Chandelier');
  if (!chandelier || !ornament.scene.getObjectByName('Coffered_ceiling'))
    throw new Error('The chandelier needs a separate ceiling node.');
  chandelier.removeFromParent();
  // The hall has its own bookcases and dispensers. Exclude the two wall
  // racks and speakers before measuring the symmetrical stonework.
  pillar.scene.getObjectByName('05_|_Wall_fittings').removeFromParent();
  const finishes = new Set();
  for (const root of [pillar.scene, chandelier]) root.traverse(mesh => {
    if (mesh.isMesh) finishes.add(mesh.material);
  });
  for (const material of finishes) finish(material);
  return {carpet: prepareCarpet(carpet.scene), pillar: pillar.scene, chandelier};
}

function finish(source) {
  const metal = source.metalness > .5;
  source.metalness = metal ? Math.max(.75, source.metalness) : 0;
  source.roughness = Math.max(metal ? .29 : .24, source.roughness);
  Object.assign(source, reflection(metal ? 1.04 : .42));
  if (source.bumpMap) {
    // The two chased gold finishes share the same plate. glTF UVs start
    // at the top, unlike the canvas maps normally passed to relief().
    const maps = relief(source.bumpMap, 1.4, {cast: true});
    for (const map of Object.values(maps)) map.flipY = false;
    source.normalScale.y = -1;
    Object.assign(source, maps, {bumpMap: null});
  }
  // The preset shader supplies the emission, retaining the glass pattern.
  source.emissiveIntensity = 0;
}

// Bake node transforms once, including the four rotations of each carved
// face. Assembly merges by material and instances the result across bays.
export function fitModel(root, assembly, {width, height, top} = {}) {
  // A 40 m cluster could straddle both aisles and keep distant carvings
  // and several full-resolution carpets at the level of the nearest tile.
  assembly.clusterExtent = 15;
  root.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(root, true);
  const size = box.getSize(new THREE.Vector3()), centre = box.getCenter(new THREE.Vector3());
  const span = width ? width / size.x : 1;
  const rise = height ? height / size.y : span;
  const fit = new THREE.Matrix4().makeScale(span, rise, span);
  const y = top === undefined ? -box.min.y * rise : top - box.max.y * rise;
  fit.setPosition(-centre.x * span, y, -centre.z * span);
  root.traverse(mesh => {
    if (!mesh.isMesh) return;
    const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld).applyMatrix4(fit);
    assembly.add(mesh.material, geometry);
  });
}
