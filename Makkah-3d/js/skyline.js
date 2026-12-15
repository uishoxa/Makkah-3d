import * as THREE from 'three';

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
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  if (repeat) map.wrapS = map.wrapT = THREE.RepeatWrapping;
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
    granite:standard(0x584a48), bronze:standard(0x78513a,{metalness:.26,envMap,roughness:.46}),
    dark:standard(0x172e36), pale:standard(0xeeeae2),
    blue:standard(0x145572,{roughness:.2,metalness:.46,envMap,envMapIntensity:.72}),
    glass:standard(0xc4edff,{map:glazingMap(false),roughness:.2,metalness:.4,envMap,envMapIntensity:.45}),
    archGlass:standard(0x196078,{roughness:.15,metalness:.48,envMap,envMapIntensity:.55}),
    gold:standard(0xffc657,{metalness:.91,roughness:.215,envMap,envMapIntensity:1.15}),
    jewel:standard(0xeafffd,{map:enamel,roughness:.31,metalness:.35,envMap,envMapIntensity:.39}),
    warm:new THREE.MeshBasicMaterial({color:0xffdf97,toneMapped:false}),
    clock:standard(0xffffff,{map:dial,emissiveMap:dial,emissive:0xfff1d2,emissiveIntensity:.34}),
    calligraphy:standard(0xffffff,{map:script,emissiveMap:script,emissive:0xfff1d2,emissiveIntensity:.12,metalness:.24,envMap,roughness:.36}),
    urban:standard(0xffffff,{map:glazingMap(true),roughness:.81}),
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
  emit(root) {
    const group=new THREE.Group();
    group.name=this.name;
    for(const {key,material,matrices,colors} of this.groups.values()) {
      const mesh=new THREE.InstancedMesh(this.shapes.get(key),material,matrices.length);
      mesh.name=this.name+' • '+key;
      matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));
      colors.forEach((color,i)=>mesh.setColorAt(i,color));
      mesh.computeBoundingSphere();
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

function podium(kit,m) {
  kit.origin();
  kit.box(m.ochre,0,35,-31,299,84,149);
  kit.box(m.sand,0,35,67,108,83,58);
  // Glazed return elevations continue around the service side of the podium.
  kit.panes(m.glass,0,36,-31,299.5,59,149.6);
  for(const side of [-1,1]) {
    for(let i=-7;i<=7;i++) kit.box(m.sand,side*150,36,-31+i*10,2,62,2.46);
    for(let i=-14;i<=14;i++) kit.box(m.sand,i*10,36,side*74.9-31,2.46,62,2);
  }
  for(const y of [6,22,51,66,75]) kit.box(m.light,0,y,-31,303,1.53,153);
  function frontage(width,front,count) {
    const pitch=width/count;
    kit.box(m.sand,0,37,front-.8,width,78,1.6);
    for(let i=0;i<count;i++) {
      const x=-width/2+(i+.5)*pitch;
      arch(kit,m,x,.56,front+.01,pitch*.81,18.1);
      kit.panes(m.glass,x,35.7,front+.2,pitch*.61,27.5,1);
      arch(kit,m,x,50.8,front+.08,pitch*.78,12.81);
      for(const side of [-1,1]) arch(kit,m,x+side*pitch*.211,65,front+.1,pitch*.359,7.36);
      for(const side of [-1,1])
        kit.box(m.light,x+side*pitch*.334,35.66,front+.65,.41,28.6,.87);
      kit.box(m.granite,x,1.18,front+.18,pitch,2.36,.66);
      kit.box(m.ochre,x,42.38,front+.35,pitch*.77,.95,1.04);
    }
    for(const y of [19.15,20.33,49.98,64.1,73.35,75.44]) {
      kit.box(m.light,0,y,front+.19,width+.66,.79,2.16);
      kit.box(m.bronze,0,y-.54,front+.22,width+.76,.16,2.24);
    }
  }
  frontage(108,PODIUM_FRONT,10);
  // The side elevations follow the two splayed arms of the concave forecourt.
  for(const sign of [-1,1]) {
    const yaw=-sign*.32;
    kit.origin(sign*101,0,111.48,yaw);
    kit.box(m.sand,0,35,-57.5,100,82,115);
    frontage(100,0,9);
    kit.origin(sign*101,0,111.48,yaw);
    for(const side of [-1,1]) {
      kit.panes(m.glass,side*50,41,-56.5,.43,57,102);
      for(let j=0;j<10;j++) kit.box(m.sand,side*50,42,-5.8-11*j,1.08,59,1.8);
    }
  }
  kit.origin();
  const z=PODIUM_FRONT+3;
  kit.box(m.granite,0,37.8,z,49,75.6,5.5);
  for(const x of [-22,-11.4,11.4,22]) {
    kit.box(m.ochre,x,37.95,z+2.87,.69,75.9,.6);
    kit.box(m.light,x,37.84,z+3.24,.26,75.68,.29);
  }
  for(const sign of [-1,1]) {
    const x=sign*16.74;
    arch(kit,m,x,.44,z+2.77,9.2,18.24,m.ochre);
    kit.panes(m.glass,x,40.45,z+2.88,7.5,39.6,.89);
    for(const h of [21.12,36.07,60.21]) kit.box(m.light,x,h,z+3.43,9,.68,1.06);
    arch(kit,m,x,62.12,z+2.82,7.29,9.73);
  }
  kit.panes(m.glass,0,44,z+2.93,20.4,18,.82);
  for(let i=-2;i<=2;i++) {
    arch(kit,m,i*4.13,51.7,z+2.81,4.07,10.86);
    arch(kit,m,i*4.13,63.54,z+2.81,4.07,8.84);
  }
  for(const y of [32.1,33.17,46.2,61.78,72.82]) {
    kit.box(m.ochre,0,y,z+3.58,21.32,.45,1.46);
    kit.box(m.light,0,y+.29,z+3.61,21.41,.16,1.48);
  }
  kit.box(m.jewel,0,48.01,z+3.63,20.6,2.83,1);
  kit.box(m.gold,0,49.54,z+3.67,21.15,.27,1.28);
  arch(kit,m,0,0,z+2.94,19.84,30.67,m.bronze);
  for(let i=-3;i<=3;i++) {
    kit.box(m.light,i*2,20.4,z+3.84,.09,12-abs(i)*1.28,.1);
  }
  kit.box(m.dark,0,6.9,z+3.92,16.18,13.8,.67);
  for(let i=-2;i<=2;i++) {
    kit.box(m.archGlass,i*3.09,5.32,z+4.41,2.9,10.64,.25);
    kit.box(m.bronze,i*3.09,2.55,z+4.63,3.05,5.1,.23);
    for(const side of [-1,1]) {
      kit.box(m.dark,i*3.09+side*.711,2.59,z+4.81,1.32,4.62,.13);
      kit.box(m.gold,i*3.09+side*.19,2.25,z+4.94,.048,1.33,.069);
    }
    kit.box(m.gold,i*3.09,7.84,z+4.6,.095,5.48,.2);
  }
  for(const x of [-9.32,9.32]){
    kit.box(m.granite,x,6.62,z+5.65,1.54,13.24,4.66);
    kit.box(m.gold,x,6.68,z+8.02,.38,12.44,.12);
    for(const y of [.68,1.34,11.93,12.8]) kit.box(m.ochre,x,y,z+5.65,1.95,.53,5.01);
  }
  kit.box(m.bronze,0,13.91,z+6.28,20.17,1.18,6.6);
  kit.box(m.gold,0,14.38,z+6.35,20.35,.15,6.75);
  for(const x of [-7,0,7]) {
    kit.drum(m.bronze,x,z+7.22,9.31,13.67,.087,.087);
    kit.ball(m.warm,x,9.3,z+7.22,.67);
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
      shaft(kit,m,w,d,75,h-8.6,6,m.sand);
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

function clockTower(kit,m) {
  kit.origin();
  shaft(kit,m,72,71,75,362,9,m.sand);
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
      arch(kit,m,x,364,36.41,6.33,28.66,m.ochre);
      kit.box(m.gold,x,393.15,37.32,1.12,2.93,2.01);
      kit.box(m.sand,x,390.29,37.03,2.11,7.76,4.05,0,0,.29);
      kit.box(m.warm,x,397.29,40.09,4.6,.4,.4);
    }
    kit.box(m.gold,0,CLOCK_CENTER,29.7,50.42,50.42,1.46);
    kit.box(m.ochre,0,CLOCK_CENTER,30.5,48.89,48.89,.81);
    for (const x of [-1,1]) {
      kit.box(m.gold,x*24.15,CLOCK_CENTER,31.21,.73,49.26,.53);
      kit.box(m.gold,0,CLOCK_CENTER+x*24.15,31.21,49.26,.73,.53);
      const a=x*20.42;
      kit.box(m.gold,a,CLOCK_CENTER+19.8,31.15,3.44,3.44,.39,0,PI/4);
      kit.box(m.gold,a,CLOCK_CENTER-19.8,31.15,3.44,3.44,.39,0,PI/4);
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
  kit.drum(m.blue,0,0,505,517,13,16.22);
  kit.drum(m.blue,0,0,517,531,16.22,10.73);
  kit.drum(m.gold,0,0,530,533,11.39,10.68);
  kit.drum(m.blue,0,0,532,570,6.7,4.13,12);
  for(let i=0;i<12;i++) {
    const a=i*PI/6;
    const v=(r,h,delta=0)=>new THREE.Vector3(r*sin(a+delta),h,r*cos(a+delta));
    for(const sign of [-1,1]) {
      kit.rod(m.gold,v(13.72,504),v(16.88,517,sign*PI/12),.75);
      kit.rod(m.gold,v(16.88,517,sign*PI/12),v(10.7,531),.76);
    }
    kit.rod(m.gold,v(10,532),v(5.67,569),1.12);
    kit.rod(m.gold,v(6.71,571),v(3.06,579),1.59);
  }
  for(const [h,r] of [[534,10.6],[543,9.45],[563,6.91],[569,7.18],[572,6.6]]) {
    kit.drum(m.gold,0,0,h,h+1.69,r,r);
  }
  kit.drum(m.gold,0,0,572,579,3.74,2.71);
  kit.add('golden crescent',crescent,m.gold,0,CLOCK_HEIGHT,0);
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
    for(let j=0;j<4;j++) {
      const h=[151,179,128,99][j];
      kit.origin(sign*(139+j*62),0,-26-j*18,-sign*.23);
      terrace(69,79,42);
      shaft(kit,m,46,58,40,h,6,j%2?m.ochre:m.sand);
      kit.box(m.light,0,h,0,51,3.2,62);
      kit.box(m.ochre,0,h+6,0,37,9.4,45);
    }
  }
  kit.origin();
  kit.panes(m.glass,0,188,0,42,12,25);
  for(const y of [181,195])kit.box(m.light,0,y,0,43,2.2,26);
  kit.emit(district);
  return district;
}

// Bake the long shadows into one transparent decal. This leaves the live
// directional shadow map concentrated on the moving cloth at the Kaaba.
function pavementShade(root,poles,sun) {
  const c=cos(root.rotation.y),s=sin(root.rotation.y);
  const dx=-(c*sun.x-s*sun.z)/sun.y,dz=-(s*sun.x+c*sun.z)/sun.y;
  const map=paint(1536,1024,ctx=>{
    ctx.scale(8,8);
    ctx.translate(96,-80);
    for(const [x,z] of poles) {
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
      const front=abs(x)<25?102:97+max(0,abs(x)-53)*Math.tan(.32);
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

function plaza(root,m,sun,gateRadius) {
  const inlay=new Kit('Dark marble paths and geometric inlays');
  const lights=new Kit('Multi-lamp piazza poles');
  const poles=[];
  // The level plaza begins at gate-relative distance 0. The top of each
  // stone strip is just 9 mm above the shared Stage 4 walking plane.
  const start=ABRAJ_RADIUS-gateRadius-4;
  const end=PODIUM_FRONT+4;
  const strip=(x,z,w,d,angle=0)=>inlay.box(m.plaza,x,.004,z,w,.01,d,angle);
  for(const side of [-1,1]) {
    for(const x of [8.6,9.1,24,25.2,48,48.6]) {
      const stop=x<24?end+5:end+20;
      strip(side*x,(start+stop)/2,x===24?.46:.16,start-stop);
    }
    for(let j=0;j<4;j++) {
      const x=side*24.62, z=start-11-j*18;
      for(const a of [0,PI/4]) {
        for(const s of [-1,1]) {
          strip(x+s*1.9*cos(a),z-s*1.9*sin(a),.188,3.96,a);
          strip(x+s*1.9*sin(a),z+s*1.9*cos(a),3.96,.188,a);
        }
      }
    }
    for(const x of [15,40]) for(let i=0;i<3;i++) {
      const z=start-13-i*26;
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
        lights.drum(m.warm,dx,dz,13.24,14.19,.293,.403,8);
        lights.drum(m.dark,dx,dz,14.19,14.51,.5,.062,8);
        lights.ball(m.gold,dx,14.53,dz,.089);
      }
      lights.ball(m.warm,0,13.81,0,.466);
      lights.drum(m.bronze,0,0,14.2,14.67,.48,.045,8);
    }
  }
  for(const z of [123,137,153,169,185]) strip(0,z,96,.128);
  inlay.emit(root);
  lights.emit(root).add(pavementShade(root,poles,sun));
  return poles;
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
      const front=abs(x)<=25?PODIUM_FRONT+(abs(x)<10.5?11.16:5.9):PODIUM_FRONT+max(0,abs(x)-53)*Math.tan(.32)+1.3;
      z=max(z,front+radius);
    }
    if(!flying || y<14.7) {
      for(const [px,pz] of poles) {
        const offsetX=localX-px,offsetZ=z-pz;
        const distance=hypot(offsetX,offsetZ);
        if(distance>=radius+.72) continue;
        const scale=(radius+.72)/max(distance,.00001);
        localX=px+(distance<.00001?radius+.72:offsetX*scale);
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
  podium(kit,m);
  hotels(kit,m);
  clockTower(kit,m);
  kit.emit(abraj);
  const update=clockHands(abraj);
  const poles=plaza(abraj,m,sun,south.center.length());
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
  valley.traverse(node=>node.layers.set(2));
  scene.add(abraj,omar,valley);
  return {abraj,omar,valley,buildings,update,constrain:plazaCollision(abraj,poles)};
}
