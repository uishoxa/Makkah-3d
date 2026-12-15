import * as THREE from 'three';
import { buildWorld } from './world.js';
import { buildKaaba } from './kaaba.js';
import { buildRiwaq } from './riwaq.js';
import { buildMinarets } from './minarets.js';
import { buildSkyline } from './skyline.js';
import { createControls } from './controls.js';

// Register future modules with scene.add(root) and, for moving parts,
// updatables.push(component). Each component implements
// update(deltaSeconds, elapsedSeconds, activeCamera).
// camera always refers to the player. activeCamera may be the plan view.
export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(54, 1, .05, 3950);
export const renderer = new THREE.WebGLRenderer({
  canvas: document.querySelector('#scene'), antialias: true, powerPreference: 'high-performance'
});
export const updatables = [];
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = .93;
renderer.shadowMap.enabled = true;
// r187 removes the PCFSoftShadowMap implementation and remaps it to PCF.
// Use its native soft PCF kernel directly, avoiding a warning every startup.
renderer.shadowMap.type = THREE.PCFShadowMap;

scene.background = new THREE.Color(0xe3dcd1);
const sunDirection = new THREE.Vector3(-.73, .94, -.96).normalize();
const sun = new THREE.DirectionalLight(0xffeed3, 3.05);
sun.position.copy(sunDirection).multiplyScalar(102);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -23, right: 23, top: 23, bottom: -23, near: 10, far: 184 });
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.normalBias = .012;
sun.shadow.bias = -.00016;
sun.shadow.radius = 2.4;
// Cache the site's depth pass between cloth shadow updates.
sun.shadow.autoUpdate = false;
sun.shadow.needsUpdate = true;
scene.add(sun, sun.target, new THREE.HemisphereLight(0xc7e0ff, 0xffe5cb, 1.94));

// An analytic daylight gradient with a sun disc and a multi-octave cloud
// layer. The sky remains centred on the eye, including in the mirror pass.
function addSky() {
  const material = new THREE.ShaderMaterial({
    uniforms: { sunDir: {value: sunDirection} },
    side: THREE.BackSide, depthWrite: false,
    vertexShader: /* glsl */`
      varying vec3 ray;
      void main() {
        ray = position;
        vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
        gl_Position = clip.xyww;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 ray;
      uniform vec3 sunDir;
      float hash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * .1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3. - 2. * f);
        return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),
                   mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
      }
      void main() {
        vec3 d = normalize(ray);
        float h = max(0., d.y);
        float mu = max(dot(d, sunDir), 0.);
        vec3 haze = vec3(2.22,1.93,1.74) + vec3(.58,.36,.19) * pow(mu, 5.);
        vec3 sky = mix(vec3(.075,.29,.68), haze, exp(-6.3 * h));
        vec2 p = d.xz / (h + .08) * 1.65 + vec2(12.7, 8.4);
        float cloud = 0., amplitude = .51;
        for (int i = 0; i < 7; i++) {
          cloud += amplitude * noise(p);
          p = mat2(1.65,1.18,-1.18,1.65) * p + 3.6;
          amplitude *= .51;
        }
        float cover = smoothstep(.455,.79,cloud) * smoothstep(.02,.23,h);
        sky = mix(sky, vec3(2.32,2.18,2.08) * (.65 + cloud * .5), cover * .78);
        sky += vec3(1.,.86,.63) * (.48 * pow(mu,8.) + 3. * pow(mu,300.)
             + 30. * smoothstep(.999973,.999994,mu));
        gl_FragColor = vec4(sky,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1400, 40, 24), material);
  sky.name = 'Daylight';
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  sky.layers.set(2);
  scene.add(sky);
}

camera.layers.enable(2);
addSky();
scene.fog = new THREE.Fog(0xe4d5ca, 305, 2950);
const world = buildWorld(scene, renderer);
const kaaba = buildKaaba(scene);
const riwaq = buildRiwaq(scene, sunDirection);
export const exterior = buildMinarets(scene, world, riwaq, sunDirection);
export const skyline = buildSkyline(scene, exterior, sunDirection);
const site = {
  ...exterior,
  constrain(position, radius, flying, eyeHeight) {
    exterior.constrain(position, radius, flying, eyeHeight);
    skyline.constrain(position, radius, flying);
  }
};
const controls = createControls(camera, renderer.domElement, world, kaaba, riwaq, site);
controls.planCamera.layers.enable(2);
controls.planCamera.position.y = 735;
controls.planCamera.far = 1200;
controls.planCamera.updateProjectionMatrix();
const stageLabel = document.querySelector('#viewer h1 + p');
if (stageLabel) stageLabel.lastChild.textContent = ' Stage 05';

// The perimeter is behind the galleries from the Mataf mirror's perspective.
// Keep the skyline in that pass and omit the exterior-only ornament.
const trimLayer = 3;
const reflector = world.walkableFloors[0];
for (const view of [camera, controls.planCamera]) {
  view.layers.enable(trimLayer);
  reflector.getReflectionCamera(view).layers.disable(trimLayer);
}
// Distant blocks and terrain are occluded from the low mirror by the
// galleries. The landmark towers remain visible in the mirror.
reflector.getReflectionCamera(camera).layers.disable(2);
reflector.getReflectionCamera(camera).layers.enable(4);
scene.getObjectByName('Daylight').layers.enable(4);
const exteriorTrim = new Set([
  'Grey marble perimeter bays', 'Carved roof merlons', 'Perimeter parapet coping',
  'Recessed roof lanterns', 'Lead glazing bars', 'Marble roof divisions',
  'Passage roof ribs', 'Suspended brass gate chandeliers'
]);
exterior.root.traverse(object => {
  if (object.isInstancedMesh && exteriorTrim.has(object.name)) object.layers.set(trimLayer);
});
scene.add(controls.planCamera);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.max(.51, .41 / camera.aspect)));
  camera.updateProjectionMatrix();
  controls.resize(w, h);
  world.resize(w, h);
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

const clothShadowInterval = 1 / 20;
let previous, elapsed = 0, nextClothShadow = 0;
function frame(now) {
  const frameSeconds = Math.max(0, (now - (previous ?? now)) / 1000);
  const dt = Math.min(.1, frameSeconds);
  previous = now;
  elapsed += frameSeconds;
  controls.update(dt);
  const view = controls.view;
  kaaba.update(elapsed);
  skyline.update();
  for (const component of updatables) component.update(dt, elapsed, view);
  // The cloth moves by centimetres. Render its surface and reflection every
  // frame, and refresh its shadow at up to 20 Hz to limit depth-pass cost.
  if (elapsed >= nextClothShadow || updatables.length) {
    sun.shadow.needsUpdate = true;
    nextClothShadow = elapsed + clothShadowInterval;
  }
  renderer.render(scene, view);
}
document.addEventListener('visibilitychange', () => { previous = undefined; });
renderer.setAnimationLoop(frame);
