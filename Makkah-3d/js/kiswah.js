import * as THREE from 'three';
import { configure, chased } from './textures.js';
import { ARABIC } from './wayfinding.js';

// Artwork for the Kiswah, its gold and silver embroidery, and the chased gold
// of the door. Everything is drawn once at startup. The layouts follow the
// photographs in refs/02, 02b, 02c and 03a. The door carries its published
// inscriptions, abridged. The belt and the curtain carry verses on the House
// and the pilgrimage, chosen to suit, not copied from one dated cloth. The
// face is Amiri, a Naskh stretched to Thuluth proportions.
const PI = Math.PI, TAU = 2*PI;
const { sin, cos, max, min } = Math;
const GOLD = '#ffc456', PALE = '#ffe59b', SILVER = '#f1f4f7', INK = '#09090c', VINE = '#d9973a';

export const HIZAM = Object.freeze({pieces:8, w:4096, h:2048});
export const PLAQUES = Object.freeze({
  size:2048,
  tabletA:[6,6,1500,416], tabletB:[6,430,1500,416],
  band:[1790,0,256,2048], samad:[6,862,640,640],
  mizab:[664,862,1100,640],
  living:[6,1512,340,530], glory:[356,1512,340,530], mercy:[706,1512,340,530], takbir:[1056,1512,340,530]
});
// Door artwork in metres, at DOOR_ART.scale texels per metre. The leaves stand
// on the origin. The jambs carry the splay, and the lintel lies on its side.
export const DOOR_ART = Object.freeze({
  size:2048, scale:572, width:1.71, height:3.18, splay:.52, bottom:-.06, top:3.52,
  leaf:[0,0], right:[1000,0], left:[1310,0], lintel:[1620,0], spout:[0,1850,960,112]
});

function sheet(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c.getContext('2d', { willReadFrequently: true });
}
function texture(ctx, name) {
  const t = configure(new THREE.CanvasTexture(ctx.canvas));
  t.name = name;
  return t;
}
function randomSource(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
}

// Drawing tools shared by the thread and the gold. `ink` is the ground that
// separates overlapping letters.
function studio(ctx, {ink = INK, vine = VINE} = {}) {
  // One phrase, shaped by the browser and scaled to its ink box. Tall
  // verticals carry the Thuluth rhythm, so height may outrun width.
  // Short vowels are left out, which lets the letters themselves fill the
  // field. Doubling and the dagger alif stay.
  function script(text, x, y, w, h, color = GOLD, outline = 7, weight = 0) {
    text = text.replace(/[\u064B-\u0650\u0652]/g, '');
    ctx.save();
    ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    ctx.font = '700 160px ' + ARABIC;
    const b = ctx.measureText(text), wide = b.actualBoundingBoxLeft + b.actualBoundingBoxRight;
    const rise = b.actualBoundingBoxAscent + b.actualBoundingBoxDescent;
    let sx = w/max(1,wide), sy = h/max(1,rise);
    sx = min(sx, sy*1.55); sy = min(sy, sx*2.3);
    ctx.translate(x, y); ctx.scale(sx, sy);
    const dx = (b.actualBoundingBoxLeft - b.actualBoundingBoxRight)/2;
    const dy = (b.actualBoundingBoxAscent - b.actualBoundingBoxDescent)/2;
    if (outline) { ctx.strokeStyle = ink; ctx.lineWidth = outline/sx; ctx.strokeText(text, dx, dy); }
    ctx.fillStyle = color; ctx.fillText(text, dx, dy);
    if (weight) { ctx.strokeStyle = color; ctx.lineWidth = weight/sx; ctx.strokeText(text, dx, dy); }
    ctx.restore();
  }
  // Two or three interlocking tiers, as the embroiderers stack a long verse.
  function tiers(lines, x, y, w, h, color = GOLD, outline = 7, weight = 0) {
    const n = lines.length, each = h*(n === 1 ? 1 : n === 2 ? .56 : .39), step = n > 1 ? (h - each)/(n - 1) : 0;
    lines.forEach((text, i) => script(text, x, y - h/2 + each/2 + i*step, w, each, color, outline, weight));
  }
  function stroke(path, color, width) {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = ctx.lineCap = 'round';
    ctx.stroke(path);
  }
  function leaf(x, y, a, r, color) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    ctx.fillStyle = color; ctx.beginPath();
    ctx.moveTo(0, 0); ctx.bezierCurveTo(r*.3, -r*.42, r*.85, -r*.3, r, 0);
    ctx.bezierCurveTo(r*.7, r*.18, r*.3, r*.2, 0, 0); ctx.fill();
    ctx.restore();
  }
  // Interlaced spirals with buds, clipped to a path: the ground of nearly
  // every field on the cloth and on the door.
  function rinceau(path, [x, y, w, h], size, color = vine, weight = .075) {
    ctx.save(); ctx.clip(path);
    const nx = max(1, Math.round(w/size)), ny = max(1, Math.round(h/size)), sx = w/nx, sy = h/ny, r = min(sx, sy)*.47;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const cx = x + (i + .5)*sx, cy = y + (j + .5)*sy, turn = (i + j)%2 ? 1 : -1, start = turn > 0 ? 0 : PI;
      const p = new Path2D();
      for (let k = 0; k <= 34; k++) {
        const t = k/34, a = start + turn*t*TAU*1.42, q = r*(1.06 - .82*t);
        p[k ? 'lineTo' : 'moveTo'](cx + q*cos(a), cy + q*sin(a));
      }
      stroke(p, color, size*weight);
      for (let k = 0; k < 7; k++) {
        const t = .06 + k*.13, a = start + turn*t*TAU*1.42, q = r*(1.06 - .82*t);
        leaf(cx + q*cos(a), cy + q*sin(a), a + turn*(k%2 ? 2.35 : .55), size*(k%2 ? .15 : .20), color);
      }
      ctx.fillStyle = color; ctx.beginPath(); ctx.arc(cx, cy, size*.085, 0, TAU); ctx.fill();
      for (let k = 0; k < 4; k++) leaf(cx, cy, k*PI/2 + .6, size*.17, color);
    }
    ctx.restore();
  }
  // A single climbing stem between two rules.
  function climber(x, y, w, h, color = GOLD, turns = Math.round(h/w/.95)) {
    ctx.save(); ctx.translate(x, y);
    const step = h/turns, p = new Path2D();
    for (let k = 0; k <= turns*16; k++) {
      const t = k/16;
      p[k ? 'lineTo' : 'moveTo'](w*(.5 + .27*sin(t*PI)), t*step);
    }
    stroke(p, color, w*.07);
    for (let i = 0; i < turns; i++) {
      const s = i%2 ? -1 : 1, cy = (i + .5)*step, tip = w*(.5 + .27*s);
      const curl = new Path2D();
      curl.moveTo(tip, cy - step*.42);
      curl.bezierCurveTo(tip - s*w*.62, cy - step*.38, tip - s*w*.66, cy + step*.26, tip - s*w*.36, cy + step*.10);
      stroke(curl, color, w*.055);
      for (const [a, r] of [[.2, .26], [1.25, .22], [-.9, .22]])
        leaf(tip - s*w*.36, cy + step*.08, (s > 0 ? PI : 0) + s*a, w*r, color);
      leaf(tip, cy, s > 0 ? -.5 : PI + .5, w*.18, color);
    }
    ctx.restore();
  }
  // Silver and gold cord along the edges of the belt and the curtain.
  function cord(x, y, w, h, count, a = SILVER, b = GOLD) {
    const step = w/count;
    for (let i = 0; i < count; i++) for (const s of [-1, 1]) {
      const p = new Path2D();
      p.ellipse(x + (i + .5)*step, y + h/2, step*.62, h*.25, s*.5, 0, TAU);
      stroke(p, s > 0 ? a : b, max(2, h*.12));
    }
  }
  function roundRect(x, y, w, h, r) { const p = new Path2D(); p.roundRect(x, y, w, h, r); return p; }
  // Lobed cartouche: a straight middle and two pointed, scalloped ends.
  function cartouche(x, y, w, h, lobe = h*.42) {
    const p = new Path2D(), m = y + h/2, r = lobe;
    p.moveTo(x + r, y); p.lineTo(x + w - r, y);
    p.quadraticCurveTo(x + w - r*.52, y + h*.02, x + w - r*.56, y + h*.17);
    p.quadraticCurveTo(x + w - r*.12, y + h*.20, x + w - r*.20, y + h*.38);
    p.quadraticCurveTo(x + w - r*.10, m - h*.05, x + w, m);
    p.quadraticCurveTo(x + w - r*.10, m + h*.05, x + w - r*.20, y + h*.62);
    p.quadraticCurveTo(x + w - r*.12, y + h*.80, x + w - r*.56, y + h*.83);
    p.quadraticCurveTo(x + w - r*.52, y + h*.98, x + w - r, y + h);
    p.lineTo(x + r, y + h);
    p.quadraticCurveTo(x + r*.52, y + h*.98, x + r*.56, y + h*.83);
    p.quadraticCurveTo(x + r*.12, y + h*.80, x + r*.20, y + h*.62);
    p.quadraticCurveTo(x + r*.10, m + h*.05, x, m);
    p.quadraticCurveTo(x + r*.10, m - h*.05, x + r*.20, y + h*.38);
    p.quadraticCurveTo(x + r*.12, y + h*.20, x + r*.56, y + h*.17);
    p.quadraticCurveTo(x + r*.52, y + h*.02, x + r, y);
    p.closePath();
    return p;
  }
  // Fill, inscribe and edge an oval, a stadium or a lobed panel.
  function tablet(x, y, w, h, lines, {color = GOLD, edge = SILVER, path, ground = h*.36, fill = .84} = {}) {
    const p = path || roundRect(x, y, w, h, h/2);
    ctx.fillStyle = ink; ctx.fill(p);
    if (ground) rinceau(p, [x, y, w, h], ground, ink === INK ? '#7a4f1f' : vine, .05);
    tiers([].concat(lines), x + w/2, y + h/2, w - h*.30, h*fill, color, max(4, h*.035), h*.014);
    stroke(p, edge, max(3, h*.026));
  }
  // Text bent round a circle. A canvas cannot join Arabic along an arc, so
  // set it straight and sweep thin slices of it round the centre.
  function ring(text, cx, cy, inner, outer, a0, a1, color) {
    const mid = inner + .62*(outer - inner), w = Math.ceil(mid*(a1 - a0)), h = Math.ceil(outer - inner);
    const strip = sheet(w, h), draw = studio(strip, {ink, vine});
    draw.script(text, w/2, h/2, w*.97, h*.96, color, 4);
    ctx.save(); ctx.translate(cx, cy);
    for (let i = 0; i < w; i++) {
      // The phrase starts at a1 and reads anticlockwise, tops outwards.
      ctx.save(); ctx.rotate(a0 + (i + .5)/mid);
      ctx.drawImage(strip.canvas, i, 0, 1, h, -.75, -outer, 1.9, h);
      ctx.restore();
    }
    ctx.restore();
  }
  function lantern(x, y, w, h, lines, color, scroll = false) {
    ctx.save(); ctx.translate(x + w/2, y); ctx.scale(w/400, h/600);
    const outline = new Path2D('M0 6 C10 44 46 52 44 82 C84 84 92 112 78 138 C122 146 118 182 142 196 C190 226 206 306 190 372 C200 420 166 446 148 474 C138 522 92 520 74 546 C44 552 20 566 0 596 C-20 566 -44 552 -74 546 C-92 520 -138 522 -148 474 C-166 446 -200 420 -190 372 C-206 306 -190 226 -142 196 C-118 182 -122 146 -78 138 C-92 112 -84 84 -44 82 C-46 52 -10 44 0 6Z');
    ctx.fillStyle = ink; ctx.fill(outline);
    if (scroll) rinceau(outline, [-200, 0, 400, 600], 92, vine, .05);
    stroke(outline, color, 12);
    ctx.save(); ctx.translate(0, 34); ctx.scale(.88, .885); stroke(outline, color, 5); ctx.restore();
    leaf(0, 116, -PI/2, 52, color); leaf(0, 110, -PI/2 + .8, 36, color); leaf(0, 110, -PI/2 - .8, 36, color);
    leaf(0, 512, PI/2, 40, color);
    const n = lines.length, y0 = 150, y1 = 496, each = (y1 - y0)/n;
    lines.forEach((text, i) => {
      const cy = y0 + (i + .5)*each, half = 168*Math.sqrt(max(.2, 1 - ((cy - 325)/245)**2));
      script(text, 0, cy, 2*half, each*1.12, color, 9);
    });
    ctx.restore();
  }
  function rule(x, y, w, h, color, width) { stroke(roundRect(x, y, w, h, 3), color, width); }
  // Eight-fold rosette of overlapping petals.
  function rosette(x, y, r, color, petals = 12) {
    for (let i = 0; i < petals; i++) leaf(x + r*.2*cos(i*TAU/petals), y + r*.2*sin(i*TAU/petals), i*TAU/petals, r*.8, color);
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r*.2, 0, TAU); ctx.fill();
  }
  return { script, tiers, stroke, leaf, rinceau, climber, cord, roundRect, cartouche, tablet, ring, lantern, rule, rosette };
}

// Fine variation between neighbouring threads breaks up uniform highlights.
function stitch(ctx, seed) {
  const { width, height } = ctx.canvas, image = ctx.getImageData(0, 0, width, height), d = image.data;
  const random = randomSource(seed);
  for (let y = 0, k = 0; y < height; y++) for (let x = 0; x < width; x++, k += 4) {
    if (d[k] < 35) continue;
    const f = .85 + random()*.22 + ((x + y)%5 < 2 ? .05 : -.05);
    d[k] *= f; d[k+1] *= f; d[k+2] *= f;
  }
  ctx.putImageData(image, 0, 0);
}

// Two repeats each way across 1.9 m. Every row stacks three bands of verse in
// steep chevrons over a line of the divine name, as in refs/02.
export const WEAVE = 1.90;
export function weaveMap() {
  const n = 2048, ctx = sheet(n), draw = studio(ctx, {ink:'#383838'});
  ctx.fillStyle = '#383838'; ctx.fillRect(0, 0, n, n);
  const W = 512, R = 1024, drop = 410, pitch = 198, half = W/2, slope = Math.atan2(drop, half), run = Math.hypot(drop, half);
  const verses = ['لَا إِلَٰهَ إِلَّا اللَّهُ', 'مُحَمَّدٌ رَسُولُ اللَّهِ', 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ',
    'سُبْحَانَ اللَّهِ الْعَظِيمِ', 'يَا حَنَّانُ يَا مَنَّانُ', 'لَا إِلَٰهَ إِلَّا اللَّهُ'];
  for (let j = -1; j <= 2; j++) for (let i = -1; i <= 4; i++) {
    const x = i*W, y = j*R;
    for (let k = 0; k <= 3; k++) {
      const p = new Path2D();
      p.moveTo(x - half, y + k*pitch + drop); p.lineTo(x, y + k*pitch); p.lineTo(x + half, y + k*pitch + drop);
      draw.stroke(p, '#8f8f8f', 7);
      if (k === 3) break;
      for (const s of [-1, 1]) {
        ctx.save(); ctx.translate(x + s*half/2, y + (k + .5)*pitch + drop/2); ctx.rotate(s*slope);
        draw.script(verses[2*k + (s > 0 ? 0 : 1)], 0, 0, run*.965, pitch*cos(slope)*.99, '#b4b4b4', 0, 3);
        ctx.restore();
      }
    }
    // The name stands in each gable and the attributes hang in the valleys.
    draw.script('اللَّهُ', x, y + 3*pitch + 268, 292, 252, '#b4b4b4', 0, 3);
    draw.script('يَا حَيُّ يَا قَيُّومُ', x + half, y + 82, 330, 118, '#b0b0b0', 0, 3);
    draw.script('جَلَّ جَلَالُهُ', x + half, y + 208, 170, 112, '#b0b0b0', 0, 3);
    const line = new Path2D(); line.rect(x - half, y + R - 16, W, 9);
    ctx.fillStyle = '#9c9c9c'; ctx.fill(line);
  }
  const image = ctx.getImageData(0, 0, n, n), d = image.data, random = randomSource(721);
  for (let y = 0, k = 0; y < n; y++) for (let x = 0; x < n; x++, k += 4) {
    // Satin floats on the motif against a flat twill ground.
    const thread = (((x + y)&3) < 2 ? 9 : -9) + (random() - .5)*19;
    const tone = 72 + .82*(d[k] + thread);
    d[k] = tone; d[k+1] = tone; d[k+2] = tone + 3;
  }
  ctx.putImageData(image, 0, 0);
  const map = texture(ctx, 'Kiswah • woven silk');
  map.repeat.setScalar(1/WEAVE);
  return map;
}

// The belt: sixteen pieces round the building. Two adjoining walls carry eight
// different panels, and the opposite walls, never seen together with them,
// repeat the set. Panels read from the right.
const BASMALA = 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ';
const BELT = [
  [BASMALA, 'وَإِذْ جَعَلْنَا الْبَيْتَ مَثَابَةً لِلنَّاسِ وَأَمْنًا'],
  ['وَاتَّخِذُوا مِنْ مَقَامِ إِبْرَاهِيمَ مُصَلًّى', 'وَعَهِدْنَا إِلَى إِبْرَاهِيمَ وَإِسْمَاعِيلَ'],
  ['أَنْ طَهِّرَا بَيْتِيَ لِلطَّائِفِينَ', 'وَالْعَاكِفِينَ وَالرُّكَّعِ السُّجُودِ'],
  ['وَإِذْ يَرْفَعُ إِبْرَاهِيمُ الْقَوَاعِدَ مِنَ الْبَيْتِ وَإِسْمَاعِيلُ', 'رَبَّنَا تَقَبَّلْ مِنَّا إِنَّكَ أَنْتَ السَّمِيعُ الْعَلِيمُ'],
  [BASMALA, 'قُلْ صَدَقَ اللَّهُ فَاتَّبِعُوا مِلَّةَ إِبْرَاهِيمَ حَنِيفًا'],
  ['وَمَا كَانَ مِنَ الْمُشْرِكِينَ', 'إِنَّ أَوَّلَ بَيْتٍ وُضِعَ لِلنَّاسِ لَلَّذِي بِبَكَّةَ'],
  ['مُبَارَكًا وَهُدًى لِلْعَالَمِينَ', 'فِيهِ آيَاتٌ بَيِّنَاتٌ مَقَامُ إِبْرَاهِيمَ'],
  ['وَمَنْ دَخَلَهُ كَانَ آمِنًا', 'وَلِلَّهِ عَلَى النَّاسِ حِجُّ الْبَيْتِ مَنِ اسْتَطَاعَ إِلَيْهِ سَبِيلًا']
];
export function hizamMap() {
  const { w, h } = HIZAM, ctx = sheet(w, h), draw = studio(ctx), W = w/2, H = h/4;
  ctx.fillStyle = INK; ctx.fillRect(0, 0, w, h);
  BELT.forEach((lines, i) => {
    const x = (i%2)*W, y = Math.floor(i/2)*H;
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, W, H); ctx.clip();
    for (const dy of [7, 58, H - 58, H - 7]) { ctx.fillStyle = GOLD; ctx.fillRect(x, y + dy - 3, W, 6); }
    draw.cord(x, y + 14, W, 38, 40); draw.cord(x, y + H - 52, W, 38, 40);
    // The joint between two pieces is a lobed cross on a scrolled ground.
    const cart = draw.cartouche(x + 16, y + 72, W - 32, H - 144, 170);
    const field = draw.roundRect(x, y + 64, W, H - 128, 0);
    draw.rinceau(field, [x - 60, y + 64, 210, H - 128], 105, GOLD, .07);
    draw.rinceau(field, [x + W - 150, y + 64, 210, H - 128], 105, GOLD, .07);
    ctx.fillStyle = INK; ctx.fill(cart);
    draw.tiers(lines, x + W/2, y + H/2, W - 190, H - 152, GOLD, 15, 6);
    draw.stroke(cart, GOLD, 8);
    ctx.save(); ctx.translate(x + W/2, y + H/2); ctx.scale(1 - 26/W, 1 - 26/H); ctx.translate(-x - W/2, -y - H/2);
    draw.stroke(cart, SILVER, 4); ctx.restore();
    ctx.restore();
  });
  stitch(ctx, 915);
  return texture(ctx, 'Hizam • verses');
}

// Pieces that hang under the belt, and the gold panel behind the Mizab.
export function plaqueMap() {
  const n = PLAQUES.size, ctx = sheet(n), draw = studio(ctx), P = PLAQUES;
  for (const [key, lines] of [
    ['tabletA', ['وَأَذِّنْ فِي النَّاسِ بِالْحَجِّ يَأْتُوكَ رِجَالًا', 'وَعَلَى كُلِّ ضَامِرٍ يَأْتِينَ مِنْ كُلِّ فَجٍّ عَمِيقٍ']],
    ['tabletB', ['ذَلِكَ وَمَنْ يُعَظِّمْ شَعَائِرَ اللَّهِ', 'فَإِنَّهَا مِنْ تَقْوَى الْقُلُوبِ']]]) {
    const [x, y, w, h] = P[key], all = draw.roundRect(x, y, w, h, 4);
    ctx.fillStyle = INK; ctx.fill(all);
    draw.rinceau(all, [x, y, w, h], 100, GOLD, .07);
    draw.rule(x + 6, y + 6, w - 12, h - 12, GOLD, 8);
    draw.tablet(x + 24, y + 24, w - 48, h - 48, lines, {path:draw.cartouche(x + 24, y + 24, w - 48, h - 48, 150), edge:GOLD, ground:0, fill:.93});
  }
  draw.lantern(...P.living, ['يَا حَيُّ', 'يَا قَيُّومُ'], GOLD, true);
  draw.lantern(...P.glory, ['سُبْحَانَ اللَّهِ', 'وَبِحَمْدِهِ'], GOLD, true);
  draw.lantern(...P.mercy, ['يَا رَحْمَٰنُ', 'يَا رَحِيمُ'], GOLD, true);
  draw.lantern(...P.takbir, ['اللَّهُ', 'أَكْبَرُ'], GOLD);
  // Al-Samadiyah: Surah al-Ikhlas swept round the Basmala.
  {
    const [x, y, w, h] = P.samad, cx = x + w/2, cy = y + h/2, all = draw.roundRect(x, y, w, h, 2);
    ctx.fillStyle = INK; ctx.fill(all);
    draw.rinceau(all, [x, y, w, h], 106, GOLD, .08);
    draw.rule(x + 6, y + 6, w - 12, h - 12, GOLD, 9);
    const disc = r => { const p = new Path2D(); p.arc(cx, cy, r, 0, TAU); return p; };
    ctx.fillStyle = INK; ctx.fill(disc(296));
    ['قُلْ هُوَ اللَّهُ أَحَدٌ', 'اللَّهُ الصَّمَدُ', 'لَمْ يَلِدْ وَلَمْ يُولَدْ', 'وَلَمْ يَكُنْ لَهُ كُفُوًا أَحَدٌ'].forEach((t, i) => {
      const spans = [.24, .19, .26, .31], from = spans.slice(0, i).reduce((a, b) => a + b, 0);
      draw.ring(t, cx, cy, 132, 282, -(from + spans[i])*TAU + .03, -from*TAU - .03, GOLD);
    });
    for (const [r, k] of [[296, 9], [126, 6], [112, 3]]) draw.stroke(disc(r), GOLD, k);
    draw.tiers(['بِسْمِ اللَّهِ', 'الرَّحْمَٰنِ الرَّحِيمِ'], cx, cy, 172, 150, SILVER, 6);
  }
  // Edge band: a climbing stem between triple rules.
  {
    const [x, y, w, h] = P.band;
    ctx.fillStyle = INK; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = GOLD;
    for (const [dx, k] of [[4, 7], [22, 3], [106, 5], [122, 9], [142, 5], [226, 3], [244, 7]]) ctx.fillRect(x + dx, y, k, h);
    draw.climber(x + 28, y, 76, h, GOLD, 28); draw.climber(x + 150, y, 76, h, GOLD, 28);
  }
  // A pierced apron with swept points, seen on the wall in refs/03a.
  {
    const [x, y, w, h] = P.mizab;
    ctx.save(); ctx.translate(x + w/2, y); ctx.scale(w/1100, h/640);
    const apron = new Path2D('M-548 6 C-430 92 -300 58 -210 34 C-120 12 120 12 210 34 C300 58 430 92 548 6 C520 126 452 176 420 214 C430 262 372 282 354 318 C350 372 292 372 268 414 C262 462 204 468 180 500 C160 548 92 530 74 566 C46 566 18 596 0 634 C-18 596 -46 566 -74 566 C-92 530 -160 548 -180 500 C-204 468 -262 462 -268 414 C-292 372 -350 372 -354 318 C-372 282 -430 262 -420 214 C-452 176 -520 126 -548 6Z');
    draw.stroke(apron, '#6b4517', 30);
    ctx.fillStyle = '#1a1006'; ctx.fill(apron);
    draw.rinceau(apron, [-550, 0, 1100, 640], 138, GOLD, .12);
    draw.stroke(apron, GOLD, 17);
    ctx.save(); ctx.translate(0, 34); ctx.scale(.90, .86); draw.stroke(apron, PALE, 7); ctx.restore();
    ctx.restore();
  }
  stitch(ctx, 1613);
  return texture(ctx, 'Hizam • Qandil • plaques');
}

// The door curtain, row by row from refs/02: roundels and upright cartouches
// down both sides, four silver lanterns, and the great silver panel.
export function curtainMap() {
  const w = 2048, h = 4096, ctx = sheet(w, h), draw = studio(ctx);
  ctx.fillStyle = INK; ctx.fillRect(0, 0, w, h);
  const disc = (x, y, r) => { const p = new Path2D(); p.ellipse(x, y, r, r*1.12, 0, 0, TAU); return p; };
  const roundel = (x, y, r, text, color = GOLD) => {
    const p = disc(x, y, r);
    ctx.fillStyle = INK; ctx.fill(p);
    draw.rinceau(p, [x - r, y - r*1.1, 2*r, 2.2*r], r*.62, VINE, .05);
    draw.tiers([].concat(text), x, y, r*1.42, r*1.56, color, 6);
    draw.stroke(p, SILVER, 8); draw.stroke(disc(x, y, r - 14), GOLD, 3);
  };
  // Scrolled ground everywhere, then black fields cut into it.
  const all = draw.roundRect(0, 0, w, h, 0);
  draw.rinceau(all, [96, 96, w - 192, h - 192], 104, VINE, .062);
  ctx.fillStyle = INK;
  for (const [x, y, a, b] of [[0, 0, w, 96], [0, h - 96, w, 96], [0, 0, 96, h], [w - 96, 0, 96, h]]) ctx.fillRect(x, y, a, b);
  for (const x of [16, w - 86]) draw.climber(x, 20, 70, h - 40, GOLD, 56);
  for (const y of [16, h - 86]) { ctx.save(); ctx.translate(20, y + 70); ctx.rotate(-PI/2); draw.climber(0, 0, 70, w - 40, GOLD, 28); ctx.restore(); }
  draw.rule(8, 8, w - 16, h - 16, SILVER, 10); draw.rule(94, 94, w - 188, h - 188, SILVER, 9); draw.rule(108, 108, w - 216, h - 216, GOLD, 3);

  const names = ['اللَّهُ حَسْبِي', 'اللَّهُ رَبِّي', 'اللَّهُ حَسْبِي', 'اللَّهُ رَبِّي', 'اللَّهُ حَسْبِي', 'اللَّهُ رَبِّي'];
  const upright = ['سُبْحَانَ اللَّهِ وَالْحَمْدُ لِلَّهِ', 'لَا إِلَٰهَ إِلَّا اللَّهُ', 'مُحَمَّدٌ رَسُولُ اللَّهِ', 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ', 'سُبْحَانَ اللَّهِ الْعَظِيمِ'];
  const sideX = [226, w - 226], stop = i => 236 + i*724;
  for (const x of sideX) for (let i = 0; i < 6; i++) {
    roundel(x, stop(i), 96, names[i].split(' '));
    if (i === 5) continue;
    ctx.save(); ctx.translate(x, stop(i) + 362); ctx.rotate(x < w/2 ? -PI/2 : PI/2);
    draw.tablet(-236, -84, 472, 168, upright[(i + (x < w/2 ? 0 : 2))%5], {ground:60}); ctx.restore();
  }
  const X = 350, W = w - 700, M = w/2;
  const rules = (y, b) => { for (const dy of [y, b]) { ctx.fillStyle = SILVER; ctx.fillRect(X - 6, dy - 3, W + 12, 7); } };
  const pair = (y, b, right, left, middle) => {
    draw.tablet(M + 128, y, W/2 - 140, b, right, {ground:b*.4}); draw.tablet(X + 12, y, W/2 - 140, b, left, {ground:b*.4});
    if (middle) roundel(M, y + b/2, b*.44, middle);
  };
  const stack = (y, b, rows, split) => rows.forEach(([right, left], i) => {
    const gap = split ? 22 : 128, each = b/rows.length - 10, top = y + i*(each + 10);
    draw.tablet(M + gap, top, W/2 - gap - 12, each, right, {ground:each*.5});
    draw.tablet(X + 12, top, W/2 - gap - 12, each, left, {ground:each*.5});
  });
  // 1. Opening cartouches.
  pair(150, 200, 'قَدْ نَرَى تَقَلُّبَ وَجْهِكَ فِي السَّمَاءِ', 'فَلَنُوَلِّيَنَّكَ قِبْلَةً تَرْضَاهَا', ['اللَّهُ', 'رَبِّي']);
  // 2. A broad gold verse in two tiers.
  rules(376, 760);
  ctx.fillStyle = INK; ctx.fillRect(X, 382, W, 372);
  draw.rinceau(draw.roundRect(X, 382, W, 372, 0), [X, 382, W, 372], 124, '#8e5d24', .045);
  draw.tiers(['فَوَلِّ وَجْهَكَ شَطْرَ الْمَسْجِدِ الْحَرَامِ', 'وَسَارِعُوا إِلَى مَغْفِرَةٍ مِنْ رَبِّكُمْ'], M, 568, W - 60, 352, GOLD, 13, 6);
  // 3. Four silver lanterns.
  rules(782, 1326);
  for (let i = 0; i < 4; i++)
    draw.lantern(X + 22 + i*(W - 44)/4, 806, (W - 44)/4 - 26, 496, ['اللَّهُ', 'نُورُ السَّمَاوَاتِ', 'وَالْأَرْضِ'], SILVER);
  // 4. Paired thin cartouches with a roundel between.
  stack(1352, 214, [['قُلْ يَا عِبَادِيَ الَّذِينَ أَسْرَفُوا', 'عَلَى أَنْفُسِهِمْ لَا تَقْنَطُوا'],
    ['مِنْ رَحْمَةِ اللَّهِ إِنَّ اللَّهَ', 'يَغْفِرُ الذُّنُوبَ جَمِيعًا']]);
  roundel(M, 1454, 92, ['اللَّهُ', 'رَبِّي']);
  // 5. The great silver panel.
  rules(1592, 2180);
  {
    const p = draw.cartouche(X + 10, 1606, W - 20, 560, 230);
    ctx.fillStyle = INK; ctx.fill(p);
    draw.tiers([BASMALA, 'لَقَدْ صَدَقَ اللَّهُ رَسُولَهُ الرُّؤْيَا بِالْحَقِّ', 'لَتَدْخُلُنَّ الْمَسْجِدَ الْحَرَامَ إِنْ شَاءَ اللَّهُ آمِنِينَ'],
      M, 1886, W - 250, 520, SILVER, 14, 6);
    draw.stroke(p, SILVER, 13);
    ctx.save(); ctx.translate(M, 1886); ctx.scale(.972, .945); ctx.translate(-M, -1886); draw.stroke(p, GOLD, 5); ctx.restore();
  }
  // From here down the curtain is cut in two leaves.
  stack(2206, 214, [['لِإِيلَافِ قُرَيْشٍ إِيلَافِهِمْ', 'رِحْلَةَ الشِّتَاءِ وَالصَّيْفِ'],
    ['فَلْيَعْبُدُوا رَبَّ هَذَا الْبَيْتِ', 'الَّذِي أَطْعَمَهُمْ مِنْ جُوعٍ']], true);
  for (const s of [-1, 1]) {
    const c = M + s*(W/4 + 5), half = W/4 - 17, cy = 2446 + half;
    ctx.fillStyle = INK; ctx.fillRect(c - half, cy - half, 2*half, 2*half);
    draw.rinceau(draw.roundRect(c - half, cy - half, 2*half, 2*half, 0), [c - half, cy - half, 2*half, 2*half], 128, GOLD, .07);
    const circle = r => { const p = new Path2D(); p.arc(c, cy, r, 0, TAU); return p; };
    ctx.fillStyle = INK; ctx.fill(circle(half - 22));
    const verse = s > 0 ? ['قُلْ هُوَ اللَّهُ أَحَدٌ', 'اللَّهُ الصَّمَدُ'] : ['لَمْ يَلِدْ وَلَمْ يُولَدْ', 'وَلَمْ يَكُنْ لَهُ كُفُوًا أَحَدٌ'];
    verse.forEach((t, i) => draw.ring(t, c, cy, half*.44, half - 38, -(i + 1)*PI + .04, -i*PI - .04, SILVER));
    draw.stroke(circle(half - 22), SILVER, 11); draw.stroke(circle(half*.42), GOLD, 7);
    draw.rosette(c, cy, half*.36, GOLD, 16);
    draw.rule(c - half, cy - half, 2*half, 2*half, SILVER, 8);
  }
  stack(3118, 560, [['وَقُلْ رَبِّ أَدْخِلْنِي', 'مُدْخَلَ صِدْقٍ'], ['وَأَخْرِجْنِي مُخْرَجَ صِدْقٍ', 'وَاجْعَلْ لِي مِنْ لَدُنْكَ'],
    ['سُلْطَانًا نَصِيرًا', 'لَا إِلَٰهَ إِلَّا اللَّهُ'], ['الْمَلِكُ الْحَقُّ الْمُبِينُ', 'مُحَمَّدٌ رَسُولُ اللَّهِ']], true);
  stack(3702, 270, [['صُنِعَتْ هَذِهِ السِّتَارَةُ', 'بِمَكَّةَ الْمُكَرَّمَةِ']], true);
  // Selvedge of both leaves along the cut.
  ctx.fillStyle = INK; ctx.fillRect(M - 16, 2192, 32, h - 2192);
  ctx.fillStyle = SILVER; for (const dx of [-15, 9]) ctx.fillRect(M + dx, 2192, 6, h - 2192);
  stitch(ctx, 2741);
  return texture(ctx, 'Sitara • silver and gold brocade');
}

// Chased gold. Grey is height, from the punched ground to the letters.
const LOW = '#2c2c2c', MID = '#8c8c8c', HIGH = '#e6e6e6', TOP = '#ffffff';
export const DOOR_NAMES = Object.freeze({
  top:['يَا نَافِعُ', 'يَا مَانِعُ', 'يَا وَاسِعُ'],
  right:['يَا عَالِمُ', 'يَا عَلِيمُ', 'يَا حَلِيمُ', 'يَا عَظِيمُ', 'يَا حَكِيمُ', 'يَا رَحِيمُ'],
  left:['يَا غَنِيُّ', 'يَا مُغْنِي', 'يَا حَمِيدُ', 'يَا مَجِيدُ', 'يَا سُبْحَانُ', 'يَا مُسْتَعَانُ']
});
// Panel centres and sizes on one leaf, metres above its foot.
export const PANELS = Object.freeze({
  star:[.375, .66, .53], record:[.735, .66, .11], fatiha:[1.145, .66, .63],
  lock:[1.575, .66, .15], sun:[2.005, .66, .63], verse:[2.425, .66, .13], arch:[2.815, .66, .57]
});
export function doorFinish() {
  const A = DOOR_ART, n = A.size, S = A.scale, ctx = sheet(n), draw = studio(ctx, {ink:LOW, vine:MID});
  ctx.fillStyle = LOW; ctx.fillRect(0, 0, n, n);
  const field = (x, y, w, h, size, color = MID) => {
    const p = draw.roundRect(x, y, w, h, 0);
    ctx.fillStyle = LOW; ctx.fill(p); draw.rinceau(p, [x, y, w, h], size, color, .085);
  };
  const circle = (x, y, r) => { const p = new Path2D(); p.arc(x, y, r, 0, TAU); return p; };
  const beads = (x, y, r, count, size) => {
    ctx.fillStyle = HIGH;
    for (let i = 0; i < count; i++) { ctx.beginPath(); ctx.arc(x + r*cos(i*TAU/count), y + r*sin(i*TAU/count), size, 0, TAU); ctx.fill(); }
  };
  // Leaves.
  const W = A.width*S, H = A.height*S;
  field(0, 0, W, H, 52, '#6a6a6a');
  const texts = {
    1:{ arch:'اللَّهُ', verses:['بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ', 'ادْخُلُوهَا بِسَلَامٍ آمِنِينَ'], verse:'وَقُلْ رَبِّ أَدْخِلْنِي مُدْخَلَ صِدْقٍ',
      sun:['لَا إِلَٰهَ', 'إِلَّا اللَّهُ'], around:'جَعَلَ اللَّهُ الْكَعْبَةَ الْبَيْتَ الْحَرَامَ قِيَامًا لِلنَّاسِ',
      fatiha:'الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ الرَّحْمَٰنِ الرَّحِيمِ مَالِكِ يَوْمِ الدِّينِ إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ',
      core:['بِسْمِ اللَّهِ', 'الرَّحْمَٰنِ الرَّحِيمِ'], record:['تَشَرَّفَ بِافْتِتَاحِهِ الْمَلِكُ خَالِدُ بْنُ عَبْدِ الْعَزِيزِ آلِ سُعُودٍ', 'فِي الثَّانِي وَالْعِشْرِينَ مِنْ ذِي الْقَعْدَةِ سَنَةَ ١٣٩٩'] },
    '-1':{ arch:'مُحَمَّدٌ', verses:['كَتَبَ رَبُّكُمْ عَلَى نَفْسِهِ الرَّحْمَةَ', 'وَقَالَ رَبُّكُمُ ادْعُونِي أَسْتَجِبْ لَكُمْ'], verse:'وَأَخْرِجْنِي مُخْرَجَ صِدْقٍ',
      sun:['مُحَمَّدٌ', 'رَسُولُ اللَّهِ'], around:'وَاجْعَلْ لِي مِنْ لَدُنْكَ سُلْطَانًا نَصِيرًا',
      fatiha:'اهْدِنَا الصِّرَاطَ الْمُسْتَقِيمَ صِرَاطَ الَّذِينَ أَنْعَمْتَ عَلَيْهِمْ غَيْرِ الْمَغْضُوبِ عَلَيْهِمْ وَلَا الضَّالِّينَ',
      record:['صَنَعَهُ أَحْمَدُ إِبْرَاهِيمَ بَدْرٍ بِمَكَّةَ الْمُكَرَّمَةِ', 'صَمَّمَهُ مُنِيرٌ الْجُنْدِيُّ'] }
  };
  for (const s of [-1, 1]) {
    const t = texts[s], cx = (A.width/2 + s*A.width/4)*S, y = v => H - v*S;
    const cell = ([v, w, h]) => [cx - w*S/2, y(v + h/2), w*S, h*S];
    // Arched head panel round the great roundel.
    {
      const [x, top, w, h] = cell(PANELS.arch), r = h*.29, cy = top + h*.60;
      field(x, top, w, h, 50);
      const arch = new Path2D();
      arch.moveTo(x + 12, top + h); arch.lineTo(x + 12, top + h*.42);
      arch.bezierCurveTo(x + 14, top + h*.12, cx - w*.2, top + h*.12, cx, top + 6);
      arch.bezierCurveTo(cx + w*.2, top + h*.12, x + w - 14, top + h*.12, x + w - 12, top + h*.42);
      arch.lineTo(x + w - 12, top + h); draw.stroke(arch, HIGH, 9);
      ctx.fillStyle = LOW; ctx.fill(circle(cx, cy, r + 9));
      draw.stroke(circle(cx, cy, r + 5), HIGH, 8); beads(cx, cy, r - 7, 40, 3.2);
      draw.script(t.arch, cx, cy, r*1.42, r*1.36, TOP, 5);
      t.verses.forEach((line, i) => draw.script(line, cx, top + h*(i ? .94 : .215), w*(i ? .80 : .60), h*.115, TOP, 6));
    }
    {
      const [x, top, w, h] = cell(PANELS.verse);
      ctx.fillStyle = LOW; ctx.fillRect(x, top, w, h);
      draw.tablet(x + 4, top + 4, w - 8, h - 8, t.verse, {color:TOP, edge:HIGH, ground:0, fill:.86});
    }
    // Sun disc: rays, a ring of text, and the shahada at the centre.
    for (const [key, line, core] of [['sun', t.around, t.sun], ['fatiha', t.fatiha, t.core]]) {
      const [x, top, w, h] = cell(PANELS[key]), cy = top + h/2, r = .272*S;
      field(x, top, w, h, 58);
      ctx.fillStyle = LOW; ctx.fill(circle(cx, cy, r + 6));
      if (key === 'sun') for (let i = 0; i < 32; i++) draw.leaf(cx + r*.44*cos(i*TAU/32), cy + r*.44*sin(i*TAU/32), i*TAU/32, r*.17, HIGH);
      draw.ring(line, cx, cy, r*(key === 'sun' ? .63 : .50), r*.95, -TAU + .05, -.05, TOP);
      draw.stroke(circle(cx, cy, r), HIGH, 8);
      draw.stroke(circle(cx, cy, r*(key === 'sun' ? .62 : .48)), HIGH, 5);
      draw.stroke(circle(cx, cy, r*.42), HIGH, 6); beads(cx, cy, r*.385, 36, 2.6);
      if (core) draw.tiers(core, cx, cy, r*.62, r*.56, TOP, 4);
      else draw.rosette(cx, cy, r*.34, HIGH, 16);
    }
    field(...cell(PANELS.lock), 42);
    {
      const [x, top, w, h] = cell(PANELS.record);
      ctx.fillStyle = LOW; ctx.fillRect(x, top, w, h);
      draw.tiers(t.record, cx, top + h/2, w*.94, h*.92, TOP, 3);
    }
    {
      const [x, top, w, h] = cell(PANELS.star), cy = top + h/2;
      field(x, top, w, h, 62);
      const q = .205*S, star = new Path2D();
      for (let i = 0; i < 16; i++) {
        const a = i*TAU/16, d = q*(i%2 ? .765 : 1);
        star[i ? 'lineTo' : 'moveTo'](cx + d*sin(a), cy - d*cos(a));
      }
      star.closePath(); ctx.fillStyle = LOW; ctx.fill(star);
      draw.rinceau(star, [cx - q, cy - q, 2*q, 2*q], 46, MID, .09);
      draw.rosette(cx, cy, q*.5, HIGH, 16);
    }
  }
  // Splayed jambs with six roundels each, and the lintel with three.
  const roundel = (x, y, name) => {
    const r = .128*S;
    ctx.fillStyle = LOW; ctx.fill(circle(x, y, r + 7));
    draw.stroke(circle(x, y, r), HIGH, 7); beads(x, y, r - 11, 34, 2.8);
    draw.script(name, x, y, r*1.42, r*1.05, TOP, 5);
  };
  const jamb = ([x], names) => {
    const w = A.splay*S;
    field(x, 0, w, n, 74);
    ctx.fillStyle = HIGH; for (const dx of [6, 16, w - 20, w - 10]) ctx.fillRect(x + dx, 0, 4, n);
    names.forEach((name, i) => roundel(x + w/2, (A.top - medallion(5 - i))*S, name));
  };
  jamb(A.right, DOOR_NAMES.right); jamb(A.left, DOOR_NAMES.left);
  ctx.save(); ctx.translate(A.lintel[0], n); ctx.rotate(-PI/2);
  field(0, 0, n, A.splay*S, 74);
  ctx.fillStyle = HIGH; for (const dy of [6, 16, A.splay*S - 20, A.splay*S - 10]) ctx.fillRect(0, dy, n, 4);
  DOOR_NAMES.top.forEach((name, i) => roundel(n/2 + (i - 1)*.60*S, A.splay*S/2, name));
  ctx.restore();
  // Inscription along the cheeks of the Mizab.
  {
    const [x, y, w, h] = A.spout;
    ctx.fillStyle = MID; ctx.fillRect(x, y - 8, w, h + 16);
    ctx.fillStyle = LOW; ctx.fillRect(x, y + 12, w, h - 24);
    draw.script('بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ جُدِّدَ هَذَا الْمِيزَابُ فِي عَهْدِ الْمَلِكِ فَهْدِ بْنِ عَبْدِ الْعَزِيزِ', x + w/2, y + h/2, w*.95, h*.72, TOP, 3);
  }
  return chased('Bab al-Kaaba • chased gold', ctx, {low:[176,118,42], high:[255,214,126], polish:[.40,.20], strength:3.4});
}
// Height of the roundels on the jambs, above the threshold.
export function medallion(i) { return .31 + i*.545; }
