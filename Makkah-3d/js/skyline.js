import * as THREE from 'three';
import { dials } from './dials.js';
import { groundStone } from './atmosphere.js';
import { configure, surface, metal } from './textures.js';
import { finishInstances } from './instances.js';
import { buildForecourt, openPavement } from './piazza.js';
import { uplightBezel, uplightFinishes, uplightLens, uplightWash, UPLIGHTS, WASH_OFFSET } from './fittings.js';

const { PI, sin, cos, abs, floor, hypot, max, min } = Math;
const TAU = PI * 2;
const UP = new THREE.Vector3(0, 1, 0);
const AZIZ = 'King Abdulaziz';
const CLOCK_HEIGHT = 601;
const CLOCK_CENTER = 447;
// The outer plan spans about 98 px per 200 m. The main shaft is roughly
// 168 px from the Kaaba along the south axis. All lengths here are metres.
const ABRAJ_RADIUS = 168 * 200 / 98;
const PODIUM_FRONT = 96;
const PODIUM_ROOF = 76;

function generator(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function paint(w, h, draw, repeat = false) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d'), w, h);
  const map = new THREE.CanvasTexture(canvas);
  configure(map,true,repeat);
  return map;
}

function lettering(ctx, text, x, y, width, height) {
  ctx.save();
  ctx.direction = 'rtl';
  ctx.font = 'bold 380px "Noto Naskh Arabic", "Traditional Arabic", serif';
  ctx.textAlign = 'center';
  const bounds = ctx.measureText(text);
  ctx.translate(x, y);
  ctx.scale(width / bounds.width, height / (bounds.actualBoundingBoxAscent + bounds.actualBoundingBoxDescent));
  ctx.fillText(text, 0, (bounds.actualBoundingBoxAscent - bounds.actualBoundingBoxDescent) / 2);
  ctx.restore();
}

function dialMap() {
  return paint(2048, 2048, ctx => {
    ctx.translate(1024, 1024);
    function ring(r, width, color) {
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.stroke();
    }
    const dial = ctx.createRadialGradient(0,0,86,0,0,1010);
    dial.addColorStop(0, '#fffef4');
    dial.addColorStop(.63, '#fffced');
    dial.addColorStop(1, '#cecbb2');
    ctx.fillStyle = dial;
    ctx.fillRect(-1024,-1024,2048,2048);
    for (const r of [1006, 969, 899, 608, 576, 416, 176]) ring(r, 9, '#b38b46');
    for (const r of [987, 889, 593]) ring(r, 6, '#333831');
    const roman = ['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI'];
    const numbers = ['١٢','١','٢','٣','٤','٥','٦','٧','٨','٩','١٠','١١'];
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i=0;i<60;i++) {
      ctx.fillStyle = '#242a27';
      if (i%5===0) {
        ctx.fillRect(-15,-966,30,65);
        ctx.font='bold 233px "Times New Roman", serif';
        ctx.fillText(roman[i/5],0,-729,340);
        ctx.font='bold 115px "Noto Naskh Arabic", serif';
        ctx.fillStyle='#715227';
        ctx.fillText(numbers[i/5],0,-496,160);
      } else ctx.fillRect(-7,-960,14,44);
      ctx.rotate(TAU/60);
    }
    for (let i=0;i<32;i++) {
      ctx.rotate(PI/16);
      ctx.lineWidth=3;
      ctx.strokeStyle='#c9b77f';
      ctx.beginPath();
      ctx.moveTo(0,80);
      ctx.quadraticCurveTo(94,242,0,412);
      ctx.quadraticCurveTo(-94,242,0,80);
      ctx.stroke();
    }
  });
}

// One pane texture repeats at a constant architectural scale. Individual
// window recesses, spandrels and mullions stay sharp at the podium.
function glazingMap(urban) {
  const random = generator(urban ? 301 : 109);
  return paint(1024, 1024, ctx => {
    for(let j=0;j<8;j++) for(let i=0;i<8;i++) {
      const x=i*128, y=j*128;
      const t=random();
      ctx.fillStyle=urban?'#ddd3c5':'#294652';
      ctx.fillRect(x,y,128,128);
      const frame=urban?16:3;
      const top=urban?19:2;
      const glass=ctx.createLinearGradient(0,y,0,y+128);
      glass.addColorStop(0,urban?'#252e38':'#122c40');
      glass.addColorStop(.91,urban?'#798a92':'#56899b');
      ctx.fillStyle=t>.936 && urban ? '#ffde9e' : glass;
      ctx.fillRect(x+frame,y+top,128-2*frame,urban?75:106);
      ctx.fillStyle='rgba(0,14,26,'+(random()*.39)+')';
      ctx.fillRect(x+frame,y+top,128-2*frame,urban?75:106);
      ctx.fillStyle=urban?'#aea596':'#749093';
      ctx.fillRect(x+62,y+top,4,urban?75:106);
      ctx.fillRect(x+frame,y+(urban?94:110),128-2*frame,4);
      ctx.fillStyle=urban?'#756c66':'#152735';
      ctx.fillRect(x,y+119,128,8);
      if (!urban) {
        ctx.fillStyle='#a4b2a9';
        ctx.fillRect(x,y,2,128);
        ctx.fillRect(x,y+70,128,2);
      }
    }
  },true);
}

// Recessed rooms behind the glass, traced against one box per window. The ray
// starts on the pane, so furniture, side walls and ceilings slide correctly
// as the visitor moves. Rooms smaller than a few pixels fade to their mean.
const roomGLSL=/* glsl */`
  uniform float roomLevel;
  varying vec3 paneEye, paneNormal;
  float roomHash(vec2 p) {
    vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  vec3 litRoom(vec2 grid, vec2 size, float seed) {
    vec2 cell=floor(grid), at=fract(grid);
    vec2 span=fwidth(grid);
    float detail=1.-smoothstep(.22,.75,max(span.x,span.y));
    float a=roomHash(cell+seed),b=roomHash(cell+seed+17.3),c=roomHash(cell+seed+41.7);
    // Floors differ: some are dark, most are part let, a few are bright
    // lounges lit from wall to wall.
    float storey=roomHash(vec2(cell.y*1.37+3.,seed+5.1));
    float lounge=step(.945,storey);
    float share=.47*mix(.45,1.45,storey)*step(.14,storey);
    float occupied=max(smoothstep(0.,.03,a-(1.-share*roomLevel)),lounge*step(.2,roomLevel));
    // Mostly warm lamps, some neutral ceilings and a few cool screens.
    vec3 lamp=b<.62?vec3(1.,.66,.33):b<.88?vec3(1.,.86,.64):vec3(.62,.80,1.);
    vec3 n=normalize(paneNormal), right=normalize(cross(vec3(0.,1.,0.),n)+vec3(1e-5,0.,0.));
    vec3 v=-normalize(paneEye);
    vec3 ray=vec3(dot(v,right),v.y,max(.06,-dot(v,n)));
    vec3 p=vec3(at*size,0.);
    float depth=3.6+2.2*c;
    vec3 far=vec3(ray.x>0.?size.x:0.,ray.y>0.?size.y:0.,depth);
    vec3 t=(far-p)/(ray+vec3(ray.x>=0.?1e-4:-1e-4,ray.y>=0.?1e-4:-1e-4,0.));
    float k=min(t.x,min(t.y,t.z));
    vec3 q=p+ray*k;
    vec3 wall=mix(vec3(.70,.60,.48),vec3(.56,.60,.62),step(.7,c));
    if(k==t.z) {
      // Headboard, framed picture and a doorway on the back wall.
      vec2 w=q.xy/size;
      wall*=1.-.45*step(abs(w.x-.42),.26)*step(w.y,.30);
      wall*=1.-.55*step(abs(w.x-.42),.09)*step(abs(w.y-.58),.10);
      wall*=1.-.60*step(.80,w.x)*step(w.y,.66);
    } else if(k==t.y) wall=ray.y>0.?vec3(.86,.82,.74):vec3(.34,.22,.15);
    vec3 bulb=vec3(size.x*(.25+.5*b),size.y*.80,depth*.55);
    vec3 away=q-bulb;
    vec3 room=wall*lamp*(.20+1.9/(1.+.75*dot(away,away)));
    room+=lamp*1.6*exp(-22.*dot(away.xy,away.xy))*step(depth*.5,q.z);
    // Curtains hang just inside the pane and glow where the lamp is behind.
    float gather=lounge>.5?.02:c>.80?.52:.07+.20*b;
    float edge=min(at.x,1.-at.x);
    float drape=1.-smoothstep(gather-.02,gather+.01,edge);
    float folds=.68+.32*sin(at.x*size.x*21.+3.*sin(at.y*5.));
    room=mix(room,lamp*vec3(.52,.42,.32)*folds*(.45+.5*at.y),drape);
    vec3 mean=vec3(.42,.31,.19);
    return mix(mean*.47*roomLevel,room*occupied,detail);
  }`;
function litGlass(mat,body,key) {
  const compile=mat.onBeforeCompile, program=mat.customProgramCacheKey()+'-rooms-'+key;
  mat.customProgramCacheKey=()=>program;
  mat.onBeforeCompile=(shader,renderer)=>{
    compile.call(mat,shader,renderer);
    shader.uniforms.roomLevel=dials.windows;
    shader.vertexShader='varying vec3 paneEye,paneNormal,panePoint; varying float paneSeed;\n'+
      shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        panePoint=(instanceMatrix*vec4(position,1.)).xyz;
        paneNormal=normalize(mat3(instanceMatrix)*normal);
        paneEye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz-panePoint;
        paneSeed=floor(dot(instanceMatrix[3].xyz,vec3(.37,.11,.71)));`);
    shader.fragmentShader='varying vec3 panePoint; varying float paneSeed;\n'+roomGLSL+'\n'+
      shader.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n'+body);
  };
  return mat;
}

function finishes(scene) {
  let envMap;
  scene.getObjectByName('Kaaba precinct')?.traverse(node => {
    if (!envMap && node.material?.envMap) envMap = node.material.envMap;
  });
  const standard = (color, options={}) => new THREE.MeshStandardMaterial({color,roughness:.67,...options});
  const enamel = paint(512,512,ctx=>{
    ctx.fillStyle='#075858';
    ctx.fillRect(0,0,512,512);
    for(let i=0;i<=8;i++) for(let j=0;j<=8;j++) {
      ctx.save();
      ctx.translate(i*64,j*64);
      ctx.strokeStyle='#58a295';
      ctx.lineWidth=3;
      ctx.strokeRect(-21,-21,42,42);
      ctx.rotate(PI/4);
      ctx.strokeStyle='#c1a262';
      ctx.strokeRect(-19,-19,38,38);
      ctx.restore();
    }
  },true);
  const script=paint(1024,512,ctx=>{
    ctx.fillStyle='#fff5da';
    ctx.fillRect(0,0,1024,512);
    ctx.fillStyle='#422c15';
    lettering(ctx,'اللَّهُ',512,287,502,389);
    const gilt=ctx.createLinearGradient(0,74,0,466);
    gilt.addColorStop(0,'#91611a');
    gilt.addColorStop(.45,'#f0bb49');
    gilt.addColorStop(1,'#995506');
    ctx.fillStyle=gilt;
    lettering(ctx,'اللَّهُ',508,281,502,389);
  });
  const dial=dialMap();
  return {
    sand:standard(0xdbbc97), light:standard(0xf2debf), ochre:standard(0xb48964),
    granite:standard(0x584a48), bronze:standard(0x916846,metal(.36,.86)),
    dark:standard(0x172e36), pale:standard(0xeeeae2),
    blue:standard(0x145572,{roughness:.135,metalness:0,envMap,envMapIntensity:.85}),
    // The pane texture repeats eight windows of 3.3 by 3.84 m per unit.
    glass:litGlass(standard(0xc4edff,{map:glazingMap(false),roughness:.155,metalness:0,envMap,envMapIntensity:.63}),`
      vec2 paneGrid=vMapUv*8.;
      vec2 paneAt=fract(paneGrid);
      totalEmissiveRadiance+=litRoom(paneGrid,vec2(3.3,3.84),paneSeed)*roomLevel*.78
        *step(.16,paneAt.y)*step(abs(paneNormal.y),.5)*(1.-.75*step(abs(paneAt.x-.5),.018));`,'pane'),
    archGlass:standard(0x196078,{roughness:.14,metalness:0,envMap,envMapIntensity:.74}),
    gold:standard(0xffc657,metal(.245,.97,1.15)),
    jewel:standard(0xeafffd,{map:enamel,roughness:.31,metalness:.35,envMap,envMapIntensity:.39}),
    warm:new THREE.MeshBasicMaterial({color:0xffdf97,toneMapped:false}),
    // One pane per sixth of the drum: a pale core that deepens to the ribs.
    amber:new THREE.MeshBasicMaterial({name:'Amber lantern glass',toneMapped:false,map:paint(384,128,(ctx,w,h)=>{
      const pane=w/6;
      for(let i=0;i<6;i++) {
        ctx.save();ctx.beginPath();ctx.rect(i*pane,0,pane,h);ctx.clip();
        ctx.fillStyle='#b8681f';ctx.fillRect(i*pane,0,pane,h);
        ctx.translate((i+.5)*pane,h*.56);ctx.scale(.62,1);
        const core=ctx.createRadialGradient(0,0,2,0,0,h*.62);
        core.addColorStop(0,'#ffe3ab');core.addColorStop(.35,'#f5b863');core.addColorStop(1,'rgba(184,104,31,0)');
        ctx.fillStyle=core;ctx.fillRect(-pane,-h,2*pane,2*h);
        ctx.restore();
      }
      const shade=ctx.createLinearGradient(0,0,0,h);
      shade.addColorStop(0,'rgba(60,26,6,.55)');shade.addColorStop(.28,'rgba(60,26,6,0)');
      shade.addColorStop(.85,'rgba(60,26,6,0)');shade.addColorStop(1,'rgba(60,26,6,.35)');
      ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
    },true)}),
    cage:standard(0x4a3322,metal(.42,.80)),
    clock:standard(0xffffff,{map:dial,emissiveMap:dial,emissive:0xfff1d2,emissiveIntensity:.34}),
    calligraphy:standard(0xffffff,{map:script,emissiveMap:script,emissive:0xfff1d2,emissiveIntensity:.12,metalness:.24,envMap,roughness:.36}),
    urban:litGlass(standard(0xffffff,{map:glazingMap(true),roughness:.81}),`
      vec2 cityGrid=vMapUv*8.;
      vec2 cityAt=fract(cityGrid),cityCell=floor(cityGrid);
      vec2 citySpan=fwidth(cityGrid);
      float side=floor(atan(paneNormal.z,paneNormal.x)*2.+.37),block=roomHash(vec2(paneSeed,3.7));
      float storey=roomHash(vec2(cityCell.y*1.31,paneSeed+1.9));
      // Whole blocks run from nearly empty to busy, and whole floors go dark.
      float share=mix(.05,.40,block*block)*mix(.3,1.7,storey)*step(.24,storey);
      float suite=roomHash(vec2(floor(cityCell.x*.5+storey*3.)+side*7.,cityCell.y+paneSeed));
      float room=roomHash(cityCell+vec2(side*11.,paneSeed));
      float lit=step(1.-share*roomLevel,mix(room,suite,step(.55,block)));
      // Lobbies at street level and one or two restaurant floors read as bands.
      float band=max(step(.955,storey),step(cityCell.y,.5)*step(.35,block))*step(.2,roomLevel);
      float blind=.30+.56*smoothstep(.15,.75,roomHash(cityCell+side+21.3));
      float opening=step(abs(cityAt.x-.5),.36)*step(.29,cityAt.y)*step(cityAt.y,max(blind,.42));
      float strip=step(.34,cityAt.y)*step(cityAt.y,.80)*(1.-.55*step(abs(cityAt.x-.5),.03));
      float hue=roomHash(cityCell+side+9.1);
      vec3 glow=hue<.56?vec3(1.,.60,.27):hue<.90?vec3(1.,.86,.68):vec3(.70,.82,1.);
      float power=.18+.95*pow(roomHash(cityCell+3.7),2.2);
      vec3 near=mix(glow*opening*lit*power,vec3(1.,.80,.56)*strip*.62,band);
      vec3 far=vec3(1.,.70,.42)*(share*.17+band*.20)*roomLevel;
      totalEmissiveRadiance+=step(abs(paneNormal.y),.5)*roomLevel*.80
        *mix(near,far,smoothstep(.3,.9,max(citySpan.x,citySpan.y)));`,'city'),
    plaza:standard(0x34454b,{roughness:.29,envMap,envMapIntensity:.21})
  };
}

// Unit meshes are batched across whole buildings, including all six hotels.
// Coordinates are always in the parent frame. +Z faces the mosque.
class Kit {
  constructor(name) {
    this.name=name;
    this.shapes=new Map();
    this.groups=new Map();
    this.basis=new THREE.Matrix4();
    this.local=new THREE.Matrix4();
    this.euler=new THREE.Euler();
    this.scale=new THREE.Vector3();
  }
  origin(x=0,y=0,z=0,yaw=0) {
    this.basis.makeRotationY(yaw).setPosition(x,y,z);
  }
  add(key,make,material,x,y,z,w=1,h=1,d=1,yaw=0,roll=0,pitch=0,tint=null) {
    if(!this.shapes.has(key)) this.shapes.set(key,make());
    const id=key+'-'+material.id;
    if(!this.groups.has(id)) this.groups.set(id,{key,material,matrices:[],colors:[]});
    const group=this.groups.get(id);
    this.euler.set(pitch,yaw,roll,'YXZ');
    this.local.makeRotationFromEuler(this.euler).scale(this.scale.set(w,h,d)).setPosition(x,y,z);
    group.matrices.push(this.basis.clone().multiply(this.local));
    if(tint) group.colors.push(tint);
  }
  box(material,x,y,z,w,h,d,yaw=0,roll=0,pitch=0,tint=null) {
    this.add('stone',()=>new THREE.BoxGeometry(),material,x,y,z,w,h,d,yaw,roll,pitch,tint);
  }
  panel(mat,x,y,z,w,h,yaw=0) {
    this.add('panel',()=>new THREE.PlaneGeometry(),mat,x,y,z,w,h,1,yaw);
  }
  panes(mat,x,y,z,w,h,d,tint=null) {
    const u=max(1,Math.round(w/3.3))/8,v=max(1,Math.round(h/3.84))/8;
    const side=max(1,Math.round(d/3.3))/8;
    this.add('curtain '+[u,v,side],()=>{
      const geo=new THREE.BoxGeometry(),uv=geo.attributes.uv;
      for(let i=0;i<uv.count;i++) {
        if(i>=8 && i<16) uv.setXY(i,0,0);
        else uv.setXY(i,uv.getX(i)*(i<8?side:u),uv.getY(i)*v);
      }
      return geo;
    },mat,x,y,z,w,h,d,0,0,0,tint);
  }
  drum(mat,x,z,base,top,r0,r1,n=16) {
    const ratio=r1/r0;
    this.add('drum '+[n,ratio],()=>new THREE.CylinderGeometry(ratio,1,1,n,1,false,PI/n),
      mat,x,(base+top)/2,z,r0,top-base,r0);
  }
  ball(mat,x,y,z,r) {
    this.add('sphere',()=>new THREE.SphereGeometry(1,16,10),mat,x,y,z,r,r,r);
  }
  rod(mat,a,b,width) {
    const delta=b.clone().sub(a);
    const length=delta.length();
    const matrix=new THREE.Matrix4().makeRotationFromQuaternion(
      new THREE.Quaternion().setFromUnitVectors(UP,delta.normalize()));
    matrix.scale(new THREE.Vector3(width,length,width)).setPosition(a.clone().lerp(b,.5));
    this.add('rod',()=>new THREE.CylinderGeometry(.5,.5,1,8),mat,0,0,0);
    this.groups.get('rod-'+mat.id).matrices.at(-1).multiply(matrix);
  }
  emit(root,copies=1,partOfPodium=false) {
    const group=new THREE.Group();
    group.name=this.name;
    for(const {key,material,matrices,colors,podiumCount} of this.groups.values()) {
      const mesh=new THREE.InstancedMesh(this.shapes.get(key),material,matrices.length*copies);
      if(partOfPodium || podiumCount) mesh.userData.podiumCount=partOfPodium?mesh.count:podiumCount;
      mesh.name=this.name+' • '+key;
      matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));
      colors.forEach((color,i)=>mesh.setColorAt(i,color));
      finishInstances(mesh,this.name==='Abraj • granite entrance' ||
        this.name.endsWith(UPLIGHTS) || this.name==='Dark marble paths and geometric inlays' || this.name==='Multi-lamp piazza poles' || this.name.startsWith('Piazza '));
      group.add(mesh);
    }
    root.add(group);
    return group;
  }
}

// The framed glass bays use a real arched reveal and three layers of mullions.
function archShape() {
  const shape=new THREE.Shape();
  shape.moveTo(-.5,0);
  shape.lineTo(.5,0);
  shape.lineTo(.5,.68);
  shape.bezierCurveTo(.5,.84,.27,.94,0,1);
  shape.bezierCurveTo(-.27,.94,-.5,.84,-.5,.68);
  shape.closePath();
  return shape;
}

function arch(kit,m,x,y,z,w,h,trim=m.light) {
  const archForm=()=>new THREE.ExtrudeGeometry(archShape(),{depth:1,curveSegments:6,bevelEnabled:false});
  kit.add('pointed arch',archForm,trim,x,y,z,w,h,.54);
  kit.add('pointed arch',archForm,m.dark,x,y+.11,z+.49,w*.87,h*.931,.23);
  kit.add('pointed arch',archForm,m.archGlass,x,y+.2,z+.71,w*.81,h*.88,.09);
  if(h>15) {
    for(let j=-2;j<=2;j++) {
      const t=j*.126;
      const top=h*(.84-1.13*t*t);
      kit.box(m.sand,x+w*t,y+top/2+.09,z+.83,.067,top,.09);
    }
    for(let j=1;j<=6;j++) kit.box(m.ochre,x,y+h*j*.097,z+.84,w*.804,.069,.078);
  }
  for(const sign of [-1,1]) {
    kit.box(trim,x+sign*w*.46,y+h*.33,z+.53,w*.103,h*.66,.55);
    kit.box(trim,x+sign*w*.46,y+h*.65,z+.57,w*.155,h*.049,.77);
    kit.box(m.bronze,x+sign*w*.196,y+h*.404,z+.84,.119,h*.78,.115);
  }
  for(const ratio of [.23,.52,.669]) kit.box(m.bronze,x,y+h*ratio,z+.835,w*.828,.14,.112);
}

// Abraj Al Bait uses its own finishes. Keep the existing palette for the
// western district and the piazza. Stone courses use metres in tower space.
function abrajFinishes(base) {
  const envMap=base.gold.envMap;
  const material=(color,properties={})=>new THREE.MeshStandardMaterial({color,...properties});
  // Unit boxes are scaled after batching. Project in site metres so a
  // course does not stretch to the height of an entire hotel facade.
  function stone(color,kind='limestone') {
    const granite=kind==='granite';
    const mat=material(color,{...surface(kind),envMap:granite ? envMap : null,envMapIntensity:.22});
    if(granite) mat.color.multiplyScalar(2.18);
    mat.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
        #include <uv_vertex>
        vec3 p = (instanceMatrix * vec4(position,1.)).xyz;
        vec3 n = abs(normal / max(vec3(.00001),vec3(length(instanceMatrix[0].xyz),
          length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz))));
        vMapUv = (n.y > max(n.x,n.z) ? p.xz : vec2(n.x > n.z ? p.z : p.x,p.y)) / 3.6;
        vNormalMapUv = vRoughnessMapUv = vAoMapUv = vMapUv;
      `);
    };
    mat.customProgramCacheKey=()=> 'abraj-'+kind;
    return mat;
  }
  const plaque=paint(2048,256,ctx=>{
    const fill=ctx.createLinearGradient(0,0,0,256);
    fill.addColorStop(0,'#08765e');fill.addColorStop(1,'#004433');
    ctx.fillStyle=fill;ctx.fillRect(0,0,2048,256);
    ctx.strokeStyle='#dfbb65';ctx.lineWidth=5;ctx.strokeRect(11,11,2026,234);
    ctx.fillStyle='#f8df98';
    lettering(ctx,'وقف الملك عبدالعزيز للحرمين الشريفين',1024,130,1900,193);
  });
  const halo=paint(128,128,ctx=>{
    const gradient=ctx.createRadialGradient(64,64,0,64,64,64);
    gradient.addColorStop(0,'rgba(255,195,94,.8)');
    gradient.addColorStop(.23,'rgba(254,160,75,.32)');
    gradient.addColorStop(1,'rgba(255,136,55,0)');
    ctx.fillStyle=gradient;
    ctx.fillRect(0,0,128,128);
  });
  const relief=paint(256,256,ctx=>{
    ctx.translate(128,128);
    ctx.fillStyle='#b38446';ctx.fillRect(-128,-128,256,256);
    for(let i=0;i<16;i++) {
      ctx.rotate(PI/8);
      ctx.strokeStyle='#f5d58c';ctx.lineWidth=5;
      ctx.beginPath();ctx.ellipse(0,64,13,51,0,0,TAU);ctx.stroke();
    }
    for(const r of [118,107,53,39,23]) {
      ctx.beginPath();ctx.arc(0,0,r,0,TAU);
      ctx.strokeStyle='#604326';ctx.lineWidth=7;ctx.stroke();
      ctx.strokeStyle='#fff1ac';ctx.lineWidth=3;ctx.stroke();
    }
  });
  const reflective={roughness:.12,metalness:0,envMap,envMapIntensity:1.02};
  // Vary blinds and the shade below each floor slab across the glazing.
  // Keep reflections view-dependent by modulating the physical glass shader.
  function glazing(color) {
    const mat=material(color,reflective);
    mat.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 facade;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        facade = (instanceMatrix * vec4(position,1.)).xyz;
      `);
      shader.fragmentShader='varying vec3 facade;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
        vec2 bay = vec2((facade.x+facade.z)*.51,facade.y/4.1);
        vec2 id = floor(bay);
        float blinds = fract(52.982 * fract(dot(id,vec2(.06711,.00584))));
        float level = fract(bay.y);
        float shade = .68 + .49*blinds - .23*smoothstep(.75,1.,level);
        float roughnessFactor=roughness+(.5-blinds)*.041;
        // Tinted backing behind a dielectric interface. The existing PMREM
        // provides reflected light, with Fresnel handled by the standard BRDF.
        diffuseColor.rgb*=shade*vec3(.35,.415,.495);
      `);
    };
    // Two mullion bays form one 3.9 m hotel room between floor slabs.
    return litGlass(mat,`
      vec3 roomRight=normalize(cross(vec3(0.,1.,0.),normalize(paneNormal))+vec3(1e-5,0.,0.));
      vec2 hotelGrid=vec2(dot(panePoint,roomRight)/3.92,panePoint.y/4.1);
      float hotelLevel=fract(hotelGrid.y);
      totalEmissiveRadiance+=litRoom(hotelGrid,vec2(3.92,4.1),floor(atan(paneNormal.z,paneNormal.x)*3.+.37))
        *roomLevel*.95*(1.-smoothstep(.86,.90,hotelLevel))*step(abs(paneNormal.y),.5);`,'hotel');
  }
  return {...base,
    glow:new THREE.MeshBasicMaterial({map:halo,transparent:true,blending:THREE.AdditiveBlending,
      depthWrite:false,toneMapped:false}),
    sand:stone(0xdbbc97), light:stone(0xf2debf), ochre:stone(0xb48964),
    granite:stone(0x584a48,'granite'),
    // The canopy peaks and crescent have no source UVs.
    pale:material(0xeeeae2,{roughness:.87}),
    polishedGold:material(0xffc657,{envMap,envMapIntensity:1.15,metalness:.97,roughness:.23}),
    basalt:stone(0x62555a,'granite'), ashlar:stone(0xffdeaf),
    coffee:material(0x57382e,{envMap,metalness:.29,roughness:.37}),
    shadow:material(0x302321), reveal:material(0x966943),
    brass:material(0xe1a34a,metal(.29,.92)),
    teal:glazing(0x479997),
    transom:glazing(0x245863),
    lobbyGlass:material(0x297968,{...reflective,transparent:true,depthWrite:false,opacity:.45,side:THREE.DoubleSide,forceSinglePass:true}),
    plaque:material(0xffffff,{map:plaque,emissiveMap:plaque,emissive:0xffdfac,emissiveIntensity:.33}),
    relief:material(0xffffff,{map:relief,bumpMap:relief,bumpScale:.19,envMap,metalness:.4,roughness:.38}),
    sapphire:material(0x115c93,{...reflective,emissive:0x062b50}),
    mullion:material(0xb0b5a8,metal(.32,.82))
  };
}

// A two-centred arch in units of its half span. Spring, crown, glass,
// stone joints and soffit all follow the same pair of circular arcs.
function lancetPoint(t,r=1) {
  const a=(1-abs(t))*Math.acos(.32);
  return new THREE.Vector2(Math.sign(t)*r*(cos(a)-.32)/.68,r*sin(a)/.68);
}

function archBand(inner,outer,parity) {
  const count=24;
  if(parity===null) {
    const points=[];
    for(let i=0;i<=count;i++) points.push(lancetPoint(i/12-1,inner));
    for(let i=count;i>=0;i--) points.push(lancetPoint(i/12-1,outer));
    return new THREE.ExtrudeGeometry(new THREE.Shape(points),{depth:1,bevelEnabled:false});
  }
  const paths=[];
  for(let i=0;i<count;i++) {
    if(i%2!==parity) continue;
    const a=2*i/count-1,b=2*(i+1)/count-1;
    const block=new THREE.Shape([lancetPoint(a,inner),lancetPoint(b,inner),
      lancetPoint(b,outer),lancetPoint(a,outer)]);
    paths.push(block);
  }
  return new THREE.ExtrudeGeometry(paths,{depth:1,bevelEnabled:false});
}

function band(kit,mat,x,spring,z,r,depth,inner,outer,parity=null) {
  kit.add('arch course '+[inner,outer,parity],()=>archBand(inner,outer,parity),
    mat,x,spring,z,r,r,depth);
}

function spandrel(kit,mat,x,spring,z,r,depth) {
  kit.add('cut spandrel',()=>{
    const points=[new THREE.Vector2(-1,1.45),new THREE.Vector2(1,1.45)];
    for(let i=0;i<=24;i++) points.push(lancetPoint(1-i/12));
    return new THREE.ExtrudeGeometry(new THREE.Shape(points),{depth:1,bevelEnabled:false});
  },mat,x,spring,z,r,r,depth);
}

function medallion(kit,m,x,y,z,r) {
  kit.add('gilt roundel',()=>new THREE.CircleGeometry(1,32),m.relief,x,y,z,r,r,1);
  kit.add('rolled rim',()=>new THREE.TorusGeometry(1,.079,6,32),m.gold,x,y,z,r,r,r);
}

function lantern(kit,m,x,y,z) {
  kit.box(m.bronze,x,y+1.13,z-.39,.12,.13,1.05);
  kit.drum(m.brass,x,z,y+.68,y+1.15,.075,.075,6);
  kit.drum(m.brass,x,z,y+.58,y+.93,.43,.07,6);
  kit.drum(m.warm,x,z,y-.64,y+.58,.32,.36,6);
  kit.drum(m.brass,x,z,y-.93,y-.64,.058,.42,6);
  for(let i=0;i<6;i++) {
    const a=TAU*i/6+PI/6;
    kit.box(m.bronze,x+.347*sin(a),y,z+.347*cos(a),.047,1.28,.047,a);
  }
  kit.ball(m.gold,x,y-1,z,.091);
  kit.panel(m.glow,x,y,z+.41,2.2,3.3);
}

// A tapered six-sided street lantern: amber panes held by thin ribs under a
// stepped cap. The base sits at y and s scales the whole cage.
function hexLantern(kit,m,x,y,z,s=1) {
  const low=.235*s,high=.385*s,h=1.02*s;
  kit.drum(m.cage,x,z,y-.17*s,y-.05*s,.07*s,.21*s,6);
  kit.drum(m.cage,x,z,y-.05*s,y,.28*s,.28*s,6);
  kit.drum(m.amber,x,z,y,y+h,low,high,6);
  for(let i=0;i<6;i++) {
    const a=PI/6+i*TAU/6,u=sin(a),v=cos(a);
    kit.rod(m.cage,new THREE.Vector3(x+low*1.04*u,y-.01,z+low*1.04*v),new THREE.Vector3(x+high*1.03*u,y+h+.01,z+high*1.03*v),.036*s);
  }
  kit.drum(m.cage,x,z,y+h,y+h+.06*s,.47*s,.47*s,6);
  kit.drum(m.cage,x,z,y+h+.06*s,y+h+.27*s,.43*s,.15*s,6);
  kit.drum(m.cage,x,z,y+h+.27*s,y+h+.36*s,.17*s,.12*s,6);
  kit.drum(m.gold,x,z,y+h+.36*s,y+h+.54*s,.045*s,.012*s,6);
}

function flutedColumn(kit,m,x,z,h,r) {
  kit.add('fluted porphyry',()=>{
    const g=new THREE.CylinderGeometry(.94,1,1,80,1,true);
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++) {
      const f=[1,.962,.915,.962][(i%81)%4];
      p.setXYZ(i,p.getX(i)*f,p.getY(i),p.getZ(i)*f);
    }
    g.computeVertexNormals();
    return g;
  },m.coffee,x,h/2,z,r,h-1.1,r);
  for(const [a,b,size,mat] of [[0,.48,1.26,m.basalt],[.48,.76,1.13,m.brass],
    [.76,.96,1.04,m.coffee],[h-1.32,h-1.17,1.05,m.brass],
    [h-1.1,h-.85,1.09,m.gold],[h-.89,h-.16,1.23,m.brass],[h-.16,h,1.43,m.gold]]) {
    kit.drum(mat,x,z,a,b,r*size,r*size,16);
  }
  for(let i=0;i<12;i++) {
    const a=i*TAU/12;
    kit.box(m.gold,x+1.19*r*sin(a),h-.54,z+1.19*r*cos(a),r*.31,.67,r*.23,a,0,.26);
  }
  kit.box(m.sand,x,h+.16,z,3*r,.34,3*r);
}

// Cut the doorway out of the full thickness of the wall. The front and
// rear archivolts are separated by a darker vaulted passage.
function gateway(kit,m,x,r,spring,front,back,halfWidth,top) {
  const outer=1.16*r, crown=spring+outer*1.45;
  const depth=front-back;
  spandrel(kit,m.basalt,x,spring,back,outer,depth);
  kit.box(m.basalt,x,(crown+top)/2,front-depth/2,outer*2,top-crown,depth);
  for(const sign of [-1,1]) {
    kit.box(m.basalt,x+sign*(halfWidth+outer)/2,top/2,front-depth/2,halfWidth-outer,top,depth);
    kit.box(m.shadow,x+sign*(outer+r)/2,spring/2,front-depth/2,outer-r,spring,depth);
    for(let j=0;j<4;j++) {
      const h=spring/4;
      kit.box(m.coffee,x+sign*(r-.02),h*(j+.5),front-depth/2,.082,h-.09,depth-.19);
      kit.box(m.reveal,x+sign*(r-.09),h*(j+.5),front-depth/2,.078,h-.49,depth*.52);
    }
    kit.box(m.ashlar,x+sign*r*1.146,spring/2,front+.05,.035*r,spring,.28);
    kit.box(m.reveal,x+sign*r*1.064,spring/2,front+.035,.125*r,spring,.13);
    const col=r*.09;
    for(const z of [front-.42,back+1.1]) {
      const cx=x+sign*(r+col*.17);
      flutedColumn(kit,m,cx,z,spring-.32,col);
      kit.box(m.ochre,cx,spring+.43,z,col*3.4,.9,col*3.4);
      medallion(kit,m,cx,spring+.44,z+col*1.71,min(col,.36));
    }
  }
  band(kit,m.shadow,x,spring,back,r,depth-.13,1,1.16);
  for(const [z,d] of [[front-2.3,2.53],[back+.06,1.12]]) {
    band(kit,m.ashlar,x,spring,z,r,d,.978,1.103,0);
    band(kit,m.coffee,x,spring,z,r,d,.978,1.103,1);
  }
  for(let j=1;j<=3;j++) {
    band(kit,m.coffee,x,spring,back+1.1+(depth-3.44)*j/4,r,.15,.986,1.016);
  }
  band(kit,m.light,x,spring,front-.12,r,.53,1.126,1.16);
  kit.box(m.brass,x,spring+1.60*r,front+.35,r*.135,r*.211,.67,0,PI/4);
}

// Glazed bays are behind the stone jambs. A separate shaped fanlight
// closes each head, allowing the arcade to be seen in oblique views.
function arcade(kit,m,x,bottom,z,width,h,trim=m.sand) {
  const r=width*.366, spring=bottom+h-1.71*r;
  const shaftHeight=spring-bottom;
  kit.panel(m.teal,x,bottom+shaftHeight/2,z,2*r,shaftHeight);
  kit.add('fanlight',()=>{
    const points=Array.from({length:25},(_,i)=>lancetPoint(i/12-1));
    return new THREE.ShapeGeometry(new THREE.Shape(points));
  },m.teal,x,spring,z,r,r,1);
  spandrel(kit,trim,x,spring,z-.06,r,.84);
  band(kit,m.ochre,x,spring,z+.76,r,.21,1,1.12);
  for(const s of [-1,1]) {
    kit.box(trim,x+s*(width/2+r)/2,bottom+h/2,z+.38,width/2-r,h,.85);
    kit.box(m.light,x+s*r,bottom+shaftHeight/2,z+.83,.23,shaftHeight,.34);
    kit.box(m.ochre,x+s*r,spring,z+.85,.52,.46,.54);
    kit.box(m.mullion,x+s*r*.34,bottom+(shaftHeight+r)/2,z+.1,.078,shaftHeight+r,.12);
  }
  kit.box(trim,x,bottom+h-.13*r,z+.38,2*r,.26*r,.84);
  for(const t of [.28,.68,1]) kit.box(m.mullion,x,bottom+shaftHeight*t,z+.1,2*r,.095,.14);
  kit.box(m.light,x,bottom,z+.49,width,.25,1.2);
}

// Placed in the current kit frame, so the splayed hotel wings follow too.
function uplight(kit,x,z,size=1) {
  const m=uplightFinishes();
  kit.add('uplight bezel',uplightBezel,m.bezel,x,0,z,size,1,size);
  kit.add('uplight lens',uplightLens,m.lens,x,0,z,size,1,size);
  kit.add('uplight wash',uplightWash,m.wash,x,.03,z+WASH_OFFSET*size,size,5.6,1);
}

const DOOR_CENTERS=[-5.24,0,5.24];
const DOOR_Z=94.89;

// All three revolving doors share a single pair of draw calls. Rotate
// each assembly around its spindle, leaving the curved screens fixed.
function revolvingDoors(root,m) {
  const kit=new Kit('Abraj • revolving bronze doors');
  for(let i=0;i<4;i++) {
    const a=i*PI/2;
    kit.box(m.brass,2.32*sin(a),2.43,2.32*cos(a),.11,4.5,.11,a);
    kit.panel(m.lobbyGlass,1.17*sin(a),2.43,1.17*cos(a),2.32,4.4,a+PI/2);
    kit.box(m.brass,1.17*sin(a),1.58,1.17*cos(a),.087,.103,2.32,a);
  }
  const rotation=new THREE.Matrix4(), transform=new THREE.Matrix4();
  const doors=kit.emit(root,DOOR_CENTERS.length,true);
  const sets=[...kit.groups.values()];
  for(const mesh of doors.children) {
    mesh.layers.set(3);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  function update(time) {
    for(let j=0;j<doors.children.length;j++) {
      const mesh=doors.children[j], matrices=sets[j].matrices;
      let index=0;
      for(let i=0;i<DOOR_CENTERS.length;i++) {
        const x=DOOR_CENTERS[i];
        rotation.makeRotationY(time*.33+x).setPosition(x,0,DOOR_Z);
        for(let k=0;k<matrices.length;k++)
          mesh.setMatrixAt(index++,transform.multiplyMatrices(rotation,matrices[k]));
      }
      finishInstances(mesh);
    }
  }
  update(0);
  return update;
}

function lobby(kit,m) {
  const glass=93.9;
  kit.box(m.shadow,0,15,86.1,19,32,1);
  for(const h of [5.8,11.1,16.4,21.7,27]) {
    kit.box(m.coffee,0,h,89.9,18,.64,6.4);
    kit.box(m.transom,0,h,glass+.02,17,1.05,.12);
    for(let i=-3;i<=3;i++) {
      kit.box(m.warm,i*2.32,h-.65,91.1,1.48,.29,.52);
      kit.panel(m.glow,i*2.32,h-.65,91.49,3.22,2.28);
      kit.box(m.reveal,i*2.32,h-2.99,87,.46,4.76,.6);
      kit.box(m.warm,i*2.32,h-2.25,87.36,.14,2.04,.15);
    }
  }
  kit.panel(m.lobbyGlass,0,18.1,glass,17.3,26);
  for(let i=-4;i<=4;i++) kit.box(m.bronze,i*2.08,18.1,glass+.18,.14,26,.25);
  for(let i=0;i<10;i++) kit.box(m.mullion,0,6.1+i*2.64,glass+.23,17,.095,.15);
  for(let i=-2;i<=2;i++) {
    const x=i*2.08;
    band(kit,m.brass,x,19.3,glass+.32,1.04,.12,.94,1.06);
    for(const side of [-1,1]) kit.box(m.brass,x+side*1.04,15.25,glass+.37,.101,8.1,.115);
  }
  for(let i=-1;i<=1;i++) band(kit,m.brass,i*2.08,19.3,glass+.34,3.12,.12,.975,1.015);
  // Three cylindrical bronze vestibules with radial glazed revolving leaves.
  for(const x of DOOR_CENTERS) {
    const z=DOOR_Z;
    for(const h of [.05,4.62]) kit.drum(m.bronze,x,z,h,h+.19,2.49,2.49,32);
    kit.drum(m.brass,x,z,4.81,4.98,2.53,2.53,32);
    kit.drum(m.brass,x,z,.18,4.76,.126,.126);
    for(const a of [0,PI]) {
      kit.add('curved door screen',()=>new THREE.CylinderGeometry(1,1,1,14,1,true,.76,PI-1.52),
        m.lobbyGlass,x,2.42,z,2.39,4.51,2.39,a);
    }
  }
  kit.box(m.bronze,0,5.41,95.6,16.34,.77,4.91);
  kit.box(m.brass,0,5.05,95.65,16.4,.096,4.96);
  for(const x of DOOR_CENTERS) {
    kit.drum(m.bronze,x,99.1,7.55,27-abs(x),.044,.044,6);
    lantern(kit,m,x,6.54,99.1);
  }
}

function portal(kit,m) {
  kit.origin();
  gateway(kit,m,0,8.4,18.5,104,94,11.8,34);
  lobby(kit,m);
  for(const side of [-1,1]) {
    const x=side*18.4;
    gateway(kit,m,x,3.55,12.7,102,96,6.6,20);
    kit.panel(m.transom,x,10,95.95,9,20);
    for(let j=-1;j<=1;j++) kit.box(m.mullion,x+j*1.88,8,96.12,.12,16,.18);
    for(let j=1;j<6;j++) kit.box(m.bronze,x,j*2.73,96.12,7.2,.18,.27);
    kit.box(m.basalt,x,27,98,13.2,14,6);
    kit.panel(m.teal,x,27,101.06,8.6,12.3);
    for(const s of [-1,1]) {
      kit.box(m.ashlar,x+s*4.64,27,101.56,.86,13.6,1.34);
      kit.box(m.brass,x+s*4.07,27,101.57,.135,12.55,.34);
      kit.box(m.mullion,x+s*1.41,27,101.23,.098,12.55,.24);
    }
    for(let i=-1;i<=1;i++) kit.box(m.mullion,x,27+i*3.15,101.24,8.36,.12,.25);
    for(const h of [20.38,33.4]) kit.box(m.ashlar,x,h,101.66,13.2,1.23,1.6);
    kit.box(m.ashlar,side*11.2,23.42,104.17,.4,19.17,.46);
    for(const dx of [12.1,24.45]) {
      kit.box(m.ashlar,side*dx,10.05,102.23,.84,20.1,1.14);
      kit.box(m.ochre,side*dx,10.02,102.86,.31,19.96,.16);
      kit.box(m.sand,side*dx,19.22,102.37,1.32,1.03,1.54);
    }
    kit.box(m.ashlar,side*10.31,14.11,104.18,2.19,.41,.48);
    medallion(kit,m,side*8.31,31.19,104.24,1.01);
    medallion(kit,m,side*10.06,13.04,104.28,.79);
    for(const u of [10.6,23.2]) lantern(kit,m,side*u,8.21,u<12?105.06:103.05);
  }
  kit.box(m.light,0,32.98,104.19,22.75,.32,.42);
  for(const x of [-9.3,-4.66,0,4.66,9.3]) {
    kit.box(m.ashlar,x,34.39,103.84,4.57,.42,1.14);
    kit.box(m.reveal,x,34.11,103.8,4.45,.17,1.21);
  }
  kit.box(m.basalt,0,54.7,97.71,50,41.4,6.58);
  for(const x of [-23.96,-12.1,12.1,23.96]) {
    kit.box(m.basalt,x,54.71,101.63,2.14,41.43,1.36);
    kit.box(m.ochre,x,54.71,102.36,.21,41.43,.17);
  }
  for(const x of [-20.44,-15.81,15.81,20.44]) {
    kit.panel(m.teal,x,49.44,101.1,3.64,29.2);
    for(let j=0;j<=9;j++) kit.box(m.mullion,x,35.5+j*3.03,101.24,3.61,.119,.18);
    kit.box(m.mullion,x,49.44,101.26,.114,28.91,.18);
    medallion(kit,m,x,65.21,101.29,.85);
  }
  for(let i=-2;i<=2;i++) {
    const x=i*4.37;
    kit.panel(m.transom,x,39.47,101.14,3.24,9.64);
    for(let j=0;j<3;j++) kit.box(m.ochre,x,37.68+j*3.31,101.36,3.28,.29,.62);
    kit.box(m.mullion,x,39.47,101.34,.12,9.64,.16);
    arcade(kit,m,x,44.26,101.19,4.37,3.05,m.basalt);
    arcade(kit,m,x,50.85,101.13,4.37,13.18,m.basalt);
  }
  for(let i=-4;i<=4;i++) arcade(kit,m,i*5.53,67,101.13,5.53,7.72,m.basalt);
  for(let i=-2;i<=2;i++) {
    const x=i*4.37;
    kit.box(m.brass,x,66.9,102.89,4.32,.21,1.73);
    for(const side of [-1,1]) {
      const u=x+side*1.59;
      kit.drum(m.ashlar,u,102.24,51.06,60.95,.177,.162,8);
      kit.drum(m.brass,u,102.24,60.64,61.08,.22,.275,8);
    }
  }
  for(let j=-22;j<=22;j++) kit.box(m.brass,j*.495,67.6,103.55,.062,1.26,.06);
  kit.box(m.brass,0,68.23,103.55,22.05,.12,.11);
  for(const side of [-1,1]) {
    for(const x of [12.1,23.96]) {
      kit.box(m.ashlar,side*x,34.16,102.55,2.52,1.48,1.17);
      kit.box(m.ashlar,side*x,64.97,102.55,2.42,1.42,1.15);
      medallion(kit,m,side*x,65.01,103.17,.49);
    }
  }
  for(const y of [34.25,64.2,66.86,75.39]) kit.box(m.basalt,0,y,101.71,50.48,.55,2.6);
  kit.box(m.brass,0,48.79,102.36,23.12,3.69,1.3);
  kit.panel(m.plaque,0,48.79,103.03,22.72,3.32);
}

function podium(kit,m,uplights) {
  kit.origin();
  kit.box(m.ochre,0,35,-31,299,84,149);
  kit.box(m.sand,0,35,61.8,108,82,47.6);
  // The cut-out through the central block leaves room for the lobby.
  for(const sign of [-1,1]) kit.box(m.sand,sign*39.5,35,90,29,82,11);
  kit.box(m.basalt,0,54.6,90,50,41.4,9);
  kit.box(m.ashlar,0,75.78,94,50.4,1.08,18.1);
  kit.box(m.teal,0,36,-31,299.5,59,149.6);
  for(const side of [-1,1]) {
    for(let i=-7;i<=7;i++) kit.box(m.sand,side*150,36,-31+i*10,2,62,2.46);
    for(let i=-14;i<=14;i++) kit.box(m.sand,i*10,36,side*74.9-31,2.46,62,2);
  }
  for(const y of [6,22,51,66,75]) kit.box(m.light,0,y,-31,303,1.53,153);
  function frontage(center,width,count) {
    const pitch=width/count;
    uplights.basis.copy(kit.basis);
    for(let i=0;i<=count;i++) uplight(uplights,center+(i/count-.5)*(width-1.2),2.5,1.35);
    kit.box(m.ochre,center,37,-1.13,width,78,1.68);
    for(let i=0;i<count;i++) {
      const x=center-width/2+(i+.5)*pitch;
      arcade(kit,m,x,.54,0,pitch,18.56,m.basalt);
      kit.box(m.ashlar,x,34.88,-.14,pitch,28.77,.36);
      kit.box(m.sand,x,34.88,.23,.54,28.78,.92);
      for(const side of [-1,1]) {
        const u=x+side*pitch*.241;
        kit.box(m.ashlar,x+side*pitch*.451,34.88,.48,pitch*.099,29,1.48);
        for(let j=0;j<7;j++) {
          const y=22.48+j*4.06;
          kit.panel(j%3===1?m.transom:m.teal,u,y,.11,pitch*.345,3.81);
          kit.box(m.mullion,u,y,.155,.073,3.74,.132);
          kit.box(m.mullion,u,y+.77,.17,pitch*.344,.076,.1);
          kit.box(m.ochre,u,y-1.79,.36,pitch*.396,.62,.74);
          kit.box(m.light,u,y-1.47,.43,pitch*.399,.13,.87);
        }
        arcade(kit,m,u,50.44,0,pitch*.482,12.71);
        arcade(kit,m,u,64.78,0,pitch*.482,8.17);
      }
      for(const s of [-1,1]) {
        kit.box(m.light,x+s*pitch*.459,56.61,.91,.49,12.75,1.32);
        kit.box(m.ochre,x+s*pitch*.459,62.37,1.21,.92,1.09,1.33);
      }
      lantern(kit,m,x+pitch*.45,7.46,1.81);
    }
    for(const y of [19.46,20.34,49.72,63.73,73.46,75.59]) {
      kit.box(m.ashlar,center,y,.48,width+.09,.81,2.5);
      kit.box(m.reveal,center,y-.5,.42,width+.16,.19,2.37);
      kit.box(m.light,center,y+.37,.61,width+.24,.17,2.63);
    }
    kit.box(m.sand,center,74.56,0,width,1.58,2);
  }
  kit.origin(0,0,PODIUM_FRONT);
  for(const sign of [-1,1]) frontage(sign*39.5,29,3);
  for(const sign of [-1,1]) {
    kit.origin(sign*101,0,111.48,-sign*.32);
    kit.box(m.sand,0,35,-57.69,100,82,114.9);
    frontage(0,100,10);
    for(const side of [-1,1]) {
      kit.box(m.teal,side*50,41,-56.5,.43,57,102);
      for(let j=0;j<10;j++) kit.box(m.sand,side*50,42,-5.8-11*j,1.08,59,1.8);
      for(let j=0;j<14;j++) kit.box(m.ochre,side*50,14+j*4,-56.5,1.14,.68,102);
    }
  }
  kit.origin();
}

// One instanced strip per storey. Full-height glass behind the mullions
// avoids thousands of individually drawn window panes.
function towerFloors(kit,m,w,d,low,high,bays,royal=false) {
  const height=high-low;
  const count=Math.round(height/4.12), pitch=height/count;
  const tower=kit.basis.clone();
  kit.box(m.transom,0,low+height/2,0,w-.92,height,d-.92);
  for(let face=0;face<4;face++) {
    kit.basis.copy(tower).multiply(new THREE.Matrix4().makeRotationY(face*PI/2));
    const span=face%2?d:w, z=(face%2?w:d)/2;
    const step=span/bays;
    for(let j=0;j<bays;j++) {
      const x=(j+.5)*step-span/2;
      const inset=j%3===1?.35:0;
      const mat=(j+face)%4===0?m.transom:m.teal;
      kit.box(mat,x,low+height/2,z-.2-inset*.45,step,height,.31);
      for(let k=-1;k<=1;k++) {
        kit.box(m.mullion,x+step*k*.217,low+height/2,z+.04,.106,height,.24);
      }
      if(royal || j===0 || j===bays-1) {
        const levels=royal?[.19,.47,.76]:[.33,.69];
        for(const t of levels) {
          const y=low+Math.round(t*count)*pitch;
          if(royal && j%2===0) continue;
          for(let tier=0;tier<3;tier++) {
            const level=y+tier*pitch;
            const reach=1.96-tier*.29;
            kit.box(m.sand,x,level,z+reach/2,step-.27,.46,reach+.32);
            kit.box(m.bronze,x,level-.28,z+reach,step-.3,.14,.37);
            kit.box(m.teal,x,level+.73,z+reach,step-.49,1.06,.13);
            kit.box(m.light,x,level+1.29,z+reach,step-.41,.13,.21);
            for(const s of [-1,1])
              kit.box(m.ochre,x+s*(step/2-.51),level-.67,z+.69,.48,1.66,1.01,0,0,.47);
          }
        }
      }
    }
    for(let j=0;j<=bays;j++) {
      const x=j*step-span/2, edge=j===0||j===bays;
      const width=edge?2.84:(j%3===0?1.95:1.18);
      kit.box(m.ashlar,x,low+height/2,z+.29,width,height,edge?3.49:2.42);
      kit.box(m.light,x,low+height/2,z+(edge?2.1:1.57),width*.61,height,.21);
      if(royal) kit.box(m.ochre,x,low+height/2,z+(edge?2.23:1.71),width*.24,height,.18);
    }
    for(let j=0;j<count;j++) {
      const y=low+(j+.09)*pitch;
      kit.box(j%5===0?m.ashlar:m.ochre,0,y,z+.11,span,royal?.47:.75,.84);
      kit.box(m.mullion,0,y+pitch*.63,z+.05,span,.097,.26);
    }
    if(!royal) {
      for(let j=0;j<bays;j++) arcade(kit,m,(j+.5)*step-span/2,high-12,z+.34,step,10.8);
    }
  }
  kit.basis.copy(tower);
  const ledges=royal?[0,.395,.8,1]:[0,.27,.61,.89,1];
  for(const t of ledges) {
    const y=low+Math.round(t*count)*pitch;
    kit.box(m.ochre,0,y-.96,0,w+3.98,1.88,d+3.98);
    kit.box(m.light,0,y+.14,0,w+4.47,.4,d+4.47);
    kit.box(m.bronze,0,y-2.04,0,w+3.93,.29,d+3.93);
  }
}

function shaft(kit,m,w,d,low,high,bays,stone) {
  const h=high-low;
  kit.panes(m.glass,0,low+h/2,0,w,h,d);
  for(const s of [-1,1]) {
    for(let i=0;i<=bays;i++) {
      const t=i/bays-.5;
      const edge=i===0||i===bays;
      const width=edge?2.69:1.32;
      kit.box(stone,w*t,low+h/2,s*d/2,width,h,2.19);
      kit.box(stone,s*w/2,low+h/2,d*t,2.19,h,width);
      if(!edge) {
        kit.box(m.light,w*t,low+h/2,s*(d/2+1.134),.35,h,.17);
        kit.box(m.light,s*(w/2+1.134),low+h/2,d*t,.17,h,.35);
      }
    }
  }
  for(const y of [low+1.31,low+.41*h,low+.77*h,high-1.65]) {
    kit.box(stone,0,y,0,w+3.2,2.5,d+3.2);
    kit.box(m.bronze,0,y-1.43,0,w+3.55,.36,d+3.55);
    kit.box(m.light,0,y+1.44,0,w+3.5,.43,d+3.5);
  }
}

function canopyRoof(kit,m,w,d,top) {
  kit.box(m.ochre,0,top-9.04,0,w+4.2,2.54,d+4.2);
  kit.box(m.light,0,top-7.62,0,w+5.37,.48,d+5.37);
  kit.box(m.blue,0,top-4.86,0,w+2.2,5.16,d+2.2);
  // The corners turn up above the eaves. A continuous lower rim ensures
  // the scalloped roofs also read from below at the plaza entrance.
  const canopy=()=>{
    const pos=[],indices=[];
    for(let i=0;i<16;i++) {
      const a=i*TAU/16;
      const r=.5/max(abs(sin(a)),abs(cos(a)));
      pos.push(sin(a)*r,i%4===2 ? .49 : 0,cos(a)*r);
    }
    pos.push(0,1,0);
    for(let i=0;i<16;i++) indices.push(i,(i+1)%16,16);
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  };
  const dx=(w+7)/4,dz=(d+7)/4;
  kit.box(m.pale,0,top-2.6,0,w+7,.52,d+7);
  for(let ix=0;ix<4;ix++) for(let iz=0;iz<4;iz++) {
    const x=(ix-1.5)*dx,z=(iz-1.5)*dz;
    kit.add('canopy peak',canopy,m.pale,x,top-2.5,z,dx,7.4,dz);
    kit.drum(m.gold,x,z,top+4.76,top+6.62,.146,.025,6);
  }
  const crest=()=>{
    const shape=new THREE.Shape();
    shape.moveTo(-.5,0);
    shape.lineTo(.5,0);
    shape.lineTo(.5,1);
    shape.quadraticCurveTo(0,-.04,-.5,1);
    shape.closePath();
    return new THREE.ExtrudeGeometry(shape,{depth:1,bevelEnabled:false,curveSegments:8});
  };
  for(let face=0;face<4;face++) {
    const a=face*PI/2,step=face%2 ? dz:dx,edge=(face%2?w:d)/2+3.5;
    for(let i=-2;i<=2;i++) {
      const x=i*step*cos(a)+edge*sin(a),z=edge*cos(a)-i*step*sin(a);
      kit.box(m.light,x,top-3.13,z,.56,10.37,.79,a,0,.25);
      kit.drum(m.gold,x+1.3*sin(a),z+1.3*cos(a),top+1.78,top+4.48,.19,.024,6);
      if(i===2) continue;
      const u=(i+.5)*step;
      for(const [mat,distance,scale] of [[m.light,edge,1],[m.blue,edge+.25,.88]]) {
        kit.add('swept eaves',crest,mat,u*cos(a)+distance*sin(a),top-7.44,
          distance*cos(a)-u*sin(a),step*scale,10.3*scale,.27,a,0,.177);
      }
    }
  }
}

function hotels(kit,m) {
  // Heights are visual estimates. The pairs fan out to either side of the
  // main shaft and remain distinct at both street and aerial viewpoints.
  for(const side of [-1,1]) {
    for(const [x,z,yaw,w,d,h] of [
      [91,66,-.32,46,58,250], [121,-15,0,49,54,218], [67,-70,.18,48,51,280]
    ]) {
      kit.origin(side*x,0,z,side*yaw);
      towerFloors(kit,m,w,d,75,h-8.6,6);
      canopyRoof(kit,m,w,d,h);
    }
  }
}

function crescent() {
  // The two horns meet the 601 m datum. Sweep a tapering circular section
  // around the lower arc, including a distinct inner and outer silhouette.
  const vertices=[],indices=[];
  const opening=2.48;
  for(let i=0;i<=64;i++) {
    const a=opening*(i/32-1);
    const thickness=2.64*(sin(i*PI/64)**.8);
    for(let j=0;j<=16;j++) {
      const b=j*TAU/16;
      const r=11.74+thickness*cos(b);
      vertices.push(r*sin(a),-r*cos(a),thickness*sin(b));
      if(i && j) {
        const k=i*17+j;
        indices.push(k-18,k-1,k,k-18,k,k-17);
      }
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.translate(0,-geometry.boundingBox.max.y,0);
  return geometry;
}

// A stepped limestone bracket with a concave carved underside. The
// section is extruded across the bay and repeated around all four faces.
function clockCorbel() {
  const outline=new THREE.Shape();
  outline.moveTo(0,0);
  outline.lineTo(1.2,0);
  outline.lineTo(1.2,2.5);
  outline.bezierCurveTo(1.2,7,2.7,10.2,4.2,10.2);
  outline.lineTo(4.2,11.9);
  outline.lineTo(4.96,11.9);
  outline.lineTo(4.96,13.6);
  outline.lineTo(0,13.6);
  outline.closePath();
  const bracket=new THREE.ExtrudeGeometry(outline,{depth:2.1,bevelThickness:.11,
    bevelSize:.09,bevelSegments:1,curveSegments:8});
  return bracket.translate(0,0,-1.05).rotateY(-PI/2);
}

function clockTower(kit,m) {
  kit.origin();
  towerFloors(kit,m,72,71,75,362,9,true);
  kit.box(m.granite,0,379,0,72.8,36,72.8);
  kit.box(m.bronze,0,402,0,80,14,80);
  kit.box(m.jewel,0,403.5,0,80.49,7.59,80.49);
  for(const h of [394,399.3,407.6,411]) kit.box(m.gold,0,h,0,81.35,1.16,81.35);
  kit.box(m.ochre,0,412.9,0,74.5,2.69,74.5);
  kit.box(m.granite,0,445,0,58.5,64,58.5);
  const crownPanel=()=>{
    const shape=new THREE.Shape();
    shape.moveTo(-.5,0);
    shape.lineTo(.5,0);
    shape.lineTo(.5,.36);
    shape.bezierCurveTo(.39,.57,.3,.99,0,1);
    shape.bezierCurveTo(-.3,.99,-.39,.57,-.5,.36);
    shape.closePath();
    const geo=new THREE.ExtrudeGeometry(shape,{depth:1,bevelEnabled:false,curveSegments:15});
    // ExtrudeGeometry's side UVs are not needed here. Use planar front UVs.
    const uv=geo.attributes.uv,position=geo.attributes.position;
    for(let i=0;i<uv.count;i++) uv.setXY(i,position.getX(i)+.5,position.getY(i));
    return geo;
  };
  for(let side=0;side<4;side++) {
    kit.origin(0,0,0,side*PI/2);
    for(let i=-4;i<=4;i++) {
      const x=i*7.93;
      arcade(kit,m,x,364,36.48,7.93,28.66,m.ochre);
      kit.box(m.warm,x,397.29,40.09,4.6,.4,.4);
      kit.box(m.brass,x,403.55,40.31,3.72,3.72,.25,0,PI/4);
      medallion(kit,m,x,403.55,40.54,1.87);
      if(i===4) continue;
      const pier=x+3.965;
      kit.add('carved clock brackets',clockCorbel,m.ashlar,pier,380.16,36.27);
      kit.box(m.brass,pier,382.18,37.69,.51,4.2,.45);
      kit.box(m.ochre,pier,393.6,38.44,3.46,1.26,5.94);
      medallion(kit,m,pier,391.45,40.67,.79);
    }
    for(let i=-16;i<=16;i++)
      kit.box(m.light,i*2.38,409.55,40.04,1.27,1.86,1.26);
    for(const sign of [-1,1]) {
      const x=sign*28.57;
      kit.box(m.brass,x,447,32.57,2.44,58,.28);
      kit.box(m.coffee,x,447,32.81,1.54,57,.27);
      for(let j=0;j<10;j++) kit.box(m.gold,x,420.4+5.9*j,33.02,1.29,1.29,.26,0,PI/4);
      medallion(kit,m,x,477,32.95,1.55);
    }
    kit.box(m.gold,0,CLOCK_CENTER,29.7,50.42,50.42,1.46);
    kit.box(m.ochre,0,CLOCK_CENTER,30.5,48.89,48.89,.81);
    for (const x of [-1,1]) {
      kit.box(m.gold,x*24.15,CLOCK_CENTER,31.21,.73,49.26,.53);
      kit.box(m.gold,0,CLOCK_CENTER+x*24.15,31.21,49.26,.73,.53);
      const a=x*20.42;
      kit.box(m.gold,a,CLOCK_CENTER+19.8,31.15,3.44,3.44,.39,0,PI/4);
      kit.box(m.gold,a,CLOCK_CENTER-19.8,31.15,3.44,3.44,.39,0,PI/4);
      for(const sign of [-1,1]) medallion(kit,m,a,CLOCK_CENTER+sign*19.8,31.46,1.55);
    }
    kit.add('clock surround',()=>new THREE.TorusGeometry(22.72,1,10,96),m.gold,0,CLOCK_CENTER,31.14);
    kit.add('clock dial',()=>new THREE.CircleGeometry(22.15,112),m.clock,0,CLOCK_CENTER,31.48);
    kit.ball(m.gold,0,CLOCK_CENTER,32.92,2.05);
    kit.add('Allah panel surround',crownPanel,m.gold,0,472,23,49,31,7.2);
    kit.add('Allah calligraphy',crownPanel,m.calligraphy,0,473,30.18,46.6,28.37,.78);
    kit.box(m.ochre,28.57,447,28.57,7.22,66,7.22);
    kit.box(m.bronze,28.57,448,32.29,4.63,61,.38);
    kit.box(m.gold,28.57,480,28.57,7.64,1.68,7.64);
    kit.drum(m.ochre,28.57,28.57,480.5,487.62,4.58,1.86,8);
    kit.drum(m.gold,28.57,28.57,487,494,.71,.055,8);
    kit.ball(m.gold,28.57,488.5,28.57,1.6);
  }
  kit.origin();
  kit.drum(m.ochre,0,0,474,491,29,23,16);
  kit.drum(m.blue,0,0,491,503,23.4,15.6,16);
  kit.drum(m.gold,0,0,502,505,16.12,16.12);
  kit.drum(m.sapphire,0,0,505,517,13,16.22,12);
  kit.drum(m.sapphire,0,0,517,531,16.22,10.73,12);
  kit.drum(m.gold,0,0,530,533,11.39,10.68);
  kit.drum(m.blue,0,0,532,570,6.7,4.13,12);
  for(let i=0;i<12;i++) {
    const a=i*PI/6;
    const v=(r,h,delta=0)=>new THREE.Vector3(r*sin(a+delta),h,r*cos(a+delta));
    for(const sign of [-1,1]) {
      kit.rod(m.gold,v(13.72,504),v(16.88,517,sign*PI/12),.75);
      kit.rod(m.gold,v(16.88,517,sign*PI/12),v(10.7,531),.76);
    }
    kit.rod(m.gold,v(13.72,504),v(16.91,517),.49);
    kit.rod(m.gold,v(16.91,517),v(10.7,531),.49);
    kit.ball(m.gold,16.92*sin(a),517,16.92*cos(a),.92);
    kit.box(m.jewel,16.38*sin(a),517,16.38*cos(a),3.74,3.74,.48,a,PI/4);
    kit.rod(m.gold,v(10,532),v(5.67,569),1.12);
    kit.rod(m.gold,v(6.71,571),v(3.06,579),1.59);
  }
  for(const [h,r] of [[534,10.6],[543,9.45],[563,6.91],[569,7.18],[572,6.6]]) {
    kit.drum(m.gold,0,0,h,h+1.69,r,r);
  }
  kit.drum(m.gold,0,0,572,579,3.74,2.71);
  kit.add('golden crescent',crescent,m.polishedGold,0,CLOCK_HEIGHT,0);
}

// The UTC+3 offset is independent of the visitor's system time zone.
// Only eight small transforms change. The 2048 px clock texture is shared.
function clockHands(root) {
  const dark=new THREE.MeshBasicMaterial({color:0x1b2926,toneMapped:false});
  const light=new THREE.MeshBasicMaterial({color:0xffdf83,toneMapped:false});
  const hands=[];
  for(const length of [12.62,19.14]) {
    const width=length<15?1.54:1.08;
    const shape=new THREE.Shape();
    shape.moveTo(-width*.58,-3.63);
    shape.lineTo(width*.58,-3.63);
    shape.lineTo(width,length*.7);
    shape.lineTo(0,length);
    shape.lineTo(-width,length*.7);
    shape.closePath();
    const outline=new THREE.ExtrudeGeometry(shape,{depth:.24,bevelEnabled:false});
    const core=new THREE.ShapeGeometry(shape);
    core.scale(.4,.91,1);
    for(let i=0;i<4;i++) {
      const a=i*PI/2,offset=length<15?31.97:32.41;
      const pointer=new THREE.Mesh(outline,dark);
      pointer.position.set(offset*sin(a),CLOCK_CENTER,offset*cos(a));
      pointer.rotation.order='YXZ';
      pointer.rotation.y=a;
      const luminous=new THREE.Mesh(core,light);
      luminous.position.z=.28;
      pointer.add(luminous);
      root.add(pointer);
      hands.push(pointer);
    }
  }
  let previous=-1;
  function update() {
    const now=floor(Date.now()/1000);
    if(now===previous) return;
    previous=now;
    const makkah=now+3*3600;
    for(let i=0;i<hands.length;i++) {
      const period=i<4 ? 43200 : 3600;
      hands[i].rotation.z=-TAU*(makkah%period)/period;
    }
  }
  update();
  return update;
}

// Mechanical crown for the towers behind the mosque: stepped setbacks, a
// raised parapet, a dark plant room with louvres and tanks, and a mast. The
// tallest masts carry an aviation light.
function towerCrown(kit,m,wall,w,d,top,steps,random,tint,light,lamps) {
  let y=top,a=w,b=d;
  for(let i=0;i<steps;i++) {
    a*=.80+.06*random();b*=.80+.06*random();
    const h=5.5+5*random();
    wall(a,b,y,h);
    kit.box(m.light,0,y+h+.35,0,a+.9,.9,b+.9,0,0,0,tint);
    y+=h+.6;
  }
  for(const s of [-1,1]) {
    kit.box(m.sand,s*a*.49,y+.75,0,.5,1.6,b*.98,0,0,0,tint);
    kit.box(m.sand,0,y+.75,s*b*.49,a*.98,1.6,.5,0,0,0,tint);
  }
  const pw=a*.46,pd=b*.50,ph=3.6+2.4*random(),px=(random()-.5)*a*.14;
  kit.box(m.dark,px,y+ph/2,0,pw,ph,pd);
  for(let i=0;i<3;i++) kit.box(m.bronze,px,y+ph*(.25+.24*i),0,pw+.24,.22,pd+.24);
  kit.box(m.granite,px,y+ph+.2,0,pw+.6,.4,pd+.6);
  kit.drum(m.pale,-a*.30,b*.24,y,y+2.5,1.25,1.25,16);
  kit.drum(m.pale,-a*.30,-b*.24,y,y+2.1,1.05,1.05,16);
  const mast=y+ph+7+6*random();
  kit.drum(m.dark,px,0,y+ph,mast,.22,.07,8);
  if(light) lamps.push(kit.basis.clone().multiply(new THREE.Matrix4().makeTranslation(px,mast+.5,0)));
}
function aviationLights(root,poses,offset) {
  const mesh=new THREE.InstancedMesh(new THREE.SphereGeometry(.95,10,8),
    new THREE.MeshBasicMaterial({color:0x7a1510,toneMapped:false,fog:false}),poses.length);
  mesh.name='City • aviation beacons '+offset;
  poses.forEach((pose,i)=>mesh.setMatrixAt(i,pose));
  finishInstances(mesh,true);
  root.add(mesh);
}

// Air between the mosque and the towers behind it. Fog starts beyond 300 m,
// so these blocks take a gentle extra veil from about 200 m. The mosque and
// the Abraj keep their full contrast in front.
function aerialVeil(root) {
  const variants=new Map();
  root.traverse(mesh=>{
    const source=mesh.material;
    if(!source?.isMeshStandardMaterial || source.fog===false) return;
    if(!variants.has(source)) {
      const m=source.clone(),compile=source.onBeforeCompile,program=source.customProgramCacheKey()+'-veil';
      m.customProgramCacheKey=()=>program;
      m.onBeforeCompile=(shader,renderer)=>{
        compile.call(source,shader,renderer);
        shader.uniforms.veilLevel=dials.veil;
        shader.fragmentShader='uniform float veilLevel;\n'+shader.fragmentShader.replace('#include <fog_fragment>',`
          #ifdef USE_FOG
            gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,veilLevel*(1.-exp(-max(0.,vFogDepth-190.)/330.)));
          #endif
          #include <fog_fragment>`);
      };
      variants.set(source,m);
    }
    mesh.material=variants.get(source);
  });
}

function jabalOmar(m,west,elevation,piazza) {
  const district=new THREE.Group();
  district.name='Jabal Omar';
  // Keep the entire hotel podium behind the westernmost bridge return,
  // preserving the original hotel setback wherever there is enough space.
  const normal=west.center.clone().normalize();
  const limit=max(...piazza.points.map(p=>p.dot(normal)));
  const axis=west.at(0,max(247,limit+82-west.center.length()));
  district.position.set(axis.x,elevation,axis.y);
  district.rotation.y=west.yaw+PI;
  const kit=new Kit('Jabal Omar • hotel courts');
  const random=generator(7719),lights=[];
  function terrace(w,d,h) {
    kit.box(m.granite,0,(h-6)/2,0,w,h+6,d);
    kit.panes(m.glass,0,h/2,0,w+.49,h-3,d+.49);
    for(const side of [-1,1]) for(let i=-4;i<=4;i++) {
      kit.box(m.sand,i*w/8,h/2,side*d/2,2.31,h,2.18);
      kit.box(m.sand,side*w/2,h/2,i*d/8,2.18,h,2.31);
    }
    for(const y of [1,h*.4,h*.73,h]) {
      kit.box(m.sand,0,y,0,w+3,1.9,d+3);
      kit.box(m.light,0,y+.94,0,w+3.54,.35,d+3.54);
    }
  }
  for(const sign of [-1,1]) {
    kit.origin(48*sign,0,0);
    terrace(90,90,40);
    shaft(kit,m,59,53,38,218,6,m.light);
    kit.box(m.granite,0,144,27.1,34.7,144,1.54);
    kit.panes(m.glass,0,144,28,31,141,.92);
    for(const side of [-1,1]) {
      kit.box(m.light,side*17.4,152,28.65,2.2,173,2.46);
      kit.box(m.gold,side*17.4,152,30,.48,173,.4);
    }
    kit.box(m.light,0,219,0,60.3,4,54);
    kit.box(m.bronze,0,223,0,53,4,46);
    kit.box(m.sand,0,231,0,49,15,44);
    for(let j=-2;j<=2;j++) arch(kit,m,j*9,225,22,8,11);
    kit.box(m.light,0,239,0,51,2,46);
    kit.box(m.dark,0,243,0,44,6.32,39);
    towerCrown(kit,m,(w,d,y,h)=>{kit.panes(m.glass,0,y+h/2,0,w,h,d);kit.box(m.sand,0,y+h/2,0,w-1.2,h-.2,d+.5);},44,39,246.2,1,random,null,true,lights);
    for(let j=0;j<4;j++) {
      const h=[151,179,128,99][j];
      kit.origin(sign*(139+j*62),0,-26-j*18,-sign*.23);
      terrace(69,79,42);
      shaft(kit,m,46,58,40,h,6,j%2?m.ochre:m.sand);
      kit.box(m.light,0,h,0,51,3.2,62);
      kit.box(m.ochre,0,h+6,0,37,9.4,45);
      towerCrown(kit,m,(w,d,y,hh)=>{
        kit.panes(m.glass,0,y+hh/2,0,w,hh,d);
        for(const s of [-1,1]) kit.box(j%2?m.ochre:m.sand,s*w*.42,y+hh/2,0,w*.15,hh,d+.7);
      },37,45,h+10.7,1+j%2,random,null,h>120,lights);
    }
  }
  kit.origin();
  kit.panes(m.glass,0,188,0,42,12,25);
  for(const y of [181,195])kit.box(m.light,0,y,0,43,2.2,26);
  kit.emit(district);
  aviationLights(district,lights,'Jabal Omar');
  aerialVeil(district);
  return district;
}

// Bake daylight shadows into a single decal, independent of the cached sun map.
function pavementShade(root,poles,sun) {
  const c=cos(root.rotation.y),s=sin(root.rotation.y);
  const dx=-(c*sun.x-s*sun.z)/sun.y,dz=-(s*sun.x+c*sun.z)/sun.y;
  const map=paint(1536,1024,ctx=>{
    ctx.scale(8,8);
    ctx.translate(96,-80);
    for(const [x,z,size] of poles) {
      if(size) continue; // low furniture has no long lamp-post shadow
      const shadow=ctx.createRadialGradient(x,z,.32,x,z,2.22);
      shadow.addColorStop(0,'#191414');
      shadow.addColorStop(1,'rgba(22,20,20,0)');
      ctx.fillStyle=shadow;
      ctx.fillRect(x-3,z-3,6,6);
      ctx.strokeStyle=ctx.fillStyle='#162439';
      ctx.lineWidth=.39;
      ctx.beginPath();
      ctx.moveTo(x,z);
      ctx.lineTo(x+dx*14,z+dz*14);
      ctx.stroke();
      for(let n=0;n<5;n++) {
        const a=n*TAU/5;
        ctx.beginPath();
        ctx.arc(x+dx*13.85+1.2*sin(a),z+dz*13.85+1.2*cos(a),.67,0,TAU);
        ctx.fill();
      }
    }
    for(let x=-94;x<94;x+=.25) {
      const front=abs(x)<8.4?94:abs(x)<12?104:abs(x)<25?102:97+max(0,abs(x)-53)*Math.tan(.32);
      const shade=ctx.createLinearGradient(0,front-1,0,front+8);
      shade.addColorStop(0,'#131313');
      shade.addColorStop(1,'rgba(25,23,24,0)');
      ctx.fillStyle=shade;
      ctx.fillRect(x,front-1,.25,9);
    }
  });
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(192,128),new THREE.MeshBasicMaterial({
    map,transparent:true,opacity:.44,depthWrite:false,polygonOffset:true,
    polygonOffsetFactor:-1,polygonOffsetUnits:-2
  }));
  mesh.name='Piazza contact shadows';
  mesh.rotation.x=-PI/2;
  mesh.position.set(0,.014,144);
  return mesh;
}

// Low granite planters, bollards and tactile strips frame the approach to
// King Abdulaziz Gate. The central 17 m stays clear.
function furnishPiazza(root,m,inlay,poles,gateLine) {
  const kit=new Kit('Piazza planters and bollards');
  const leaf=new THREE.MeshStandardMaterial({color:0x35603a,roughness:.94});
  const soil=new THREE.MeshStandardMaterial({color:0x3a2a1e,roughness:1});
  const random=generator(4417);
  for(const side of [-1,1]) {
    for(const x of [22.5,31.5,47]) {
      const z=gateLine-6.5;
      poles.push([x*side,z,1.62]);
      kit.origin(x*side,0,z);
      kit.drum(m.plaza,0,0,0,.14,1.52,1.52,8);
      kit.drum(m.pale,0,0,.14,.60,1.30,1.50,8);
      kit.drum(m.light,0,0,.60,.70,1.58,1.58,8);
      kit.drum(m.bronze,0,0,.50,.54,1.50,1.50,8);
      kit.drum(soil,0,0,.70,.715,1.34,1.34,8);
      for(let i=0;i<11;i++) {
        const a=i*2.4,r=.32*Math.sqrt(i),s=.36+.16*random();
        kit.add('foliage',()=>new THREE.IcosahedronGeometry(1,1),leaf,r*sin(a),.80+.16*random()-.12*r,r*cos(a),s,s*.78,s,a);
      }
    }
    for(let i=0;i<7;i++) {
      const z=gateLine-3-i*4.2;
      poles.push([11.2*side,z,.24]);
      kit.origin(11.2*side,0,z);
      kit.drum(m.granite,0,0,0,.05,.23,.23,12);
      kit.drum(m.pale,0,0,.05,.78,.165,.145,12);
      kit.drum(m.gold,0,0,.60,.64,.156,.156,12);
      kit.drum(m.bronze,0,0,.78,.82,.17,.17,12);
      kit.ball(m.gold,0,.83,0,.075);
    }
  }
  const studs=new THREE.MeshStandardMaterial({color:0xd9cdb4,roughness:.72,map:paint(128,128,ctx=>{
    ctx.fillStyle='#d8d2c6';ctx.fillRect(0,0,128,128);
    for(let i=0;i<4;i++) for(let j=0;j<4;j++) {
      const x=16+i*32,y=16+j*32;
      ctx.fillStyle='#8f8878';ctx.beginPath();ctx.arc(x+1.5,y+2,10,0,TAU);ctx.fill();
      ctx.fillStyle='#f8f4ea';ctx.beginPath();ctx.arc(x,y,9,0,TAU);ctx.fill();
    }
  },true)});
  for(let i=-19;i<=19;i++) for(const z of [gateLine-1.2,gateLine-31]) inlay.box(studs,i*.6,.006,z,.594,.014,.6);
  kit.emit(root);
}

function plaza(root,m,sun,gateRadius,exterior) {
  const inlay=new Kit('Dark marble paths and geometric inlays');
  const lights=new Kit('Multi-lamp piazza poles');
  const poles=[];
  // The level plaza begins at gate-relative distance 0. The banded stone
  // paving itself is laid by js/piazza.js on the shared walking plane.
  const start=ABRAJ_RADIUS-gateRadius-4;
  const open=openPavement(root,exterior);
  for(const side of [-1,1]) {
    for(const x of [15,40,57]) for(let i=0;i<3;i++) {
      const z=start-13-i*26;
      if(x===57 && !open(x*side,z,3)) continue;
      poles.push([x*side,z]);
      lights.origin(x*side,0,z);
      lights.drum(m.granite,0,0,0,.24,.72,.72,8);
      lights.drum(m.bronze,0,0,.24,2.24,.51,.26,12);
      lights.drum(m.dark,0,0,2.18,13.32,.221,.147,12);
      for(const y of [.74,1.84,11.85,13.27]) lights.drum(m.gold,0,0,y,y+.145,.32,.32);
      for(let j=0;j<5;j++) {
        const a=j*TAU/5;
        const dx=1.2*sin(a),dz=1.2*cos(a);
        lights.rod(m.bronze,new THREE.Vector3(0,11.95,0),new THREE.Vector3(dx,13.01,dz),.135);
        lights.drum(m.gold,dx,dz,12.97,13.24,.19,.33,8);
        hexLantern(lights,m,dx,13.41,dz);
      }
      hexLantern(lights,m,0,13.63,0,1.22);
    }
  }
  furnishPiazza(root,m,inlay,poles,start);
  const mist=buildForecourt({root,Kit,m,open,poles,gateLine:start,exterior});
  inlay.emit(root);
  lights.emit(root).add(pavementShade(root,poles,sun));
  return {poles,mist};
}

// Continuous seeded terrain shared by the ridge mesh and the building pads.
function landscape(abraj,omar,piazza) {
  const random=generator(9671);
  const grid=Float32Array.from({length:256*256},random);
  const ramp=t=>t*t*(3-2*t);
  const fade=(v,a,b)=>ramp(THREE.MathUtils.clamp((v-a)/(b-a),0,1));
  function noise(x,z) {
    const i=floor(x),j=floor(z),u=ramp(x-i),v=ramp(z-j);
    const a=i&255,b=(i+1)&255,c=(j&255)*256,d=((j+1)&255)*256;
    return (grid[a+c]*(1-u)+grid[b+c]*u)*(1-v)+(grid[a+d]*(1-u)+grid[b+d]*u)*v;
  }
  function reserve(group,w,d) {
    const c=cos(group.rotation.y),s=sin(group.rotation.y);
    return (x,z)=>{
      const dx=x-group.position.x,dz=z-group.position.z;
      return max(abs(c*dx-s*dz)-w,abs(s*dx+c*dz)-d);
    };
  }
  const abrajDistance=reserve(abraj,190,134);
  const omarDistance=reserve(omar,366,108);
  function height(x,z) {
    const r=hypot(x,z);
    // Allow an extra two mesh cells beyond the pavement to keep slope
    // interpolation below the walkable surface at every bridge terminal.
    const apron=r>850?1:fade(piazza.distance(x,z),48,164);
    const valley=apron*fade(r,486,923)*fade(abrajDistance(x,z),0,120)*fade(omarDistance(x,z),0,160);
    if(valley===0) return -2.65;
    const shift=160*(noise(x*.002,z*.003)-.5);
    let u=(x+shift)/344,v=(z-shift)/344;
    let ridge=0,amp=.5;
    for(let i=0;i<6;i++) {
      const signal=1-abs(2*noise(u,v)-1);
      ridge+=signal*signal*amp;
      const next=u*1.87+v*.83+2.9;
      v=v*1.87-u*.83+2.3;
      u=next;
      amp*=.46;
    }
    // Offset crests leave broken saddles between the concentric ridges.
    const a=Math.atan2(z,x);
    const t=r+97*sin(5*a)+61*sin(9*a)+shift;
    const layer=(center,width)=>Math.exp(-(((t-center)/width)**2));
    const envelope=44+143*layer(927,207)+258*layer(1530,269)+376*layer(2310,351);
    return -2.65+valley*envelope*(.29+ridge*.67+noise(x/530,z/530)*.35);
  }
  function vacant(x,z,clearance) {
    if(abrajDistance(x,z)<clearance || omarDistance(x,z)<clearance) return false;
    return piazza.distance(x,z)>clearance+21;
  }
  return {height,vacant,noise};
}

function mountainTexture() {
  const random=generator(305);
  return paint(1024,1024,(ctx,n)=>{
    const image=ctx.createImageData(n,n);
    for(let j=0,k=0;j<n;j++) for(let i=0;i<n;i++) {
      const u=TAU*i/n,v=TAU*j/n;
      const fold=sin(4*u+v)+sin(13*u-5*v)*.3+.092*sin(u*47+v*5);
      const seam=abs(sin(13*v+2*u+fold*3));
      const grit=48*(random()-.5)+12*sin(u*52+v*7+fold*12);
      const fissure=abs(sin(5*u-8*v+fold*2.7+sin(11*u+v)));
      const value=184+grit+21*seam+18*fissure-59/(1+seam*seam*194)-40/(1+fissure*110);
      image.data[k++]=value;
      image.data[k++]=value*.976;
      image.data[k++]=value*.94;
      image.data[k++]=255;
    }
    ctx.putImageData(image,0,0);
  },true);
}

function mountains(terrain,root) {
  const radial=128,spokes=576;
  const vertices=[],uv=[],colors=[],indices=[];
  const granite=new THREE.Color(0x614d47),ochre=new THREE.Color(0xc39872);
  const color=new THREE.Color();
  for(let j=0;j<=radial;j++) {
    const r=j===0?0:426+2430*(j-1)/(radial-1);
    for(let i=0;i<spokes;i++) {
      const a=i*TAU/spokes;
      const x=r*sin(a),z=r*cos(a),y=terrain.height(x,z);
      vertices.push(x,y,z);
      uv.push(x/93,(z+1.94*y)/93);
      const band=sin(y*.21+1.8*sin(z*.021)+x*.022);
      const rock=.34*terrain.noise(x*.006,z*.006)+.32*terrain.noise(x*.029,z*.029)+.14*band;
      color.copy(granite).lerp(ochre,.11+rock);
      if(y<0) color.setHex(0xb1a293);
      colors.push(color.r,color.g,color.b);
      if(j>0) {
        const p=j*spokes+i,q=j*spokes+(i+1)%spokes;
        indices.push(p-spokes,p,q,q,q-spokes,p-spokes);
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const rock=mountainTexture();
  const mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({
    vertexColors:true,map:rock,bumpMap:rock,bumpScale:.41,roughness:1
  }));
  // Mix broad erosion normals with the actual facet normals to bring
  // back angular fractures without splitting or duplicating the grid.
  mesh.material.onBeforeCompile=shader=>{
    const pass='#include <normal_fragment_begin>';
    shader.fragmentShader=shader.fragmentShader.replace(pass,pass+`
      vec3 rockFace=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));
      normal=normalize(mix(normal,rockFace,0.51));
    `);
  };
  mesh.name='Makkah valley and granite ridges';
  root.add(mesh);
}


// A plan-space street surface fills the gaps between the raised hotel pads.
// It is drawn once at startup, including cast shadows for the nearest blocks.
function streets(root,blocks,landmarks,sun,outline) {
  const span=1740;
  const map=paint(2048,2048,(ctx,n)=>{
    ctx.translate(n/2,n/2);
    ctx.scale(n/span,n/span);
    const ground=ctx.createRadialGradient(0,0,385,0,0,span/2);
    ground.addColorStop(0,'#a9a298');
    ground.addColorStop(.83,'#8e8982');
    ground.addColorStop(1,'rgba(121,116,110,0)');
    ctx.fillStyle=ground;
    ctx.fillRect(-span/2,-span/2,span,span);
    ctx.globalCompositeOperation='source-atop';
    for(const block of blocks) {
      const [x,z,yaw,w,d]=block;
      ctx.save();
      ctx.translate(x,z);
      ctx.rotate(-yaw);
      ctx.fillStyle='#747377';
      ctx.fillRect(-w/2-8,-d/2-8,w+16,d+16);
      ctx.fillStyle='#c3b6a7';
      ctx.fillRect(-w/2-3,-d/2-3,w+6,d+6);
      ctx.restore();
    }
    // Follow the actual edge of the exterior floor, even on the deeper
    // western extension, with continuous paving, curb and lane markings.
    ctx.beginPath();
    for(const [x,z] of outline) ctx.lineTo(x,z);
    ctx.closePath();
    ctx.lineJoin='round';
    for(const [width,colour] of [[40,'#c5bdae'],[35,'#736f6a'],[29,'#525157'],
        [20,'#dfd5c0'],[18,'#59595b'],[8,'#bdb8a9']]) {
      ctx.lineWidth=width;
      ctx.strokeStyle=colour;
      ctx.stroke();
    }
    const projectX=-sun.x/sun.y,projectZ=-sun.z/sun.y;
    for(const [x,z,yaw,w,d,h] of [...blocks,...landmarks]) {
      const c=cos(yaw),s=sin(yaw);
      ctx.fillStyle='rgba(39,34,38,.26)';
      ctx.beginPath();
      for(const [u,v] of [[1,1],[1,-1],[-1,-1],[-1,1]]) {
        const px=x+(u*w*c+v*d*s)/2,pz=z+(-u*w*s+v*d*c)/2;
        const tx=x+(v*w*c-u*d*s)/2,tz=z+(-v*w*s-u*d*c)/2;
        if((tx-px)*projectZ-(tz-pz)*projectX<0) continue;
        ctx.moveTo(px,pz);
        ctx.lineTo(tx,tz);
        ctx.lineTo(tx+projectX*h,tz+projectZ*h);
        ctx.lineTo(px+projectX*h,pz+projectZ*h);
        ctx.closePath();
      }
      ctx.fill();
    }
  });
  const surface=new THREE.Mesh(new THREE.PlaneGeometry(span,span),new THREE.MeshStandardMaterial({
    map,roughness:1,transparent:true,depthWrite:false
  }));
  surface.name='Valley streets';
  surface.rotation.x=-PI/2;
  surface.position.y=-2.53;
  root.add(surface);
}

function city(root,m,terrain,landmarks,sun,outline) {
  const blocks=[];
  const random=generator(35132);
  const stonePalette=[0xb59f95,0xe3d6ca,0xb4a89f,0xfff6ed,0x9caaad,0xd7b69e,0xb9a090];
  const palette=stonePalette.map(hex=>new THREE.Color(hex));
  const kit=new Kit('Terraced Makkah hotels and hillside blocks');
  // A second generator keeps every existing block exactly where it was.
  const detail=generator(58211),lights=[];
  // Three normalized window densities allow differently sized hotels to
  // share geometry and materials without distorting the apparent floor count.
  const shapes=['low-rise','mid-rise','high-rise'];
  function block(tier,width,depth,bottom,h,tint) {
    const rows=[6,13,31][tier],cols=[6,9,12][tier];
    kit.add(shapes[tier],()=>{
      const geo=new THREE.BoxGeometry();
      const uv=geo.attributes.uv;
      for(let i=0;i<uv.count;i++) {
        if(i>=8 && i<16) uv.setXY(i,0,0);
        else uv.setXY(i,uv.getX(i)*cols/8,uv.getY(i)*rows/8);
      }
      return geo;
    },m.urban,0,bottom+h/2,0,width,h,depth,0,0,0,tint);
  }
  let count=0;
  for(let ring=0, radius=282;radius<1730;ring++) {
    const near=radius<665;
    const pitch=near ? 52 : radius<1100 ? 38 : 46;
    const n=floor(TAU*radius/pitch);
    const offset=random();
    for(let i=0;i<n;i++) {
      const a=TAU*(i+offset)/n;
      const r=radius+(random()-.5)*pitch*.12;
      const x=r*sin(a),z=r*cos(a);
      if(!terrain.vacant(x,z,pitch*.59+2)) continue;
      const y=terrain.height(x,z);
      const settlement=terrain.noise(x/168,z/168);
      if(y>162 || (!near && random()<.16+.53*(y/160)+.18*settlement)) continue;
      const width=pitch*(.51+.29*random()),depth=pitch*(.48+.29*random());
      const yaw=a+(random()-.5)*.27;
      let lowest=y,highest=y;
      for(const sx of [-1,1]) for(const sz of [-1,1]) {
        const grade=terrain.height(x+(sx*width*cos(yaw)+sz*depth*sin(yaw))*.5,
          z+(-sx*width*sin(yaw)+sz*depth*cos(yaw))*.5);
        lowest=min(lowest,grade);
        highest=max(highest,grade);
      }
      if(highest-lowest>18) continue;
      kit.origin(x,0,z,yaw);
      const tint=palette[floor(random()*palette.length)];
      const pad=highest*.66+lowest*.34+1;
      const height=near ? 43+random()**1.75*133 : 12+random()**2*(radius<1030 ? 68:34);
      const tier=height>90?2:height>30?1:0;
      kit.box(m.granite,0,(pad+lowest-29)/2,0,width+1,pad-lowest+29,depth+1,0,0,0,tint);
      block(tier,width,depth,pad,height,tint);
      kit.box(m.sand,0,pad+height+.39,0,width+.8,1.04,depth+.8,0,0,0,tint);
      if(near || random()>.42) {
        kit.box(m.sand,0,pad+height+2.56,0,width*.56,4.13,depth*.62,0,0,0,tint);
      }
      if(near) {
        for(const side of [-1,1]) {
          kit.box(m.granite,width*.18*side,pad+height+4.95,0,width*.19,.76,depth*.5);
          kit.box(m.light,width*.18*side,pad+height+5.43,0,width*.15,.48,depth*.44);
        }
        const steps=height>95?2:height>58?1:0;
        if(height>50) towerCrown(kit,m,(w,d,y,h)=>{
          kit.add('crown block',()=>{
            const geo=new THREE.BoxGeometry(),uv=geo.attributes.uv;
            for(let k=0;k<uv.count;k++) if(k>=8 && k<16) uv.setXY(k,0,0);
              else uv.setXY(k,uv.getX(k)*7/8,uv.getY(k)*2/8);
            return geo;
          },m.urban,0,y+h/2,0,w,h,d,0,0,0,tint);
        },width,depth,pad+height+.9,steps,detail,tint,height>112,lights);
        blocks.push([x,z,yaw,width,depth,height]);
        for(const side of [-1,1]) {
          kit.box(m.sand,side*width*.445,pad+height/2,0,1.55,height,depth+1,0,0,0,tint);
        }
        kit.box(m.sand,0,pad+height*.18,0,width+1.66,2.35,depth+1.66,0,0,0,tint);
      }
      count++;
    }
    radius+=pitch;
  }
  kit.emit(root);
  aviationLights(root,lights,'towers');
  streets(root,blocks,landmarks,sun,outline);
  return count;
}

// Restrict the camera only at the new southern frontage and light standards.
// The existing gate, terrace and railing tests continue to run first.
function plazaCollision(abraj,poles) {
  const {x:originX,z:originZ}=abraj.position;
  const c=cos(abraj.rotation.y),s=sin(abraj.rotation.y);
  return (position,radius,flying)=>{
    const dx=position.x-originX,dz=position.z-originZ;
    const x=c*dx-s*dz;
    let z=s*dx+c*dz;
    if(z>213 || abs(x)>161) return;
    let localX=x;
    const y=position.y-abraj.position.y;
    if(!flying || y<77) {
      const u=abs(x);
      const insideArch=u<7.35 && y<17;
      if(insideArch && z<104.9) {
        // Keep the side walls solid when walking across the deep threshold.
        localX=THREE.MathUtils.clamp(x,-7.35+radius,7.35-radius);
      }
      const front=insideArch?97.55:u<12?104.9:u<=25?102.95:
        PODIUM_FRONT+max(0,u-53)*Math.tan(.32)+1.97;
      z=max(z,front+radius);
    }
    if(!flying || y<14.7) {
      for(const [px,pz,size=.72] of poles) {
        const offsetX=localX-px,offsetZ=z-pz;
        const distance=hypot(offsetX,offsetZ);
        if(distance>=radius+size) continue;
        const scale=(radius+size)/max(distance,.00001);
        localX=px+(distance<.00001?radius+size:offsetX*scale);
        z=pz+offsetZ*scale;
      }
    }
    position.x=originX+c*localX+s*z;
    position.z=originZ-s*localX+c*z;
  };
}

export function buildSkyline(scene,exterior,sun=new THREE.Vector3(-.73,.94,-.96)) {
  const m=finishes(scene);
  const south=exterior.gates.find(gate=>gate.name===AZIZ);
  const west=exterior.gates.find(gate=>gate.name==='Umrah');
  const center=south.at(0,ABRAJ_RADIUS-south.center.length());
  const abraj=new THREE.Group();
  abraj.name='Abraj Al Bait';
  abraj.position.set(center.x,exterior.elevation,center.y);
  abraj.rotation.y=south.yaw+PI;
  const kit=new Kit('Royal Clock Tower and six hotel wings');
  const towerMaterials=abrajFinishes(m);
  const uplights=new Kit('Abraj • '+UPLIGHTS);
  podium(kit,towerMaterials,uplights);
  // The podium is the leading range of each shared batch. Keep its boundary
  // for GLB selection without splitting the live tower's draw calls.
  for(const batch of kit.groups.values()) batch.podiumCount=batch.matrices.length;
  hotels(kit,towerMaterials);
  clockTower(kit,towerMaterials);
  const entrance=new Kit('Abraj • granite entrance');
  portal(entrance,towerMaterials);
  uplights.origin();
  for(const side of [-1,1]) {
    for(const x of [9.5,12.1]) uplight(uplights,side*x,105.35,1.5);
    for(const x of [14.4,22.4,24.45]) uplight(uplights,side*x,103.75,1.5);
  }
  uplights.emit(abraj,1,true).traverse(node=>node.layers.set(3));
  entrance.emit(abraj,1,true).traverse(node=>node.layers.set(3));
  kit.emit(abraj);
  const grade=abraj.position.y;
  groundStone(abraj,new Set(['Abraj • granite entrance • stone','Abraj • granite entrance • fluted porphyry',
    'Royal Clock Tower and six hotel wings • stone']),[grade],[grade+PODIUM_ROOF]);
  const hands=clockHands(abraj);
  const doors=revolvingDoors(abraj,towerMaterials);
  function update() {
    hands();
    doors(performance.now()*.001);
    mist();
  }
  const {poles,mist}=plaza(abraj,m,sun,south.center.length(),exterior);
  const omar=jabalOmar(m,west,exterior.elevation,exterior.piazza);
  const valley=new THREE.Group();
  valley.name='Makkah • surrounding city';
  const outline=exterior.piazza.points.map(p=>[p.x,p.y]);
  const terrain=landscape(abraj,omar,exterior.piazza);
  mountains(terrain,valley);
  const landmarks=[abraj,omar].map((group,i)=>[
    group.position.x,group.position.z,group.rotation.y,i?186:299,i?92:201,i?40:PODIUM_ROOF
  ]);
  const buildings=city(valley,m,terrain,landmarks,sun,outline);
  aerialVeil(valley);
  valley.traverse(node=>node.layers.set(2));
  scene.add(abraj,omar,valley);
  function towerView(name,camera,eyeHeight) {
    const point=(x,y,z)=>abraj.localToWorld(new THREE.Vector3(x,y,z));
    if(name==='portal') {
      camera.position.copy(point(0,eyeHeight,158));
      camera.lookAt(point(0,22,101));
    } else if(name==='tower') {
      camera.position.copy(point(165,230,638));
      camera.lookAt(point(0,286,0));
    } else if(name==='clock') {
      camera.position.copy(point(74,231,188));
      camera.lookAt(point(0,468,0));
    } else return;
    return {flying:name!=='portal'};
  }
  return {abraj,omar,valley,buildings,update,towerView,constrain:plazaCollision(abraj,poles)};
}
