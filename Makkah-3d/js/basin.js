import * as THREE from 'three';
import { dials } from './dials.js';
import { PLAN } from './world.js';

// The Makkah basin: dissected tonalite and granodiorite hills around the
// valley. Bearings follow the real compass, read from the plan. Distances are
// compressed and heights exaggerated so that both ranges clear the galleries.
const TAU = Math.PI * 2, { sin, cos, exp, abs, min, max, hypot } = Math;
const clamp = (x, a = 0, b = 1) => min(b, max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// [bearing in degrees, half width in degrees, added crest height]
const NEAR = [
  [95, 17, 118],   // Abu Qubays, directly east of the mosque
  [128, 20, 142],  // Khandama
  [176, 24, 150],  // Ajyad, behind the Clock Tower
  [232, 17, 96],   // the ridge south of Jabal Omar
  [292, 23, 158],  // Quaiqian, to the west
  [350, 19, 104]
];
const FAR = [
  [42, 9, 205],    // al-Nour, the steep isolated cone to the north-east
  [47, 4, 62],     // its summit block, one hill standing on another
  [110, 26, 95],
  [184, 13, 168],  // Thawr, to the south
  [262, 24, 105],
  [318, 20, 120]
];
const crest = (list, base, bearing) => list.reduce((h, [at, width, rise]) => {
  const d = (((bearing - at) % 360) + 540) % 360 - 180;
  return h + rise * exp(-((d / width) ** 2));
}, base);

export const FOOT = 700, RIM = 2320;

// Height above the valley floor outside FOOT, in metres. `noise` is the value
// noise of the existing landscape, so the whole site stays on one seed.
export function basinRelief(noise) {
  function ridged(x, z, scale, octaves, rough) {
    let u = x / scale, v = z / scale, amp = .5, sum = 0, carry = 1;
    for (let i = 0; i < octaves; i++) {
      const s = 1 - abs(2 * noise(u, v) - 1), n = s * s * carry;
      // Detail gathers on the crests. Talus and wadi floors stay smooth.
      sum += n * amp * (i > 2 ? rough : 1);
      carry = clamp(n * 1.9, .12, 1);
      const next = u * 1.71 + v * 1.03 + 3.1;
      v = v * 1.71 - u * 1.03 + 7.7;
      u = next;
      amp *= .565;
    }
    return sum;
  }
  return (x, z) => {
    const r = hypot(x, z);
    const angle = Math.atan2(x, -z) - PLAN.north;
    const bearing = THREE.MathUtils.radToDeg(angle);
    // Spurs and re-entrants bend the crest line, so no ring is visible.
    const bend = 210 * (noise(x / 410 + 9, z / 410) - .5) + 84 * (noise(x / 150, z / 150 + 5) - .5);
    const s = r + bend + 62 * sin(3 * angle + .7) + 38 * sin(7 * angle + 2.1);
    const side = (centre, rise, fall, floor) => {
      const t = (s - centre) / (s < centre ? rise : fall);
      return s < centre ? Math.pow(1 - smooth(0, 1, -t), 1.35) : 1 - (1 - floor) * smooth(0, 1, t);
    };
    const front = crest(NEAR, 208, bearing) * side(1130, 400, 390, .22) * (1 - smooth(1500, 1800, s));
    const rear = crest(FAR, 268, bearing) * side(1830, 420, 560, .30);
    const envelope = max(front, rear) + .22 * min(front, rear);
    if (envelope < .5) return 0;
    const body = clamp(envelope / 190);
    const rough = smooth(.16, .62, body);
    const mass = ridged(x + 700, z - 300, 430, 8, rough);
    let h = envelope * (.34 + .86 * mass);
    // Run-off gullies fall away from the crest between narrow spurs.
    const across = angle * 1130 / 74 + 1.6 * noise(x / 120, z / 120), along = r / 330;
    const gully = 1 - abs(2 * noise(across + 40, along) - 1);
    h -= 46 * gully * gully * rough * smooth(0, .4, body) * (1 - .55 * mass);
    // Joint planes dip gently and leave broken benches on the steep faces.
    const dip = h + .16 * x + .09 * z + 13 * noise(x / 57, z / 57);
    const bench = dip / 25 - Math.floor(dip / 25);
    h += 25 * .46 * (smooth(.30, .74, bench) - bench) * rough;
    // Broken blocks and buttresses at the scale of a few cells.
    h += rough * (17 * (ridged(x - 90, z + 40, 64, 2, 1) - .38) + 7 * (noise(x / 17, z / 17 + 3) - .5));
    // Upright joints split the faces into ribs, in two widths.
    const rib = .65 * abs(2 * noise(across * 3.3 + 21, along * .8) - 1) + .35 * abs(2 * noise(across * 7.9 + 5, along * 1.3) - 1);
    h += 17 * (rib - .40) * rough * smooth(24, 90, h);
    // Below them, scree gathers in fans at an even slope.
    const fan = noise(across * 1.15 + 63, 4.2);
    h += 15 * fan * fan * exp(-(((h - 24) / 19) ** 2)) * smooth(0, .12, body);
    return max(0, h);
  };
}

export function buildBasin(terrain, root, rock) {
  const rings = [0];
  for (let r = 426; r < FOOT; r += 34) rings.push(r);
  for (let r = FOOT; r < 1420; r += 7.6) rings.push(r);
  for (let r = 1420; r <= RIM; r += 14.5) rings.push(r);
  const spokes = 960, count = rings.length * spokes;
  const position = new Float32Array(count * 3), uv = new Float32Array(count * 2), color = new Float32Array(count * 3);
  for (let j = 0, k = 0; j < rings.length; j++) for (let i = 0; i < spokes; i++, k++) {
    const a = i * TAU / spokes, x = rings[j] * sin(a), z = rings[j] * cos(a);
    const y = terrain.height(x, z);
    position.set([x, y, z], 3 * k);
    uv.set([x / 93, (z + 1.94 * y) / 93], 2 * k);
  }
  const index = new Uint32Array((rings.length - 1) * spokes * 6);
  for (let j = 1, n = 0; j < rings.length; j++) for (let i = 0; i < spokes; i++, n += 6) {
    const p = j * spokes + i, q = j * spokes + (i + 1) % spokes;
    index.set([p - spokes, p, q, q, q - spokes, p - spokes], n);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.computeVertexNormals();
  // Mineral colour from the actual form: hollows collect dark varnish and
  // shade, worn crests and talus fans carry pale dust.
  const normal = geometry.attributes.normal.array;
  const valley = new THREE.Color(0xb1a293), charcoal = new THREE.Color(0x2f2c2a), umber = new THREE.Color(0x766353),
    ochre = new THREE.Color(0xb89a74), talus = new THREE.Color(0xa38d74), tone = new THREE.Color();
  const at = (j, i) => position[3 * (clamp(j, 1, rings.length - 1) * spokes + (i + spokes) % spokes) + 1];
  for (let j = 0, k = 0; j < rings.length; j++) for (let i = 0; i < spokes; i++, k++) {
    const x = position[3 * k], y = position[3 * k + 1], z = position[3 * k + 2], up = normal[3 * k + 1];
    if (j < 2 || y < 0) tone.copy(valley);
    else {
      const near = y - .25 * (at(j - 1, i) + at(j + 1, i) + at(j, i - 1) + at(j, i + 1));
      const wide = y - .25 * (at(j - 5, i) + at(j + 5, i) + at(j, i - 6) + at(j, i + 6));
      const hollow = clamp(-.17 * near - .055 * wide), proud = clamp(.12 * near + .042 * wide);
      const steep = 1 - smooth(.58, .90, up);
      const patch = .6 * terrain.noise(x / 170, z / 170) + .4 * terrain.noise(x / 34 + 8, z / 34);
      tone.copy(umber).lerp(ochre, clamp(.95 * proud + .55 * (patch - .38) + .25 * smooth(150, 340, y)));
      tone.lerp(talus, .8 * (1 - steep) * (1 - smooth(20, 120, y)));
      tone.lerp(charcoal, clamp(1.05 * hollow + .50 * steep * (.35 + patch)));
      // The city's flat ground runs into the first fans without an edge.
      tone.lerp(valley, 1 - smooth(1, 26, y));
    }
    color.set([tone.r, tone.g, tone.b], 3 * k);
  }
  const material = new THREE.MeshStandardMaterial({
    name: 'Makkah granite', vertexColors: true, map: rock, roughness: 1
  });
  material.userData.ownAir = true;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {
      skyZenith: dials.skyZenith, skyMid: dials.skyMid, skyHorizon: dials.skyHorizon,
      skyDensity: dials.skyDensity, skyBand: dials.skyBand, ridgeAir: dials.ridgeAir, townLight: dials.windows
    });
    shader.vertexShader = 'varying vec3 vRange;\n' + shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      vRange = (modelMatrix * vec4(transformed, 1.)).xyz;`);
    shader.fragmentShader = `varying vec3 vRange;
      uniform vec3 skyZenith, skyMid, skyHorizon; uniform vec2 skyBand, ridgeAir;
      uniform float skyDensity, townLight;\n` + shader.fragmentShader
      .replace('#include <map_fragment>', `
        // Projected on the actual faces, so joints stay crisp on the cliffs.
        // A second, unrelated scale hides the 71 m repeat.
        vec3 rockSide = abs(normalize(cross(dFdx(vRange), dFdy(vRange))));
        rockSide = pow(rockSide, vec3(5.)); rockSide /= rockSide.x + rockSide.y + rockSide.z;
        vec3 strata = vRange + vec3(0., .16 * vRange.x + .09 * vRange.z, 0.);
        float grain = texture2D(map, strata.zy / 71.).g * rockSide.x + texture2D(map, strata.xz / 71.).g * rockSide.y
          + texture2D(map, strata.xy / 71.).g * rockSide.z;
        float broadRock = texture2D(map, mat2(.76, .65, -.65, .76) * vMapUv * .231 + .41).g;
        // Upright strata: the same rock, drawn out along the fall line in two
        // octaves, and only on faces too steep to hold dust.
        float cliff = rockSide.x + rockSide.z;
        vec2 fall = rockSide.x > rockSide.z ? strata.zy : strata.xy;
        float upright = .62 * texture2D(map, fall * vec2(1., .13) / 47. + .17).g + .38 * texture2D(map, fall * vec2(1., .20) / 17. + .63).g;
        diffuseColor.rgb *= mix(1., clamp(.30 + 1.50 * upright, .45, 1.35), .8 * smoothstep(.45, .85, cliff));
        // Pale scree dust settles on the gentle slopes at the foot.
        float scree = smoothstep(.55, .92, rockSide.y) * smoothstep(4., 16., vRange.y) * (1. - smoothstep(48., 118., vRange.y));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42,.335,.25) * (.72 + .6 * broadRock), .42 * scree);
        // Joints deepen, worn faces lift. The mean stays near the vertex tone.
        // Fractured joints hold dust and go fully matte, worn faces keep a
        // little sheen from the quartz in them.
        float fracture = clamp(.5 - 2.6 * (grain - .47) - .9 * (broadRock - .47), 0., 1.);
        diffuseColor.rgb *= clamp(.47 + 2.1 * (grain - .47) + 1.1 * (broadRock - .47), .08, 1.0);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.68, .95, max(fracture, scree));')
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        vec3 rockFace = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
        normal = normalize(mix(normal, rockFace, .55));
        // Relief from the same grain, as slopes across the screen. It fades
        // before the grain gets finer than a pixel and would shimmer.
        vec3 rockX = dFdx(-vViewPosition), rockY = dFdy(-vViewPosition), rx = cross(rockY, normal), ry = cross(normal, rockX);
        float rockDet = dot(rockX, rx);
        vec3 slope = sign(rockDet) * 1.9 * (1. - smoothstep(.10, .45, length(fwidth(vViewPosition)))) * (dFdx(grain) * rx + dFdy(grain) * ry);
        normal = normalize(abs(rockDet) * normal - slope);`)
      .replace('#include <fog_fragment>', `
        // Air between the visitor and each range. It thickens in the wadis,
        // and the last ridge dissolves into the actual sky behind it well
        // before the far plane.
        vec3 look = vRange - cameraPosition;
        float reach = length(look), lift = max(0., look.y / reach);
        vec3 behind = mix(mix(skyMid, skyZenith, smoothstep(skyBand.x, skyBand.y, lift)), skyHorizon, exp(-skyDensity * lift));
        float air = 1. - exp(-pow(max(0., reach - ridgeAir.x) / ridgeAir.y, 1.3));
        float basin = exp(-max(0., vRange.y) / 85.) * smoothstep(620., 1500., reach);
        air = mix(air, 1., .46 * basin);
        // A thin inversion layer lies part way up, between the two ranges.
        float shelf = (vRange.y - 118.) / 40.;
        air = mix(air, 1., .20 * exp(-shelf * shelf) * smoothstep(1150., 1750., reach));
        air = mix(air, 1., smoothstep(2080., 2430., reach));
        // Street light spills a little way up the lowest slopes.
        gl_FragColor.rgb += diffuseColor.rgb * townLight * vec3(.115,.070,.032) * exp(-max(0., vRange.y) / 62.) * step(.3, townLight);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(behind, fogColor, .55), air);`);
  };
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Makkah valley and granite ridges';
  root.add(mesh);
  root.add(hillsideLights(terrain));
}

// Lanes climb a few of the lower slopes in switchbacks, with houses in loose
// clusters along them. One static draw, hidden while its level is zero.
function hillsideLights(terrain) {
  let seed = 60331;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const points = [], looks = [];
  const lamp = (x, z, rise, rgb, size) => {
    const y = terrain.height(x, z);
    if (y < 3 || y > 150 || hypot(x, z) < 720) return;
    points.push(x, y + rise, z);
    looks.push(...rgb, size);
  };
  for (const [bearing, lanes] of [[62, 2], [97, 3], [126, 3], [158, 2], [203, 3], [238, 2], [287, 3], [309, 2], [345, 3], [18, 2]]) {
    for (let lane = 0; lane < lanes; lane++) {
      const a = THREE.MathUtils.degToRad(bearing + 9 * (lane - (lanes - 1) / 2) + 4 * (random() - .5)) + PLAN.north;
      const start = 760 + 290 * random();
      let x = start * sin(a), z = -start * cos(a), turn = random() < .5 ? 1 : -1, run = 0, leg = 16 + 18 * random();
      const steps = 90 + Math.floor(60 * random()), sodium = random() < .7;
      for (let i = 0; i < steps; i++) {
        const gx = terrain.height(x + 6, z) - terrain.height(x - 6, z), gz = terrain.height(x, z + 6) - terrain.height(x, z - 6);
        const g = hypot(gx, gz) || 1, ox = x / hypot(x, z), oz = z / hypot(x, z);
        // Along the contour with a steady climb, straight out on flat ground.
        const climb = g > 1.2 ? .13 : 1, ux = g > 1.2 ? gx / g : ox, uz = g > 1.2 ? gz / g : oz;
        const dx = -uz * turn + climb * ux, dz = ux * turn + climb * uz, n = 12.5 / hypot(dx, dz);
        x += dx * n; z += dz * n;
        if (i % 2) lamp(x, z, 5.5, sodium ? [1, .60, .25] : [1, .82, .58], .80 + .25 * random());
        if (++run > leg) { turn = -turn; run = 0; leg = 16 + 22 * random(); }
        const homes = terrain.noise(x / 95 + 31, z / 95) > .46 ? 1 + Math.floor(2 * random()) : 0;
        for (let k = 0; k < homes; k++) {
          const warm = random();
          lamp(x + 120 * (random() - .5), z + 120 * (random() - .5), 3 + 7 * random(),
            warm < .62 ? [1, .74, .42] : warm < .9 ? [1, .92, .78] : [.72, .95, .86], .34 + .60 * random() ** 3);
        }
      }
    }
  }
  // The ring road follows the foot of the hills in long bends, wherever the
  // slope starts close enough to the valley floor.
  const foot = a => {
    for (let r = 730; r < 1080; r += 6) if (terrain.height(r * sin(a), -r * cos(a)) > 9) return r;
    return 0;
  };
  const N = 1400, radius = Float32Array.from({length: N}, (_, i) => foot(i / N * TAU));
  for (let i = 0; i < N; i++) {
    let sum = 0, n = 0;
    for (let k = -14; k <= 14; k++) { const r = radius[(i + k + N) % N]; if (r) { sum += r; n++; } }
    if (n < 24) continue;
    const a = i / N * TAU, mean = sum / n, near = terrain.noise(7 * sin(a) + 40, 7 * cos(a));
    if (near < .30) continue;
    // Two carriageways, white towards the visitor and amber away.
    for (const [offset, rgb] of [[-5, [1, .86, .64]], [6, [1, .58, .24]]]) {
      const r = mean + offset, x = r * sin(a), z = -r * cos(a);
      points.push(x, max(terrain.height(x, z), 0) + 7, z); looks.push(...rgb, .72 + .22 * random());
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('look', new THREE.Float32BufferAttribute(looks, 4));
  const pixels = {value: 1};
  const lights = new THREE.Points(geometry, new THREE.ShaderMaterial({
    name: 'Hillside lamps', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {level: dials.hillside, pixels},
    vertexShader: /* glsl */`
      attribute vec4 look; uniform float level, pixels; varying vec3 tint;
      void main() {
        vec4 eye = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * eye;
        gl_PointSize = pixels * clamp(2300. / length(eye.xyz), 1.5, 3.6);
        tint = look.rgb * look.a * level * exp(-length(eye.xyz) / 2300.);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 tint;
      void main() {
        float r = length(gl_PointCoord - .5);
        gl_FragColor = vec4(tint * (1. - smoothstep(.12, .5, r)), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  lights.name = 'Hillside lamps and lanes';
  lights.renderOrder = 13;
  lights.frustumCulled = false;
  lights.onBeforeRender = renderer => { pixels.value = renderer.getPixelRatio() * dials.resolution.value; };
  return lights;
}
