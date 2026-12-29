import * as THREE from 'three';
import { groundStone } from './atmosphere.js';
import { configure, surface, metal, relief, walkedAvenue } from './textures.js';
import { finishInstances } from './instances.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { uplight, UPLIGHTS } from './fittings.js';
import { NAVE } from './nave.js';
import { buildExpansionHalls } from './halls.js';
import { buildGateDetails } from './gates.js';
import { PLAN } from './world.js';

const { PI, sin, cos, abs, hypot } = Math;
const TAU = PI * 2;
const V = THREE.Vector2;
const deckY = 20.6;
const gateBay = 10.8;
const towerX = 21.6;
const wallHeight = 20.1;
const unit = angle => new V(sin(angle), -cos(angle));
// Survey coordinates are in metres from the Kaaba. In the oblique model
// north runs to the right, east towards the viewer. Preserve the satellite
// bearing and the Stage 4 southern benchmark (74 px at 98 px per 200 m).
const north = unit(PLAN.north);
const east = unit(PLAN.north+PI/2);
const siteYaw = -Math.atan2(north.y,north.x);
const sitePoint = (u,v)=>new V(u*north.x+v*east.x,u*north.y+v*east.y);
const trace = points=>points.map(([u,v])=>sitePoint(u,v));
const aziz = 74*200/98;

function frame(center, yaw) {
  const xAxis = new V(cos(yaw), -sin(yaw));
  const zAxis = new V(sin(yaw), cos(yaw));
  function at(x, z) {
    return center.clone().addScaledVector(xAxis, x).addScaledVector(zAxis, z);
  }
  return {center, yaw, at};
}

function runFrame(a,b) {
  const delta=b.clone().sub(a);
  return {...frame(a.clone().lerp(b,.5),Math.atan2(delta.y,-delta.x)),width:delta.length()};
}

function sitePlan() {
  // Architectural estimates from the two references. The four long faces
  // describe the fan of the northern extension, not a radial roof pattern.
  const rim=trace([[163,-286],[266,-241],[344,-166],[387,-61],[387,103]]);
  const outline=[
    ...trace([[-190,-201],[-169,-222],[-38,-222],[-38,-161],[51,-161],
      [70,-139],[105,-139],[133,-109],[165,-109],[165,-146],[130,-177]]),
    ...rim,
    ...trace([[236,103],[236,72],[201,72],[201,48],[149,48],[149,78],
      [107,116],[74,116],[74,140],[280,140],[280,191],[232,191],[232,183],
      [32,183],[32,191],[-32,191],[-32,183],[-97,183],[-97,191],
      [-145,191],[-145,140],[-102,140],[-102,103],[-aziz,49],[-aziz,-49],
      [-190,-96]])
  ];
  const gates=[],towers=[],runs=[],bridges=[];
  const portals=[
    ['Al-Fath',387,0,132], ['Al-Salam',0,191,99],
    ['King Abdulaziz',-aziz,0,104], ['Umrah',0,-161,106],
    ['King Fahd',-104,-222,109]
  ];
  for(let i=0;i<outline.length;i++) {
    const a=outline[i],b=outline[(i+1)%outline.length];
    const f=runFrame(a,b);
    const tangent=b.clone().sub(a).normalize();
    const openings=[];
    for(const [index,[name,u,v,height]] of portals.entries()) {
      const p=sitePoint(u,v),d=p.clone().sub(a);
      const t=d.dot(tangent);
      if(abs(d.cross(tangent))>.001 || t<27 || t>f.width-27) continue;
      gates[index]={...frame(p,f.yaw),name,height,angle:Math.atan2(p.x,-p.y)};
      for(const sign of [-1,1]) {
        towers.push({...frame(gates[index].at(sign*towerX,-6),f.yaw),height});
      }
      openings.push([t-26.65,t+26.65]);
    }
    const k=rim.indexOf(a);
    if(k>=0 && k<4) {
      const t=k===3 ? 126 : f.width*.5;
      const bridge=frame(a.clone().addScaledVector(tangent,t),f.yaw);
      bridges.push({...bridge,length:[147,155,164,171][k],terminal:57});
      openings.push([t-9,t+9]);
    }
    let cursor=0;
    for(const [left,right] of openings.sort((p,q)=>p[0]-q[0])) {
      if(left>cursor+.1) runs.push([a.clone().addScaledVector(tangent,cursor),a.clone().addScaledVector(tangent,left)]);
      cursor=right;
    }
    if(cursor<f.width-.1) runs.push([a.clone().addScaledVector(tangent,cursor),b]);
  }

  // Paving returns between the bridges. The southern lip meets the splayed
  // hotel frontage on the far side of the King Abdulaziz forecourt.
  const plaza=trace([[-236,-254],[-112,-272],[-46,-268],[22,-233],[114,-233],
    [123,-315],[180,-339],[263,-509],[357,-469],[333,-387],[378,-367],
    [440,-420],[516,-350],[462,-284],[490,-239],[578,-242],[614,-142],
    [506,-105],[460,-50],[460,15],[651,15],[651,115],[446,115],
    [407,156],[338,156],[319,236],[211,249],[72,234],[-54,245],
    [-177,240],[-209,202],[-217,148],[-247,54],[-247,-54],[-217,-148]]);
  return {outline,gates,towers,runs,bridges,plaza,rim};
}

function texture(size, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d'), size);
  const map = new THREE.CanvasTexture(canvas);
  configure(map);
  return map;
}

function arabesque(kind) {
  return texture(1024,(ctx,n)=>{
    const screen=kind==='screen', jade=kind==='jade';
    if(!screen) {
      ctx.fillStyle=jade?'#06372f':'#d1c9b8';
      ctx.fillRect(0,0,n,n);
    }
    function star(r,inner) {
      ctx.beginPath();
      for(let k=0;k<16;k++) {
        const a=k*PI/8, rad=k%2 ? inner : r;
        ctx.lineTo(rad*cos(a),rad*sin(a));
      }
      ctx.closePath();
      ctx.stroke();
    }
    for(let i=0;i<=8;i++) for(let j=0;j<=8;j++) {
      ctx.save();
      ctx.translate(i*128,j*128);
      ctx.strokeStyle=screen?'#b18642':jade?'#31756a':'#9d9480';
      ctx.lineWidth=screen?9:5;
      star(88,39);
      ctx.strokeStyle=screen?'#f3d489':jade?'#88a78a':'#fffbed';
      ctx.lineWidth=screen?4:3;
      star(75,35);
      star(29,18);
      ctx.fillStyle=jade?'#edc573':screen?'#c79240':'#a79c89';
      ctx.beginPath();
      ctx.arc(0,0,9,0,TAU);
      ctx.fill();
      ctx.restore();
    }
  });
}

function medallion() {
  return texture(512,ctx=>{
    for(const [r,c] of [[254,'#634316'],[248,'#eec174'],[236,'#60400f'],[231,'#ffd583'],[220,'#072b25']]) {
      ctx.fillStyle=c;
      ctx.beginPath();
      ctx.arc(256,256,r,0,TAU);
      ctx.fill();
    }
    ctx.fillStyle='#ddba76';
    for(let i=0;i<64;i++) {
      ctx.beginPath();
      ctx.arc(256+208*cos(i*PI/32),256+208*sin(i*PI/32),3,0,TAU);
      ctx.fill();
    }
    const word='اللَّهُ';
    ctx.font='bold 320px "Noto Naskh Arabic","Traditional Arabic",serif';
    ctx.textAlign='center';
    ctx.direction='rtl';
    const metrics=ctx.measureText(word);
    ctx.translate(256,256);
    ctx.scale(274/metrics.width,302/(metrics.actualBoundingBoxAscent+metrics.actualBoundingBoxDescent));
    const y=(metrics.actualBoundingBoxAscent-metrics.actualBoundingBoxDescent)/2;
    ctx.lineWidth=5;
    ctx.strokeStyle='#704815';
    ctx.strokeText(word,0,y);
    ctx.fillStyle='#ffd87d';
    ctx.fillText(word,0,y);
  });
}

// A dim room behind the upper screens: warm at the sill, dark at the head and
// jambs, so the lattice reads against depth instead of a black sheet.
function screenedRoom() {
  return texture(256,(ctx,n)=>{
    ctx.fillStyle='#8d8071';ctx.fillRect(0,0,n,n);
    const fall=ctx.createLinearGradient(0,0,0,n);
    fall.addColorStop(0,'rgba(16,13,11,.93)');fall.addColorStop(.45,'rgba(20,16,13,.62)');fall.addColorStop(1,'rgba(24,18,13,.10)');
    ctx.fillStyle=fall;ctx.fillRect(0,0,n,n);
    const jamb=ctx.createLinearGradient(0,0,n,0);
    jamb.addColorStop(0,'rgba(12,8,5,.85)');jamb.addColorStop(.24,'rgba(12,8,5,0)');
    jamb.addColorStop(.88,'rgba(12,8,5,0)');jamb.addColorStop(1,'rgba(12,8,5,.45)');
    ctx.fillStyle=jamb;ctx.fillRect(0,0,n,n);
  });
}

// Darkest at v = 1. Used for the dirt and shade held in the tower creases.
function creaseMap() {
  const map=texture(64,(ctx,n)=>{
    ctx.clearRect(0,0,n,n);
    const fall=ctx.createLinearGradient(0,0,0,n);
    for(const [t,a] of [[0,.66],[.25,.36],[.6,.11],[1,0]]) fall.addColorStop(t,`rgba(22,18,15,${a})`);
    ctx.fillStyle=fall;ctx.fillRect(0,0,n,n);
  });
  map.wrapT=THREE.ClampToEdgeWrapping;
  return map;
}

function materials(scene,riwaq) {
  const marble=surface('marble'), limestone=surface('limestone');
  let envMap;
  scene.getObjectByName('Kaaba precinct').traverse(o=>{
    if (!envMap && o.material?.envMap) envMap=o.material.envMap;
  });
  const standard=(color,options={})=>new THREE.MeshStandardMaterial({color,roughness:.54,...options});
  const jade=arabesque('jade'), carving=arabesque('relief');
  const panes=texture(512,(ctx,n)=>{
    const sky=ctx.createLinearGradient(0,0,n,n);
    sky.addColorStop(0,'#32688c');
    sky.addColorStop(.53,'#6798b8');
    sky.addColorStop(1,'#1c496a');
    ctx.fillStyle=sky;
    ctx.fillRect(0,0,n,n);
    for(let i=0;i<n;i+=64) {
      ctx.fillStyle='#142f44';
      ctx.fillRect(i,0,5,n); ctx.fillRect(0,i,n,5);
      ctx.fillStyle='#b6d0d9';
      ctx.fillRect(i+5,0,2,n); ctx.fillRect(0,i+5,n,2);
    }
  });
  const stone=standard(0xfbf7f0,marble);
  return {
    sand:standard(0xe8dcc4,limestone),
    roof:standard(0xe7d9bc,limestone),
    roofGlass:standard(0xc3e2fa,{map:panes,envMap,roughness:.16,metalness:0,envMapIntensity:.49}),
    zinc:standard(0x8e9aa2,{roughness:.41,side:THREE.DoubleSide,metalness:.31,envMap}),
    copper:standard(0xb55738,{roughness:.48,metalness:.36,envMap,envMapIntensity:.57}),
    stone, trim:standard(0xfff9ec,limestone), shade:standard(0xb9ae9d,limestone),
    ablaq:standard(0x878580,limestone),
    grey:standard(0x96b3d0,{...surface('granite'),envMap,envMapIntensity:.25}),
    black:standard(0x454448,{...surface('granite'),envMap,envMapIntensity:.23}),
    carved:standard(0xfffcf1,{map:carving,...relief(carving,2.2)}),
    jade:standard(0xf5ffff,{map:jade,...relief(jade,.9),envMap,envMapIntensity:.33,roughness:.21}),
    gold:standard(0xffc352,metal(.24,.96,1.24)),
    screen:standard(0xe7bd80,{map:arabesque('screen'),metalness:.58,envMap,alphaTest:.5,side:THREE.DoubleSide}),
    roundel:standard(0xffffff,{map:medallion(),alphaTest:.5,roughness:.31}),
    room:standard(0xffffff,{map:screenedRoom(),roughness:.92,emissive:0x100b06}),
    bronzeScreen:standard(0xb89a76,{map:arabesque('screen'),...metal(.46,.62,.8),alphaTest:.32,side:THREE.DoubleSide}),
    crease:new THREE.MeshBasicMaterial({name:'Tower crease shade',map:creaseMap(),transparent:true,depthWrite:false,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}),
    glass:standard(0x101b23,{envMap,envMapIntensity:.22,roughness:.2}),
    eave:standard(0x155545,{roughness:.27,envMap,envMapIntensity:.42}),
    glow:new THREE.MeshBasicMaterial({color:0xffe3a6,toneMapped:false}),
    soffit:standard(0xf1e5ce,{emissive:0x756343})
  };
}

// Each repeatable assembly has one instanced draw per finish. Local +Z is
// the public face, +X runs across it and Y is measured up from the piazza.
class Assembly {
  constructor(name) {
    this.name=name;
    this.parts=new Map();
    this.matrices=[];
  }
  add(mat,geo,x=0,y=0,z=0,yaw=0) {
    geo.rotateY(yaw);
    geo.translate(x,y,z);
    if (!this.parts.has(mat)) this.parts.set(mat,[]);
    this.parts.get(mat).push(geo);
  }
  box(mat,w,h,d,x,y,z,yaw=0,period=4) {
    const geo=new THREE.BoxGeometry(w,h,d);
    if(mat.map) {
      const uv=geo.attributes.uv;
      for(let i=0;i<uv.count;i++) {
        uv.setXY(i,uv.getX(i)*(i<8?d:w)/period,uv.getY(i)*(i>=8&&i<16?d:h)/period);
      }
    }
    this.add(mat,geo,x,y,z,yaw);
  }
  panel(mat,w,h,x,y,z,period=0,yaw=0) {
    const geo=new THREE.PlaneGeometry(w,h);
    if(period) {
      const uv=geo.attributes.uv;
      for(let i=0;i<4;i++) uv.setXY(i,uv.getX(i)*w/period,uv.getY(i)*h/period);
    }
    this.add(mat,geo,x,y,z,yaw);
  }
  drum(mat,bottom,top,low,high,sides=8,x=0,z=0) {
    const geo=new THREE.CylinderGeometry(top,bottom,high-low,sides,1,false,PI/sides);
    if(mat.map) {
      const uv=geo.attributes.uv;
      for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*Math.round(TAU*bottom/4),uv.getY(i)*(high-low)/4);
    }
    this.add(mat,geo,x,(low+high)/2,z);
  }
  place(point,yaw=0,sx=1,sy=1,sz=1,y=0) {
    const matrix=new THREE.Matrix4().makeRotationY(yaw);
    matrix.scale(new THREE.Vector3(sx,sy,sz));
    matrix.setPosition(point.x,y,point.y);
    this.matrices.push(matrix);
  }
  emit(parent) {
    if (!this.matrices.length) return;
    for(const [material,parts] of this.parts) {
      const merged=mergeGeometries(parts);
      if(this.clusterExtent) merged.userData.clusterExtent=this.clusterExtent;
      const mesh=new THREE.InstancedMesh(merged,material,this.matrices.length);
      mesh.name=this.name;
      this.matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));
      finishInstances(mesh,true);
      parent.add(mesh);
      for(const part of parts) part.dispose();
    }
    this.parts.clear();
  }
}

// Draw a clean pointed arch from two tangent circular arcs. Successive
// sections are shared by the voussoirs, the reveal and the recessed panel.
function archPoint(t,r,spring,rise) {
  const angle=1.23;
  const a=(1-abs(t))*angle;
  const u=(cos(a)-cos(angle))/(1-cos(angle));
  return [Math.sign(t)*r*u, spring+rise*sin(a)/sin(angle)];
}

function stoneBlock(points,back,front) {
  const positions=[], indices=[], uv=[];
  function face(a,b,c,d) {
    const k=positions.length/3;
    for(const p of [a,b,c,d]) {
      positions.push(...p);
      uv.push((p[0]+p[2])*.25,p[1]*.25);
    }
    indices.push(k,k+1,k+2,k,k+2,k+3);
  }
  const f=points.map(p=>[...p,front]), b=points.map(p=>[...p,back]);
  face(...f);
  face(...b.slice().reverse());
  for(let i=0;i<4;i++) {
    const j=(i+1)%4;
    face(f[j],f[i],b[i],b[j]);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function archivolt(part,m,r,spring,rise,thickness,back,front,alternating) {
  const count=alternating?20:24;
  for(let i=0;i<count;i++) {
    const a=2*i/count-1,b=2*(i+1)/count-1;
    const inner=t=>archPoint(t,r,spring,rise);
    const outer=t=>archPoint(t,r+thickness,spring,rise+thickness);
    const mat=alternating && i%2===0 ? m.ablaq : m.trim;
    part.add(mat,stoneBlock([inner(a),inner(b),outer(b),outer(a)],back,front));
  }
}

function lancet(mat,x,bottom,spring,r,rise,z,part,period=0,yaw=0) {
  const coords=[-r,bottom,r,bottom];
  const segments=r<1.4?8:16;
  for(let i=0;i<=segments;i++) coords.push(...archPoint(1-2*i/segments,r,spring,rise));
  const indices=[], positions=[], uv=[];
  for(let i=0;i<coords.length;i+=2) {
    positions.push(coords[i],coords[i+1],0);
    uv.push(coords[i]/(period||2*r)+.5,(coords[i+1]-bottom)/(period||spring+rise-bottom));
    if(i>=4) indices.push(0,i/2-1,i/2);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  part.add(mat,geo,x,0,z,yaw);
}

// A lit recess, a bronze lattice standing in front of it and a moulded stone
// reveal that closes the gap between the two along the jambs and the head.
function screenedLancet(part,m,x,bottom,spring,r,rise,z,depth=.15) {
  lancet(m.room,x,bottom,spring,r,rise,z,part);
  lancet(m.bronzeScreen,x,bottom,spring,r,rise,z+depth*.72,part,4.4);
  const w=.09,point=(t,o)=>{const p=archPoint(t,r+o,spring,rise+o);return [p[0]+x,p[1]];};
  for(let i=0;i<10;i++) {
    const a=i/5-1,b=(i+1)/5-1;
    part.add(m.trim,stoneBlock([point(a,0),point(b,0),point(b,w),point(a,w)],z-.03,z+depth));
  }
  for(const s of [-1,1]) part.box(m.trim,w,spring-bottom,depth+.03,x+s*(r+w/2),(spring+bottom)/2,z+depth/2-.015);
}

function upperWindows(part,m,y,z) {
  part.box(m.shade,7.32,6.76,.36,0,y+3.38,z);
  part.box(m.stone,6.88,6.28,.37,0,y+3.38,z+.08);
  for(const i of [-1,0,1]) {
    const r=i===0 ? 1.02 : .54;
    const spring=y+(i===0?4.42:3.68);
    const x=i*2.12;
    lancet(m.trim,x,y+.5,spring,r+.17,1.43,z+.29,part,4);
    screenedLancet(part,m,x,y+.51,spring-.04,r,1.29,z+.31,.20);
    for(const side of [-1,1]) {
      part.box(m.trim,.11,spring-y-.28,.29,x+side*(r+.12),(spring+y+.28)/2,z+.34);
      part.box(m.trim,.25,.23,.35,x+side*(r+.12),spring,z+.35);
    }
  }
  for(const sign of [-1,1]) part.box(m.trim,.33,6.9,.56,sign*3.53,y+3.39,z+.13);
  for(const h of [0,6.71]) part.box(m.trim,7.8,.31,.76,0,y+h,z+.18);
  part.box(m.carved,7.22,.48,.49,0,y-.36,z+.16,0,2);
}

function portalBay(m) {
  const bay=new Assembly('Ablaq portals • upper lancets and screens');
  // The rear wall starts above the 5.4 m clear doorway.
  bay.box(m.stone,gateBay,28.6,10.7,0,19.7,-6.05);
  bay.box(m.carved,gateBay,14.32,.41,0,26.74,-.51,0,2.7);
  bay.box(m.carved,gateBay,13.12,.29,0,13.03,-.55,0,2.3);
  for(const side of [-1,1]) {
    bay.box(m.stone,1.52,5.4,11.4,side*4.64,2.7,-5.7);
    bay.box(m.grey,.84,12.8,1.1,side*4.98,6.4,.03);
    bay.box(m.black,1.55,1.12,11.62,side*4.625,.56,-5.67);
    bay.box(m.trim,.97,.23,1.34,side*4.91,1.21,.06);
    bay.drum(m.stone,.56,.435,1.32,11.75,16,side*4.51,.51);
    for(const [h,width] of [[1.42,1.19],[11.54,1.15],[11.84,1.35],[12.29,1.65]]) {
      bay.box(m.trim,width,.21,width,side*4.51,h,.52);
    }
    bay.box(m.carved,1.31,.37,1.31,side*4.51,12.08,.56,0,2);
    bay.box(m.trim,.19,13.96,.39,side*5.26,19.55,.07);
    bay.box(m.gold,.10,5.37,.22,side*3.91,2.69,-.18);
    bay.box(m.grey,.51,5.4,.71,side*4.14,2.7,-11.32);
    for(let j=0;j<4;j++) {
      bay.box(m.trim,.32,.69,.64,side*3.86,12.86+j*.69,.1);
    }
  }
  // Deep jambs and the receding arch profiles form a shadow line even in
  // diffuse light. Keep all screen geometry above the passage.
  lancet(m.black,0,5.42,12.5,4.13,5.71,-.39,bay,4);
  lancet(m.jade,0,5.62,12.5,3.83,5.39,-.34,bay,3.8);
  archivolt(bay,m,3.75,12.5,5.35,.21,-.36,.14,false);
  archivolt(bay,m,3.96,12.5,5.56,.86,-.31,.71,true);
  archivolt(bay,m,4.82,12.5,6.42,.17,-.29,.83,false);
  for(const s of [-1,1]) {
    bay.box(m.trim,.22,6.83,.54,s*3.85,9.08,-.11);
    bay.box(m.trim,.37,2.47,.62,s*3.59,6.68,-.05);
  }
  bay.box(m.black,7.94,.63,.83,0,5.7,-.05);
  bay.box(m.gold,7.81,.062,.91,0,6.01,-.02);
  bay.panel(m.screen,7.54,4.5,0,8.31,-.19,2.93);
  bay.panel(m.screen,7.55,3.91,0,7.43,-11.65,3.1,PI);
  bay.panel(m.roundel,2.05,2.05,0,14.28,-.24);
  bay.panel(m.roundel,1.04,1.04,0,19.49,.12);
  upperWindows(bay,m,21.8,0);
  for(const y of [20.32,30.42,33.95]) {
    bay.box(m.trim,gateBay,.34,.96,0,y,.06);
    bay.box(m.shade,gateBay,.12,1.02,0,y-.22,.07);
  }
  bay.box(m.grey,gateBay,2.96,.52,0,32.18,-.17);
  bay.box(m.carved,gateBay,.62,.89,0,31.01,.14,0,2.2);
  bay.box(m.glow,gateBay,.08,.85,0,30.64,.16);
  bay.box(m.stone,gateBay,.93,12.95,0,34.5,-5.72);
  bay.box(m.carved,gateBay,.84,.49,0,35.36,.44,0,2.4);
  for(const side of [-1,1]) {
    for(const z of [-2.43,-5.72,-9.01]) {
      bay.box(m.carved,.078,2.58,2.4,side*3.846,3.18,z,0,2);
      bay.box(m.trim,.155,.13,2.56,side*3.83,4.52,z);
      bay.box(m.trim,.155,.13,2.56,side*3.83,1.82,z);
      for(const face of [-1,1])
        bay.box(m.trim,.155,2.72,.14,side*3.83,3.17,z+face*1.20);
    }
  }
  // Soffit of the open passage.
  for(const z of [-3.1,-8.45]) {
    bay.box(m.carved,7.54,.09,4.89,0,5.344,z,0,2.4);
    bay.box(m.glow,5.94,.11,.115,0,5.307,z);
    for(const x of [-3.45,3.45]) bay.box(m.trim,.41,.19,5.34,x,5.31,z);
  }
  bay.box(m.grey,10.37,10.98,.12,0,11.14,-11.48);
  lancet(m.trim,0,5.73,11.33,4.57,4.72,-11.57,bay,0,PI);
  lancet(m.jade,0,5.95,11.28,4.13,4.26,-11.6,bay,4,PI);
  bay.panel(m.roundel,1.8,1.8,0,12.67,-11.68,0,PI);
  for(const x of [-4.97,4.97]) bay.box(m.trim,.33,11.5,.56,x,11.06,-11.68);
  bay.box(m.trim,gateBay,.43,.92,0,5.53,-11.5);
  return bay;
}

function gateLamp(m) {
  const lamp=new Assembly('Suspended brass gate chandeliers');
  lamp.drum(m.gold,.042,.042,9.2,17.47,8,0,1.35);
  lamp.drum(m.gold,.22,.13,9.04,9.36,12,0,1.35);
  lamp.drum(m.gold,.58,.92,7.8,8.17,24,0,1.35);
  lamp.drum(m.glow,.43,.61,7.71,7.84,20,0,1.35);
  for(const h of [8.02,8.27]) lamp.add(m.gold,new THREE.TorusGeometry(1.43,.08,6,36).rotateX(PI/2),0,h,1.35);
  for(let i=0;i<12;i++) {
    const a=i*TAU/12;
    lamp.add(m.glow,new THREE.SphereGeometry(.137,8,6),1.43*sin(a),8.15,1.35+1.43*cos(a));
    if(i%3===0) {
      const chain=new THREE.CylinderGeometry(.026,.026,1.75,6).rotateX(-.945).rotateY(a);
      lamp.add(m.gold,chain,.71*sin(a),8.73,1.35+.71*cos(a));
    }
  }
  lamp.box(m.gold,.16,.14,1.95,0,17.48,.47);
  return lamp;
}

function crenellation(m) {
  const crest=new Assembly('Carved roof merlons');
  crest.box(m.stone,.62,.68,.42,0,.34,0);
  crest.add(m.trim,new THREE.ConeGeometry(.435,.43,4).rotateY(PI/4),0,.89,0);
  // Only the front faces of these two small insets are exposed.
  crest.panel(m.shade,.28,.39,0,.33,.231);
  crest.panel(m.trim,.205,.305,0,.33,.238);
  return crest;
}

function facadeBay(m) {
  const bay=new Assembly('Grey marble perimeter bays');
  bay.box(m.grey,10,12.35,2.26,0,6.175,0);
  bay.box(m.sand,10,wallHeight-12.35,2.26,0,(12.35+wallHeight)/2,0);
  bay.box(m.black,10,1.14,2.65,0,.57,0);
  bay.box(m.grey,9.13,10.19,.33,0,6.73,1.27);
  for(const x of [-2.1,2.1]) {
    lancet(m.trim,x,1.87,8.56,1.89,2.62,1.48,bay,4);
    lancet(m.jade,x,2.14,8.48,1.66,2.45,1.52,bay,3.5);
    for(const offset of [-.83,0,.83]) bay.box(m.black,.075,5.24,.09,x+offset,4.78,1.55);
    bay.box(m.trim,3.31,.18,.17,x,7.31,1.57);
    bay.panel(m.roundel,1.12,1.12,x,8.96,1.6);
  }
  bay.box(m.carved,9.29,.76,.54,0,12.1,1.26,0,2.9);
  for(const x of [-4.76,4.76]) bay.box(m.stone,.47,17.94,.78,x,10.12,1.25);
  for(const y of [1.21,11.68,12.57,19.04,20.12]) bay.box(m.trim,10,.22,3.33,0,y,0);
  for(const x of [-1.75,0,1.75]) {
    lancet(m.trim,x,13.42,16.69,.826,1.33,1.19,bay);
    screenedLancet(bay,m,x,13.6,16.59,.661,1.17,1.21,.16);
  }
  bay.box(m.stone,6.6,.28,.64,0,13.34,1.29);
  bay.box(m.carved,10,.71,.44,0,19.58,1.23,0,3);
  bay.box(m.stone,10,1.45,.43,0,18.37,-1.24);
  bay.box(m.carved,10,2.47,.32,0,8.14,-1.18,0,3);
  for(const x of [-3,0,3]) {
    bay.box(m.stone,.68,15.86,.75,x,9.15,-1.37);
    bay.box(m.trim,1.13,.48,1.08,x,16.98,-1.35);
  }
  return bay;
}

function towerBase(m) {
  const base=new Assembly('Square breccia minaret plinths');
  base.box(m.grey,11.43,35.36,13.62,0,17.68,0);
  base.box(m.black,11.87,1.67,14.12,0,.835,0);
  for(const h of [1.83,6.27,19.82,30.55,34.94]) {
    base.box(m.trim,11.83,.36,14.06,0,h,0);
    base.box(m.carved,11.77,.55,13.98,0,h+.433,0,0,2.4);
  }
  for(const side of [-1,1]) {
    for(const x of [-5.13,5.13]) base.box(m.stone,.66,32.87,.76,x,18.43,side*6.87);
    for(const y of [14.26,25.35]) {
      base.add(m.trim,new THREE.CylinderGeometry(1.27,1.27,.28,24).rotateX(PI/2),0,y,side*6.86);
      base.panel(m.roundel,2.24,2.24,0,y,side*7.02,0,side<0?PI:0);
    }
    for(const z of [-6.24,6.24]) base.box(m.trim,.54,32.87,.71,side*5.73,18.43,z);
  }
  base.box(m.stone,12.26,.72,14.49,0,35.81,0);
  base.drum(m.grey,5.63,5.51,36.1,39.74);
  base.drum(m.trim,5.65,5.65,39.59,39.97);
  // A stepped collar where the shaft drum leaves the square plinth.
  base.drum(m.trim,6.02,5.90,37.30,37.58);
  base.drum(m.carved,5.82,5.82,37.58,38.20);
  base.drum(m.gold,5.90,5.90,38.20,38.28);
  base.drum(m.trim,5.86,6.12,38.28,38.56);
  base.drum(m.trim,6.12,5.72,38.56,38.78);
  // Shade held under the cornices and above the parapet of the wings.
  const crease=(h,span,up)=>{
    for(const s of [-1,1]) {
      base.add(m.crease,new THREE.PlaneGeometry(11.43,span).rotateZ(up?PI:0),0,h,s*6.835,s<0?PI:0);
      base.add(m.crease,new THREE.PlaneGeometry(13.62,span).rotateZ(up?PI:0),s*5.74,h,0,s*PI/2);
    }
  };
  crease(34.76-.45,.9,false);crease(30.37-.35,.7,false);
  crease(20.53+.55,1.1,true);crease(19.64-.45,.9,false);
  const pool=new THREE.RingGeometry(5.45,6.9,8,1,PI/8).rotateX(-PI/2),uv=pool.attributes.uv,at=pool.attributes.position;
  for(let i=0;i<uv.count;i++) uv.setXY(i,i/9,hypot(at.getX(i),at.getZ(i))<6?1:0);
  base.add(m.crease,pool,0,36.19,0);
  return base;
}

function balcony(m) {
  const tier=new Assembly('Open octagonal minaret balconies');
  tier.drum(m.stone,4.62,6.94,0,2.3);
  tier.drum(m.trim,7.05,7.05,2.27,2.75);
  tier.drum(m.stone,6.76,6.76,2.75,4.26);
  tier.drum(m.trim,6.96,6.96,4.16,4.5);
  tier.drum(m.soffit,3.38,3.38,4.5,9.45);
  for(let i=0;i<8;i++) {
    const a=i*PI/4;
    const x=sin(a), z=cos(a);
    const vx=sin(a+PI/8)*6.21, vz=cos(a+PI/8)*6.21;
    tier.box(m.carved,4.59,1.17,.11,x*6.265,3.49,z*6.265,a,2);
    tier.box(m.trim,.58,5.01,.58,vx,6.97,vz,a+PI/8);
    tier.box(m.trim,.93,.4,.93,vx,9.06,vz,a+PI/8);
    tier.box(m.trim,.81,.34,.81,vx,4.63,vz,a+PI/8);
    // The spandrels stop at the curve, leaving air between the posts.
    for(let j=0;j<10;j++) {
      const left=archPoint(j/5-1,2.13,8.15,1.06);
      const right=archPoint((j+1)/5-1,2.13,8.15,1.06);
      const segment=stoneBlock([left,right,[right[0],9.53],[left[0],9.53]],-.29,.29);
      tier.add(m.trim,segment,x*5.74,0,z*5.74,a);
    }
    lancet(m.glass,3.14*x,4.53,7.14,.91,1.21,3.14*z,tier,0,a);
    tier.box(m.glow,3.95,.12,.21,x*5.04,9.34,z*5.04,a);
  }
  tier.drum(m.soffit,7.21,7.21,9.39,9.78);
  tier.drum(m.trim,7.39,7.39,9.76,10.13);
  tier.drum(m.eave,7.34,4.41,10.13,11.11);
  tier.drum(m.gold,7.36,7.36,10.17,10.25);
  tier.drum(m.trim,4.35,4.35,11.07,11.44);
  return tier;
}

function fluted(radius, ribs, amount, profile) {
  const points=[],uv=[],indices=[];
  const count=ribs*6;
  for(let i=0;i<=count;i++) {
    const a=i*TAU/count;
    const ripple=1-amount*(1-cos(a*ribs))*.5;
    for(let j=0;j<profile.length;j++) {
      const [fraction,y]=profile[j];
      const r=radius*fraction*ripple;
      points.push(r*sin(a),y,r*cos(a));
      uv.push(i/count*6,y*.25);
      if(i && j) {
        const k=i*profile.length+j;
        indices.push(k-profile.length-1,k-1,k,k-profile.length-1,k,k-profile.length);
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function shaft(m) {
  const body=new Assembly('Fluted white marble shafts');
  body.drum(m.stone,4.19,3.99,0,3.9);
  body.add(m.stone,fluted(4.05,40,.019,[[1,3.7],[.944,21.9]]));
  body.drum(m.stone,3.91,3.88,21.8,26.2);
  for(const h of [.25,3.47,3.84,21.76,22.16,25.54,25.94]) {
    const r=h<10?4.27:4.03;
    body.drum(m.trim,r,r,h,h+.207);
  }
  for(let j=0;j<8;j++) {
    const a=j*PI/4,x=sin(a),z=cos(a);
    body.box(m.glass,.85,.41,.18,x*3.84,1.81,z*3.84,a);
    lancet(m.shade,x*3.64,22.54,24.08,.83,1.13,z*3.64,body,0,a);
    lancet(m.glass,x*3.69,22.7,24.02,.65,.97,z*3.69,body,0,a);
    body.panel(m.screen,1.26,1.4,x*3.73,23.4,z*3.73,1.8,a);
  }
  return body;
}

function crown(m) {
  const top=new Assembly('Ribbed cupolas and golden crescent finials');
  top.drum(m.stone,3.42,2.75,0,1.61,16);
  top.drum(m.trim,2.89,2.89,1.55,1.84,24);
  top.add(m.trim,fluted(2.75,28,.069,[[1,1.76],[1.01,2.44],[.96,3.26],[.87,4.01],
    [.69,4.72],[.47,5.19],[.26,5.61],[.06,5.97]]));
  top.drum(m.gold,.67,.26,5.51,6.93,20);
  top.drum(m.gold,.17,.14,6.75,10.69,12);
  for(const y of [6.86,7.74,8.56,9.32,10.04]) {
    const r=.47-(y-6.86)*.047;
    top.add(m.gold,new THREE.SphereGeometry(r,16,10),0,y,0);
  }
  // Taper the gold tube from the foot of the crescent to each horn.
  const positions=[],uv=[],indices=[];
  for(let i=0;i<=40;i++) {
    const a=-2.46+4.92*i/40;
    const tube=.037+.243*sin(PI*i/40);
    for(let j=0;j<=12;j++) {
      const b=TAU*j/12;
      const r=1.36+tube*cos(b);
      positions.push(r*sin(a),11.88-r*cos(a),tube*sin(b));
      uv.push(i/40,j/12);
      if(i&&j) {
        const k=i*13+j;
        indices.push(k-14,k-1,k,k-14,k,k-13);
      }
    }
  }
  for(let j=1;j<11;j++) {
    indices.push(0,j+1,j,520,520+j,521+j);
  }
  const crescent=new THREE.BufferGeometry();
  crescent.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  crescent.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  crescent.setIndex(indices);
  crescent.computeVertexNormals();
  top.add(m.gold,crescent);
  return top;
}

// Remove only the terminal coping and the two retaining faces from Stage 1.
// Each strip is indexed independently. Read the shared seam from the last
// horizontal strip so this extension does not duplicate the terrace trace.
function terraceEdge(scene) {
  const top=scene.getObjectByName('Marble landings').geometry;
  const sides=scene.getObjectByName('Risers').geometry;
  const pos=top.attributes.position;
  const height=pos.getY(pos.count-1);
  let start=pos.count;
  while(start>0 && pos.getY(start-1)===height) start--;
  const count=(pos.count-start)/2;
  if(!Number.isInteger(count) || count<8 || start<2*count)
    throw new Error('Missing Stage 1 terrace coping.');
  top.setDrawRange(0,top.index.count-count*6);
  sides.setDrawRange(0,sides.index.count-count*12);
  const edge=[];
  for(let i=start;i<pos.count;i+=2) edge.push(new V(pos.getX(i),pos.getZ(i)));
  return {edge, elevation:pos.getY(start-1)};
}

// Signed point to polygon distance. The same metric serves the roof column
// grid, the walk limit and the placement of complete city block footprints.
// Positive is outside. At a re-entrant corner project onto the closest edge.
function boundary(points) {
  const edges=points.map((a,i)=>{
    const b=points[(i+1)%points.length],dx=b.x-a.x,dz=b.y-a.y;
    const length=hypot(dx,dz);
    return {ax:a.x,az:a.y,bz:b.y,dx,dz,inv:1/(length*length),nx:-dz/length,nz:dx/length};
  });
  function distance(x,z,nearest) {
    let inside=false,best=Infinity;
    for(const e of edges) {
      const tx=x-e.ax,tz=z-e.az;
      if((e.az>z)!==(e.bz>z) && tx<tz*e.dx/e.dz) inside=!inside;
      const t=Math.max(0,Math.min(1,(tx*e.dx+tz*e.dz)*e.inv));
      const rx=tx-t*e.dx,rz=tz-t*e.dz,d2=rx*rx+rz*rz;
      if(d2<best) {
        best=d2;
        if(nearest) {
          nearest.x=x-rx; nearest.z=z-rz;
          nearest.nx=e.nx; nearest.nz=e.nz;
        }
      }
    }
    return (inside?-1:1)*Math.sqrt(best);
  }
  const closest={};
  function constrain(p,radius) {
    for(let pass=0;pass<4;pass++) {
      const d=distance(p.x,p.z,closest);
      if(d<=-radius+.000001) return;
      const nx=abs(d)<1e-7 ? closest.nx : (closest.x-p.x)/d;
      const nz=abs(d)<1e-7 ? closest.nz : (closest.z-p.z)/d;
      p.x=closest.x+nx*(radius+.0001);
      p.z=closest.z+nz*(radius+.0001);
    }
  }
  return {points,distance,constrain};
}

// Triangulate the actual concave outlines with an explicit courtyard hole.
// Top, soffit and edge vertices stay separate for hard limestone arrises.
function slab(outline,hole,y,depth,period=1,opening,pockets=[]) {
  const holes=[hole,opening].filter(Boolean),rings=[outline,...holes];
  const triangles=THREE.ShapeUtils.triangulateShape(outline.slice(),holes.map(ring=>ring.slice()));
  const points=rings.flat(),n=points.length;
  const positions=[],uv=[],indices=[];
  function vertex(p,h) {
    positions.push(p.x,h,p.y);
    uv.push((.8*p.x+.6*p.y)/period,(-.6*p.x+.8*p.y)/period);
  }
  for(const h of [y,y-depth]) for(const p of points) vertex(p,h);
  for(const [a,b,c] of triangles) indices.push(c,b,a,...pockets.length?[]:[a+n,b+n,c+n]);
  // Only the underside opens over a pocket. What hangs below closes it.
  if(pockets.length) {
    const below=[...holes,...pockets],base=positions.length/3;
    for(const p of [outline,...below].flat()) vertex(p,y-depth);
    for(const [a,b,c] of THREE.ShapeUtils.triangulateShape(outline.slice(),below.map(ring=>ring.slice()))) indices.push(a+base,b+base,c+base);
  }
  for(const [j,ring] of rings.entries()) {
    const outward=(j===0)===(THREE.ShapeUtils.area(ring)>0);
    for(let i=0;i<ring.length;i++) {
      const a=ring[i],b=ring[(i+1)%ring.length],k=positions.length/3;
      vertex(a,y); vertex(b,y); vertex(a,y-depth); vertex(b,y-depth);
      if(outward) indices.push(k,k+1,k+2,k+2,k+1,k+3);
      else indices.push(k+2,k+1,k,k+3,k+1,k+2);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function spatialIndex(boundary,elevation) {
  const cells=new Map();
  const cell=n=>Math.floor(n/14);
  const key=(x,z)=>x*1024+z;
  function add(center,yaw,width,depth,bottom,top) {
    const c=cos(yaw),s=sin(yaw),w=width/2,d=depth/2;
    const box={x:center.x,z:center.y,c,s,w,d,bottom:bottom+elevation,top:top+elevation};
    const reachX=abs(c)*w+abs(s)*d+.55,reachZ=abs(c)*d+abs(s)*w+.55;
    for(let i=cell(box.x-reachX);i<=cell(box.x+reachX);i++)
      for(let j=cell(box.z-reachZ);j<=cell(box.z+reachZ);j++) {
        const index=key(i,j);
        if(!cells.has(index)) cells.set(index,[]);
        cells.get(index).push(box);
      }
  }
  function constrain(p,radius,flying,eyeHeight) {
    boundary.constrain(p,radius);
    const nearby=cells.get(key(cell(p.x),cell(p.z)));
    if(!nearby) return;
    const feet=p.y-(flying ? radius : eyeHeight);
    const head=p.y+(flying ? radius : .15);
    // Resolve both faces at wall returns, keeping tangential velocity free.
    for(let pass=0;pass<2;pass++) for(const b of nearby) {
      if(feet>=b.top || head<=b.bottom) continue;
      const dx=p.x-b.x,dz=p.z-b.z;
      const x=b.c*dx-b.s*dz,z=b.s*dx+b.c*dz;
      const ex=x-THREE.MathUtils.clamp(x,-b.w,b.w);
      const ez=z-THREE.MathUtils.clamp(z,-b.d,b.d);
      const d2=ex*ex+ez*ez;
      if(d2>=radius*radius) continue;
      let pushX=0,pushZ=0;
      if(d2>1e-12) {
        const factor=radius/Math.sqrt(d2)-1;
        pushX=ex*factor;
        pushZ=ez*factor;
      } else if(b.w-abs(x)<b.d-abs(z)) {
        pushX=(x<0?-1:1)*(b.w+radius)-x;
      } else {
        pushZ=(z<0?-1:1)*(b.d+radius)-z;
      }
      p.x+=b.c*pushX+b.s*pushZ;
      p.z+=b.c*pushZ-b.s*pushX;
    }
  }
  return {add,constrain};
}

// The new site supersedes the terrace's horizontal limit. Retain the
// Stage 3 boundary when the controller is used without the extension.
export function constrainSite(world,site,position,radius,flying,eyeHeight) {
  if(site) site.constrain(position,radius,flying,eyeHeight);
  else world.constrain(position,radius);
}

function column(m) {
  const part=new Assembly('Marble passage supports');
  part.box(m.black,1.52,3.81,1.52,0,-1.095,0);
  part.box(m.stone,1.34,15.67,1.34,0,8.53,0);
  part.box(m.trim,1.68,.37,1.68,0,15.48,0);
  part.box(m.carved,1.89,.99,1.89,0,16.16,0,0,2);
  part.box(m.trim,2.49,.62,2.49,0,16.94,0);
  part.box(m.glow,2.24,.11,2.24,0,16.61,0);
  return part;
}

function passageStructure(plan,inner,m,colliders,assemblies,halls) {
  const supports=column(m);
  const beam=new Assembly('Passage roof ribs');
  beam.box(m.trim,1,.59,.82,0,16.92,0);
  beam.box(m.soffit,1,.1,.55,0,16.58,0);
  const spacing=18;
  const grid=new Map();
  const outside=boundary(plan.outline),inside=boundary(inner);
  const yaw=-Math.atan2(east.y,east.x);
  const span=Math.ceil(Math.max(...plan.outline.map(p=>p.length()))/spacing);
  for(let i=-span;i<=span;i++) for(let j=-span;j<=span;j++) {
    if(!i || !j) continue;
    // The Mas'a piers replace the generic centre row beneath the
    // clerestory and pavilions, including its beam and collision grid.
    if(j*spacing===162 && i*spacing>=-142 && i*spacing<=277) continue;
    const p=north.clone().multiplyScalar(i*spacing).addScaledVector(east,j*spacing);
    if(outside.distance(p.x,p.y)>-12 || inside.distance(p.x,p.y)<7) continue;
    if(plan.gates.some(g=>{
      const delta=p.clone().sub(g.center);
      return abs(delta.x*cos(g.yaw)-delta.y*sin(g.yaw))<15 &&
        abs(delta.x*sin(g.yaw)+delta.y*cos(g.yaw))<69;
    })) continue;
    if(plan.towers.some(t=>t.center.distanceTo(p)<10)) continue;
    const furnished=halls.support(p,i,j);
    if(!furnished) supports.place(p,yaw);
    colliders.add(p,yaw,1.52,1.52,-3,17.26);
    for(const neighbor of [grid.get((i-1)*512+j),grid.get(i*512+j-1)]) {
      if(!neighbor || (furnished && halls.contains(neighbor))) continue;
      const delta=p.clone().sub(neighbor);
      beam.place(p.clone().lerp(neighbor,.5),-Math.atan2(delta.y,delta.x),spacing);
    }
    grid.set(i*512+j,p);
  }
  assemblies.push(supports,beam);
}

// A ground-space shadow atlas keeps the cached daylight shadow map on the
// Kiswah and avoids rendering the entire complex into a second shadow map.
function plazaShadows(floor,plan,sun,extent) {
  const shade=texture(2048,(ctx,n)=>{
    ctx.translate(n/2,n/2);
    ctx.scale(n/extent,n/extent);
    const project=new V(-sun.x/sun.y,-sun.z/sun.y);
    function fill(points,colour) {
      ctx.fillStyle=colour;
      ctx.beginPath();
      for(const p of points) ctx.lineTo(p.x,p.y);
      ctx.closePath();
      ctx.fill();
    }
    function cast(a,b,h) {
      fill([a,b,b.clone().addScaledVector(project,h),a.clone().addScaledVector(project,h)],'#26334b');
    }
    for(const bridge of plan.bridges) {
      const bays=Math.round(bridge.length/12);
      for(let j=0;j<bays;j++) for(const side of [-1,1]) {
        const z=bridge.length*j/bays;
        cast(bridge.at(side*8.06-1,z-.91),bridge.at(side*8.06+1,z+.91),18);
      }
    }
    for(const {corners,height} of plan.bridgeShadows) {
      fill(corners.map(p=>p.clone().addScaledVector(project,height)),'#26334b');
      if(height<wallHeight+7) for(let i=0;i<4;i++) cast(corners[i],corners[(i+1)%4],height);
    }
    for(const [a,b] of plan.runs) cast(a,b,wallHeight);
    for(const gate of plan.gates) cast(gate.at(-17,0),gate.at(17,0),36);
    for(const tower of plan.towers) {
      const axis=new V(-project.y,project.x).normalize();
      const segment=(h,w)=>tower.center.clone().addScaledVector(project,h).addScaledVector(axis,w);
      for(const [h1,h2,r] of [[0,37,6],[37,tower.height-13,4],[tower.height-13,tower.height,1.32]]) {
        fill([segment(h1,r),segment(h2,r),segment(h2,-r),segment(h1,-r)],'#26334b');
      }
    }
    fill(plan.outline,'rgba(40,35,32,.73)');
    for(const tower of plan.towers) {
      const p=tower.center;
      const shade=ctx.createRadialGradient(p.x,p.y,5,p.x,p.y,14);
      shade.addColorStop(0,'#221d1c');
      shade.addColorStop(1,'rgba(40,30,26,0)');
      ctx.fillStyle=shade;
      ctx.fillRect(p.x-14,p.y-14,28,28);
    }
    for(const gate of plan.gates) {
      fill([gate.at(-16,-12),gate.at(16,-12),gate.at(16,.3),gate.at(-16,.3)],'#231e17');
    }
  });
  shade.wrapS=shade.wrapT=THREE.ClampToEdgeWrapping;
  const geometry=floor.geometry.clone();
  const pos=geometry.attributes.position,uv=geometry.attributes.uv;
  for(let i=0;i<pos.count;i++) uv.setXY(i,.5+pos.getX(i)/extent,.5-pos.getZ(i)/extent);
  const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({
    map:shade,transparent:true,opacity:.42,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2
  }));
  mesh.name='Shaded piazza and entrance recesses';
  return mesh;
}

// A shared drum with paired lancets, copper standing seams and a turned
// finial. The two large gallery pavilions have faceted octagonal caps.
function copperDome(m,faceted) {
  const dome=new Assembly(faceted?'Octagonal copper pavilions':'Ribbed King Fahd cupolas');
  const sides=faceted?8:16;
  for(const [mat,r,h0,h1] of [[m.grey,1.035,0,.09],[m.trim,1.02,.09,.14],
    [m.sand,.976,.14,.59],[m.shade,1,.585,.628],[m.trim,1.045,.628,.668],
    [m.copper,1.034,.668,.705]]) dome.drum(mat,r,r,h0,h1,sides);
  const apothem=.976*cos(PI/sides);
  for(let i=0;i<sides;i++) {
    const a=i*TAU/sides;
    const add=(x,z)=>[x*cos(a)+z*sin(a),z*cos(a)-x*sin(a)];
    for(const offset of faceted?[-.185,.185]:[0]) {
      for(const [mat,depth,r,h] of [[m.trim,.005,.154,.13],[m.grey,.012,.132,.112],[m.glass,.018,.108,.096]]) {
        const [x,z]=add(offset,apothem+depth);
        lancet(mat,x,.176,.416,r,h,z,dome,0,a);
      }
      const [x,z]=add(offset,apothem+.021);
      dome.box(m.gold,.009,.29,.009,x,.32,z,a);
      dome.box(m.trim,.305,.032,.07,x,.159,z,a);
    }
    const [x,z]=add(.976*sin(PI/sides),apothem);
    dome.box(m.trim,.067,.457,.065,x,.366,z,a+PI/sides);
  }
  // Interpolate between neighbouring octagon vertices. Each seam is a
  // narrow raised fold, so the relief remains legible in a grazing view.
  const positions=[],indices=[],uv=[];
  const ribs=faceted?40:32, steps=faceted?8:14;
  const samples=ribs*5;
  for(let i=0;i<=samples;i++) {
    const a=i*TAU/samples, sector=TAU/sides;
    const scale=faceted ? cos(sector*.5)/cos(a-sector*Math.round(a/sector)) : .993;
    const seam=[1.023,1.004,.994,.994,1.004][i%5];
    for(let j=0;j<=steps;j++) {
      const t=j/steps;
      const radius=faceted ? 1.034*cos(t*1.525) : 1.033*cos(t*1.523);
      const h=.698+(faceted ? .57*sin(t*1.525):.892*sin(t*1.523));
      const r=scale*radius*seam;
      positions.push(r*sin(a),h,r*cos(a));
      uv.push(i/5,t);
      if(i&&j) {
        const k=i*(steps+1)+j;
        indices.push(k-steps-2,k-1,k,k-steps-2,k,k-steps-1);
      }
    }
  }
  const cap=new THREE.BufferGeometry();
  cap.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  cap.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  cap.setIndex(indices);
  cap.computeVertexNormals();
  dome.add(m.copper,cap);
  const top=faceted?1.268:1.59;
  dome.drum(m.gold,.099,.056,top-.023,top+.036,16);
  dome.drum(m.gold,.018,.004,top+.02,top+.304,12);
  for(const [r,y] of [[.045,.066],[.031,.14],[.017,.208]]) {
    dome.add(m.gold,new THREE.SphereGeometry(r,10,6),0,top+y,0);
  }
  return dome;
}

function atticBay(m) {
  const bay=new Assembly('Stepped limestone clerestory facades');
  bay.box(m.sand,10,6,1,0,3,0);
  bay.box(m.grey,10,.58,1.22,0,.29,0);
  for(const x of [-3.18,0,3.18]) {
    lancet(m.trim,x,.85,3.46,1.29,1.59,.518,bay);
    lancet(m.eave,x,.99,3.42,1.06,1.38,.555,bay);
    lancet(m.glass,x,1.07,3.39,.87,1.17,.577,bay);
    bay.box(m.trim,.08,3.24,.11,x,2.67,.6);
    bay.box(m.trim,.28,4.69,.46,x-1.59,2.83,.55);
  }
  bay.box(m.carved,10,.54,1.32,0,5.49,0);
  bay.box(m.trim,10,.33,1.65,0,5.89,0);
  return bay;
}

function penthouse(m) {
  const house=new Assembly('Abdullah • square blue-glass roof lights');
  house.box(m.grey,18,.75,18,0,.375,0);
  house.box(m.sand,17.4,4.76,17.4,0,3,0);
  house.box(m.trim,18,.42,18,0,5.39,0);
  for(let i=0;i<4;i++) {
    const a=i*PI/2;
    for(let j=-2;j<=2;j++) {
      house.box(m.glass,2.31,3.2,.13,j*3.19*cos(a)+8.71*sin(a),3,
        -j*3.19*sin(a)+8.71*cos(a),a);
    }
  }
  // Hipped glazing with grid lines baked into one reusable UV island.
  const geometry=new THREE.CylinderGeometry(3.4,12.42,2.39,4,1,false,PI/4);
  const pos=geometry.attributes.position,uv=geometry.attributes.uv;
  for(let i=0;i<pos.count;i++) uv.setXY(i,.5+pos.getX(i)/17.6,.5+pos.getZ(i)/17.6);
  house.add(m.roofGlass,geometry,0,6.775,0);
  house.box(m.trim,4.91,.18,4.91,0,7.98,0);
  return house;
}

function ridgeLight(m) {
  // One 12 m repeat of the long, pitched Safa–Marwah clerestory.
  const light=new Assembly("Mas'a • pitched clerestories");
  light.box(m.grey,12,.67,9.3,0,.335,0);
  light.box(m.sand,12,2.26,8.9,0,1.69,0);
  for(const s of [-1,1]) {
    light.box(m.glass,12,1.52,.13,0,1.79,s*4.47);
    for(const u of [-4,-1,2,5]) light.box(m.trim,.25,2.13,.32,u,1.78,s*4.51);
    light.box(m.trim,12,.23,.52,0,2.86,s*4.57);
    const sheet=new THREE.BoxGeometry(12,.24,5.29).rotateX(s*.485);
    light.add(m.roofGlass,sheet,0,4.09,s*2.327);
    for(const x of [-5.94,0]) {
      light.add(m.trim,new THREE.BoxGeometry(.16,.28,5.33).rotateX(s*.485),x,4.12,s*2.327);
    }
  }
  light.box(m.trim,12,.29,.45,0,5.32,0);
  return light;
}

// Open arched viaduct, an elevated circulation deck and a vaulted roof.
// All four corridors share one bay with an adjustable longitudinal scale.
function bridgeBay(m,h) {
  const bay=new Assembly('Abdullah • arched skybridges');
  const width=18, bayLength=12;
  bay.box(m.sand,width,.56,bayLength,0,h-.65,0);
  for(const s of [-1,1]) {
    const x=s*8.06;
    bay.box(m.grey,1.73,h,1.71,x,h/2,-6);
    bay.box(m.trim,1.95,.62,1.96,x,h-6.61,-6);
    bay.box(m.black,1.94,.94,2.09,x,.47,-6);
    // Curve a structural spandrel over the clear opening at grade.
    for(let i=0;i<14;i++) {
      const a=archPoint(i/7-1,5.22,h-6.35,5.18);
      const b=archPoint((i+1)/7-1,5.22,h-6.35,5.18);
      const block=stoneBlock([a,b,[b[0],h-.44],[a[0],h-.44]],-.71,.71);
      bay.add(i%2?m.sand:m.trim,block,x,0,0,PI/2);
    }
    bay.box(m.trim,.71,.44,12,s*8.87,h-.25,0);
    bay.box(m.sand,.54,1.16,12,x,h+.58,0);
    bay.box(m.trim,.71,.17,12,x,h+1.15,0);
    for(const z of [-6,0]) {
      bay.box(m.sand,.98,6.66,.94,x,h+3.32,z);
      bay.box(m.trim,1.29,.46,1.32,x,h+5.94,z);
    }
    bay.box(m.carved,1.02,.81,12,x,h+6.52,0);
    bay.box(m.trim,1.44,.24,12,x,h+6.99,0);
  }
  const vault=(radius,depth)=>new THREE.CylinderGeometry(radius,radius,depth,16,1,true,-1.08,2.16)
    .rotateX(-PI/2);
  bay.add(m.zinc,vault(9.28,12),0,h+2.57,0);
  bay.add(m.grey,vault(9.42,.35),0,h+2.57,-5.82);
  return bay;
}

function roofDetails(root,plan,m,elevation,colliders,roofFloors,wall) {
  const h=deckY-elevation;
  const small=copperDome(m,false),large=copperDome(m,true);
  const attic=atticBay(m),boxLight=penthouse(m),ridge=ridgeLight(m);
  const bridge=bridgeBay(m,h);
  const cap=new Assembly('Perimeter parapet coping');
  const fascia=new Assembly('Stone roof cornice');
  cap.box(m.trim,1,.18,.86,0,.09,0);
  fascia.box(m.grey,1,.35,.68,0,.17,0);
  fascia.box(m.trim,1,.18,.92,0,.43,0);
  const shade=[];
  // Coordinates of roof shadows are stored in world metres at build time.
  function footprint(f,w,d,height) {
    shade.push({corners:[f.at(-w/2,-d/2),f.at(w/2,-d/2),f.at(w/2,d/2),f.at(-w/2,d/2)],height});
  }
  function dome(part,p,r,y) {
    part.place(p,siteYaw,r,r,r,y);
    colliders.add(p,siteYaw,1.92*r,1.92*r,y-elevation,y-elevation+1.62*r);
    const corners=Array.from({length:24},(_,i)=>p.clone().addScaledVector(unit(TAU*i/24),r));
    shade.push({corners,height:r*.95});
  }
  // King Fahd: a single straight row of three fluted copper shells.
  for(const u of [-139,-104,-69]) dome(small,sitePoint(u,-156),11.6,deckY);

  // Two octagonal endpoints and a single continuous pitched light well.
  for(const u of [-121,256]) dome(large,sitePoint(u,165.5),19.45,deckY);
  for(let i=0;i<27;i++) {
    const p=sitePoint(-88+12*i,161.5);
    ridge.place(p,siteYaw,1,1,1,deckY);
  }
  // Solid gable returns close the first and last panes.
  const end=new Assembly("Mas'a • clerestory gables");
  end.add(m.sand,stoneBlock([[-4.48,2.78],[4.48,2.78],[.06,5.23],[-.06,5.23]],-.11,.11));
  for(const u of [-94,230]) end.place(sitePoint(u,161.5),siteYaw+PI/2,1,1,1,deckY);
  const ridgeFrame=frame(sitePoint(68,161.5),siteYaw);
  footprint(ridgeFrame,324,9.5,4.15);
  colliders.add(ridgeFrame.center,siteYaw,324,9.5,h,h+5.42);

  function deck(name,points,level,thickness,material=m.roof) {
    const mesh=new THREE.Mesh(slab(points,null,level,thickness,6),material);
    mesh.name=name;
    root.add(mesh);
    roofFloors.push(mesh);
  }
  // The stepped mass recedes from both the bridge mouths and the central
  // court. Each setback has its own cornice, E–W rows and walkable deck.
  const lower=trace([[152,-190],[175,-267],[255,-232],[331,-158],[371,-55],[371,90],
    [249,90],[249,62],[214,62],[214,29],[178,29],[178,-145]]);
  const upper=trace([[221,-195],[259,-181],[308,-139],[343,-55],[343,55],
    [273,55],[273,7],[222,7]]);
  const middle=sitePoint(290,-92);
  const lowerEdge=boundary(lower),upperEdge=boundary(upper);
  for(const [i,points] of [lower,upper].entries()) {
    const level=deckY+6*i;
    deck('King Abdullah • terrace '+(i+1),points,level+6,.45);
    shade.push({corners:points,height:6});
    for(let j=0;j<points.length;j++) {
      const f=runFrame(points[j],points[(j+1)%points.length]);
      const count=Math.max(1,Math.round(f.width/10));
      for(let k=0;k<count;k++) {
        attic.place(f.at(((k+.5)/count-.5)*f.width,0),f.yaw,f.width/(10*count),1,1,level);
      }
      colliders.add(f.center,f.yaw,f.width,1.4,level-elevation,level+6-elevation-.03);
    }
    for(let u=169;u<=360;u+=27) for(let v=-239;v<=86;v+=27) {
      const p=sitePoint(u,v);
      const clearance=upperEdge.distance(p.x,p.y);
      if(i===0 ? lowerEdge.distance(p.x,p.y)>-13.7 || clearance<13.7 :
         clearance> -13.7 || p.distanceTo(middle)<37) continue;
      boxLight.place(p,siteYaw,1,1,1,level+6);
      colliders.add(p,siteYaw,18,18,level+6-elevation,level+14-elevation);
      footprint(frame(p,siteYaw),18,18,6);
    }
  }
  dome(large,middle,21,deckY+12);

  // Walkable bridges start at the mosque roof and terminate at the
  // outer halls. Keep the centre of each mosque-side opening clear.
  for(const f of plan.bridges) {
    const count=Math.round(f.length/12),pitch=f.length/count;
    const rect=(w,a,b)=>[f.at(-w/2,a),f.at(w/2,a),f.at(w/2,b),f.at(-w/2,b)];
    const span=rect(18,0,f.length);
    const hall=rect(32,f.length,f.length+f.terminal);
    deck('Elevated arcade walkway',span,deckY,.41);
    deck('Abdullah • terminal roof',hall,deckY+9,.75);
    for(let i=0;i<count;i++) {
      bridge.place(f.at(0,(i+.5)*pitch),f.yaw,1,1,pitch/12,elevation);
      for(const side of [-1,1]) colliders.add(f.at(side*8.06,i*pitch),f.yaw,1.95,2.1,0,h);
    }
    for(const side of [-1,1]) {
      colliders.add(f.at(side*8.06,f.length/2),f.yaw,1.2,f.length,h,h+7);
      const p=f.at(side*9,0);
      fascia.place(p,f.yaw,1.6,1,1,deckY);
    }
    // Wall returns frame an opening at the mosque end of each bridge.
    for(const [x,w] of [[-6,6],[6,6]]) {
      const p=f.at(x,0);
      attic.place(p,f.yaw,w/10,1,1,deckY);
      colliders.add(p,f.yaw,w,1.36,h,h+6);
    }
    for(let i=0;i<4;i++) {
      const side=runFrame(hall[i],hall[(i+1)%4]);
      const n=Math.round(side.width/10);
      for(let j=0;j<n;j++) {
        wall.place(side.at(((j+.5)/n-.5)*side.width,0),side.yaw,side.width/n/10,
          (h+9)/wallHeight);
      }
      colliders.add(side.center,side.yaw,side.width,3.3,0,h+9.38);
      fascia.place(side.center,side.yaw,side.width,1,1,deckY+9);
    }
    plan.bridgeShadows.push({corners:span,height:h+10},{corners:hall,height:h+9});
  }
  for(const [a,b] of plan.runs) {
    const f=runFrame(a,b);
    cap.place(f.center,f.yaw,f.width,1,1,elevation+wallHeight+.22);
  }
  for(const assembly of [small,large,attic,boxLight,ridge,end,cap,fascia,bridge]) assembly.emit(root);
  return shade;
}
// Outside the retained Riwaq edge the architectural model shows a recessed
// rooftop gallery. Leave the Mas'a side open and keep the cross-aisles free.
function roofArcade(root,inner,m,shade,roofFloors,colliders,elevation) {
  const upper=new Assembly('Recessed rooftop arcade');
  const line=new Assembly('Courtyard perimeter inlay');
  const lintel=new Assembly('Rooftop gallery cornice');
  const vent=new Assembly('Fahd • recessed rectangular lights');
  upper.box(m.sand,.84,5.77,.92,0,2.88,0);
  upper.box(m.grey,1.16,.71,1.16,0,.36,0);
  upper.box(m.trim,1.42,.32,1.42,0,5.56,0);
  upper.box(m.carved,1.21,.87,1.21,0,4.97,0);
  line.box(m.grey,1,.032,.48,0,.016,0);
  line.box(m.trim,1,.038,.18,0,.019,.49);
  line.box(m.trim,1,.038,.18,0,.019,-.49);
  for(let i=0;i<12;i++) {
    const a=archPoint(i/6-1,4.97,5.7,2.56);
    const b=archPoint((i+1)/6-1,4.97,5.7,2.56);
    lintel.add(m.sand,stoneBlock([a,b,[b[0],8.81],[a[0],8.81]],-.48,.48));
  }
  lintel.box(m.grey,10,1.04,1.14,0,9.11,0);
  lintel.box(m.trim,10,.21,1.42,0,8.58,0);
  lintel.box(m.trim,10,.26,1.54,0,9.69,0);
  const parts=[],anchors=new Set(),h=deckY-elevation;
  for(let i=0;i<inner.length;i++) {
    const a=inner[i],b=inner[(i+1)%inner.length];
    const f=runFrame(a,b);
    line.place(f.center,f.yaw,f.width+.07,1,1,deckY);
    if(f.center.dot(east)>26) continue;
    const quad=[a.clone().multiplyScalar(1.075),a.clone().multiplyScalar(1.18),
      b.clone().multiplyScalar(1.18),b.clone().multiplyScalar(1.075)];
    parts.push(slab(quad,null,deckY+9.6,.98,5));
    shade.push({corners:quad,height:9.6});
    for(const s of [1.086,1.166]) {
      const center=f.center.clone().multiplyScalar(s);
      lintel.place(center,f.yaw,s*f.width/10,1,1,deckY);
      for(const p of [a,b]) {
        const key=inner.indexOf(p)+':'+s;
        if(anchors.has(key)) continue;
        anchors.add(key);
        const point=p.clone().multiplyScalar(s);
        upper.place(point,f.yaw,1,1,1,deckY);
        colliders.add(point,f.yaw,1.17,1.17,h,h+5.67);
      }
    }
  }
  const arcade=new THREE.Mesh(mergeGeometries(parts),m.sand);
  for(const part of parts) part.dispose();
  arcade.name='Gallery roof outside the Mataf';
  root.add(arcade);
  roofFloors.push(arcade);
  vent.box(m.shade,8.3,.56,11,0,.28,0);
  vent.box(m.trim,7.86,.48,10.6,0,.75,0);
  vent.box(m.glass,6.98,.22,9.67,0,.98,0);
  for(let j=-3;j<=3;j++) vent.box(m.ablaq,7.15,.09,.1,0,1.13,j*1.25);
  const clearance=boundary(inner.map(p=>p.clone().multiplyScalar(1.18)));
  for(const u of [-146,-125,-104,-83,-62,-41,-20]) {
    const p=sitePoint(u,-125);
    if(clearance.distance(p.x,p.y)<8) continue;
    vent.place(p,siteYaw,1,1,1,deckY);
    colliders.add(p,siteYaw,8.3,11,h,h+1.12);
    const v=frame(p,siteYaw);
    shade.push({corners:[v.at(-4,-5),v.at(4,-5),v.at(4,5),v.at(-4,5)],height:1.15});
  }
  for(const part of [upper,line,lintel,vent]) part.emit(root);
}

// Static contact and projected shadows on each roof datum. No additional
// shadow camera or per-frame iteration over the architecture is needed.
function roofShadows(root,floors,plan,shade,sun,elevation) {
  const cast=new V(-sun.x/sun.y,-sun.z/sun.y);
  const origin=sitePoint(100,-50),extent=860;
  const faces=[];
  const map=texture(2048,(ctx,n)=>{
    ctx.translate(n/2,n/2);
    ctx.scale(n/extent,n/extent);
    ctx.translate(-origin.x,-origin.y);
    function fill(polygon) {
      ctx.beginPath();
      for(const v of polygon) ctx.lineTo(v.x,v.y);
      ctx.closePath();
      ctx.fill();
    }
    function project(a,b,h) {
      fill([a,b,b.clone().addScaledVector(cast,h),a.clone().addScaledVector(cast,h)]);
    }
    ctx.fillStyle='#292a36';
    for(const {corners,height} of shade) {
      for(let i=0;i<corners.length;i++) project(corners[i],corners[(i+1)%corners.length],height);
    }
    for(const g of plan.gates) project(g.at(-18,-11),g.at(18,-11),elevation+36-deckY);
    for(const tower of plan.towers) {
      const tangent=new V(-cast.y,cast.x).normalize();
      const at=(h,x)=>tower.center.clone().addScaledVector(cast,h).addScaledVector(tangent,x);
      for(const [a,b,w] of [[0,19,6],[19,tower.height-30,3.9],[tower.height-30,tower.height-17,1.26]]) {
        fill([at(a,-w),at(a,w),at(b,w),at(b,-w)]);
      }
    }
  });
  // Sample only the top triangles to avoid darkening the soffits below.
  for(const [i,mesh] of floors.slice(0,3).entries()) {
    const geometry=mesh.geometry;
    const pos=geometry.attributes.position;
    const top=deckY+i*6;
    for(let k=0;k<geometry.index.count;k+=3) {
      const tri=[0,1,2].map(j=>geometry.index.getX(k+j));
      if(tri.some(v=>abs(pos.getY(v)-top)>.001)) continue;
      for(const v of tri) faces.push(pos.getX(v),top+.02,pos.getZ(v));
    }
  }
  const geometry=new THREE.BufferGeometry(),coords=[];
  for(let i=0;i<faces.length;i+=3) coords.push(.5+(faces[i]-origin.x)/extent,.5-(faces[i+2]-origin.y)/extent);
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(faces,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(coords,2));
  const overlay=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({map,transparent:true,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,depthWrite:false,opacity:.38}));
  overlay.name='Roof and lantern shadows';
  root.add(overlay);
}

export function buildMinarets(scene,world,riwaq,sunDirection,hallModels) {
  const plan=sitePlan();
  const root=new THREE.Group();
  root.name='Outer sanctuary';
  const m=materials(scene,riwaq);
  const {edge,elevation}=terraceEdge(scene);
  const inner=riwaq.roofEdge;
  if(riwaq.roofHeight!==deckY) throw new Error('Riwaq and wing roof datums differ.');
  const piazza=boundary(plan.plaza);
  plan.bridgeShadows=[];
  const bounds=new THREE.Box2().setFromPoints(piazza.points);
  const colliders=spatialIndex(piazza,elevation);
  const paving=world.walkableFloors.find(mesh=>mesh.name==='Marble landings').material;
  // Same slabs throughout. Only the finish along the King Abdullah nave varies.
  const floor=new THREE.Mesh(slab(piazza.points,edge,elevation,5.9),
    walkedAvenue(paving,{along:north,across:east,reach:[NAVE.from,NAVE.to],half:11.1}));
  floor.name='Veined marble outer piazza';
  root.add(floor);
  // The nave vault rises through this opening into the hollow storey above.
  const naveHole=trace([[NAVE.from,-NAVE.half],[NAVE.to,-NAVE.half],[NAVE.to,NAVE.half],[NAVE.from,NAVE.half]]);
  const roof=new THREE.Mesh(slab(plan.outline,inner,deckY,.46,6,naveHole),m.roof);
  roof.name='Outer passage roof';
  roof.userData.covered=naveHole.map(p=>[p.x,p.y]);
  root.add(roof);
  const roofFloors=[roof];
  const wall=facadeBay(m);
  const shade=roofDetails(root,plan,m,elevation,colliders,roofFloors,wall);
  roofArcade(root,inner,m,shade,roofFloors,colliders,elevation);
  roofShadows(root,roofFloors,plan,shade,sunDirection,elevation);
  root.add(plazaShadows(floor,plan,sunDirection,1536));
  const architecture=new THREE.Group();
  architecture.name='Portals, perimeter and minarets';
  architecture.position.y=elevation;
  root.add(architecture);
  const halls=buildExpansionHalls({Assembly,archPoint,stoneBlock,archivolt,lancet,hallModels,
    plan,sitePoint,siteYaw,trace,boundary,frame,riwaq,architecture,colliders,deckY,base:m,edge,naveHole,
    pockets(list) { roof.geometry.dispose();roof.geometry=slab(plan.outline,inner,deckY,.46,6,naveHole,list); }});
  const portal=portalBay(m),lamp=gateLamp(m),crest=crenellation(m);
  const base=towerBase(m),tier=balcony(m),body=shaft(m),finial=crown(m);
  const uplights=new Assembly('Gates and minarets • '+UPLIGHTS);
  uplight(uplights);
  const assemblies=[uplights,portal,lamp,wall,crest,base,tier,body,finial,
    ...buildGateDetails({Assembly,plan,m,architecture,colliders})];
  for(const gate of plan.gates) {
    for (const x of [-gateBay,0,gateBay]) {
      const center=gate.at(x,0);
      portal.place(center,gate.yaw);
      lamp.place(center,gate.yaw);
      colliders.add(gate.at(x,-5.67),gate.yaw,gateBay,11.57,5.3,35.8);
      for(let i=0;i<12;i++) crest.place(gate.at(x+(i-5.5)*.9,.44),gate.yaw,1,1,1,35.76);
    }
    for(const x of [-1.5,-.5,.5,1.5]) {
      colliders.add(gate.at(x*gateBay,-5.15),gate.yaw,3.22,13,-3,5.4);
    }
  }
  // Larger fittings graze the plinths. Smaller pairs mark the gate columns.
  for(const gate of plan.gates) {
    for(const x of [-15.31,-6.29,-4.51,4.51,6.29,15.31]) uplights.place(gate.at(x,1.62),gate.yaw);
    for(const side of [-1,1]) {
      const at=(x,z)=>gate.at(side*towerX+x,z-6);
      for(const x of [-4.2,-1.4,1.4,4.2]) uplights.place(at(x,7.68),gate.yaw,1.6,1.6,1.6);
      // The hall linings and their sconces now cover the inner returns.
    }
  }
  for(const [a,b] of plan.runs) {
    const delta=b.clone().sub(a);
    const yaw=Math.atan2(delta.y,-delta.x);
    const count=Math.max(1,Math.round(delta.length()/10));
    const width=delta.length()/count;
    for(let i=0;i<count;i++) {
      const center=a.clone().lerp(b,(i+.5)/count);
      wall.place(center,yaw,width/10);
      halls.wall(center,yaw,width);
      const local=frame(center,yaw);
      uplights.place(local.at(0,2.15),yaw);
      for(let j=0;j<11;j++) {
        crest.place(local.at((j-5)*width/11,1.1),yaw,width/10,1,1,20.2);
      }
    }
    const center=a.clone().lerp(b,.5);
    colliders.add(center,yaw,delta.length()+.32,3.42,-3,wallHeight+.25);
  }
  for(const tower of plan.towers) {
    const {center,yaw,height}=tower;
    const lower=39.87,stem=lower+11.38;
    const dome=height-13;
    const upper=dome-11.38*.812;
    base.place(center,yaw);
    tier.place(center,yaw,1,1,1,lower);
    body.place(center,yaw,1,(upper-stem)/26,1,stem);
    tier.place(center,yaw,.812,.812,.812,upper);
    finial.place(center,yaw,1,1,1,dome);
    colliders.add(center,yaw,11.95,14.17,-3,36.3);
    colliders.add(center,yaw,8.3,8.3,36.3,dome+5);
    for(const h of [lower,upper]) {
      const r=h===lower?13.4:10.85;
      colliders.add(center,yaw,r,r,h+1,h+(h===lower?10.5:8.55));
    }
    for(const side of [-1,1]) {
      for(let i=0;i<13;i++) crest.place(tower.at((i-6)*.89,side*6.65),yaw,1,1,1,36.1);
      for(let i=0;i<14;i++) crest.place(tower.at(side*5.64,(i-6.5)*.89),yaw+PI/2,1,1,1,36.1);
    }
  }
  passageStructure(plan,inner,m,colliders,assemblies,halls);
  const hallCarpet=halls.finish();
  groundStone(architecture,new Set(['Zone 1 • marble columns and luminous capitals',
    'Zone 1 • monumental nave piers and luminous capitals','Zone 1 • nave marble pillars','Zone 1 • side aisle marble pillars','Zone 1 • nave focal arches',
    'Zone 1 • carved pointed arches','Zone 1 • projecting corner piers','Zone 1 • mashrabiya wall bays','Zone 1 • bronze doorway bays',
    'Zone 1 • Mataf-side gallery wall','Zone 1 • inner entrance arches',
    'Zone 1 • portal linings']),[elevation],[elevation+7.44,elevation+15.84]);
  for(const assembly of assemblies) assembly.emit(architecture);
  groundStone(architecture,new Set(['Marble passage supports','Grey marble perimeter bays',
    'Square breccia minaret plinths','Ablaq portals • upper lancets and screens']),
    [elevation],[elevation+15.3,elevation+16.56]);
  // Layer 3 is already visible to both player cameras and omitted from
  // the Mataf mirror. Keep roof ornaments out of that second render pass.
  const reflected=new Set(['Square breccia minaret plinths','Open octagonal minaret balconies',
    'Ribbed cupolas and golden crescent finials','Fluted white marble shafts','Outer passage roof',
    'Recessed rooftop arcade','Rooftop gallery cornice','Gallery roof outside the Mataf']);
  root.traverse(node=>{
    if(node.isMesh && node!==floor && node!==hallCarpet && !roofFloors.includes(node) && !reflected.has(node.name)) node.layers.set(3);
  });
  scene.add(root);
  return {root,bounds,walkableFloors:[floor,hallCarpet],roofFloors,constrain:colliders.constrain,
    piazza,footprint:plan.outline,bridges:plan.bridges,
    gates:plan.gates,towers:plan.towers,elevation};
}
