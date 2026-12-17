import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export const daylight = new THREE.Vector3(-.73, .94, -.96).normalize();

function addSky(scene, sunDirection, phase) {
  const material = new THREE.ShaderMaterial({
    uniforms: { sunDir: {value: sunDirection}, phase },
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
      uniform int phase;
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
        if (phase == 3) {
          vec3 sky = mix(vec3(.035,.046,.105), vec3(.003,.005,.011), smoothstep(.0,.44,h));
          vec2 p = d.xz / (.15 + h) * 135.;
          float star = smoothstep(.988, 1., hash(floor(p)));
          sky += star * (1. - smoothstep(.0,.25,length(fract(p) - .5))) * smoothstep(.18,.6,h);
          sky += vec3(.6,.74,1.) * (.15 * pow(mu, 400.) + 1.8 * smoothstep(.9999,.99997,mu));
          gl_FragColor = vec4(sky, 1.);
          return;
        }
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
        if (phase == 2) {
          vec3 dusk = mix(vec3(1.9,.58,.245),vec3(.44,.195,.36),smoothstep(.0,.49,h));
          sky = mix(dusk,vec3(.088,.058,.21),smoothstep(.36,.92,h));
          sky = mix(sky,vec3(.76,.28,.245) * (.65 + cloud),cover * .68);
          sky += vec3(1.,.388,.11) * (.54 * pow(mu,6.) + 2.9 * pow(mu,95.)
              + 24. * smoothstep(.99988,.99998,mu));
        }
        gl_FragColor = vec4(sky,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1400, 40, 24), material);
  sky.name = 'Makkah sky';
  sky.frustumCulled = false;
  sky.renderOrder = 10;
  sky.layers.set(2);
  sky.layers.enable(4); // also visible in the courtyard mirror
  scene.add(sky);
}

// These are distinct material batches in the existing instanced assemblies.
// Only tag luminous parts. In particular the marble, mirrored floor, metal
// fittings and daylight sky must never seed the blur, even at HDR peaks.
function lampType({name, material: m}) {
  if (!m?.color || m.transparent) return;
  const color = m.color.getHex();
  if (name.startsWith('Royal Clock Tower')) {
    if (name.endsWith('clock dial')) return 'dial';
    if (name.endsWith('Allah calligraphy')) return 'script';
    if (name.endsWith('golden crescent')) return 'gold';
    if (color === 0x115c93 || color === 0xeafffd) return 'emerald';
  }
  if (name === 'Ribbed cupolas and golden crescent finials' && color === 0xffc352) return 'gold';
  if (name === 'Twin floodlight masts' && m.isMeshBasicMaterial) return 'flood';
  if (name.endsWith('emerald ribs') && m.emissive?.getHex() === 0x00ff58) return 'strip';
  if (/chandelier|brass lantern/i.test(name) &&
      ((m.isMeshBasicMaterial && !m.map) || m.emissiveIntensity > 0 && m.emissive.r > .8)) return 'lamp';
}

function illuminate(scene, night) {
  // An opaque source stores its bloom weight in the alpha of the FP16
  // target. Depth testing then masks it for free, including behind arches.
  // No extra scene traversal or second geometry pass is needed each frame.
  const emission = {
    dial: 'outgoingLight += night * max(1.18 * diffuseColor.rgb - .16, vec3(0.));',
    script: `float ink = smoothstep(.06,.34,diffuseColor.r - diffuseColor.b)
                  * (1. - smoothstep(.19,.48,diffuseColor.b));
             outgoingLight = mix(outgoingLight, .055 * diffuseColor.rgb + ink * vec3(4.,1.74,.13), night);`,
    gold: 'outgoingLight += night * vec3(4.8,2.14,.25);',
    emerald: 'outgoingLight = mix(outgoingLight, .06 * outgoingLight + vec3(.006,2.14,.54), night);',
    flood: 'outgoingLight += night * vec3(13.,13.,12.6);',
    strip: 'outgoingLight += vec3(.0,1.5,.33);',
    lamp: 'outgoingLight += (1.15 + night * 2.4) * vec3(1.,.71,.34);'
  };
  // Broad luminous panels need a smaller scattered fraction than pin lights.
  const scatter = {dial:.022, script:.065, gold:.45, emerald:.09, flood:.9, strip:.14, lamp:.135};
  const cache = new Map();
  scene.traverse(mesh => {
    if (!mesh.isMesh) return;
    const type = lampType(mesh);
    if (!type) return;
    const source = mesh.material;
    const key = type + source.id;
    if (!cache.has(key)) {
      const material = source.clone();
      material.customProgramCacheKey = () => source.customProgramCacheKey() + '-light-' + type;
      material.onBeforeCompile = (shader, renderer) => {
        source.onBeforeCompile(shader, renderer);
        shader.uniforms.night = night;
        shader.fragmentShader = 'uniform float night;\n' + shader.fragmentShader.replace(
          '#include <opaque_fragment>', `
          ${emission[type]}
          #include <opaque_fragment>
          gl_FragColor.a = 1. - ${scatter[type]};`);
      };
      cache.set(key, material);
    }
    mesh.material = cache.get(key);
  });
}

const shadowCasters = new Set([
  'Continuous gallery decks', 'Marble piers and capitals', 'Pointed arches and carved spandrels',
  'Outer passage roof', 'Gallery roof outside the Mataf', 'Grey marble perimeter bays',
  'Ribbed King Fahd cupolas', 'Octagonal copper pavilions', 'Abdullah • square blue-glass roof lights',
  'Abdullah • arched skybridges', 'Square breccia minaret plinths', 'Fluted white marble shafts',
  'Open octagonal minaret balconies', 'Ribbed cupolas and golden crescent finials',
  'Ablaq portals • upper lancets and screens', 'Historic white domes'
]);
const dayOverlays = new Set(['Riwaq • apron shading', 'Shaded piazza and entrance recesses',
  'Roof and lantern shadows', 'Piazza contact shadows']);

export function createAtmosphere(scene, renderer, camera) {
  const phase = {value: 0}, night = {value: 0};
  const direction = daylight.clone();
  addSky(scene, direction, phase);
  scene.background = new THREE.Color();
  scene.fog = new THREE.Fog(0xe4d5ca, 350, 2200);
  const sun = new THREE.DirectionalLight();
  const fill = new THREE.HemisphereLight();
  sun.layers.enable(5);
  fill.layers.enable(5);
  scene.add(sun, sun.target, fill);
  sun.castShadow = true;
  const shadow = sun.shadow;
  shadow.mapSize.set(2048, 2048);
  shadow.autoUpdate = false;
  shadow.camera.layers.enable(3);
  const casters = [], overlays = [];
  scene.traverse(mesh => {
    if (!mesh.isMesh) return;
    if (shadowCasters.has(mesh.name)) casters.push(mesh);
    if (dayOverlays.has(mesh.name)) overlays.push(mesh);
    if (['Veined marble outer piazza', 'Outer passage roof', 'Gallery roof outside the Mataf',
        'Continuous gallery decks'].includes(mesh.name)) mesh.receiveShadow = true;
  });

  // Two broad inward cones stand in for the opposing banks of roof lamps.
  // Keep the light count stable through time changes to reuse compiled shaders.
  const floods = [-1, 1].map(sign => {
    const light = new THREE.SpotLight(0xfff9f0, 0, 150, 1.01, .74, 2);
    light.position.set(sign * 43, 36, sign * 33);
    scene.add(light, light.target);
    return light;
  });
  illuminate(scene, night);
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), .42, .55, 1.05);
  const filter = bloom.materialHighPassFilter;
  // A single non-finite HDR reflection would otherwise propagate across all
  // five blur scales. Reject it before doing any luminance arithmetic.
  filter.fragmentShader = filter.fragmentShader.replace('float v = luminance( texel.xyz );', `
    if (texel.a >= 1. || any(isnan(texel)) || any(isinf(texel))) {
      gl_FragColor = vec4(0.);
      return;
    }
    float v = luminance(texel.rgb);
    texel.rgb *= clamp(1. - texel.a, 0., 1.);`);
  const output = new OutputPass();
  output.material.fragmentShader = output.material.fragmentShader.replace(
    '// tone mapping', 'gl_FragColor.a = 1.;\n // tone mapping');
  composer.addPass(renderPass);
  composer.addPass(bloom);
  composer.addPass(output);
  composer.addPass(new FXAAPass()); // edge filtering in display space

  const buttons = document.querySelectorAll('[data-light]');
  function setMode(value) {
    if (value === phase.value) return;
    const dusk = value === 2, dark = value === 3;
    phase.value = value;
    night.value = dark ? 1 : 0;
    scene.background.set(dark ? 0x040711 : dusk ? 0xf1a078 : 0xe3dcd1);
    scene.fog.color.set(dark ? 0x0e1632 : dusk ? 0xbd7981 : 0xe4d5ca);
    renderer.toneMappingExposure = dark ? 1.04 : .93;
    direction.copy(daylight);
    if (dusk) direction.set(.41, .37, .91).normalize();
    sun.position.copy(direction).multiplyScalar(dusk ? 820 : 102);
    sun.color.set(dark ? 0x99baff : dusk ? 0xff8c42 : 0xfff8eb);
    sun.intensity = dark ? .38 : dusk ? 4.3 : 3.05;
    fill.color.set(dark ? 0x96b5ff : dusk ? 0xe3d3ff : 0xc7e0ff);
    fill.groundColor.set(dark ? 0xffd4a4 : dusk ? 0xffc195 : 0xffe5cb);
    fill.intensity = dark ? .52 : dusk ? 1.21 : 1.94;
    for (const flood of floods) flood.intensity = dark ? 8050 : 0;

    // Capture one shadow map for this light direction. Cloth motion stays
    // in the visible and reflected passes without invalidating the cache.
    for (const mesh of casters) mesh.castShadow = dusk;
    for (const mesh of overlays) mesh.visible = value === 1;
    const r = dusk ? 500 : 23;
    Object.assign(shadow.camera, {left:-r, right:r, top:r, bottom:-r, near:10, far:dusk ? 1560 : 184});
    shadow.camera.updateProjectionMatrix();
    shadow.normalBias = dusk ? .15 : .012;
    shadow.bias = dusk ? -.00009 : -.00016;
    shadow.radius = dusk ? 1.45 : 2.4;
    shadow.needsUpdate = true;
    renderer.shadowMap.needsUpdate = true;
    for (const button of buttons) button.setAttribute('aria-pressed', Number(button.dataset.light) === value);
  }
  buttons.forEach(button => button.addEventListener('click', () => setMode(Number(button.dataset.light))));
  window.addEventListener('keydown', event => {
    if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    if (/^(Digit|Numpad)[123]$/.test(event.code)) setMode(Number(event.code.at(-1)));
  });
  setMode(1);
  const size = new THREE.Vector2();
  return {
    get mode() { return phase.value; },
    setMode,
    resize() {
      renderer.getDrawingBufferSize(size);
      composer.setSize(size.x, size.y);
    },
    render(view, dt) {
      renderPass.camera = view;
      composer.render(dt);
    }
  };
}
