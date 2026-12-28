import * as THREE from 'three';
import { initTextures, shareFinishSamples, varyLargeSurfaces, finishFittings } from './textures.js';
import { buildWorld } from './world.js';
import { buildKaaba } from './kaaba.js';
import { buildRiwaq } from './riwaq.js';
import { buildMinarets } from './minarets.js';
import { buildMasa } from './masa.js';
import { buildSkyline } from './skyline.js';
import { createAtmosphere, daylight } from './atmosphere.js';
import { buildLife } from './life.js';
import { animateDials } from './dials.js';
import { shareModules } from './instances.js';
import { createControls } from './controls.js';

// Register future modules with scene.add(root) and, for moving parts,
// updatables.push(component). Each component implements
// update(deltaSeconds, elapsedSeconds, activeCamera).
// camera always refers to the player. activeCamera may be the plan view.
export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(54, 1, .05, 2500);
export const renderer = new THREE.WebGLRenderer({
  canvas: document.querySelector('#scene'), antialias: false, powerPreference: 'high-performance'
});
export const updatables = [];
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.autoUpdate = false;
initTextures(renderer);
// r187 removes the PCFSoftShadowMap implementation and remaps it to PCF.
// Use its native soft PCF kernel directly, avoiding a warning every startup.
renderer.shadowMap.type = THREE.PCFShadowMap;

camera.layers.enable(2);
const sunDirection = daylight.clone();
const world = buildWorld(scene, renderer);
const kaaba = buildKaaba(scene);
const riwaq = buildRiwaq(scene);
export const exterior = buildMinarets(scene, world, riwaq, sunDirection);
export const masa = buildMasa(scene, world, riwaq, exterior);
export const skyline = buildSkyline(scene, exterior, sunDirection);
export const doves = buildLife(scene, exterior.gates);
const site = {
  ...exterior,
  towerView: skyline.towerView,
  constrain(position, radius, flying, eyeHeight) {
    exterior.constrain(position, radius, flying, eyeHeight);
    skyline.constrain(position, radius, flying);
    masa.constrain(position, radius, flying, eyeHeight);
  }
};
const controls = createControls(camera, renderer.domElement, world, kaaba, riwaq, site, masa);
controls.planCamera.layers.enable(2);
controls.planCamera.position.y = 735;
controls.planCamera.far = 2500;
controls.planCamera.updateProjectionMatrix();
// The perimeter is behind the galleries from the Mataf mirror's perspective.
// Keep the skyline in that pass and omit the exterior-only ornament.
const trimLayer = 3;
const reflector = world.walkableFloors[0];
// The grazing-angle mirror can return non-finite half-float samples on
// software WebGL. Keep the underlying marble shading at those pixels.
const marbleShader = reflector.material.onBeforeCompile;
reflector.material.onBeforeCompile = (shader, renderer) => {
  marbleShader(shader, renderer);
  shader.fragmentShader = shader.fragmentShader.replace('outgoingLight = mix(outgoingLight, mirrored, polish);',
    'if (!any(isnan(mirrored)) && !any(isinf(mirrored))) outgoingLight = mix(outgoingLight, mirrored, polish);');
};
for (const view of [camera, controls.planCamera]) {
  view.layers.enable(trimLayer);
  view.layers.enable(5);
  reflector.getReflectionCamera(view).layers.disable(trimLayer);
}
// Distant blocks and terrain are occluded from the low mirror by the
// galleries. The landmark towers remain visible in the mirror.
reflector.getReflectionCamera(camera).layers.disable(2);
reflector.getReflectionCamera(camera).layers.enable(4);
const exteriorTrim = new Set([
  'Grey marble perimeter bays', 'Carved roof merlons', 'Perimeter parapet coping',
  'Recessed roof lanterns', 'Lead glazing bars', 'Marble roof divisions',
  'Passage roof ribs', 'Suspended brass gate chandeliers'
]);
exterior.root.traverse(object => {
  if (object.isInstancedMesh && exteriorTrim.has(object.name)) object.layers.set(trimLayer);
});
scene.add(controls.planCamera);
export const atmosphere = createAtmosphere(scene, renderer, camera);
atmosphere.mirrors.push(masa.mirror);
shareFinishSamples(scene);
const street = exterior.elevation, part = name => scene.getObjectByName(name);
varyLargeSurfaces(scene, [
  // [group, floors, soiling at the foot of walls, outdoors]
  [kaaba.volume, [0], .07, false],
  [riwaq.root, [0, 6, 12], .20, false],
  [part('Zone 1 • expansion prayer halls'), [street], .15, false],
  [masa.root, [street], .14, false],
  [exterior.root, [street, street + 1.24], .46, true],
  [skyline.abraj, [street], .36, true],
  [scene, [street], .34, true]
]);
finishFittings(scene);
// Last, once names and materials have done their work.
export const modules = shareModules(scene, ['Hijr • brass lantern', 'Stonework and attachments'], world.walkableFloors);

// Reuse the blurred reflection between cloth updates while the eye is
// stationary. A camera move, lighting change or resize refreshes it at once.
const reflect = reflector.onBeforeRender;
const mirrorPose = new THREE.Matrix4();
let lastMirror = -Infinity, mirrorMode, mirrorView;
reflector.onBeforeRender = function (renderer, scene, view) {
  if (view === mirrorView && mirrorMode === atmosphere.mode &&
      elapsed - lastMirror < 1 / 15 && mirrorPose.equals(view.matrixWorld)) return;
  reflect.call(this, renderer, scene, view);
  mirrorPose.copy(view.matrixWorld);
  mirrorView = view;
  mirrorMode = atmosphere.mode;
  lastMirror = elapsed;
};

function resize() {
  lastMirror = -Infinity;
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.max(.51, .41 / camera.aspect)));
  camera.updateProjectionMatrix();
  controls.resize(w, h);
  world.resize(w, h);
  masa.mirror.resize(w, h);
  atmosphere.resize();
}
window.addEventListener('resize', resize);
resize();

const fullscreen = document.querySelector('#fullscreen');
fullscreen.hidden = !document.fullscreenEnabled;
fullscreen.addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch (error) {
    console.warn('Fullscreen unavailable', error);
  }
});
document.addEventListener('fullscreenchange', () => {
  const label = document.fullscreenElement ? 'Exit fullscreen' : 'Enter fullscreen';
  fullscreen.title = label;
  fullscreen.setAttribute('aria-label', label);
});

let previous, elapsed = 0;
function frame(now) {
  const frameSeconds = Math.max(0, (now - (previous ?? now)) / 1000);
  const dt = Math.min(.1, frameSeconds);
  previous = now;
  elapsed += frameSeconds;
  controls.update(dt);
  const view = controls.view;
  kaaba.update(elapsed);
  skyline.update();
  animateDials(elapsed);
  for (let i = 0; i < updatables.length; i++) updatables[i].update(dt, elapsed, view);
  atmosphere.render(view, dt);
}
document.addEventListener('visibilitychange', () => { previous = undefined; });
renderer.setAnimationLoop(frame);

// Export is idle until a landmark is requested. The HUD's data-clean rule
// handles the panel together with all other controls.
const exportsPanel = document.querySelector('#exports');
exportsPanel.addEventListener('click', async event => {
  const button = event.target.closest('button[data-glb]');
  if (!button || button.disabled) return;
  const buttons = exportsPanel.querySelectorAll('button');
  const status = exportsPanel.querySelector('[role=status]');
  for (const item of buttons) item.disabled = true;
  status.textContent = 'Preparing GLB…';
  try {
    const { exportGLB } = await import('./export-glb.js');
    const target = button.dataset.glb;
    const data = await exportGLB(target, {
      courtyard: reflector.parent, kaaba: kaaba.volume, riwaq: riwaq.root,
      exterior: exterior.root, masa: masa.root, abraj: skyline.abraj
    });
    const link = document.createElement('a');
    link.download = target + '.glb';
    link.href = URL.createObjectURL(new Blob([data], {type: 'model/gltf-binary'}));
    link.textContent = 'Download again';
    status.replaceChildren('GLB ready · ', link);
    link.click();
    setTimeout(() => {
      URL.revokeObjectURL(link.href);
      if (link.isConnected) status.textContent = '';
    }, 60000);
  } catch (error) {
    console.error('GLB export failed', error);
    status.textContent = 'Export failed. Retry or select a smaller landmark.';
  } finally {
    for (const item of buttons) item.disabled = false;
  }
});
