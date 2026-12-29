import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { reflection, relief } from './textures.js';
import { prepareCarpet } from './carpets.js';
import { prepareMushaf } from './mushaf.js';
import { prepareCoffer } from './ceilings.js';

// Every GLB of the scene, for the halls, the Riwaq and the Black Stone.
export async function loadModels(renderer) {
  const loader = new GLTFLoader();
  // The names are case-sensitive on GitHub Pages: two pillars differ only by
  // a capital and a hyphen.
  const [carpet, pillar, ornament, column, lantern, chair, quran, corner, coffer] = await Promise.all([
    'Carpet', 'Marble-pillar', 'Ornamental-Ceiling-and-Chandelier', 'marble_pillar', 'chandelier', 'sheikh_chair',
    'quran_3d_free', 'Hajar-al-Aswad-Corner-scene', 'Ornamental-Ceiling-scene'
  ].map(name => loader.loadAsync(`./models/${name}.glb`)));
  for (const {scene} of [column, lantern, chair]) simplifyMaterials(scene);
  const anisotropy = renderer.capabilities.getMaxAnisotropy();
  for (const {scene} of [carpet, pillar, ornament, column, lantern, chair, quran, corner, coffer]) scene.traverse(mesh => {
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
  for (const root of [pillar.scene, chandelier, column.scene, lantern.scene, chair.scene]) root.traverse(mesh => {
    if (mesh.isMesh) finishes.add(mesh.material);
  });
  for (const material of finishes) finish(material);
  return {carpet: prepareCarpet(carpet.scene), pillar: pillar.scene, chandelier,
    column: column.scene, lantern: lantern.scene, chair: chair.scene, mushaf: prepareMushaf(quran.scene),
    corner: corner.scene, coffer: prepareCoffer(coffer.scene)};
}

// These three files declare a clearcoat on every material, mostly at zero.
// The standard material looks the same here and needs no extra programs.
// Lit parts take the names that the lighting presets already control. Parts
// without a texture share one metal, one stone and one glass finish and keep
// their own colour per vertex, which more than halves the draw calls.
const LIT = {LitGlass: 'Illuminated patterned glass', StainedGlass: 'Rosette diffuser', WarmGlow: 'Chandelier glass globe',
  EyeAqua: 'Emerald glass', EyeGreen: 'Emerald glass', EyeLime: 'Emerald glass'};
function simplifyMaterials(root) {
  const shared = new Map();
  root.traverse(mesh => {
    if (!mesh.isMesh) return;
    const {name, color, map, emissiveMap, normalMap, normalScale, roughness, metalness, side} = mesh.material;
    if (map || emissiveMap || normalMap) {
      mesh.material = new THREE.MeshStandardMaterial({name: LIT[name] ?? name, color, normalMap, normalScale, roughness, metalness, side,
        map: emissiveMap ?? map});
      if (emissiveMap) mesh.material.color.set(0xffffff);
      return;
    }
    const kind = LIT[name] ?? (metalness > .5 ? 'Tinted metal' : 'Tinted stone');
    if (!shared.has(kind)) shared.set(kind, new THREE.MeshStandardMaterial({name: kind, vertexColors: true, roughness, metalness, side}));
    const {geometry} = mesh, count = geometry.attributes.position.count, rgb = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) color.toArray(rgb, i * 3);
    geometry.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    geometry.deleteAttribute('uv');
    mesh.material = shared.get(kind);
  });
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
// `shaft` names the plain part of a column, in metres of the source. Only
// that part takes up the missing height, so base and capital keep their shape.
export function fitModel(root, assembly, {width, height, top, shaft} = {}) {
  // A 40 m cluster could straddle both aisles and keep distant carvings
  // and several full-resolution carpets at the level of the nearest tile.
  assembly.clusterExtent = 15;
  root.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(root, true);
  const size = box.getSize(new THREE.Vector3()), centre = box.getCenter(new THREE.Vector3());
  const span = width ? width / size.x : 1;
  const rise = height && !shaft ? height / size.y : span;
  const fit = new THREE.Matrix4().makeScale(span, rise, span);
  const y = top === undefined ? -box.min.y * rise : top - box.max.y * rise;
  fit.setPosition(-centre.x * span, y, -centre.z * span);
  root.traverse(mesh => {
    if (!mesh.isMesh) return;
    const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld).applyMatrix4(fit);
    if (shaft) {
      const p = geometry.attributes.position, [low, high] = shaft.map(v => v * span), extra = height - size.y * span;
      for (let i = 0; i < p.count; i++)
        p.setY(i, p.getY(i) + extra * THREE.MathUtils.clamp((p.getY(i) - low) / (high - low), 0, 1));
    }
    assembly.add(mesh.material, geometry);
  });
}
