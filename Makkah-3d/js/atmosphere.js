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
        #ifdef COURTYARD_PROBE
          // Sky visibility falls near the colonnade. Short bands of
          // artificial light keep gold readable after the sun goes down.
          float bay = abs(sin(26. * atan(d.z, d.x)));
          float arch = 1. - smoothstep(.80, .94, bay);
          vec3 paving = phase == 3 ? vec3(.35,.32,.30) :
                        phase == 2 ? vec3(.71,.36,.18) : vec3(.77,.75,.71);
          if (d.y < .145) {
            float row = 1. - smoothstep(.013,.04,abs(d.y-.066));
            vec3 lamps = vec3(1.,.72,.39) * row * pow(bay,12.) * (phase == 3 ? 6. : 1.6);
            vec3 arcade = paving * (1. - .95 * arch) + lamps;
            vec3 ground = mix(paving,arcade,smoothstep(-.19,-.075,d.y));
            gl_FragColor = vec4(ground,1.);
            return;
          }
        #endif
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
  return material;
}

// Reuse the visible sky's sun, moon, clouds and horizon in linear HDR.
// Only the probe sees the bright courtyard below and the shaded arcade
// between ground and sky. No site geometry enters the six capture faces.
function environmentBaker(renderer, scene, sky, phase) {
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
      shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>',
        'iblIrradiance *= .30;\n#include <lights_fragment_end>');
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
function lampType({name, material: m}) {
  if (!m?.color || m.transparent) return;
  const color = m.color.getHex();
  if (name.includes('recessed uplights')) return m.isMeshBasicMaterial ? 'uplight' : undefined;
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

function illuminate(scene, night, phase) {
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
    lamp: 'outgoingLight += (1.15 + night * 2.4) * vec3(1.,.71,.34);',
    // Unlit frosted glass by day, a crisp warm lens at sunset and night.
    uplight: 'outgoingLight *= lightPhase == 1 ? .52 : lightPhase == 2 ? 3.1 : 3.9;'
  };
  // Broad luminous panels need a smaller scattered fraction than pin lights.
  const scatter = {dial:.022, script:.065, gold:.45, emerald:.09, flood:.9, strip:.14, lamp:.135, uplight:.2};
  const cache = new Map();
  scene.traverse(mesh => {
    if (!mesh.isMesh) return;
    const type = lampType(mesh);
    if (!type) return;
    const source = mesh.material;
    const key = type + source.id;
    if (!cache.has(key)) {
      const material = source.clone();
      const compile = source.onBeforeCompile;
      const program = source.customProgramCacheKey() + '-light-' + type;
      material.customProgramCacheKey = () => program;
      material.onBeforeCompile = (shader, renderer) => {
        compile.call(source, shader, renderer);
        shader.uniforms.night = night;
        shader.uniforms.lightPhase = phase;
        shader.fragmentShader = 'uniform float night; uniform int lightPhase;\n' + shader.fragmentShader.replace(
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
  'Ablaq portals • upper lancets and screens', 'Historic white domes', 'Historic stone columns', 'Historic sandstone arches',
  'Inner gallery piers', 'Ground floor archways', 'Marble passage supports',
  'Zone 1 • marble columns and luminous capitals', 'Zone 1 • carved pointed arches'
]);
const dayOverlays = new Set(['Shaded piazza and entrance recesses',
  'Roof and lantern shadows', 'Piazza contact shadows']);

export function createAtmosphere(scene, renderer, camera) {
  const phase = {value: 0}, night = {value: 0};
  const direction = daylight.clone();
  const sky = addSky(scene, direction, phase);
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
  const overlays = [], washes = new Set();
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
  groundStone(scene.getObjectByName('Kaaba precinct'),
    new Set(['Hijr • curved ashlar and coping','Octagonal marble and granite pedestal']), [0], [.8]);
  illuminate(scene, night, phase);
  const bake = environmentBaker(renderer, scene, sky, phase);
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
    if (value === phase.value || !Number.isInteger(value) || value < 1 || value > 3) return;
    const dusk = value === 2, dark = value === 3;
    phase.value = value;
    night.value = dark ? 1 : 0;
    scene.background.set(dark ? 0x040711 : dusk ? 0xf1a078 : 0xe3dcd1);
    scene.fog.color.set(dark ? 0x0e1632 : dusk ? 0xbd7981 : 0xe4d5ca);
    renderer.toneMappingExposure = dark ? 1.12 : dusk ? .95 : 1;
    direction.copy(daylight);
    if (dusk) direction.set(.41, .37, .91).normalize();
    bake();
    sun.position.copy(direction).multiplyScalar(dusk ? 820 : 225);
    sun.color.set(dark ? 0x99baff : dusk ? 0xff8c42 : 0xfff8eb);
    sun.intensity = dark ? .38 : dusk ? 4.3 : 3.05;
    fill.color.set(dark ? 0x96b5ff : dusk ? 0xe3d3ff : 0xc7e0ff);
    fill.groundColor.set(dark ? 0xffd4a4 : dusk ? 0xffc195 : 0xffe5cb);
    fill.intensity = dark ? .44 : dusk ? .94 : 1.31;
    for (const flood of floods) flood.intensity = dark ? 8050 : 0;

    // Capture one shadow map for this light direction. Cloth motion stays
    // in the visible and reflected passes without invalidating the cache.
    for (const mesh of overlays) mesh.visible = value === 1;
    for (const mesh of washes) {
      mesh.visible = value !== 1;
      mesh.material.opacity = dark ? .62 : .8;
    }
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
