import * as THREE from 'three';
import { configure, reflection } from './textures.js';
import { shelve } from './mushaf.js';

// The tall slatted bookcase of the prayer halls, modelled on two pictures
// from the user: collared oak posts with turned finials, a pierced gallery,
// a star lattice at the foot and four tiers of mushafs. The picture
// gives no size, so the 1.3 m width and 1.98 m height are estimates.
// The origin is at floor level and +Z is the side with the spines.
export const BOOKCASE = Object.freeze({width: 1.32, depth: .48, height: 1.98});
const { PI, sin, cos } = Math;
const TIERS = [.33, .645, .96, 1.275, 1.59], POST = .085, OAK = 0xffffff, PEG = 0x9a7650;

function drawing(w, h, draw, name) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  draw(canvas.getContext('2d'), w, h);
  const map = configure(new THREE.CanvasTexture(canvas));
  map.name = name;
  return map;
}

function grain(ctx, w, h) {
  ctx.fillStyle = '#a9793f'; ctx.fillRect(0, 0, w, h);
  // Whole turns across the tile, so the grain runs on at the seam.
  for (let i = 0; i < 90; i++) {
    const y = (i * 61.8) % h, light = i % 3 === 0;
    ctx.strokeStyle = light ? 'rgba(214,170,108,.42)' : 'rgba(92,54,20,.36)';
    ctx.lineWidth = 1 + (i * 7) % 4 * .7;
    for (const lift of [-h, 0, h]) {
      ctx.beginPath();
      for (let x = 0; x <= w; x += 16) ctx.lineTo(x, y + lift + 3 * sin(x / w * 2 * PI + i) + 2 * sin(x / w * 4 * PI + i * 2.3));
      ctx.stroke();
    }
  }
}

// Upper half: linked ogee openings. Lower half: eight-point star lattice.
function openwork(ctx, w, h) {
  const half = h / 2;
  ctx.fillStyle = '#a9793f'; ctx.fillRect(0, 0, w, half);
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 4; i++) {
    const x = (i + .5) * w / 4;
    ctx.beginPath();
    ctx.moveTo(x, 6);
    ctx.quadraticCurveTo(x + 50, 26, x + 48, 42); ctx.quadraticCurveTo(x + 44, 58, x + 24, 64);
    ctx.quadraticCurveTo(x + 50, 72, x + 50, 90); ctx.quadraticCurveTo(x + 46, 114, x, 122);
    ctx.quadraticCurveTo(x - 46, 114, x - 50, 90); ctx.quadraticCurveTo(x - 50, 72, x - 24, 64);
    ctx.quadraticCurveTo(x - 44, 58, x - 48, 42); ctx.quadraticCurveTo(x - 50, 26, x, 6);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.save();
  ctx.beginPath(); ctx.rect(0, half, w, half); ctx.clip();
  for (const [color, width] of [['#7d5222', 12], ['#b5874c', 8]]) {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = 'round';
    for (let i = -1; i <= 5; i++) for (let j = 0; j < 3; j++) {
      const x = i * w / 4 + (j % 2 ? w / 8 : 0), y = half + j * half / 2;
      ctx.beginPath();
      for (let k = 0; k <= 16; k++) {
        const a = k * PI / 8, r = k % 2 ? 21 : 38;
        ctx.lineTo(x + r * sin(a), y + r * cos(a));
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function bookcase(part, mushaf) {
  const map = drawing(512, 256, grain, 'Oak grain');
  const wood = new THREE.MeshStandardMaterial({name: 'Oiled oak', map, vertexColors: true, roughness: .52, ...reflection(.35)});
  const lattice = new THREE.MeshStandardMaterial({name: 'Pierced oak', map: drawing(512, 256, openwork, 'Pierced oak'),
    alphaTest: .5, side: THREE.DoubleSide, roughness: .58, ...reflection(.3)});
  const W = BOOKCASE.width - .05, D = BOOKCASE.depth - .05, px = W / 2 - POST / 2, pz = D / 2 - POST / 2;

  function tint(g, color) {
    const c = new THREE.Color(color), rgb = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < rgb.length; i += 3) c.toArray(rgb, i);
    return g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
  }
  // The grain follows the longest side of every timber.
  function timber(w, h, d, x, y, z, color = OAK) {
    const g = tint(new THREE.BoxGeometry(w, h, d), color), {position: p, normal: n, uv} = g.attributes;
    const size = [w, h, d], long = size.indexOf(Math.max(w, h, d));
    for (let i = 0; i < p.count; i++) {
      const at = [p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z];
      const axis = [n.getX(i), n.getY(i), n.getZ(i)].findIndex(v => Math.abs(v) > .5);
      const u = axis === long ? (long + 1) % 3 : long, v = 3 - axis - u;
      uv.setXY(i, at[u] / .8 + x * 1.7, at[v] / .3 + z * 2.3);
    }
    part.add(wood, g, x, y, z);
  }

  const crown = BOOKCASE.height - .17;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * px, z = sz * pz;
    timber(.132, .066, .132, x, .033, z);
    timber(.108, .026, .108, x, .079, z);
    timber(POST, crown - .09, POST, x, (crown + .09) / 2, z);
    timber(.112, .022, .112, x, crown + .011, z);
    for (const y of TIERS) {
      timber(.100, .052, .100, x, y - .012, z);
      // Square pegs on the two outer faces of each collar.
      timber(.022, .022, .004, x, y - .012, z + sz * .051, PEG);
      timber(.004, .022, .022, x + sx * .051, y - .012, z, PEG);
    }
    const finial = [[0, .148], [.007, .142], [.012, .128], [.026, .118], [.041, .096], [.045, .076], [.038, .053],
      [.022, .036], [.028, .030], [.038, .022], [.042, .010], [.042, 0]].reverse();
    part.add(wood, tint(new THREE.LatheGeometry(finial.map(p => new THREE.Vector2(...p)), 14), OAK), x, crown + .022, z);
  }
  const inner = W - 2 * POST, side = D - 2 * POST;
  for (const y of TIERS) timber(inner + .02, .032, D - .03, 0, y - .012, 0);
  for (const s of [-1, 1]) {
    for (const y of TIERS) timber(.040, .040, side + .02, s * px, y - .012, 0);
    timber(inner + .02, .028, .045, 0, .124, s * pz);
    timber(.045, .028, side + .02, s * px, .124, 0);
    timber(inner + .02, .022, .034, 0, crown - .035, s * pz);
    timber(.034, .022, side + .02, s * px, crown - .035, 0);
    for (let i = 0; i < 4; i++) timber(.018, TIERS[4] - TIERS[0], .020, s * px, (TIERS[4] + TIERS[0]) / 2, (i - 1.5) * side / 4);
  }
  for (let i = 0; i < 17; i++) timber(.020, TIERS[4] - TIERS[0], .018, (i - 8) * inner / 17, (TIERS[4] + TIERS[0]) / 2, -pz);

  function pierced(width, low, high, half, x, z, yaw) {
    const g = new THREE.PlaneGeometry(width, high - low), uv = g.attributes.uv, n = Math.max(1, Math.round(width / (half ? .31 : .33)));
    for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * n, half ? .5 + uv.getY(i) * .5 : uv.getY(i) * .5);
    part.add(lattice, g.rotateY(yaw), x, (low + high) / 2, z);
  }
  for (const s of [-1, 1]) for (const [low, high, half] of [[.136, .304, false], [1.592, crown - .044, true]]) {
    pierced(inner, low, high, half, 0, s * pz, 0);
    pierced(side, low, high, half, s * px, 0, PI / 2);
  }

  for (let tier = 0; tier < 4; tier++)
    shelve(part, mushaf, {width: inner - .012, base: TIERS[tier] + .004, front: D / 2 - .07, scale: 1.08, tier});
}
