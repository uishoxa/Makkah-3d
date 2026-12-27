import * as THREE from 'three';
import { surface, micro, metal as brushedMetal, setCourtyardProbe } from './textures.js';
import { finishInstances } from './instances.js';
import { stanchions, STANCHION_HEIGHT } from './fittings.js';
import { weaveMap, hizamMap, plaqueMap, curtainMap, doorFinish, medallion,
  HIZAM, PLAQUES, DOOR_ART, PANELS } from './kiswah.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Metres. In the local frame the door faces -Z, the Black Stone is at (+X,-Z)
// and the Hijr faces the -X wall. The door wall is 12.86 m long, the wall of
// the Hijr 11.03 m, and the roof stands 13.10 m above the Mataf.
export const KAABA = Object.freeze({
  width: 12.86, depth: 11.03, height: 13.1, yaw: THREE.MathUtils.degToRad(9)
});
const X = KAABA.width / 2, Z = KAABA.depth / 2, H = KAABA.height;
// The Shadherwan rises to BASE and its foot stands FOOT clear of the wall.
const BASE = .50, FOOT = .50;
// Bab al-Kaaba: 3.18 x 1.71 m, 2.22 m above the Mataf, in a recess .50 m deep.
// The Multazam between the stone and the door is about two metres long.
const DOOR = Object.freeze({x:3.20, sill:2.22, w:DOOR_ART.width, h:DOOR_ART.height, depth:.50, proud:.07});
const STONE = 1.12;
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
    {points:[[-8.49,s*6.55],[-8.41,s*7.55],[-8.15,s*8.48]]},
    {points:[[-6.35,s*6.72],[-6.37,s*7.68],[-6.51,s*8.58]]}
  ])
]);
const PI = Math.PI, TAU = 2 * PI, V = THREE.Vector3;
const { sin, cos, abs, exp, max, min, hypot, sqrt } = Math;
const clamp = (x, a = 0, b = 1) => min(b, max(a, x));
const smooth = (x, a = 0, b = 1) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

function randomSource(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
}
// Value noise on the unit lattice, for sculpting stone.
function lattice(seed) {
  const random = randomSource(seed), table = Float32Array.from({length:4096}, random);
  const at = (i, j) => table[(((i % 64) + 64) % 64) * 64 + ((j % 64) + 64) % 64];
  return (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), s = smooth(x - i), t = smooth(y - j);
    return mix(mix(at(i, j), at(i + 1, j), s), mix(at(i, j + 1), at(i + 1, j + 1), s), t);
  };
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

// Multiply the finish of a material by a roughness stored on its vertices.
function worn(material) {
  material.onBeforeCompile = shader => {
    shader.vertexShader='attribute float polish; varying float vPolish;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n vPolish=polish;');
    shader.fragmentShader='varying float vPolish;\n'+shader.fragmentShader
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor*=vPolish;');
  };
  return material;
}

function materials() {
  const envMap = courtyardProbe();
  setCourtyardProbe(envMap);
  const cloth = surface('silk', weaveMap());
  const silk = new THREE.MeshPhysicalMaterial({
    name:'Kiswah • charcoal silk', color:0x32323b, ...cloth,
    envMap, envMapIntensity:.85, sheen:.9, sheenColor:0x2c303a,
    sheenRoughness:.55, side:THREE.DoubleSide,
    // Faint light scattered inside the weave. It keeps shaded faces above the
    // ACES toe and is far too weak to read as a glow.
    emissive:0x222228, emissiveMap:cloth.map
  });
  // The weave map averages .18 on its ground, so this tint gives a ground
  // albedo of #111115 with the jacquard about four times lighter.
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
    const {width, height} = map.image, cords = {value:new THREE.Vector2(width/28, height/28)};
    mat.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, {threadMap:{value:micro('braid')}, threadScale:cords});
      shader.fragmentShader = 'uniform sampler2D threadMap; uniform vec2 threadScale;\n' + shader.fragmentShader
        .replace('#include <emissivemap_fragment>', `
          normal = normalize(normal + tbn * vec3(cord.rg * 2. - 1., 0.) * .42 * metalnessFactor);
          #include <emissivemap_fragment>`)
        .replace('#include <metalnessmap_fragment>', `
          #include <metalnessmap_fragment>
          metalnessFactor *= smoothstep(.006, .065, diffuseColor.r);
          // Plied metal cord: bright crowns, brown silk showing in the furrows.
          vec4 cord = texture2D(threadMap, vMapUv * threadScale);
          roughnessFactor = mix(roughnessFactor, clamp(roughnessFactor + .16 * (.5 - cord.b), .22, .40), metalnessFactor);
          diffuseColor.rgb *= 1. + metalnessFactor * (.36 + .55 * (cord.b - .55));
        `);
    };
    return mat;
  }
  const metal = (color,roughness=.24,metalness=.92) =>
    new THREE.MeshStandardMaterial({color,...brushedMetal(roughness,metalness,.82)});
  const chasedGold = new THREE.MeshPhysicalMaterial({name:'Bab al-Kaaba • chased gold',...doorFinish(),
    envMap,envMapIntensity:1.12,clearcoat:.25,clearcoatRoughness:.18});
  chasedGold.normalScale.setScalar(1.15);
  const planished = {...surface('hammered'),normalScale:new THREE.Vector2(1.7,1.7)};
  return {
    silk, belt: brocade(hizamMap()), embroidery: brocade(plaqueMap()), sitara: brocade(curtainMap()),
    chasedGold,
    leaf: new THREE.MeshPhysicalMaterial({name:'Bab al-Kaaba • polished gold',color:0xffce70,
      ...brushedMetal(.20,.98,1.12),clearcoat:.35,clearcoatRoughness:.12}),
    gold: metal(0xedb450,.186), brass: metal(0xb97a37,.33), line: metal(0x805129,.39),
    // Al-Itar al-Fiddi. The body is burnished, the rim keeps its hammer marks.
    silver: new THREE.MeshPhysicalMaterial({name:'Black Stone • burnished silver',vertexColors:true,color:0xe6e8ec,...surface('hammered'),
      normalScale:new THREE.Vector2(.85,.85),envMap,envMapIntensity:.86,roughness:.235,metalness:1,clearcoat:.55,clearcoatRoughness:.10}),
    hammered: new THREE.MeshPhysicalMaterial({name:'Black Stone • hammered silver',vertexColors:true,color:0xe6e8ec,...planished,
      envMap,envMapIntensity:1.05,roughness:.26,metalness:1,clearcoat:.55,clearcoatRoughness:.16}),
    polished: new THREE.MeshPhysicalMaterial({color:0xf0b84e,...brushedMetal(.20,.97,1.1),
      clearcoat:.8,clearcoatRoughness:.10}), bronze: metal(0x57351c,.39),
    // Worn glassy by centuries of touch, in a dull bed of wax, musk and amber.
    stone: new THREE.MeshPhysicalMaterial({name:'Al-Hajar al-Aswad',vertexColors:true,...surface('relic'),
      normalScale:new THREE.Vector2(.8,.8),envMap,envMapIntensity:.62,clearcoat:.12,clearcoatRoughness:.26}),
    paste: new THREE.MeshStandardMaterial({name:'Black Stone • wax and musk bed',color:0x3c2a1d,
      normalMap:surface('relic').normalMap,normalScale:new THREE.Vector2(1.3,1.3),roughness:.85,envMap,envMapIntensity:.28}),
    // The finish of each slab is written per vertex: polished by hands on the
    // upper slope, rough in the seams and along the wet foot.
    plinth: worn(new THREE.MeshStandardMaterial({name:'Shadherwan marble',vertexColors:true,...surface('thassos'),
      roughness:1.06,envMap,envMapIntensity:.30})),
    anchor: worn(new THREE.MeshStandardMaterial({name:'Shadherwan • aged brass',color:0xb98444,...brushedMetal(1,.95,1)})),
    braid: new THREE.MeshStandardMaterial({name:'Shadherwan • braided silk cord',color:0x26242a,roughness:.72,envMap,envMapIntensity:.5}),
    basalt: new THREE.MeshStandardMaterial({color:0xa48a70,roughness:.60,envMap,envMapIntensity:.25}),
    footprint: new THREE.MeshStandardMaterial({name:'Maqam footprint glow',color:0x5e4528,roughness:.5,side:THREE.DoubleSide,
      emissive:0xffb65e,emissiveIntensity:1.15}), recess: new THREE.MeshStandardMaterial({color:0x080709}),
    rope: new THREE.MeshStandardMaterial({name:'Kiswah lashing',color:0x17161a,roughness:.88}),
    marble: new THREE.MeshStandardMaterial({...surface('slab'),envMap,envMapIntensity:.135}),
    granite: new THREE.MeshStandardMaterial({...surface('granite'),color:0x656166,envMap,envMapIntensity:.24}),
    joint: new THREE.MeshStandardMaterial({color:0x80776c,roughness:.65}),
    grout: new THREE.MeshStandardMaterial({name:'Shadherwan • grout',color:0x958b7e,roughness:.62}),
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

// General parametric patch, U right, V upward. An atlas is {w,h} in texels and
// its regions are measured from the top left. Without one, UVs are in metres.
function patch(g,m,nx,ny,sample,region,atlas) {
  const positions=[], uv=[], indices=[];
  for (let j=0;j<=ny;j++) {
    for (let i=0;i<=nx;i++) {
      const u=i/nx,v=j/ny;
      const [x,y,z,s=u,t=v] = sample(u,v);
      positions.push(x,y,z);
      if (region) {
        const [left,top,w,h] = region;
        uv.push((left+s*w)/atlas.w,1-(top+(1-t)*h)/atlas.h);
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

// Sweep a moulding along straight mitred sides. `outline` runs anticlockwise
// seen from +Z. Each profile step is [inset, height], from the outside in.
function moulding(g,m,outline,profile,closed=true) {
  const n=outline.length, sides=closed?n:n-1, lanes=outline.map((p,i)=>{
    const q=outline[(i+n-1)%n], r=outline[(i+1)%n];
    const a=normal(q,p), b=normal(p,r);
    const u=!closed&&i===0?b:!closed&&i===n-1?a:[a[0]+b[0],a[1]+b[1]];
    const k=1/(u[0]*(closed||i?a[0]:b[0])+u[1]*(closed||i?a[1]:b[1]));
    return [u[0]*k,u[1]*k];
  });
  function normal(p,q) { const d=hypot(q[0]-p[0],q[1]-p[1]); return [-(q[1]-p[1])/d,(q[0]-p[0])/d]; }
  for (let i=0;i<sides;i++) {
    const j=(i+1)%n, p=outline[i], q=outline[j], length=hypot(q[0]-p[0],q[1]-p[1]);
    // Split every step so that flats stay flat and arrises stay crisp.
    for (let k=1;k<profile.length;k++) {
      patch(g,m,1,1,(u,v)=>{
        const [inset,z]=profile[k-1+v], a=u?q:p, lane=u?lanes[j]:lanes[i];
        return [a[0]+lane[0]*inset,a[1]+lane[1]*inset,z,u*length,k*.07+v*.05];
      });
    }
  }
}
const rect=(x,y,w,h)=>[[x-w/2,y-h/2],[x+w/2,y-h/2],[x+w/2,y+h/2],[x-w/2,y+h/2]];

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

// The arris is a soft quarter round, as heavy silk turns a stone corner. Both
// walls meet on its bisector, so pieces that wrap a corner line up exactly.
// The masonry behind the Black Stone is cut back, so the silk turns there on a
// broad curve that carries the silver housing.
const TURN = .075;
const turnAt=(y,stone)=>stone ? TURN+.135*(1-smooth(abs(y-STONE),.31,.59)) : TURN;
function drape(x,y,z,a,stoneSide=0) {
  const turn=turnAt(y,stoneSide*x>0), t=(abs(x)-(a-turn))/turn;
  if (t<=0) return [x,y,z];
  const angle=min(1,t)*PI/4, lift=turn+z;
  return [Math.sign(x)*(a-turn+lift*sin(angle)),y,lift*cos(angle)-turn];
}

function wallPins(x, y, halfWidth, doorX, stoneSide) {
  const [edge, edgeSlope] = attachmentRamp(halfWidth - abs(x) - .04, 1.14);
  const [hem, hemSlope] = attachmentRamp(y - BASE - .045, 1.15);
  const [top, topSlope] = attachmentRamp(9.22 - y, 2.42);
  let weight = edge * hem * top;
  let dx = -Math.sign(x) * edgeSlope * hem * top;
  let dy = edge * (hemSlope * top - hem * topSlope);
  // Hold the cloth where it is cut round the door frame and the stone.
  function hold(cx, cy, w, h, clear, reach) {
    const horizontal = x - clamp(x, cx - w, cx + w), vertical = y - clamp(y, cy - h, cy + h);
    const distance = hypot(horizontal, vertical);
    const [open, slope] = attachmentRamp(distance - clear, reach);
    dx = dx * open + (distance ? weight * slope * horizontal / distance : 0);
    dy = dy * open + (distance ? weight * slope * vertical / distance : 0);
    weight *= open;
  }
  if (doorX !== undefined) hold(doorX, DOOR.sill + 1.72, 1.36, 1.90, .025, .50);
  if (stoneSide) hold(stoneSide * halfWidth, STONE, .30, .36, .02, .55);
  return [weight, dx, dy];
}

const BELT_Y = 9.75, BELT = .95, UNDER = 8.60;
const beltPiece = i => [(i%2)*HIZAM.w/2,Math.floor(i/2)*HIZAM.h/4,HIZAM.w/2,HIZAM.h/4];
const plaqueAtlas = {w:PLAQUES.size,h:PLAQUES.size};

// `stoneSide` and `yemeniSide` give the end of the wall, -1 or 1, where those
// corners stand, or 0.
function buildFace(parent,m,{width,depth,yaw,isFront=false,stoneSide=0,yemeniSide=0,hijr=false},wind,anchors) {
  const g = group(parent, isFront ? 'Northeast • door wall' : 'Kiswah face',0,0,0,yaw);
  const a=width/2, z=depth/2, door=-DOOR.x;
  const cloth = group(g,'Silk and embroidery',0,0,z);
  const stonework = group(g,'Stonework and attachments');
  // The silk hangs nearly flat from the belt and gathers into long soft flutes
  // towards the hem and the corners. Seams between the loom widths pull in.
  function fold(x,y) {
    const edge=smooth(a-abs(x),.02,.42), fall=1-smooth(y,BASE,8.2);
    let hold=edge*min(1,(y-BASE)*3.2+.12)*smooth(H-y,0,.7);
    if (isFront) {
      const dx=max(0,abs(x-door)-1.34), dy=max(0,abs(y-DOOR.sill-1.72)-1.90);
      hold*=smooth(hypot(dx,dy),0,.45);
    }
    if (stoneSide) hold*=smooth(hypot(x-stoneSide*a,(y-STONE)*.85),.34,.80);
    const q=x+.10*sin(y*.62+x*.9+yaw)+.05*sin(y*1.7-x*2.1);
    const near=smooth(abs(x),a-2.4,a-.3);
    const flute=.46*sin(q*5.1+yaw*3)+.27*sin(q*8.7+1.3+y*.17)+.17*sin(q*13.9-y*.23)+.10*sin(q*21.3);
    const seam=max(0,1-abs((x/1.01+.5)-Math.round(x/1.01+.5))*26);
    const amount=y>9.2 ? .30 : .30+.70*fall+.35*near*fall;
    return hold*amount*(.036+.052*flute)-.006*seam*edge;
  }
  function panel(x0,x1,y0,y1) {
    const nx=Math.ceil((x1-x0)*17);
    patch(cloth,wind.silk.surface,nx+(x1-x0>.5?8:0),Math.ceil((y1-y0)*4)+(stoneSide&&y1-y0>8?16:0),(u,v)=>{
      // Extra columns resolve the turn at a corner of the building, and extra
      // rows the cut round the Black Stone.
      const flat=x0+(x1-x0)*u, y=stoneSide&&y1-y0>8 ? (v<.36 ? mix(y0,2,v/.36) : mix(2,y1,(v-.36)/.64)) : y0+(y1-y0)*v;
      const d=max(0,a-abs(flat)), x=d<.24 ? Math.sign(flat)*(a-.24*(d/.24)**1.7) : flat;
      return [...drape(x,y,fold(x,y),a,stoneSide),x,y];
    });
  }
  const left=door-1.33, right=door+1.33, low=DOOR.sill-.12, high=DOOR.sill+3.62;
  if (isFront) {
    panel(-a,left,BASE,H); panel(right,a,BASE,H);
    panel(left,right,BASE,low); panel(left,right,high,H);
  } else panel(-a,a,BASE,H);

  // Embroidery stands proud on its cotton padding and follows every fold.
  function motif(material,region,atlas,x,y,w,h,u0=0,u1=1) {
    const nx=max(10,Math.ceil(w*(u1-u0)*20)), ny=max(6,Math.ceil(h*8));
    patch(cloth,material,nx,ny,(u,v)=>{
      const s=u0+(u1-u0)*u, px=x+(s-.5)*w, py=y+(v-.5)*h;
      const rim=min(1,min(v,1-v)*ny);
      return [...drape(px,py,.012+.016*rim+fold(px,py),a,stoneSide),s,v];
    },region,atlas);
  }
  const plaque=(name,x,y,w,h,u0,u1)=>motif(wind.embroidery.surface,PLAQUES[name],plaqueAtlas,x,y,w,h,u0,u1);
  // A piece centred on a corner shows its left half on the wall that ends there.
  const wrap=(name,side,y,w,h)=>plaque(name,side*a,y,w,h,side>0?0:.5,side>0?.5:1);
  const four=width/4;
  for (let i=0;i<4;i++) motif(wind.belt.surface,beltPiece(i+(depth>width?4:0)),HIZAM,a-(i+.5)*four,BELT_Y,four,BELT);
  for (const side of [-1,1]) wrap('samad',side,UNDER,.88,.86);
  if (stoneSide) for (let i=0;i<5;i++) wrap('takbir',stoneSide,7.55-1.12*i,.58,.90);
  if (yemeniSide) for (const [y0,y1] of [[9.06,9.275],[BASE+.30,8.12]]) {
    const [bx,by,bw]=PLAQUES.band, scale=bw/.42, span=y1-y0, parts=Math.ceil(span*scale/2048);
    for (let i=0;i<parts;i++) motif(wind.embroidery.surface,[bx,by,bw,span/parts*scale],plaqueAtlas,
      yemeniSide*a,y0+(i+.5)*span/parts,.42,span/parts,yemeniSide>0?0:.5,yemeniSide>0?.5:1);
  }
  const lamp=(name,x)=>plaque(name,x,UNDER,.50,.77);
  if (isFront) {
    lamp('living',-a+.86); lamp('glory',door+2.10); lamp('mercy',a-.92);
    plaque('tabletA',(door+2.10+a-.92)/2,UNDER,a-.92-(door+2.10)-1.05,.78);
  } else {
    lamp('glory',-a+.92); lamp('living',0); lamp('mercy',a-.92);
    plaque('tabletA',(a-.92)/2,UNDER,a-.92-1.05,.78); plaque('tabletB',-(a-.92)/2,UNDER,a-.92-1.05,.78);
  }
  batch(cloth, true);
  const pins=(x,y)=>wallPins(x,y,a,isFront?door:undefined,stoneSide);
  for (const mesh of cloth.children) {
    const own=[wind.silk,wind.belt,wind.embroidery].find(w=>w.surface===mesh.material);
    pinWind(mesh,own,pins,yaw);
  }

  buildFoundation(stonework,m,{a,z,yaw,isFront,stoneSide,yemeniSide,hijr},anchors);
  // The hem is rolled over a cord. The lashings run up behind it.
  for (const s of [-1,1]) wire(stonework,m.rope,[[-a,BASE+.016+.011*s,z+.019],[0,BASE+.016+.011*s,z+.023],[a,BASE+.016+.011*s,z+.019]],.012,40);
  batch(stonework);
}

// ---------------------------------------------------------------- Shadherwan
// The published count is 36 slabs, 7 cm thick: 13 from the Yemeni corner to
// the Black Stone, 15 along the back and 8 from the door to the next corner.
// That leaves none under the door and the Multazam, which have a stepped base
// here, and none on the side of the Hijr, which has its low step.
//
// A section runs from the floor to the hem as [distance from wall, height].
// SLOPE is its inclined face, measured by arc length from the foot.
const SLOPE=(()=>{
  const from=[.532,.104], to=[.044,.492], length=hypot(from[0]-to[0],to[1]-from[1]);
  const t=[(to[0]-from[0])/length,(to[1]-from[1])/length], n=[t[1],-t[0]], camber=l=>.010*sin(PI*clamp(l/length));
  const at=(l,lift=0)=>{ const h=camber(l)+lift; return [from[0]+t[0]*l+n[0]*h,from[1]+t[1]*l+n[1]*h]; };
  return {length,at,seat:.40,tilt:Math.atan2(-t[0],t[1])};
})();
// Depth of the round pocket against distance from its centre.
const POCKET=[[0,.034],[.030,.034],[.056,.034],[.0645,.0335],[.0685,.030],[.0705,.010],[.0725,.0045],[.0765,.0012],[.083,0],[.100,0],[.124,0],[.150,0]];
const pocketDepth=q=>{ for (let i=1;i<POCKET.length;i++) if (q<=POCKET[i][0]) {
  const [a,p]=POCKET[i-1],[b,r]=POCKET[i]; return mix(p,r,(q-a)/(b-a)); } return 0; };
const POCKET_LINES=[...POCKET.slice(1).map(([q])=>-q).reverse(),0,...POCKET.slice(1).map(([q])=>q)];
const CROWN=[[.034,.499],[.016,.502],[-.012,.502]];
const SLAB=[...[[.545,.004],[.545,.034],[.545,.062],[.545,.090],[.5435,.0975],[.5395,.1025]].map(p=>({p})),
  ...[0,.010,.030,.060,.095,.135,.180,.215,...POCKET_LINES.map(q=>SLOPE.seat+q),.575,.600,.620,SLOPE.length].map(l=>({p:SLOPE.at(l),l})),
  ...CROWN.map(p=>({p}))];
// Two bevelled risers and a sloped cap, under the door and the Multazam.
const STEPS=[[.545,.004],[.545,.022],[.545,.060],[.545,.110],[.545,.136],[.5425,.1455],[.536,.150],[.520,.1515],[.470,.153],[.420,.1545],
  [.392,.155],[.386,.158],[.384,.170],[.384,.210],[.384,.262],[.3815,.2715],[.375,.276],[.360,.2775],[.315,.279],[.285,.280],
  [.277,.284],[.262,.297],[.225,.332],[.175,.379],[.120,.429],[.075,.468],[.044,.492],...CROWN].map(p=>({p}));
const STEP=[[.450,.004],[.450,.022],[.450,.060],[.450,.105],[.4475,.120],[.441,.128],[.430,.1305],[.400,.1315],[.300,.133],[.180,.135],
  [.080,.136],[.035,.1365],[.010,.1365]].map(p=>({p}));

function buildFoundation(g,m,{a,z,yaw,isFront,stoneSide,yemeniSide,hijr},anchors) {
  const random=randomSource(Math.round(a*977)+Math.round((yaw+4)*131)), mottle=lattice(Math.round(yaw*50)+311);
  // `left` and `right` say how an end finishes: a joint, a mitre round the
  // corner of the building, or a free polished end.
  let cut=1;
  function course(rows,x0,x1,{left='joint',right='joint',ring=false,sheen=()=>0}={}) {
    const seam=.0032, xc=(x0+x1)/2, shades=[], finish=[];
    const tone=.945+.055*random(), warm=.012*(random()-.35), shift=[cut*.7548777+yaw,cut++*.5698403+a], flip=cut%2?1:-1, settle=.003*(random()-.5);
    const start=o=>left==='mitre'?-a-o+seam*.7:x0+(left==='free'?0:seam), stop=o=>right==='mitre'?a+o-seam*.7:x1-(right==='free'?0:seam);
    const edges=[0,.003,.009,.022,.045], inner=ring?.150:0, middle=ring?POCKET_LINES:[0];
    const spans=ring?3:5, columns=[];
    for (const d of edges) columns.push(o=>[start(o)+d,d,0]);
    for (let i=1;i<spans;i++) columns.push(o=>{ const s=start(o); return [mix(s+.045,xc-inner,i/spans),9,0]; });
    for (const q of middle) columns.push(()=>[xc+q,9,q]);
    for (let i=spans-1;i>0;i--) columns.push(o=>{ const e=stop(o); return [mix(e-.045,xc+inner,i/spans),9,0]; });
    for (const d of [...edges].reverse()) columns.push(o=>[stop(o)-d,-d-1e-9,0]);
    const run=[0]; rows.forEach(({p},j)=>{ if (j) run.push(run[j-1]+hypot(p[0]-rows[j-1].p[0],p[1]-rows[j-1].p[1])); });
    const nx=columns.length-1, ny=rows.length-1;
    const point=(i,j,record)=>{
      const {p,l}=rows[j], b=rows[max(0,j-1)].p, c=rows[min(ny,j+1)].p, k=hypot(c[0]-b[0],c[1]-b[1]);
      const n=[(c[1]-b[1])/k,(b[0]-c[0])/k];
      let [x,d]=columns[i](p[0]), [o,y]=p, depth=0;
      if (ring && l!==undefined) {
        let u=x-xc, v=l-SLOPE.seat;
        const q=max(abs(u),abs(v));
        if (q<.150) {
          // Square grid lines close up into circles towards the pocket.
          const f=mix(1,q/(hypot(u,v)||1),1-smooth(q,.083,.150));
          u*=f; v*=f; depth=pocketDepth(q);
          x=xc+u; [o,y]=SLOPE.at(SLOPE.seat+v);
        }
      }
      const near=abs(d), open=d<9 && (d>=0?left:right)==='free';
      const dip=near<9 ? (open?.006:.030)*(1-clamp(near/.003))+(near>0?.0030*(1-smooth(near,.002,.022)):0) : 0;
      const grain=mottle(x*2.2+shift[0],run[j]*5+shift[1])-.5, wave=.0022*(mottle(x*3+9,run[j]*4)-.5);
      const h=settle+wave-dip-depth;
      if (record) {
        const hem=max(0,.515-y)+max(0,o-.10)*3, seamed=1-smooth(near,.002,.016);
        let light=tone*(1-.42*exp(-max(0,y-.034)/.026))*(1-.50*exp(-hem/.030))*(1-(open?.1:.28)*seamed)*(1-.55*smooth(depth,.002,.028));
        // Dust and damp gather in the lowest hand's breadth of stone.
        const grime=clamp((1-smooth(y,.045,.145))*(.55+1.1*grain)+.35*seamed+.45*smooth(depth,.004,.03)+.5*exp(-hem/.022));
        light*=1+.030*grain;
        // A re-entrant line lies at the back of each tread.
        if (rows===STEPS) for (const [fo,fy] of [[.384,.155],[.281,.280]]) light*=1-.42*exp(-hypot(o-fo,y-fy)/.013);
        shades.push(light*(1+warm-.09*grime),light*(1-.13*grime),light*(1-warm-.20*grime));
        const use=smooth(y,.10,.30)*(.75+.5*mottle(x*1.4+3,y*3))+sheen(x);
        finish.push(clamp(mix(.40,.22,clamp(use))+.40*max(seamed,1-smooth(y,.02,.12),smooth(depth,.002,.02)),.17,.66));
      }
      return [x,y+n[1]*h,z+o+n[0]*h,flip*x*.62+shift[0],run[j]*.62+shift[1]];
    };
    const face=patch(g,m.plinth,nx,ny,(u,v)=>point(Math.round(u*nx),Math.round(v*ny),true));
    face.geometry.setAttribute('color',new THREE.Float32BufferAttribute(shades,3));
    face.geometry.setAttribute('polish',new THREE.Float32BufferAttribute(finish,1));
    // A free end shows the thickness of the block.
    for (const [end,i] of [[left,0],[right,nx]]) if (end==='free') {
      const side=i?1:-1, tint=[], rough=[];
      const cap=patch(g,m.plinth,4,ny,(u,v)=>{
        const j=Math.round(v*ny), [x,y,p]=point(i,j), t=side>0?u:1-u, back=mix(p,z-.012,t);
        const c=tone*(1-.42*exp(-max(0,y-.034)/.026))*(1-.25*t); tint.push(c,c*.985,c*.96); rough.push(mix(.34,.60,exp(-y/.05)));
        return [x,y,back,back*.62+shift[1],y*.62+shift[0]];
      });
      cap.geometry.setAttribute('color',new THREE.Float32BufferAttribute(tint,3));
      cap.geometry.setAttribute('polish',new THREE.Float32BufferAttribute(rough,1));
    }
    if (ring) { const [o,y]=SLOPE.at(SLOPE.seat); anchor(xc,y,o,-SLOPE.tilt); }
  }
  function anchor(x,y,o,tilt) {
    anchors.push(new THREE.Matrix4().makeRotationY(yaw).multiply(new THREE.Matrix4().makeTranslation(x,y,z+o))
      .multiply(new THREE.Matrix4().makeRotationX(tilt)));
  }
  // Grout shows 13 mm down in every joint, in a strip behind it.
  function grouting(rows,x,end) {
    const line=rows.filter((_,j)=>j%3===0||j>rows.length-3).map(({p})=>p);
    patch(g,m.grout,1,line.length-1,(u,v)=>{
      const [o,y]=line[Math.round(v*(line.length-1))], at=end==='left' ? -a-o+.012+.02*u : end==='right' ? a+o-.032+.02*u : x+.024*(u-.5);
      return [at,max(0,y-.013),z+max(-.004,o-.013)];
    });
  }
  function run(rows,x0,x1,count,{left='joint',right='joint',...rest}={}) {
    const step=(x1-x0)/count;
    for (let i=0;i<count;i++) course(rows,x0+i*step,x0+(i+1)*step,{left:i?'joint':left,right:i<count-1?'joint':right,...rest});
    for (let i=0;i<=count;i++) {
      const end=i?i<count?'joint':right:left;
      if (end!=='free') grouting(rows,x0+i*step,end==='mitre'?(i?'right':'left'):'');
    }
  }
  box(g,m.recess,2*a,BASE-.04,.22,0,BASE/2,z-.125);
  if (hijr) {
    // The threshold of the old foundation, .13 m high and .45 m deep, and the
    // dark course above it that carries the rings on this side.
    run(STEP,-a,a,11,{left:'free',right:'free'});
    for (let i=0;i<7;i++) box(g,m.granite,2*a/7-.005,BASE-.128,.05,(i-3)*2*a/7,(BASE+.128)/2,z-.005,.005);
    for (let i=0;i<6;i++) anchor((i-2.5)*a/3,.245,.052,0);
    for (let i=0;i<7;i++) { const stud=bead(g,m.brass,.017,(i-3)*a/3,.30,z+.021); stud.scale.z=.7; }
  } else if (isFront) {
    const door=-DOOR.x, near=door+1.20, corner=-a+.62;
    // One return block turns the Black Stone corner.
    run(SLAB,-a,corner,1,{left:'mitre',right:'free'});
    run(STEPS,corner,near,4,{sheen:x=>.55*exp(-(((x-door)/.85)**2))});
    run(SLAB,near,a,8,{left:'free',right:'free',ring:true});
  } else run(SLAB,-a,a,stoneSide?13:15,{left:stoneSide?'mitre':'free',right:'mitre',ring:true});
}

// One tie-down: ferrule, seat, staple, ring, and two braided cords that rise
// to the hem. X runs along the wall, Y up the slope and Z out of the stone.
function buildAnchors(parent,m,anchors) {
  const place=(geometry,x,y,z,rx=0,ry=0)=>geometry.applyMatrix4(new THREE.Matrix4().compose(new V(x,y,z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,0)),new V(1,1,1)));
  const lean=.35, staple=new THREE.TorusGeometry(.017,.0060,6,12,PI).scale(1,1.5,1).rotateX(PI/2).rotateY(0);
  // The staple arches along the slope, so the ring can swing up and down.
  staple.rotateZ(PI/2);
  const brass=mergeGeometries([
    place(new THREE.TorusGeometry(.0712,.0032,4,40),0,0,-.0045),
    place(new THREE.CylinderGeometry(.044,.050,.007,26),0,-.010,-.031,PI/2),
    place(staple,0,-.016,-.029),
    place(new THREE.TorusGeometry(.049,.0082,8,36),0,.030,-.003,lean),
    place(new THREE.SphereGeometry(.0075,7,5),.031,-.010,-.027), place(new THREE.SphereGeometry(.0075,7,5),-.031,-.010,-.027)
  ]);
  // Cast brass keeps its bright wear on top and dull oxide in the hollows.
  const noise=lattice(83), at=brass.attributes.position, polish=[];
  for (let i=0;i<at.count;i++) polish.push(clamp(.365+.24*(noise(at.getX(i)*60+7,at.getY(i)*60+at.getZ(i)*40)-.5)-1.6*at.getZ(i),.28,.45));
  brass.setAttribute('polish',new THREE.Float32BufferAttribute(polish,1));
  const strands=[];
  for (const s of [-1,1]) {
    const path=new THREE.CatmullRomCurve3([[s*.011,.074,.022],[s*.020,.110,.0195],[s*.034,.170,.0150],[s*.045,.222,.0100],[s*.050,.262,-.008]].map(p=>new V(...p)));
    for (let k=0;k<3;k++) strands.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({length:45},(_,i)=>{
      const t=i/44, a=t*TAU*7+k*TAU/3, p=path.getPoint(t);
      return new V(p.x+.0040*cos(a),p.y,p.z+.0040*sin(a));
    })),36,.0045,3));
    // Whipped round the ring where the cord is made fast.
    for (let i=0;i<4;i++) strands.push(place(new THREE.TorusGeometry(.0118,.0040,4,10),s*(.004+i*.0068),.0755-i*i*.0007,.0140,0,PI/2));
  }
  const root=group(parent,'Shadherwan • tie-down rings'), random=randomSource(5023), tint=new THREE.Color();
  for (const [name,geometry,material] of [['Shadherwan • brass rings',brass,m.anchor],['Shadherwan • lashings',mergeGeometries(strands),m.braid]]) {
    const mesh=new THREE.InstancedMesh(geometry,material,anchors.length);
    mesh.name=name; mesh.castShadow=mesh.receiveShadow=true;
    anchors.forEach((matrix,i)=>{
      mesh.setMatrixAt(i,matrix);
      if (material===m.anchor) mesh.setColorAt(i,tint.setRGB(.82+.18*random(),.80+.18*random(),.74+.22*random()));
    });
    root.add(mesh);
    finishInstances(mesh,true);
  }
}

// The leaves, their carved frame and the marble round it. The origin is the
// middle of the threshold on the wall face, and +Z points out to the visitor.
function buildDoor(parent,m,wind) {
  const g = group(parent,'Bab al-Kaaba',DOOR.x,DOOR.sill,-Z,PI);
  const w=DOOR.w, h=DOOR.h, back=DOOR.proud-DOOR.depth, art=DOOR_ART, S=art.scale, atlas={w:art.size,h:art.size};
  const splayW=.36, outer=w/2+splayW, crown=h+.34, foot=-.06;
  // Leaf artwork is sampled by position, so relief and geometry always agree.
  const leafUV=(x,y)=>[(x+w/2)*S/art.size,1-(h-y)*S/art.size];
  function face(nx,ny,point) {
    return patch(g,m.chasedGold,nx,ny,(u,v)=>{ const [x,y,z]=point(u,v); return [x,y,z,...leafUV(x,y)]; });
  }
  box(g,m.recess,2.3,3.7,.05,0,1.72,back-.07);
  for (const s of [-1,1]) {
    const cx=s*w/4, half=w/4-.004;
    // Panel fields sit 28 mm behind the stiles and rails.
    face(2,2,(u,v)=>[cx+(u-.5)*2*half,.0+v*h,back-.028]);
    const panels=Object.values(PANELS).sort((a,b)=>a[0]-b[0]), stile=(2*half-.66)/2;
    for (const side of [-1,1]) face(1,1,(u,v)=>[cx+side*(half-stile/2)+(u-.5)*stile,v*h,back]);
    let y0=0;
    for (const [y,,ph] of [...panels,[h,0,0]]) {
      const y1=y-ph/2, base=y0;
      if (y1>base+.004) face(1,1,(u,v)=>[cx+(u-.5)*.66,mix(base,y1,v),back]);
      y0=y+ph/2;
    }
    // Stepped frames round every panel, falling to the field.
    for (const [y,pw,ph] of panels) {
      const deep=ph>.3;
      moulding(g,m.leaf,rect(cx,y,pw,ph),deep ?
        [[-.016,back],[-.013,back+.015],[-.003,back+.017],[.003,back+.006],[.012,back+.004],[.016,back-.010],[.026,back-.012],[.030,back-.028]] :
        [[-.010,back],[-.007,back+.010],[0,back+.010],[.006,back-.004],[.010,back-.027]]);
    }
    // Head arch in relief above the great roundel.
    {
      const [y,pw,ph]=PANELS.arch, x0=pw/2-.045, arch=[];
      arch.push([-x0,-ph/2+.045],[-x0,.05]);
      for (let i=1;i<=10;i++) { const t=i/10; arch.push([-x0*(1-t)**.62,.05+(ph/2-.10)*sin(t*PI/2)**1.25]); }
      const curve=[...arch,...arch.slice(0,-1).reverse().map(([x,v])=>[-x,v])];
      wire(g,m.leaf,curve.map(([x,v])=>[cx+x,y+v,back-.020]),.0095,90);
      disc(cx,y-.10*ph,.180,.014,.024,0);
    }
    for (const [key,rays] of [['sun',32],['fatiha',0]]) disc(cx,PANELS[key][0],.283,.030,.026,rays);
    // Eight-pointed star in the foot panel, stepped down into the field.
    {
      const [y]=PANELS.star, star=[];
      for (let i=0;i<16;i++) { const a=-i*TAU/16, d=.216*(i%2?.765:1); star.push([cx+d*sin(a),y+d*cos(a)]); }
      moulding(g,m.leaf,star,[[-.010,back-.028],[-.006,back+.002],[.002,back+.006],[.008,back-.006],[.014,back-.010],[.020,back-.034]]);
      disc(cx,y,.100,.016,.020,0);
      for (const qx of [-1,1]) for (const qy of [-1,1]) bead(g,m.leaf,.022,cx+qx*.262,y+qy*.198,back-.020).scale.z=.7;
    }
    // Kick rail, studs on the stiles, and the ring handle on its boss.
    box(g,m.leaf,2*half,.075,.014,cx,.040,back+.006,.006);
    for (let i=0;i<30;i++) bead(g,m.leaf,.0105,cx+s*(half-.030),.13+i*.1035,back+.002).scale.z=.75;
    const kx=s*.205, ky=1.905, front=back+.024;
    const boss=turned(g,m.leaf,[[0,.058],[.013,.057],[.020,.048],[.017,.036],[.030,.028],[.036,.014],[.050,.010],[.054,0]],28);
    boss.rotation.x=PI/2; boss.position.set(kx,ky,back+.006);
    const ring=loop(g,m.leaf,.078,.0115,kx,ky-.074,front+.014,48); ring.rotation.x=.10;
    for (const a of [-2.4,-1.57,-.74]) { const b=bead(g,m.leaf,.018,kx+.078*cos(a),ky-.074+.078*sin(a),front+.014); b.scale.set(.8,.8,1); }
  }
  // Round plate raised on a rolled rim. It carries the drawing on a shallow dome.
  function disc(cx,cy,r,rim,dome,rays) {
    const mesh=patch(g,m.chasedGold,rays?128:72,9,(u,v)=>{
      const t=1-v, a=u*TAU, q=r*t*(rays&&v<.25 ? 1+.022*cos(rays*a)*(1-v*4) : 1);
      const lift=v<.12 ? -.026+(rim+.026)*(v/.12) : rim*.72+dome*sin(min(1,(v-.12)/.88)*PI/2)*.55;
      const x=cx+q*cos(a), y=cy+q*sin(a);
      return [x,y,back-.002+lift,...leafUV(x,y)];
    });
    closeSeam(mesh.geometry,rays?128:72,9);
    const cord=loop(g,m.leaf,r*.945,.0062,cx,cy,back+rim*.98,rays?96:64); cord.scale.z=.8;
  }
  // The nose of the door: two heavy half-round bars that close on each other.
  for (const s of [-1,1]) {
    patch(g,m.leaf,12,1,(u,v)=>{
      const a=PI*u; return [s*.0235-.0215*cos(a),.02+v*(h-.04),back+.004+.034*sin(a),u*.07,v*3];
    });
    for (let i=0;i<9;i++) for (const d of [-.018,0,.018])
      loop(g,m.leaf,.0205,.0042,s*.0235,.16+i*.36+d,back+.006,20).rotation.x=PI/2;
  }
  // Lock: a square bar through two staples, with turned ends and a key plate.
  const ly=PANELS.lock[0];
  box(g,m.leaf,.60,.078,.066,0,ly,back+.058,.014);
  for (const s of [-1,1]) {
    box(g,m.leaf,.052,.128,.052,s*.165,ly,back+.034,.010);
    const cap=turned(g,m.leaf,[[.034,0],[.044,.010],[.044,.022],[.030,.030],[.034,.044],[.026,.064],[0,.072]],24);
    cap.rotation.z=-s*PI/2; cap.position.set(s*.292,ly,back+.058);
    box(g,m.leaf,.012,.094,.080,s*.250,ly,back+.058,.004);
  }
  const plate=turned(g,m.leaf,[[0,.014],[.016,.014],[.020,.008],[.029,.007],[.031,0]],28);
  plate.rotation.x=PI/2; plate.position.set(0,ly,back+.090);
  box(g,m.recess,.006,.024,.004,0,ly,back+.1045);

  // Splayed gold jambs and lintel. Six names stand on each side, three on top.
  const depthOut=DOOR.proud-.012, bevelled=(q,v)=>[mix(w/2,outer,q),mix(back-.004,depthOut,q),v];
  const strip=(region,u,v)=>[(region[0]+u*art.splay*S)/art.size,v];
  for (const s of [-1,1]) {
    const region=s>0?art.right:art.left;
    patch(g,m.chasedGold,4,24,(u,v)=>{
      const q=s>0?u:1-u, [x,z]=bevelled(q), y=mix(foot,mix(h,crown,q),v);
      return [s*x,y,z,...strip(region,u,(y-art.bottom)/(art.top-art.bottom))];
    });
    for (let i=0;i<6;i++) stud(s,region,medallion(i));
    // Beaded roll where the splay meets the leaf and where it meets the marble.
    for (const [q,r] of [[.03,.011],[.97,.013]]) {
      const [x,z]=bevelled(q);
      wire(g,m.leaf,[[s*x,foot,z+.004],[s*x,1.6,z+.004],[s*x,mix(h,crown,q),z+.004]],r,2);
    }
  }
  function stud(s,region,y) {
    const mesh=patch(g,m.chasedGold,56,7,(u,v)=>{
      const a=u*TAU, t=1-v, r=.136*t, across=r*cos(a), up=r*sin(a);
      const lift=v<.16 ? .022*v/.16 : .016+.018*sin((v-.16)/.84*PI/2);
      const q=.5+across/art.splay, [x,z]=bevelled(s>0?q:1-q);
      return [s*(x-lift*.77),y+up,z+lift*.64,...strip(region,q,(y+up-art.bottom)/(art.top-art.bottom))];
    });
    closeSeam(mesh.geometry,56,7);
  }
  // The lintel artwork lies on its side in the atlas.
  const [lx]=art.lintel, over=(x,q)=>[(lx+(1-q)*art.splay*S)/art.size,.5+x*S/art.size];
  patch(g,m.chasedGold,20,4,(u,v)=>{
    const half=mix(w/2,outer,v), x=(u-.5)*2*half;
    return [x,mix(h,crown,v),mix(back-.004,depthOut,v),...over(x,v)];
  });
  for (let i=-1;i<=1;i++) {
    const mesh=patch(g,m.chasedGold,56,7,(u,v)=>{
      const a=u*TAU, r=.136*(1-v), x=i*.60+r*cos(a), q=.5+r*sin(a)/art.splay;
      const lift=v<.16 ? .022*v/.16 : .016+.018*sin((v-.16)/.84*PI/2);
      return [x,mix(h,crown,q)-lift*.77,mix(back-.004,depthOut,q)+lift*.64,...over(x,q)];
    });
    closeSeam(mesh.geometry,56,7);
  }
  for (const [q,r] of [[.03,.011],[.97,.013]]) {
    const half=mix(w/2,outer,q), y=mix(h,crown,q), z=mix(back-.004,depthOut,q)+.004;
    wire(g,m.leaf,[[-half,y,z],[0,y,z],[half,y,z]],r,2);
  }
  // Threshold: a gold sill on a marble step.
  box(g,m.leaf,w+.06,.030,DOOR.depth-.02,0,-.012,back+DOOR.depth/2-.02,.008);
  box(g,m.marble,2*outer+.20,.085,.30,0,-.072,DOOR.proud-.135,.014);
  // White marble surround with a chamfer, a fillet and a carved ovolo.
  const top=crown, side=outer;
  moulding(g,m.marble,[[side+.115,-.115],[side+.115,top+.115],[-side-.115,top+.115],[-side-.115,-.115]],
    [[0,-.02],[0,.030],[.010,.040],[.034,.040],[.038,.034],[.044,.034],[.050,DOOR.proud],[.084,DOOR.proud],[.094,DOOR.proud-.006],[.117,DOOR.proud-.030]],false);
  for (let i=0;i<44;i++) for (const s of [-1,1]) bead(g,m.marble,.0135,s*(side+.0915),-.09+i*.0845,.040).scale.set(.62,1.25,.7);
  for (let i=0;i<30;i++) bead(g,m.marble,.0135,(i-14.5)*.0845,top+.0915,.040).scale.set(1.25,.62,.7);
  batch(g);

  buildCurtain(parent,m,wind);
}

// Join the shading normals of the first and last columns of a closed patch.
function closeSeam(geometry,nx,ny) {
  const normals=geometry.attributes.normal, n=new V(), other=new V();
  for (let j=0;j<=ny;j++) {
    const a=j*(nx+1), b=a+nx;
    n.fromBufferAttribute(normals,a).add(other.fromBufferAttribute(normals,b)).normalize();
    normals.setXYZ(a,n.x,n.y,n.z); normals.setXYZ(b,n.x,n.y,n.z);
  }
}

// The Sitara hangs whole from a rail under the belt to the head of the door.
// Below that it is cut in two leaves, drawn aside so that the gold shows.
function buildCurtain(parent,m,wind) {
  const curtain = group(parent,'Sitara • parted embroidered silk',DOOR.x,0,-Z,PI);
  const top=9.10, hem=2.68, half=1.70, slit=5.66;
  for (const side of [-1,1]) {
    patch(curtain,wind.surface,72,124,(u,v)=>{
      const s=side<0 ? 1-u : u, y0=mix(hem,top,v), open=clamp((slit-y0)/(slit-hem));
      const inner=1.02*open**.80, outer=half+.17*open**1.5, gather=1-(outer-inner)/half;
      // The width lost to the opening goes into deeper pleats.
      const phase=s*5+.10*sin(y0*1.3)+.04*side;
      const pleat=sin(phase*TAU)*(.55+.45*s)+.30*sin(phase*2*TAU+1.1+y0*.4);
      const flute=.012*sin(s*19+y0*.7)+.008*sin(s*33-y0*1.1);
      const x=side*(mix(inner,outer,s)+.010*open*cos(phase*TAU));
      const y=y0+open*(.10*(1-s)+.012*cos(phase*TAU));
      const z=.150+flute*(1-gather)+pleat*(.006+.115*gather)+open*(.075-.035*s);
      return [x,y,z,(u+(side>0 ? 1 : 0))*.5,v];
    });
  }
  batch(curtain, true);
  pinWind(curtain.children[0], wind, (_x, y) => {
    const [weight, slope] = attachmentRamp(top - y - .035, top - hem - .035);
    return [weight, 0, -slope];
  }, 1.4);
  // Rail, finials and the ties that carry the curtain.
  const rail=cylinder(curtain,m.brass,.017,.017,2*half+.14,0,top+.012,.150,18); rail.rotation.z=PI/2;
  for (const s of [-1,1]) bead(curtain,m.polished,.030,s*(half+.085),top+.012,.150);
  for (let i=0;i<18;i++) loop(curtain,m.brass,.026,.0045,(i-8.5)*.196,top+.006,.150,18).rotation.y=PI/2;
  const pinned=curtain.children[0], fittings=group(curtain,'Curtain rail');
  for (const mesh of [...curtain.children]) if (mesh!==pinned && mesh.isMesh) fittings.attach(mesh);
  batch(fittings);
}

// Al-Hajar al-Aswad. A section is given by its distance k from the centre of
// the housing, 1 at the rim, and its height above the curve of the silk, so
// the silver grows out of the cloth.
function buildStone(parent,m) {
  const g = group(parent,'Hajar al-Aswad • silver surround',X,STONE,-Z,3*PI/4);
  const RX=.205, RY=.275, noise=lattice(171);
  // A beaten ovoid: broad below, drawn in at the crown, and not quite even.
  const outline=(a,k)=>{
    const c=cos(a), s=sin(a), uneven=1+.012*sin(2*a+.7)+.008*sin(3*a+2.1);
    return [k*RX*uneven*c*(1-.17*s-.05*s*s)+k*.006*s, k*RY*uneven*(s+.05*(1-s*s))];
  };
  // Surface of the silk along the line that bisects the corner. The bowl
  // stands 20 mm further out, clear of the cloth behind it.
  const corner=(x,k,y=0)=>{
    const turn=turnAt(STONE+y,true), lift=.020*(1-smooth(k,.80,.94));
    return lift+(abs(x)<turn*Math.SQRT1_2 ? -turn*Math.SQRT2+sqrt(turn*turn-x*x) : -abs(x));
  };
  const on=(a,k,lift)=>{ const [x,y]=outline(a,k); return [x,y,lift+corner(x,k,y)]; };
  function section(material,profile,columns=192,wave) {
    const curve=new THREE.CatmullRomCurve3(profile.map(([k,h])=>new V(k,h,0)),false,'centripetal');
    const rows=profile.length*4, points=curve.getPoints(rows), length=[0];
    for (let i=1;i<=rows;i++) length.push(length[i-1]+hypot((points[i].x-points[i-1].x)*.25,points[i].y-points[i-1].y));
    const mesh=patch(g,material,columns,rows,(u,v)=>{
      const j=Math.round(v*rows), a=u*TAU, p=points[j];
      return [...on(a,p.x,p.y+(wave?wave(a,p.x):0)),u*5,length[j]*3.4];
    });
    closeSeam(mesh.geometry,columns,rows);
    if (material.vertexColors) paint(mesh,i=>patina(points[Math.floor(i/(columns+1))].x,i%(columns+1)/columns*TAU));
    return mesh;
  }
  // The bowl hides part of the sky from itself, and tarnish stays wherever a
  // hand never reaches: in the step, beside the cords and down the scoop.
  function paint(mesh,tone) {
    const n=mesh.geometry.attributes.position.count, colours=new Float32Array(3*n);
    for (let i=0;i<n;i++) { const t=tone(i); colours.set([t,t*mix(.965,1,t),t*mix(.90,1,t)],3*i); }
    mesh.geometry.setAttribute('color',new THREE.BufferAttribute(colours,3));
    return mesh;
  }
  const patina=(k,a)=>{
    const groove=(at,width,depth)=>1-depth*exp(-(((k-at)/width)**2));
    const smoke=.80+.32*(noise(cos(a)*3+k*9+5,sin(a)*3+k*6)-.5);
    return clamp(smoke*mix(.20,1,smooth(k,.435,.68))*groove(.880,.018,.62)*groove(.506,.014,.40)*groove(1.066,.014,.5)*(k<.45?.8:1),.05,1);
  };
  const beat=(a,k)=>.0022*(noise(cos(a)*7+40,sin(a)*7+k*24)-.5)+.0011*(noise(cos(a)*19+4,sin(a)*19+k*50)-.5);
  // Raised outer flange, beaten by hand and rolled over the edge of the silk.
  section(m.hammered,[[1.062,-.010],[1.064,.006],[1.052,.019],[1.026,.028],[.985,.031],[.940,.029],[.905,.023],[.888,.015]],176,beat);
  // Step, burnished swell, then a deep scoop that funnels in to the stone.
  section(m.silver,[[.893,.015],[.880,.012],[.866,.018],[.852,.030],[.825,.043],[.780,.056],[.725,.064],[.670,.066],
    [.618,.061],[.575,.050],[.540,.037],[.510,.026],[.485,.019]],176,(a,k)=>beat(a,k)*.45);
  // Bevelled lip, turned down into the cavity.
  section(m.hammered,[[.490,.018],[.482,.026],[.466,.029],[.450,.026],[.437,.018],[.428,.005],[.422,-.014],[.418,-.040]],128,(a,k)=>beat(a,k)*.6);
  const cord=(k,h,r)=>paint(wire(g,m.silver,Array.from({length:97},(_,i)=>on(i*TAU/96,k,h)),r,144),()=>.80);
  cord(.884,.018,.0036); cord(.494,.0215,.0030);
  for (let i=0;i<24;i++) {
    const [x,y,z]=on((i+.5)*TAU/24,.952,.031);
    const nail=paint(bead(g,m.silver,.0072,x,y,z-.001),()=>.92); nail.scale.z=.6;
  }

  // The silk is cut to the oval, turned over a padded roll and stitched down
  // with gold. Its outer edge lies flat on the wall.
  section(m.rope,[[1.034,.004],[1.050,.015],[1.078,.0205],[1.110,.0185],[1.140,.0105],[1.160,.002],[1.168,-.008]],128);
  const ribbon=(k,h,r,waves,sway,lift)=>wire(g,m.brass,Array.from({length:waves*8+1},(_,i)=>{
    const t=i/(waves*8), a=t*TAU; return on(a,k+sway*cos(a*waves),h+lift*sin(a*waves)); }),r,waves*8);
  // Two plies of laid thread along the silver, a zigzag, and an outer cord.
  ribbon(1.066,.0205,.0024,64,.005,.0018); ribbon(1.066,.0205,.0024,64,-.005,-.0018);
  ribbon(1.105,.0200,.0015,72,.018,0);
  ribbon(1.139,.0125,.0021,64,.004,.0015); ribbon(1.139,.0125,.0021,64,-.004,-.0015);

  // The bed: wax, musk and amber pressed in by thumb, higher at the silver.
  const nx=120, ny=40;
  const bed=(x,y,k)=>-.014+.0045*(noise(x*85+9,y*85)-.5)+.0020*(noise(x*230,y*230+5)-.5)+.012*smooth(k,.33,.43);
  const paste=patch(g,m.paste,nx,ny,(u,v)=>{
    const a=u*TAU, k=.432*(1-v), [x,y]=outline(a,k);
    return [x,y,bed(x,y,k)+corner(x,k),x*5.5,y*5.5];
  });
  closeSeam(paste.geometry,nx,ny);

  // Eight fragments, each a separate worn pebble: [x, y, half length, half
  // width, turn, height]. Broken planes cut the dome, then hands round them.
  const parts=[[-.026,.059,.0414,.0305,.45,.022],[.029,.067,.0302,.0237,-.35,.018],[.054,.020,.0213,.0350,.15,.019],[.008,.017,.0370,.0316,.65,.026],
    [-.047,.006,.0246,.0350,-.2,.020],[-.026,-.045,.0403,.0294,.45,.023],[.032,-.038,.0336,.0316,-.5,.021],[.004,-.086,.0336,.0181,.12,.016]];
  parts.forEach(([px,py,rx,ry,turn,height],n)=>{
    const random=randomSource(2203+n*97), hue=random(), around=72, up=26, colours=[], c=cos(turn), s=sin(turn);
    const planes=Array.from({length:7},()=>{ const a=random()*TAU, tilt=.25+.75*random(); return [cos(a)*tilt,sin(a)*tilt,.80+.42*random()]; });
    const reach=a=>.95+.055*cos(a*(3+n%2)+n*1.9)+.022*cos(a*5+n)+.13*(noise(cos(a)*1.6+n*7,sin(a)*1.6+n*3)-.5);
    const pebble=patch(g,m.stone,around,up,(u,v)=>{
      const a=u*TAU, d=(1-v)**.80, q=d*reach(a), p=[q*cos(a),q*sin(a)];
      let dome=sqrt(max(0,1-d**2.7));
      // Smooth minimum of the dome and its chipped planes.
      for (const [i,j,o] of planes) { const f=o-i*p[0]-j*p[1], e=max(0,.10-abs(dome-f))/.10; dome=min(dome,f)-e*e*.025; }
      const x=px+rx*p[0]*c-ry*p[1]*s, y=py+rx*p[0]*s+ry*p[1]*c;
      const rough=.0022*(noise(x*95+n*11,y*95)-.5)+.0010*(noise(x*260,y*260+n)-.5);
      // The rim runs on down into the paste, so no edge can float.
      const lift=bed(x,y,0)-.006*smooth(d,.90,1)+dome*height*.92+rough*(1-d*d);
      const shade=(.50+.50*smooth(dome,.02,.55))*(.86+.28*hue);
      colours.push(shade,shade*(.96+.05*hue),shade);
      return [x,y,lift+corner(x,.2),x*5.5+n*.37,y*5.5+n*.61];
    });
    closeSeam(pebble.geometry,around,up);
    pebble.geometry.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  });
  batch(g);
}

function buildRoof(parent,m) {
  const g = group(parent,'Roof • marble paving and parapet');
  const deck = H-.49;
  box(g,m.joint,2*X-.3,.18,2*Z-.3,0,deck-.101,0);
  for (let i=0;i<10;i++) for (let j=0;j<9;j++) {
    const dx=(2*X-.3)/10,dz=(2*Z-.3)/9;
    box(g,m.marble,dx-.009,.051,dz-.009,(i-4.5)*dx,deck-.025,(j-4)*dz);
  }
  for (const side of [-1,1]) {
    box(g,m.marble,2*X-.12,.436,.37,0,H-.27,side*(Z-.240),.023);
    box(g,m.marble,.37,.436,2*Z-.12,side*(X-.240),H-.27,0,.023);
    box(g,m.silk,2*X-.10,.081,.42,0,H-.0405,side*(Z-.245),.030);
    box(g,m.silk,.42,.081,2*Z-.86,side*(X-.245),H-.0405,0,.030);
    for (let i=-9;i<=9;i++) loop(g,m.brass,.04,.006,i*.65,H-.127,side*(Z-.434),16);
    for (let i=-8;i<=8;i++) loop(g,m.brass,.04,.006,side*(X-.434),H-.127,i*.62,16).rotation.y=PI/2;
  }
  batch(g);
}

// Mizab al-Rahmah: 1.95 m of trough clear of the wall, .26 m wide with cheeks
// .23 m high. Its lip rolls over into a hanging tongue.
function buildSpout(parent,m) {
  const spout = group(parent,'Mizab al-Rahma',-X,H-.60,0,-PI/2);
  const wide=.13, tall=.23, reach=1.95, thick=.016;
  // Section from the outer edge of one flange, round the trough, to the other.
  const wall=[[wide+.052,tall+.026],[wide+.055,tall+.012],[wide+.046,tall+.004],[wide+.010,tall-.018],[wide,tall-.040],
    [wide,.030],[wide-.008,.006],[wide-.026,-.006]];
  const outer=[...wall,...wall.map(([x,y])=>[-x,y]).reverse()];
  const lining=[[wide+.052,tall+.026],[wide+.030,tall+.022],[wide-thick,tall-.022],[wide-thick,.034],[wide-.042,.014]];
  const inner=[...lining,...lining.map(([x,y])=>[-x,y]).reverse()].reverse();
  for (const section of [outer,inner]) {
    for (let i=1;i<section.length;i++) patch(spout,m.polished,1,12,(u,v)=>{
      const [x,y]=section[i-1+u];
      return [x,y+.012*(1-v),-.10+v*(reach+.10),u*.1,v*2];
    });
  }
  for (const s of [-1,1]) {
    // Inscribed cheek panels, a rolled lip, beads and moulded bands.
    const [ax,ay,aw,ah]=DOOR_ART.spout, size=DOOR_ART.size;
    patch(spout,m.chasedGold,8,1,(u,v)=>{
      const along=s>0?1-u:u;
      return [s*(wide+.0045),mix(.040,tall-.052,v),mix(.10,reach-.12,along),(ax+u*aw)/size,1-(ay+(1-v)*ah)/size];
    });
    for (const y of [.034,tall-.046]) wire(spout,m.leaf,[[s*(wide+.005),y,.02],[s*(wide+.005),y,1],[s*(wide+.005),y,reach]],.0058,4);
    wire(spout,m.leaf,[[s*(wide+.054),tall+.022,-.06],[s*(wide+.054),tall+.020,1],[s*(wide+.054),tall+.018,reach+.01]],.0125,4);
    for (let i=0;i<34;i++) bead(spout,m.leaf,.0088,s*(wide+.040),tall-.004,.05+i*.0565);
    for (const z of [.055,reach-.075]) box(spout,m.leaf,.014,tall-.03,.030,s*(wide+.003),tall/2-.004,z,.005);
    // Raking struts from the parapet, held by collars.
    wire(spout,m.polished,[[s*.40,.62,-.10],[s*.385,.575,.10],[s*.300,.44,.62],[s*(wide+.066),tall+.040,1.30]],.0135,40);
    bead(spout,m.leaf,.026,s*(wide+.064),tall+.036,1.30); bead(spout,m.leaf,.022,s*.395,.60,.02);
    wire(spout,m.polished,[[s*.36,-.30,.055],[s*.32,-.16,.24],[s*.21,-.055,.46],[s*.07,-.012,.62]],.0105,30);
    bead(spout,m.leaf,.020,s*.07,-.010,.62);
  }
  // Lip and tongue in one sheet: over the edge, down, and in to a rounded tip.
  const roll=.115, drop=.33, path=t=>{
    const bend=.42;
    if (t<bend) { const a=t/bend*PI/2; return [.004-roll*(1-cos(a)),reach-.02+roll*sin(a)]; }
    return [.004-roll-(t-bend)/(1-bend)*drop,reach-.02+roll];
  };
  for (const [scale,lift,material] of [[1,0,m.polished],[.80,.011,m.chasedGold]]) for (const face of [1,-1]) {
    if (face<0 && lift) continue;
    patch(spout,material,14,40,(u,v)=>{
      const t=1-v, start=lift ? .46 : 0, k=mix(start,lift ? .955 : 1,t), [y,z]=path(k), q=(u-.5)*2*face;
      // The tongue flares a little, then closes in a round end.
      const tip=clamp((k-.80)/.20), half=wide*scale*(1+.10*sin(k*PI))*sqrt(max(0,1-tip*tip*.985));
      const x=q*half, dish=.010*q*q;
      return [x,y,z+face*.006+lift+dish*(k>.42?1:0),.5+x*.5*.28,.93+(1-t)*.05];
    });
  }
  const rim=Array.from({length:41},(_,i)=>{
    const t=i/20-1, k=1-abs(t)*.58, [y,z]=path(k), tip=clamp((k-.80)/.20);
    return [Math.sign(t)*wide*(1+.10*sin(k*PI))*sqrt(max(0,1-tip*tip*.985)),y,z+.014];
  });
  wire(spout,m.leaf,rim,.0085,120);
  turned(spout,m.leaf,[[0,-.066],[.010,-.060],[.017,-.044],[.010,-.028],[.020,-.016],[.013,0],[0,.004]],20).position.set(0,.004-roll-drop-.002,reach-.02+roll+.008);
  // The pierced gold apron on the wall behind it, refs/03a.
  patch(spout,m.embroidery,22,14,(u,v)=>[(u-.5)*1.50,mix(-.70,.17,v),.075+.012*sin(u*PI)],PLAQUES.mizab,plaqueAtlas);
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
      wall:{value:new THREE.Vector4(X,Z,FOOT+.045,.45)},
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
      uniform vec4 wall;
      uniform vec3 maqam, hijr;
      void main() {
        // The Shadherwan on three sides, and the low step towards the Hijr.
        float d=length(max(abs(p-vec2(.5*wall.z,0.))-vec2(wall.x+.5*wall.z,wall.y+wall.z),0.));
        d=min(d,length(max(abs(p+vec2(wall.x+.5*wall.w,0.))-vec2(.5*wall.w,wall.y),0.)));
        float m=max(0.,length(p-maqam.xy)-maqam.z+.045);
        vec2 v=vec2(p.x-hijr.x,abs(p.y));
        float r=v.x<0. ? abs(length(v)-hijr.y) : length(v-vec2(0.,hijr.y));
        float dist=min(d,min(m,max(0.,r-hijr.z)));
        // Damp, foot-worn band where washing water dries against the stone.
        float edge=.5+.5*sin(p.x*3.1+1.7*sin(p.y*2.3))*sin(p.y*2.7+p.x);
        float worn=.20*exp(-dist*(9.+6.*edge));
        gl_FragColor=vec4(.025,.02,.018,.39*exp(-5.*dist)+.14*exp(-dist*1.3)+.22*exp(-26.*d));
        gl_FragColor.rgb+=vec3(.05,.036,.022)*worn*2.6;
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
  const plinth=FOOT+.045;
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
    belt: windMaterial(m.belt, time),
    embroidery: windMaterial(m.embroidery, time)
  };
  const curtainWind = windMaterial(m.sitara, time, true);
  const root=group(scene,'Kaaba precinct',0,0,0,KAABA.yaw), anchors=[];
  const kaaba=group(root,'Kaaba');
  buildFace(kaaba,m,{width:2*X,depth:2*Z,yaw:PI,isFront:true,stoneSide:-1},wallWind,anchors);
  buildFace(kaaba,m,{width:2*Z,depth:2*X,yaw:PI/2,stoneSide:1,yemeniSide:-1},wallWind,anchors);
  buildFace(kaaba,m,{width:2*X,depth:2*Z,yaw:0,yemeniSide:1},wallWind,anchors);
  buildFace(kaaba,m,{width:2*Z,depth:2*X,yaw:-PI/2,hijr:true},wallWind,anchors);
  buildAnchors(kaaba,m,anchors);
  buildDoor(kaaba,m,curtainWind);
  buildStone(kaaba,m);
  buildRoof(kaaba,m);
  buildSpout(kaaba,m);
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
