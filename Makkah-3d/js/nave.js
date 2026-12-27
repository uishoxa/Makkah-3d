import * as THREE from 'three';
import { dials } from './dials.js';
import { exitMarker, serviceCabinet } from './fittings.js';

// The raised central nave of the King Abdullah hall. Ten 18 m bays run north
// from 180 m to 360 m. The vault stands inside the hollow storey that already
// existed over this axis, so the outside of the mosque does not change.
// Lengths are along the site's north axis (u) and east axis (v), in metres.
export const NAVE = {from: 180, to: 360, line: 18, half: 17.4, bay: 18};
const {sin, cos, PI, abs, hypot} = Math;
const SPRING = 17.3, CROWN = 22, FLAT = 5.4, REACH = 16.9, OCULUS = 4.5;
// Each skylight well starts at a stepped rim one metre below the crown. The
// real stone stops under the storey slab at PANE. Above it the shader traces
// the rest of the shaft up to the glazing at GLASS.
const RIM = 21, PANE = 22.86, GLASS = 26.6, WELL = 4.30;

// Half profile: a level crown for the skylights, then an elliptical haunch.
// Each entry holds the distance across, the height and the arc length.
const haunch = (() => {
  const list = [], n = 14;
  let run = FLAT;
  for (let i = 0; i <= n; i++) {
    const a = PI / 2 * i / n, z = FLAT + (REACH - FLAT) * sin(a), y = SPRING + (CROWN - SPRING) * cos(a);
    if (i) run += hypot(z - list[i - 1].z, y - list[i - 1].y);
    list.push({z, y, run, nz: -sin(a) * .42, ny: -cos(a) - (i === n ? .0001 : 0)});
  }
  for (const p of list) { const l = hypot(p.nz, p.ny); p.nz /= l; p.ny /= l; }
  return list;
})();
const outline = [...haunch.slice().reverse().map(p => ({...p, z: -p.z, run: -p.run, nz: -p.nz})), ...haunch];
const corner = (k, r) => [r * sin(PI / 8 + k * PI / 4), r * cos(PI / 8 + k * PI / 4)];

function geometry(vertices, uv, indices) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

// Lofts one pair of edges along a list of profile points. `edge(p)` returns the
// two ends of the strip there. The winding faces into the room.
function loft(part, mat, points, edge, flip = false) {
  const v = [], uv = [], index = [];
  points.forEach((p, i) => {
    const [a, b, ua, ub] = edge(p);
    v.push(...a, ...b);
    uv.push(ua, p.run / 9 + .5, ub, p.run / 9 + .5);
    if (!i) return;
    const k = 2 * i;
    index.push(...(flip ? [k - 2, k, k - 1, k, k + 1, k - 1] : [k - 2, k - 1, k, k, k - 1, k + 1]));
  });
  part.add(mat, geometry(v, uv, index));
}

function rib(part, mat, x, width, from, to, points = outline) {
  const w = width / 2, at = (p, dx, d) => [x + dx, p.y + p.ny * d, p.z + p.nz * d];
  loft(part, mat, points, p => [at(p, -w, to), at(p, w, to), 0, width / 4]);
  loft(part, mat, points, p => [at(p, -w, from), at(p, -w, to), 0, .1]);
  loft(part, mat, points, p => [at(p, w, to), at(p, w, from), 0, .1]);
}

function skylightMap(canvas) {
  return canvas(512, 512, (ctx, n) => {
    const g = ctx.createRadialGradient(256, 256, 20, 256, 256, 262);
    g.addColorStop(0, '#ffffff'); g.addColorStop(.55, '#fbf4e4'); g.addColorStop(1, '#d9c9a8');
    ctx.fillStyle = g; ctx.fillRect(0, 0, n, n);
    ctx.translate(256, 256);
    ctx.strokeStyle = '#8a6a3c';
    const star = (r, inner, turn, width) => {
      ctx.beginPath();
      for (let k = 0; k < 16; k++) {
        const a = k * PI / 8 + turn, q = k % 2 ? inner : r;
        ctx.lineTo(q * cos(a), q * sin(a));
      }
      ctx.closePath(); ctx.lineWidth = width; ctx.stroke();
    };
    star(236, 150, PI / 8, 5); star(236, 182, 0, 4); star(150, 96, 0, 5); star(96, 58, PI / 8, 4);
    for (let k = 0; k < 16; k++) {
      ctx.beginPath(); ctx.moveTo(58, 0); ctx.lineTo(250, 0); ctx.lineWidth = 2; ctx.stroke();
      ctx.rotate(PI / 8);
    }
  });
}

// Coffered walls and a glazed lid, evaluated on the real walls and
// traced behind the pane. The wall brightens towards the glass, so the well
// reads as a deep shaft from every angle without geometry above the ceiling.
function skylightWell(map) {
  const material = new THREE.MeshStandardMaterial({name: 'Nave skylight', color: 0xffffff, map,
    emissive: 0xffffff, emissiveMap: map, emissiveIntensity: .35, roughness: .6});
  material.customProgramCacheKey = () => 'nave-well';
  material.onBeforeCompile = shader => {
    shader.uniforms.wellTint = dials.beamTint;
    shader.vertexShader = 'varying vec3 vWell, vWellRay;\n' + shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      mat4 wellPose = modelMatrix;
      #ifdef USE_INSTANCING
        wellPose = modelMatrix * instanceMatrix;
      #endif
      vWell = position;
      vWellRay = position - transpose(mat3(wellPose)) * (cameraPosition - wellPose[3].xyz);`);
    shader.fragmentShader = `
      uniform vec3 wellTint;
      varying vec3 vWell, vWellRay;
      const float APOTHEM = ${(WELL * cos(PI / 8)).toFixed(4)}, RIM = ${RIM.toFixed(2)}, GLASS = ${GLASS.toFixed(2)};
      // Nearest face of the octagon: its outward normal in plan.
      vec2 wellFace(vec2 p) {
        float k = floor(atan(p.x, p.y) / .7853982 + .5) * .7853982;
        return vec2(sin(k), cos(k));
      }
      vec3 wellWall(vec3 p, float px) {
        vec2 n = wellFace(p.xz);
        float along = dot(p.xz, vec2(n.y, -n.x)), up = (p.y - RIM) / (GLASS - RIM), tier = up * 4.;
        // One sunk panel per face and tier, with a gilt bead at its edge.
        vec2 d = vec2(1.34 - abs(along), (.5 - abs(fract(tier) - .5)) * (GLASS - RIM) * .25 - .17);
        float inset = min(d.x, d.y), sunk = smoothstep(-px, px, inset);
        float bead = 1. - smoothstep(.030, .030 + px, abs(inset + .012));
        // The upper lip shades the top of each panel, the lower one catches light.
        float lip = sunk * exp(-7. * max(0., (1. - fract(tier)) * (GLASS - RIM) * .25 - .17));
        float light = .15 + .60 * up * up + .20 * up;
        // Low sun reaches further down one side.
        light *= .72 + .48 * smoothstep(-.4, 1., dot(n, vec2(.77, .64)));
        light *= 1. - .30 * sunk - .45 * lip;
        // Corners between faces hold a soft crease.
        light *= .62 + .38 * smoothstep(0., .34, ${(WELL * sin(PI / 8)).toFixed(4)} - abs(along));
        vec3 tint = mix(vec3(1.), wellTint / max(wellTint.r, max(wellTint.g, wellTint.b)), .68);
        vec3 stone = mix(vec3(.95, .88, .76), vec3(.86, .58, .24), bead * .8);
        // Concealed lamps behind the lip warm the foot of the shaft.
        return stone * (light * tint + vec3(1., .72, .40) * .42 * exp(-4.2 * up));
      }
      vec3 wellGlass(vec2 p, float px) {
        float o = dot(p, wellFace(p)), r = length(p), turn = atan(p.x, p.y) / .7853982;
        float corner = r * sin(abs(fract(turn) - .5) * .7853982);
        float bars = min(corner - .055, min(min(abs(o - 1.30), abs(o - 2.62)) - .045, APOTHEM - .16 - o));
        float pane = smoothstep(-px, px, bars);
        vec3 sky = wellTint * (.86 + .14 * smoothstep(3.9, .4, r));
        return mix(vec3(.060, .038, .020), sky, pane);
      }
    ` + shader.fragmentShader.replace('#include <map_fragment>', `
      vec3 ray = normalize(vWellRay);
      float gap = length(vWellRay);
      if (vWell.y < ${(PANE - .02).toFixed(3)}) diffuseColor.rgb = wellWall(vWell, .0016 * gap);
      else {
        float reach = (GLASS - vWell.y) / max(ray.y, 1e-4), wall = 1e4;
        for (int i = 0; i < 8; i++) {
          float a = float(i) * .7853982;
          vec2 n = vec2(sin(a), cos(a));
          float toward = dot(ray.xz, n);
          if (toward > 1e-5) wall = min(wall, max(0., APOTHEM - dot(vWell.xz, n)) / toward);
        }
        float t = min(reach, wall), px = .0016 * (gap + t);
        vec3 hit = vWell + ray * t;
        diffuseColor.rgb = reach < wall ? wellGlass(hit.xz, px) : wellWall(hit, px);
      }`).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = vec3(0.);');
  };
  return material;
}

export function buildNave(api, m, kit) {
  const {Assembly, archPoint, stoneBlock, archivolt, lancet, sitePoint, siteYaw, colliders} = api;
  const {canvas, archBand, ring, rod, turnProfile, lantern, glowCross, flat, frameInlay, visibleFaces,
    collar, airCollar, skirting} = kit;
  const well = skylightWell(skylightMap(canvas));

  // Vault shell: two coffered haunches and a level crown with an octagonal eye.
  const vault = new Assembly('Zone 1 • raised nave vault');
  for (const side of [-1, 1]) {
    loft(vault, m.ceiling, haunch.map(p => ({...p, z: side * p.z, run: side * p.run})),
      p => [[-9, p.y, p.z], [9, p.y, p.z], 0, 2], side < 0);
    // Gilded lengthwise mouldings frame the crown and halve the haunch.
    vault.box(m.trim, 18, .34, .62, 0, CROWN - .15, side * FLAT);
    vault.box(m.brass, 18, .07, .70, 0, CROWN - .34, side * FLAT);
    const mid = haunch[8];
    vault.box(m.trim, 18, .30, .46, 0, mid.y - .06, side * (mid.z - .05));
    vault.box(m.brass, 18, .06, .54, 0, mid.y - .22, side * (mid.z - .09));
    const lower = haunch.map(p => ({...p, z: side * p.z, run: side * p.run, nz: side * p.nz}));
    if (side < 0) lower.reverse();
    rib(vault, m.trim, 0, .56, 0, .24, lower);
    rib(vault, m.brass, 0, .12, .2, .29, lower);
  }
  {
    const outer = [[-9, -FLAT], [9, -FLAT], [9, FLAT], [-9, FLAT]].map(p => new THREE.Vector2(...p));
    const eye = Array.from({length: 8}, (_, k) => new THREE.Vector2(...corner(k, OCULUS)));
    const points = [...outer, ...eye], v = [], uv = [];
    for (const p of points) { v.push(p.x, CROWN, p.y); uv.push((p.x + 9) / 9, p.y / 9 + .5); }
    vault.add(m.ceiling, geometry(v, uv, THREE.ShapeUtils.triangulateShape(outer, [eye]).flat()));
  }

  const ribs = new Assembly('Zone 1 • nave vault ribs');
  rib(ribs, m.trim, 0, 2.1, 0, .46);
  rib(ribs, m.relief, 0, .96, .44, .485);
  for (const x of [-.62, .62]) rib(ribs, m.brass, x, .12, .44, .52);

  // Octagonal skylight. A stepped rim hangs a metre below the crown, a bronze
  // spider crosses the well and carries the fittings, and steel tracks run
  // beside the opening for the two sliding leaves.
  const eyes = new Assembly('Zone 1 • nave octagonal skylights');
  ring(eyes, m.trim, 5.05, WELL + .02, CROWN - .46, .46, 8);
  ring(eyes, m.brass, 5.09, WELL + .02, CROWN - .53, .07, 8);
  ring(eyes, m.trim, 4.80, WELL + .02, RIM + .08, .42, 8);
  ring(eyes, m.brass, 4.84, WELL - .06, RIM, .08, 8);
  ring(eyes, m.glow, WELL + .01, WELL - .035, RIM + .14, .045, 8);
  for (const y of [RIM + .62, RIM + 1.44]) ring(eyes, m.track, WELL + .01, WELL - .075, y, .055, 8);
  eyes.add(m.rimShade, new THREE.PlaneGeometry(12.4, 12.4).rotateX(PI / 2), 0, CROWN - .014, 0);
  for (let k = 0; k < 8; k++) {
    const [ax, az] = corner(k, WELL), [bx, bz] = corner(k + 1, WELL);
    eyes.add(well, geometry([ax, RIM, az, bx, RIM, bz, bx, PANE, bz, ax, PANE, az],
      [0, 0, .9, 0, .9, .3, 0, .3], [0, 2, 1, 0, 3, 2]));
    eyes.add(well, geometry([0, PANE, 0, ax, PANE, az, bx, PANE, bz],
      [.5, .5, .5 + ax / 9, .5 + az / 9, .5 + bx / 9, .5 + bz / 9], [0, 2, 1]));
    // Transom mullions: deep bars with a thin brass bead on the lower edge.
    const a = PI / 8 + k * PI / 4;
    eyes.box(m.bronze, .085, .20, WELL - .28, sin(a) * (WELL + .22) / 2, PANE - .14, cos(a) * (WELL + .22) / 2, a);
    eyes.box(m.brass, .035, .022, WELL - .28, sin(a) * (WELL + .22) / 2, PANE - .25, cos(a) * (WELL + .22) / 2, a);
  }
  for (const r of [1.55, 3.30]) ring(eyes, m.bronze, r + .05, r - .05, PANE - .22, .17, 8);
  eyes.drum(m.bronze, .46, .46, PANE - .30, PANE - .01, 16);
  eyes.drum(m.brass, .30, .50, PANE - .40, PANE - .30, 16);
  for (const s of [-1, 1]) {
    // Rail head, web and foot, on brackets every 4.5 m, with two roller carriages.
    const z = s * 4.90;
    eyes.box(m.track, 18, .035, .125, 0, CROWN - .030, z);
    eyes.box(m.track, 18, .085, .028, 0, CROWN - .085, z);
    eyes.box(m.track, 18, .040, .075, 0, CROWN - .145, z);
    for (let x = -6.75; x < 9; x += 4.5) eyes.box(m.bronze, .16, .20, .17, x, CROWN - .10, z);
    for (const x of [-3.3, 3.3]) {
      eyes.box(m.bronze, .74, .13, .10, x, CROWN - .235, z - s * .07);
      for (const dx of [-.24, .24]) eyes.add(m.track, new THREE.CylinderGeometry(.062, .062, .05, 12).rotateX(PI / 2), x + dx, CROWN - .225, z);
    }
  }

  // Paired shafts on one plinth, a shared lit capital and a carved upper pier.
  const piers = new Assembly('Zone 1 • monumental nave piers and luminous capitals');
  piers.box(m.granite, 4.7, .26, 3.2, 0, .13, 0);
  piers.box(m.granite, 4.5, .76, 3, 0, .62, 0);
  piers.box(m.trim, 4.58, .16, 3.08, 0, 1.07, 0);
  piers.box(m.brass, 4.6, .05, 3.1, 0, .97, 0);
  // A bevelled marble skirting laps the granite where it meets the floor.
  skirting(piers, m.trim, 4.98, 3.48, .07, .17, .13);
  piers.box(m.stone, 1.3, 7.1, 1.24, 0, 4.7, 0);
  for (const s of [-1, 1]) {
    const x = s * 1.24;
    turnProfile(piers, m.stone, [[1.02, 1.14], [1.03, 1.30], [.95, 1.42], [.92, 1.62], [.914, 2.10], [.82, 2.11],
      [.82, 3.07], [.908, 3.08], [.875, 7.5],
      [.96, 7.66], [.96, 7.86], [1.06, 8], [1.12, 8.24]], 24, x);
    for (const [r, y] of [[1.04, 1.36], [.93, 1.70], [.892, 7.36], [.975, 7.72]]) piers.drum(m.brass, r, r, y, y + .06, 24, x);
    airCollar(piers, m, .911, 2.15, 3.03, 8, 32, x);
    for (const y of [3.62, 5.3]) piers.drum(m.band, .919 - (y - 1.6) * .0077, .919 - (y - 1.6) * .0077, y, y + .012, 24, x);
  }
  piers.box(m.trim, 4.5, .22, 2.6, 0, 8.32, 0);
  piers.box(m.trim, 4.74, .20, 2.84, 0, 8.52, 0);
  piers.box(m.glow, 4.24, 1.16, 2.34, 0, 9.20, 0);
  piers.box(m.brass, 4.5, .12, 2.6, 0, 8.68, 0);
  piers.box(m.brass, 4.5, .12, 2.6, 0, 9.76, 0);
  piers.box(m.trim, 4.84, .24, 2.94, 0, 9.94, 0);
  piers.box(m.stone, 4.2, 6.7, 2.44, 0, 13.4, 0);
  piers.box(m.trim, 4.5, .20, 2.74, 0, 16.5, 0);
  piers.box(m.trim, 4.74, .54, 2.98, 0, 16.86, 0);
  for (const [yaw, w, d] of [[0, 4.24, 1.17], [PI, 4.24, 1.17], [PI / 2, 2.34, 2.12], [-PI / 2, 2.34, 2.12]]) {
    const at = (x, z) => [x * cos(yaw) + z * sin(yaw), z * cos(yaw) - x * sin(yaw)];
    const put = (mat, bw, h, x, y, z, period = 0) => { const [px, pz] = at(x, z); piers.panel(mat, bw, h, px, y, pz, period, yaw); };
    put(m.screen, w - .1, 1.02, 0, 9.22, d + .05, 1.3);
    const n = Math.round(w / .6);
    for (let i = 0; i <= n; i++) { const [px, pz] = at((i / n - .5) * w, d + .03); piers.box(m.brass, .07, 1.08, .09, px, 9.22, pz, yaw); }
    if (w > 3) {
      // Framed scrollwork above and between the shafts, on both long faces.
      for (const x of [-1.14, 1.14]) put(m.relief, .92, 5.3, x, 13.3, 1.235);
      put(m.roundel, 1.16, 1.16, 0, 14.6, 1.24);
      put(m.relief, .74, 3.1, 0, 12.1, 1.235);
      // Tall pierced air grilles stand between the shafts, as in the halls.
      put(m.pierced, .42, 5.6, 0, 4.72, .640, .42);
      for (const e of [-1, 1]) {
        const [px, pz] = at(e * .235, .640); piers.box(m.brass, .05, 5.72, .06, px, 4.72, pz, yaw);
        const [qx, qz] = at(0, .640); piers.box(m.brass, .52, .05, .06, qx, 4.72 + e * 2.84, qz, yaw);
      }
      for (const x of [-1.72, -.56, .56, 1.72]) { const [px, pz] = at(x, 1.235); piers.box(m.brass, .05, 5.7, .05, px, 13.3, pz, yaw); }
      put(m.halo, 6.4, 4.4, 0, 9.2, d + .25);
    } else {
      // The outer shafts carry a slimmer grille on a bronze backing.
      const [px, pz] = at(0, 2.125); piers.box(m.bronze, .46, 3.52, .10, px, 5.42, pz, yaw);
      put(m.pierced, .36, 3.40, 0, 5.42, 2.178, .36);
      for (const e of [-1, 1]) {
        const [qx, qz] = at(e * .205, 2.176); piers.box(m.brass, .035, 3.52, .035, qx, 5.42, qz, yaw);
        const [cx, cz] = at(0, 2.176); piers.box(m.brass, .445, .035, .035, cx, 5.42 + e * 1.742, cz, yaw);
      }
    }
  }
  const mats = new Assembly('Zone 1 • nave pier floor inlays');
  frameInlay(mats, m, 5.5, 3.9, .16, .008);
  mats.add(m.pierShade, new THREE.PlaneGeometry(6.98, 5.48).rotateX(-PI / 2), 0, .026, 0);

  // Open galleries on both sides of the nave, one bay at a time. Local z
  // runs from the nave edge out over the side aisle.
  const gallery = new Assembly('Zone 1 • nave mezzanine galleries with recessed downlights');
  const deck = 7.42;
  gallery.box(m.trim, 13.2, .46, 2.5, 0, deck - .23, .45);
  gallery.box(m.trim, 18, .46, 2.7, 0, deck - .23, 2.95);
  for (const [w, z] of [[13.2, -.72], [18, 4.22]]) {
    gallery.box(m.stone, w, .78, .26, 0, deck - .39, z);
    gallery.box(m.trim, w, .12, .42, 0, deck + .02, z);
    gallery.box(m.brass, w, .05, .32, 0, deck - .78, z);
  }
  gallery.panel(m.frieze, 13.2, .56, 0, deck - .37, -.865, 0, PI);
  gallery.panel(m.frieze, 18, .56, 0, deck - .37, 4.365);
  const soffit = new THREE.PlaneGeometry(17.9, 2.3).rotateX(PI / 2);
  for (let i = 0; i < 4; i++) soffit.attributes.uv.setX(i, soffit.attributes.uv.getX(i) * 8);
  gallery.add(m.ribs, soffit, 0, deck - .47, 2.95);
  for (let x = -7.5; x <= 7.5; x += 3) {
    gallery.drum(m.brass, .25, .25, deck - .52, deck - .465, 16, x, 2.95);
    gallery.drum(m.glow, .17, .17, deck - .535, deck - .47, 16, x, 2.95);
  }
  // Stepped corbels carry the back edge off the piers.
  for (const x of [-8.1, 8.1]) for (const [h, reach, y] of [[.36, 2.7, deck - .64], [.36, 1.9, deck - 1], [.34, 1.1, deck - 1.34]])
    gallery.box(m.trim, 1.2, h, reach, x, y, 1.5 + reach / 2);
  function railing(part, width, bays, y, z, both = true) {
    const pitch = width / bays;
    part.box(m.trim, width, .14, .22, 0, y + .10, z);
    part.box(m.trim, width, .13, .34, 0, y + 1.08, z);
    part.box(m.brass, width, .05, .20, 0, y + 1.17, z);
    part.box(m.brass, width, .035, .27, 0, y + .99, z);
    for (let i = 0; i <= bays; i++) part.box(m.trim, .17, 1.02, .19, (i - bays / 2) * pitch, y + .56, z);
    for (let i = 0; i < bays; i++) {
      const x = (i + .5 - bays / 2) * pitch;
      part.panel(m.screen, pitch - .17, .82, x, y + .58, z, 1.15);
      if (both) part.panel(m.screen, pitch - .17, .82, x, y + .58, z, 1.15, PI);
    }
  }
  railing(gallery, 13.2, 7, deck, -.70);
  railing(gallery, 18, 9, deck, 4.20);

  const cornice = new Assembly('Zone 1 • nave cornice and wall lamps');
  cornice.box(m.trim, 1, .34, 1.36, 0, 17.02, 0);
  cornice.box(m.trim, 1, .22, 1.66, 0, 17.26, 0);
  cornice.box(m.brass, 1, .06, 1.72, 0, 17.13, 0);
  cornice.box(m.glow, 1, .05, .12, 0, 17.40, 0);

  // The great arch closing each end of the vault, with a lit lunette above.
  const screen = new Assembly('Zone 1 • nave focal arches');
  const r = 14.7, spring = 8.2, rise = 8.1, top = 17.3;
  for (let i = 0; i < 32; i++) {
    const a = archPoint(i / 16 - 1, r, spring, rise), b = archPoint((i + 1) / 16 - 1, r, spring, rise);
    screen.add(m.stone, visibleFaces(stoneBlock([a, b, [b[0], top], [a[0], top]], -.55, .55), [0, 1, 2]));
  }
  for (const s of [-1, 1]) {
    screen.box(m.stone, 2, top, 1.1, s * (r + 1), top / 2, 0);
    screen.box(m.granite, 2.1, .95, 1.4, s * (r + 1), .475, 0);
    screen.box(m.trim, 2.1, .16, 1.46, s * (r + 1), 1.03, 0);
    screen.box(m.brass, 2.1, .05, 1.48, s * (r + 1), .93, 0);
    screen.box(m.trim, 2.1, .42, 1.5, s * (r + 1), spring - .22, 0);
  }
  const front = z => {
    archivolt(screen, m, r, spring, rise, .82, z > 0 ? .5 : -.72, z > 0 ? .72 : -.5, true);
  };
  front(1); front(-1);
  const relief = new Assembly('Arch relief');
  archBand(relief, m.brass, t => archPoint(t, r + .82, spring, rise + .82), t => archPoint(t, r + .92, spring, rise + .92), .735, 0, 32);
  for (const [mat, parts] of relief.parts) for (const g of parts) for (const yaw of [0, PI]) screen.add(mat, g.clone(), 0, 0, 0, yaw);
  {
    const shape = new THREE.Shape(outline.map(p => new THREE.Vector2(p.z, p.y + .02)));
    const g = new THREE.ShapeGeometry(shape), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 4, uv.getY(i) / 4);
    screen.add(m.stone, g, 0, 0, .50);
  }
  for (const s of [-1, 1]) screen.panel(m.frieze, 15.8, .66, s * 7.9, 17.72, .62);
  for (const y of [17.32, 18.12]) screen.box(m.trim, 31.6, .13, .34, 0, y, .60);
  screen.panel(m.roundel, 2.9, 2.9, 0, 19.98, .62);
  for (const [x, w, y, h] of [[3.5, 1.05, 19.9, 1.15], [6.5, 1.05, 19.5, 1.1], [9.4, .95, 19.05, 1]]) for (const s of [-1, 1]) {
    lancet(m.backlight, s * x, 18.3, y, w, h, .52, screen);
    lancet(m.screen, s * x, 18.3, y, w, h, .60, screen, 1.5);
    archBand(screen, m.ablaq, t => { const p = archPoint(t, w, y, h); return [p[0] + s * x, p[1]]; },
      t => { const p = archPoint(t, w + .2, y, h + .2); return [p[0] + s * x, p[1]]; }, .64, 0, 12);
    for (const e of [-1, 1]) screen.box(m.trim, .16, y - 18.2, .14, s * x + e * (w + .08), (y + 18.2) / 2, .60);
  }

  // Cabinets sit flush in the arch jambs, on the side facing the nave.
  for (const s of [-1, 1]) serviceCabinet(screen, m, .86, 1.14, s * (r + 1), 1.74, .56);
  // The far arch leads out through Al-Fath gate, so it carries the markers.
  const markers = new Assembly('Zone 1 • exit markers');
  for (const s of [-1, 1]) exitMarker(markers, m, 1.24, s * (r + 1), 3.42, .585);

  // Three tiers of lit rings, about 12 m across. The largest globes stand on
  // the widest ring. Its rods run unbroken to the spider in the well, and the
  // stem carries the two inner tiers up to the boss.
  const heroes = new Assembly('Zone 1 • hero nave chandeliers');
  const hang = PANE - .22;
  heroes.drum(m.brass, .095, .095, 14.9, PANE - .36, 12);
  heroes.drum(m.brass, .15, .27, PANE - .62, PANE - .38, 16);
  turnProfile(heroes, m.brass, [[0, 13.9], [.34, 14.1], [.52, 14.6], [.34, 15.1], [.18, 15.6], [.30, 15.9], [.12, 16.3]], 20);
  for (const [y, size] of [[17.7, .30], [19.7, .22]]) {
    heroes.add(m.brass, new THREE.SphereGeometry(size, 18, 12), 0, y, 0);
    ring(heroes, m.bronze, size + .035, size - .06, y - .028, .056, 24);
  }
  for (const [tier, [r, y, n, globe]] of [[5.9, 11.7, 24, .285], [4.15, 10.2, 16, .235], [2.45, 8.9, 8, .19]].entries()) {
    const inner = r - .46, repeats = Math.round(2 * PI * r / 1.02);
    // Lit pierced bands between slim cast flanges, inside and out.
    collar(heroes, m.filigree, r, y + .06, y + .56, repeats, 72);
    collar(heroes, m.filigree, inner, y + .06, y + .56, repeats, 72, 0, 0, true);
    ring(heroes, m.brass, r + .075, inner - .075, y, .062, 72);
    ring(heroes, m.brass, r + .075, inner - .075, y + .56, .062, 72);
    ring(heroes, m.bronze, r + .035, inner - .035, y + .622, .030, 72);
    ring(heroes, m.glow, r - .13, inner + .13, y - .022, .030, 72);
    for (const at of [r - .05, inner + .05]) ring(heroes, m.brass, at + .022, at - .022, y - .045, .048, 72);
    for (let i = 0; i < 8; i++) {
      const a = PI / 8 + i * PI / 4, [top, high] = [[3.30, hang], [.30, 17.7], [.44, 14.6]][tier], from = r - .23;
      rod(heroes, m.brass, [from * sin(a), y + .60, from * cos(a)], [top * sin(a), high, top * cos(a)], .030, 8);
      heroes.drum(m.brass, .085, .050, y + .64, y + .80, 10, from * sin(a), from * cos(a));
      if (!tier) heroes.drum(m.brass, .055, .095, hang - .10, hang + .04, 10, top * sin(a), top * cos(a));
    }
    for (let i = 0; i < n; i++) {
      const a = (i + .5) * 2 * PI / n + (n === 8 ? PI / 8 : 0), x = (r - .23) * sin(a), z = (r - .23) * cos(a), base = y + .652;
      // Gallery cup, blown globe and a small crown with its finial.
      heroes.drum(m.brass, globe * .34, globe * .72, base, base + globe * .52, 12, x, z);
      heroes.add(m.globe, new THREE.SphereGeometry(globe, 16, 12), x, base + globe * 1.36, z);
      heroes.drum(m.brass, globe * .44, globe * .16, base + globe * 2.24, base + globe * 2.52, 12, x, z);
      heroes.drum(m.brass, globe * .10, globe * .02, base + globe * 2.52, base + globe * 2.95, 8, x, z);
    }
  }
  lantern(heroes, m, 0, 7.9, 0, 1.5, true);
  heroes.drum(m.brass, .06, .06, 8.9, 14, 10);
  glowCross(heroes, m, 11.2, 9.5);

  // Warm light returned to the vault. The decal follows the coffers 0.42 m
  // clear of them, fades to nothing at the ribs and leaves the well open.
  const lift = new Assembly('Zone 1 • hero vault glow');
  const far = haunch[haunch.length - 1].run, span = 9.4;
  for (const side of [-1, 1]) {
    const v = [], uv = [], index = [];
    haunch.forEach((p, i) => {
      for (const x of [-span, span]) {
        v.push(x, p.y + p.ny * .42, side * (p.z + p.nz * .42));
        uv.push(x < 0 ? 0 : 1, .5 + side * .5 * p.run / far);
      }
      if (i) { const k = 2 * i; index.push(...(side > 0 ? [k - 2, k - 1, k, k, k - 1, k + 1] : [k - 2, k, k - 1, k, k + 1, k - 1])); }
    });
    lift.add(m.ceilingBounce, geometry(v, uv, index));
  }
  {
    const outer = [[-span, -FLAT], [span, -FLAT], [span, FLAT], [-span, FLAT]].map(p => new THREE.Vector2(...p));
    const eye = Array.from({length: 8}, (_, k) => new THREE.Vector2(...corner(k, 5.06)));
    const points = [...outer, ...eye], v = [], uv = [];
    for (const p of points) { v.push(p.x, CROWN - .42, p.y); uv.push(p.x / span / 2 + .5, .5 + .5 * p.y / far); }
    lift.add(m.ceilingBounce, geometry(v, uv, THREE.ShapeUtils.triangulateShape(outer, [eye]).flat()));
  }

  // Placement. `line` holds the column line of the nave at v = ±18 m.
  const along = siteYaw, across = siteYaw + PI / 2;
  const lamps = [], wells = [];
  for (let u = NAVE.from + 9; u < NAVE.to; u += NAVE.bay) {
    vault.place(sitePoint(u, 0), along);
    eyes.place(sitePoint(u, 0), along);
    wells.push(sitePoint(u, 0));
    if ((u - NAVE.from - 9) % 36 === 0) { heroes.place(sitePoint(u, 0), along); lift.place(sitePoint(u, 0), along); lamps.push(u); }
    for (const s of [-1, 1]) {
      const p = sitePoint(u, s * NAVE.line);
      gallery.place(p, s > 0 ? along : along + PI);
      colliders.add(sitePoint(u, s * 19.7), along, 18, 5.2, deck - 1.5, deck + 1.2);
    }
  }
  for (let u = NAVE.from + NAVE.bay; u < NAVE.to; u += NAVE.bay) ribs.place(sitePoint(u, 0), along);
  for (const s of [-1, 1]) cornice.place(sitePoint((NAVE.from + NAVE.to) / 2, s * 17.3), along, NAVE.to - NAVE.from);
  screen.place(sitePoint(NAVE.from, 0), across);
  screen.place(sitePoint(NAVE.to, 0), across + PI);
  markers.place(sitePoint(NAVE.to, 0), across + PI);
  for (const u of [NAVE.from, NAVE.to]) for (const s of [-1, 1]) colliders.add(sitePoint(u, s * 15.7), across, 2.1, 1.5, 0, 17.2);

  return {piers, mats, heroes, lamps, wells, rim: RIM, railing,
    parts: [vault, ribs, eyes, piers, mats, gallery, cornice, screen, markers, heroes, lift],
    // Column lines of the raised bays, both ends included.
    at: (u, v) => u > NAVE.from - 1 && u < NAVE.to + 1 && abs(abs(v) - NAVE.line) < 1};
}
