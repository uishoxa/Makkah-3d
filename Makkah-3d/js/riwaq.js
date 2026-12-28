import * as THREE from 'three';
import { groundStone } from './atmosphere.js';
import { configure, surface, metal, reflection, relief, sobelNormals, wornCarpet } from './textures.js';
import { directionBoard, BOARD, boardFinishes } from './wayfinding.js';
import { finishInstances } from './instances.js';
import { bounceFinishes, floorPool, ceilingHalo, wayfindingStand, signBoard, coolerStack, COOLERS, quranShelf, rahal, zamzamDispenser, uplight, woodFinishes, UPLIGHTS, SHELF, RAHAL, DISPENSER } from './fittings.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PLAN } from './world.js';

const { PI, sin, cos, hypot } = Math;
const TAU = 2 * PI;
const BAY = 9.6;
const JAMB = .93;
const JAMB_OFFSET = (BAY - JAMB) / 2;
const REAR = 1.275;
const SETBACK = 1.13;
const ROOF = 20.6;
const BALUSTRADE_TOP = 1.2225;
const BALUSTRADE_BASE = -.795;
const ROOF_RAIL_TOP = 21.7725;
const FRONT_PIER = 1.62;
const REAR_PIER = 1.18;
const SECTORS = 4;
const GATE_HALF = 6.35;

// The Stage 1 disc's first indexed strip runs from the origin to the field
// border. Read that border in world metres, including its rounded corners.
function perimeter(scene) {
  const floor = scene.getObjectByName('Polished Mataf');
  if (!floor) throw new Error('Build the Mataf floor before the Riwaq.');
  const positions = floor.geometry.getAttribute('position');
  floor.updateWorldMatrix(true, false);
  const points = [];
  for (let i = 0; i < positions.count; i += 2) {
    const center = new THREE.Vector3().fromBufferAttribute(positions, i);
    if (center.lengthSq() > 1e-8) break;
    const rim = new THREE.Vector3().fromBufferAttribute(positions, i + 1);
    floor.localToWorld(rim);
    points.push(new THREE.Vector2(rim.x, rim.z));
  }
  if (points.length < 8) throw new Error('Missing Mataf field perimeter.');
  const edges = [];
  let length = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    const span = a.distanceTo(b);
    edges.push({ a, delta: b.clone().sub(a), start: length, span });
    length += span;
  }
  function at(distance) {
    const s = THREE.MathUtils.euclideanModulo(distance, length);
    const edge = edges.find(e => s < e.start + e.span) ?? edges.at(-1);
    return edge.a.clone().addScaledVector(edge.delta, (s - edge.start) / edge.span);
  }
  function intersect(angle) {
    const dir = new THREE.Vector2(sin(angle), -cos(angle));
    for (const edge of edges) {
      const cross = dir.cross(edge.delta);
      if (Math.abs(cross) < 1e-9) continue;
      const t = edge.a.cross(dir) / cross;
      if (t >= 0 && t <= 1 && edge.a.cross(edge.delta) / cross > 0)
        return edge.start + edge.span * t;
    }
    throw new Error('Entrance axis misses Mataf perimeter.');
  }
  return { length, at, intersect };
}

function layout(scene) {
  const ring = perimeter(scene);
  const gates = Array.from({length: SECTORS}, (_, i) =>
    ring.intersect(PLAN.north + i * PI / 2));
  const bays = [];
  for (let sector = 0; sector < SECTORS; sector++) {
    const gate = gates[sector];
    const next = gates[(sector + 1) % SECTORS];
    const span = THREE.MathUtils.euclideanModulo(next - gate, ring.length) - 2 * GATE_HALF;
    const count = Math.round(span / BAY);
    const add = (start, end, entrance, historic) => {
      bays.push({ a: ring.at(start), b: ring.at(end), entrance, historic, sector });
    };
    add(gate - GATE_HALF, gate + GATE_HALF, true, false);
    for (let i = 0; i < count; i++) {
      const start = gate + GATE_HALF + i * span / count;
      add(start, start + span / count, false, sector === 1 && i < Math.round(count * .77));
    }
  }
  for (let i=0;i<bays.length;i++) {
    bays[i].firstInRun=bays[(i+bays.length-1)%bays.length].entrance;
    bays[i].lastInRun=bays[(i+1)%bays.length].entrance;
  }
  return bays;
}

function canvasTexture(size, paint, data = false) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  paint(canvas.getContext('2d'), size);
  const map = new THREE.CanvasTexture(canvas);
  configure(map,!data);
  return map;
}

// Interlaced rosettes and paired leaves, repeated seamlessly. The same
// curves drive a scalar height map, the stone tint and the open screen.
function carving(kind) {
  return canvasTexture(1024, (ctx, n) => {
    const screen = kind === 'screen', bump = kind === 'bump';
    if (!screen) {
      ctx.fillStyle = bump ? '#343434' : '#c9c4bc';
      ctx.fillRect(0, 0, n, n);
    }
    const curves = new Path2D();
    for (let i = -1; i <= 5; i++) {
      for (let j = -1; j <= 5; j++) {
        const x = i * 256, y = j * 256;
        if ((i + j) % 2 === 0) {
          for (const radius of [45, 93, 144]) {
            curves.moveTo(x + radius, y);
            curves.arc(x, y, radius, 0, TAU);
          }
          for (let k = 0; k < 8; k++) {
            const angle = k * PI / 4;
            const c = cos(angle), s = sin(angle);
            curves.moveTo(x + 45*c, y + 45*s);
            for (const side of [-1, 1]) {
              curves.quadraticCurveTo(x + 121*c - side*44*s, y + 121*s + side*44*c,
                x + (side < 0 ? 182 : 45)*c, y + (side < 0 ? 182 : 45)*s);
            }
          }
        } else {
          for (let k = 0; k < 4; k++) {
            const a = k * PI / 2;
            curves.moveTo(x + 113*cos(a), y + 113*sin(a));
            curves.lineTo(x + 113*cos(a+PI/2), y + 113*sin(a+PI/2));
          }
          curves.moveTo(x + 80, y);
          curves.arc(x, y, 80, 0, TAU);
        }
      }
    }
    ctx.lineJoin = 'round';
    if (!screen && !bump) {
      ctx.save();
      ctx.translate(3, 5);
      ctx.strokeStyle = '#928e88';
      ctx.lineWidth = 22;
      ctx.stroke(curves);
      ctx.restore();
    }
    for (const [w, shade, relief] of [[22,'#a5a197','#626262'], [17,'#ded8d0','#989898'], [12,'#faf7f1','#e6e6e6']]) {
      ctx.strokeStyle = bump ? relief : shade;
      ctx.lineWidth = w;
      ctx.stroke(curves);
    }
  }, kind === 'bump');
}

function roundel(height = false) {
  return canvasTexture(512, ctx => {
    const circle = (radius, color) => {
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(256,256,radius,0,TAU); ctx.fill();
    };
    circle(254, height ? '#585858' : '#746142');
    circle(249, height ? '#dadada' : '#ecca7b');
    circle(239, height ? '#808080' : '#036251');
    circle(218, height ? '#dbdbdb' : '#c99740');
    circle(211, height ? '#474747' : '#fff8e9');
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.font = 'bold 340px "Noto Naskh Arabic","Traditional Arabic","Times New Roman",serif';
    const word = 'اللَّهُ';
    const bounds = ctx.measureText(word);
    ctx.translate(256,256);
    ctx.scale(284/bounds.width, 316/(bounds.actualBoundingBoxAscent+ bounds.actualBoundingBoxDescent));
    const baseline = (bounds.actualBoundingBoxAscent - bounds.actualBoundingBoxDescent)/2;
    ctx.strokeStyle = height ? '#929292' : '#78511e';
    ctx.lineWidth = 4;
    ctx.strokeText(word,0,baseline);
    const gold = ctx.createLinearGradient(-130,0,130,0);
    gold.addColorStop(0,'#93631f'); gold.addColorStop(.47,'#e1a634'); gold.addColorStop(1,'#966021');
    ctx.fillStyle = height ? '#ededed' : gold;
    ctx.fillText(word,0,baseline);
  }, height);
}

// Rounded strapwork for the pierced railings, from the carving's height plate.
function reliefOf(bump) {
  const source=bump.image,n=512;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=n;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(source,0,0,n,n);
  const pixels=ctx.getImageData(0,0,n,n).data;
  const height=Float32Array.from({length:n*n},(_,i)=>pixels[4*i]/255);
  ctx.putImageData(new ImageData(sobelNormals(height,n,n,2.4),n,n),0,0);
  return configure(new THREE.CanvasTexture(canvas),false);
}
function finishes() {
  const marble = surface('marble');
  const carved = carving('color'), bump = carving('bump'), plate = relief(bump, 2.6), screen = carving('screen');
  const standard = (color, options = {}) =>
    new THREE.MeshStandardMaterial({color,roughness:.64,...options});
  const stone = color => standard(color, marble);
  const ornament = color => standard(color, {map:carved,...plate});
  return {
    cream:stone(0xf4e6cd),
    marble:stone(0xfdfaf9), shade:standard(0xa79989,surface('limestone')), sandstone:standard(0xe4ab78,surface('limestone')),
    relief:ornament(0xfffcf6), ochre:ornament(0xe1ac79),
    edge:standard(0xf4eee3), granite:standard(0x796f6a,{...surface('granite'),...reflection(.21)}), bronze:standard(0x896432,metal(.39,.84)),
    gold:standard(0xe4af54,metal(.26,.96)),
    steel:standard(0x9a9fa0,metal(.34)), dark:standard(0x494344),
    teal:standard(0x136056), lattice:standard(0xc8af8a,{map:screen,alphaTest:.44,side:THREE.DoubleSide}),
    medallion:standard(0xffffff,{map:roundel(),...relief(roundel(true),1.7),alphaTest:.5,roughness:.38}),
    glass:new THREE.MeshPhysicalMaterial({color:0x79b2ae,roughness:.14,transparent:true,opacity:.44,
      depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,clearcoat:1}),
    lamp:new THREE.MeshBasicMaterial({color:0xffe2a1,toneMapped:false}),
    light:new THREE.MeshBasicMaterial({color:0xfff8e9,toneMapped:false}),
    reflector:standard(0x1c1d20,{roughness:.6}),
    mashrabiya:standard(0xb98a4c,{map:screen,normalMap:reliefOf(bump),alphaTest:.44,side:THREE.DoubleSide,...metal(.38,.62)}),
    ledge:new THREE.MeshBasicMaterial({name:'Gallery ledge light',color:0x8a7450,toneMapped:false}),
    dome:standard(0xfffcf2,surface('limestone'))
  };
}

// Each template is built in a bay-local frame. +Z faces the courtyard.
// Merge its mouldings by finish first, then submit one instanced draw per
// finish, even for assemblies with many smaller parts.
class Template {
  constructor(name) {
    this.name = name;
    this.parts = new Map();
    this.transforms = [];
  }
  add(material, geometry, x = 0, y = 0, z = 0) {
    geometry.translate(x,y,z);
    if (!this.parts.has(material)) this.parts.set(material, []);
    this.parts.get(material).push(geometry);
  }
  box(m, w,h,d, x,y,z) {
    const geometry = new THREE.BoxGeometry(w,h,d);
    // Keep stone courses and arabesques in architectural units.
    if (m.map && !m.transparent) {
      const scale = m.bumpScale > .2 ? 2.8 : 3.6;
      const uv = geometry.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        const horizontal = i < 8 ? d : w;
        const vertical = i >= 8 && i < 16 ? d : h;
        uv.setXY(i,uv.getX(i)*horizontal/scale,uv.getY(i)*vertical/scale);
      }
    }
    this.add(m,geometry,x,y,z);
  }
  cylinder(m,r0,r1,h,x,y,z,segments=12) {
    this.add(m,new THREE.CylinderGeometry(r1,r0,h,segments),x,y,z);
  }
  panel(m,w,h,x,y,z,repeatX=1,repeatY=1) {
    const geo = new THREE.PlaneGeometry(w,h);
    const uv = geo.attributes.uv;
    for (let i=0; i<uv.count; i++) uv.setXY(i,uv.getX(i)*repeatX,uv.getY(i)*repeatY);
    this.add(m,geo,x,y,z);
  }
  place(point,yaw,width=1,height=1,depth=1,y=0) {
    const transform = new THREE.Matrix4().makeRotationY(yaw);
    transform.scale(new THREE.Vector3(width,height,depth));
    transform.setPosition(point.x,y,point.y);
    this.transforms.push(transform);
  }
  emit(root) {
    if (!this.transforms.length) return;
    for (const [material,parts] of this.parts) {
      const geometry = mergeGeometries(parts);
      const mesh = new THREE.InstancedMesh(geometry,material,this.transforms.length);
      mesh.name = this.name;
      this.transforms.forEach((matrix,i) => mesh.setMatrixAt(i,matrix));
      finishInstances(mesh,true);
      root.add(mesh);
      for (const part of parts) part.dispose();
    }
    this.parts.clear();
  }
}

// Two circular segments meet at a point. Each moulding follows the same
// section through the entire reveal, including the spring and the keystone.
function arch(template, m, spring, apex, top, halfSpan, depth, historic=false) {
  const rise = apex - spring;
  // Scale a pointed profile vertically for low, wide openings.
  const profileRise = Math.max(rise,halfSpan*1.23);
  const center = (profileRise*profileRise - halfSpan*halfSpan) / (2*halfSpan);
  const radius = halfSpan + center;
  const angle = Math.acos(center/radius);
  const steps = 12;
  const trim = historic ? m.sandstone : m.marble;
  const surround = historic ? m.ochre : m.relief;
  const point = (k, offset, z, flat=false) => {
    const side = k < steps ? -1 : 1;
    const theta = angle * (1 - Math.abs(k-steps)/steps);
    const x = side * (radius*cos(theta) - center);
    const y = spring + radius*sin(theta)*rise/profileRise;
    return [x*(1+offset/halfSpan), flat ? top : y+offset*sin(theta)/sin(angle), z];
  };
  function strip(material, first, second, reverse=false, along=false) {
    const positions=[],uv=[],indices=[];
    for (let i=0;i<=steps*2;i++) {
      const a=first(i), b=second(i);
      positions.push(...a,...b);
      if (along) {
        const u=i*radius*angle/steps/2.8;
        uv.push(u,0,u,depth/2.8);
      } else {
        uv.push(a[0]/2.8,a[1]/2.8,b[0]/2.8,b[1]/2.8);
      }
      if (i) {
        const j=i*2;
        if (reverse) indices.push(j-2,j-1,j,j,j-1,j+1);
        else indices.push(j-2,j,j-1,j-1,j,j+1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    template.add(material,geo);
  }
  const face=depth/2;
  const rim = historic ? .28 : .42;
  const edge = (offset,z,flat=false) => i => point(i,offset,z,flat);
  strip(surround,edge(rim,face),edge(rim,face,true));
  // The gallery side and the soffit are seen at arm's length from the walk.
  const inner = historic ? m.shade : m.cream;
  strip(inner,edge(0,-face),edge(0,-face,true),true);
  strip(inner,edge(0,-face),edge(0,face),false,true);
  if (!historic) {
    strip(m.gold,edge(.10,-face-.012),edge(.15,-face-.012),true);
    strip(m.gold,edge(-.006,-face+.10),edge(-.006,-face+.14),false,true);
  }
  const profile = [[0,0],[.12,.075],[.31,.075],[.37,.025],[.45,.025],
    [.53,.11],[.84,.11],[.94,.15],[1,0]];
  for (let k=1;k<profile.length;k++) {
    const [a,za]=profile[k-1], [b,zb]=profile[k];
    const mat = k===4 || k===7 ? (historic?m.bronze:m.shade) : trim;
    strip(mat,edge(a*rim,face+za),edge(b*rim,face+zb));
  }
  // Fill from the outer curve to the pier centre lines. Kept separate from
  // the archivolt so neighbouring bays can meet at different angles.
  const land = BAY/2 - halfSpan - rim;
  if (land>0) for (const side of [-1,1])
    template.box(surround,land,top-spring,depth,side*(BAY-land)/2,(top+spring)/2,0);
}

function modernPier(m) {
  const pier = new Template('Marble piers and capitals');
  const w = FRONT_PIER;
  chamferedPier(pier,m.marble,w,13.42,1.42,6.71,.145);
  chamferedPier(pier,m.granite,w+.12,.43,1.54,.215,.155);
  chamferedPier(pier,m.edge,w+.09,.09,1.51,.475,.15);
  for (const side of [-1,1]) {
    pier.box(m.edge,.115,12.4,.14,side*.638,6.72,.725);
    pier.box(m.shade,.036,12.4,.025,side*.553,6.72,.728);
  }
  for (const y of [5.18,12.76]) {
    pier.box(m.edge,1.76,.13,1.55,0,y,0);
    pier.box(m.marble,1.91,.28,1.67,0,y+.20,0);
    pier.box(m.edge,2.01,.095,1.74,0,y+.39,0);
    for (let i=-4;i<=4;i++)
      pier.box(m.edge,.113,.30,.175,i*.19,y+.145,.839);
  }
  pier.box(m.relief,1.47,7.16,1.53,0,16.71,0);
  // Veined cladding wraps the returns and the gallery face of the upper pier.
  pier.box(m.cream,1.51,7.16,1.52,0,16.71,-.03);
  for (const side of [-1,1]) pier.box(m.gold,.026,6.9,.026,side*.742,16.69,-.795);
  for (const y of [13.38,20.02]) pier.box(m.gold,1.46,.028,.022,0,y,-.795);
  for (const side of [-1,1]) pier.box(m.edge,.07,6.98,.09,side*.70,16.69,.805);
  const disk = new THREE.CylinderGeometry(.89,.89,.16,40).rotateX(PI/2);
  pier.add(m.edge,disk,0,18.01,.89);
  pier.panel(m.medallion,1.69,1.69,0,18.01,.98);
  return pier;
}

function balustrade(m) {
  const rail = new Template('Recessed marble and glass balustrades');
  rail.box(m.marble,BAY,.91,.42,0,-.34,0);
  rail.box(m.relief,BAY,.55,.06,0,-.337,.231);
  for (const y of [-.72,.044,.35])
    rail.box(m.edge,BAY,.085,.52,0,y,0);
  // Polished capstone with a drip groove, two bevels and twin brass lines.
  const top=BALUSTRADE_TOP, section=new THREE.Shape();
  section.moveTo(.20,1.095);
  for (const [z,y] of [[.20,1.095],[.235,1.125],[.30,1.132],[.315,1.150],[.315,1.190],[.283,top],
    [-.283,top],[-.315,1.190],[-.315,1.150],[-.30,1.132],[-.235,1.125]]) section.lineTo(-z,y);
  const cap=new THREE.ExtrudeGeometry(section,{depth:BAY,bevelEnabled:false}).translate(0,0,-BAY/2).rotateY(PI/2);
  const at=cap.attributes.position,uv=cap.attributes.uv;
  for (let i=0;i<at.count;i++) uv.setXY(i,at.getX(i)/2.4,(at.getZ(i)+at.getY(i))/2.4);
  cap.setIndex(Array.from({length:at.count},(_,i)=>i));
  rail.add(m.cream,cap);
  for (const z of [-.19,.19]) rail.box(m.gold,BAY,.007,.014,0,top,z);
  rail.box(m.cream,BAY,.29,.32,0,.198,0);
  rail.panel(m.mashrabiya,BAY,.72,0,.742,.04,9,.675);
  for (const y of [.405,1.085]) rail.box(m.bronze,BAY,.034,.085,0,y,.04);
  for (let i=-3;i<=3;i++) {
    rail.box(m.bronze,.073,.70,.115,i*BAY/7,.744,.045);
    rail.box(m.gold,.085,.03,.127,i*BAY/7,.744,.045);
  }
  return rail;
}

// A toe line on the walk, a ledge line towards the court and a soft contact
// strip along the kerb. The lines are emissive only.
function kerbAccents(m) {
  const kerb=new Template('Riwaq • gallery kerb accents');
  kerb.box(m.ledge,BAY,.020,.022,0,.103,-.172);
  kerb.box(m.ledge,BAY,.024,.024,0,-.777,.215);
  const map=canvasTexture(64,(ctx,n)=>{
    const fall=ctx.createLinearGradient(0,0,0,n);
    fall.addColorStop(0,'rgba(24,20,16,0)');
    fall.addColorStop(.6,'rgba(24,20,16,.18)');
    fall.addColorStop(1,'rgba(24,20,16,.62)');
    ctx.fillStyle=fall;ctx.fillRect(0,0,n,n);
  });
  map.wrapS=map.wrapT=THREE.ClampToEdgeWrapping;
  // v = 1 is the open floor, v = 0 the kerb.
  const strip=new THREE.PlaneGeometry(BAY,.62).rotateX(-PI/2);
  kerb.add(new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}),strip,0,.019,-.565);
  return kerb;
}

function buildModern(m) {
  const facade = new Template('Pointed arches and carved spandrels');
  arch(facade,m,13.12,19.55,20.31,3.98,1.39);
  const lower = new Template('Ground floor archways');
  arch(lower,m,3.29,5.27,5.66,4.05,.65);
  for (const side of [-1,1]) {
    lower.box(m.edge,.98,.17,.93,side*4.31,3.22,0);
    lower.box(m.marble,JAMB,3.16,.81,side*JAMB_OFFSET,1.58,0);
  }
  const parapet = new Template('Cornice and roof rail');
  for (const [height,d,w,material] of [[.12,1.63,20.16,m.shade],[.26,1.83,20.34,m.edge],
    [.14,2.06,20.54,m.marble],[.47,.47,20.83,m.marble],[.086,.58,21.12,m.edge],
    [.065,.15,ROOF_RAIL_TOP-.0325,m.steel]]) parapet.box(material,BAY,height,d,0,w,0);
  parapet.box(m.teal,BAY,.31,.08,0,21.378,0);
  for (let j=-3;j<=3;j++) parapet.box(m.edge,.093,.74,.13,j*BAY/7,21.4,.08);
  const mast = new Template('Twin floodlight masts');
  mast.cylinder(m.steel,.135,.065,3.58,0,1.79,0,8);
  mast.box(m.steel,1.94,.1,.11,0,3.53,0);
  for (const side of [-1,1]) {
    const housing = new THREE.BoxGeometry(.89,.5,.26).rotateX(.49);
    mast.add(m.steel,housing,side*.52,3.57,.07);
    // Six separate lenses in a dark reflector, under a short visor.
    mast.add(m.reflector,new THREE.PlaneGeometry(.83,.44).rotateX(.49),side*.52,3.507,.193);
    for (let i=-1;i<=1;i++) for (const j of [-1,1]) {
      const lens=new THREE.CircleGeometry(.092,16).translate(i*.258,j*.102,.006).rotateX(.49);
      mast.add(m.light,lens,side*.52,3.507,.193);
    }
    mast.add(m.steel,new THREE.BoxGeometry(.93,.022,.20).rotateX(.49),side*.52,3.765,.285);
  }
  const back = new Template('Inner gallery piers');
  chamferedPier(back,m.marble,REAR_PIER,ROOF,REAR_PIER,ROOF/2,.175);
  for(const level of [0,6,12]) {
    chamferedPier(back,m.granite,1.3,.24,1.3,level+.12,.18);
    chamferedPier(back,m.edge,1.26,.075,1.26,level+.2775,.18);
  }
  for (const y of [5.22,11.26,19.74])
    chamferedPier(back,m.marble,1.55,.39,1.54,y,.205);
  return {pier:modernPier(m),facade,lower,rail:balustrade(m),kerb:kerbAccents(m),parapet,mast,back};
}

// The outer aisle is open at grade. Screened side panels narrow each exit
// without blocking the middle of a bay. The upper levels have deeper niches.
function buildRear(m) {
  const bay = new Template('Rear aisle and recessed screens');
  const width = 2.32;
  const center = (BAY-width)/2;
  for (const side of [-1,1]) {
    const x=side*center;
    bay.box(m.shade,width,.75,.33,x,.375,0);
    bay.box(m.marble,width,.10,.46,x,.80,0);
    bay.panel(m.lattice,width,3.71,x,2.68,0,1.6,2.6);
    bay.box(m.shade,width,.67,.43,x,4.83,0);
    const jamb=side*(BAY/2-width+.17);
    bay.box(m.shade,.36,4.93,.55,jamb,2.46,0);
    bay.box(m.granite,.39,.38,.56,jamb,.19,0);
    bay.box(m.bronze,.17,.74,.12,jamb,2.78,.32);
    bay.box(m.lamp,.095,.585,.081,jamb,2.78,.396);
    bay.add(bounceFinishes().floor,floorPool(2.3,2.0),jamb,.034,1.15);
    bay.add(bounceFinishes().wall,new THREE.PlaneGeometry(1.5,2.8),jamb,2.85,.345);
  }
  const screen = new Template('Upper mashrabiya and recessed niches');
  screen.box(m.dark,BAY,5.59,.17,0,2.79,-.27);
  screen.box(m.shade,BAY,.83,.46,0,.415,0);
  screen.box(m.shade,BAY,.74,.58,0,5.16,0);
  screen.box(m.marble,BAY,.12,.49,0,.84,.09);
  for (let i=-1;i<=1;i++) {
    const x=i*BAY/3;
    screen.panel(m.lattice,2.83,3.82,x,2.82,.05,2,2.7);
    screen.box(m.bronze,2.93,.078,.21,x,4.62,.19);
    screen.box(m.lamp,1.63,.054,.12,x,4.51,.22);
    for(const sign of [-1,1]) {
      screen.box(m.shade,.19,3.98,.52,x+sign*1.50,2.82,.09);
    }
  }
  const crown=new Template('Recessed upper gallery transoms');
  crown.box(m.shade,BAY,2.15,.41,0,6.68,0);
  crown.panel(m.relief,BAY,1.35,0,6.66,.22,4,.6);
  crown.box(m.marble,BAY,.22,.54,0,5.65,.07);
  return {bay,screen,crown,width,center};
}

function buildHistoric(m) {
  const column = new Template('Historic stone columns');
  column.box(m.granite,.98,.34,.98,0,.17,0);
  column.box(m.sandstone,.90,.19,.90,0,.435,0);
  column.cylinder(m.sandstone,.39,.335,3.25,0,2.13,0,16);
  for (const [y,r,h,mat] of [[.56,.45,.14,m.edge],[.7,.411,.08,m.bronze],
    [3.59,.384,.108,m.bronze],[3.71,.44,.13,m.sandstone],[3.88,.51,.21,m.sandstone]])
    column.cylinder(mat,r,r,h,0,y,0);
  column.box(m.sandstone,1.22,.23,1.21,0,4.08,0);
  column.box(m.ochre,.81,3.22,.99,0,5.78,0);
  column.panel(m.medallion,.79,.79,0,6.56,.594);
  const arches = new Template('Historic sandstone arches');
  arch(arches,m,4.17,6.89,7.43,3.97,1.03,true);
  arches.box(m.sandstone,BAY,.19,1.39,0,7.42,0);
  arches.box(m.bronze,BAY,.058,1.42,0,7.56,0);
  arches.box(m.sandstone,BAY,.12,1.54,0,7.655,0);
  for (let i=0; i<12; i++) {
    const x=(i-5.5)*BAY/12;
    arches.box(m.sandstone,.61,.14,.35,x,7.785,.376);
    arches.add(m.sandstone,new THREE.ConeGeometry(.36,.24,4).rotateY(PI/4),x,7.97,.376);
  }
  const dome = new Template('Historic white domes');
  dome.cylinder(m.sandstone,1.94,1.87,.27,0,.135,0,24);
  dome.cylinder(m.edge,1.94,1.94,.093,0,.30,0,24);
  const shell = new THREE.SphereGeometry(1.84,24,10,0,TAU,0,PI/2).scale(1,.77,1);
  dome.add(m.dome,shell,0,.32,0);
  dome.cylinder(m.gold,.084,.024,.37,0,1.875,0,10);
  dome.add(m.gold,new THREE.SphereGeometry(.084,10,6),0,1.965,0);

  const lamp = new Template('Suspended brass lanterns');
  lamp.cylinder(m.bronze,.014,.014,1.36,0,6.095,0,6);
  lamp.cylinder(m.gold,.26,.052,.22,0,5.47,0,8);
  lamp.cylinder(m.lamp,.146,.211,.64,0,5.04,0,8);
  lamp.cylinder(m.gold,.052,.209,.189,0,4.63,0,8);
  lamp.cylinder(m.bronze,.058,.018,.176,0,4.47,0,8);
  for (let i=0;i<8;i++) {
    const phi = TAU*i/8;
    lamp.add(m.bronze,new THREE.CylinderGeometry(.016,.016,.68,5)
      .rotateX(.10).rotateY(phi),.18*sin(phi),5.04,.18*cos(phi));
  }
  return {column,arches,dome,lamp};
}

// Radial end planes are shared by adjacent bays. The slab mesh closes
// the wedge behind each rectangular facade, even at the tightest bends.
function decks(parent,material) {
  const vertices=[],uv=[],indices=[];
  function quad(a,b,c,d) {
    const start=vertices.length/3;
    for (const point of [a,b,c,d]) {
      vertices.push(...point);
      uv.push(point[0]/4,(point[2]+point[1])/4);
    }
    indices.push(start,start+1,start+2,start,start+2,start+3);
  }
  function slab(a,b,inner,outer,h,thickness) {
    const corners=[a.clone().multiplyScalar(inner),b.clone().multiplyScalar(inner),
      b.clone().multiplyScalar(outer),a.clone().multiplyScalar(outer)];
    const top=corners.map(p=>[p.x,h,p.y]);
    const bottom=corners.map(p=>[p.x,h-thickness,p.y]);
    quad(...top);
    quad(...bottom.slice().reverse());
    for (let i=0;i<4;i++) {
      const j=(i+1)%4;
      quad(top[j],top[i],bottom[i],bottom[j]);
    }
  }
  function finish() {
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mesh=new THREE.Mesh(geometry,material);
    mesh.name='Continuous gallery decks';
    parent.add(mesh);
    return mesh;
  }
  return {slab,finish};
}

function radialFrame(a,b) {
  const delta = b.clone().sub(a);
  const width = delta.length();
  const yaw = -Math.atan2(delta.y,delta.x);
  const inward = new THREE.Vector2(sin(yaw),cos(yaw));
  const center = a.clone().lerp(b,.5);
  function point(scale,offset=0) {
    return center.clone().multiplyScalar(scale).addScaledVector(inward,offset);
  }
  return {width,yaw,inward,center,point};
}

// The spatial grid keeps collision queries local to the player's bay.
function colliderIndex() {
  const cells = new Map();
  const key = (x,z) => Math.floor(x/6)*1024 + Math.floor(z/6);
  function add(point, yaw, width, depth, top, bottom=0, walkOnly=false) {
    const box={x:point.x,z:point.y,cos:cos(yaw),sin:sin(yaw),width:width/2,depth:depth/2,top,bottom,walkOnly};
    const reachX=Math.abs(box.cos)*box.width+Math.abs(box.sin)*box.depth+.5;
    const reachZ=Math.abs(box.sin)*box.width+Math.abs(box.cos)*box.depth+.5;
    for (let x=Math.floor((box.x-reachX)/6); x<=Math.floor((box.x+reachX)/6); x++) {
      for (let z=Math.floor((box.z-reachZ)/6); z<=Math.floor((box.z+reachZ)/6); z++) {
        const index=x*1024+z;
        if (!cells.has(index)) cells.set(index,[]);
        cells.get(index).push(box);
      }
    }
  }
  function constrain(position,radius,flying=false,feetY=position.y-1.75) {
    const nearby=cells.get(key(position.x,position.z));
    if (!nearby) return;
    for (const p of nearby) {
      if (flying ? p.walkOnly || position.y >= p.top+radius :
        feetY >= p.top || position.y+.15 <= p.bottom) continue;
      const dx=position.x-p.x, dz=position.z-p.z;
      const x=p.cos*dx-p.sin*dz, z=p.sin*dx+p.cos*dz;
      const offsetX=x-THREE.MathUtils.clamp(x,-p.width,p.width);
      const offsetZ=z-THREE.MathUtils.clamp(z,-p.depth,p.depth);
      const d2=offsetX*offsetX+offsetZ*offsetZ;
      if (d2>=radius*radius) continue;
      let pushX=0,pushZ=0;
      if (d2>1e-12) {
        const correction=radius/Math.sqrt(d2)-1;
        pushX=offsetX*correction;
        pushZ=offsetZ*correction;
      } else if (p.width-Math.abs(x)<p.depth-Math.abs(z)) {
        pushX=(x<0?-1:1)*(p.width+radius)-x;
      } else {
        pushZ=(z<0?-1:1)*(p.depth+radius)-z;
      }
      position.x+=p.cos*pushX+p.sin*pushZ;
      position.z+=p.cos*pushZ-p.sin*pushX;
    }
  }
  return {add,constrain};
}

// One contact field for all presets. Directional shadows now come from
// the cached PCF map, so there is no baked sun direction on the apron.
function shadeApron(root, bays, contacts, polished) {
  const extent=184;
  const map=canvasTexture(2048,(ctx,n)=>{
    ctx.translate(n/2,n/2);
    ctx.scale(n/extent,n/extent);
    function fill(points,color) {
      ctx.beginPath();
      points.forEach(p => ctx.lineTo(p.x,p.y));
      ctx.closePath();
      ctx.fillStyle=color;
      ctx.fill();
    }
    for (const {a,b,entrance} of bays) {
      const center=a.clone().lerp(b,.5);
      const start=center.clone().multiplyScalar(.98);
      const end=center.clone().multiplyScalar(REAR);
      const gradient=ctx.createLinearGradient(start.x,start.y,end.x,end.y);
      gradient.addColorStop(0,'rgba(30,22,22,0)');
      gradient.addColorStop(.26,'rgba(33,33,35,.52)');
      gradient.addColorStop(.76,'rgba(36,30,24,.72)');
      gradient.addColorStop(1,'rgba(24,20,20,.16)');
      if (!entrance) fill([a,b,b.clone().multiplyScalar(REAR),a.clone().multiplyScalar(REAR)],gradient);
    }
    for (const {point:p,radius:r} of contacts) {
      const outer = r + 1.22;
      const shade = ctx.createRadialGradient(p.x,p.y,r,p.x,p.y,outer);
      shade.addColorStop(0,'rgba(28,21,16,.96)');
      shade.addColorStop(.35,'rgba(31,24,17,.43)');
      shade.addColorStop(1,'rgba(31,24,17,0)');
      ctx.fillStyle=shade;
      ctx.fillRect(p.x-outer,p.y-outer,outer*2,outer*2);
    }
  });
  map.wrapS=map.wrapT=THREE.ClampToEdgeWrapping;
  // The upper floors follow the same footprint. Use the atlas alpha
  // without a second mesh or interfering with walkable deck raycasts.
  polished.onBeforeCompile = shader => {
    shader.uniforms.arcadeAO = {value:map};
    shader.vertexShader = 'varying vec3 deckPoint;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n deckPoint=position;');
    shader.fragmentShader = 'uniform sampler2D arcadeAO; varying vec3 deckPoint;\n'+
      shader.fragmentShader.replace('#include <opaque_fragment>', `
        float contact = texture2D(arcadeAO, .5+deckPoint.xz*vec2(1.,-1.)/${extent}.).a;
        outgoingLight *= 1.-.29*contact*(1.-step(13.,deckPoint.y));
        #include <opaque_fragment>`);
  };
  const shade=new THREE.Mesh(new THREE.PlaneGeometry(extent,extent),
    new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,opacity:.34,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
  shade.name='Riwaq • apron shading';
  shade.rotation.x=-PI/2;
  shade.position.y=.009;
  root.add(shade);
}

// Shared paths for the painted plaster and its relief. The height pass is
// linear data, so both maps retain the same fine joins at grazing angles.
function cofferMap(height) {
  return canvasTexture(2048, (ctx, size) => {
    const ivory = height ? '#999' : '#faf8f1';
    const blue = height ? '#535353' : '#7795b9';
    const gold = height ? '#eee' : '#c09c55';
    const recess = height ? '#303030' : '#a6a49f';
    const silver = height ? '#777' : '#d3dbe1';
    const white = height ? '#fff' : '#fffefa';
    function polygon(radius, count = 8, inner = radius, angle = PI/8) {
      const path = new Path2D();
      for (let i = 0; i < count*2; i++) {
        const a = angle + i * PI / count;
        const r = i%2 ? inner : radius;
        path.lineTo(r*cos(a),r*sin(a));
      }
      path.closePath();
      return path;
    }
    function paint(path, fill, edge, width) {
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill(path);
      }
      ctx.lineWidth = width;
      ctx.strokeStyle = edge;
      ctx.stroke(path);
    }
    function octagon(r) { return polygon(r,8,r*cos(PI/8)); }
    function rosette(radius, count, edge) {
      ctx.save();
      ctx.scale(radius, radius);
      const leaf = new Path2D();
      leaf.moveTo(0,.13);
      leaf.bezierCurveTo(.21,.46,.11,.76,0,.98);
      leaf.bezierCurveTo(-.11,.76,-.21,.46,0,.13);
      for (let i=0; i<count; i++) {
        paint(leaf, null, edge, 2.7/radius);
        ctx.rotate(TAU/count);
      }
      ctx.restore();
    }
    ctx.fillStyle = ivory;
    ctx.fillRect(0,0,size,size);
    ctx.translate(1024,1024);
    ctx.lineJoin = 'round';
    // Octagon-and-square tessellation. Each small well has a recessed
    // eight-point star with a bright fillet on its inner edge.
    for (let i=-3; i<=3; i++) for (let j=-3; j<=3; j++) {
      ctx.save();
      ctx.translate(i*256,j*256);
      paint(octagon(138),ivory,blue,6);
      paint(octagon(127),silver,white,5);
      paint(octagon(111),ivory,recess,6);
      paint(octagon(104),null,white,4);
      paint(polygon(96,8,58,0),silver,blue,4);
      paint(polygon(84,8,51,0),ivory,white,4);
      rosette(88,8,recess);
      paint(octagon(43),null,gold,3);
      paint(polygon(33,8,18,0),blue,white,3);
      paint(octagon(11),gold,gold,2);
      if (i<3 && j<3) {
        ctx.translate(128,128);
        paint(polygon(72,4,51,0),silver,blue,4);
        paint(polygon(59,4,42,0),ivory,white,5);
        paint(polygon(38,8,24,0),null,gold,3);
        rosette(37,8,blue);
      }
      ctx.restore();
    }
    paint(octagon(399),ivory,blue,9);
    paint(octagon(386),silver,white,7);
    paint(octagon(371),ivory,gold,5);
    paint(octagon(356),blue,recess,3);
    for (let i=0;i<8;i++) {
      for (let j=-3;j<=3;j++) {
        ctx.save();
        ctx.translate(j*35,302);
        rosette(19,6,white);
        ctx.restore();
      }
      ctx.rotate(PI/4);
    }
    paint(octagon(297),ivory,gold,7);
    paint(octagon(286),ivory,blue,4);
    for (let i=0;i<16;i++) {
      ctx.rotate(PI/8);
      ctx.save();
      ctx.translate(0,220);
      paint(polygon(38,4,22,0),blue,gold,3);
      ctx.restore();
    }
    rosette(177,16,blue);
    rosette(144,16,gold);
    paint(polygon(104,16,75),silver,blue,6);
    paint(octagon(70),gold,white,6);
    for (const [r,color,width] of [[905,blue,7],[917,white,6],[923,gold,4],[978,blue,9],[990,gold,4]]) {
      ctx.strokeStyle=color;
      ctx.lineWidth=width;
      ctx.strokeRect(-r,-r,2*r,2*r);
    }
    for (let i=0;i<4;i++) {
      for (let x=-912;x<=912;x+=48) {
        ctx.save();
        ctx.translate(x,951);
        paint(polygon(23,8,13),silver,blue,3);
        paint(octagon(8),gold,gold,2);
        ctx.restore();
      }
      if (!height) {
        const fade=ctx.createLinearGradient(0,1024,0,864);
        fade.addColorStop(0,'rgba(44,33,22,.6)');
        fade.addColorStop(1,'rgba(44,33,22,0)');
        ctx.fillStyle=fade;
        ctx.fillRect(-1024,864,2048,160);
      }
      ctx.rotate(PI/2);
    }
  },height);
}

function carpetMap() {
  return canvasTexture(1024, (ctx,n) => {
    ctx.fillStyle='#105d49';
    ctx.fillRect(0,0,n,n);
    ctx.translate(n/2,0);
    const arch=new Path2D();
    arch.moveTo(-391,880);
    arch.lineTo(-391,462);
    arch.bezierCurveTo(-391,262,-146,280,0,123);
    arch.bezierCurveTo(146,280,391,262,391,462);
    arch.lineTo(391,880);
    arch.closePath();
    ctx.fillStyle='#124938';
    ctx.fill(arch);
    for (const [width,color] of [[70,'#123d36'],[55,'#c4bd8f'],[48,'#528d70'],[34,'#0d4634'],[22,'#8fb193'],[14,'#31795b']]) {
      ctx.lineWidth=width;
      ctx.strokeStyle=color;
      ctx.stroke(arch);
    }
    function flower(x,y,r) {
      ctx.save();
      ctx.translate(x,y);
      for(let i=0;i<8;i++) {
        ctx.rotate(PI/4);
        ctx.fillStyle=i%2 ? '#83a986' : '#d0c69a';
        ctx.beginPath();
        ctx.ellipse(0,r*.55,r*.17,r*.44,0,0,TAU);
        ctx.fill();
      }
      ctx.restore();
    }
    for(const y of [48,974]) {
      ctx.fillStyle='#0c4034';
      ctx.fillRect(-512,y-45,1024,90);
      ctx.fillStyle='#b4bb8f';
      for(const offset of [-41,-34,34,41]) ctx.fillRect(-512,y+offset,1024,3);
      for(let x=-480;x<512;x+=64) flower(x,y,29);
    }
    for (const side of [-1,1]) {
      for(let y=137;y<920;y+=62) flower(side*469,y,31);
      for(let i=0;i<4;i++) flower(side*(358-i*70),155,33);
      flower(side*368,227,47);
    }
    const pixels=ctx.getImageData(0,0,n,n);
    let seed=371;
    for(let i=0;i<pixels.data.length;i+=4) {
      seed=(Math.imul(1664525,seed)+1013904223)>>>0;
      const grain=(seed/4294967296-.5)*28;
      for(let channel=0;channel<3;channel++) pixels.data[i+channel]+=grain;
    }
    ctx.putImageData(pixels,0,0);
  });
}

function interiorFinishes() {
  const pattern=cofferMap(false);
  const fretwork=canvasTexture(128,(ctx,n)=>{
    ctx.fillStyle='#f3d996';
    ctx.fillRect(0,0,n,n);
    ctx.fillStyle='#926534';
    for(let i=0;i<8;i++) for(let j=0;j<8;j++) {
      ctx.beginPath();
      ctx.arc(8+i*16,4+j*16+8*(i%2),4.6,0,TAU);
      ctx.fill();
    }
  });
  fretwork.repeat.set(30,1.4);
  const grille=canvasTexture(256,(ctx,n)=>{
    ctx.fillStyle='#6a6966';
    ctx.fillRect(0,0,n,n);
    for(let i=0;i<n;i+=16) {
      ctx.fillStyle='#c7c4bc';
      ctx.fillRect(i,0,5,n);
      ctx.fillStyle='#ebe9e4';
      ctx.fillRect(0,i,n,6);
    }
  });
  return {
    coffer:new THREE.MeshStandardMaterial({map:pattern,...relief(cofferMap(true),2.4),
      roughness:.78,emissiveMap:pattern,emissive:0xd9e4ff,emissiveIntensity:.195}),
    diffuser:new THREE.MeshStandardMaterial({map:grille,roughness:.69}),
    // Velvet lifts the pile at grazing angles, without any extra light.
    carpet:wornCarpet(new THREE.MeshPhysicalMaterial({...surface('carpet',carpetMap()),
      sheen:.30,sheenColor:0x2c5a44,sheenRoughness:.50})),
    fretwork:new THREE.MeshBasicMaterial({map:fretwork,toneMapped:false}),
    brass:new THREE.MeshStandardMaterial({color:0xe2ab57,...metal(.295,.91,1.04)}),
    chrome:new THREE.MeshStandardMaterial({color:0xc5c6c2,...metal(.24,.95)}),
    plaster:new THREE.MeshStandardMaterial({color:0xfffcf5,emissive:0x484846}),
    globe:new THREE.MeshStandardMaterial({color:0xfff9e1,emissive:0xffda91,emissiveIntensity:.82}),
    enamel:new THREE.MeshStandardMaterial({color:0x216f53}),
    cream:new THREE.MeshStandardMaterial({color:0xeee0bd,roughness:.47}),
    cup:new THREE.MeshStandardMaterial({color:0xf8f6ee,roughness:.44}),
    rubber:new THREE.MeshStandardMaterial({color:0x242520,roughness:.88})
  };
}

// A rectangular shaft with independent flat normals on its eight faces.
// All corner facets share the same stone courses as the long faces.
function chamferedPier(template,material,w,h,d,y,cut) {
  const x=w/2,z=d/2;
  const outline=[[-x+cut,z],[x-cut,z],[x,z-cut],[x,-z+cut],
    [x-cut,-z],[-x+cut,-z],[-x,-z+cut],[-x,z-cut]];
  const vertices=[],uv=[],indices=[];
  let u=0;
  for (let i=0;i<8;i++) {
    const [ax,az]=outline[i], [bx,bz]=outline[(i+1)%8];
    const v=u+hypot(bx-ax,bz-az)/3.6;
    const k=vertices.length/3;
    vertices.push(ax,-h/2,az,bx,-h/2,bz,bx,h/2,bz,ax,h/2,az);
    uv.push(u,0,v,0,v,h/3.6,u,h/3.6);
    indices.push(k,k+1,k+2,k,k+2,k+3);
    u=v;
  }
  for (const side of [-1,1]) {
    const k=vertices.length/3;
    for(const [px,pz] of outline) {
      vertices.push(px,side*h/2,pz);
      uv.push(px/3.6,pz/3.6);
    }
    for(let i=1;i<7;i++) indices.push(k,k+i+(side<0?1:0),k+i+(side<0?0:1));
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  template.add(material,geo,0,y,0);
}

function turned(profile, segments=24) {
  return new THREE.LatheGeometry(profile.map(([radius,y])=>new THREE.Vector2(radius,y)),segments);
}

function rod(template, material, a, b, radius, segments=8) {
  const start=new THREE.Vector3(...a), end=new THREE.Vector3(...b);
  const axis=end.clone().sub(start);
  const cylinder=new THREE.CylinderGeometry(radius,radius,axis.length(),segments);
  cylinder.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize()));
  const middle=start.lerp(end,.5);
  template.add(material,cylinder,middle.x,middle.y,middle.z);
}

function chandelier(m, detailed) {
  const light=new Template('Tiered brass chandelier');
  const brass=m.brass;
  const sides=detailed ? 36 : 16;
  // Offsets are measured down from the plaster rose.
  light.cylinder(brass,.026,.026,.82,0,-.41,0,8);
  if (!detailed) {
    light.add(brass,turned([[.64,-1.57],[1.02,-1.57],[1.02,-1.37],
      [.64,-1.37],[.64,-1.57]],sides));
    light.add(brass,turned([[0,-1.88],[.46,-1.68],[.46,-1.54],[0,-1.54]],12));
    for(let i=0;i<8;i++) {
      const a=TAU*i/8;
      light.add(m.globe,new THREE.SphereGeometry(.116,5,3),1.09*sin(a),-1.55,1.09*cos(a));
      if(i%2===0) rod(light,brass,[0,-.79,0],[.88*sin(a),-1.4,.88*cos(a)],.017,4);
    }
    return light;
  }
  light.add(brass,turned([[0,-.136],[.08,-.126],[.132,-.06],[.19,-.035],[.19,0]],16));
  light.add(brass,turned([[0,-.89],[.093,-.87],[.125,-.805],[.072,-.75],[0,-.74]],12));
  light.add(brass,turned([[.67,-1.57],[.98,-1.57],[1.02,-1.54],[1.02,-1.39],
    [.99,-1.36],[.67,-1.36],[.65,-1.39],[.65,-1.54],[.67,-1.57]],sides));
  light.add(brass,turned([[0,-1.89],[.12,-1.86],[.34,-1.77],[.51,-1.65],
    [.51,-1.57],[.46,-1.55],[0,-1.55]],sides));
  for (let i=0;i<8;i++) {
    const angle=TAU*i/8, x=sin(angle), z=cos(angle);
    rod(light,brass,[x*.075,-.81,z*.075],[x*.88,-1.37,z*.88],.013,5);
    const globe=new THREE.SphereGeometry(.102,9,6);
    light.add(m.globe,globe.scale(1,1.15,1),1.116*x,-1.58,1.116*z);
    rod(light,brass,[.95*x,-1.435,.95*z],[1.116*x,-1.435,1.116*z],.028);
    light.add(brass,turned([[.068,-1.54],[.115,-1.48],[.126,-1.432],[0,-1.425]],12),1.116*x,0,1.116*z);
    light.cylinder(m.enamel,.123,.123,.024,1.116*x,-1.457,1.116*z,12);
    light.cylinder(brass,.046,.046,.038,1.116*x,-1.69,1.116*z,8);
  }
  light.add(m.fretwork,turned([[.72,-1.575],[.951,-1.575]],sides));
  light.add(brass,turned([[.68,-1.558],[.701,-1.59],[.723,-1.575]],sides));
  light.add(brass,turned([[.951,-1.575],[.974,-1.59],[.993,-1.558]],sides));
  light.add(brass,turned([[.975,-1.411],[1.038,-1.401],[1.027,-1.379]],sides));
  light.add(brass,turned([[.39,-1.729],[.467,-1.716],[.457,-1.678]],sides));
  light.cylinder(m.enamel,1.024,1.024,.022,0,-1.445,0,sides);
  light.add(m.globe,new THREE.SphereGeometry(.075,10,5),0,-1.856,0);
  for(let i=0;i<4;i++) {
    const a=i*PI/2;
    rod(light,brass,[.5*sin(a),-1.6,.5*cos(a)],[.66*sin(a),-1.45,.66*cos(a)],.014);
  }
  return light;
}

function moldedBeam(m) {
  const beam=new Template('Moulded plaster beams and AC slots');
  beam.box(m.plaster,1,.258,.49,0,-.129,0);
  beam.box(m.plaster,1,.068,.61,0,-.035,0);
  beam.box(m.plaster,1,.052,.55,0,-.092,0);
  beam.box(m.plaster,1,.044,.52,0,-.245,0);
  beam.box(m.rubber,1,.018,.177,0,-.269,0);
  for(const side of [-1,1]) {
    beam.box(m.plaster,1,.043,.039,0,-.273,.108*side);
    const panel=new THREE.PlaneGeometry(1,.092).rotateX(PI/2);
    const uv=panel.attributes.uv;
    for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*12,uv.getY(i)*.14);
    beam.add(m.diffuser,panel,0,-.268,.181*side);
    beam.box(m.plaster,1,.037,.029,0,-.269,.239*side);
  }
  for (const z of [-.048,0,.048]) beam.box(m.steel,1,.02,.012,0,-.283,z);
  return beam;
}

// A single illuminated face on each side of a sign keeps the script readable
// from either direction. Arrow direction is relative to the approaching viewer.
function signFace(arabic, english, arrow) {
  const map=canvasTexture(1024,ctx=>{
    ctx.scale(1,4);
    const fill=ctx.createLinearGradient(0,0,0,256);
    fill.addColorStop(0,'#073c2e');
    fill.addColorStop(.5,'#006349');
    fill.addColorStop(1,'#064632');
    ctx.fillStyle=fill;
    ctx.fillRect(0,0,1024,256);
    ctx.lineWidth=3;
    ctx.strokeStyle='#d3e6d2';
    ctx.strokeRect(10,10,1004,236);
    ctx.fillStyle='#fffef0';
    ctx.textAlign='center';
    ctx.direction='rtl';
    ctx.font='bold 81px "Noto Naskh Arabic", "Traditional Arabic", serif';
    const center=512-arrow*79;
    ctx.fillText(arabic,center,107,780);
    ctx.direction='ltr';
    ctx.font='600 65px Arial, sans-serif';
    ctx.fillText(english,center,208,780);
    ctx.translate(512+arrow*403,128);
    ctx.scale(arrow,1);
    ctx.lineWidth=19;
    ctx.lineJoin='round';
    ctx.strokeStyle='#fffef0';
    ctx.beginPath();
    ctx.moveTo(-62,0); ctx.lineTo(59,0);
    ctx.moveTo(3,-56); ctx.lineTo(59,0); ctx.lineTo(3,56);
    ctx.stroke();
  });
  return new THREE.MeshBasicMaterial({map,toneMapped:false});
}

function directionSign(m,arabic,english,arrow) {
  const sign=new Template(english);
  sign.box(m.chrome,3.34,.874,.142,0,-1.05,0);
  for (const side of [-1,1]) {
    sign.box(m.chrome,.042,.64,.042,side*1.22,-.32,0);
    const plane=new THREE.PlaneGeometry(3.27,.8175);
    if(side<0) plane.rotateY(PI);
    sign.add(signFace(arabic,english,side*arrow),plane,0,-1.05,.073*side);
  }
  return sign;
}

function stationPlaque() {
  const map=canvasTexture(512,ctx=>{
    ctx.scale(1,3);
    ctx.fillStyle='#183c27';
    ctx.fillRect(0,0,512,171);
    ctx.strokeStyle='#c6c49a';
    ctx.lineWidth=2;
    ctx.strokeRect(8,8,496,155);
    ctx.fillStyle='#f9efc7';
    ctx.textAlign='center';
    ctx.direction='rtl';
    ctx.font='bold 65px "Noto Naskh Arabic",serif';
    ctx.fillText('ماء زمزم',256,78);
    ctx.direction='ltr';
    ctx.font='32px Arial, sans-serif';
    ctx.fillText('Zamzam Water',256,134);
  });
  return new THREE.MeshBasicMaterial({map,toneMapped:false});
}

function coolerRack(m,detailed) {
  const cart=new Template('Zamzam station');
  const steel=m.chrome, cream=m.cream;
  for (const side of [-1,1]) {
    const z=side*.342;
    for(const h of [.167,.281,1.132])
      rod(cart,steel,[-.99,h,z],[.99,h,z],.022);
    for (const x of [-1,1]) rod(cart,steel,[x,.158,z],[x,1.133,z],.022);
    for (const h of [.168,1.132])
      rod(cart,steel,[side,h,-.346],[side,h,.346],.022);
    for(const dz of [-.247,.247]) {
      cart.add(m.rubber,new THREE.CylinderGeometry(.073,.073,.052,12).rotateZ(PI/2),side*.915,.075,dz);
      if(detailed) {
        cart.add(steel,new THREE.CylinderGeometry(.039,.039,.068,10).rotateZ(PI/2),side*.915,.075,dz);
        cart.box(steel,.038,.092,.046,side*.938,.122,dz);
      }
    }
    cart.box(steel,.022,.176,.025,side*.194,1.199,0);
  }
  cart.box(steel,1.97,.035,.64,0,.176,0);
  cart.box(steel,.603,.223,.05,0,1.342,0);
  cart.panel(m.plaque,.567,.189,0,1.342,.026);
  const sides=detailed ? 24 : 10;
  for(let i=0;i<4;i++) {
    const x=(i-1.5)*.469;
    cart.cylinder(cream,.217,.216,.258,x,.317,-.056,sides);
    if (detailed) cart.add(cream,turned([[.19,.435],[.206,.466],[.195,.498],[.183,.82],
      [.204,.833],[.208,.912],[.196,.935],[.187,.941],[.186,.96],[.151,.976],[0,.978]],sides),x,.085,-.056);
    else cart.cylinder(cream,.207,.195,.53,x,.79,-.056,sides);
    cart.cylinder(cream,.199,.189,.108,x,.485,-.056,sides);
    cart.cylinder(cream,.046,.046,.266,x+.124,.338,.248,12);
    cart.cylinder(m.cup,.036,.042,.335,x+.124,.621,.248,12);
    if (!detailed) continue;
    // Shallow horizontal ribs, rim, side grips and cup holders.
    const ribs=new THREE.CylinderGeometry(.185,.197,.322,24,1,true);
    cart.add(m.ribs,ribs,x,.744,-.056);
    cart.cylinder(cream,.219,.219,.023,x,.972,-.056,24);
    cart.cylinder(cream,.215,.215,.026,x,.522,-.056,24);
    for (let j=0;j<7;j++) cart.cylinder(m.cup,.043,.043,.006,x+.124,.58+j*.029,.248,12);
    for (const side of [-1,1]) {
      cart.box(cream,.064,.022,.067,x+.202*side,.924,-.056);
      cart.box(cream,.013,.109,.188,x+.078*side,.329,.212);
    }
    cart.box(cream,.164,.018,.194,x,.276,.212);
    cart.box(cream,.164,.087,.015,x,.314,.309);
    cart.cylinder(cream,.045,.045,.266,x-.126,.339,.248,12);
    cart.cylinder(m.rubber,.034,.034,.003,x-.126,.473,.248,12);
    cart.add(cream,new THREE.CylinderGeometry(.032,.041,.086,12).rotateX(PI/2),x,.551,.163);
    cart.cylinder(cream,.018,.02,.047,x,.518,.194,10);
    cart.add(m.chrome,new THREE.CylinderGeometry(.014,.014,.013,10).rotateX(PI/2),x,.551,.208);
    cart.cylinder(m.enamel,.04,.04,.026,x+.124,.525,.248,12);
    cart.panel(m.label,.142,.082,x,.755,.143);
  }
  return cart;
}

function coolerFinishes(m) {
  m.plaque=stationPlaque();
  const ribs=canvasTexture(512,(ctx,n)=>{
    const shading=ctx.createLinearGradient(0,0,0,32);
    shading.addColorStop(0,'#bab5a9');
    shading.addColorStop(.3,'#ffffff');
    shading.addColorStop(.8,'#faf9f5');
    const tile=document.createElement('canvas');
    tile.width=1; tile.height=32;
    const strip=tile.getContext('2d');
    strip.fillStyle=shading;
    strip.fillRect(0,0,1,32);
    ctx.fillStyle=ctx.createPattern(tile,'repeat');
    ctx.fillRect(0,0,n,n);
  });
  m.ribs=new THREE.MeshStandardMaterial({color:0xeee0bd,map:ribs,...relief(ribs,.7),roughness:.47});
  const identity=canvasTexture(256,ctx=>{
    ctx.strokeStyle=ctx.fillStyle='#493c29';
    ctx.lineWidth=4;
    ctx.beginPath();
    ctx.arc(128,139,104,PI,TAU);
    ctx.stroke();
    ctx.textAlign='center'; ctx.direction='rtl';
    ctx.font='bold 62px "Noto Naskh Arabic",serif';
    ctx.fillText('ماء زمزم',128,163,200);
  });
  m.label=new THREE.MeshStandardMaterial({map:identity,alphaTest:.45});
}

// Fit the panels to the actual radial boundaries. Each finish uses a single
// indexed mesh so the carpet remains inexpensive for downward raycasts.
function bayPanels(name, material, downward) {
  const vertices=[], uv=[], indices=[];
  function add(a,b,inner,outer,y,repeat=1) {
    const k=vertices.length/3;
    vertices.push(a.x*inner,y,a.y*inner,b.x*inner,y,b.y*inner,
      b.x*outer,y,b.y*outer,a.x*outer,y,a.y*outer);
    uv.push(0,1,repeat,1,repeat,0,0,0);
    if (downward) indices.push(k,k+2,k+1,k,k+3,k+2);
    else indices.push(k,k+1,k+2,k,k+2,k+3);
  }
  function finish(root) {
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mesh=new THREE.Mesh(geometry,material);
    mesh.name=name;
    root.add(mesh);
    return mesh;
  }
  return {add,finish};
}

function galleryInterior(root,m,colliders) {
  Object.assign(m,interiorFinishes(),woodFinishes());
  coolerFinishes(m);
  const ceiling=bayPanels('Octagonal plaster coffers',m.coffer,true);
  const carpets=bayPanels('Emerald prayer rows',m.carpet,false);
  const beams=moldedBeam(m);
  const lights=chandelier(m,true);
  const stations=coolerRack(m,true);
  const shelves=new Template('Riwaq • Quran shelves');
  const green=new Template('Riwaq • green mushaf rahals');
  const burgundy=new Template('Riwaq • burgundy mushaf rahals');
  const dispensers=new Template('Riwaq • Zamzam dispensers');
  quranShelf(shelves,m);
  rahal(green,m);
  rahal(burgundy,m,true);
  zamzamDispenser(dispensers,m);
  const stacks=new Template('Riwaq • Zamzam cooler stacks');
  coolerStack(stacks,m);
  const pools=new Template('Riwaq • chandelier floor pools');
  pools.add(bounceFinishes().floor,floorPool(1));
  const halos=new Template('Riwaq • chandelier ceiling halos');
  halos.add(bounceFinishes().ceiling,ceilingHalo(1));
  const spots=new Template('Riwaq • recessed downlights');
  spots.add(m.brass ?? m.gold,new THREE.LatheGeometry([[.078,-.004],[.082,-.022],[.112,-.026],[.128,-.010],[.130,.004]]
    .map(p=>new THREE.Vector2(...p)).reverse(),18));
  spots.add(m.lamp,new THREE.CircleGeometry(.080,16).rotateX(PI/2),0,-.008,0);
  spots.add(bounceFinishes().ceiling,ceilingHalo(1.15),0,-.012,0);
  // One board per quarter of the ring, read by walkers in both directions.
  const boards=Array.from({length:4},(_,sector)=>{
    const board=new Template('Riwaq • illuminated direction boards '+(sector+1));
    directionBoard(board,2*sector,2*sector+1,-PI/2);
    return board;
  });
  const hangers=new Template('Riwaq • direction board hangers');
  for (const z of [-1.6,1.6]) hangers.add(boardFinishes().frame,new THREE.CylinderGeometry(.022,.022,1,8),0,.5,z);
  const contact=new Template('Cart contact shade');
  const shade=canvasTexture(256,(ctx,n)=>{
    const gradient=ctx.createRadialGradient(n/2,n/2,0,n/2,n/2,n/2);
    gradient.addColorStop(0,'rgba(27,23,17,.68)');
    gradient.addColorStop(.65,'rgba(38,33,26,.41)');
    gradient.addColorStop(1,'rgba(38,33,26,0)');
    ctx.fillStyle=gradient;
    ctx.fillRect(0,0,n,n);
  });
  const contactMaterial=new THREE.MeshBasicMaterial({map:shade,transparent:true,depthWrite:false});
  contact.add(contactMaterial,new THREE.PlaneGeometry(3.12,1.35).rotateX(-PI/2),0,.022,0);
  for (const x of [-.915,.915]) for(const z of [-.247,.247])
    contact.add(contactMaterial,new THREE.PlaneGeometry(.31,.24).rotateX(-PI/2),x,.023,z);
  const signs=[
    directionSign(m,'باب الملك عبدالعزيز','King Abdulaziz Gate',1),
    directionSign(m,'المسعى',"Mas'a",-1)
  ];

  function beam(a,b,y) {
    const span=radialFrame(a,b);
    beams.place(span.center,span.yaw,span.width,1,1,y);
  }

  function soffit(bay,frame,inner,outer,level) {
    const {a,b}=bay;
    const y=level-.474;
    const depth=-frame.center.dot(frame.inward)*(outer-inner);
    const divisions=depth>11.8 ? 2 : 1;
    const step=(outer-inner)/divisions;
    const radial=(p,t)=>p.clone().multiplyScalar(t);
    for (let i=0;i<divisions;i++) {
      const start=inner+i*step, end=start+step;
      ceiling.add(a,b,start,end,y);
      beam(radial(a,start),radial(b,start),y);
      const center=frame.point((start+end)/2);
      lights.place(center,frame.yaw,1,1,1,y);
      // The pool stops short of the balcony edge and the rear screens.
      const below=level===ROOF?12:level===12?6:0;
      const w=Math.min(frame.width*.92,8.4),d=Math.min(depth/divisions*.94,7.4);
      pools.place(center,frame.yaw,w,1,d,below+.036);
      halos.place(center,frame.yaw,w*.86,1,d*.86,y-.03);
      const axis=new THREE.Vector2(cos(frame.yaw),-sin(frame.yaw));
      for (const u of [-1,1]) for (const v of [-1,1])
        spots.place(center.clone().addScaledVector(axis,u*frame.width*.33).addScaledVector(frame.inward,v*depth/divisions*.32),frame.yaw,1,1,1,y-.012);
    }
    beam(radial(a,outer),radial(b,outer),y);
    beam(radial(a,inner),radial(a,outer),y);
    if (bay.lastInRun) beam(radial(b,inner),radial(b,outer),y);
    // These signs hang under the court-facing header of the bays either
    // side of the two destinations. The open entrance spans have no deck.
    if(level===7.62 || bay.entrance) return;
    const destination=bay.sector===1 && bay.lastInRun ? signs[0] :
      bay.sector===1 && bay.firstInRun ? signs[1] : null;
    if(destination) destination.place(frame.point(inner),frame.yaw,1,1,1,y-.23);
  }

  function furnish(bay,frame,inward,pierYaw,index,transition) {
    if (bay.entrance) return;
    const distance=-frame.center.dot(frame.inward);
    const rows=bay.historic ? 1 : 2;
    const pitch=1.21/distance;
    const back=REAR-1.89/distance;
    const repeats=Math.round(frame.width*back/.85);
    for(const level of [0,6,12]) {
      for(let row=0;row<rows;row++) {
        const edge=back-pitch*row;
        carpets.add(bay.a,bay.b,edge-pitch,edge,level+.016,repeats);
      }
      if(index%4===2 && !bay.firstInRun) {
        const point=bay.a.clone().multiplyScalar(REAR).addScaledVector(inward,1.28);
        stations.place(point,pierYaw,1,1,1,level);
        contact.place(point,pierYaw,1,1,1,level);
        colliders.add(point,pierYaw,2.05,.73,level+1.455,level,true);
      }
      if(index%4===1 && !bay.firstInRun) {
        const point=bay.a.clone().multiplyScalar(REAR).addScaledVector(inward,.98);
        stacks.place(point,pierYaw,1,1,1,level);
        contact.place(point,pierYaw,.46,1,.62,level);
        colliders.add(point,pierYaw,COOLERS.width,COOLERS.depth,level+COOLERS.height,level,true);
      }
      if(index%4===0 && !bay.firstInRun) {
        const point=bay.a.clone().multiplyScalar(REAR).addScaledVector(inward,1);
        dispensers.place(point,pierYaw,1,1,1,level);
        contact.place(point,pierYaw,.62,1,.72,level);
        colliders.add(point,pierYaw,DISPENSER.width,DISPENSER.depth,level+DISPENSER.height,level,true);
      }
      if(index%2===1 && !bay.firstInRun && !transition) {
        // Back onto the court-side pier at grade. Upstairs the balustrade
        // passes behind the pier, so the case stands clear of its coping.
        const front=bay.historic ? SETBACK : 1;
        const setback=Math.max(1.02,level ? .017*bay.a.length()+.52 : 0);
        const point=bay.a.clone().multiplyScalar(front).addScaledVector(inward,-setback);
        shelves.place(point,pierYaw+PI,1,1,1,level);
        contact.place(point,pierYaw,.70,1,.56,level);
        colliders.add(point,pierYaw,SHELF.width,SHELF.depth,level+SHELF.height,level,true);
      }
      if(index%2===0) {
        // Reading stands along the front carpet edge, with a walking gap
        // wider than the player between neighbours.
        const line=frame.point(back-pitch*rows,.34);
        const axis=new THREE.Vector2(cos(frame.yaw),-sin(frame.yaw));
        for(let i=0;i<4;i++) {
          const point=line.clone().addScaledVector(axis,(i-1.5)*1.34);
          (i%2 ? burgundy : green).place(point,frame.yaw+PI,1,1,1,level);
          colliders.add(point,frame.yaw,RAHAL.width,RAHAL.depth,level+RAHAL.height,level,true);
        }
      }
    }
  }
  // Hung under the cross beams, at least 3.8 m clear of the floor.
  function direct(bay,pierYaw,front) {
    const spot=bay.a.clone().multiplyScalar((front+REAR)/2);
    for (const level of [0,6,12]) {
      const y=level+(level===12?5.2:4.2),top=(level===12?ROOF:level+6)-.5;
      boards[bay.sector].place(spot,pierYaw,1,1,1,y);
      hangers.place(spot,pierYaw,1,top-y-BOARD.height/2,1,y+BOARD.height/2);
    }
  }
  function finish() {
    ceiling.finish(root);
    beams.emit(root);
    contact.emit(root);
    for (const sign of signs) sign.emit(root);
    lights.emit(root);
    const racks=new THREE.Group();
    racks.name='Riwaq • Zamzam stations';
    stations.emit(racks);
    root.add(racks);
    // Named groups let the expansion halls reuse these exact batches. The
    // courtyard mirror cannot resolve them, so keep them out of that pass.
    for(const assembly of [shelves,green,burgundy,dispensers,stacks,pools,halos,spots,hangers,...boards]) {
      const group=new THREE.Group();
      group.name=assembly.name;
      assembly.emit(group);
      group.traverse(node=>node.layers.set(3));
      root.add(group);
    }
    return carpets.finish(root);
  }
  return {soffit,furnish,direct,finish};
}

export function buildRiwaq(scene) {
  const bays=layout(scene);
  const root=new THREE.Group();
  root.name='Riwaq';
  const m=finishes();
  const modern=buildModern(m), historic=buildHistoric(m);
  const rear=buildRear(m);
  const polished=m.marble.clone();
  Object.assign(polished,reflection(.21));
  const floor=decks(root,polished);
  const colliders=colliderIndex();
  const interior=galleryInterior(root,m,colliders);

  const uplights=new Template('Riwaq • '+UPLIGHTS);
  uplight(uplights);
  // Two quiet signs flank each open passage to the court.
  const signs=[signBoard('المصليات','Prayer Halls'),signBoard('ماء زمزم','Zamzam Water')].map((board,i)=>{
    const stand=new Template('Riwaq • wayfinding stands '+(i+1));
    wayfindingStand(stand,m.brass,board);
    return stand;
  });
  const contacts = [];
  function support(template,point,yaw,w,d,height) {
    contacts.push({point,radius: .5 * Math.max(w,d)});
    template.place(point,yaw);
    colliders.add(point,yaw,w,d,height);
  }
  function placeRail(center,yaw,scale,level) {
    modern.rail.place(center,yaw,scale,1,1,level);
    modern.kerb.place(center,yaw,scale,1,1,level);
    colliders.add(center,yaw,BAY*scale,.52,level+BALUSTRADE_TOP,level+BALUSTRADE_BASE,true);
  }
  function placeParapet(center,yaw,scale) {
    modern.parapet.place(center,yaw,scale);
    colliders.add(center,yaw,BAY*scale,.58,ROOF_RAIL_TOP,ROOF,true);
  }
  // The two jambs scale with the bay. At corners their outer edges
  // extend beyond the unscaled pier, especially in the back aisle.
  function groundArch(center,yaw,scale) {
    modern.lower.place(center,yaw,scale);
    const axis=new THREE.Vector2(cos(yaw),-sin(yaw));
    for (const sign of [-1,1]) {
      const jamb=center.clone().addScaledVector(axis,sign*JAMB_OFFSET*scale);
      colliders.add(jamb,yaw,JAMB*scale,.81,3.16);
    }
  }
  for (let i=0; i<bays.length; i++) {
    const bay=bays[i], prev=bays[(i+bays.length-1)%bays.length];
    const {a,b,entrance}=bay;
    const frame=radialFrame(a,b);
    const {width,yaw,point}=frame;
    const inward=frame.inward.clone().add(radialFrame(prev.a,prev.b).inward).normalize();
    const pierYaw=Math.atan2(inward.x,inward.y);
    const front=bay.historic ? SETBACK : 1;
    const frontWidth=width*front/BAY;
    interior.furnish(bay,frame,inward,pierYaw,i,bay.historic!==prev.historic);
    // Boards stand one bay inside each end of a run and near its middle.
    const run=bays.filter(other=>other.sector===bay.sector && !other.entrance),place=run.indexOf(bay);
    if (bay.historic===prev.historic && [1,Math.floor(run.length/2),run.length-1].includes(place))
      interior.direct(bay,pierYaw,front);
    modern.facade.place(point(front),yaw,frontWidth);
    placeParapet(point(front),yaw,frontWidth);
    support(modern.pier,a.clone().multiplyScalar(front),pierYaw,1.74,1.54,ROOF);
    // Two flush fittings graze each court-facing pier and its archivolt.
    const across=new THREE.Vector2(cos(pierYaw),-sin(pierYaw));
    for (const side of [-1,1]) uplights.place(a.clone().multiplyScalar(front)
      .addScaledVector(inward,1.3).addScaledVector(across,side*.52),pierYaw);
    support(modern.back,a.clone().multiplyScalar(REAR),pierYaw,1.3,1.3,ROOF);

    // End piers on both lines form the two returns beside the historic run.
    if (bay.historic !== prev.historic) {
      const other=bay.historic ? 1 : SETBACK;
      support(modern.pier,a.clone().multiplyScalar(other),pierYaw,1.74,1.54,ROOF);
      const near=a.clone(), far=a.clone().multiplyScalar(SETBACK);
      const transition=bay.historic ? radialFrame(near,far) : radialFrame(far,near);
      const factor=transition.width/BAY;
      modern.facade.place(transition.center,transition.yaw,factor);
      placeParapet(transition.center,transition.yaw,factor);
      for (const level of [6,12]) placeRail(transition.center,transition.yaw,factor,level);
    }

    if (entrance) [a,b].forEach((corner,k)=>{
      const spot=corner.clone().addScaledVector(frame.inward,2.35);
      signs[k].place(spot,yaw);
      colliders.add(spot,yaw,.62,.44,1.80);
    });
    if (!entrance) {
      groundArch(point(front,-.25),yaw,frontWidth);
      const rearScale=width*REAR/BAY;
      rear.bay.place(point(REAR),yaw,rearScale);
      for (const sign of [-1,1]) {
        const center=a.clone().lerp(b,.5+sign*rear.center/BAY).multiplyScalar(REAR);
        colliders.add(center,yaw,rear.width*rearScale,.65,5.5);
      }
      for (const level of [6,12]) {
        const inner=front+.017;
        floor.slab(a,b,inner,REAR,level,.46);
        interior.soffit(bay,frame,inner,REAR,level);
        placeRail(point(inner),yaw,width*inner/BAY,level);
        rear.screen.place(point(REAR),yaw,rearScale,1,1,level);
        if (level === 12) rear.crown.place(point(REAR),yaw,rearScale,1,1,level);
      }
      groundArch(point(REAR),yaw,rearScale);
    }
    floor.slab(a,b,front,REAR,ROOF,.46);
    interior.soffit(bay,frame,front,REAR,ROOF);
    if (i%2===0 || entrance) modern.mast.place(point(front,-1.32),yaw,1,1,1,ROOF);

    if (bay.historic) {
      floor.slab(a,b,1,SETBACK,7.62,.46);
      interior.soffit(bay,frame,1,SETBACK,7.62);
      if (prev.historic) support(historic.column,a,pierYaw,.98,.98,7.62);
      support(historic.column,frame.center,yaw,.98,.98,7.62);
      uplights.place(point(1,.92),yaw,.8,.8,.8);
      for (const t of [.25,.75]) {
        const center=a.clone().lerp(b,t);
        historic.arches.place(center,yaw,width/(2*BAY));
        historic.lamp.place(center,yaw);
        const domeScale=Math.min(1,width/8.1);
        historic.dome.place(center.clone().multiplyScalar(1.057),yaw,domeScale,1,domeScale,7.62);
      }
    }
  }
  const walkableFloors=[floor.finish(),interior.finish()];
  for (const assembly of [...Object.values(modern),...Object.values(historic), rear.bay, rear.screen, rear.crown, uplights, ...signs]) assembly.emit(root);
  for (const node of root.children) if (node.name.endsWith(UPLIGHTS)) node.layers.set(3);
  shadeApron(root,bays,contacts,polished);
  groundStone(root,new Set(['Marble piers and capitals','Inner gallery piers',
    'Ground floor archways','Pointed arches and carved spandrels','Rear aisle and recessed screens',
    'Upper mashrabiya and recessed niches','Cornice and roof rail']),[0,6,12],[5.15,11.22,12.73,19.72]);
  groundStone(root,new Set(['Historic stone columns','Historic sandstone arches']),[0],[3.82,7.16]);
  scene.add(root);
  // The outer roof shares these exact slab vertices. Expose a copy so
  // exterior builders never need to guess the ring from pier instances.
  const roofEdge=bays.map(({a})=>a.clone().multiplyScalar(REAR));
  const rearBays=bays.map(({a,b,entrance})=>({a:a.clone().multiplyScalar(REAR),b:b.clone().multiplyScalar(REAR),entrance}));
  return {root,walkableFloors,roofEdge,rearBays,roofHeight:ROOF,constrain:colliders.constrain};
}
