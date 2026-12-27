import * as THREE from 'three';
import { dials } from './dials.js';
import { configure } from './textures.js';
import { finishInstances } from './instances.js';
import { inscribe } from './wayfinding.js';

// Everything above the gallery of the Makkah Royal Clock Tower: media bands,
// clock house, four dials, calligraphy panels, corner minarets, jewel, spire,
// crescent and the night beams. Heights are metres above the tower's base.
// Published figures: faces of 43 x 43 m to the north and south and 37 x 43 m
// to the east and west, hands of 23 and 17 m, 71 m from the jewel's foot to
// the crescent and 23 m of crescent, which together reach 601 m.
const {PI, sin, cos, abs, floor, max, min, hypot, atan2} = Math;
const TAU = PI * 2;
export const CLOCK_HEIGHT = 601, CLOCK_CENTER = 447;
const MARY = 6.6;               // width of a corner pier
const FRAME = 22.75;            // half height of the square clock frame
// Even sides face the mosque and away from it, odd sides east and west.
const FACES = [{r: 21.5, half: 22.75}, {r: 18.5, half: 19.75}];
FACES[0].out = FACES[1].half + MARY; FACES[1].out = FACES[0].half + MARY;
const GLASS = 20;               // radius of the mosaic dial inside its bezel
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------- artwork

let grain = 71993;
const random = () => (grain = (Math.imul(1664525, grain) + 1013904223) >>> 0) / 4294967296;
function art(w, h, draw, {tiles = .07, repeat = false} = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d', {willReadFrequently: true});
  draw(ctx, w, h);
  if (tiles) {
    // One pixel is about one glass tessera, each fired a slightly different tone.
    const image = ctx.getImageData(0, 0, w, h), d = image.data;
    for (let i = 0; i < d.length; i += 4) {
      const k = 1 + tiles * (random() - .5) * 2;
      d[i] *= k; d[i + 1] *= k; d[i + 2] *= k;
    }
    ctx.putImageData(image, 0, 0);
  }
  return configure(new THREE.CanvasTexture(canvas), true, repeat);
}

// Roman figures as plain strokes, so every machine draws the same ones.
function numeral(ctx, text, size) {
  const advance = {I: .34, V: .74, X: .80}, thick = .18 * size, thin = .085 * size, half = size / 2;
  let x = -[...text].reduce((n, c) => n + advance[c], 0) * size / 2;
  const bar = (x0, x1, w) => {
    ctx.beginPath(); ctx.moveTo(x0 - w / 2, -half); ctx.lineTo(x0 + w / 2, -half);
    ctx.lineTo(x1 + w / 2, half); ctx.lineTo(x1 - w / 2, half); ctx.fill();
  };
  const serif = (at, y, w) => ctx.fillRect(at - w / 2, y - .03 * size, w, .06 * size);
  for (const c of text) {
    const w = advance[c] * size, mid = x + w / 2, e = w * .32;
    if (c === 'I') { bar(mid, mid, thick); serif(mid, -half, .29 * size); serif(mid, half, .29 * size); }
    if (c === 'V') { bar(mid - e, mid + .02 * size, thick); bar(mid + e, mid, thin); serif(mid - e, -half, .27 * size); serif(mid + e, -half, .22 * size); }
    if (c === 'X') {
      bar(mid - e, mid + e, thick); bar(mid + e, mid - e, thin);
      for (const s of [-1, 1]) for (const y of [-half, half]) serif(mid + s * e, y, .24 * size);
    }
    x += w;
  }
}

function drawDial(ctx, n, p) {
  const s = n / 2;
  ctx.setTransform(s, 0, 0, s, s, s);
  const field = ctx.createRadialGradient(0, 0, .05, 0, 0, 1);
  p.field.forEach(([at, color]) => field.addColorStop(at, color));
  ctx.fillStyle = field; ctx.fillRect(-1, -1, 2, 2);
  const ring = (r, w, color) => { ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.lineWidth = w; ctx.strokeStyle = color; ctx.stroke(); };
  ring(.977, .046, p.rim);
  for (const [r, w] of [[.95, .008], [.868, .006], [.548, .010], [.520, .004], [.300, .006]]) ring(r, w, p.gilt);
  // Twenty-four interlaced petals between the figures and the hub.
  for (let i = 0; i < 24; i++) {
    ctx.save(); ctx.rotate(TAU * i / 24);
    ctx.lineWidth = .0055; ctx.strokeStyle = i % 2 ? p.leaf : p.gilt;
    ctx.beginPath(); ctx.moveTo(0, .10); ctx.bezierCurveTo(.20, .22, .11, .42, 0, .505);
    ctx.bezierCurveTo(-.11, .42, -.20, .22, 0, .10); ctx.stroke();
    ctx.fillStyle = p.leaf; ctx.beginPath(); ctx.ellipse(0, .415, .017, .045, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = p.gilt; ctx.beginPath(); ctx.arc(0, .335, .012, 0, TAU); ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = p.ink;
  for (let i = 0; i < 60; i++) {
    ctx.save(); ctx.rotate(TAU * i / 60);
    if (i % 5 === 0) {
      ctx.fillRect(-.017, -.942, .034, .068);
      ctx.translate(0, -.708);
      numeral(ctx, ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'][i / 5], .225);
    } else ctx.fillRect(-.0055, -.936, .011, .05);
    ctx.restore();
  }
}

// A spandrel of the gold square around each dial. The outer corner is at the
// top right, and the map spans FRAME metres both ways.
function drawSpandrel(ctx, n) {
  const s = n / FRAME;
  ctx.setTransform(s, 0, 0, -s, 0, n);
  const ground = ctx.createLinearGradient(0, 0, FRAME, FRAME);
  ground.addColorStop(0, '#d9a23c'); ground.addColorStop(.6, '#e9b64c'); ground.addColorStop(1, '#c98f2c');
  ctx.fillStyle = ground; ctx.fillRect(0, 0, FRAME, FRAME);
  const c = FRAME - 5.35, stroke = (color, w) => { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke(); };
  ctx.save(); ctx.translate(c, c);
  // Rays of alternating leaf run out from the corner boss.
  for (let i = 0; i < 72; i++) {
    ctx.rotate(TAU / 72);
    ctx.fillStyle = i % 2 ? 'rgba(255,232,160,.55)' : 'rgba(122,74,12,.40)';
    ctx.beginPath(); ctx.moveTo(-.10, 3.3); ctx.lineTo(.10, 3.3); ctx.lineTo(.62, 15); ctx.lineTo(-.62, 15); ctx.fill();
  }
  for (const [r, fill] of [[3.45, '#7b4a10'], [3.25, '#f3cf74'], [2.95, '#0c5b46'], [1.35, '#f3cf74'], [1.15, '#123f63'], [.45, '#fff0c0']]) {
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = fill; ctx.fill();
  }
  for (let i = 0; i < 16; i++) {
    ctx.rotate(TAU / 16);
    ctx.beginPath(); ctx.ellipse(0, 2.12, .27, .72, 0, 0, TAU); ctx.fillStyle = i % 2 ? '#fbe7ad' : '#e0a638'; ctx.fill();
    ctx.beginPath(); ctx.arc(.0, .80, .11, 0, TAU); ctx.fillStyle = '#ffe9a8'; ctx.fill();
  }
  ctx.restore();
  // Vine scrolls fill the horns of the spandrel.
  for (const flip of [0, 1]) {
    ctx.save(); if (flip) ctx.transform(0, 1, 1, 0, 0, 0);
    for (let i = 0; i < 4; i++) {
      const x = c - 5.1 - i * 3.5, y = FRAME - 3.35 + .28 * i, r = 1.15 - .17 * i;
      ctx.beginPath(); for (let k = 0; k <= 40; k++) { const a = k / 40 * TAU * 1.6, q = r * (1 - k / 52); ctx.lineTo(x + q * cos(a), y + q * sin(a)); }
      stroke('#0d5b47', .26); stroke('#fff0bd', .09);
      ctx.beginPath(); ctx.arc(x, y, .2, 0, TAU); ctx.fillStyle = '#123f63'; ctx.fill();
    }
    // Border of emerald lozenges on gold.
    ctx.fillStyle = '#6d4210'; ctx.fillRect(0, FRAME - 1.75, FRAME, .13);
    ctx.fillStyle = '#0c5744'; ctx.fillRect(0, FRAME - 1.55, FRAME, 1.2);
    for (let x = .875; x < FRAME; x += 1.75) {
      ctx.fillStyle = '#f0c766'; ctx.beginPath(); ctx.moveTo(x - .72, FRAME - .95); ctx.lineTo(x, FRAME - .5); ctx.lineTo(x + .72, FRAME - .95); ctx.lineTo(x, FRAME - 1.4); ctx.fill();
      ctx.fillStyle = '#123f63'; ctx.beginPath(); ctx.arc(x, FRAME - .95, .16, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
}

function eightStar(ctx, x, y, r, fill, line, w) {
  for (const turn of [0, PI / 4]) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(turn);
    if (fill) { ctx.fillStyle = fill; ctx.fillRect(-r, -r, 2 * r, 2 * r); }
    if (line) { ctx.strokeStyle = line; ctx.lineWidth = w; ctx.strokeRect(-r, -r, 2 * r, 2 * r); }
    ctx.restore();
  }
}

// Upper tier: the endowment's inscription, as on the tower, between fields of
// interlaced stars. Lower tier: a running arcade that repeats every 8 m.
function drawInscription(ctx, w, h, p) {
  ctx.fillStyle = p.ground; ctx.fillRect(0, 0, w, h);
  for (const y of [.05, .88]) { ctx.fillStyle = p.line; ctx.fillRect(0, h * y, w, h * .022); ctx.fillRect(0, h * (y + .045), w, h * .010); }
  for (const side of [-1, 1]) for (let i = 0; i < 6; i++) {
    const x = w / 2 + side * (w * .315 + i * h * .58), y = h / 2;
    eightStar(ctx, x, y, h * .20, p.star, p.line, h * .018);
    eightStar(ctx, x, y, h * .10, p.gem, p.line, h * .012);
    ctx.fillStyle = p.gem;
    ctx.save(); ctx.translate(x + side * h * .29, y); ctx.rotate(PI / 4); ctx.fillRect(-h * .06, -h * .06, h * .12, h * .12); ctx.restore();
  }
  ctx.fillStyle = p.letter;
  inscribe(ctx, 'وقف الملك عبد العزيز للحرمين الشريفين', w / 2, h * .5, w * .55, h * .60);
}
function drawArcade(ctx, w, h, p) {
  ctx.fillStyle = p.ground; ctx.fillRect(0, 0, w, h);
  for (const y of [.03, .93]) { ctx.fillStyle = p.line; ctx.fillRect(0, h * y, w, h * .035); }
  for (let i = -1; i < 5; i++) for (const [k, color, lw] of [[1, p.line, .030], [.78, p.star, .022]]) {
    const x = (i + .5) * w / 4, r = w / 4 * k;
    ctx.beginPath(); ctx.moveTo(x - r, h * .90); ctx.bezierCurveTo(x - r, h * .40, x - r * .4, h * .22, x, h * .12);
    ctx.bezierCurveTo(x + r * .4, h * .22, x + r, h * .40, x + r, h * .90);
    ctx.lineWidth = h * lw; ctx.strokeStyle = color; ctx.stroke();
  }
  for (let i = 0; i < 4; i++) {
    eightStar(ctx, (i + .5) * w / 4, h * .56, h * .11, p.gem, p.line, h * .014);
    eightStar(ctx, i * w / 4, h * .74, h * .06, p.letter, null, 0);
  }
  eightStar(ctx, w, h * .74, h * .06, p.letter, null, 0);
}

// ---------------------------------------------------------------- shaders

// Chain crown-space position, normal, plain UVs and optional glow onto a
// material. `glow` declares the radiance that EMISSION in atmosphere.js reads.
function extend(mat, key, {uniforms = {}, head = '', vertex = '', surface = '', relief = '', glow = ''}) {
  const compile = mat.onBeforeCompile, program = mat.customProgramCacheKey() + '-crown-' + key;
  const shared = 'varying vec3 crownAt, crownNormal, crownEye; varying vec2 ledUv;\n';
  const hash = 'float tileHash(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }\n';
  mat.customProgramCacheKey = () => program;
  mat.onBeforeCompile = (shader, renderer) => {
    compile.call(mat, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    // A material may be extended twice. The common part goes in once.
    const first = !shader.vertexShader.includes('crownEye');
    shader.vertexShader = (first ? shared : '') + head + shader.vertexShader.replace('#include <begin_vertex>', first ? `
      #include <begin_vertex>
      ledUv = uv;
      #ifdef USE_INSTANCING
        mat3 crownTurn = mat3(instanceMatrix);
        crownAt = (instanceMatrix * vec4(transformed, 1.)).xyz;
        crownNormal = normalize(crownTurn * (normal / vec3(dot(crownTurn[0], crownTurn[0]), dot(crownTurn[1], crownTurn[1]), dot(crownTurn[2], crownTurn[2]))));
      #else
        crownAt = transformed; crownNormal = normal;
      #endif
      crownEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz - crownAt;
      ${vertex}` : '#include <begin_vertex>\n' + vertex);
    shader.fragmentShader = (first ? shared + hash : '') + head + shader.fragmentShader
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + surface)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + relief)
      .replace('#include <opaque_fragment>', glow + '\n#include <opaque_fragment>');
  };
  return mat;
}

// Panels of glass mosaic never lie quite flat. Each tilts a little and flashes
// on its own, until the panels shrink below a pixel or two.
const mosaic = amount => `
  vec3 tessera = floor(crownAt / .38 + .013);
  float tileDetail = 1. - smoothstep(.35, 1.1, length(fwidth(crownAt)) / .38);
  vec3 tileTilt = vec3(tileHash(tessera), tileHash(tessera + 7.7), tileHash(tessera + 19.1)) - .5;
  normal = normalize(normal + ${amount} * tileDetail * tileTilt);`;

// Emitting artwork, broken into diodes once they are large enough to see.
const diodes = pitch => `
  float diode(vec2 metres) {
    vec2 p = metres / ${pitch};
    float detail = 1. - smoothstep(.13, .42, max(length(dFdx(p)), length(dFdy(p))));
    return mix(1., .22 + 3.1 * (1. - smoothstep(.14, .44, length(fract(p) - .5))), detail);
  }`;

// Hidden floodlights stand on every ledge of the crown and wash the gold and
// stone above them. Their light fades with height, as on the real facade.
const flooded = `
  float washY = crownAt.y, washLight = .05;
  washLight += smoothstep(411.,414.5, washY) * .55 * exp(-max(0., washY - 411.) / 21.);
  washLight += smoothstep(479.,482.5, washY) * .75 * exp(-max(0., washY - 479.) / 11.);
  washLight += smoothstep(499.,502.5, washY) * .60 * exp(-max(0., washY - 499.) / 8.);
  washLight += smoothstep(530.,533.5, washY) * 1.05 * exp(-max(0., washY - 530.) / 19.);
  washLight += smoothstep(559.,562.5, washY) * .95 * exp(-max(0., washY - 559.) / 14.);
  washLight *= .62 + .38 * clamp(-crownNormal.y * 1.6 + .4, 0., 1.);
  vec3 gildGlow = diffuseColor.rgb * vec3(1., .80, .50) * washLight;`;

export function crownFinishes(base) {
  const envMap = base.gold.envMap;
  const dialDay = art(2048, 2048, (ctx, n) => drawDial(ctx, n, {field: [[0, '#fffef6'], [.6, '#fbf7e9'], [1, '#e6dfca']],
    rim: '#a9802f', gilt: '#b98a35', leaf: '#1b6a57', ink: '#15120f'}), {tiles: .05});
  const dialNight = art(1024, 1024, (ctx, n) => drawDial(ctx, n, {field: [[0, '#5fd49a'], [.30, '#17a566'], [.56, '#0c8d54'], [.86, '#0a7f4b'], [1, '#0a8f55']],
    rim: '#eafff2', gilt: '#8fe9bb', leaf: '#0b6a40', ink: '#ffffff'}), {tiles: 0});
  const inscriptionDay = art(3072, 300, (ctx, w, h) => drawInscription(ctx, w, h, {ground: '#46301f', line: '#d9a94e', star: '#0e5a47', gem: '#e4b75c', letter: '#fff4da'}));
  const inscriptionNight = art(3072, 300, (ctx, w, h) => drawInscription(ctx, w, h, {ground: '#04140d', line: '#1fae6d', star: '#0a4a2f', gem: '#d99a35', letter: '#fff0cf'}), {tiles: 0});
  const arcadeDay = art(768, 442, (ctx, w, h) => drawArcade(ctx, w, h, {ground: '#3b291c', line: '#d9a94e', star: '#13705a', gem: '#0f5f4c', letter: '#f2d38a'}), {repeat: true});
  const arcadeNight = art(768, 442, (ctx, w, h) => drawArcade(ctx, w, h, {ground: '#03110b', line: '#c98b2e', star: '#17965d', gem: '#0f7a4a', letter: '#ffe2a6'}), {tiles: 0, repeat: true});
  const panel = (field, edge, letter) => (ctx, w, h) => {
    const fill = ctx.createRadialGradient(w / 2, h * .62, 40, w / 2, h * .55, w * .6);
    fill.addColorStop(0, field); fill.addColorStop(1, edge); ctx.fillStyle = fill; ctx.fillRect(0, 0, w, h);
    ctx.lineJoin = 'round'; ctx.strokeStyle = letter[1];
    inscribe(ctx, 'اللَّه', w / 2, h * .555, w * .46, h * .66, 17);
    ctx.fillStyle = letter[0];
    inscribe(ctx, 'اللَّه', w / 2, h * .555, w * .46, h * .66);
  };
  const nameDay = art(1024, 620, panel('#fffdf4', '#efe8d6', ['#17110c', '#c2923a']), {tiles: .05});
  const nameNight = art(1024, 620, panel('#0a6a42', '#03301d', ['#fff3cf', '#e2a53f']), {tiles: 0});
  const spandrel = art(1024, 1024, drawSpandrel, {tiles: .16});
  const standard = (name, color, options) => new THREE.MeshStandardMaterial({name, color, ...options});
  const screen = (name, day, night, size, gain, extra = '') => extend(standard(name, 0xffffff, {map: day, roughness: .30, metalness: 0, envMap}), name + size, {
    uniforms: {ledArt: {value: night}, ledTime: dials.time},
    head: 'uniform sampler2D ledArt; uniform float ledTime;\n',
    relief: mosaic('.05'),
    glow: `vec3 ledGlow = ${gain} * texture2D(ledArt, vMapUv).rgb * diode(vMapUv * vec2(${size})) ${extra};`
  });
  // `diode` must precede main, so it travels with the head of the fragment.
  const withDiodes = (mat, pitch) => {
    const compile = mat.onBeforeCompile;
    mat.onBeforeCompile = (shader, renderer) => {
      compile.call(mat, shader, renderer);
      shader.fragmentShader = diodes(pitch) + '\n' + shader.fragmentShader;
    };
    return mat;
  };
  const masonry = color => Object.assign(base.stone(color), {name: 'Crown stone'});
  const flood = (mat, key, relief = '') => extend(mat, 'flood-' + key, {glow: flooded, relief});
  const goldOptions = {metalness: .96, roughness: .24, envMap, envMapIntensity: 1.2};

  const dial = withDiodes(screen('Clock dial', dialDay, dialNight, '40., 40.', '1.35'), '.25');
  // The hands stand 1 to 2 m off the mosaic and shade it in direct sun.
  extend(dial, 'hands', {
    uniforms: {handAngles: dials.hands, sunDir: dials.sun},
    head: 'uniform vec2 handAngles; uniform vec3 sunDir; varying vec3 dialSun;\n',
    vertex: 'dialSun = transpose(mat3(modelMatrix) * mat3(instanceMatrix)) * sunDir;',
    surface: `
      vec3 dialRay = normalize(dialSun);
      if (dialRay.z > .02) {
        vec2 q = (vMapUv - .5) * 40., slip = dialRay.xy / max(.18, dialRay.z);
        float shade = 0.;
        for (int i = 0; i < 2; i++) {
          float a = i == 0 ? handAngles.x : handAngles.y, reach = i == 0 ? 13.4 : 18.5, tail = i == 0 ? 3.9 : 4.4, half_ = i == 0 ? 1.0 : .72;
          vec2 p = q + slip * (i == 0 ? .9 : 1.8), along = vec2(sin(a), cos(a));
          float s = dot(p, along), d = length(p - along * clamp(s, -tail, reach));
          shade = max(shade, 1. - smoothstep(half_ * .55, half_ * 1.25, d + .5 * half_ * smoothstep(.6 * reach, reach, s)));
        }
        diffuseColor.rgb *= 1. - .58 * shade * smoothstep(.02, .20, dialRay.z);
      }`
  });
  const jewel = extend(new THREE.MeshPhysicalMaterial({name: 'Crown jewel glass', color: 0x0e5a70, roughness: .08, metalness: .05, clearcoat: 1, clearcoatRoughness: .04, envMap, envMapIntensity: 1.1}), 'jewel', {
    head: '',
    // Sixteen triangular panes to a facet, 1,152 in all.
    surface: `
      vec3 facet = vec3(ledUv, 1. - ledUv.x - ledUv.y) * 4., paneEdge = min(fract(facet), 1. - fract(facet));
      vec3 paneWidth = max(fwidth(facet), vec3(1e-4));
      vec3 bars = 1. - smoothstep(vec3(.022), vec3(.022) + 1.2 * paneWidth, paneEdge);
      float glazing = max(bars.x, max(bars.y, bars.z)) * (1. - smoothstep(.35, 1., max(paneWidth.x, paneWidth.y)));
      float paneTone = tileHash(floor(facet) + floor(crownNormal * 37.));
      diffuseColor.rgb = mix(diffuseColor.rgb * (.55 + .95 * paneTone), vec3(.20, .17, .09), .75 * glazing);`,
    relief: 'normal = normalize(normal + .09 * (vec3(tileHash(floor(facet) + 3.), tileHash(floor(facet) + 5.), paneTone) - .5));',
    glow: `
      // The lit hall inside gathers round the axis, so it slides with the eye.
      vec2 jewelLook = normalize(crownEye.xz);
      float jewelOff = abs(crownAt.x * jewelLook.y - crownAt.z * jewelLook.x);
      float jewelCore = exp(-jewelOff * jewelOff / 30.) * smoothstep(505., 512., crownAt.y);
      vec3 jewelGlow = (vec3(.006, .40, .24) * (.35 + 1.2 * paneTone) + vec3(.10, 1.05, .62) * jewelCore * (.55 + .7 * paneTone)) * (1. - .75 * glazing);`
  });
  const crescentGold = extend(standard('Crown crescent mosaic', 0xffc657, {metalness: .96, roughness: .20, envMap, envMapIntensity: 1.25}), 'crescent', {
    uniforms: {glintTime: dials.time},
    head: 'uniform float glintTime;\n',
    relief: mosaic('.08'),
    glow: `
      vec3 crescentLook = normalize(crownEye);
      float crescentRim = pow(1. - abs(dot(crownNormal, crescentLook)), 3.);
      // One travelling flash runs along the horns. It follows the visitor's
      // bearing, and drifts slowly while they stand still.
      float glintAt = fract(atan(crownEye.x, crownEye.z) * .95 + crescentLook.y * .8 + glintTime * .055) * 1.24 - .12;
      float glint = exp(-pow((ledUv.x - glintAt) / .030, 2.)) * pow(max(0., dot(crownNormal, crescentLook)), 2.);
      glint *= .55 + .9 * tileHash(floor(crownAt / .5));
      vec3 crescentGlow = vec3(2.0, 1.12, .24) * (.45 + .45 * abs(dot(crownNormal, crescentLook))) + vec3(1.5, 1.7, 2.1) * crescentRim + vec3(12., 9.4, 4.8) * glint;`
  });
  // 21,000 diodes on a 0.23 m grid: groups of white and emerald breathe in turn.
  const prayer = extend(standard('Crown prayer lights', 0x1f3a30, {roughness: .42, metalness: .1, envMap}), 'prayer', {
    uniforms: {prayerWave: dials.prayer},
    head: 'uniform vec2 prayerWave;\n',
    glow: `
      vec2 lampCell = ledUv / .23;
      float lampGroup = step(.5, fract(floor(lampCell.x) / 14.));
      float lampNear = 1. - smoothstep(.25, .9, max(length(dFdx(lampCell)), length(dFdy(lampCell))));
      float groupFar = 1. - smoothstep(2.5, 6., length(fwidth(lampCell)));
      float lampWhite = mix(.5, lampGroup, groupFar);
      float lampDot = mix(1., .10 + 3.4 * (1. - smoothstep(.12, .42, length(fract(lampCell) - .5))), lampNear);
      vec3 ledGlow = (vec3(.02, 1.25, .50) * (1. - lampWhite) * prayerWave.x + vec3(1.25, 1.42, 1.30) * lampWhite * prayerWave.y) * lampDot;`
  });
  return {...base,
    leaf: flood(standard('Crown gold leaf', 0xffc24d, goldOptions), 'gold', mosaic('.07')),
    spandrel: flood(standard('Crown gold mosaic', 0xffffff, {...goldOptions, map: spandrel, metalness: .78, roughness: .30}), 'mosaic', mosaic('.08')),
    cream: flood(masonry(0xffdeaf), 'cream'), umber: flood(masonry(0x9a6c4c), 'umber'), shade: flood(masonry(0x5a3b29), 'shade'),
    dial, jewelGlass: jewel, crescentGold, prayer,
    script: withDiodes(screen('Crown calligraphy', nameDay, nameNight, '43., 26.', '1.9'), '.25'),
    inscription: withDiodes(screen('Crown media band', inscriptionDay, inscriptionNight, '80.4, 7.8', '1.9', '* (.9 + .1 * sin(ledTime * .7 + vMapUv.x * 21.))'), '.2'),
    arcade: withDiodes(screen('Crown media band', arcadeDay, arcadeNight, '8., 4.6', '1.5', '* (.82 + .18 * sin(ledTime * .55 - vMapUv.x * 1.9))'), '.2'),
    marker: extend(standard('Clock marker', 0x14110f, {roughness: .35, metalness: .4, envMap}), 'marker', {glow: 'vec3 handGlow = vec3(2.0, 2.25, 2.1);'}),
    lantern: new THREE.MeshBasicMaterial({name: 'Crown lantern glow', color: 0xffe2ad, toneMapped: false})
  };
}

// ---------------------------------------------------------------- modules

// The rounded pediment over each dial as a polyline, moved out by `d` metres.
function pediment(half, height, d = 0) {
  const side = new THREE.CubicBezierCurve(new THREE.Vector2(half, .32 * height), new THREE.Vector2(half, .78 * height),
    new THREE.Vector2(.60 * half, height), new THREE.Vector2(0, height)).getPoints(22);
  const right = [new THREE.Vector2(half, 0), new THREE.Vector2(half, .16 * height), ...side];
  const all = [...right, ...right.slice(0, -1).reverse().map(p => new THREE.Vector2(-p.x, p.y))];
  if (!d) return all;
  return all.map((p, i) => {
    const a = all[max(0, i - 1)], b = all[min(all.length - 1, i + 1)], l = hypot(b.x - a.x, b.y - a.y);
    return new THREE.Vector2(p.x + d * (b.y - a.y) / l, max(0, p.y - d * (b.x - a.x) / l));
  });
}
const solid = (points, depth, bevel = 0) => new THREE.ExtrudeGeometry(new THREE.Shape(points),
  {depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 1});
const hoop = (half, height, inner, outer, depth, bevel) =>
  solid([...pediment(half, height, outer), ...pediment(half, height, inner).reverse()], depth, bevel);
// A flat strip along the same outline, with metres in its UVs.
function strip(half, height, inner, outer) {
  const a = pediment(half, height, inner), b = pediment(half, height, outer), v = [], uv = [], index = [];
  let run = 0;
  for (let i = 0; i < a.length; i++) {
    if (i) run += .5 * (a[i].distanceTo(a[i - 1]) + b[i].distanceTo(b[i - 1]));
    v.push(a[i].x, a[i].y, 0, b[i].x, b[i].y, 0); uv.push(run, 0, run, outer - inner);
    if (i) { const k = 2 * i; index.push(k - 2, k - 1, k + 1, k - 2, k + 1, k); }
  }
  return mesh(v, uv, index);
}
function mesh(v, uv, index) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (index) g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// The gold square with a round opening, cut into four mirrored spandrels.
function spandrels(face) {
  const v = [], uv = [], index = [], n = 28;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const base = v.length / 3, corner = atan2(FRAME, face.half);
    for (let i = 0; i <= n; i++) {
      // Points on the opening paired with points on the square, with one at
      // the corner itself.
      const a = i <= n / 2 ? corner * i / (n / 2) : corner + (PI / 2 - corner) * (i - n / 2) / (n / 2), c = cos(a), s = sin(a);
      const k = min(face.half / max(c, 1e-6), FRAME / max(s, 1e-6)), r = face.r - .5;
      for (const q of [r, k]) {
        v.push(sx * q * c, sy * q * s, 0);
        uv.push(1 - (face.half - q * c) / FRAME, q * s / FRAME);
      }
      if (i) { const j = base + 2 * i; sx * sy > 0 ? index.push(j - 2, j - 1, j + 1, j - 2, j + 1, j) : index.push(j - 2, j + 1, j - 1, j - 2, j, j + 1); }
    }
  }
  return mesh(v, uv, index);
}
// Stepped ring around the local Z axis from [radius, projection] pairs.
const turned = (points, segments = 112) => new THREE.LatheGeometry(points.map(([r, z]) => new THREE.Vector2(r, z)), segments).rotateX(PI / 2);

// Cut-emerald solid of staggered rings. UVs hold two barycentric weights.
const JEWEL = [[507.5, 9.6, .5], [517.0, 16.1, 0], [524.6, 12.6, .5], [530.5, 7.2, 0]], CUTS = 12;
const jewelPoint = (ring, i) => { const [y, r, turn] = JEWEL[ring], a = TAU * (i + turn) / CUTS; return v3(r * sin(a), y, r * cos(a)); };
function jewelBody(edges) {
  const v = [], uv = [];
  const tri = (a, b, c) => { for (const p of [a, b, c]) v.push(p.x, p.y, p.z); uv.push(1, 0, 0, 1, 0, 0); };
  for (let ring = 0; ring + 1 < JEWEL.length; ring++) for (let i = 0; i < CUTS; i++) {
    const shift = JEWEL[ring][2] ? 1 : 0, a = jewelPoint(ring, i), b = jewelPoint(ring, i + 1);
    const c = jewelPoint(ring + 1, i + shift), d = jewelPoint(ring + 1, i + shift + (shift ? 0 : 0) + 1);
    tri(a, b, c); tri(b, d, c);
    edges.push([a, c, .34], [b, c, .34]);
    if (ring) edges.push([a, b, ring === 1 ? .60 : .30]);
  }
  return mesh(v, uv);
}

// Tapered cladding ribs follow one profile from the jewel to the crescent.
const SPIRE = [[530.5, 7.2], [534, 6.15], [539, 5.35], [546, 4.75], [552, 4.65], [556, 5.3]], NEEDLE = [[559.4, 4.1], [563, 3.3], [569, 2.6], [574, 2.15], [576.4, 2.3]];
function rib(profile) {
  const v = [];
  const corner = ([y, r], side, face) => [side * (.055 * r + .16), y, r + (face ? .50 + .05 * r : -.3)];
  const quad = (a, b, c, d) => v.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i + 1 < profile.length; i++) {
    const p = profile[i], q = profile[i + 1];
    quad(corner(p, -1, 1), corner(p, 1, 1), corner(q, 1, 1), corner(q, -1, 1));
    quad(corner(p, 1, 1), corner(p, 1, 0), corner(q, 1, 0), corner(q, 1, 1));
    quad(corner(p, -1, 0), corner(p, -1, 1), corner(q, -1, 1), corner(q, -1, 0));
  }
  return mesh(v, new Array(v.length / 3 * 2).fill(0));
}
const lathe = (profile, inset = 0) => new THREE.LatheGeometry(profile.map(([y, r]) => new THREE.Vector2(r - inset, y)), 24);

// Twenty-three metres from the foot of the arc to both tips. The section is
// round at the horns and full at the belly, where the prayer room is.
const HORN = 2.50, ARC = 11.35, BELLY = 2.75, CRESCENT_BASE = CLOCK_HEIGHT - 23;
function crescent() {
  const v = [], uv = [], index = [], n = 96, m = 20;
  for (let i = 0; i <= n; i++) {
    const a = HORN * (2 * i / n - 1), t = max(.035, BELLY * sin(PI * i / n) ** .8);
    for (let j = 0; j <= m; j++) {
      const b = TAU * j / m, r = ARC + t * cos(b);
      v.push(r * sin(a), -r * cos(a), .92 * t * sin(b)); uv.push(i / n, j / m);
      if (i && j) { const k = i * (m + 1) + j; index.push(k - m - 2, k - 1, k, k - m - 2, k, k - m - 1); }
    }
  }
  const g = mesh(v, uv, index);
  g.computeBoundingBox();
  const {min: lo, max: hi} = g.boundingBox, k = 23 / (hi.y - lo.y);
  return g.translate(0, -lo.y, 0).scale(k, k, k).translate(0, CRESCENT_BASE, 0);
}
const hornTip = side => {
  const lo = -(ARC + BELLY), hi = -ARC * cos(HORN), k = 23 / (hi - lo + .035);
  return v3(side * ARC * sin(HORN) * k, CLOCK_HEIGHT + .3, 0);
};

// ---------------------------------------------------------------- assembly

function cornerMinaret(kit, m, x, z) {
  const drum = (mat, a, b, r0, r1 = r0, n = 8) => kit.drum(mat, x, z, a, b, r0, r1, n);
  drum(m.cream, 481, 482.6, 3.9, 3.55); drum(m.umber, 482.6, 487.4, 3.05, 2.85);
  for (const [a, b, r] of [[482.5, 482.95, 3.65], [487.2, 487.7, 3.35], [490.6, 491.1, 3.75], [495.6, 496.15, 3.2]]) drum(m.leaf, a, b, r);
  drum(m.cream, 487.7, 488.5, 3.3, 3.95);
  // Recessed gallery: a brass ring under the deck, a dark throat, a low rail.
  drum(m.leaf, 488.5, 489.0, 4.05); drum(m.shade, 489.0, 490.7, 2.55);
  drum(m.lantern, 491.0, 495.7, 1.75);
  for (let i = 0; i < 8; i++) {
    const a = TAU * (i + .5) / 8, u = sin(a), v = cos(a), b = TAU * i / 8;
    kit.box(m.leaf, x + 3.85 * u, 489.55, z + 3.85 * v, .16, 1.15, .16, a);
    kit.box(m.leaf, x + 3.66 * sin(b), 490.1, z + 3.66 * cos(b), 2.95, .13, .13, b);
    // Slender fins carry the dome, with horn loudspeakers between them.
    kit.box(m.cream, x + 2.55 * u, 493.4, z + 2.55 * v, .30, 4.9, .85, a);
    kit.box(m.leaf, x + 3.02 * u, 493.4, z + 3.02 * v, .13, 4.9, .14, a);
    for (const y of [491.9, 493.35, 494.8]) kit.box(m.shade, x + 2.28 * sin(b), y, z + 2.28 * cos(b), 1.05, .95, .62, b);
    kit.box(m.umber, x + 3.02 * sin(b), 485, z + 3.02 * cos(b), 1.25, 3.1, .22, b);
    kit.box(m.leaf, x + 3.1 * sin(b), 485, z + 3.1 * cos(b), .22, 2.5, .22, b);
  }
  kit.add('ribbed cupola', () => {
    const points = [[496.1, 2.75], [496.6, 3.02], [497.5, 3.05], [498.5, 2.62], [499.5, 1.85], [500.5, .95], [501.4, .34]].map(([y, r]) => new THREE.Vector2(r, y));
    const g = new THREE.LatheGeometry(points, 48), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = 1 - .05 * (.5 - .5 * cos(16 * atan2(p.getX(i), p.getZ(i)))); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
    g.computeVertexNormals();
    return g;
  }, m.leaf, x, 0, z);
  for (const [y, r] of [[501.9, .52], [503.0, .36], [503.85, .22]]) kit.ball(m.leaf, x, y, z, r);
  kit.drum(m.leaf, x, z, 501.2, 505.6, .13, .03, 6);
}

function clockFace(kit, m, face, side) {
  const key = side % 2, {r, half, out} = face, z = out;
  const at = (name, make, mat, depth) => kit.add(name + key, make, mat, 0, CLOCK_CENTER, z + depth);
  kit.box(m.umber, 0, CLOCK_CENTER, z - .25, 2 * half + .6, 2 * FRAME + .6, .8);
  at('gold spandrels ', () => spandrels(face), m.spandrel, .62);
  // Three nested mouldings: cream stone, a gold roll and an umber return.
  for (const [mat, w, depth, grow] of [[m.cream, 1.15, 1.75, .95], [m.leaf, .42, 1.35, .20], [m.shade, .24, .9, -.10]]) {
    for (const s of [-1, 1]) {
      kit.box(mat, s * (half + grow - w / 2), CLOCK_CENTER, z + depth / 2, w, 2 * (FRAME + grow), depth);
      kit.box(mat, 0, CLOCK_CENTER + s * (FRAME + grow - w / 2), z + depth / 2, 2 * (half + grow) - 2 * w + .02, w, depth);
    }
  }
  // The stone bezel projects, then falls back in steps to the mosaic.
  at('stone bezel ', () => turned([[r - .72, 2.05], [r - .52, 2.25], [r - .12, 2.25], [r + .18, 1.95], [r + .22, 1.3], [r + .5, 1.12], [r + .55, .6]]), m.cream, 0);
  at('gold bezel ', () => turned([[r * GLASS / 21.5 - .3, .28], [r * GLASS / 21.5 + .05, .45], [r - 1.2, .95], [r - 1.12, 1.55], [r - .95, 1.9], [r - .70, 2.0]]), m.leaf, 0);
  at('clock dial ', () => new THREE.CircleGeometry(r * GLASS / 21.5, 112), m.dial, .30);
  const k = r / 21.5;
  for (let i = 0; i < 12; i++) {
    const a = TAU * i / 12;
    kit.box(m.marker, 18.18 * k * sin(a), CLOCK_CENTER + 18.18 * k * cos(a), z + .42, .62 * k, 1.34 * k, .30, 0, -a);
  }
  // Pediment with the Name, in a stone hood, a gold roll and a strip of lamps.
  const base = CLOCK_CENTER + FRAME + .95, H = 25.2, p = (name, make, mat, depth) => kit.add(name + key, make, mat, 0, base, z + depth);
  p('pediment hood ', () => solid(pediment(half, H, 2.35), 5.2, .18), m.cream, -5.2);
  p('pediment return ', () => solid(pediment(half, H, 2.9), 3.2), m.umber, -7.6);
  p('pediment lamps ', () => strip(half, H, .62, 1.82), m.prayer, .55);
  p('pediment roll ', () => hoop(half, H, 1.9, 2.4, .95, .12), m.leaf, .2);
  p('pediment moulding ', () => hoop(half, H, -.75, .52, 1.25, .16), m.leaf, .2);
  p('Allah calligraphy ', () => {
    const g = new THREE.ShapeGeometry(new THREE.Shape(pediment(half, H, -.7)), 1), a = g.attributes.position, uv = g.attributes.uv;
    // The letters keep one size on both widths of panel.
    for (let i = 0; i < uv.count; i++) uv.setXY(i, a.getX(i) / 43 + .5, a.getY(i) / 26);
    return g;
  }, m.script, .62);
  kit.box(m.leaf, 0, base + .30, z + .75, 2 * half - .8, .55, .9);
}

export function buildCrown(kit, m) {
  kit.origin();
  // Gallery: two tiers of media band between stone cornices.
  kit.box(m.shade, 0, 402, 0, 79.6, 15.4, 79.6);
  for (const [mat, y, w, h] of [[m.leaf, 394.2, 81.4, .9], [m.cream, 394.95, 80.9, .55], [m.leaf, 400.15, 81.0, .32], [m.cream, 400.72, 82.0, .78], [m.leaf, 401.28, 81.2, .30],
    [m.leaf, 409.75, 81.2, .42], [m.cream, 410.5, 82.6, 1.05], [m.leaf, 411.2, 83.2, .32]]) kit.box(mat, 0, y, 0, w, h, w);
  // Balcony, about five metres wide, then the battered foot of the clock house.
  kit.box(m.umber, 0, 413.3, 0, 72.4, 4.2, 70);
  kit.box(m.cream, 0, 415.65, 0, 73.4, .7, 71);
  kit.box(m.umber, 0, 418, 0, 64.4, 4.6, 60);
  kit.box(m.cream, 0, 420.5, 0, 65.2, .6, 60.8);
  const X = FACES[1].out, Z = FACES[0].out;
  kit.box(m.shade, 0, 449, 0, 2 * X - .8, 62, 2 * Z - .8);
  for (let side = 0; side < 4; side++) {
    const face = FACES[side % 2];
    kit.origin(0, 0, 0, side * PI / 2);
    kit.add('inscription band', () => new THREE.PlaneGeometry(80.4, 7.8), m.inscription, 0, 405.5, 40.42);
    kit.add('arcade band', () => {
      const g = new THREE.PlaneGeometry(80.4, 4.6), uv = g.attributes.uv;
      for (let i = 0; i < 4; i++) uv.setX(i, uv.getX(i) * 10);
      return g;
    }, m.arcade, 0, 397.6, 40.42);
    for (let i = -10; i <= 10; i++) {
      kit.box(m.leaf, i * 4.02, 397.6, 40.3, .34, 4.7, .62);
      if (abs(i) === 10 || abs(i) === 6) kit.box(m.leaf, i * 4.02, 405.5, 40.3, .55, 7.9, .8);
    }
    for (let i = -26; i <= 26; i++) kit.box(m.cream, i * 1.55, 409.95, 40.95, .8, .62, .85);
    for (let i = -20; i <= 20; i++) kit.box(m.leaf, i * 2.03, 411.95, 40.9, .13, 1.25, .13);
    for (const [y, t] of [[412.62, .20], [412.05, .08], [411.72, .08]]) kit.box(m.leaf, 0, y, 40.9, 81.8, t, t);
    // Blind lancets round the foot.
    for (let i = -5; i <= 5; i++) {
      kit.box(m.shade, i * 6, 413.4, (side % 2 ? 36.2 : 35) + .04, 2.9, 2.5, .12);
      kit.box(m.leaf, i * 6, 414.75, (side % 2 ? 36.2 : 35) + .1, 3.3, .22, .22);
    }
    clockFace(kit, m, face, side);
  }
  // Corner piers, panelled on the two outer sides.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    kit.origin();
    const x = sx * (X - MARY / 2 + .55), z = sz * (Z - MARY / 2 + .55), w = MARY + .7;
    kit.box(m.umber, x, 449.6, z, w, 59, w);
    for (const [mat, y, h, grow] of [[m.cream, 421.6, 2.2, 1.1], [m.leaf, 422.95, .35, .8], [m.cream, 441, .8, .55], [m.leaf, 441.55, .22, .75], [m.cream, 470.6, .9, .55], [m.leaf, 471.2, .22, .8],
      [m.leaf, 478.7, .35, .7], [m.cream, 479.5, 1.3, 1.2], [m.leaf, 480.35, .4, 1.5], [m.umber, 480.8, .5, .7]]) kit.box(mat, x, y, z, w + grow, h, w + grow);
    for (const [low, high] of [[424.2, 439.8], [442.6, 469.4], [472.3, 477.8]]) for (const alongX of [true, false]) {
      const s = alongX ? sz : sx, h = high - low, y = (low + high) / 2, d = w / 2;
      const put = (mat, off, up, width, height, depth, lift) => alongX ? kit.box(mat, x + off, y + up, z + s * (d + lift), width, height, depth) : kit.box(mat, x + s * (d + lift), y + up, z + off, depth, height, width);
      put(m.shade, 0, 0, 3.6, h, .16, .02);
      for (const e of [-1, 1]) { put(m.leaf, e * 1.95, 0, .26, h + .5, .3, .06); put(m.leaf, 0, e * h / 2, 4.1, .26, .3, .06); put(m.cream, e * 3.15, 0, .85, h + 1.6, .42, .06); }
      const n = max(1, Math.round(h / 4.4));
      for (let i = 0; i < n; i++) {
        const up = (i + .5) * h / n - h / 2;
        kit.add('pier lozenge', () => new THREE.OctahedronGeometry(1, 0), m.leaf, alongX ? x : x + s * (d + .1), y + up, alongX ? z + s * (d + .1) : z, alongX ? .95 : .3, 1.35, alongX ? .3 : .95);
      }
    }
    cornerMinaret(kit, m, x, z);
  }
  kit.origin();
  // Octagon behind the pediments, a ring of prayer lamps and the jewel's foot.
  kit.box(m.shade, 0, 480.3, 0, 2 * X - 4, 1.6, 2 * Z - 4);
  kit.drum(m.umber, 0, 0, 480.5, 494.2, 23.6, 22.6, 8);
  kit.drum(m.cream, 0, 0, 494.2, 495.3, 23.2, 23.9, 32); kit.drum(m.leaf, 0, 0, 495.3, 495.8, 24.1, 24.1, 32);
  kit.drum(m.shade, 0, 0, 495.8, 499.2, 22.9, 22.9, 32);
  kit.add('crown prayer ring', () => {
    const g = new THREE.CylinderGeometry(23.05, 23.05, 3.22, 64, 1, true), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * TAU * 23.05, uv.getY(i) * 3.22);
    return g;
  }, m.prayer, 0, 497.5, 0);
  kit.drum(m.leaf, 0, 0, 499.2, 499.75, 24.1, 24.1, 32); kit.drum(m.cream, 0, 0, 499.75, 500.5, 23.6, 22.4, 32);
  kit.drum(m.umber, 0, 0, 500.5, 505.2, 21.6, 14.0, 16);
  for (let i = 0; i < 16; i++) {
    const a = TAU * i / 16;
    kit.rod(m.leaf, v3(21.9 * sin(a), 500.5, 21.9 * cos(a)), v3(14.2 * sin(a), 505.3, 14.2 * cos(a)), .55);
    kit.box(m.leaf, 14.5 * sin(a), 507.0, 14.5 * cos(a), .16, 1.3, .16, a);
  }
  kit.drum(m.cream, 0, 0, 505.0, 506.4, 13.6, 14.9, 32); kit.drum(m.leaf, 0, 0, 506.1, 506.5, 15.1, 15.1, 32);
  kit.add('gallery rail', () => new THREE.TorusGeometry(1, .0085, 6, 64).rotateX(PI / 2), m.leaf, 0, 507.65, 0, 14.5, 14.5, 14.5);
  kit.drum(m.leaf, 0, 0, 506.4, 507.7, 11.2, 10.8, 16);
  const edges = [], body = jewelBody(edges);
  kit.add('faceted jewel', () => body, m.jewelGlass, 0, 0, 0);
  for (const [a, b, w] of edges) kit.rod(m.leaf, a, b, w);
  for (let i = 0; i < CUTS; i++) { const p = jewelPoint(1, i); kit.ball(m.leaf, p.x, p.y, p.z, .62); }
  // Ribbed spire, with a glazed observation ring at 558 m.
  kit.drum(m.leaf, 0, 0, 529.9, 531.2, 8.1, 7.7, 24);
  kit.add('spire core', () => lathe(SPIRE, .1), m.shade, 0, 0, 0);
  kit.add('needle core', () => lathe(NEEDLE, .1), m.shade, 0, 0, 0);
  for (let i = 0; i < 12; i++) {
    const a = TAU * i / 12;
    kit.add('spire rib', () => rib(SPIRE), m.leaf, 0, 0, 0, 1, 1, 1, a);
    kit.add('needle rib', () => rib(NEEDLE), m.leaf, 0, 0, 0, 1, 1, 1, a);
    kit.box(m.leaf, 6.95 * sin(a), 558.05, 6.95 * cos(a), .12, 1.15, .12, a);
    kit.box(m.leaf, 5.35 * sin(a), 558.2, 5.35 * cos(a), .34, 2.9, .5, a);
    // Air terminals of the lightning protection.
    if (i % 3 === 0) kit.drum(m.leaf, 7.1 * sin(a), 7.1 * cos(a), 557.4, 565.4, .085, .03, 6);
  }
  for (const [y, r, h] of [[535, 6.75, .55], [541.5, 5.75, .5], [548, 5.3, .5], [553.6, 5.4, .6], [566, 3.45, .4], [571.5, 2.95, .4], [576.6, 3.0, .6]]) kit.drum(m.leaf, 0, 0, y, y + h, r, r, 24);
  kit.drum(m.cream, 0, 0, 554.4, 556.7, 5.4, 7.1, 24); kit.drum(m.leaf, 0, 0, 556.7, 557.25, 7.35, 7.35, 24);
  kit.drum(m.lantern, 0, 0, 557.25, 559.3, 4.7, 4.7, 24); kit.drum(m.leaf, 0, 0, 559.3, 560.1, 6.1, 5.0, 24);
  kit.add('gallery rail', null, m.leaf, 0, 558.65, 0, 6.95, 6.95, 6.95);
  kit.ball(m.leaf, 0, 578.0, 0, 1.75);
  kit.add('golden crescent', crescent, m.crescentGold, 0, 0, 0);
}

// Obstruction lights: both horns, the observation ring and the four shoulders.
export function crownBeacons() {
  const X = FACES[1].out - MARY / 2 + .55, Z = FACES[0].out - MARY / 2 + .55, poses = [];
  const put = (p, size) => poses.push(new THREE.Matrix4().makeScale(size, size, size).setPosition(p));
  for (const s of [-1, 1]) {
    put(hornTip(s), .55); put(v3(s * 7.3, 559.4, 0), .6); put(v3(0, 559.4, s * 7.3), .6);
    for (const t of [-1, 1]) put(v3(s * X, 506, t * Z), .55);
  }
  return poses;
}

// ---------------------------------------------------------------- hands

// Bevelled steel hands, 17.3 and 22.9 m long overall. They are black by day,
// and a diode core lights them white at night. The time follows the preset:
// about midday, sunset and midnight, and runs on from there.
export function clockHands(root, finish) {
  const material = extend(new THREE.MeshStandardMaterial({name: 'Clock hand', vertexColors: true, metalness: .55, roughness: .30, envMap: finish.leaf.envMap}), 'hand', {
    glow: 'vec3 handGlow = vec3(2.5, 2.75, 2.6) * smoothstep(.030, .045, diffuseColor.b);'
  });
  const hand = (reach, tail, width) => {
    const shape = [[-width * .55, -tail + .5], [0, -tail], [width * .55, -tail + .5], [width * .42, -1.6], [width * .55, 1.4], [width, reach * .66], [width * .42, reach * .90], [0, reach], [-width * .42, reach * .90], [-width, reach * .66], [-width * .55, 1.4], [-width * .42, -1.6]].map(p => new THREE.Vector2(...p));
    const steel = solid(shape, .38, .24), core = new THREE.ShapeGeometry(new THREE.Shape(shape.map(p => new THREE.Vector2(p.x * .74, p.y > 0 ? 1.9 + (p.y / reach) * (reach - 2.9) : -1.9 + p.y / tail * (tail - 2.6))))).toNonIndexed().translate(0, 0, .65);
    const v = [], n = [], c = [], uv = [];
    for (const [g, tone] of [[steel, [.012, .015, .015]], [core, [.020, .026, .060]]]) for (let i = 0; i < g.attributes.position.count; i++) {
      v.push(g.attributes.position.getX(i), g.attributes.position.getY(i), g.attributes.position.getZ(i));
      n.push(g.attributes.normal.getX(i), g.attributes.normal.getY(i), g.attributes.normal.getZ(i)); c.push(...tone); uv.push(0, 0);
    }
    const g = mesh(v, uv);
    g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    return g;
  };
  const sets = [[hand(13.4, 3.9, 1.12), 1.05], [hand(18.5, 4.4, .80), 1.85]].map(([geometry, lift], i) => {
    const batch = new THREE.InstancedMesh(geometry, material, 4);
    batch.name = 'Royal Clock Tower • ' + ['hour', 'minute'][i] + ' hands';
    batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    root.add(batch);
    return {batch, lift};
  });
  const hub = new THREE.InstancedMesh(turned([[0, 3.05], [.75, 2.9], [1.35, 2.35], [1.5, 1.7], [1.5, .3]].reverse(), 32), finish.leaf, 4);
  hub.name = 'Royal Clock Tower • hand bosses';
  const frames = [0, 1, 2, 3].map(side => {
    const face = FACES[side % 2], k = face.r / 21.5;
    return {side, scale: v3(k, k, 1), out: face.out, turn: new THREE.Matrix4().makeRotationY(side * PI / 2)};
  });
  const pose = new THREE.Matrix4(), spin = new THREE.Matrix4();
  frames.forEach(({turn, out, scale}, i) => hub.setMatrixAt(i, pose.copy(turn).multiply(spin.makeTranslation(0, CLOCK_CENTER, out)).scale(scale)));
  finishInstances(hub, true);
  root.add(hub);
  const shown = dials.hands.value, from = new THREE.Vector2(), calm = matchMedia('(prefers-reduced-motion: reduce)');
  const near = (a, b) => a + (((b - a) % TAU) + 1.5 * TAU) % TAU - PI;
  function write() {
    for (let i = 0; i < 2; i++) {
      const {batch, lift} = sets[i], angle = i ? shown.y : shown.x;
      for (let k = 0; k < 4; k++) {
        const f = frames[k];
        // Scale after the turn, so that a narrower face keeps the shape.
        batch.setMatrixAt(k, pose.copy(f.turn).multiply(spin.makeTranslation(0, CLOCK_CENTER, f.out + lift)).scale(f.scale).multiply(spin.makeRotationZ(-angle)));
      }
      finishInstances(batch, true);
    }
  }
  write();
  let anchor = -1, started = 0, sweep = 1, last = -1;
  return function update(seconds) {
    if (dials.clock.value !== anchor) {
      sweep = anchor < 0 || calm.matches ? 1 : 0;
      anchor = dials.clock.value; started = seconds; last = -1; from.copy(shown);
    }
    const ran = seconds - started, now = anchor * 3600 + ran;
    if (sweep >= 1 && floor(now) === last) return;
    last = floor(now);
    const hour = TAU * (now % 43200) / 43200, minute = TAU * (now % 3600) / 3600;
    // The hands glide to a new preset by the shorter way round.
    const k = sweep >= 1 ? 1 : 1 - (1 - min(1, ran / 1.4)) ** 3;
    if (ran >= 1.4) sweep = 1;
    shown.set(k === 1 ? hour : from.x + (near(from.x, hour) - from.x) * k, k === 1 ? minute : from.y + (near(from.y, minute) - from.y) * k);
    write();
  };
}

// Sixteen soft beams rise from the crown at night. They are open cones that
// fade with height and towards their edges, and add no light objects.
export function skyBeams(root) {
  const geometry = new THREE.CylinderGeometry(1, .28, 1, 14, 10, true).translate(0, .5, 0);
  const material = new THREE.ShaderMaterial({
    name: 'Crown sky beams', transparent: true, depthWrite: false, side: THREE.FrontSide,
    // Keep the bloom weight stored in the target alpha.
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    uniforms: {level: dials.skyBeam, time: dials.time},
    vertexShader: `varying float rise, seed; varying vec3 face, look;
      void main() {
        rise = position.y;
        seed = fract(dot(instanceMatrix[3].xyz, vec3(.317, .113, .719)));
        vec4 eye = modelViewMatrix * instanceMatrix * vec4(position, 1.);
        // Sides of a slender cone: only the horizontal part matters.
        face = normalMatrix * normalize(mat3(instanceMatrix) * vec3(position.x, 0., position.z));
        look = -eye.xyz;
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `varying float rise, seed; varying vec3 face, look; uniform float level, time;
      float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
      void main() {
        float core = max(0., dot(normalize(face), normalize(look)));
        float fall = pow(1. - rise, 2.4) * smoothstep(0., .015, rise);
        float drift = .88 + .12 * sin(rise * 19. - time * .32 + seed * 40.);
        vec3 tint = mix(vec3(.50, 1., .74), vec3(.92, 1., .96), step(.5, seed));
        float strength = level * core * core * core * fall * drift;
        // The jitter keeps so faint a gradient free of bands.
        gl_FragColor = vec4(tint * .062 * strength * (.94 + .12 * grain(gl_FragCoord.xy)), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const beams = new THREE.InstancedMesh(geometry, material, 16), pose = new THREE.Matrix4(), turn = new THREE.Quaternion();
  beams.name = 'Royal Clock Tower • sky beams';
  const X = FACES[1].out - MARY / 2, Z = FACES[0].out - MARY / 2;
  for (let i = 0; i < 16; i++) {
    const a = TAU * (i + .5) / 12, corner = i >= 12;
    const p = corner ? v3((i % 2 ? 1 : -1) * X, 500, (i > 13 ? 1 : -1) * Z) : v3(21.5 * sin(a), 500.6, 21.5 * cos(a));
    const lean = v3(p.x, 0, p.z).normalize().multiplyScalar(corner ? .045 : .022).add(v3(0, 1, 0)).normalize();
    turn.setFromUnitVectors(v3(0, 1, 0), lean);
    beams.setMatrixAt(i, pose.compose(p, turn, v3(5.2, corner ? 330 : 410, 5.2)));
  }
  finishInstances(beams, true);
  beams.renderOrder = 14;
  root.add(beams);
  return beams;
}
