import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { dials } from './dials.js';
import { finishInstances } from './instances.js';

// Rock doves of the Haram. Every pose is evaluated in the vertex shader from
// one clock, so the flock costs a single draw and no work on the CPU.
const { PI, sin, cos } = Math;
const TAU = PI * 2;

// The floodlight masts begin 46.7 m from the Kaaba at 24.5 m and the minarets
// 134 m out. The Kiswah ends at 13.1 m. `reach` includes every drift term.
// [birds, lowest, highest, inner radius, outer radius, bunches]
const COURT = [[40, 19.5, 23.5, 15, 21, 2], [62, 25, 31, 21, 31, 3], [70, 33, 40.5, 29, 40, 3]];
// A smaller party turns over the forecourt, where the gate hides the court.
// It stays inside the view from King Abdulaziz Gate's quick-travel stop.
const FORECOURT = [[30, 16.5, 23.5, 9, 14, 2]];

function dove() {
  const grey = new THREE.Color(0x8d96a3), pale = new THREE.Color(0xb4bbc4), dark = new THREE.Color(0x3d424a),
    neck = new THREE.Color(0x56696a), beak = new THREE.Color(0x4a423e);
  // Local axes: x to the right, y up, z forwards. `wing` is metres from the
  // shoulder with the sign of the side, and zero on the body.
  const part = (geometry, paint, wing) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry, p = g.attributes.position, n = p.count;
    const colors = new Float32Array(n * 3), span = new Float32Array(n), v = new THREE.Vector3();
    g.computeVertexNormals();
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(p, i);
      const c = paint(v);
      colors.set([c.r, c.g, c.b], i * 3);
      span[i] = wing ? wing(v) : 0;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', p);
    out.setAttribute('normal', g.attributes.normal);
    out.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    out.setAttribute('wing', new THREE.BufferAttribute(span, 1));
    return out;
  };
  const parts = [
    part(new THREE.SphereGeometry(1, 8, 6).scale(.052, .050, .135), v => v.z > .07 ? neck : v.y < -.01 ? pale : grey),
    part(new THREE.SphereGeometry(1, 7, 5).scale(.028, .030, .036).translate(0, .024, .150), () => grey),
    part(new THREE.ConeGeometry(.009, .030, 4).rotateX(PI / 2).translate(0, .018, .194), () => beak)
  ];
  const sheet = (rows, at) => {
    // rows of [x, chord points], stitched into double-sided triangles.
    const points = [];
    for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k + 1 < rows[i].length; k++) {
      const a = rows[i][k], b = rows[i + 1][k], c = rows[i + 1][k + 1], d = rows[i][k + 1];
      points.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    return part(g, at.paint, at.wing);
  };
  // Tail fan with the dark band near its end.
  parts.push(sheet([-1, -.5, 0, .5, 1].map(s => [[s * .022, 0, -.105], [s * .042, -.003, -.165], [s * .058, -.006 - .004 * s * s, -.205], [s * .066, -.008, -.232 + .012 * s * s]]),
    {paint: v => v.z < -.19 ? dark : grey}));
  // Broad at the wrist and swept to a point: 0.66 m from tip to tip, and the
  // instances draw it about one and a half times larger to read at 40 m.
  const outline = [[.040, .064, -.082], [.095, .078, -.088], [.150, .084, -.078], [.205, .068, -.068], [.260, .034, -.064], [.305, -.012, -.058], [.330, -.050, -.056]];
  for (const side of [-1, 1]) {
    const rows = outline.map(([x, front, back]) => [0, .22, .45, .62, .78, 1].map(t => [side * x, .018 + .010 * sin(PI * t), front + (back - front) * t]));
    if (side < 0) rows.reverse();
    parts.push(sheet(rows, {
      // Two black bars cross the inner wing, and the primaries darken.
      paint: v => {
        const x = Math.abs(v.x);
        if (x > .29) return dark;
        if (x < .17 && (Math.abs(v.z + .030) < .012 || Math.abs(v.z + .062) < .009)) return dark;
        return x > .22 ? grey : pale;
      },
      wing: v => side * Math.max(1e-4, Math.abs(v.x) - .040)
    }));
  }
  return mergeGeometries(parts);
}

const flight = /* glsl */`
  attribute float wing;
  attribute vec4 orbit;   // radius, height, angle, radians per second
  attribute vec4 gait;    // wingbeats per second, phase, size, whiteness
  attribute vec3 hub;     // centre x and z, seed
  uniform float flightTime;
  vec3 dovePoint, doveNormal;
  void fly(vec3 p, vec3 n) {
    float t = flightTime, s = hub.z * 6.2832;
    // Speed drifts slowly, so birds gain on each other and fall back.
    float angle = orbit.z - orbit.w * t + .17 * sin(t * .113 + s) + .045 * sin(t * .39 + s * 2.7);
    float radius = orbit.x * (1. + .055 * sin(t * .21 + s * 1.9));
    float height = orbit.y + .85 * sin(t * .33 + s * 1.3) + .22 * sin(t * 1.07 + s * 3.1);
    vec3 outward = vec3(cos(angle), 0., sin(angle));
    // Counter-clockwise seen from above, the direction of the tawaf.
    vec3 ahead = vec3(outward.z, 0., -outward.x);
    float speed = orbit.w * radius;
    // A level turn needs tan(bank) = v^2 / (g r).
    float bank = atan(speed * speed, 9.81 * radius) * (1. + .16 * sin(t * .61 + s * 2.2));
    ahead = normalize(ahead + vec3(0., .05 * cos(t * .33 + s * 1.3), 0.));
    vec3 right = outward * cos(bank) + vec3(0., sin(bank), 0.);
    vec3 up = cross(right, ahead);
    // Bursts of beating with short glides on a raised wing between them.
    float beat = smoothstep(-.62, -.30, sin(t * .47 + s * 4.3));
    float phase = 6.2832 * gait.x * t + gait.y;
    float span = abs(wing), side = sign(wing);
    float inner = mix(.17, .10 + .78 * sin(phase), beat);
    float outer = mix(.06, .10 + .98 * sin(phase - .75), beat);
    if (span > 0.) {
      float a = min(span, .125), b = span - a;
      p.y += a * sin(inner) + b * sin(outer);
      p.x = side * (.040 + a * cos(inner) + b * cos(outer));
      // The hand folds back on the upstroke.
      p.z -= .22 * b * beat * (.5 + .5 * cos(phase));
      float lean = span > .125 ? outer : inner;
      n = normalize(vec3(-side * sin(lean), cos(lean), 0.)) * sign(n.y + 1e-5);
    }
    p.y -= .014 * beat * sin(phase);
    dovePoint = vec3(hub.x, height, hub.y) + outward * radius + (right * p.x + up * p.y + ahead * p.z) * gait.z;
    doveNormal = normalize(right * n.x + up * n.y + ahead * n.z);
  }
`;

export function buildLife(scene, gates) {
  let seed = 41957;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const south = gates.find(gate => gate.name === 'King Abdulaziz');
  const away = south.center.clone().normalize().multiplyScalar(south.center.length() + 21);
  const flocks = [[COURT, 0, 0, 0], [FORECOURT, away.x, away.y, 2.88]];
  const count = flocks.reduce((n, [tiers]) => n + tiers.reduce((k, tier) => k + tier[0], 0), 0);
  const orbit = new Float32Array(count * 4), gait = new Float32Array(count * 4), hub = new Float32Array(count * 3);
  const geometry = dove();
  const material = new THREE.MeshLambertMaterial({name: 'Haram dove', vertexColors: true, side: THREE.DoubleSide});
  material.onBeforeCompile = shader => {
    shader.uniforms.flightTime = dials.time;
    shader.uniforms.flockGlow = dials.flock;
    shader.vertexShader = flight + shader.vertexShader
      .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb = mix(vColor.rgb, vec3(.80, .79, .76) * (.72 + .5 * vColor.g), gait.w);')
      .replace('#include <beginnormal_vertex>', 'fly(position, normal);\nvec3 objectNormal = doveNormal;')
      // Each matrix only holds the bird's rest position, for the bounds.
      .replace('#include <begin_vertex>', 'vec3 transformed = dovePoint - instanceMatrix[3].xyz;');
    shader.fragmentShader = 'uniform vec3 flockGlow;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
      // White paving and floodlit arches light the birds from below.
      float under = .5 - .5 * dot(normal, viewMatrix[1].xyz);
      outgoingLight += diffuseColor.rgb * flockGlow * (.12 + .88 * under);
      #include <opaque_fragment>`);
  };
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.name = 'Haram doves';
  const pose = new THREE.Matrix4();
  let i = 0;
  for (const [tiers, x, z, floor] of flocks) for (const [birds, low, high, near, far, bunches] of tiers) {
    const lead = TAU * random(), speed = 9.4 + 1.6 * random();
    for (let k = 0; k < birds; k++, i++) {
      // Loose bunches trail round the ring, with a few stragglers between.
      const straggler = random() < .18, spread = straggler ? PI * (random() - .5) * 2 : (random() + random() + random() - 1.5) * .72;
      const angle = lead + TAU * (k % bunches) / bunches + spread;
      const radius = near + (far - near) * random(), height = floor + low + (high - low) * random();
      // Same turning rate within a tier keeps the bunch together.
      const rate = speed / ((near + far) / 2);
      orbit.set([radius, height, angle, rate], i * 4);
      const white = random();
      gait.set([5.6 + 1.7 * random(), TAU * random(), 1.42 + .20 * random(), white < .34 ? .82 + .18 * random() : white < .5 ? .35 : .04 * random()], i * 4);
      hub.set([x, z, random()], i * 3);
      mesh.setMatrixAt(i, pose.makeTranslation(x + radius * cos(angle), height, z + radius * sin(angle)));
    }
  }
  geometry.setAttribute('orbit', new THREE.InstancedBufferAttribute(orbit, 4));
  geometry.setAttribute('gait', new THREE.InstancedBufferAttribute(gait, 4));
  geometry.setAttribute('hub', new THREE.InstancedBufferAttribute(hub, 3));
  finishInstances(mesh, true);
  scene.add(mesh);
  return mesh;
}
