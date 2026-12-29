import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { dials } from './dials.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export const daylight = new THREE.Vector3(-.73, .94, -.96).normalize();

const rgb = hex => new THREE.Color(hex);
// The ACES toe pushes near-black colours down to about a third. Lift them in
// linear light so the requested night hex values are what reaches the screen.
const lifted = (hex, gain) => rgb(hex).multiplyScalar(gain);
const PHASES = {1: 'day', 2: 'sunset', 3: 'night'};

// Every value that differs between the presets, in linear units. A lamp pair
// is [share of the fitting's own shading kept, emitted level]. The level
// multiplies the peak radiance of that lamp family in EMISSION below.
export const PRESETS = {
  day: {
    zenith: rgb('#2e6eb8'), mid: rgb('#86b0da'), horizon: rgb('#e8decb'),
    airDensity: 8.5, midBand: [.06, .60],
    halo: new THREE.Color(1, .88, .66), haloLobes: [.30, 1.5, 22],
    cloud: new THREE.Color(1.22, 1.17, 1.12), cloudCover: .42,
    cityGlow: rgb('#000000'), stars: 0,
    fog: rgb('#dfdfd9'), fogNear: 380, fogFar: 2400,
    key: rgb('#fff4de'), keyLevel: 2.9,
    fillSky: rgb('#b9d7ff'), fillGround: rgb('#d6ccb8'), fillLevel: .75, flood: 0,
    exposure: .96, bloom: [1.40, .15, .35],
    lift: new THREE.Color(0, 0, .0010), gamma: new THREE.Color(1, 1, 1.012), gain: new THREE.Color(1.018, 1.002, .978),
    saturation: 1.05, vignette: .15, curve: .08,
    haloSprites: .35, bounce: .34, bounceTint: rgb('#ffdfae'), windows: .06, beacon: 0, haze: .55, veil: .46, aviation: .06, mist: .05, shaft: .62, beam: .60, beamTint: new THREE.Color(1, .90, .68),
    clock: 12.18, skyBeam: 0, ridgeAir: [720, 2700], hillside: 0, flock: new THREE.Color(.34, .33, .31),
    wash: 0, room: .16, hallFill: [1.78, 1.60, 1.30], skyShare: .30,
    lamps: {flood: [.55, .02], crescent: [1, .06], emerald: [1, 0], strip: [.25, .62],
      dial: [1, 0], script: [1, 0], media: [1, .10], prayer: [1, .10], hand: [1, 0], gild: [1, 0], helipad: [.8, 0], gold: [1, 0], ring: [.62, 0], uplight: [.5, 0],
      lamp: [.22, .36], amber: [.62, .10], aviation: [.5, 1], cove: [.72, 0], oculus: [.30, .92], globe: [.35, .40], patterned: [.35, .40], filigree: [.60, .30], step: [.55, 0], trace: [.40, 0], sign: [.85, .22], maqam: [1, 0], belt: [1, 0]}
  },
  sunset: {
    zenith: rgb('#2d3561'), mid: rgb('#d96c4a'), horizon: rgb('#ffae5c'),
    airDensity: 9, midBand: [.07, .62],
    halo: new THREE.Color(1, .42, .13), haloLobes: [.55, 3.2, 20],
    cloud: new THREE.Color(.86, .30, .22), cloudCover: .55,
    cityGlow: rgb('#000000'), stars: 0,
    fog: rgb('#d6946b'), fogNear: 300, fogFar: 2100,
    key: rgb('#ff8b3d'), keyLevel: 2.6,
    fillSky: rgb('#6875a8'), fillGround: rgb('#a86a42'), fillLevel: .55, flood: 0,
    exposure: 1.04, bloom: [1.18, .29, .48],
    lift: new THREE.Color(.0026, .0008, .0064), gamma: new THREE.Color(.99, .985, 1.03), gain: new THREE.Color(1.035, 1.02, .93),
    saturation: 1.0, vignette: .18, curve: .08,
    haloSprites: .75, bounce: .95, bounceTint: rgb('#ffab57'), windows: .72, beacon: .45, haze: .75, veil: .52, aviation: .55, mist: 0, shaft: .80, beam: .90, beamTint: new THREE.Color(1, .55, .22),
    clock: 18.62, skyBeam: .10, ridgeAir: [560, 1900], hillside: .30, flock: new THREE.Color(.42, .27, .17),
    wash: .8, room: .45, hallFill: [1.46, 1.14, .72], skyShare: .85,
    lamps: {flood: [.8, .16], crescent: [1, .34], emerald: [.9, .30], strip: [.1, .82],
      dial: [.80, .34], script: [.75, .42], media: [.6, .55], prayer: [.8, .55], hand: [.9, .30], gild: [1, .35], helipad: [.6, .5], gold: [1, .5], ring: [.3, .65], uplight: [.2, .72],
      lamp: [.15, .72], amber: [.30, .62], aviation: [.5, 1], cove: [.9, 0], oculus: [.22, .84], globe: [.2, .8], patterned: [.25, .72], filigree: [.35, .75], step: [.2, .7], trace: [.15, .6], sign: [.6, .62], maqam: [1, .5], belt: [1, .5]}
  },
  night: {
    zenith: lifted('#03060f', 3), mid: lifted('#070d1c', 2.6), horizon: lifted('#0c162b', 2.2),
    airDensity: 5, midBand: [.05, .55],
    halo: new THREE.Color(.56, .70, 1), haloLobes: [.010, .19, 3.1],
    cloud: rgb('#000000'), cloudCover: 0,
    cityGlow: new THREE.Color(.085, .058, .036), stars: 1,
    fog: lifted('#0a1120', 2.2), fogNear: 420, fogFar: 2500,
    key: rgb('#8fb2ff'), keyLevel: .48,
    fillSky: rgb('#1d2d52'), fillGround: rgb('#2c241b'), fillLevel: .35, flood: 9400,
    exposure: 1.16, bloom: [1.04, .46, .57],
    lift: new THREE.Color(.0003, .0002, .0012), gamma: new THREE.Color(.965, .965, 1.02), gain: new THREE.Color(1.045, 1.0, .945),
    saturation: 1.12, vignette: .20, curve: .13,
    haloSprites: 1, bounce: 1.25, bounceTint: rgb('#ffbd62'), windows: 1, beacon: 1, haze: .50, veil: .44, aviation: 1, mist: 0, shaft: 0, beam: .44, beamTint: new THREE.Color(.42, .60, 1),
    clock: .17, skyBeam: 1, ridgeAir: [700, 2500], hillside: 1, flock: new THREE.Color(.60, .43, .24),
    wash: .62, room: 1, hallFill: [1.22, .84, .46], skyShare: .70,
    lamps: {flood: [0, 1], crescent: [.8, .62], emerald: [.5, 1], strip: [0, 1],
      dial: [.12, 1], script: [.10, 1], media: [.10, 1], prayer: [.3, 1], hand: [.2, 1], gild: [1, 1], helipad: [.1, 1], gold: [.7, 1], ring: [0, 1], uplight: [0, 1],
      lamp: [.12, 1], amber: [.10, 1], aviation: [.5, 1], cove: [1, 0], oculus: [.12, .60], globe: [.1, 1], patterned: [.15, .9], filigree: [.25, 1], step: [0, 1], trace: [0, 1], sign: [.35, .85], maqam: [1, 1], belt: [1, 1]}
  }
};

// Flatten each preset once, in the order of the live targets. A transition
// then only interpolates numbers into existing colours, vectors and fields.
function presetMixer(targets, presets) {
  const read = (preset, key) => key.split('.').reduce((v, k) => v[k], preset);
  const pack = preset => Float32Array.from(targets.flatMap(([key]) => {
    const value = read(preset, key);
    return typeof value === 'number' ? [value] : value.isColor ? value.toArray() : value;
  }));
  const sheets = Object.fromEntries(Object.entries(PHASES).map(([id, name]) => [id, pack(presets[name])]));
  const now = new Float32Array(sheets[1].length), from = now.slice();
  const strides = targets.map(([key]) => {
    const value = read(presets.day, key);
    return typeof value === 'number' ? 1 : value.isColor ? 3 : value.length;
  });
  let target, clock = 1;
  const FADE = .35;
  function write(values) {
    for (let i = 0, at = 0; i < targets.length; at += strides[i++]) {
      const object = targets[i][1], field = targets[i][2];
      if (field) object[field] = values[at];
      else object.fromArray(values, at);
    }
  }
  return {
    // The probe needs the destination sky even while the view is fading.
    start(id, instant, bake) {
      target = sheets[id];
      write(target);
      bake();
      if (instant) { now.set(target); clock = FADE; return; }
      from.set(now);
      clock = 0;
      write(now);
    },
    // A slow bake frame must not skip the fade, so cap its contribution.
    step(dt) {
      if (clock >= FADE) return false;
      clock = Math.min(FADE, clock + Math.min(dt, .05));
      const t = clock / FADE, k = t * t * (3 - 2 * t);
      for (let i = 0; i < now.length; i++) now[i] = from[i] + (target[i] - from[i]) * k;
      write(now);
      return true;
    }
  };
}

// Shared by the dome and the stars so both fade into the same city light.
const cityLight = /* glsl */`
  uniform vec3 cityDir;
  float cityHaze(vec3 d) {
    float facing = .5 + .5 * dot(normalize(d.xz + 1e-5), cityDir.xz);
    return exp(-7. * max(0., d.y)) * (.30 + .70 * facing * facing * facing);
  }`;

function addSky(scene, sunDirection, phase, cityDirection) {
  const material = new THREE.ShaderMaterial({
    name: 'Makkah sky',
    uniforms: {
      sunDir: {value: sunDirection}, cityDir: {value: cityDirection}, phase,
      zenith: dials.skyZenith, midSky: dials.skyMid, horizon: dials.skyHorizon,
      airDensity: dials.skyDensity, midBand: dials.skyBand,
      haloColor: {value: new THREE.Color()}, haloLobes: {value: new THREE.Vector3()},
      cloudColor: {value: new THREE.Color()}, cloudCover: {value: 0}, cityGlow: {value: new THREE.Color()}
    },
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
      uniform vec3 sunDir, zenith, midSky, horizon, haloColor, haloLobes, cloudColor, cityGlow;
      uniform vec2 midBand;
      uniform float airDensity, cloudCover;
      uniform int phase;
      ${cityLight}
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
      // Henyey-Greenstein forward scattering, normalised to one at the source.
      float mie(float mu, float g) {
        float k = 1. - g;
        return pow(k * k / (1. + g * g - 2. * g * mu), 1.5);
      }
      void main() {
        vec3 d = normalize(ray);
        float h = max(0., d.y);
        float mu = clamp(dot(d, sunDir), -1., 1.);
        #ifdef COURTYARD_PROBE
          // Sky visibility falls near the colonnade. Short bands of
          // artificial light keep gold readable after the sun goes down.
          float bay = abs(sin(26. * atan(d.z, d.x)));
          float arch = 1. - smoothstep(.80, .94, bay);
          vec3 paving = phase == 3 ? vec3(.35,.28,.19) :
                        phase == 2 ? vec3(.52,.33,.25) : vec3(.77,.75,.71);
          if (d.y < .145) {
            float row = 1. - smoothstep(.013,.04,abs(d.y-.066));
            vec3 lamps = vec3(1.,.62,.235) * row * pow(bay,12.) * (phase == 3 ? 6. : phase == 2 ? 2.4 : .8);
            vec3 arcade = paving * (1. - .95 * arch) + lamps;
            vec3 ground = mix(paving,arcade,smoothstep(-.19,-.075,d.y));
            gl_FragColor = vec4(ground,1.);
            return;
          }
        #endif
        // Zenith to mid-sky, then the optically thick band at the horizon.
        float air = exp(-airDensity * h);
        vec3 sky = mix(mix(midSky, zenith, smoothstep(midBand.x, midBand.y, h)), horizon, air);
        sky += cityGlow * cityHaze(d);
        if (cloudCover > .001) {
          vec2 p = d.xz / (h + .08) * 1.65 + vec2(12.7, 8.4);
          float cloud = 0., amplitude = .51;
          for (int i = 0; i < 7; i++) {
            cloud += amplitude * noise(p);
            p = mat2(1.65,1.18,-1.18,1.65) * p + 3.6;
            amplitude *= .51;
          }
          float cover = smoothstep(.455,.79,cloud) * smoothstep(.02,.23,h);
          sky = mix(sky, cloudColor * (.65 + .5 * cloud), cover * cloudCover);
        }
        // A broad aerosol lobe thickens near the horizon. The tight lobe is
        // the corona, and only the disc itself carries a bloom weight.
        float disc = smoothstep(.99990,.99998,mu);
        #ifndef COURTYARD_PROBE
          if (phase == 3) {
            // A slim crescent lies on its back, as it does at this latitude.
            // The rest of its disc shows faint earthshine.
            vec3 across = normalize(cross(vec3(0.,1.,0.), sunDir));
            vec2 q = vec2(dot(d, across), dot(d, cross(sunDir, across))) / .0118;
            float soft = max(.035, 1.4 * fwidth(q.x));
            float whole = (1. - smoothstep(1. - soft, 1. + soft, length(q))) * step(0., mu);
            float dark = 1. - smoothstep(1. - soft, 1. + soft, length((q - vec2(.24,.40)) / .98));
            disc = whole * (1. - dark);
            sky += haloColor * whole * (.012 + .020 * noise(q * 2.7 + 5.)) * (1. - disc);
          }
        #endif
        sky += haloColor * (haloLobes.x * mie(mu,.70) * (.55 + .9 * air)
                          + haloLobes.y * mie(mu,.965) + haloLobes.z * disc);
        gl_FragColor = vec4(sky, 1. - .035 * disc);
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
  return material;
}

// One static draw of point stars at infinity, all above the horizon line.
// Extinction is evaluated per star: none survive in haze or city light.
function addStars(scene, sky, renderer) {
  const count = 1900, position = new Float32Array(count * 3), look = new Float32Array(count * 4);
  let seed = 90127;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < count; i++) {
    const y = .05 + .95 * random(), a = random() * Math.PI * 2, r = Math.sqrt(1 - y * y);
    position.set([r * Math.cos(a), y, r * Math.sin(a)], i * 3);
    // Few bright stars and many faint ones, from cool blue to pale amber.
    const magnitude = Math.pow(random(), 5), warmth = random();
    look.set([.72 + .28 * warmth, .84 + .06 * warmth, 1 - .22 * warmth, magnitude], i * 4);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('look', new THREE.BufferAttribute(look, 4));
  const level = {value: 0}, pixels = {value: 1};
  const stars = new THREE.Points(geometry, new THREE.ShaderMaterial({
    name: 'Makkah stars', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {level, pixels, time: dials.time, cityDir: sky.uniforms.cityDir, sunDir: sky.uniforms.sunDir},
    vertexShader: /* glsl */`
      attribute vec4 look;
      uniform float level, pixels, time;
      uniform vec3 sunDir;
      varying vec3 tint;
      ${cityLight}
      void main() {
        vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position * 1400., 1.);
        gl_Position = clip.xyww;
        gl_PointSize = pixels * (1.35 + 1.5 * look.a);
        float clear = smoothstep(.07,.36,position.y) * (1. - smoothstep(.02,.16,cityHaze(position)));
        clear *= 1. - smoothstep(.9985,.9996,dot(position,sunDir));
        // Scintillation: two unrelated beats per star, stronger low down where
        // the light crosses more air. The clock stands still in calm mode.
        float seed = fract(dot(position, vec3(127.1,311.7,74.7)));
        float flicker = sin(time * (1.1 + 2.3 * seed) + 40. * seed) * sin(time * (.47 + 1.3 * fract(seed * 7.3)) + 91. * seed);
        clear *= 1. + mix(.52, .20, smoothstep(.10,.75,position.y)) * flicker;
        tint = look.rgb * (.10 + 1.25 * look.a) * clear * level;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 tint;
      void main() {
        float r = length(gl_PointCoord - .5);
        gl_FragColor = vec4(tint * (1. - smoothstep(.22,.5,r)), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  stars.name = 'Makkah starfield';
  stars.frustumCulled = false;
  stars.renderOrder = 11;
  stars.layers.set(2);
  stars.layers.enable(4);
  stars.onBeforeRender = () => { pixels.value = renderer.getPixelRatio() * dials.resolution.value; };
  scene.add(stars);
  return {level, stars};
}

// One open ring of haze stands behind the nearest towers, densest at the
// valley floor. The ridges carry their own distance air in js/basin.js.
function addHaze(scene) {
  for (const [radius, top, strength] of [[640, 135, .20]]) {
    const geometry = new THREE.CylinderGeometry(radius, radius, top + 30, 96, 1, true);
    const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      name: 'Valley haze', transparent: true, depthWrite: false, side: THREE.BackSide,
      uniforms: {tint: {value: scene.fog.color}, level: dials.haze, strength: {value: strength}},
      vertexShader: `varying float rise;
        void main() { rise = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `varying float rise;
        uniform vec3 tint; uniform float level, strength;
        void main() {
          float fall = 1. - smoothstep(.12, 1., rise);
          gl_FragColor = vec4(tint, level * strength * fall * fall);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    }));
    mesh.name = 'Valley haze ' + radius;
    mesh.position.y = top / 2 - 15;
    mesh.renderOrder = 12 - radius / 1000;
    mesh.frustumCulled = false;
    mesh.layers.set(2);
    scene.add(mesh);
  }
}

// Reuse the visible sky's sun, moon, clouds and horizon in linear HDR.
// Only the probe sees the bright courtyard below and the shaded arcade
// between ground and sky. No site geometry enters the six capture faces.
function environmentBaker(renderer, scene, sky, phase, skyShare) {
  const generator = new THREE.PMREMGenerator(renderer);
  const capture = new THREE.Scene();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(4, 24, 12), new THREE.ShaderMaterial({
    uniforms: sky.uniforms, defines: { COURTYARD_PROBE: 1 },
    vertexShader: sky.vertexShader, fragmentShader: sky.fragmentShader,
    side: THREE.BackSide, depthWrite: false, toneMapped: false
  }));
  capture.add(dome);

  // r187 uses scene.environmentIntensity for implicit maps. Bind the
  // filtered cube explicitly on finishes that need individual strengths,
  // including the original Kaaba probe users and the luminous clones.
  const finishes = new Set(), marbleShaders = new Set();
  scene.environmentIntensity = .31;
  scene.traverse(({material: m}) => {
    if (m?.uniforms?.courtyardSky) marbleShaders.add(m);
    if (!m?.isMeshStandardMaterial || finishes.has(m)) return;
    const finish = m.roughnessMap?.name;
    if (m.metalnessMap || m.metalness >= .8) m.envMapIntensity = 1.2;
    else if (finish === 'paving • ORM') m.envMapIntensity = .91;
    else if (finish === 'marble • ORM') m.envMapIntensity = m.envMap ? .88 : .42;
    else if (finish === 'granite • ORM') m.envMapIntensity = .51;
    else if (m.roughness <= .2) m.envMapIntensity = THREE.MathUtils.clamp(m.envMapIntensity,.85,1.1);
    else if (!m.envMap) m.envMapIntensity = scene.environmentIntensity;
    // The hemisphere light already supplies broad diffuse illumination.
    // Attenuate only the diffuse sky integral, preserving the sharp lobe.
    const compile = m.onBeforeCompile;
    const program = m.customProgramCacheKey() + '-courtyard';
    m.customProgramCacheKey = () => program;
    m.onBeforeCompile = function(shader, renderer) {
      compile.call(this, shader, renderer);
      // Wind cloth calls its base material's hook, which may be wrapped too.
      if (shader.uniforms.skyShare) return;
      shader.uniforms.skyShare = skyShare;
      shader.fragmentShader = 'uniform float skyShare;\n' + shader.fragmentShader.replace('#include <lights_fragment_end>',
        'iblIrradiance *= skyShare;\n#include <lights_fragment_end>');
    };
    finishes.add(m);
  });
  let current;
  return function bake() {
    const next = generator.fromScene(capture, 0, .1, 10, {size: 256});
    next.texture.name = 'Courtyard PMREM ' + phase.value;
    scene.environment = next.texture;
    for (const m of finishes) m.envMap = next.texture;
    for (const m of marbleShaders) {
      m.uniforms.courtyardSky.value = next.texture;
      m.uniforms.maxMip.value = next.texture.mipmaps.length - 1;
      m.uniforms.lightMode.value = phase.value;
    }
    current?.dispose();
    current = next;
  };
}

// Apply a metre-based gradient, even on long unsegmented shafts. Each
// architectural family supplies its actual floor and capital elevations.
// Separate only the materials that are shared with unrelated assemblies.
export function groundStone(root, names, floors, ledges) {
  const variants = new Map();
  const distances = values => values.map(y => 'abs(h - '+y.toFixed(4)+')')
    .reduce((a,b) => 'min('+a+','+b+')');
  const foot = distances(floors), crest = distances(ledges);
  root.traverse(mesh => {
    const source = mesh.material;
    if (!source?.isMeshStandardMaterial || !names.has(mesh.name) ||
        source.transparent || source.metalness > .5 || source.emissive.r > .4) return;
    if (!variants.has(source)) {
      const m = source.clone();
      const compile = source.onBeforeCompile;
      const key = source.customProgramCacheKey() + '-grade-' + foot + crest;
      m.customProgramCacheKey = () => key;
      m.onBeforeCompile = (shader, renderer) => {
        compile.call(source, shader, renderer);
        shader.vertexShader = 'varying vec2 vGrounding;\n' + shader.vertexShader.replace(
          '#include <project_vertex>', `
          #include <project_vertex>
          vec4 sitePoint = vec4(transformed, 1.);
          #ifdef USE_INSTANCING
            sitePoint = instanceMatrix * sitePoint;
          #endif
          vGrounding.x = (modelMatrix * sitePoint).y;
          vGrounding.y = max(0., -dot(normalize(transformedNormal), viewMatrix[1].xyz));`);
        shader.fragmentShader = 'varying vec2 vGrounding;\n' + shader.fragmentShader.replace(
          '#include <opaque_fragment>', `
          float h = vGrounding.x;
          float nearBase = 1. - smoothstep(0., .62, ${foot});
          float crease = 1. - smoothstep(0., .32, ${crest});
          outgoingLight *= (1. - .17*nearBase) * (1. - .075*crease - .09*vGrounding.y);
          #include <opaque_fragment>`);
      };
      variants.set(source,m);
    }
    mesh.material = variants.get(source);
  });
}

// These are distinct material batches in the existing instanced assemblies.
// Only tag luminous parts. In particular the marble, mirrored floor, metal
// fittings and daylight sky must never seed the blur, even at HDR peaks.
const CROWN = {
  'Clock dial': 'dial', 'Clock marker': 'hand', 'Clock hand': 'hand', 'Crown calligraphy': 'script',
  'Crown media band': 'media', 'Crown prayer lights': 'prayer', 'Crown jewel glass': 'emerald',
  'Crown crescent mosaic': 'crescent', 'Crown lantern glow': 'lamp', 'Crown gold leaf': 'gild',
  'Crown gold mosaic': 'gild', 'Crown stone': 'gild', 'Helipad marking': 'helipad'
};
function lampType({name, parent, material: m}) {
  if (!m?.color || m.transparent) return;
  const color = m.color.getHex(), plain = m.isMeshBasicMaterial && !m.map;
  if (m.name === 'Illuminated direction board') return 'sign';
  if (m.name === 'Gallery ledge light') return 'trace';
  if (m.name === 'Amber lantern glass') return 'amber';
  if (name.includes('recessed uplights')) return m.isMeshBasicMaterial ? 'uplight' : undefined;
  if (CROWN[m.name]) return CROWN[m.name];
  if (name === 'Ribbed cupolas and golden crescent finials' && color === 0xffc352) return 'gold';
  if (name === 'Open octagonal minaret balconies' && plain) return 'ring';
  if (name === 'Twin floodlight masts' && plain) return 'flood';
  if (name.endsWith('emerald ribs') && m.emissive?.getHex() === 0x00ff58) return 'strip';
  if (name.startsWith('Hizam • ') && parent?.name === 'Silk and embroidery') return 'belt';
  if (parent?.name.startsWith('Maqam • ') && (color === 0xedb450 || color === 0xf0b84e)) return 'maqam';
  if (parent?.name === 'Hijr • brass lantern' && m.emissiveIntensity > 2) return 'lamp';
  if (m.name === 'Recessed gallery light') return 'cove';
  if (m.name === 'Nave skylight') return 'oculus';
  if (m.name === 'Illuminated patterned glass' || m.name === 'Rosette diffuser') return 'patterned';
  if (m.name === 'Chandelier glass globe') return 'globe';
  if (m.name === 'Pierced ring band' || m.name === 'Emerald glass') return 'filigree';
  if (name.startsWith('City • aviation')) return 'aviation';
  if (name.endsWith('recessed step lights')) return plain ? 'step' : undefined;
  const glowing = plain || m.emissiveIntensity > 0 && m.emissive?.r > .8 && !m.emissiveMap;
  if (!glowing) return;
  if (/chandelier|recessed downlights|brass lantern|sconces|pendants|piazza poles/i.test(name)) return 'lamp';
  // Long concealed strips dim by day without seeding any bloom.
  if (/mashrabiya|recessed screens|passage supports|Ablaq portals|granite entrance|wall lamps|luminous capitals|octagonal skylights/.test(name) ||
      name.startsWith('Royal Clock Tower')) return 'cove';
}

// Peak scene radiance at level 1, with the bloom weight beside it. The three
// tiers have luminances of about 3-11, 1.8-2.2 and 1.5 or lower. Broad panels
// need a smaller scattered fraction than pin lights to look equally strong.
const EMISSION = {
  flood: ['vec3(13.5,12.0,9.0)', .66],
  // The crown's shaders in js/clocktower.js declare these radiances, since
  // they follow the mosaic, the diodes and the panes of the jewel.
  crescent: ['crescentGlow', .24],
  emerald: ['jewelGlow', .055],
  media: ['ledGlow', .030],
  prayer: ['ledGlow', .11],
  hand: ['handGlow', .020],
  gild: ['gildGlow', 0],
  helipad: ['vec3(1.45,1.6,1.4)', .03],
  strip: ['vec3(.02,4.1,1.05)', .13],
  dial: ['ledGlow', .030],
  script: ['ledGlow', .050],
  gold: ['vec3(3.9,1.72,.22)', .30],
  ring: ['vec3(3.3,1.95,.72)', .16],
  uplight: ['vec3(3.6,1.95,.75)', .20],
  lamp: ['vec3(2.35,1.38,.50)', .115],
  // The pane artwork carries the glow from the core out to the ribs.
  amber: ['vec3(3.3,2.6,2.0) * diffuseColor.rgb', .085],
  // Level is fixed at 1. The blink dial already follows the presets.
  aviation: ['vec3(2.1,.012,.010)', .60],
  cove: ['vec3(0.)', 0],
  // The traced well carries the light, whitest through the glass.
  oculus: ['1.9 * diffuseColor.rgb', .012],
  // Blown glass is brightest through its middle. The pierced bands below it
  // stay a clear step darker, so the tiers of a chandelier read separately.
  globe: ['vec3(3.3,2.15,.98) * (1. - .62 * rim)', .10],
  // Let the etched pattern in the GLB carry the emission.
  patterned: ['vec3(3.1,2.25,1.42) * diffuseColor.rgb * (1. - .32 * rim)', .08],
  filigree: ['vec3(1.75,1.28,.72) * diffuseColor.rgb', .018],
  step: ['vec3(2.5,1.52,.60)', .10],
  // Quiet lines and backlit boards stay legible and barely scatter.
  trace: ['vec3(1.15,.66,.24)', .02],
  sign: ['1.7 * diffuseColor.rgb', .008],
  // Reflective gold picks up a faint edge light. The silk has none.
  maqam: ['vec3(.34,.19,.045) * (.35 + .65 * rim)', .05],
  belt: ['vec3(1.05,.58,.13) * rim * metalnessFactor', .04]
};

function illuminate(scene) {
  // An opaque source stores its bloom weight in the alpha of the FP16
  // target. Depth testing then masks it for free, including behind arches.
  // No extra scene traversal or second geometry pass is needed each frame.
  const levels = Object.fromEntries(Object.keys(EMISSION).map(type => [type, new THREE.Vector2(1, 0)]));
  const cache = new Map();
  scene.traverse(mesh => {
    if (!mesh.isMesh) return;
    const type = lampType(mesh);
    if (!type) return;
    const source = mesh.material;
    const key = type + source.id;
    if (!cache.has(key)) {
      const [radiance, scatter] = EMISSION[type];
      const material = source.clone();
      const compile = source.onBeforeCompile;
      const program = source.customProgramCacheKey() + '-light-' + type;
      material.customProgramCacheKey = () => program;
      material.onBeforeCompile = (shader, renderer) => {
        compile.call(source, shader, renderer);
        const beacon = type === 'crescent' || type === 'aviation';
        shader.uniforms.lampLevel = {value: levels[type]};
        if (beacon) shader.uniforms.lampPulse = type === 'aviation' ? dials.blink : dials.pulse;
        shader.fragmentShader = (beacon ? 'uniform float lampPulse;\n' : '') + 'uniform vec2 lampLevel;\n' + shader.fragmentShader.replace(
          '#include <opaque_fragment>', `
          ${radiance.includes('rim') ? 'float rim = pow(1. - abs(dot(normal, normalize(vViewPosition))), 2.);' : ''}
          outgoingLight = lampLevel.x * outgoingLight + lampLevel.y * ${beacon ? 'lampPulse * ' : ''}${radiance};
          #include <opaque_fragment>
          gl_FragColor.a = 1. - ${scatter.toFixed(3)};`);
      };
      cache.set(key, material);
    }
    mesh.material = cache.get(key);
  });
  return levels;
}

// The halls lie outside the courtyard shadow square, and no single sky fill
// suits both a moonlit piazza and a lit room. Give roofed surfaces a warm
// ambient from their own fittings, inside the existing material shaders.
// This adds no light objects. The shared piazza slab uses a plan of the roof.
function roofPlan(roof) {
  const n = 512, position = roof.geometry.attributes.position, index = roof.geometry.index;
  roof.geometry.computeBoundingBox();
  const {min, max} = roof.geometry.boundingBox;
  const span = Math.max(max.x - min.x, max.z - min.z) + 24;
  const x0 = (min.x + max.x - span) / 2, z0 = (min.z + max.z - span) / 2;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const c = canvas.getContext('2d');
  c.fillStyle = '#000'; c.fillRect(0, 0, n, n);
  c.fillStyle = c.strokeStyle = '#fff';
  c.beginPath();
  for (let i = 0; i < (index?.count ?? position.count); i += 3) {
    const corner = [0, 1, 2].map(k => index ? index.getX(i + k) : i + k);
    if (corner.some(k => position.getY(k) < max.y - .01)) continue;
    corner.forEach((k, j) => c[j ? 'lineTo' : 'moveTo'](
      (position.getX(k) - x0) / span * n, (position.getZ(k) - z0) / span * n));
    c.closePath();
  }
  // The nave opening is roofed by its own vault.
  roof.userData.covered?.forEach(([x, z], i) => c[i ? 'lineTo' : 'moveTo']((x - x0) / span * n, (z - z0) / span * n));
  c.closePath();
  c.fill('nonzero'); c.stroke();
  const map = new THREE.CanvasTexture(canvas);
  map.name = 'Roof plan';
  map.flipY = false;
  return {map, frame: new THREE.Vector3(x0, z0, 1 / span)};
}

function roomLight(scene) {
  const level = {value: 0}, hall = {value: new THREE.Vector3()}, variants = new Map();
  const plan = roofPlan(scene.getObjectByName('Outer passage roof'));
  // Ambient strength, share of unshadowed outdoor light removed, masked.
  // No sun or moon reaches the halls: they are outside the shadow square.
  const HALL = [1, 1, false], RIWAQ = [.55, 0, false], MASA = [.30, 0, false], SLAB = [1, 1, true];
  const slabs = new Set(['Veined marble outer piazza', 'Marble landings', 'Nosing and borders', 'Risers']);
  const riwaq = new Set(), masa = new Set();
  scene.getObjectByName('Riwaq').traverse(mesh => riwaq.add(mesh));
  scene.getObjectByName('Zone 2 • Mas’a').traverse(mesh => masa.add(mesh));
  scene.traverse(mesh => {
    const source = mesh.material;
    if (!source?.isMeshStandardMaterial || source.transparent) return;
    const room = slabs.has(mesh.name) ? SLAB : mesh.name.startsWith('Zone 1 •') ? HALL :
      riwaq.has(mesh) ? RIWAQ : masa.has(mesh) ? MASA : null;
    if (!room) return;
    const [strength, shelter, masked] = room, key = source.id + ':' + strength + masked;
    if (!variants.has(key)) {
      const m = source.clone(), compile = source.onBeforeCompile;
      const program = source.customProgramCacheKey() + (shelter ? '-hall' : '-room') + (masked ? '-plan' : '');
      m.customProgramCacheKey = () => program;
      m.onBeforeCompile = (shader, renderer) => {
        compile.call(source, shader, renderer);
        shader.uniforms.roomLevel = level;
        shader.uniforms.hallFill = hall;
        shader.uniforms.roomShare = {value: new THREE.Vector2(strength, shelter)};
        if (masked) {
          shader.uniforms.roofMap = {value: plan.map};
          shader.uniforms.roofFrame = {value: plan.frame};
          shader.vertexShader = 'varying vec2 vRoof; uniform vec3 roofFrame;\n' + shader.vertexShader.replace(
            '#include <project_vertex>', `#include <project_vertex>
            vRoof = ((modelMatrix * vec4(transformed, 1.)).xz - roofFrame.xy) * roofFrame.z;`);
        }
        shader.fragmentShader = 'uniform float roomLevel; uniform vec2 roomShare; uniform vec3 hallFill;\n' +
          (masked ? 'uniform sampler2D roofMap; varying vec2 vRoof;\n' : '') +
          shader.fragmentShader.replace('#include <lights_fragment_end>', `
          float room = ${masked ? 'texture2D(roofMap, vRoof).r' : '1.'};
          // Fittings hang overhead and pale floors return part of the light.
          irradiance += room * ${shelter ? 'hallFill' : 'roomLevel * roomShare.x * vec3(1.18,.80,.43)'}
            * (.72 + .28 * dot(normal, viewMatrix[1].xyz));
          #include <lights_fragment_end>
          reflectedLight.directDiffuse *= 1. - room * roomShare.y;
          reflectedLight.directSpecular *= 1. - room * roomShare.y;`);
      };
      variants.set(key, m);
    }
    mesh.material = variants.get(key);
  });
  return {level, hall: hall.value};
}

// Bloom, lens and grade ahead of the ACES curve, folded into the output pass:
// gain, gamma and lift, an S-curve, saturation, a vignette, and a colour
// fringe at the extreme edges only. One full-screen draw does the work of
// three, with the same arithmetic in the same order.
function gradedOutput() {
  const output = new OutputPass(), {material} = output, uniforms = {
      tBloom: {value: null}, cinema: {value: true}, fringe: {value: .0004},
      lift: {value: new THREE.Color()}, gamma: {value: new THREE.Color(1, 1, 1)}, gain: {value: new THREE.Color(1, 1, 1)},
      saturation: {value: 1}, curve: {value: 0}, vignette: {value: 0}
  };
  Object.assign(material.uniforms, uniforms);
  material.fragmentShader = material.fragmentShader.replace('varying vec2 vUv;', /* glsl */`
      varying vec2 vUv;
      uniform sampler2D tBloom;
      uniform vec3 lift, gamma, gain;
      uniform float fringe, saturation, curve, vignette;
      uniform bool cinema;
      vec3 light(vec2 at) { return texture2D(tDiffuse, at).rgb + texture2D(tBloom, at).rgb; }
      vec3 grade() {
        vec2 lens = vUv - .5;
        float rim = 2. * dot(lens, lens);   // 0 in the middle, 1 in the corners
        vec3 c = light(vUv);
        float spread = smoothstep(.58, 1., rim);
        if (spread > 0.) {
          vec2 shift = normalize(lens) * fringe * spread;
          c.r = light(vUv + shift).r;
          c.b = light(vUv - shift).b;
        }
        c = pow(max(c * gain, vec3(0.)), 1. / gamma);
        float tone = dot(c, vec3(.2126, .7152, .0722));
        c += lift * (1. - smoothstep(0., .32, tone));
        // S-curve about middle grey in a bounded log-like space. Black and
        // the HDR peaks stay fixed, only the slope through the mids rises.
        vec3 x = c / (c + .18);
        x += curve * 4. * x * (1. - x) * (x - .5);
        c = .18 * x / max(vec3(1e-4), 1. - x);
        tone = dot(c, vec3(.2126, .7152, .0722));
        // Pale stone keeps its neutrality. Colour that is there gets richer.
        float chroma = (max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b))) / (max(c.r, max(c.g, c.b)) + 1e-4);
        c = max(vec3(0.), mix(vec3(tone), c, 1. + (saturation - 1.) * smoothstep(.10, .55, chroma)));
        c *= 1. - vignette * smoothstep(.18, 1., rim);
        return c;
      }`)
    .replace('gl_FragColor = texture2D( tDiffuse, vUv );', 'gl_FragColor = vec4(cinema ? grade() : light(vUv), 1.);')
    // The dither belongs after tone mapping, where the image drops to eight
    // bits, and stays on for both looks: half a code value of ordered noise.
    .replace(/}\s*$/, `
      gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715)))) - .5) / 255.;
    }`);
  return output;
}

const shadowCasters = new Set([
  'Continuous gallery decks', 'Marble piers and capitals', 'Pointed arches and carved spandrels',
  'Outer passage roof', 'Gallery roof outside the Mataf', 'Grey marble perimeter bays',
  'Ribbed King Fahd cupolas', 'Octagonal copper pavilions', 'Abdullah • square blue-glass roof lights',
  'Abdullah • arched skybridges', 'Square breccia minaret plinths', 'Fluted white marble shafts',
  'Open octagonal minaret balconies', 'Ribbed cupolas and golden crescent finials',
  'Ablaq portals • upper lancets and screens', 'Historic white domes', 'Historic stone columns', 'Historic sandstone arches',
  'Inner gallery piers', 'Ground floor archways', 'Marble passage supports',
  'Zone 1 • marble columns and luminous capitals', 'Zone 1 • monumental nave piers and luminous capitals',
  'Zone 1 • nave marble pillars', 'Zone 1 • side aisle marble pillars', 'Zone 1 • carved pointed arches'
]);
const dayOverlays = new Set(['Shaded piazza and entrance recesses',
  'Roof and lantern shadows', 'Piazza contact shadows']);

export function createAtmosphere(scene, renderer, camera) {
  const phase = {value: 0};
  const direction = daylight.clone();
  // City light gathers around the Clock Tower base, seen from the Mataf.
  const city = scene.getObjectByName('Abraj Al Bait').position.clone().setY(0).normalize();
  const sky = addSky(scene, direction, phase, city);
  // Every mirror sees the same light list, so no material needs a second
  // program for it.
  scene.traverse(node => { if (node.isLight) node.layers.enable(5); });
  const {level: starLevel, stars} = addStars(scene, sky, renderer);
  scene.background = new THREE.Color();
  scene.fog = new THREE.Fog(0xffffff, 380, 2400);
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
  const overlays = [], washes = new Set(), sprites = new Map(), bounces = new Map();
  scene.traverse(mesh => {
    if (!mesh.isMesh) return;
    if (shadowCasters.has(mesh.name)) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
    if (mesh.name === 'Ambient contact' || mesh.name === 'Zone 1 • contact shade') {
      // Keep both existing analytic / radial decals above the marble.
      Object.assign(mesh.material, {polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1});
      if (mesh.name === 'Zone 1 • contact shade') {
        // Tight core at the 0.817 m plinth edge, with a softer outer falloff.
        mesh.material.onBeforeCompile = shader => {
          shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
            #include <map_fragment>
            float radius = length(vMapUv - .5) * 4.64;
            diffuseColor.a *= .73 + .48*(1.-smoothstep(.81,1.18,radius));`);
        };
      } else {
        // The existing mask follows the Hijr arc and the Maqam footprint.
        mesh.material.fragmentShader = mesh.material.fragmentShader.replace(
          '.39*exp(-5.*dist)+.14*exp(-dist*1.3)',
          '.44*exp(-5.*dist)+.16*exp(-dist*1.65)');
      }
    }
    if (dayOverlays.has(mesh.name)) overlays.push(mesh);
    if (mesh.material.name === 'Uplight wash') washes.add(mesh);
    else if (mesh.material.name.startsWith('Light bounce')) bounces.set(mesh.material, mesh.material.opacity);
    else if (mesh.material.blending === THREE.AdditiveBlending && mesh.material.isMeshBasicMaterial)
      sprites.set(mesh.material, mesh.material.opacity);
    if (['Veined marble outer piazza', 'Outer passage roof', 'Gallery roof outside the Mataf',
        'Continuous gallery decks', 'Zone 1 • floral prayer rows', 'Zone 1 • ornamental nave chandeliers', 'Zone 1 • sheikh chairs', 'Zone 1 • oak Quran bookcases'].includes(mesh.name)) mesh.receiveShadow = true;
  });

  // Two broad inward cones stand in for the opposing banks of roof lamps.
  // Keep the light count stable through time changes to reuse compiled shaders.
  const floods = [-1, 1].map(sign => {
    const light = new THREE.SpotLight(0xffcf85, 0, 150, 1.01, .74, 2);
    light.position.set(sign * 43, 36, sign * 33);
    light.layers.enable(5);
    scene.add(light, light.target);
    return light;
  });
  groundStone(scene.getObjectByName('Kaaba precinct'),
    new Set(['Hijr • curved ashlar and coping','Octagonal marble and granite pedestal']), [0], [.8]);
  const lamps = illuminate(scene), room = roomLight(scene);
  const skyShare = {value: 0};
  const bake = environmentBaker(renderer, scene, sky, phase, skyShare);
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), .16, .35, 1.35);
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
  // The Cinema Pass works on linear HDR light, ahead of the ACES curve. When
  // it is off, the frame is the ungraded one.
  const output = gradedOutput(), grade = output.material.uniforms, edges = new FXAAPass();
  const cinema = {get enabled() { return grade.cinema.value; }, set enabled(value) { grade.cinema.value = value; }};
  // The output pass adds the blur itself instead of blending it into the frame.
  bloom.blendMaterial.visible = false;
  grade.tBloom.value = bloom.renderTargetsHorizontal[0].texture;
  // Only the finished eight-bit image is ever written to this target.
  const finished = composer.renderTarget1;
  finished.texture.type = THREE.UnsignedByteType;
  finished.depthBuffer = false;
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  blank.needsUpdate = true;
  for (const [pass, name] of [[renderPass, 'scene'], [bloom, 'post'], [output, 'post']]) {
    const draw = pass.render;
    pass.render = function (...all) { api.mark?.(name); draw.apply(this, all); };
  }
  composer.addPass(renderPass);
  composer.addPass(bloom);
  composer.addPass(output);
  composer.addPass(edges); // edge filtering in display space, up to full resolution
  // Bloom works on half the frame at full quality and on a quarter below it.
  let bloomShare = 1;
  const sizeBloom = bloom.setSize;
  bloom.setSize = (width, height) => sizeBloom.call(bloom, width * bloomShare, height * bloomShare);

  const u = sky.uniforms, bloomDials = {
    fromArray(values, at) {
      bloom.threshold = values[at]; bloom.strength = values[at + 1]; bloom.radius = values[at + 2];
    }
  };
  const live = {sprites: 1, wash: 0, bounce: 0};
  addHaze(scene);
  const mixer = presetMixer([
    ['zenith', u.zenith.value], ['mid', u.midSky.value], ['horizon', u.horizon.value],
    ['airDensity', u.airDensity, 'value'], ['midBand', u.midBand.value],
    ['halo', u.haloColor.value], ['haloLobes', u.haloLobes.value],
    ['cloud', u.cloudColor.value], ['cloudCover', u.cloudCover, 'value'],
    ['cityGlow', u.cityGlow.value], ['stars', starLevel, 'value'],
    ['fog', scene.fog.color], ['fog', scene.background],
    ['fogNear', scene.fog, 'near'], ['fogFar', scene.fog, 'far'],
    ['key', sun.color], ['keyLevel', sun, 'intensity'],
    ['fillSky', fill.color], ['fillGround', fill.groundColor], ['fillLevel', fill, 'intensity'],
    ...floods.map(light => ['flood', light, 'intensity']),
    ['exposure', renderer, 'toneMappingExposure'], ['bloom', bloomDials],
    ['vignette', grade.vignette, 'value'], ['curve', grade.curve, 'value'], ['saturation', grade.saturation, 'value'],
    ['lift', grade.lift.value], ['gamma', grade.gamma.value], ['gain', grade.gain.value],
    ['room', room.level, 'value'], ['hallFill', room.hall], ['skyShare', skyShare, 'value'], ['haloSprites', live, 'sprites'], ['bounce', live, 'bounce'],
    ...[...bounces.keys()].map(material => ['bounceTint', material.color]),
    ['windows', dials.windows, 'value'], ['beacon', dials.beacon, 'value'], ['haze', dials.haze, 'value'],
    ['veil', dials.veil, 'value'], ['aviation', dials.aviation, 'value'], ['mist', dials.mist, 'value'], ['shaft', dials.shaft, 'value'], ['beam', dials.beam, 'value'], ['beamTint', dials.beamTint.value], ['hillside', dials.hillside, 'value'], ['skyBeam', dials.skyBeam, 'value'],
    ['ridgeAir', dials.ridgeAir.value], ['flock', dials.flock.value], ['wash', live, 'wash'],
    ...Object.entries(lamps).map(([type, level]) => ['lamps.' + type, level])
  ], PRESETS);
  const spriteList = [...sprites], bounceList = [...bounces], washList = [...washes];
  function settle() {
    for (let i = 0; i < spriteList.length; i++) spriteList[i][0].opacity = spriteList[i][1] * live.sprites;
    for (let i = 0; i < bounceList.length; i++) bounceList[i][0].opacity = bounceList[i][1] * live.bounce;
    for (let i = 0; i < washList.length; i++) {
      washList[i].visible = live.wash > .002;
      washList[i].material.opacity = live.wash;
    }
    stars.visible = starLevel.value > .002;
  }

  const buttons = document.querySelectorAll('[data-light]');
  // Shadows, reflections and the sun position switch at once. Colours,
  // lamps, bloom, grading and exposure then ease over 0.35 s in render().
  function setMode(value, instant = false) {
    if (value === phase.value || !Number.isInteger(value) || value < 1 || value > 3) return;
    const dusk = value === 2;
    phase.value = value;
    direction.copy(daylight);
    if (dusk) direction.set(.41, .37, .91).normalize();
    dials.sun.value.copy(direction);
    dials.clock.value = PRESETS[PHASES[value]].clock;
    mixer.start(value, instant, bake);
    settle();
    sun.position.copy(direction).multiplyScalar(dusk ? 820 : 225);

    // Capture one shadow map for this light direction. Cloth motion stays
    // in the visible and reflected passes without invalidating the cache.
    for (const mesh of overlays) mesh.visible = value === 1;
    const r = dusk ? 500 : 112;
    Object.assign(shadow.camera, {left:-r, right:r, top:r, bottom:-r, near:10, far:dusk ? 1560 : 440});
    shadow.camera.updateProjectionMatrix();
    shadow.normalBias = dusk ? .21 : .048;
    shadow.bias = dusk ? -.00014 : -.00012;
    shadow.radius = dusk ? 1.05 : 1.55;
    shadow.needsUpdate = true;
    renderer.shadowMap.needsUpdate = true;
    for (const button of buttons) button.setAttribute('aria-pressed', Number(button.dataset.light) === value);
  }
  buttons.forEach(button => button.addEventListener('click', () => setMode(Number(button.dataset.light))));
  window.addEventListener('keydown', event => {
    if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.code === 'KeyV') cinema.enabled = !cinema.enabled;
    if (/^(Digit|Numpad)[123]$/.test(event.code)) setMode(Number(event.code.at(-1)));
  });
  setMode(1, true);
  const size = new THREE.Vector2(), mirrors = [];
  let version = 0, scale = 1, seconds = 0;
  function resize() {
    renderer.getDrawingBufferSize(size).multiplyScalar(scale).round();
    dials.resolution.value = scale;
    composer.setSize(size.x, size.y);
    bloom.resolution.copy(size);
  }
  const api = {
    get mode() { return phase.value; },
    composer,
    cinema,
    // Planar mirrors that refresh ahead of the main pass.
    mirrors,
    setMode,
    resize, size,
    // Internal resolution as a share of the canvas. The page keeps its own.
    get scale() { return scale; },
    set scale(value) { if (value !== scale) { scale = value; resize(); } },
    set bloomQuality(value) {
      bloom.enabled = value > 0;
      grade.tBloom.value = value > 0 ? bloom.renderTargetsHorizontal[0].texture : blank;
      if (value > 0 && value !== bloomShare) { bloomShare = value; resize(); }
    },
    set antialias(value) {
      edges.enabled = value;
      output.needsSwap = value;     // the frame must stay in the same target
    },
    // Called with a name before each part of the frame, for the profiler.
    mark: null,
    render(view, dt) {
      if (mixer.step(dt)) { settle(); version++; }
      seconds += dt;
      view.updateMatrixWorld();
      this.mark?.('mirror');
      for (let i = 0; i < mirrors.length; i++) mirrors[i].update(renderer, scene, view, version + phase.value * 1e6, seconds);
      renderPass.camera = view;
      composer.render(dt);
      this.mark?.('');
    }
  };
  return api;
}
