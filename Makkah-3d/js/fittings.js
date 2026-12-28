import * as THREE from 'three';
import { configure, metal, relief } from './textures.js';
import { finishInstances } from './instances.js';

// Small furnishings shared by the galleries, prayer halls, gates and podium.
// Each builder writes metre-scale geometry into any part collector with an
// add(material, geometry, x, y, z) method. Origins are at floor level and +Z
// is the side in use. The caller owns placement, batching and collision.
const { PI, sin, cos } = Math;
const WALNUT=0x6b3d20, OAK=0x8a552d, GREEN=0x0b4a33, BURGUNDY=0x5e1420;
const PAGE=0xf2e6c8, GILT=0xd9a94c;

export const SHELF = Object.freeze({width:1.72, depth:.38, height:.98});
export const RAHAL = Object.freeze({width:.40, depth:.30, height:.33});
export const DISPENSER = Object.freeze({width:1.42, depth:.56, height:1.52});

function tinted(geometry, color) {
  const c=new THREE.Color(color), n=geometry.attributes.position.count;
  const rgb=new Float32Array(n*3);
  for (let i=0;i<n;i++) c.toArray(rgb,i*3);
  return geometry.setAttribute('color',new THREE.BufferAttribute(rgb,3));
}
function plank(part, m, color, w, h, d, x, y, z) {
  part.add(m.wood,tinted(new THREE.BoxGeometry(w,h,d),color),x,y,z);
}
function lathe(profile, segments) {
  return new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),segments);
}

// Vertex tint keeps timber, bindings, page edges and gilt in one draw call.
export function woodFinishes() {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#57301a';
  ctx.fillRect(0,0,256,256);
  for (const [color,width] of [['#331a0d',13],['#a4693a',7],['#c98c53',2]]) {
    ctx.strokeStyle=color;
    ctx.lineWidth=width;
    for (let i=0;i<=2;i++) for (let j=0;j<=2;j++) {
      ctx.save();
      ctx.translate(i*128,j*128);
      for (let k=0;k<2;k++) {
        ctx.strokeRect(-39,-39,78,78);
        ctx.rotate(PI/4);
      }
      ctx.beginPath();
      ctx.arc(0,0,16,0,2*PI);
      ctx.moveTo(55,0); ctx.lineTo(73,0);
      ctx.moveTo(0,55); ctx.lineTo(0,73);
      ctx.stroke();
      ctx.restore();
    }
  }
  const map=configure(new THREE.CanvasTexture(canvas));
  map.name='Carved walnut';
  return {
    wood:new THREE.MeshStandardMaterial({vertexColors:true,roughness:.56}),
    carvedWood:new THREE.MeshStandardMaterial({map,...relief(map,2.6),roughness:.66})
  };
}

function carved(part, m, w, h, x, y, z, yaw=0) {
  const geometry=new THREE.PlaneGeometry(w,h), uv=geometry.attributes.uv;
  for (let i=0;i<4;i++) uv.setXY(i,uv.getX(i)*w/.29,uv.getY(i)*h/.29);
  part.add(m.carvedWood,geometry.rotateY(yaw),x,y,z);
}

// A low two-tier bookcase. Spines alternate in short runs of each binding.
export function quranShelf(part, m) {
  const w=SHELF.width, d=.34;
  plank(part,m,WALNUT,w,.07,d-.03,0,.035,0);
  plank(part,m,WALNUT,w,.82,.018,0,.45,-d/2+.009);
  for (const y of [.13,.485]) plank(part,m,OAK,w-.09,.028,d-.03,0,y,.005);
  plank(part,m,OAK,w+.06,.036,d+.04,0,.866,0);
  plank(part,m,WALNUT,w,.075,.022,0,.915,-d/2+.012);
  for (const side of [-1,1]) {
    plank(part,m,WALNUT,.045,.80,d,side*(w/2-.0225),.45,0);
    carved(part,m,d-.05,.70,side*(w/2+.004),.46,0,side*PI/2);
    plank(part,m,OAK,.062,.09,.062,side*(w/2-.031),.925,-d/2+.031);
  }
  carved(part,m,w-.12,.062,0,.0855,d/2-.009);
  for (const [tier,base] of [.144,.499].entries()) {
    for (let i=0;i<23;i++) {
      const x=(i-11)*.0692;
      const h=.246+.017*((i*7+tier*3)%4), burgundy=(Math.floor(i/4)+tier)%2===1;
      const z=.062-.006*((i*5)%3), y=base+h/2;
      plank(part,m,burgundy?BURGUNDY:GREEN,.0615,h,.175,x,y,z);
      const pages=new THREE.PlaneGeometry(.047,.155).rotateX(-PI/2);
      part.add(m.wood,tinted(pages,PAGE),x,base+h+.0012,z-.004);
      for (const t of [.17,.79]) part.add(m.wood,tinted(new THREE.PlaneGeometry(.0615,.010),GILT),x,base+h*t,z+.0889);
    }
  }
}

// Interlocked boards form the folding X. The reader sits on +Z, so the
// open mushaf slopes down to its spine from the left and right.
export function rahal(part, m, burgundy=false) {
  const tilt=.68, joint=.165, cover=burgundy?BURGUNDY:GREEN;
  for (const side of [-1,1]) {
    const board=(material,geometry,along,above,z=0)=>{
      geometry.rotateZ(side*tilt);
      part.add(material,geometry,side*(along*cos(tilt)-above*sin(tilt)),joint+along*sin(tilt)+above*cos(tilt),z);
    };
    const timber=(color,l,t,d,along,above,z=0)=>board(m.wood,tinted(new THREE.BoxGeometry(l,t,d),color),along,above,z);
    timber(WALNUT,.245,.017,.27,.122,0);
    // Two fingers pass between the opposite board below the hinge.
    for (const z of side>0?[-.099,.033]:[-.033,.099]) timber(WALNUT,.245,.017,.064,-.122,0,z);
    const face=new THREE.PlaneGeometry(.205,.225).rotateX(PI/2), uv=face.attributes.uv;
    for (let i=0;i<4;i++) uv.setXY(i,uv.getX(i)*.7,uv.getY(i)*.77);
    board(m.carvedWood,face,.128,-.0105);
    timber(cover,.166,.007,.242,.105,.0125);
    timber(PAGE,.150,.019,.222,.103,.0255);
    // A gilt ruled frame around the plain page.
    for (const z of [-.094,.094]) timber(GILT,.118,.0016,.0028,.103,.0358,z);
    for (const x of [.044,.162]) timber(GILT,.0028,.0016,.188,x,.0358);
  }
  part.add(m.wood,tinted(new THREE.CylinderGeometry(.0125,.0125,.278,8).rotateX(PI/2),OAK),0,joint,0);
}

// Plumbed station. Taps drain into a grated basin with clean cups to both
// sides. The existing four-barrel carts are separate assemblies.
export function zamzamDispenser(part, m) {
  const box=(mat,w,h,d,x,y,z)=>part.add(mat,new THREE.BoxGeometry(w,h,d),x,y,z);
  box(m.rubber,1.24,.08,.33,0,.04,-.02);
  box(m.steel,1.34,.71,.40,0,.435,0);
  for (const x of [-.335,.335]) {
    box(m.steel,.635,.60,.016,x,.44,.207);
    box(m.brass,.018,.17,.026,x-Math.sign(x)*.26,.55,.226);
  }
  box(m.chrome,1.40,.05,.52,0,.815,.055);
  box(m.brass,1.41,.014,.53,0,.784,.055);
  box(m.rubber,.82,.012,.25,0,.842,.155);
  for (let i=0;i<14;i++) box(m.chrome,.012,.012,.25,(i-6.5)*.058,.851,.155);
  box(m.steel,1.34,.48,.17,0,1.08,-.115);
  box(m.steel,1.42,.20,.34,0,1.41,-.03);
  for (const y of [1.306,1.514]) box(m.brass,1.43,.016,.35,0,y,-.03);
  part.add(m.plaque,new THREE.PlaneGeometry(.56,.165),0,1.41,.1425);
  for (const x of [-.27,0,.27]) {
    part.add(m.brass,lathe([[0,0],[.036,0],[.036,.012],[.018,.02],[.018,.10],[0,.10]],12).rotateX(PI/2),x,1.10,-.031);
    part.add(m.brass,new THREE.CylinderGeometry(.013,.016,.075,10),x,1.064,.058);
    part.add(m.brass,new THREE.CylinderGeometry(.007,.007,.05,8),x,1.139,.052);
    box(m.brass,.085,.012,.017,x,1.166,.052);
  }
  for (const side of [-1,1]) for (const offset of [0,.115]) {
    const x=side*(.475+offset);
    part.add(m.cup,new THREE.CylinderGeometry(.034,.040,.29,10),x,1.05,.032);
    for (let j=0;j<6;j++) part.add(m.cup,new THREE.CylinderGeometry(.0415,.0415,.006,10,1,true),x,.914+j*.034,.032);
    for (const y of [.955,1.16]) part.add(m.chrome,new THREE.TorusGeometry(.048,.0045,4,12).rotateX(PI/2),x,y,.032);
    part.add(m.chrome,new THREE.CylinderGeometry(.049,.049,.008,16),x,.888,.032);
  }
}

// One pair of finishes serves every outdoor batch. The raised bezel holds
// the shallow glass dome at least 20 mm clear of the paving, which avoids
// depth fighting from the aerial cameras. The wash is a single soft panel
// just in front of the lit stone. It stands in for a light, casts nothing
// and is hidden by day. js/atmosphere.js sets both by lighting preset.
export const UPLIGHTS = 'recessed uplights';
let lamps;
function washMap() {
  const w=64, h=128, canvas=document.createElement('canvas');
  canvas.width=w;
  canvas.height=h;
  const ctx=canvas.getContext('2d'), image=ctx.createImageData(w,h);
  for (let y=0,i=0;y<h;y++) for (let x=0;x<w;x++,i+=4) {
    const t=(h-1-y)/(h-1), u=(x+.5)/w*2-1;
    // A narrow throat spreads as the energy falls towards the top.
    const spread=.13+.72*Math.pow(t,.7);
    const edge=Math.max(0,1-u*u), beam=Math.exp(-u*u/(spread*spread)*1.7);
    const fall=Math.pow(1-t,1.7)*Math.min(1,t*18)*(.35+.65*Math.exp(-3*t));
    const value=255*fall*beam*edge;
    image.data.set([value,value,value,255],i);
  }
  ctx.putImageData(image,0,0);
  return configure(new THREE.CanvasTexture(canvas),false,false);
}
export function uplightFinishes() {
  return lamps ??= {
    wash:new THREE.MeshBasicMaterial({name:'Uplight wash',color:0xffb765,map:washMap(),
      transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false,fog:false}),
    bezel:new THREE.MeshStandardMaterial({name:'Brushed uplight bezel',color:0x8f9396,...metal(.33,.94)}),
    lens:new THREE.MeshBasicMaterial({name:'Uplight lens',color:0xffd9a0,toneMapped:false,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
  };
}
export const uplightBezel=()=>lathe([[.108,.010],[.112,.032],[.128,.038],[.158,.032],[.178,0]],16);
export const uplightLens=()=>lathe([[.111,.022],[.098,.041],[.066,.056],[0,.063]],16);
// Unit height. Place it WASH_OFFSET behind the fitting, towards the wall.
export const uplightWash=()=>new THREE.PlaneGeometry(1.7,1).translate(0,.5,0);
export const WASH_OFFSET=-.42;
export function uplight(part, height=4.2) {
  const m=uplightFinishes();
  part.add(m.bezel,uplightBezel(),0,0,0);
  part.add(m.lens,uplightLens(),0,0,0);
  part.add(m.wash,uplightWash().scale(1,height,1),0,.03,WASH_OFFSET);
}

// Posts at each [x, z] point, with a sagging cord on every span. Returns one
// batch per finish. Span scale changes only the chord, so the sag is constant.
export const STANCHION_HEIGHT=.94;
export function stanchions(parent, runs, brass, cordMaterial) {
  const spans=runs.flatMap(({points,closed})=>
    points.slice(closed?0:1).map((b,i)=>closed ? [b,points[(i+1)%points.length]] : [points[i],b]));
  const posts=runs.flatMap(run=>run.points);
  const post=lathe([[0,0],[.162,0],[.165,.012],[.150,.026],[.085,.040],[.038,.056],[.0235,.085],
    [.0215,.70],[.031,.712],[.033,.735],[.024,.750],[.024,.795],[.034,.805],[.034,.826],[.019,.840],
    [.017,.856],[.030,.872],[.0375,.898],[.030,.925],[.012,.938],[0,.940]],20);
  const curve=new THREE.CatmullRomCurve3(Array.from({length:9},(_,i)=>{
    const x=i/8-.5;
    return new THREE.Vector3(x,-.135*(1-4*x*x),0);
  }));
  const cord=new THREE.TubeGeometry(curve,18,.0145,7,false);
  const batches=[[post,brass,'posts',posts.length],[cord,cordMaterial,'cords',spans.length]].map(([geometry,material,name,n])=>{
    const mesh=new THREE.InstancedMesh(geometry,material,n);
    mesh.name='Mataf • brass stanchion '+name;
    mesh.castShadow=mesh.receiveShadow=true;
    parent.add(mesh);
    return mesh;
  });
  const matrix=new THREE.Matrix4();
  posts.forEach(([x,z],i)=>batches[0].setMatrixAt(i,matrix.makeTranslation(x,0,z)));
  spans.forEach(([[ax,az],[bx,bz]],i)=>{
    const dx=bx-ax, dz=bz-az;
    matrix.makeRotationY(-Math.atan2(dz,dx)).scale(new THREE.Vector3(Math.hypot(dx,dz),1,1));
    batches[1].setMatrixAt(i,matrix.setPosition((ax+bx)/2,.815,(az+bz)/2));
  });
  for (const mesh of batches) finishInstances(mesh,true);
  return batches;
}

// Indirect light painted by lamps on the surfaces around them. Additive
// decals cost one blended draw per batch and no light evaluation. The
// presets in atmosphere.js drive their tint and strength by name.
let bounce;
export function bounceFinishes() {
  if (bounce) return bounce;
  const n=128, canvas=document.createElement('canvas');
  canvas.width=canvas.height=n;
  const ctx=canvas.getContext('2d'), image=ctx.createImageData(n,n);
  for (let y=0,i=0;y<n;y++) for (let x=0;x<n;x++,i+=4) {
    // A broad skirt under a soft core, reaching exactly zero at the edge.
    const r=Math.min(1,Math.hypot((x+.5)/n*2-1,(y+.5)/n*2-1));
    const v=255*(1-r*r)**2*(.42+.58*Math.exp(-5.5*r*r));
    image.data.set([v,v,v,255],i);
  }
  ctx.putImageData(image,0,0);
  const map=configure(new THREE.CanvasTexture(canvas),true,false);
  const finish=(name,opacity)=>new THREE.MeshBasicMaterial({name:'Light bounce • '+name,map,opacity,
    transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false,fog:false,
    polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  return bounce={floor:finish('floor',.34),ceiling:finish('ceiling',.42),wall:finish('wall',.40)};
}
export const floorPool=(w,d=w)=>new THREE.PlaneGeometry(w,d).rotateX(-PI/2);
export const ceilingHalo=(w,d=w)=>new THREE.PlaneGeometry(w,d).rotateX(PI/2);

// Service fittings for the prayer halls. These use the box, drum and panel
// helpers of an Assembly, which keep stone courses at their real size.
export const COUNTER=Object.freeze({width:3.1,depth:.64,height:1.62});
// Plumbed Zamzam counter: a marble bench on a dark kick, tall gooseneck taps
// over a grated steel trough, and clean cups in tubes at both ends.
export function zamzamCounter(part, m) {
  const {width:w,depth:d}=COUNTER, z=d/2-.03, back=-d/2;
  part.box(m.granite,w-.10,.14,d-.10,0,.07,-.02);
  part.box(m.stone,w,.68,d-.04,0,.48,-.02);
  for (const x of [-1.02,0,1.02]) {
    part.box(m.trim,.92,.50,.03,x,.48,z-.01);
    part.box(m.pierced,.78,.36,.02,x,.48,z+.012,0,.42);
  }
  part.box(m.trim,w+.06,.07,d+.02,0,.855,0);
  part.box(m.brass,w+.04,.018,d+.035,0,.812,0);
  // The trough is a dark slot. Its removable tray stands on a folded rim.
  part.box(m.void,2.16,.012,.30,0,.894,.09);
  for (const s of [-1,1]) {
    part.box(m.steel,2.24,.028,.026,0,.905,.09+s*.160);
    part.box(m.steel,.026,.028,.32,s*1.107,.905,.09);
  }
  for (let i=0;i<30;i++) part.box(m.steel,.020,.012,.29,(i-14.5)*.0725,.907,.09);
  part.box(m.stone,w-.10,.60,.09,0,1.19,back+.05);
  part.box(m.trim,w,.075,.15,0,1.525,back+.075);
  part.box(m.brass,w-.02,.016,.165,0,1.478,back+.075);
  part.panel(m.zamzam,.96,.22,0,1.27,back+.098);
  for (const x of [-.92,-.58,.58,.92]) {
    // Swan neck: a riser, a half-round bend and a short outlet.
    part.drum(m.steel,.030,.030,.89,.915,12,x,-.13);
    part.drum(m.steel,.0115,.0115,.90,1.20,8,x,-.13);
    part.add(m.steel,new THREE.TorusGeometry(.085,.0115,6,14,PI).rotateY(PI/2),x,1.20,-.045);
    part.drum(m.steel,.0115,.0115,1.13,1.20,8,x,.04);
    part.drum(m.brass,.016,.016,1.105,1.135,8,x,.04);
    part.box(m.brass,.016,.085,.016,x,1.02,-.108);
  }
  for (const s of [-1,1]) for (const [k,x] of [1.22,1.36].entries()) {
    part.drum(m.steel,.056,.056,.89,.93,14,s*x,.08);
    part.drum(m.cup,.040,.034,.92,k?1.20:1.27,12,s*x,.08);
    part.drum(m.steel,.050,.050,1.06,1.072,14,s*x,.08);
  }
}

// Flush service cabinet: bronze frame, walnut leaf with a sunk panel, a slot
// pull and a small engraved plate.
export function serviceCabinet(part, m, w, h, x, y, z, yaw=0) {
  const c=cos(yaw), s=sin(yaw), at=(dx,dz)=>[x+dx*c+dz*s, z+dz*c-dx*s];
  const box=(mat,bw,bh,bd,dx,dy,dz,period)=>{const [px,pz]=at(dx,dz);part.box(mat,bw,bh,bd,px,y+dy,pz,yaw,period);};
  box(m.walnut,w-.07,h-.07,.030,0,0,.010,1);
  for (const e of [-1,1]) {
    box(m.bronze,.045,h,.050,e*(w-.045)/2,0,.012);
    box(m.bronze,w,.045,.050,0,e*(h-.045)/2,.012);
    // Raised beads round the sunk panel.
    box(m.brass,.010,h-.27,.012,e*(w/2-.115),-.03,.029);
    box(m.brass,w-.23,.010,.012,0,-.03+e*(h/2-.135),.029);
  }
  box(m.brass,.022,.16,.026,w/2-.075,-.02,.036);
  const [px,pz]=at(0,.0275);
  part.panel(m.service,.22,.11,px,y+h/2-.095,pz,0,yaw);
}

// A thin backlit marker in a bronze tray, readable down the aisle.
export function exitMarker(part, m, w, x, y, z, yaw=0) {
  const h=w*.36, c=cos(yaw), s=sin(yaw);
  part.box(m.bronze,w+.05,h+.05,.055,x,y,z,yaw);
  part.panel(m.exit,w,h,x+.029*s,y,z+.029*c,0,yaw);
}

let service;
export function serviceFinishes() {
  if (service) return service;
  const paint=(w,h,draw)=>{
    const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext('2d');draw(ctx,w,h);
    return configure(new THREE.CanvasTexture(canvas),true,false);
  };
  const arabic=(ctx,text,x,y,size,width)=>{
    ctx.save();ctx.direction='rtl';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font=`700 ${size}px "Haram Naskh","Noto Naskh Arabic","Traditional Arabic",serif`;
    ctx.fillText(text,x,y,width);ctx.restore();
  };
  const latin=(ctx,text,x,y,size,width)=>{
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=`600 ${size}px "Segoe UI",Arial,sans-serif`;
    ctx.fillText(text,x,y,width);
  };
  const exit=paint(512,184,(ctx,w,h)=>{
    ctx.fillStyle='#04683f';ctx.fillRect(0,0,w,h);
    ctx.strokeStyle='#e9fff2';ctx.lineWidth=4;ctx.strokeRect(9,9,w-18,h-18);
    ctx.fillStyle='#f4fff8';
    arabic(ctx,'مخرج',170,66,84,230);latin(ctx,'EXIT',170,138,52,230);
    // Doorway and running figure.
    ctx.fillRect(338,32,120,120);ctx.fillStyle='#04683f';ctx.fillRect(350,44,96,108);
    ctx.strokeStyle=ctx.fillStyle='#f4fff8';ctx.lineCap=ctx.lineJoin='round';ctx.lineWidth=13;
    ctx.beginPath();ctx.arc(408,62,10,0,2*PI);ctx.fill();
    ctx.beginPath();ctx.moveTo(400,80);ctx.lineTo(390,110);ctx.lineTo(412,124);ctx.lineTo(404,146);
    ctx.moveTo(390,110);ctx.lineTo(372,128);ctx.lineTo(354,126);ctx.stroke();
    ctx.lineWidth=9;ctx.beginPath();ctx.moveTo(400,82);ctx.lineTo(422,98);ctx.lineTo(434,88);ctx.moveTo(398,82);ctx.lineTo(376,88);ctx.lineTo(368,104);ctx.stroke();
  });
  const zamzam=paint(1024,236,(ctx,w,h)=>{
    ctx.fillStyle='#e9dcc0';ctx.fillRect(0,0,w,h);
    ctx.strokeStyle='#8b6530';ctx.lineWidth=7;ctx.strokeRect(12,12,w-24,h-24);
    ctx.lineWidth=2;ctx.strokeRect(24,24,w-48,h-48);
    ctx.fillStyle='#14563f';arabic(ctx,'ماء زمزم',w/2,92,124,760);
    ctx.fillStyle='#5f4420';latin(ctx,'Zamzam Water',w/2,186,48,760);
  });
  const plate=paint(256,128,(ctx,w,h)=>{
    ctx.fillStyle='#c39a55';ctx.fillRect(0,0,w,h);
    ctx.strokeStyle='#513514';ctx.lineWidth=5;ctx.strokeRect(7,7,w-14,h-14);
    ctx.fillStyle='#8c1f16';
    // Extinguisher pictogram beside its two-line label.
    ctx.fillRect(34,46,30,60);ctx.beginPath();ctx.arc(49,48,15,PI,0);ctx.fill();ctx.fillRect(43,22,12,14);
    ctx.lineWidth=5;ctx.strokeStyle='#8c1f16';ctx.beginPath();ctx.moveTo(54,27);ctx.quadraticCurveTo(80,30,76,70);ctx.stroke();
    ctx.fillStyle='#3a2410';arabic(ctx,'طفاية حريق',168,46,40,140);latin(ctx,'FIRE',168,92,30,140);
  });
  // Quarter-sawn walnut: straight grain with a few darker lines.
  const grain=paint(128,256,(ctx,w,h)=>{
    ctx.fillStyle='#5d3a22';ctx.fillRect(0,0,w,h);
    for (let i=0;i<64;i++) {
      const x=(i*37.7)%w;
      ctx.strokeStyle=i%5 ? 'rgba(122,80,48,.35)' : 'rgba(38,20,10,.42)';ctx.lineWidth=.6+(i*7%5)*.35;
      ctx.beginPath();ctx.moveTo(x,0);ctx.bezierCurveTo(x+4*sin(i),h*.3,x-5*cos(i),h*.7,x+2*sin(i*3),h);ctx.stroke();
    }
  });
  const standard=(color,opts)=>new THREE.MeshStandardMaterial({color,...opts});
  return service={
    // The shared name selects the backlit sign tier in js/atmosphere.js.
    exit:standard(0xffffff,{name:'Illuminated direction board',map:exit,roughness:.42}),
    zamzam:standard(0xffffff,{name:'Zamzam counter plaque',map:zamzam,roughness:.5}),
    service:standard(0xffffff,{name:'Service cabinet plate',map:plate,roughness:.38,metalness:.35}),
    steel:standard(0xc3c7c8,{name:'Brushed stainless',...metal(.30,.95)}),
    track:standard(0x9b9c99,{name:'Rolled steel track',...metal(.50,.72,.5)}),
    walnut:standard(0xffffff,{name:'Plain walnut',map:grain,roughness:.46}),
    cup:standard(0xf8f6ee,{roughness:.44}),
    void:standard(0x15130f,{roughness:.8})
  };
}

// Free-standing bilingual sign, readable from both sides.
export function wayfindingStand(part, brass, board) {
  part.add(brass,lathe([[0,0],[.235,0],[.24,.014],[.215,.032],[.07,.052],[.03,.085],[.021,.12],
    [.0195,1.20],[.031,1.215],[.031,1.24],[.019,1.26],[.019,1.31],[0,1.31]],20),0,0,0);
  const frame=(w,h,d,x,y)=>part.add(brass,new THREE.BoxGeometry(w,h,d),x,y,0);
  for (const s of [-1,1]) {
    frame(.022,.46,.040,s*.341,1.53);
    frame(.70,.022,.040,0,1.53+s*.229);
    part.add(board,new THREE.PlaneGeometry(.664,.440).rotateY(s>0?0:PI),0,1.53,s*.012);
  }
  part.add(brass,new THREE.SphereGeometry(.028,12,8),0,1.785,0);
}
export function signBoard(arabic, english) {
  const canvas=document.createElement('canvas');
  canvas.width=768;canvas.height=512;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#0b3d2e';ctx.fillRect(0,0,768,512);
  ctx.strokeStyle='#d9b25f';ctx.lineWidth=7;ctx.strokeRect(20,20,728,472);
  ctx.lineWidth=2;ctx.strokeRect(34,34,700,444);
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillStyle='#f6e2ad';ctx.direction='rtl';
  ctx.font='bold 142px "Noto Naskh Arabic","Traditional Arabic",serif';
  ctx.fillText(arabic,384,205,650);
  ctx.direction='ltr';ctx.fillStyle='#ffffff';
  ctx.font='600 66px "Segoe UI",Arial,sans-serif';
  ctx.fillText(english,384,385,650);
  ctx.fillStyle='#d9b25f';ctx.fillRect(284,312,200,4);
  const map=configure(new THREE.CanvasTexture(canvas));
  return new THREE.MeshStandardMaterial({map,roughness:.46});
}

// Three insulated Zamzam coolers on a two-tier steel stand with a tray.
export const COOLERS=Object.freeze({width:1.0,depth:.50,height:1.34});
export function coolerStack(part, m) {
  const box=(mat,w,h,d,x,y,z)=>part.add(mat,new THREE.BoxGeometry(w,h,d),x,y,z);
  const drum=(mat,r0,r1,h,x,y,z,n=16)=>part.add(mat,new THREE.CylinderGeometry(r1,r0,h,n),x,y,z);
  for (const x of [-.47,.47]) for (const z of [-.21,.21]) drum(m.chrome,.015,.015,.78,x,.39,z,8);
  for (const y of [.13,.775]) box(m.steel,.98,.022,.46,0,y,0);
  box(m.steel,.92,.045,.17,0,.205,.30);
  for (let i=0;i<9;i++) box(m.chrome,.010,.010,.15,(i-4)*.10,.232,.30);
  for (const [x,y] of [[-.235,.142],[.235,.142],[0,.787]]) {
    drum(m.cup,.190,.198,.40,x,y+.20,0,20);
    drum(m.enamel,.201,.201,.052,x,y+.30,0,20);
    drum(m.cup,.206,.206,.035,x,y+.418,0,20);
    drum(m.cup,.120,.075,.050,x,y+.460,0,16);
    box(m.brass,.030,.040,.065,x,y+.075,.215);
    drum(m.brass,.010,.010,.045,x,y+.045,.240,8);
  }
  for (const s of [-1,1]) drum(m.cup,.038,.034,.30,s*.36,.937,0,10);
}
