import * as THREE from 'three';

// The raised central nave of the King Abdullah hall. Ten 18 m bays run north
// from 180 m to 360 m. The vault stands inside the hollow storey that already
// existed over this axis, so the outside of the mosque does not change.
// Lengths are along the site's north axis (u) and east axis (v), in metres.
export const NAVE = {from: 180, to: 360, line: 18, half: 17.4, bay: 18};
const {sin, cos, PI, abs, hypot} = Math;
const SPRING = 17.3, CROWN = 22, FLAT = 5.4, REACH = 16.9, OCULUS = 4.5;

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

export function buildNave(api, m, kit) {
  const {Assembly, archPoint, stoneBlock, archivolt, lancet, sitePoint, siteYaw, colliders} = api;
  const {canvas, archBand, ring, rod, turnProfile, lantern, glowCross, flat, frameInlay, visibleFaces} = kit;
  const map = skylightMap(canvas);
  const daylight = new THREE.MeshStandardMaterial({name: 'Nave skylight', color: 0xffffff, map,
    emissive: 0xffffff, emissiveMap: map, emissiveIntensity: .35, roughness: .6});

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

  // Octagonal skylight: a stepped drum, a pitched lay-light and brass glazing bars.
  const eyes = new Assembly('Zone 1 • nave octagonal skylights');
  ring(eyes, m.trim, 5.05, OCULUS - .06, CROWN - .30, .34, 8);
  ring(eyes, m.brass, 5.16, OCULUS - .12, CROWN - .37, .08, 8);
  ring(eyes, m.brass, OCULUS + .02, OCULUS - .20, CROWN + .34, .08, 8);
  for (let k = 0; k < 8; k++) {
    const [ax, az] = corner(k, OCULUS), [bx, bz] = corner(k + 1, OCULUS);
    eyes.add(m.trim, geometry([ax, CROWN - .1, az, bx, CROWN - .1, bz, bx, CROWN + .5, bz, ax, CROWN + .5, az],
      [0, 0, .9, 0, .9, .15, 0, .15], [0, 2, 1, 0, 3, 2]));
    eyes.add(daylight, geometry([0, CROWN + 1, 0, ax, CROWN + .42, az, bx, CROWN + .42, bz],
      [.5, .5, .5 + ax / 9, .5 + az / 9, .5 + bx / 9, .5 + bz / 9], [0, 2, 1]));
    rod(eyes, m.brass, [ax, CROWN + .37, az], [0, CROWN + .95, 0], .07);
    const [cx, cz] = corner(k, 2.3), [dx, dz] = corner(k + 1, 2.3);
    rod(eyes, m.brass, [cx, CROWN + .66, cz], [dx, CROWN + .66, dz], .06);
  }
  eyes.drum(m.brass, .30, .46, CROWN + .72, CROWN + .95, 8);

  // Paired shafts on one plinth, a shared lit capital and a carved upper pier.
  const piers = new Assembly('Zone 1 • monumental nave piers and luminous capitals');
  piers.box(m.granite, 4.7, .26, 3.2, 0, .13, 0);
  piers.box(m.granite, 4.5, .76, 3, 0, .62, 0);
  piers.box(m.trim, 4.58, .16, 3.08, 0, 1.07, 0);
  piers.box(m.brass, 4.6, .05, 3.1, 0, .97, 0);
  piers.box(m.stone, 1.3, 7.1, 1.24, 0, 4.7, 0);
  for (const s of [-1, 1]) {
    const x = s * 1.24;
    turnProfile(piers, m.stone, [[1.02, 1.14], [1.03, 1.30], [.95, 1.42], [.92, 1.62], [.875, 7.5],
      [.96, 7.66], [.96, 7.86], [1.06, 8], [1.12, 8.24]], 24, x);
    for (const [r, y] of [[1.04, 1.36], [.93, 1.70], [.892, 7.36], [.975, 7.72]]) piers.drum(m.brass, r, r, y, y + .06, 24, x);
    for (const y of [3.3, 5.1]) piers.drum(m.band, .919 - (y - 1.6) * .0077, .919 - (y - 1.6) * .0077, y, y + .012, 24, x);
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
      put(m.relief, .80, 5.2, 0, 4.7, .635);
      for (const x of [-1.72, -.56, .56, 1.72]) { const [px, pz] = at(x, 1.235); piers.box(m.brass, .05, 5.7, .05, px, 13.3, pz, yaw); }
      put(m.halo, 6.4, 4.4, 0, 9.2, d + .25);
    } else put(m.relief, .9, 4.6, 0, 4.9, 2.17);
  }
  const mats = new Assembly('Zone 1 • nave pier floor inlays');
  frameInlay(mats, m, 5.5, 3.9, .16, .008);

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

  // Three tiers of lit rings under one stem, about 12 m across.
  const heroes = new Assembly('Zone 1 • hero nave chandeliers');
  heroes.drum(m.brass, .11, .11, 14.9, CROWN + .8, 12);
  heroes.drum(m.brass, .20, .52, CROWN + .55, CROWN + .8, 12);
  turnProfile(heroes, m.brass, [[0, 13.9], [.34, 14.1], [.52, 14.6], [.34, 15.1], [.18, 15.6], [.30, 15.9], [.12, 16.3]], 16);
  for (const [r, y, n] of [[5.9, 11.7, 24], [4.15, 10.2, 16], [2.45, 8.9, 0]]) {
    ring(heroes, m.brass, r, r - .46, y, .66, 64);
    ring(heroes, m.glow, r + .026, r - .49, y + .17, .29, 64);
    ring(heroes, m.glow, r - .04, r - .42, y - .06, .07, 64);
    ring(heroes, m.bronze, r + .10, r - .55, y + .54, .11, 64);
    ring(heroes, m.brass, r + .066, r - .53, y + .05, .08, 64);
    ring(heroes, m.emerald, r + .05, r - .48, y + .74, .08, 64);
    for (let i = 0; i < 8; i++) {
      const a = i * PI / 4;
      rod(heroes, m.bronze, [(r - .22) * sin(a), y + .55, (r - .22) * cos(a)], [.4 * sin(a), 14.6, .4 * cos(a)], .045);
    }
    for (let i = 0; i < n; i++) {
      const a = (i + .5) * 2 * PI / n;
      lantern(heroes, m, (r - .23) * sin(a), y + 1.36, (r - .23) * cos(a), .62, false);
    }
  }
  lantern(heroes, m, 0, 7.9, 0, 1.5, true);
  heroes.drum(m.brass, .07, .07, 8.9, 14, 8);
  glowCross(heroes, m, 11.2, 9.5);

  // Placement. `line` holds the column line of the nave at v = ±18 m.
  const along = siteYaw, across = siteYaw + PI / 2;
  const lamps = [];
  for (let u = NAVE.from + 9; u < NAVE.to; u += NAVE.bay) {
    vault.place(sitePoint(u, 0), along);
    eyes.place(sitePoint(u, 0), along);
    if ((u - NAVE.from - 9) % 36 === 0) { heroes.place(sitePoint(u, 0), along); lamps.push(u); }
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
  for (const u of [NAVE.from, NAVE.to]) for (const s of [-1, 1]) colliders.add(sitePoint(u, s * 15.7), across, 2.1, 1.5, 0, 17.2);

  return {piers, mats, heroes, lamps, railing,
    parts: [vault, ribs, eyes, piers, mats, gallery, cornice, screen, heroes],
    // Column lines of the raised bays, both ends included.
    at: (u, v) => u > NAVE.from - 1 && u < NAVE.to + 1 && abs(abs(v) - NAVE.line) < 1};
}
