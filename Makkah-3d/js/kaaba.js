import * as THREE from 'three';
import { configure, surface, metal as brushedMetal, setCourtyardProbe } from './textures.js';
import { finishInstances } from './instances.js';
import { stanchions, STANCHION_HEIGHT } from './fittings.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Stage 1 coordinates in metres. In the local frame the door faces -Z,
// the Black Stone is at (+X,-Z), and the Hijr faces the -X wall.
export const KAABA = Object.freeze({
  width: 12.04, depth: 10.18, height: 13.1, yaw: THREE.MathUtils.degToRad(9)
});
const X = KAABA.width / 2, Z = KAABA.depth / 2, H = KAABA.height;
const BASE = .64, DOOR_X = 2.38, THRESHOLD = 2.05;
const HIJR = Object.freeze({ x: -X - 1.78, radius: 5.68, thickness: .90, height: 1.32 });
const MAQAM = Object.freeze({ x: 1.72, z: -15.3, radius: .855, height: 3.45 });
// Low rope barriers in precinct coordinates. The closed ring surrounds the
// Maqam. Each Hijr entrance keeps a clear lane at least 1.6 m wide. Ropes lean
// in towards the mouth so anyone circling outside slides past, not into a pocket.
const MAQAM_RING = 1.82;
const BARRIERS = Object.freeze([
  {closed:true, points:Array.from({length:10},(_,i)=>{
    const a=(i+.5)*Math.PI/5;
    return [MAQAM.x+MAQAM_RING*Math.sin(a),MAQAM.z+MAQAM_RING*Math.cos(a)];
  })},
  ...[-1,1].flatMap(s=>[
    {points:[[-8.08,s*6.55],[-8.00,s*7.55],[-7.74,s*8.48]]},
    {points:[[-5.94,s*6.32],[-5.96,s*7.38],[-6.10,s*8.38]]}
  ])
]);
const PI = Math.PI, TAU = 2 * PI, V = THREE.Vector3;
const { sin, cos, abs, max, min, hypot } = Math;
const SIZE = 2048;
const GOLD = '#ffc456', PALE = '#ffe59b', SILVER = '#f1f4f7', INK = '#09090c';

function randomSource(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
}
function canvas2d(size = SIZE) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c.getContext('2d', { willReadFrequently: true });
}
function texture(ctx, name, color = true) {
  const t = new THREE.CanvasTexture(ctx.canvas);
  t.name = name;
  configure(t, color);
  return t;
}

// Preserve Arabic joining and bidirectional shaping by drawing complete
// phrases. These selections evoke the cloth, not a dated epigraphic survey.
function script(ctx, text, x, y, w, h, color = GOLD, tilt = 0) {
  ctx.save();
  ctx.direction = 'rtl';
  ctx.font = 'bold 140px "Noto Naskh Arabic", "Traditional Arabic", "Geeza Pro", "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const m = ctx.measureText(text);
  const ascent = m.actualBoundingBoxAscent, descent = m.actualBoundingBoxDescent;
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.scale(w / max(1, m.width), h / max(1, ascent + descent));
  ctx.fillStyle = color;
  if (color === GOLD || color === SILVER) {
    ctx.strokeStyle = '#120e08';
    ctx.lineWidth = 4;
    ctx.strokeText(text,0,(ascent-descent)*.5);
  }
  ctx.fillText(text, 0, (ascent - descent) * .5);
  ctx.restore();
}

function weaveMaps() {
  const ctx = canvas2d();
  ctx.fillStyle = '#383838';
  ctx.fillRect(0,0,SIZE,SIZE);
  const lines = ['لَا إِلَٰهَ إِلَّا اللَّهُ', 'مُحَمَّدٌ رَسُولُ اللَّهِ',
    'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ', 'سُبْحَانَ اللَّهِ الْعَظِيمِ'];
  // Continuous chevrons on a 4 x 4 repeat. The varying thread direction
  // changes the slope response in the normal reconstruction.
  for (let j = -1; j <= 4; j++) {
    for (let i = -1; i <= 4; i++) {
      const x = i * 512, y = j * 512;
      for (const d of [-1,1]) {
        for (const [dy,width] of [[0,10],[18,4],[174,6],[193,13],[218,4],[482,7]]) {
          ctx.strokeStyle = '#999999';
          ctx.lineWidth = width;
          ctx.beginPath(); ctx.moveTo(x,y+dy); ctx.lineTo(x+d*256,y+dy+159); ctx.stroke();
        }
        script(ctx, lines[(j + (d < 0 ? 5 : 4)) % 4], x+d*128, y+176,
          262, 124, '#bdbdbd', d * .553);
        script(ctx, 'اللَّهُ', x+d*128, y+427, 135, 120, '#a6a6a6', d*.553);
      }
      script(ctx, 'يَا حَيُّ', x, y+372, 98, 106, '#a6a6a6');
      script(ctx, 'يَا قَيُّومُ', x+256, y+472, 111, 100, '#aaa');
    }
  }
  const image = ctx.getImageData(0,0,SIZE,SIZE), pixels = image.data;
  const rand = randomSource(721);
  // Keep the exact jacquard lettering and chevrons. The thread tint
  // supplies the fibre direction to the shared silk relief generator.
  for (let y = 0, k = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++, k += 4) {
      const thread = (((x+y)&3)<2 ? 9 : -9) + (rand()-.5)*19;
      const tone = 72 + .82*(pixels[k]+thread);
      pixels[k]=tone; pixels[k+1]=tone; pixels[k+2]=tone+3;
    }
  }
  ctx.putImageData(image,0,0);
  const map = texture(ctx, 'Kiswah • woven silk');
  map.repeat.setScalar(1 / 1.84);
  return map;
}

// Canvas embroidery tools, in atlas pixels. Borders are built out of
// alternating chain stitches, leaves and concentric couched threads.
function embroidery(ctx) {
  function line(path, color = GOLD, width = 4) {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke(path);
  }
  function frame(x,y,w,h,r = 0, color = GOLD, width = 5) {
    const p = new Path2D();
    p.roundRect(x,y,w,h,r);
    line(p,color,width);
  }
  function flower(x,y,r,color = GOLD,n = 12) {
    ctx.save(); ctx.translate(x,y);
    ctx.strokeStyle = color; ctx.lineWidth = max(1.5,r * .05);
    for (let i=0; i<n; i++) {
      ctx.rotate(TAU/n);
      ctx.beginPath(); ctx.ellipse(0,r*.57,r*.145,r*.41,0,0,TAU); ctx.stroke();
    }
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(0,0,r*.15,0,TAU); ctx.fill();
    ctx.restore();
  }
  function chain(x,y,w,h, count) {
    const step = w/count;
    for (let i=0; i<count; i++) {
      ctx.save(); ctx.translate(x+(i+.5)*step,y);
      for (const side of [-1,1]) {
        ctx.beginPath(); ctx.ellipse(0,0,step*.6,h*.24,side*.42,0,TAU);
        ctx.strokeStyle = side > 0 ? PALE : GOLD; ctx.lineWidth = max(2,h*.104); ctx.stroke();
      }
      ctx.restore();
    }
  }
  function arabesque(x,y,w,h) {
    ctx.save(); ctx.translate(x,y);
    const count = Math.ceil(w/(h*.67)), step=w/count;
    ctx.strokeStyle='#95602c'; ctx.lineWidth=max(1.4,h*.012);
    for (let i=0;i<count;i++) {
      ctx.beginPath();
      const a=step*i;
      ctx.moveTo(a,h*.5);
      ctx.bezierCurveTo(a+step*.24,h*.08,a+step*.76,h*.94,a+step,h*.5);
      ctx.stroke();
      for (const side of [-1,1]) {
        ctx.beginPath();
        ctx.ellipse(a+step*.5,h*(.5+side*.231),step*.48,h*.13,side*.38,0,TAU);
        ctx.stroke();
        ctx.fillStyle='#c28c45';
        ctx.beginPath(); ctx.arc(a+step*.5,h*(.5+side*.23),h*.026,0,TAU); ctx.fill();
      }
    }
    ctx.restore();
  }
  function tablet(x,y,w,h,text,color = GOLD) {
    const r = h*.38;
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.roundRect(x,y,w,h,r); ctx.fill();
    arabesque(x+h*.39,y+16,w-h*.78,h-32);
    frame(x,y,w,h,r,color,6);
    frame(x+10,y+10,w-20,h-20,r-7,color,2.5);
    for (const dx of [h*.27,w-h*.27]) flower(x+dx,y+h*.5,h*.135,color,8);
    script(ctx,text,x+w*.5,y+h*.5,w-h*.94,h*.79,color);
  }
  function drop(x,y,w,h, silver = false) {
    ctx.save(); ctx.translate(x,y); ctx.scale(w/400,h/600);
    const c = silver ? SILVER : GOLD;
    const shape = new Path2D('M0 12 C18 62 84 95 70 147 C218 237 251 482 0 587 C-251 482 -218 237 -70 147 C-84 95 -18 62 0 12Z');
    ctx.fillStyle = INK; ctx.fill(shape); line(shape,c,10);
    ctx.translate(0,36); ctx.scale(.90,.89); line(shape,c,5);
    flower(0,110,30,c,8);
    script(ctx,'اللَّهُ',0,242,166,152,c);
    script(ctx,'أَكْبَرُ',0,402,215,146,c);
    flower(0,512,18,c,8);
    ctx.restore();
  }
  function square(x,y,w) {
    ctx.save(); ctx.translate(x,y); ctx.scale(w/800,w/800);
    for (let k=0; k<4; k++) {
      frame(12+k*9,12+k*9,776-k*18,776-k*18,4,GOLD,k%2 ? 3 : 7);
      flower(112,112,66);
      ctx.translate(800,0); ctx.rotate(PI/2);
    }
    for (const r of [185,199,329,339,356]) {
      const p=new Path2D(); p.arc(400,400,r,0,TAU); line(p,GOLD,5);
    }
    for (let k=0; k<24; k++) {
      const a=k*TAU/24;
      flower(400+262*cos(a),400+262*sin(a),54,GOLD,8);
    }
    script(ctx,'اللَّهُ',400,391,268,239,SILVER);
    ctx.restore();
  }
  return { frame, flower, chain, tablet, drop, square };
}

const REGIONS = {
  beltA:[0,0,2048,316], beltB:[0,326,2048,316],
  panel:[8,660,1560,354], corner:[8,1050,950,950],
  drop:[982,1040,644,972], qandil:[1640,1040,396,608]
};

// A seeded fine relief on the metallic threads breaks up uniform highlights.
function stitch(ctx) {
  const rand = randomSource(915);
  const image=ctx.getImageData(0,0,SIZE,SIZE), data=image.data;
  for (let y=0,k=0;y<SIZE;y++) {
    for (let x=0;x<SIZE;x++,k+=4) {
      if (data[k]<35) continue;
      const f=.83 + rand()*.26 + ((x+y)%4<2 ? .052 : -.052);
      data[k]*=f; data[k+1]*=f; data[k+2]*=f;
    }
  }
  ctx.putImageData(image,0,0);
}

function ornamentMap() {
  const ctx = canvas2d();
  const { frame,chain,tablet,square,drop } = embroidery(ctx);
  ctx.fillStyle = INK; ctx.fillRect(0,0,SIZE,647); ctx.fillRect(15,1057,936,936);
  const inscriptions = [
    'إِنَّ أَوَّلَ بَيْتٍ وُضِعَ لِلنَّاسِ لَلَّذِي بِبَكَّةَ مُبَارَكًا وَهُدًى لِلْعَالَمِينَ',
    'فِيهِ آيَاتٌ بَيِّنَاتٌ مَقَامُ إِبْرَاهِيمَ وَمَنْ دَخَلَهُ كَانَ آمِنًا'
  ];
  for (const [i,y] of [0,326].entries()) {
    for (const offset of [5,12,50,58,258,266,304,311])
      frame(-8,y+offset,2064,1,0,GOLD,3);
    for (const offset of [31,285]) chain(0,y+offset,2048,34,48);
    tablet(133,y+68,1782,180,inscriptions[i]);
    drop(68,y+68,120,180);
    drop(1980,y+68,120,180);
  }
  tablet(20,674,1534,324,'لَا إِلَٰهَ إِلَّا اللَّهُ مُحَمَّدٌ رَسُولُ اللَّهِ');
  square(15,1057,936);
  drop(1304,1048,636,950);
  drop(1838,1048,390,597);
  stitch(ctx);
  return texture(ctx,'Hizam • Qandil • plaques');
}

function curtainMap() {
  const ctx = canvas2d();
  ctx.scale(1,.5);
  ctx.fillStyle = INK; ctx.fillRect(0,0,SIZE,4096);
  const { frame, flower, chain, tablet, drop, square } = embroidery(ctx);
  for (const i of [10,24,82,96,112]) frame(i,i,2048-2*i,4096-2*i,4,GOLD,6);
  for (const y of [53,4043]) chain(54,y,1940,54,34);
  for (const x of [53,1995]) {
    ctx.save(); ctx.translate(x,54); ctx.rotate(PI/2); chain(0,0,3988,54,68); ctx.restore();
  }
  tablet(143,139,1762,257,'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ');
  tablet(143,420,1762,286,'وَإِذْ جَعَلْنَا الْبَيْتَ مَثَابَةً لِلنَّاسِ وَأَمْنًا');
  for (let i=0;i<4;i++) {
    drop(365+i*440,719,386,539,true);
    flower(365+i*440,1292,34);
  }
  tablet(141,1350,1766,226,'وَاتَّخِذُوا مِنْ مَقَامِ إِبْرَاهِيمَ مُصَلًّى');
  frame(141,1604,1766,618,98,GOLD,12);
  frame(157,1620,1734,586,92,SILVER,5);
  script(ctx,'وَقُلْ رَبِّ أَدْخِلْنِي مُدْخَلَ صِدْقٍ',1024,1772,1628,243,SILVER);
  script(ctx,'وَأَخْرِجْنِي مُخْرَجَ صِدْقٍ',1024,2050,1628,246,SILVER);
  tablet(145,2250,1758,225,'وَاجْعَلْ لِي مِنْ لَدُنْكَ سُلْطَانًا نَصِيرًا');
  for (const x of [140,1048]) {
    square(x,2512,860);
    for (let j=0;j<3;j++) {
      tablet(x+8,3392+188*j,842,168,['يَا حَيُّ يَا قَيُّومُ','يَا رَحْمَٰنُ يَا رَحِيمُ','اللَّهُ أَكْبَرُ'][j]);
    }
  }
  stitch(ctx);
  return texture(ctx,'Sitara • silver and gold brocade');
}

// A small HDR light probe for polished metal and glass. The bright ground,
// recessed arcade openings, high sky and sun give distinct reflections even
// before the surrounding riwaq is modelled. Three prefilters this once.
function courtyardProbe() {
  const w = 1024, h = 512;
  const data = new Uint16Array(w*h*4);
  const half = THREE.DataUtils.toHalfFloat;
  for (let j=0,k=0;j<h;j++) {
    const a = (j/h-.5)*PI, y = sin(a);
    for (let i=0;i<w;i++) {
      const phi = (i/w-.5)*TAU;
      const opening = abs(sin(phi*26));
      const depth = y < .135 + .087*Math.sqrt(max(0,1-opening*opening)) && opening < .94;
      const wall = y > -.19 && y < .32;
      const ground = .78 + .62*cos(7*phi + 3*y) + .18*sin(13*phi);
      const light = wall ? (depth ? .021 : .85) : y < 0 ? max(.11,ground) : 1.07 - .79*y;
      const highlight = 23 * max(0,cos(a)*cos(phi+2.22)*.788+y*.615)**144;
      const bounce = .84 + .16*cos(8*phi);
      data[k++] = half(light*bounce + highlight);
      data[k++] = half(light*(wall ? .86 : .99) + highlight*.85);
      data[k++] = half(light*(wall ? .72 : y > 0 ? 1.44 : .98) + highlight*.68);
      data[k++] = half(1);
    }
  }
  const t = new THREE.DataTexture(data,w,h,THREE.RGBAFormat,THREE.HalfFloatType);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

// Clear at normal incidence and mirror-like at the rim. `transmission` would
// make Three.js render the whole site a second time, so blend by Fresnel.
function crystal(envMap) {
  const glass = new THREE.MeshPhysicalMaterial({
    color:0xe4f1f3,roughness:.06,envMap,envMapIntensity:1.8,transparent:true,
    opacity:1,depthWrite:false,clearcoat:1,clearcoatRoughness:.04,ior:1.51
  });
  glass.customProgramCacheKey = () => 'crystal';
  glass.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float rimGlass = 1. - abs(dot(normal, normalize(vViewPosition)));
      diffuseColor.a = clamp(.09 + .78 * pow(rimGlass, 3.2) + .30 * dot(reflectedLight.directSpecular, vec3(.333)), 0., .92);
      #include <opaque_fragment>`);
  };
  return glass;
}

function materials() {
  const envMap = courtyardProbe();
  setCourtyardProbe(envMap);
  // Derive the silk finish from the original hand-authored jacquard.
  const weave = weaveMaps();
  const cloth = surface('silk', weave);
  const silk = new THREE.MeshPhysicalMaterial({
    name:'Kiswah • charcoal silk', color:0x34343c, ...cloth,
    envMap, envMapIntensity:.85, sheen:.85, sheenColor:0x2c303a,
    sheenRoughness:.55, side:THREE.DoubleSide,
    // Faint light scattered inside the weave. It keeps shaded faces above the
    // ACES toe and is far too weak to read as a glow.
    emissive:0x222228, emissiveMap:cloth.map
  });
  // The weave map averages .18 on its ground, so this tint gives a ground
  // albedo of #121216 with the jacquard about four times lighter.
  silk.normalScale.setScalar(1.9);
  function brocade(map) {
    const mat = new THREE.MeshStandardMaterial({
      name:map.name, ...surface('brocade',map), envMap, envMapIntensity:1.02,
      side:THREE.DoubleSide, alphaTest:.34
    });
    // The ORM map stores about .285 on the laid thread and 1 on its metal
    // channel. This scale gives fully metallic gold at a roughness of .24.
    mat.roughness = .85;
    mat.normalScale.setScalar(1.35);
    // Suppress filtered metal coverage on the black backing, even when a
    // distant mip contains both yarn and thread. Keep the existing mask UVs.
    mat.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <metalnessmap_fragment>', `
          #include <metalnessmap_fragment>
          metalnessFactor *= smoothstep(.006, .065, diffuseColor.r);
          diffuseColor.rgb *= 1. + .36 * metalnessFactor;
        `);
    };
    return mat;
  }
  const metal = (color,roughness=.24,metalness=.92) =>
    new THREE.MeshStandardMaterial({color,...brushedMetal(roughness,metalness,.82)});
  return {
    silk, embroidery: brocade(ornamentMap()), sitara: brocade(curtainMap()),
    gold: metal(0xedb450,.186), brass: metal(0xb97a37,.33), line: metal(0x805129,.39),
    // Cast silver under a thin lacquer. The coat keeps a tight highlight
    // over the softer, hand-worked body.
    silver: new THREE.MeshPhysicalMaterial({color:0xe6e9ee,...brushedMetal(.24,.98,1.05),
      clearcoat:1,clearcoatRoughness:.07}),
    polished: new THREE.MeshPhysicalMaterial({color:0xf0b84e,...brushedMetal(.20,.97,1.1),
      clearcoat:.8,clearcoatRoughness:.10}), bronze: metal(0x57351c,.39),
    stone: new THREE.MeshPhysicalMaterial({color:0x1b1413,roughness:.27,envMap,envMapIntensity:.42,
      clearcoat:.9,clearcoatRoughness:.12}),
    basalt: new THREE.MeshStandardMaterial({color:0xa48a70,roughness:.60,envMap,envMapIntensity:.25}),
    footprint: new THREE.MeshStandardMaterial({name:'Maqam footprint glow',color:0x5e4528,roughness:.5,side:THREE.DoubleSide,
      emissive:0xffb65e,emissiveIntensity:1.15}), recess: new THREE.MeshStandardMaterial({color:0x080709}),
    marble: new THREE.MeshStandardMaterial({...surface('slab'),envMap,envMapIntensity:.135}),
    granite: new THREE.MeshStandardMaterial({...surface('granite'),color:0x656166,envMap,envMapIntensity:.24}),
    joint: new THREE.MeshStandardMaterial({color:0x80776c,roughness:.65}),
    glass: crystal(envMap),
    lamp: new THREE.MeshStandardMaterial({color:0xffefbb,emissive:0xffdc94,emissiveIntensity:3.8})
  };
}

// Build each architectural element in its own coordinate frame. Bake static
// parts sharing a material into one mesh per element to bound draw calls.
function group(parent,name,x=0,y=0,z=0,yaw=0) {
  const root = new THREE.Group();
  root.position.set(x,y,z); root.rotation.y = yaw; root.name = name;
  parent.add(root);
  return root;
}
function put(parent,geo,mat,x=0,y=0,z=0) {
  const m = new THREE.Mesh(geo,mat);
  m.position.set(x,y,z);
  m.castShadow = !mat.transparent;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
function box(g,m,w,h,d,x,y,z,bevel=0) {
  return put(g,bevel ? new RoundedBoxGeometry(w,h,d,2,bevel) :
    new THREE.BoxGeometry(w,h,d),m,x,y,z);
}
function cylinder(g,m,r0,r1,h,x,y,z,n=40) {
  return put(g,new THREE.CylinderGeometry(r1,r0,h,n),m,x,y,z);
}
function bead(g,m,r,x,y,z) {
  return put(g,new THREE.SphereGeometry(r,r<.06?9:20,r<.06?6:12),m,x,y,z);
}
function loop(g,m,r,t,x,y,z,n=32) {
  return put(g,new THREE.TorusGeometry(r,t,t<.009?5:8,n),m,x,y,z);
}
function turned(g,m,profile,n=48) {
  return put(g,new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),n),m);
}
function wire(g,m,points,r,segments=24) {
  const path = new THREE.CatmullRomCurve3(points.map(p=>new V(...p)));
  return put(g,new THREE.TubeGeometry(path,segments,r,6,false),m);
}
function batch(root, keepIndices = false) {
  root.updateWorldMatrix(true,true);
  const inverse = root.matrixWorld.clone().invert(), buckets = new Map();
  root.traverse(node => {
    if (!node.isMesh || node.isInstancedMesh || node.material.transparent) return;
    if (!buckets.has(node.material)) buckets.set(node.material,[]);
    buckets.get(node.material).push(node);
  });
  for (const [mat,nodes] of buckets) {
    if (nodes.length < 2) continue;
    const parts = nodes.map(node => {
      const geo = !keepIndices && node.geometry.index ?
        node.geometry.toNonIndexed() : node.geometry.clone();
      geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse,node.matrixWorld));
      node.removeFromParent();
      node.geometry.dispose();
      return geo;
    });
    const joined = mergeGeometries(parts);
    if (!joined) throw new Error('Incompatible geometry in ' + root.name);
    put(root,joined,mat).name = mat.name || root.name;
    parts.forEach(p => p.dispose());
  }
  // All transforms have been baked into the merged meshes.
  for (const node of [...root.children]) {
    if (node.isGroup && !node.children.length) node.removeFromParent();
  }
}

// General parametric patch, U right, V upward. Atlas rectangles are measured
// from the top left. UV coordinates can also be supplied directly in metres.
function patch(g,m,nx,ny,sample,region) {
  const positions=[], uv=[], indices=[];
  for (let j=0;j<=ny;j++) {
    for (let i=0;i<=nx;i++) {
      const u=i/nx,v=j/ny;
      const [x,y,z,s=u,t=v] = sample(u,v);
      positions.push(x,y,z);
      if (region) {
        const [left,top,w,h] = region;
        uv.push((left+s*w)/SIZE,1-(top+(1-t)*h)/SIZE);
      } else uv.push(s,t);
      if (i && j) {
        const a=j*(nx+1)+i, b=a-nx-1;
        indices.push(b-1,b,a, b-1,a,a-1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return put(g,geometry,m);
}

// Use the same deformation for the lit mesh, its reflection and its shadow.
// The three traveling harmonics are .34, .52 and .73 Hz. Their weights sum
// to one, so the peak displacement stays bounded even when phases align.
function windMaterial(base, time, curtain = false) {
  const surface = base.clone();
  surface.name = base.name;
  const depth = new THREE.MeshDepthMaterial({
    map: base.map, alphaTest: base.alphaTest, side: base.side,
    depthPacking: THREE.RGBADepthPacking
  });
  const windGLSL = `
    uniform float uClothTime;
    attribute vec4 windPin;

    vec3 clothDisplacement(vec2 p) {
      // These wave vectors are in radians per metre in the plane of the cloth.
      vec3 kx = ${curtain ? 'vec3(1.44, -2.01, .82)' : 'vec3(.91, -1.27, .58)'};
      vec3 ky = ${curtain ? 'vec3(.66, .91, -.57)' : 'vec3(.72, .38, -.88)'};
      vec3 phase = kx * p.x + ky * p.y + windPin.w * vec3(1., .57, -1.3)
                 - (6.2831853 * uClothTime) * vec3(.34, .52, .73);
      vec3 weight = vec3(.58, .28, .14);
      vec3 slope = weight * cos(phase);
      float ripple = ${curtain ? '.022' : '.010'};
      float offset = ${curtain ? '.032' : '.025'} + ripple * dot(weight, sin(phase));
      vec2 gradient = windPin.yz * offset
                    + windPin.x * ripple * vec2(dot(slope, kx), dot(slope, ky));
      return vec3(windPin.x * offset, gradient);
    }
  `;

  function addWind(shader) {
    shader.uniforms.uClothTime = time;
    shader.vertexShader = windGLSL + shader.vertexShader
      .replace('#include <uv_vertex>', `
        #include <uv_vertex>
        vec3 clothWind = clothDisplacement(position.xy);
      `)
      .replace('#include <beginnormal_vertex>', `
        #include <beginnormal_vertex>
        // Inverse transpose of (x,y,z) -> (x,y,z + offset(x,y)).
        objectNormal.xy -= objectNormal.z * clothWind.yz;
      `)
      .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        transformed.z += clothWind.x;
      `);
  }
  surface.onBeforeCompile = shader => {
    base.onBeforeCompile(shader);
    addWind(shader);
  };
  depth.onBeforeCompile = addWind;
  const key = curtain ? 'sitara-wind' : 'kiswah-wind';
  surface.customProgramCacheKey = () => key + ':' + base.customProgramCacheKey();
  depth.customProgramCacheKey = () => key;
  return { surface, depth };
}

// A smooth attachment ramp and its derivative. Bake the fabric constraints
// once so each frame only changes a shared time uniform.
function attachmentRamp(distance, width) {
  const t = THREE.MathUtils.clamp(distance / width, 0, 1);
  return [t * t * (3 - 2 * t), 6 * t * (1 - t) / width];
}

function wallPins(x, y, halfWidth, doorX) {
  const [edge, edgeSlope] = attachmentRamp(halfWidth - abs(x) - .04, 1.14);
  const [hem, hemSlope] = attachmentRamp(y - BASE - .045, 1.15);
  const [top, topSlope] = attachmentRamp(9.22 - y, 2.42);
  const heightWeight = hem * top;
  const heightSlope = hemSlope * top - hem * topSlope;
  const weight = edge * heightWeight;
  const dx = -Math.sign(x) * edgeSlope * heightWeight;
  const dy = edge * heightSlope;
  if (doorX === undefined) return [weight, dx, dy];

  // Hold the opening against its recessed frame while the cloth around it moves.
  const horizontal = x - THREE.MathUtils.clamp(x, doorX - 1.04, doorX + 1.04);
  const vertical = y - THREE.MathUtils.clamp(y, THRESHOLD, THRESHOLD + 3.64);
  const distance = hypot(horizontal, vertical);
  if (distance === 0) return [0, 0, 0];
  const [opening, openingSlope] = attachmentRamp(distance - .025, .50);
  return [
    weight * opening,
    dx * opening + weight * openingSlope * horizontal / distance,
    dy * opening + weight * openingSlope * vertical / distance
  ];
}

function pinWind(mesh, wind, pins, phase) {
  const geometry = mesh.geometry;
  const positions = geometry.attributes.position;
  const data = new Float32Array(positions.count * 4);
  for (let i = 0; i < positions.count; i++) {
    const [weight, dx, dy] = pins(positions.getX(i), positions.getY(i));
    data.set([weight, dx, dy, phase], i * 4);
  }
  geometry.setAttribute('windPin', new THREE.BufferAttribute(data, 4));
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius += .054;
  mesh.customDepthMaterial = wind.depth;
}

function buildFace(parent,m,width,depth,yaw,isFront,wind) {
  const g = group(parent, isFront ? 'Northeast • door wall' : 'Kiswah face',0,0,0,yaw);
  const a=width/2, z=depth/2, door=-DOOR_X;
  const cloth = group(g,'Silk and embroidery',0,0,z);
  const stonework = group(g,'Stonework and attachments');
  // Drape is constrained at the corners, hem, attachment band and roof.
  function fold(x,y) {
    const edge = min(1,max(0,(a-abs(x))*2.25));
    const weight = min(1,abs(y-9.7)*.68,abs(y-BASE)*.92,(H-y)*1.8);
    const q = x+.033*sin(y*1.13+x)+.044*sin(3*x+y*.6);
    const pleat = .43*sin(q*11.3+y*.24)+.25*sin(q*18.27)+.22*sin(q*6.8-y*.31)
      +.10*cos(q*31.4);
    return edge * weight * (.048 + .047 * pleat) * (y>9.7 ? .41 : 1);
  }
  function panel(x0,x1,y0,y1) {
    patch(cloth,wind.silk.surface,Math.ceil((x1-x0)*16),Math.ceil((y1-y0)*3.6),(u,v)=>{
      const x=x0+(x1-x0)*u, y=y0+(y1-y0)*v;
      return [x,y,fold(x,y),x,y];
    });
  }
  // There is no fabric or infill across the door opening.
  if (isFront) {
    panel(-a,door-1.04,BASE,H); panel(door+1.04,a,BASE,H);
    panel(door-1.04,door+1.04,BASE,THRESHOLD);
    panel(door-1.04,door+1.04,THRESHOLD+3.64,H);
  } else panel(-a,a,BASE,H);

  function motif(name,x,y,w,h) {
    patch(cloth,wind.embroidery.surface,max(12,Math.ceil(w*18)),max(8,Math.ceil(h*6)),(u,v)=>{
      const px=x+(u-.5)*w, py=y+(v-.5)*h;
      return [px,py,.034+fold(px,py)];
    },REGIONS[name]);
  }
  motif('beltB',-a/2,9.78,a,1.01);
  motif('beltA', a/2,9.78,a,1.01);
  for (const side of [-1,1]) {
    if (side < 0) motif('corner',side*(a-.47),8.43,.84,.84);
    motif('qandil',side*(a-(side<0 ? 1.28 : .60)),8.45,.51,.74);
    if (side < 0) for (let i=0;i<5;i++) motif('drop',side*(a-.42),7.18-i*1.17,.57,.86);
  }
  if (isFront) {
    motif('panel',2.38,8.43,3.66,.78);
    motif('qandil',.07,8.45,.51,.74);
  } else {
    const span=(width-3.55)*.5;
    for (const s of [-1,1]) motif('panel',.32+s*(span*.5+.38),8.43,span,.76);
    motif('qandil',.32,8.45,.50,.74);
  }
  batch(cloth, true);
  const pins = (x, y) => wallPins(x, y, a, isFront ? door : undefined);
  for (const mesh of cloth.children) {
    const material = mesh.material === wind.silk.surface ? wind.silk : wind.embroidery;
    pinWind(mesh, material, pins, yaw);
  }

  // Fine horizontal edging stands proud of the Hizam.
  for (const y of [9.28,10.28]) {
    box(stonework,m.gold,width+.032,.018,.022,0,y,z+.056,.005);
    box(stonework,m.brass,width+.030,.007,.016,0,y+(y<10?.022:-.022),z+.052);
  }

  // Individual mitred Shadherwan slabs. The edge of each end slab expands
  // at the bottom so adjacent sides meet along the diagonal.
  const n = Math.round(width/.8);
  const slope = .54;
  function slab(u,v) {
    const offset = .015+slope*(1-v);
    return [(u-.5)*(width+2*offset),.105+v*(BASE-.105),z+offset];
  }
  patch(stonework,m.joint,1,1,(u,v)=>{ const p=slab(u,v); p[2]-=.004; return p; });
  box(stonework,m.recess,width,.60,.22,0,.32,z-.09);
  // Each block is dressed with a rolled arris on all four sides. The rows of
  // vertices bunch at the edge, so the bevel shades as a real chamfer.
  const rows=[0,.010,.034,.5,.966,.990,1], relief=[-.012,-.004,0,0,0,-.004,-.012];
  for (let i=0;i<n;i++) {
    patch(stonework,m.marble,6,6,(u,v)=>{
      const a=Math.round(u*6),b=Math.round(v*6);
      const [x,y,p]=slab((i+.003+.994*rows[a])/n,rows[b]);
      const lift=min(relief[a],relief[b])*.7;
      return [x,y+lift,p+lift,x*.48+i*.18,rows[b]*.38];
    });
    // Tie-down ring in a dished brass socket just below the rim.
    const [x,y,p]=slab((i+.5)/n,.80);
    const plate = cylinder(stonework,m.brass,.074,.066,.016,x,y+.003,p+.003,20);
    plate.rotation.x=PI/4;
    const dish = cylinder(stonework,m.recess,.053,.053,.006,x,y+.010,p+.010,18);
    dish.rotation.x=PI/4;
    const stud = cylinder(stonework,m.brass,.017,.014,.05,x,y+.026,p+.026,12);
    stud.rotation.x=PI/4;
    const ring = loop(stonework,m.polished,.044,.0085,x,y+.010,p+.052,24);
    ring.rotation.x=-PI/5;
  }
  // Rounded coping where the cloth meets the stone, and a fine gilt line.
  box(stonework,m.marble,width+.075,.046,.070,0,BASE-.012,z+.012,.018);
  box(stonework,m.brass,width+.10,.010,.012,0,BASE-.046,z+.055,.003);
  box(stonework,m.marble,width+1.11,.108,.566,0,.054,z+.272,.012);
  box(stonework,m.recess,width+.04,.075,.08,0,BASE-.004,z-.013);
  // Hem fastenings.
  for (let i=0;i<2*n;i++)
    bead(stonework,m.brass,.014,((i+.5)/(2*n)-.5)*width,BASE+.038,z+.016);
  batch(stonework);
}

function buildDoor(parent,m,wind) {
  const g = group(parent,'Bab al-Kaaba',DOOR_X,THRESHOLD,-Z,PI);
  box(g,m.recess,2.08,3.65,.12,0,1.82,-.275);
  for (const side of [-1,1]) {
    box(g,m.brass,.112,3.71,.33,side*1.02,1.81,-.114,.014);
    box(g,m.gold,.082,3.73,.085,side*.985,1.815,.024,.018);
    const x = side*.484;
    box(g,m.gold,.954,3.54,.095,x,1.80,-.113,.018);
    for (let i=0;i<3;i++) {
      const y=.64+1.15*i;
      box(g,m.brass,.848,1.04,.035,x,y,-.065,.028);
      box(g,m.gold,.785,.97,.044,x,y,-.041,.036);
      for (const r of [.304,.271,.142]) loop(g,m.brass,r,.011,x,y,-.008);
      for (let j=0;j<12;j++) {
        const a=j*TAU/12;
        const petal=bead(g,m.gold,.046,x+.204*sin(a),y+.204*cos(a),-.001);
        petal.scale.y=1.66; petal.rotation.z=-a;
      }
      bead(g,m.gold,.093,x,y,.006).scale.z=.49;
    }
    for (let j=0;j<18;j++) bead(g,m.gold,.022,side*.897,.152+.194*j,-.01);
    loop(g,m.bronze,.085,.015,side*.139,1.36,.066);
    bead(g,m.gold,.042,side*.139,1.446,.06);
  }
  box(g,m.gold,2.19,.116,.42,0,0,-.085,.021);
  box(g,m.gold,2.19,.116,.39,0,3.6,-.142,.021);
  batch(g);

  const curtain = group(parent,'Sitara • parted embroidered silk',DOOR_X,0,-Z,PI);
  const top=8.992,bottom=THRESHOLD+.028;
  for (const side of [-1,1]) {
    patch(curtain,wind.surface,48,88,(u,v)=>{
      const s = side<0 ? 1-u : u;
      const opening = max(0,1-v/.381)**1.2;
      const x = side*(s*1.676+opening*(.975-.57*s));
      const y = bottom+v*(top-bottom)+opening*(.28*s+.041*cos(21*s));
      const depth = .141+.043*sin(23*s+v*1.73)+.021*sin(44*s-v*2)
        +opening*(.237+.061*cos(18*s));
      return [x,y,depth,(u+(side>0 ? 1 : 0))*.5,v];
    });
  }
  batch(curtain, true);
  // Both leaves use the same physical coordinates along their meeting seam.
  pinWind(curtain.children[0], wind, (_x, y) => {
    const [weight, slope] = attachmentRamp(top - y - .035, top - bottom - .035);
    return [weight, 0, -slope];
  }, 1.4);
  box(curtain,m.brass,3.44,.054,.067,0,top,.142,.014);
}

function buildStone(parent,m) {
  const g = group(parent,'Hajar al-Aswad • silver surround',X,1.5,-Z,3*PI/4);
  // Elliptic sections follow the arris, then roll back into the recess.
  const sections = [[.348,.492,-.016],[.342,.49,.026],[.325,.47,.073],
    [.289,.432,.117],[.235,.351,.146],[.172,.268,.131],[.132,.206,.086],
    [.114,.179,.054],[.103,.161,.038]];
  function oval(profile,material) {
    const mesh = patch(g,material,96,profile.length-1,(u,v)=>{
      const [rx,ry,d] = profile[Math.round(v*(profile.length-1))];
      const x=cos(u*TAU)*rx;
      return [x,ry*sin(u*TAU),d-abs(x)*min(1,rx*3)];
    });
    // Join the shading normals across the duplicated UV seam.
    const normals=mesh.geometry.attributes.normal;
    const n=new V(),other=new V();
    for(let j=0;j<profile.length;j++) {
      const a=j*97,b=a+96;
      n.fromBufferAttribute(normals,a).add(other.fromBufferAttribute(normals,b)).normalize();
      normals.setXYZ(a,n.x,n.y,n.z); normals.setXYZ(b,n.x,n.y,n.z);
    }
    mesh.material.side=THREE.DoubleSide;
  }
  oval(sections,m.silver);
  // Al-Itar al-Fiddi: a raised outer cord, a beaded inner cord and rivets,
  // all following the same ellipse folded round the corner of the building.
  const rim=(rx,ry,d,t)=>{
    const x=cos(t)*rx;
    return [x,ry*sin(t),d-abs(x)*min(1,rx*3)];
  };
  for (const [rx,ry,d,width] of [[.336,.480,.048,.0115],[.262,.392,.137,.0085],[.126,.196,.084,.0075]])
    wire(g,m.silver,Array.from({length:49},(_,i)=>rim(rx,ry,d,i*TAU/48)),width,144);
  for (let i=0;i<56;i++) bead(g,m.silver,.0082,...rim(.300,.440,.108,i*TAU/56));
  for (let i=0;i<12;i++) bead(g,m.silver,.0145,...rim(.218,.330,.150,(i+.5)*TAU/12)).scale.z=.6;
  oval([[.108,.166,.044],[.10,.152,.045],[.085,.127,.040]],m.bronze);
  const core = bead(g,m.stone,.113,0,0,.023);
  core.scale.set(1,1.46,.27);
  const rand = randomSource(171);
  for (const [x,y,r] of [[-.029,.083,.044],[.033,.092,.031],[.018,.024,.048],
    [-.041,.009,.043],[.045,-.038,.033],[-.025,-.061,.042],[.009,-.1,.026]]) {
    const beadMesh=bead(g,m.stone,r,x,y,.043);
    const pos=beadMesh.geometry.attributes.position;
    for(let i=0;i<pos.count;i++) {
      const f=.91+.18*rand();
      pos.setXYZ(i,pos.getX(i)*f,pos.getY(i)*f,pos.getZ(i)*f);
    }
    beadMesh.scale.set(1,1.16,.44);
    beadMesh.rotation.z=rand()*PI;
  }
  batch(g);
}

function buildRoof(parent,m) {
  const g = group(parent,'Roof • marble paving and parapet');
  const deck = H-.49;
  box(g,m.joint,2*X,.18,2*Z,0,deck-.101,0);
  for (let i=0;i<9;i++) for (let j=0;j<8;j++) {
    const dx=2*X/9,dz=2*Z/8;
    box(g,m.marble,dx-.009,.051,dz-.009,(i-4)*dx,deck-.025,(j-3.5)*dz);
  }
  for (const side of [-1,1]) {
    box(g,m.marble,2*X-.06,.436,.37,0,H-.27,side*(Z-.213),.023);
    box(g,m.marble,.37,.436,2*Z-.06,side*(X-.213),H-.27,0,.023);
    box(g,m.silk,2*X,.081,.407,0,H-.0405,side*(Z-.2035),.023);
    box(g,m.silk,.407,.081,2*Z-.814,side*(X-.2035),H-.0405,0,.023);
    for (let i=-8;i<=8;i++) {
      loop(g,m.brass,.04,.006,i*.64,H-.127,side*(Z-.406),16);
      loop(g,m.brass,.04,.006,side*(X-.406),H-.127,i*.53,16).rotation.y=PI/2;
    }
  }
  batch(g);
  const spout = group(parent,'Mizab al-Rahma',-X,H-.64,0,-PI/2);
  box(spout,m.polished,.31,.055,2.05,0,0,.97,.014);
  for (const s of [-1,1]) {
    // Upright cheek, outward bevelled flange and rolled brass lip.
    box(spout,m.polished,.034,.237,2.05,s*.143,.095,.97,.012);
    const flange=box(spout,m.polished,.105,.022,2.07,s*.186,.226,.97,.009);
    flange.rotation.z=s*.52;
    box(spout,m.brass,.030,.030,2.10,s*.231,.252,.97,.013);
    box(spout,m.brass,.014,.022,2.04,s*.166,.022,.97,.005);
    for (let i=0;i<17;i++)
      bead(spout,m.polished,.024,s*.163,.112,.095+.113*i);
    for (let i=0;i<8;i++)
      box(spout,m.brass,.008,.092,.150,s*.1625,.108,.150+.226*i,.004);
    wire(spout,m.brass,[[s*.31,.59,-.12],[s*.245,.415,.41],[s*.154,.21,.89]],.014);
    // Scrolled return at the mouth.
    loop(spout,m.brass,.040,.012,s*.170,-.030,2.005,20).rotation.y=PI/2;
  }
  box(spout,m.brass,.242,.012,2,0,.034,.97);
  // Al-lisan, the hanging tongue, tapers to a point in three layers.
  for (const [w0,h0,y0,zz,mat] of [[.300,.200,-.085,1.990,m.polished],[.246,.170,-.235,1.994,m.polished],[.196,.150,-.105,2.018,m.brass]])
    box(spout,mat,w0,h0,.040,0,y0,zz,.016);
  bead(spout,m.polished,.082,0,-.335,1.996).scale.set(1.1,.95,.32);
  bead(spout,m.brass,.026,0,-.425,1.998);
  for (const x of [-.086,0,.086]) bead(spout,m.polished,.019,x,-.105,2.040);
  patch(spout,m.embroidery,8,8,(u,v)=>[(u-.5)*.68,v*.75-.67,.052],REGIONS.drop);
  batch(spout);
}

function lantern(parent,m,x,z) {
  const g = group(parent,'Hijr • brass lantern',x,HIJR.height,z);
  turned(g,m.gold,[[.01,0],[.186,0],[.195,.034],[.181,.066],[.165,.079],
    [.16,.103],[.096,.145],[.08,.181],[.058,.202],[.052,.275],[.036,.316],
    [.032,.637],[.069,.708],[.059,.753],[.138,.83],[.181,.852],[.18,.9]]);
  for (const y of [.092,.215,.273,.612,.69,.835,.914,1.42,1.49])
    cylinder(g,m.brass,y<.6?.081:y<.8?.058:.177,y<.6?.081:y<.8?.058:.177,.024,0,y,0);
  cylinder(g,m.glass,.15,.158,.52,0,1.173,0,8);
  cylinder(g,m.lamp,.091,.103,.431,0,1.175,0,16);
  for (let j=0;j<8;j++) {
    const a=TAU*j/8;
    const x=.156*sin(a),z=.156*cos(a);
    cylinder(g,m.gold,.013,.013,.58,x,1.19,z,10);
    for (const y of [.937,1.415,1.485]) bead(g,m.gold,.023,x,y,z);
    const arch = loop(g,m.gold,.057,.007,.143*sin(a+PI/8),1.341,.143*cos(a+PI/8),16);
    arch.scale.y=1.47; arch.rotation.y=a+PI/8;
  }
  turned(g,m.gold,[[.181,1.47],[.186,1.493],[.147,1.52],[.129,1.57],
    [.098,1.61],[.057,1.63],[.038,1.672],[.039,1.69],[.012,1.735],[.004,1.81]]);
  bead(g,m.gold,.036,0,1.717,0);
  const light = new THREE.PointLight(0xffc475,4.5,3.6,2);
  light.position.y=1.17;
  g.add(light);
  batch(g);
}

function buildHijr(parent,m) {
  const {x,radius:r,thickness,height:h} = HIJR;
  const g = group(parent,'Hijr Ismail',x,0,0);
  const inner = r-thickness/2, outer=r+thickness/2;
  const wall = group(g,'Hijr • curved ashlar and coping');
  function sweep(material,profile,start=PI,length=PI,n=96) {
    const geo = new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),n,start,length);
    const uv=geo.attributes.uv;
    for (let i=0;i<uv.count;i++) {
      const s=uv.getX(i), t=uv.getY(i);
      uv.setXY(i,(start+s*length)*r*.53,t*.46+start);
    }
    put(wall,geo,material);
  }
  sweep(m.joint,[[inner+.015,1.24],[inner+.015,0],[outer-.015,0],[outer-.015,1.24],[inner+.015,1.24]]);
  const blocks=24;
  for (let i=0;i<blocks;i++) {
    const a=PI+i*PI/blocks+.0008, da=PI/blocks-.0016;
    sweep(m.marble,[[inner+.012,1.14],[inner,.98],[inner,.084],[inner+.014,.014],
      [outer-.014,.014],[outer,.084],[outer,1.103],[outer-.01,1.148]],a,da,6);
    sweep(m.marble,[[outer-.015,1.147],[outer+.015,1.175],[outer+.025,1.26],
      [outer+.018,h-.034],[outer+.004,h-.010],[outer-.030,h],[inner+.030,h],[inner-.004,h-.010],[inner-.018,h-.034],
      [inner-.025,1.26],[inner-.015,1.175],[inner+.015,1.147]],a,da,6);
  }
  // Gilt fillets below the capstones and along the skirting.
  for (const [radius,y,width] of [[outer+.004,1.128,.020],[inner-.004,1.128,.020],[outer+.003,.098,.012],[inner-.003,.098,.012]]) {
    const s=radius>r?1:-1;
    sweep(m.polished,s>0?[[radius-.012,y-width/2],[radius+.008,y-width/2],[radius+.008,y+width/2],[radius-.012,y+width/2]]:
      [[radius+.012,y+width/2],[radius-.008,y+width/2],[radius-.008,y-width/2],[radius+.012,y-width/2]]);
  }
  // A brass boss marks each capstone joint and a turned bollard each end.
  for (let i=1;i<blocks;i++) {
    const a=PI/2+i*PI/blocks;
    bead(wall,m.brass,.017,(outer+.026)*cos(a),1.215,(outer+.026)*sin(a));
  }
  for (const sign of [-1,1]) {
    for (const [r0,r1,y0,y1] of [[.105,.095,h-.002,h+.035],[.062,.050,h+.035,h+.16],[.078,.078,h+.16,h+.185],[.060,.018,h+.185,h+.27]])
      cylinder(wall,m.polished,r0,r1,y1-y0,.02,(y0+y1)/2,sign*r,20);
    bead(wall,m.brass,.026,.02,h+.29,sign*r);
    box(wall,m.marble,.11,1.14,thickness,0,.57,sign*r,.024);
    box(wall,m.marble,.12,.18,thickness+.047,0,h-.09,sign*r,.022);
  }
  // A continuous half-disc on the inside with a rectangular apron to the wall.
  const floor = group(g,'Hijr • marble inlay');
  const pavement = new THREE.CircleGeometry(inner+.03,128,PI/2,PI);
  const coords=pavement.attributes.position,uv=pavement.attributes.uv;
  for (let i=0;i<coords.count;i++) uv.setXY(i,coords.getX(i)/3,coords.getY(i)/3);
  put(floor,pavement,m.marble,0,.024,0).rotation.x=-PI/2;
  box(floor,m.marble,1.8,.024,inner*2,.9,.012,0);
  for (const [offset,w,mat] of [[.18,.045,m.granite],[.265,.022,m.brass],[.34,.018,m.granite]]) {
    const ring = new THREE.RingGeometry(inner-offset-w,inner-offset,128,1,PI/2,PI);
    put(floor,ring,mat,0,.028,0).rotation.x=-PI/2;
    for (const s of [-1,1]) box(floor,mat,1.8,.005,w,.9,.026,s*(inner-offset-w*.5));
  }
  batch(floor);
  batch(wall);
  for (const a of [-1.408,0,1.408]) lantern(g,m,-r*cos(a),r*sin(a));
}

function buildMaqam(parent,m) {
  const g = group(parent,'Maqam Ibrahim',MAQAM.x,0,MAQAM.z,PI/6);
  const pedestal = group(g,'Octagonal marble and granite pedestal');
  function course(mat,base,top,y0,y1,n=8) {
    return cylinder(pedestal,mat,base,top,y1-y0,0,(y0+y1)*.5,0,n);
  }
  course(m.granite,.82,.855,0,.034);
  course(m.granite,.855,.855,.034,.158);
  course(m.granite,.855,.83,.158,.189);
  course(m.marble,.83,.85,.189,.216);
  course(m.marble,.85,.85,.216,.704);
  course(m.joint,.846,.846,.704,.714);
  course(m.marble,.85,.85,.714,.858);
  course(m.marble,.85,.829,.858,.883);
  course(m.bronze,.814,.814,.883,.907,6);
  course(m.gold,.82,.815,.907,.97,6);
  batch(pedestal);

  // The central reliquary remains visible through two distinct layers of
  // clear glazing and pierced metalwork.
  const inner = group(g,'Maqam • inner housing');
  // Gilded tray and canopy with the stone in view between slender bars.
  turned(inner,m.gold,[[0,.958],[.48,.958],[.48,1.02],[.45,1.048],[.42,1.056],[0,1.056]]);
  turned(inner,m.gold,[[.40,1.592],[.448,1.592],[.448,1.640],[.415,1.690],[.374,1.735],[.267,1.785],[.176,1.82],
    [.154,1.93],[.099,1.988],[.024,2.008],[0,2.008]]);
  for (const y of [1.04,1.085,1.60,1.645]) cylinder(inner,m.brass,.455,.455,.020,0,y,0);
  for (let j=0;j<12;j++) {
    const a=TAU*(j+.5)/12;
    cylinder(inner,m.brass,.0095,.0095,.54,.436*sin(a),1.325,.436*cos(a),8);
    bead(inner,m.gold,.017,.436*sin(a),1.33,.436*cos(a));
  }
  // A weathered block about 40 cm square with two worn footprints, each
  // lined in gold and lit from within by a faint warm glow.
  const block=box(inner,m.basalt,.43,.235,.40,0,1.172,0,.035);
  const rough=block.geometry.attributes.position, rand=randomSource(417);
  const shift=new Map();
  for (let i=0;i<rough.count;i++) {
    const key=[rough.getX(i),rough.getY(i),rough.getZ(i)].map(v=>v.toFixed(3)).join();
    if (!shift.has(key)) shift.set(key,1+.035*(rand()-.5));
    const k=shift.get(key);
    rough.setXYZ(i,rough.getX(i)*k,rough.getY(i)*(1+(k-1)*.6),rough.getZ(i)*k);
  }
  block.geometry.computeVertexNormals();
  for (const s of [-1,1]) {
    const sole=t=>{
      // Heel, waist and ball of the foot from one closed curve.
      const wide=.050+.011*cos(t)+.006*cos(2*t);
      return [s*.086+sin(t)*wide*(1.+.10*s*cos(t)),1.297,-cos(t)*.128];
    };
    const ring=Array.from({length:33},(_,i)=>sole(i*TAU/32));
    wire(inner,m.polished,ring,.0075,64);
    patch(inner,m.footprint,24,3,(u,v)=>{
      const [x,,zz]=sole(u*TAU), k=1-.985*v;
      return [s*.086+(x-s*.086)*k,1.296-.004*sin(v*PI/2),zz*k];
    });
  }
  batch(inner);

  // Model a single filigree leaf in its tangent plane, then instance the
  // actual wire geometry around all six faces.
  const panel = new THREE.Group();
  const rad=.807, apothem=rad*cos(PI/6), w=rad, h=1.445;
  box(panel,m.glass,w-.02,h,.012,0,h*.5,-.029);
  for (const side of [-1,1]) {
    box(panel,m.gold,.052,h,.048,side*(w/2-.026),h*.5,0,.007);
    box(panel,m.bronze,.009,h,.016,side*(w/2-.058),h*.5,.015);
    wire(panel,m.brass,[[side*.329,.02,.018],[side*.329,1.025,.018],
      [side*.298,1.155,.018],[side*.183,1.258,.018],[0,1.356,.018]],.014,36);
    wire(panel,m.bronze,[[side*.324,1.18,.02],[side*.285,1.357,.02],
      [side*.171,1.373,.02],[side*.145,1.326,.02],[side*.199,1.301,.02],
      [side*.213,1.344,.02]],.012);
    for (let i=0;i<4;i++) {
      const ring=loop(panel,m.brass,.026,.006,side*(.047+i*.085),1.382,.021,20);
      ring.scale.y=1.22;
    }
  }
  for (const y of [.025,h-.026]) box(panel,m.gold,w,.05,.044,0,y,0,.005);
  // Twisted ribs and small bosses frame the pierced field.
  for (const side of [-1,1]) {
    wire(panel,m.polished,Array.from({length:23},(_,i)=>[side*(.352+.004*sin(i*1.9)),.055+i*.059,.024+.004*cos(i*1.9)]),.0062,88);
    for (let i=0;i<6;i++) bead(panel,m.polished,.0125,side*(w/2-.026),.10+i*.25,.026);
  }
  bead(panel,m.polished,.020,0,1.375,.024);
  // Alternating, interlinked narrow ovals leave open areas through to glass.
  for (let j=0;j<16;j++) {
    for (let k=0;k<9;k++) {
      const x=(k-4)*.078+(j%2?.019:-.019),y=.082+j*.079;
      if (y>1.318-.63*abs(x) || abs(x)>.323) continue;
      const link=loop(panel,m.brass,.041,.0044,x,y,.004+(j%2)*.004,12);
      link.scale.y=1.41;
      link.rotation.z=(j%2?1:-1)*.24;
    }
  }
  batch(panel);
  panel.updateMatrixWorld(true);
  const cage = group(g,'Maqam • hexagonal filigree and glass');
  for (const member of panel.children) {
    const mesh = new THREE.InstancedMesh(member.geometry,member.material,6);
    for (let i=0;i<6;i++) {
      const a=(i+.5)*TAU/6;
      const matrix=new THREE.Matrix4().makeRotationY(a);
      matrix.setPosition(apothem*sin(a),.943,apothem*cos(a));
      mesh.setMatrixAt(i,matrix.multiply(member.matrixWorld));
    }
    finishInstances(mesh);
    mesh.castShadow=!member.material.transparent;
    mesh.receiveShadow=true;
    cage.add(mesh);
  }
  const cap=group(g,'Maqam • cupola and crescent');
  cylinder(cap,m.gold,.825,.825,.074,0,2.389,0,6);
  cylinder(cap,m.brass,.83,.824,.029,0,2.432,0,6);
  cylinder(cap,m.gold,.822,.295,.255,0,2.571,0,6);
  cylinder(cap,m.brass,.301,.297,.036,0,2.706,0,12);
  turned(cap,m.gold,[[.278,2.702],[.265,2.747],[.265,2.918],[.258,2.977],
    [.235,3.035],[.202,3.079],[.139,3.132],[.091,3.152],[.032,3.167],[0,3.169]],64);
  for (let j=0;j<8;j++) {
    const a=TAU*j/8;
    const pane=group(cap,'Cupola recess',.265*sin(a),2.835,.265*cos(a),a);
    box(pane,m.bronze,.088,.148,.008,0,0,0,.004);
    bead(pane,m.bronze,.044,0,.069,0).scale.z=.17;
  }
  // Ribs over the dome lead into a three-tier finial.
  for (let j=0;j<16;j++) {
    const a=TAU*j/16;
    wire(cap,m.brass,[[.262,2.972],[.236,3.040],[.203,3.084],[.140,3.137],[.060,3.166]].map(([q,y])=>[q*sin(a),y,q*cos(a)]),.0055,10);
  }
  for (let j=0;j<24;j++) bead(cap,m.polished,.0135,.283*sin(TAU*j/24),2.742,.283*cos(TAU*j/24));
  cylinder(cap,m.gold,.050,.021,.060,0,3.180,0,24);
  for (const [q,y] of [[.047,3.208],[.036,3.250],[.026,3.284]]) {
    bead(cap,m.polished,q,0,y,0).scale.y=.62;
    cylinder(cap,m.brass,q*.52,q*.52,.010,0,y+q*.62,0,16);
  }
  const crescent = new THREE.Shape();
  crescent.absarc(0,0,.089,PI*.74,PI*2.26,false);
  crescent.absarc(0,.023,.074,.59,-PI-.59,true);
  crescent.closePath();
  const moon=new THREE.ExtrudeGeometry(crescent,{depth:.013,bevelSize:.002,bevelThickness:.002,bevelSegments:2});
  put(cap,moon,m.gold,0,3.365,0).rotation.y=PI/2;
  batch(cap);
}

// Soft contact shading on marble where sun shadows alone cannot reproduce
// the short-range occlusion under the three architectural masses.
function groundContact(parent) {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      halfSize:{value:new THREE.Vector2(X+.55,Z+.55)},
      maqam:{value:new V(MAQAM.x,MAQAM.z,MAQAM.radius)},
      hijr:{value:new V(HIJR.x,HIJR.radius,HIJR.thickness/2)}
    },
    transparent:true, depthWrite:false,
    vertexShader:`varying vec2 p;
      void main() {
        p=vec2(position.x,-position.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec2 p;
      uniform vec2 halfSize;
      uniform vec3 maqam, hijr;
      void main() {
        float d=length(max(abs(p)-halfSize,0.));
        float m=max(0.,length(p-maqam.xy)-maqam.z+.045);
        vec2 v=vec2(p.x-hijr.x,abs(p.y));
        float r=v.x<0. ? abs(length(v)-hijr.y) : length(v-vec2(0.,hijr.y));
        float dist=min(d,min(m,max(0.,r-hijr.z)));
        // Damp, foot-worn band where washing water dries against the stone.
        float edge=.5+.5*sin(p.x*3.1+1.7*sin(p.y*2.3))*sin(p.y*2.7+p.x);
        float worn=.20*exp(-dist*(9.+6.*edge));
        gl_FragColor=vec4(.025,.02,.018,.39*exp(-5.*dist)+.14*exp(-dist*1.3));
        gl_FragColor.rgb+=vec3(.05,.032,.014)*worn*4.;
        // A tight line under the outer curve of the Hijr wall.
        float outer=length(v)-hijr.y-hijr.z;
        if(v.x<0. && outer>-.1) gl_FragColor.a+=.36*exp(-6.*max(0.,outer));
        gl_FragColor.a=min(.86,gl_FragColor.a+worn);
      }`
  });
  const mask = put(parent,new THREE.PlaneGeometry(38,40),material,0,.034,0);
  mask.name='Ambient contact';
  mask.rotation.x=-PI/2;
}

function collisionModel(root) {
  const c=cos(KAABA.yaw), s=sin(KAABA.yaw);
  const plinth=.555;
  const lanternAngles=[-1.408,0,1.408];
  function contains(p,r) {
    return abs(c*p.x-s*p.z)<X+plinth+r && abs(s*p.x+c*p.z)<Z+plinth+r;
  }
  function constrain(p,r,flying=false,previousY=p.y) {
    let x=c*p.x-s*p.z, z=s*p.x+c*p.z;
    const dx=X+plinth+r-abs(x), dz=Z+plinth+r-abs(z);
    if (dx>0 && dz>0) {
      if (dx<dz) x+=x<0?-dx:dx;
      else z+=z<0?-dz:dz;
    }
    function obstacle(px,pz,limit,top) {
      const vx=x-px, vz=z-pz, dist=hypot(vx,vz);
      if (dist>=limit) return;
      if (flying && previousY>=top+r) {
        p.y=max(p.y,top+r);
      } else if (dist>.000001) {
        x=px+vx*limit/dist; z=pz+vz*limit/dist;
      } else x=px+limit;
    }
    obstacle(MAQAM.x,MAQAM.z,MAQAM.radius+r,MAQAM.height);
    obstacle(MAQAM.x,MAQAM.z,MAQAM_RING+.06+r,STANCHION_HEIGHT);
    for (const {points,closed} of BARRIERS) {
      if (closed) continue;
      for (let i=1;i<points.length;i++) {
        const [ax,az]=points[i-1], dx=points[i][0]-ax, dz=points[i][1]-az;
        const t=THREE.MathUtils.clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz),0,1);
        obstacle(ax+t*dx,az+t*dz,.05+r,STANCHION_HEIGHT);
      }
    }
    // The gate jambs have flat ends. On the open side project onto the
    // jamb itself to leave both passageways clear of the Shadherwan.
    const a=THREE.MathUtils.clamp(Math.atan2(z,HIJR.x-x),-PI/2,PI/2);
    if (x > HIJR.x) {
      const end = HIJR.radius + THREE.MathUtils.clamp(abs(z)-HIJR.radius,-.45,.45);
      obstacle(HIJR.x,(z<0?-1:1)*end,.06+r,HIJR.height);
    } else {
      obstacle(HIJR.x-HIJR.radius*cos(a),HIJR.radius*sin(a),HIJR.thickness/2+r,HIJR.height);
    }
    for (const angle of lanternAngles)
      obstacle(HIJR.x-HIJR.radius*cos(angle),HIJR.radius*sin(angle),.201+r,HIJR.height+1.81);
    if (flying && p.y>H-1.43) {
      const closest=THREE.MathUtils.clamp(x,-X-2.06,-X);
      if (abs(z)<r+.17 && abs(x-closest)<r+.17) z=(z<0?-1:1)*(r+.17);
    }
    p.x=c*x+s*z;
    p.z=c*z-s*x;
  }
  return { volume:root, height:H, contains, constrain };
}

export function buildKaaba(scene) {
  const m=materials();
  const time = { value: 0 };
  const wallWind = {
    silk: windMaterial(m.silk, time),
    embroidery: windMaterial(m.embroidery, time)
  };
  const curtainWind = windMaterial(m.sitara, time, true);
  const root=group(scene,'Kaaba precinct',0,0,0,KAABA.yaw);
  const kaaba=group(root,'Kaaba');
  buildFace(kaaba,m,2*X,2*Z,PI,true,wallWind);
  buildFace(kaaba,m,2*Z,2*X,PI/2,false,wallWind);
  buildFace(kaaba,m,2*X,2*Z,0,false,wallWind);
  buildFace(kaaba,m,2*Z,2*X,-PI/2,false,wallWind);
  buildDoor(kaaba,m,curtainWind);
  buildStone(kaaba,m);
  buildRoof(kaaba,m);
  buildHijr(root,m);
  buildMaqam(root,m);
  groundContact(root);
  const barriers=group(root,'Mataf • crowd barriers');
  stanchions(barriers,BARRIERS,m.gold,
    new THREE.MeshStandardMaterial({name:'Dark woven cord',color:0x1d0d12,roughness:.82}));
  return {
    ...collisionModel(root),
    update(elapsedTime) {
      // The frequencies use hundredths of a hertz, so the phase repeats at
      // 100 seconds. Wrapping avoids losing precision during long sessions.
      time.value = elapsedTime % 100;
    }
  };
}
