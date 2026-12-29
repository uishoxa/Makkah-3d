import * as THREE from 'three';
import { configure, surface, metal, relief, footfall } from './textures.js';
import { stonePattern } from './world.js';
import { skylightAir } from './life.js';
import { finishInstances } from './instances.js';
import { SHELF, RAHAL, DISPENSER, COUNTER, bounceFinishes, serviceFinishes, uplightFinishes, uplightWash,
  zamzamCounter, serviceCabinet } from './fittings.js';
import { BOOKCASE, bookcase } from './bookcase.js';
import { carpetRows } from './carpets.js';
import { fitModel } from './hall-models.js';
import { ARCH_SPRING, NAVE, buildNave } from './nave.js';

const {sin,cos,PI,abs,hypot,max} = Math;
const turn=2*PI;
const V=THREE.Vector2;

function canvas(width,height,draw,data=false) {
  const surface=document.createElement('canvas');
  surface.width=width;
  surface.height=height;
  draw(surface.getContext('2d'),width,height);
  const map=new THREE.CanvasTexture(surface);
  configure(map,!data);
  return map;
}

function polygon(ctx,n,r,angle=0,alternate=r) {
  ctx.beginPath();
  for(let i=0;i<n;i++) {
    const a=i*turn/n+angle,rad=i%2?alternate:r;
    ctx.lineTo(rad*cos(a),rad*sin(a));
  }
  ctx.closePath();
}

function stroke(ctx,c,width) {
  ctx.strokeStyle=c;
  ctx.lineWidth=width;
  ctx.stroke();
}

function circle(ctx,x,y,r,c) {
  ctx.fillStyle=c;
  ctx.beginPath();
  ctx.arc(x,y,r,0,turn);
  ctx.fill();
}

// The albedo and displacement plates share the same vector paths. The
// line widths remain in texture pixels, including the fine braided borders.
function ceilingPlate(height) {
  return canvas(2048,2048,(ctx,n)=>{
    const ink=(rgb,value)=>height?'rgb('+[value,value,value]+')':rgb;
    const rim=ink('#78614a',68),gold=ink('#bd8842',199),thin=ink('#ffefc6',236);
    const blue=ink('#647588',93),white=ink('#f7ecd4',176);
    ctx.fillStyle=ink('#dfc7a6',107);
    ctx.fillRect(0,0,n,n);
    ctx.translate(n/2,n/2);
    function braid(r,petals,weight) {
      for(let i=0;i<petals;i++) {
        ctx.beginPath();
        ctx.moveTo(0,0);
        ctx.bezierCurveTo(.29*r,-.24*r,.55*r,.21*r,r,0);
        ctx.bezierCurveTo(.63*r,-.31*r,.22*r,.22*r,0,0);
        stroke(ctx,rim,weight+2);
        stroke(ctx,thin,weight);
        ctx.rotate(turn/petals);
      }
    }
    function rosette(x,y,r,type) {
      ctx.save();
      ctx.translate(x,y);
      ctx.scale(r/164,r/164);
      polygon(ctx,8,163,PI/8);
      ctx.fillStyle=type===2?ink('#a86f50',96):type?ink('#c9aa87',111):ink('#e3cfad',115);
      ctx.fill();
      for(const [w,c] of [[19,rim],[13,thin],[8,blue],[3,gold]]) stroke(ctx,c,w);
      polygon(ctx,8,143,PI/8);
      stroke(ctx,white,5);
      if(type===1) braid(134,16,3);
      else {
        for(let k=0;k<8;k++) {
          ctx.rotate(PI/4);
          ctx.beginPath();
          ctx.moveTo(-52,-127); ctx.lineTo(42,-43);ctx.lineTo(-42,43);ctx.lineTo(52,127);
          stroke(ctx,rim,8);stroke(ctx,white,5);
        }
      }
      polygon(ctx,16,84,0,58);
      stroke(ctx,gold,4);
      polygon(ctx,8,42,PI/8);
      stroke(ctx,thin,4);
      circle(ctx,0,0,15,gold);
      ctx.restore();
    }
    for(let i=-2.5;i<=2.5;i++) for(let j=-2.5;j<=2.5;j++) {
      if(max(abs(i),abs(j))===2.5) rosette(i*322,j*322,162,(i+j+5)%2);
    }
    rosette(0,0,445,2);
    polygon(ctx,16,369,0,289); stroke(ctx,thin,4);
    for(let k=0;k<8;k++) {
      ctx.save();
      ctx.rotate(k*PI/4);
      ctx.beginPath();
      ctx.moveTo(0,75);ctx.bezierCurveTo(-117,258,88,210,0,345);
      ctx.bezierCurveTo(-98,182,107,236,0,75);
      stroke(ctx,thin,3);
      ctx.restore();
    }
    for(let k=0;k<4;k++) {
      for(const x of [-456,-157,157,456]) rosette(x,-546,110,1);
      for(const x of [-308,0,308]) {
        circle(ctx,x,-552,46,rim);circle(ctx,x,-552,41,gold);
        circle(ctx,x-4,-558,24,thin);
      }
      for(const x of [-643,-322,0,322,643]) {
        ctx.save();ctx.translate(x,-643);
        polygon(ctx,4,87);stroke(ctx,blue,10);stroke(ctx,thin,6);
        polygon(ctx,16,62,0,34);stroke(ctx,gold,6);
        ctx.restore();
      }
      for(const [y,w,c] of [[969,14,blue],[981,6,thin],[993,12,gold],[1009,10,rim]]) {
        ctx.fillStyle=c;ctx.fillRect(-1024,-y,2048,w);
      }
      ctx.rotate(PI/2);
    }
    if(!height) {
      const shade=ctx.createRadialGradient(0,0,450,0,0,1310);
      shade.addColorStop(0,'rgba(255,209,130,.18)');
      shade.addColorStop(.7,'rgba(113,70,48,.02)');
      shade.addColorStop(1,'rgba(64,34,24,.52)');
      ctx.fillStyle=shade;
      ctx.fillRect(-1024,-1024,n,n);
    }
  },height);
}

function scrollMap() {
  return canvas(512,1024,(ctx,w,h)=>{
    ctx.fillStyle='#b09f88';ctx.fillRect(0,0,w,h);
    for(const sign of [-1,1]) {
      ctx.save();ctx.translate(w/2,0);ctx.scale(sign,1);
      for(let i=-1;i<5;i++) {
        ctx.save();ctx.translate(0,i*256);
        const vine=new Path2D('M0 0 C222 97 212 287 93 244 C12 213 112 131 139 204');
        for(const [color,weight] of [['#725e4a',37],['#e3d5bc',29],['#fffae6',10]]) {
          ctx.strokeStyle=color;ctx.lineWidth=weight;ctx.stroke(vine);
        }
        for(const [x,y,r] of [[57,108,-.35],[177,84,.46],[158,242,.64],[95,178,-.9]]) {
          ctx.save();ctx.translate(x,y);ctx.rotate(r);
          ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(-59,-60,3,-101);
          ctx.quadraticCurveTo(49,-49,0,0);
          ctx.fillStyle='#efe6d2';ctx.fill();stroke(ctx,'#99826d',5);
          ctx.restore();
        }
        ctx.restore();
      }
      for(const [x,width,color] of [[211,44,'#ebdcc3'],[223,13,'#a99379'],[231,6,'#fffae8']]) {
        ctx.fillStyle=color;ctx.fillRect(x,0,width,h);
      }
      ctx.restore();
    }
  });
}

function friezeMap() {
  return canvas(2048,180,(ctx,n,h)=>{
    ctx.fillStyle='#25483b';ctx.fillRect(0,0,n,h);
    ctx.fillStyle='#ebcb82';
    for(const y of [3,13,162,172]) ctx.fillRect(0,y,n,5);
    for(let x=0;x<=n;x+=512) {
      ctx.save();ctx.translate(x,90);
      polygon(ctx,16,45,0,25);stroke(ctx,'#f9d585',5);
      ctx.restore();
    }
    ctx.textAlign='center';ctx.direction='rtl';ctx.textBaseline='middle';
    ctx.font='bold 101px "Noto Naskh Arabic", "Traditional Arabic", serif';
    ['سُبْحَانَ اللَّهِ','الْحَمْدُ لِلَّهِ','لَا إِلَٰهَ إِلَّا اللَّهُ','اللَّهُ أَكْبَرُ'].forEach((t,i)=>{
      ctx.fillText(t,n-256-512*i,98,390);
    });
  });
}

function medallionMap() {
  return canvas(2048,2048,(ctx,n)=>{
    ctx.translate(n/2,n/2);
    const dark='#343331',pale='#b09977';
    for(const [r,width,c] of [[996,10,dark],[958,17,dark],[875,7,pale],[842,10,dark],
      [800,29,dark],[699,5,dark],[568,12,dark],[390,11,pale],[224,8,dark],[108,13,dark]]) {
      ctx.beginPath();ctx.arc(0,0,r,0,turn);stroke(ctx,c,width);
    }
    for(let j=0;j<48;j++) {
      ctx.save();ctx.translate(905,0);
      polygon(ctx,4,29,0,44);ctx.fillStyle=dark;ctx.fill();ctx.restore();
      ctx.rotate(turn/48);
    }
    for(let i=0;i<16;i++) {
      ctx.beginPath();ctx.moveTo(0,-160);
      ctx.bezierCurveTo(-133,-373,-68,-538,0,-755);
      ctx.bezierCurveTo(68,-538,133,-373,0,-160);stroke(ctx,dark,9);
      ctx.rotate(PI/8);
    }
    for(const r of [208,405,624]) {
      polygon(ctx,32,r,0,r*.7);stroke(ctx,dark,9);
    }
    polygon(ctx,16,96,0,62);ctx.fillStyle=dark;ctx.fill();
  });
}

function gradientMap(edge,core,mid) {
  return canvas(256,256,(ctx,n)=>{
    const g=ctx.createRadialGradient(128,128,0,128,128,128);
    g.addColorStop(0,core);g.addColorStop(.38,mid);g.addColorStop(1,edge);
    ctx.fillStyle=g;ctx.fillRect(0,0,n,n);
  });
}

// Warm corridor or gallery seen through a recess. Nested arches shrink to a
// vanishing point, so a flat plate behind a real reveal reads as a deep room.
function recessMap(kind) {
  return canvas(512,768,(ctx,w,h)=>{
    const tall=kind==='corridor', cx=w/2, eye=tall?h*.70:h*.62;
    const wall=ctx.createLinearGradient(0,0,0,h);
    wall.addColorStop(0,'#d9a765');wall.addColorStop(.5,'#c08a50');wall.addColorStop(1,'#7d5432');
    ctx.fillStyle=wall;ctx.fillRect(0,0,w,h);
    const steps=6;
    for(let i=0;i<steps;i++) {
      const k=Math.pow(.70,i),x=cx-w*.5*k,y=eye-(eye+30)*k,bw=w*k,floorY=eye+(h-eye)*k;
      // Coffered soffit, side piers and a pale floor for each receding bay.
      ctx.fillStyle=['#a87a46','#e9c388','#8f6438','#d9ad6e','#b98c55','#f6dca6'][i];
      ctx.beginPath();ctx.moveTo(x,floorY);ctx.lineTo(x,y+bw*.42);
      ctx.quadraticCurveTo(x+bw*.10,y+bw*.08,cx,y);
      ctx.quadraticCurveTo(x+bw*.90,y+bw*.08,x+bw,y+bw*.42);ctx.lineTo(x+bw,floorY);ctx.closePath();ctx.fill();
      ctx.lineWidth=20*k;ctx.strokeStyle='#5f3d20';ctx.stroke();
      ctx.lineWidth=4*k;ctx.strokeStyle='#ffe6b4';ctx.stroke();
      for(const side of [-1,1]) {
        ctx.fillStyle='#fff0cd';ctx.fillRect(cx+side*bw*.43-9*k,y+bw*.44,18*k,floorY-y-bw*.44);
        ctx.fillStyle='#6b4527';ctx.fillRect(cx+side*bw*.43-13*k,floorY-26*k,26*k,26*k);
      }
      if(i<4) {
        const ly=y+bw*(tall?.40:.34);
        ctx.fillStyle='#87602c';ctx.fillRect(cx-1.6*k,y,3.2*k,ly-y);
        const g=ctx.createRadialGradient(cx,ly,0,cx,ly,90*k);
        g.addColorStop(0,'rgba(255,248,214,1)');g.addColorStop(.18,'rgba(255,221,146,.85)');g.addColorStop(1,'rgba(255,196,105,0)');
        ctx.fillStyle=g;ctx.fillRect(cx-90*k,ly-90*k,180*k,180*k);
      }
    }
    const end=ctx.createRadialGradient(cx,eye,0,cx,eye,w*.22);
    end.addColorStop(0,'rgba(255,239,196,.9)');end.addColorStop(1,'rgba(255,214,140,0)');
    ctx.fillStyle=end;ctx.fillRect(0,0,w,h);
    ctx.fillStyle='rgba(255,238,205,.28)';
    ctx.beginPath();ctx.moveTo(0,h);ctx.lineTo(w,h);ctx.lineTo(cx+20,eye+16);ctx.lineTo(cx-20,eye+16);ctx.fill();
    // Occlusion inside the reveal keeps the arch edge crisp.
    const edge=ctx.createLinearGradient(0,0,w,0);
    edge.addColorStop(0,'rgba(58,33,16,.62)');edge.addColorStop(.16,'rgba(58,33,16,0)');
    edge.addColorStop(.84,'rgba(58,33,16,0)');edge.addColorStop(1,'rgba(58,33,16,.62)');
    ctx.fillStyle=edge;ctx.fillRect(0,0,w,h);
  });
}
function backlightMap() {
  return canvas(256,256,(ctx,n)=>{
    ctx.fillStyle='#b98d58';ctx.fillRect(0,0,n,n);
    const g=ctx.createRadialGradient(128,112,0,128,128,150);
    g.addColorStop(0,'#fff6dc');g.addColorStop(.45,'#f2cf98');g.addColorStop(1,'rgba(176,130,78,0)');
    ctx.fillStyle=g;ctx.fillRect(0,0,n,n);
  });
}
function grilleMap() {
  return canvas(256,64,(ctx,w,h)=>{
    ctx.fillStyle='#fff0cf';ctx.fillRect(0,0,w,h);
    ctx.fillStyle='#1c140c';
    for(let i=0;i<20;i++) ctx.fillRect(12+i*11.8,10,6.4,h-20);
    ctx.fillStyle='#d8b679';ctx.fillRect(8,h/2-2,w-16,4);
  });
}

// Occlusion where a base meets the floor: a tight dark line, then a soft
// skirt. `foot` is a rectangle in metres, or the apothem of an octagon.
function contactMap(width,depth,foot,strength,reach) {
  return canvas(256,256,(ctx,n)=>{
    const image=ctx.createImageData(n,n);
    for(let y=0,i=0;y<n;y++) for(let x=0;x<n;x++,i+=4) {
      const px=abs((x+.5)/n-.5)*width,pz=abs((y+.5)/n-.5)*depth;
      const d=max(0,Array.isArray(foot)?hypot(max(px-foot[0]/2,0),max(pz-foot[1]/2,0)):
        max(px,pz,(px+pz)*Math.SQRT1_2)-foot);
      const edge=max(0,1-d/reach);
      image.data.set([26,20,17,255*strength*edge*(.60*Math.exp(-d*8/reach)+.40*edge)],i);
    }
    ctx.putImageData(image,0,0);
  });
}

function hallMaterials(base) {
  const standard=(color,opts={})=>new THREE.MeshStandardMaterial({color,roughness:.57,...opts});
  const scroll=scrollMap(),words=friezeMap(),plate=ceilingPlate(false);
  const envMap=base.gold.envMap;
  const marble=surface('marble');
  const trim=standard(0xf1e6d2,marble);
  const glow=standard(0xfff3cd,{emissive:0xffcd7a,emissiveIntensity:2.55});
  const lightMap=gradientMap('rgba(255,185,92,0)','rgba(255,201,115,.68)','rgba(255,172,55,.19)');
  const shadow=gradientMap('rgba(28,22,20,0)','rgba(28,22,20,.89)','rgba(28,22,20,.53)');
  const decal=(map,additive=false)=>new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,
    toneMapped:false,blending:additive?THREE.AdditiveBlending:THREE.NormalBlending,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  const halo=decal(lightMap,true);
  const spill=halo.clone();spill.opacity=.26;
  halo.side=THREE.DoubleSide;
  halo.forceSinglePass=true;
  halo.opacity=.69;
  // Floor inlays share the plane of the slab. The offset keeps them stable.
  const flush={polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1};
  const m={
    floorBounce:bounceFinishes().floor,ceilingBounce:bounceFinishes().ceiling,wallBounce:bounceFinishes().wall,
    glow,trim,halo,spill,shade:decal(shadow),inlay:decal(medallionMap()),
    stone:standard(0xf2eeea,marble),
    granite:standard(0x777c82,{...surface('granite'),envMap,envMapIntensity:.23}),
    verde:standard(0x407461,{...surface('granite'),envMap,envMapIntensity:.19}),
    band:standard(0x766249), plaster:standard(0xeddfc7),
    relief:standard(0xfffbf0,{map:scroll,...relief(scroll,2.4)}),
    frieze:standard(0xffffff,{map:words,...relief(words,1.3),emissiveMap:words,
      emissive:0xffd687,emissiveIntensity:.24}),
    ceiling:standard(0xffffff,{map:plate,...relief(ceilingPlate(true),3.2),emissiveMap:plate,
      emissive:0xffe5cb,emissiveIntensity:.28}),
    brass:standard(0xd49847,metal(.27,.91,1.04)),
    bronze:standard(0x825024,metal(.39,.85,.77)),
    emerald:standard(0x137254,{emissive:0x11b666,emissiveIntensity:.9}),
    ribs:base.carved,screen:base.screen,roundel:base.roundel,
    // Dark tan voussoirs, warmer than the grey pairs on the outer gates.
    ablaq:standard(0xa27d58,surface('limestone')),
    inset:standard(0x4b4742,{...surface('granite'),envMap,envMapIntensity:.23,...flush}),
    gilt:standard(0xd9a24e,{...metal(.27,.91,1.04),...flush}),
    grille:standard(0xd9a24e,{map:grilleMap(),metalness:.72,roughness:.36,envMap,...flush}),
    louvre:standard(0xffffff,{name:'Louvred bronze diffuser',...surface('louvre')}),
    pierced:standard(0xffffff,{name:'Pierced bronze grille',...surface('pierced')}),
    pierShade:decal(contactMap(3.64,3.64,[1.64,1.64],.92,1)),
    postShade:decal(contactMap(3.6,3.6,.90,.86,.72)),
    aisleShade:decal(contactMap(3.6,3.6,1.10,.86,.62)),
    rimShade:decal(contactMap(12.4,12.4,4.66,.66,1.5)),
    ...serviceFinishes()
  };
  // Tagged by name in atmosphere.js, so the presets control the brightness.
  for(const [key,map] of [['corridor',recessMap('corridor')],['gallery',recessMap('gallery')],['backlight',backlightMap()]]) {
    m[key]=standard(0x8f8272,{name:'Recessed gallery light',map,emissiveMap:map,emissive:0xffdcab,emissiveIntensity:.78});
  }
  return m;
}

function rod(part,mat,a,b,r,segments=6) {
  const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b);
  const delta=end.clone().sub(start);
  const geo=new THREE.CylinderGeometry(r,r,delta.length(),segments,1,true);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize()));
  part.add(mat,geo,...start.lerp(end,.5).toArray());
}
function turnProfile(part,mat,profile,n=16,x=0,z=0) {
  const shape=new THREE.LatheGeometry(profile.map(p=>new V(...p)),n,PI/n);
  if(mat.map) {
    const uv=shape.attributes.uv,pos=shape.attributes.position;
    for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*2,pos.getY(i)/3.6);
  }
  part.add(mat,shape,x,0,z);
}
function horizontal(part,mat,w,d,y,down=false,x=0,z=0) {
  part.add(mat,new THREE.PlaneGeometry(w,d).rotateX(down?PI/2:-PI/2),x,y,z);
}
function radial(part,mat,r,w,h,d,y,angle) {
  part.box(mat,w,h,d,sin(angle)*r,y,cos(angle)*r,angle);
}
function ring(part,mat,outer,inner,y,h,n=32) {
  turnProfile(part,mat,[[inner,y],[outer,y],[outer,y+h],[inner,y+h],[inner,y]],n);
}
// One course of framed panels round a shaft. `inside` turns it to the axis.
function collar(part,mat,r,y0,y1,repeat,n=32,x=0,z=0,inside=false) {
  const g=new THREE.CylinderGeometry(r,r,y1-y0,n,1,true),{uv,normal}=g.attributes;
  for(let i=0;i<uv.count;i++) uv.setX(i,uv.getX(i)*repeat);
  if(inside) {
    for(let i=0;i<normal.array.length;i++) normal.array[i]*=-1;
    const a=g.index.array;
    for(let i=0;i<a.length;i+=3) [a[i],a[i+2]]=[a[i+2],a[i]];
  }
  part.add(mat,g,x,(y0+y1)/2,z);
}
// Supply air leaves through a louvred collar sunk 30 mm into the shaft
// between two brass lips. Published accounts only place the outlets at the
// column bases, so the height and depth of the collar are estimates.
function airCollar(part,m,r,y0,y1,panels,n,x=0) {
  collar(part,m.louvre,r-.030,y0,y1,panels,n,x);
  for(const [y,s] of [[y0,-1],[y1,1]]) {
    part.drum(m.brass,r+.030,r+.030,y+(s<0?-.050:0),y+(s<0?0:.050),n,x);
    part.drum(m.bronze,r+.014,r+.014,y+(s<0?-.078:.050),y+(s<0?-.050:.078),n,x);
  }
}
// The slim pillar of the side aisles: the GLB up to the arch spring, then
// the same carved octagonal pier as above the luminous capitals.
const FOOT=1.15;
function aislePillar(Assembly,m,model) {
  const p=new Assembly('Zone 1 • side aisle marble pillars');
  fitModel(model,p,{width:2*FOOT,height:ARCH_SPRING,shaft:[1,2.7]});
  turnProfile(p,m.trim,[[.77,ARCH_SPRING-.02],[.77,16.5]],8);
  ring(p,m.brass,.86,.70,ARCH_SPRING,.09,8);
  for(let i=0;i<8;i++) p.panel(m.relief,.60,1.26,.718*sin(i*PI/4),10.95,.718*cos(i*PI/4),0,i*PI/4);
  return p;
}
function aisleChandelier(Assembly,m,model) {
  const p=new Assembly('Zone 1 • side aisle chandeliers');
  fitModel(model,p,{width:3.9,top:17.02});
  p.drum(m.brass,.16,.52,16.86,17.2,12);
  return p;
}
function pillar(Assembly,m,high) {
  const p=new Assembly('Zone 1 • marble columns and luminous capitals');
  const granite=high?[[.01,-.13],[.817,-.13],[.817,.15],[.757,.20],[.757,.34],
    [.792,.38],[.792,.48],[.752,.52],[.719,.87],[.751,.91],[.751,.98],[.663,1.08]]:
    [[.812,-.1],[.812,.38],[.737,.5],[.737,.95],[.65,1.08]];
  turnProfile(p,m.granite,granite,8);
  // Chamfered marble skirting laps the foot of the granite.
  turnProfile(p,m.trim,[[.985,0],[.985,.055],[.90,.125],[.80,.13]],8);
  turnProfile(p,m.stone,[[.68,1.075],[.693,1.15],[.629,1.25],[.597,1.42],[.595,1.96],[.52,1.97],[.52,2.75],[.591,2.76],[.573,6.84],
    [.63,6.96],[.63,7.14],[.715,7.21],[.755,7.46],[.818,7.55]],high?24:12);
  turnProfile(p,m.trim,[[.74,7.44],[.94,7.64],[.94,7.83],[1.06,7.9],
    [1.06,8.04],[.953,8.1],[.953,9.27],[1.13,9.38],[1.13,9.54],
    [1.01,9.63],[1.01,9.88],[.77,10.18],[.77,16.5]],8);
  p.drum(m.brass,1.105,1.105,8.01,8.15);
  p.drum(m.glow,1.037,1.037,8.15,9.22);
  p.drum(m.brass,1.094,1.094,9.22,9.36);
  if(high) {
    for(const [r,y] of [[.79,.4],[.676,1.16],[.599,6.7],[.685,7.18],[1.102,9.49]]) {
      p.drum(m.brass,r,r,y,y+.048,y<1?8:16);
    }
    airCollar(p,m,.593,2,2.72,6,24);
    for(const y of [4.11,5.6]) p.drum(m.band,.602-(y-1.35)*.0045,.602-(y-1.35)*.0045,y,y+.011,24);
    for(let i=0;i<8;i++) {
      const a=i*PI/4;
      radial(p,m.brass,.991,.115,1.14,.139,8.685,a+PI/8);
      p.panel(m.screen,.733,1.044,.969*sin(a),8.68,.969*cos(a),1.34,a);
      p.panel(m.relief,.62,1.26,.718*sin(a),10.79,.718*cos(a),0,a);
      for(const s of [-1,1]) {
        const angle=a+s*.315;
        radial(p,m.brass,.995,.035,1.09,.075,8.681,angle);
      }
      radial(p,m.ribs,.878,.669,.23,.04,7.74,a);
    }
    for(let i=0;i<4;i++) {
      const a=i*PI/2;
      p.panel(m.halo,3.49,3.49,1.079*sin(a),8.69,1.079*cos(a),0,a);
    }
  }
  return p;
}

// Indexed curved ribbons use arc length for the carved scrollwork. Each
// voussoir follows the same spring and rise as the recessed backing arch.
function archBand(part,mat,inner,outer,z,period=0,count=32) {
  const points=[],uv=[],indices=[];
  let last,dist=0;
  for(let i=0;i<=count;i++) {
    const t=2*i/count-1;
    const a=inner(t),b=outer(t);
    if(last) dist+=hypot(last[0]-a[0],last[1]-a[1]);
    points.push(a[0],a[1],z,b[0],b[1],z);
    const v=period?dist/period:i/count;
    uv.push(0,v,1,v);
    if(i) indices.push(2*i-2,2*i,2*i+1,2*i-2,2*i+1,2*i-1);
    last=a;
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(indices);g.computeVertexNormals();part.add(mat,g);
}

// stoneBlock emits front, back, soffit, right, top and left quads. Drop the
// ones buried between neighbours. The visible shape does not change.
function visibleFaces(geometry,keep) {
  const index=geometry.index.array;
  geometry.setIndex(keep.flatMap(face=>Array.from(index.subarray?index.subarray(face*6,face*6+6):index.slice(face*6,face*6+6))));
  return geometry;
}

function arcade(api,m,high) {
  const {Assembly,archPoint,stoneBlock}=api;
  const p=new Assembly('Zone 1 • carved pointed arches');
  const arch=(t,offset=0)=>archPoint(t,8.21+offset,ARCH_SPRING,5.24+offset);
  const n=high?24:12;
  for(let i=0;i<n;i++) {
    const a=arch(i*2/n-1),b=arch((i+1)*2/n-1);
    p.add(m.plaster,visibleFaces(stoneBlock([a,b,[b[0],16.21],[a[0],16.21]],-.41,.41),[0,1,2]));
  }
  for(const face of [-1,1]) {
    if(!high) continue;
    const side=new Assembly('Arch relief');
    for(const [lo,hi,z,mat] of [[.018,.116,.475,m.trim],[.118,.186,.46,m.band],
      [.188,.671,.488,m.relief],[.673,.73,.49,m.band],[.731,.81,.5,m.trim]]) {
      archBand(side,mat,t=>arch(t,lo),t=>arch(t,hi),z,1.21);
    }
    for(const [mat,parts] of side.parts) for(const g of parts) p.add(mat,g,0,0,0,face>0?0:PI);
    for(const sign of [-1,1]) {
      p.panel(m.roundel,.994,.994,sign*6.93,14.68,.46*face,0,face>0?0:PI);
    }
    p.panel(m.frieze,17.98,.709,0,16.24,.596*face,0,face>0?0:PI);
  }
  p.box(m.plaster,18,.89,1.16,0,16.4,0);
  p.box(m.trim,18,.18,1.35,0,15.879,0);
  return p;
}

// Render the ceiling as recessed relief with a stepped cornice. Side
// faces use separate UVs so the inscription reads correctly in each aisle.
function ceiling(Assembly,m,high) {
  const p=new Assembly('Zone 1 • recessed octagon and star coffers');
  horizontal(p,m.ceiling,16.7,16.7,17.087,true);
  for(let i=0;i<4;i++) {
    const a=i*PI/2;
    for(const [r,w,h,d,y,mat] of [[8.68,18,1.27,.64,16.564,m.plaster],
      [8.277,16.79,.26,.23,16.96,m.trim],[8.227,16.59,.09,.315,16.79,m.brass],
      [8.12,16.51,.201,.45,16.671,m.trim],[8.199,16.63,.118,.39,16.01,m.bronze]]) {
      if(high || h>.25) radial(p,mat,r,w,h,d,y,a);
    }
    if(high) {
      p.panel(m.frieze,16.762,.597,8.349*sin(a),16.28,8.349*cos(a),0,a+PI);
      p.add(m.ribs,new THREE.PlaneGeometry(17.99,.615).rotateX(PI/2),8.67*sin(a),15.909,8.67*cos(a),a);
    }
  }
  return p;
}

// A warm diffuser behind eight brass stiles, with a pierced crown and
// lower light apertures. The same silhouette serves sconces and pendants.
function lantern(p,m,x,y,z,scale,high) {
  const r=.355*scale,s=scale;
  p.drum(m.glow,r,r,y-.574*s,y+.48*s,8,x,z);
  p.drum(m.brass,1.16*r,1.16*r,y-.727*s,y-.56*s,8,x,z);
  p.drum(m.brass,1.14*r,.94*r,y+.456*s,y+.624*s,8,x,z);
  p.drum(m.bronze,.955*r,.155*r,y+.612*s,y+.851*s,8,x,z);
  p.drum(m.brass,.106*r,.93*r,y-.941*s,y-.72*s,8,x,z);
  if(!high) return;
  p.drum(m.brass,.049*s,.049*s,y+.831*s,y+.956*s,8,x,z);
  p.drum(m.brass,.071*s,.047*s,y-1.013*s,y-.924*s,8,x,z);
  for(let i=0;i<8;i++) {
    const a=(i+.5)*PI/4;
    p.box(m.brass,.038*s,1.22*s,.051*s,x+r*sin(a),y-.047*s,z+r*cos(a),a);
    const b=a+PI/8;
    for(const side of [-1,1]) {
      const x0=x+.937*r*sin(b),z0=z+.937*r*cos(b);
      const bar=new THREE.BoxGeometry(.207*s,.036*s,.04*s).rotateZ(side*.739);
      p.add(m.brass,bar,x0-side*.065*s*cos(b),y+.388*s,z0+side*.065*s*sin(b),b);
    }
    p.drum(m.glow,.041*s,.05*s,y-.762*s,y-.722*s,6,x+r*sin(a),z+r*cos(a));
  }
}

function glowCross(p,m,y,r,x=0,z=0) {
  p.panel(m.halo,r,r,x,y,z);
  p.panel(m.halo,r,r,x,y,z,0,PI/2);
}

function pendant(Assembly,m,high) {
  const p=new Assembly('Zone 1 • octagonal corridor pendants');
  p.drum(m.brass,.038,.038,11.6,17.2);
  p.drum(m.brass,.12,.29,16.74,17.2);
  lantern(p,m,0,10.48,0,1.52,high);
  if(high) glowCross(p,m,10.48,4.31);
  return p;
}

function chandelier(Assembly,m,high) {
  const p=new Assembly('Zone 1 • tiered brass chandeliers');
  const y=10.23;
  p.drum(m.brass,.087,.087,y,17.2,8);
  p.drum(m.brass,.219,.65,16.57,17.2,12);
  lantern(p,m,0,y+1.33,0,1.61,high);
  lantern(p,m,0,y-1.59,0,1.36,high);
  ring(p,m.bronze,2.32,1.77,y-.18,.38,8);
  for(const h of [y-.244,y+.193]) ring(p,m.brass,2.371,1.741,h,.085,8);
  p.drum(m.glow,.529,1.218,y-.875,y-.2,8);
  p.drum(m.brass,1.24,1.35,y-.307,y+.226,8);
  p.drum(m.brass,.654,1.08,y-.918,y-.62,8);
  for(let i=0;i<8;i++) {
    const a=i*PI/4,x=2.064*sin(a),z=2.064*cos(a);
    rod(p,m.brass,[0,y,0],[x,y,z],.099);
    rod(p,m.brass,[0,y+3.99,0],[x,y+.56,z],.027);
    if(high) {
      lantern(p,m,x,y+.774,z,.816,false);
      for(let j=0;j<8;j++) {
        const b=j*PI/4+PI/8;
        p.box(m.brass,.035,.849,.035,x+.282*sin(b),y+.71,z+.282*cos(b),b);
      }
      p.drum(m.glow,.171,.258,y-.47,y-.211,8,x,z);
      for(const q of [-.199,.199]) {
        p.drum(m.glow,.081,.09,y-.258,y-.214,8,1.94*sin(a+q),1.94*cos(a+q));
      }
      glowCross(p,m,y+.74,2.47,x,z);
    } else {
      p.drum(m.glow,.307,.307,y+.251,y+1.182,8,x,z);
    }
  }
  if(high) glowCross(p,m,y,7.6);
  return p;
}

function emeraldRings(Assembly,m,high) {
  const p=new Assembly('Zone 1 • concentric emerald chandeliers');
  for(const [r,y] of [[5.23,10.12],[3.38,8.82]]) {
    const n=high?80:40;
    ring(p,m.brass,r,r-.41,y,.59,n);
    ring(p,m.glow,r+.024,r-.443,y+.149,.263,n);
    ring(p,m.glow,r-.033,r-.373,y-.055,.065,n);
    ring(p,m.bronze,r+.092,r-.503,y+.48,.097,n);
    ring(p,m.brass,r+.058,r-.486,y+.044,.072,n);
    ring(p,m.emerald,r+.047,r-.427,y+.667,.075,n);
    for(let i=0;i<8;i++) {
      const a=i*PI/4;
      rod(p,m.bronze,[(r-.2)*sin(a),y+.46,(r-.2)*cos(a)],
        [.64*r*sin(a),17.2,.64*r*cos(a)],.046);
    }
    if(!high) continue;
    for(let i=0;i<64;i++) {
      const a=i*turn/64;
      const jewel=new THREE.BoxGeometry(.256,.256,.081).rotateZ(PI/4);
      p.add(r<4?m.emerald:m.brass,jewel,(r+.049)*sin(a),y+.28,(r+.049)*cos(a),a);
      const b=a+PI/64;
      p.drum(m.glow,.049,.053,y+.729,y+.81,6,(r-.15)*sin(b),(r-.15)*cos(b));
    }
    horizontal(p,m.spill,r*2.8,r*2.8,y-.06,true);
  }
  return p;
}

// A solid front with open arches. Each block includes its own reveal, so the
// recess has real thickness from every angle.
const BACK=.06, FRONT=.72;
function arcadeWall(part,api,m,xs,r,y0,spring,rise,y1,segments) {
  const {archPoint,stoneBlock}=api;
  const edges=[-5,...xs.flatMap(x=>[x-r,x+r]),5];
  for(let i=0;i<edges.length;i+=2) {
    part.box(m.stone,edges[i+1]-edges[i],y1-y0,FRONT-BACK,(edges[i]+edges[i+1])/2,(y0+y1)/2,(FRONT+BACK)/2);
  }
  for(const x of xs) for(let i=0;i<segments;i++) {
    const a=archPoint(2*i/segments-1,r,spring,rise),b=archPoint(2*(i+1)/segments-1,r,spring,rise);
    part.add(m.stone,visibleFaces(stoneBlock([a,b,[b[0],y1],[a[0],y1]],BACK,FRONT),[0,2]),x);
  }
}

// Three arched openings with a railing, 4.4 m high. The same storey forms
// the mezzanine of the outer walls and both upper levels behind the Riwaq.
function mezzanine(part,api,m,y) {
  const {archPoint,lancet}=api,xs=[-3.05,0,3.05],r=1.12,spring=y+2.55,rise=1.12;
  arcadeWall(part,api,m,xs,r,y,spring,rise,y+4.4,8);
  for(const x of xs) {
    lancet(m.gallery,x,y,spring,r+.01,rise,BACK+.03,part);
    archBand(part,m.ablaq,t=>{const p=archPoint(t,r,spring,rise);return [p[0]+x,p[1]];},
      t=>{const p=archPoint(t,r+.23,spring,rise+.23);return [p[0]+x,p[1]];},FRONT+.02,0,10);
    part.box(m.trim,2*r-.02,.13,.20,x,y+1.06,FRONT-.12);
    part.box(m.trim,2*r-.02,.12,.18,x,y+.10,FRONT-.12);
    for(let k=-3;k<=3;k++) part.box(m.trim,.085,.86,.085,x+k*.29,y+.57,FRONT-.12);
    part.box(m.brass,2*r-.02,.03,.07,x,y+1.14,FRONT-.12);
    for(const s of [-1,1]) part.box(m.trim,.30,.17,.12,x+s*(r+.13),spring-.05,FRONT+.05);
  }
  for(const x of [-1.525,1.525]) part.panel(m.relief,.40,1.7,x,y+1.45,FRONT+.012);
}

// Two-storey perimeter bay: a deep arch below, an arcaded gallery above.
// Alternate bays hold a brass mashrabiya screen or a bronze-framed doorway.
function wallBay(api,m,door,railing) {
  const {Assembly,lancet,archPoint}=api;
  const part=new Assembly(door?'Zone 1 • bronze doorway bays':'Zone 1 • mashrabiya wall bays');
  const r=2.9,spring=5,rise=2.75,sill=door?0:1.18;
  arcadeWall(part,api,m,[0],r,0,spring,rise,9.2,16);
  if(door) {
    lancet(m.corridor,0,0,spring,r+.01,rise,BACK+.03,part);
    // Fixed leaves stand back against the reveal beside the open middle.
    for(const s of [-1,1]) {
      part.box(m.bronze,.17,spring,.26,s*(r-.085),spring/2,.30);
      part.box(m.bronze,.92,4.3,.07,s*2.36,2.15,.25);
      part.box(m.brass,.70,1.55,.03,s*2.36,1.15,.30);
      part.panel(m.screen,.70,1.75,s*2.36,3.12,.30,1.1);
    }
    part.box(m.bronze,2*r,.20,.26,0,4.42,.30);
    part.box(m.brass,2*r,.05,.30,0,4.55,.30);
    lancet(m.screen,0,4.55,spring,r-.12,rise-.1,.27,part,1.9);
  } else {
    lancet(m.backlight,0,sill,spring,r+.01,rise,BACK+.03,part);
    lancet(m.screen,0,sill,spring,r,rise,.30,part,2.35);
    part.box(m.stone,2*r,sill,.52,0,sill/2,.32);
    part.panel(m.ribs,2*r-.5,.62,0,.80,.59,1.3);
    part.box(m.trim,2*r,.13,.66,0,sill,.38);
    for(const x of [-.97,.97]) part.box(m.bronze,.085,spring+rise*.86-sill,.10,x,(spring+rise*.86+sill)/2,.33);
    part.box(m.bronze,2*r,.10,.12,0,spring-.1,.33);
  }
  archBand(part,m.bronze,t=>archPoint(t,r-.13,spring,rise-.13),t=>archPoint(t,r,spring,rise),.40,0,16);
  api.archivolt(part,m,r,spring,rise,.60,FRONT-.1,FRONT+.13,true);
  archBand(part,m.trim,t=>archPoint(t,r+.6,spring,rise+.6),t=>archPoint(t,r+.72,spring,rise+.72),FRONT+.10,0,16);
  for(const s of [-1,1]) {
    part.box(m.trim,.74,.34,.24,s*3.25,spring-.12,FRONT+.06);
    part.box(m.trim,1.06,8.5,.14,s*4.40,4.72,FRONT+.05);
    part.panel(m.relief,.62,6.3,s*4.40,5.02,FRONT+.13);
    part.box(m.brass,.045,7.9,.05,s*4.86,4.9,FRONT+.13);
    part.panel(m.roundel,.86,.86,s*3.42,8.38,FRONT+.02);
    // Granite skirting, cream torus and gilt bead form the baseboard.
    const w=2.1,x=3.95;
    part.box(m.granite,w,.42,.30,s*x,.21,FRONT);
    part.box(m.trim,w,.17,.36,s*x,.50,FRONT);
    part.box(m.brass,w,.045,.38,s*x,.605,FRONT);
  }
  if(!door) {
    part.box(m.granite,5.8,.36,.10,0,.18,.60);
    part.box(m.brass,5.8,.04,.13,0,.385,.60);
  }
  part.box(m.stone,10,.85,FRONT-BACK,0,9.62,(FRONT+BACK)/2);
  part.panel(m.frieze,9.97,.62,0,9.62,FRONT+.02);
  for(const y of [9.24,10]) part.box(m.trim,10,.15,.30,0,y,FRONT);
  mezzanine(part,api,m,10.05);
  balcony(part,m,railing);
  part.box(m.stone,10,2.78,FRONT-BACK,0,15.83,(FRONT+BACK)/2);
  crownBand(part,m);
  return part;
}
// An open balcony on carved brackets, in front of the arcaded upper storey.
function balcony(part,m,railing) {
  const y=10.05,z=FRONT+1.5;
  part.box(m.trim,10,.20,1.62,0,y-.10,FRONT+.81);
  part.box(m.brass,10,.05,1.68,0,y-.225,FRONT+.82);
  for(const x of [-4.4,-1.52,1.52,4.4]) for(const [h,reach,at] of [[.24,1.24,y-.36],[.24,.82,y-.6],[.22,.42,y-.83]])
    part.box(m.trim,.34,h,reach,x,at,FRONT+reach/2);
  railing(part,10,5,y,z);
}
function crownBand(part,m) {
  part.panel(m.frieze,9.97,.80,0,15.02,FRONT+.02);
  part.box(m.ribs,10,1.30,.10,0,16.22,FRONT+.02,0,2.26);
  for(const y of [14.53,15.5,16.99]) part.box(m.trim,10,.17,.40,0,y,FRONT);
  part.box(m.brass,10,.05,.46,0,15.61,FRONT);
}

// The outer face of the Riwaq's two upper floors, open above the ground
// passage. Its floor lines follow the 6 m and 12 m gallery decks.
function courtWall(api,m) {
  const part=new api.Assembly('Zone 1 • Mataf-side gallery wall');
  const low=2.62;
  part.box(m.stone,10,.62,FRONT-BACK,0,low+.31,(FRONT+BACK)/2);
  for(const y of [3.24,9.02]) {
    mezzanine(part,api,m,y);
    part.box(m.trim,10,.16,.30,0,y-.05,FRONT);
  }
  part.box(m.stone,10,1.42,FRONT-BACK,0,8.33,(FRONT+BACK)/2);
  part.panel(m.frieze,9.97,.74,0,8.36,FRONT+.02);
  part.box(m.stone,10,3.82,FRONT-BACK,0,15.31,(FRONT+BACK)/2);
  part.panel(m.ribs,9.9,.72,0,13.96,FRONT+.02,1.5);
  for(const x of [-4.86,4.86]) part.box(m.trim,.28,14.3,.20,x,9.9,FRONT+.04);
  part.box(m.brass,10,.05,.34,0,2.66,FRONT);
  crownBand(part,m);
  return part;
}

// The gate transom sits above the clear 5.4 m doorway.
function gateLining(api,m) {
  const {Assembly,lancet,archPoint}=api;
  const part=new Assembly('Zone 1 • inner entrance arches');
  const bottom=5.45,spring=10.51,rise=3.53,r=3.42;
  part.box(m.stone,10,17.22-bottom,.2,0,(17.22+bottom)/2,.099);
  part.box(m.granite,10,.568,.36,0,bottom+.284,.15);
  lancet(m.backlight,0,bottom+.57,spring,r+.02,rise,.215,part);
  lancet(m.screen,0,bottom+.62,spring,r-.06,rise-.08,.30,part,2.35);
  for(const x of [-1.14,1.14]) part.box(m.bronze,.09,spring+rise*.84-bottom,.12,x,(bottom+spring+rise*.84)/2,.31);
  part.box(m.bronze,2*r,.11,.14,0,spring-.1,.31);
  for(const s of [-1,1]) {
    part.box(m.trim,.21,spring-bottom-.54,.24,s*3.231,(bottom+spring+.54)/2,.301);
    part.box(m.stone,.77,spring-bottom,.458,s*3.82,(bottom+spring)/2,.28);
    part.box(m.trim,1.063,.46,.59,s*3.82,spring-.23,.316);
    part.panel(m.relief,.54,spring-bottom-1.72,s*3.82,(spring+bottom+.49)/2,.527);
    part.box(m.brass,.062,13.79-bottom,.08,s*4.28,(bottom+14.3)/2,.362);
  }
  api.archivolt(part,m,r,spring,rise,.764,.208,.569,true);
  archBand(part,m.relief,t=>archPoint(t,r+.77,spring,rise+.77),t=>archPoint(t,r+1.056,spring,rise+1.056),.472,.65);
  part.box(m.ribs,10,1.54,.264,0,16.26,.245,0,2.26);
  part.panel(m.frieze,9.97,.846,0,15.021,.429);
  for(const y of [14.51,15.55,16.991]) part.box(m.trim,10,.171,.414,0,y,.294);
  return part;
}

// Dark marble squares with a gilt line frame each plinth. Saudi floor air
// conditioning feeds the halls through grilles beside the column bases.
function flat(part,mat,w,d,y,x=0,z=0) {horizontal(part,mat,w,d,y,false,x,z);}
function frameInlay(part,m,w,d,band,y) {
  for(const s of [-1,1]) {
    flat(part,m.inset,w,band,y,0,s*(d-band)/2);flat(part,m.inset,band,d-2*band,y,s*(w-band)/2,0);
    const g=.035,iw=w-2*band-.10,id=d-2*band-.10;
    flat(part,m.gilt,iw,g,y,0,s*(id-g)/2);flat(part,m.gilt,g,id-2*g,y,s*(iw-g)/2,0);
  }
}
function columnInlay(Assembly,m,shade) {
  const p=new Assembly('Zone 1 • column floor inlays and brass vents');
  frameInlay(p,m,3.5,3.5,.16,.008);
  for(let i=0;i<4;i++) {
    const a=i*PI/2;
    p.add(m.grille,new THREE.PlaneGeometry(.92,.23).rotateX(-PI/2),1.29*sin(a),.009,1.29*cos(a),a);
  }
  flat(p,shade,3.6,3.6,.026);
  return p;
}
function aisleInlay(Assembly,m) {
  const p=new Assembly('Zone 1 • walkway border inlays');
  flat(p,m.inset,1,.24,.008);
  for(const s of [-1,1]) flat(p,m.gilt,1,.035,.008,0,s*.19);
  return p;
}

function sconce(Assembly,m,high) {
  const lamp=new Assembly(high?'Zone 1 • brass wall sconces':'Zone 1 • recess brass sconces');
  lamp.box(m.bronze,.31,.73,.17,0,0,.091);
  lamp.box(m.brass,.128,.125,.77,0,.185,.408);
  lantern(lamp,m,0,0,.726,.94,high);
  if(high) {
    lamp.panel(m.halo,3.65,3.65,0,0,1.05);
    lamp.panel(m.wallBounce,3.1,5.2,0,-.15,.035);
  }
  return lamp;
}

// A lens at the foot of a bronze-framed recess grazes the stone above it.
function wallWasher(Assembly,m) {
  const p=new Assembly('Zone 1 • recessed wall-washer sconces');
  for(const s of [-1,1]) {
    p.box(m.bronze,.045,.74,.085,s*.215,0,.030);
    p.box(m.bronze,.475,.045,.085,0,s*.3475,.030);
    p.box(m.brass,.014,.65,.030,s*.186,0,.052);
  }
  p.box(m.void,.39,.65,.010,0,0,-.004);
  p.add(m.plaster,new THREE.PlaneGeometry(.36,.46).rotateX(-.10),0,.075,.030);
  p.box(m.glow,.30,.085,.040,0,-.245,.022);
  p.box(m.bronze,.36,.030,.060,0,-.185,.034);
  p.add(uplightFinishes().wash,uplightWash().scale(.72,3.6,1),0,-.18,.085);
  return p;
}

// Use the original four-barrel rack and reading stands without moving,
// recolouring or reparenting a single instance in the inner Riwaq.
function racks(riwaq,sourceName,name,poses,group) {
  const source=riwaq.root.getObjectByName(sourceName);
  for(const part of source.children) {
    const instance=new THREE.InstancedMesh(part.geometry,part.material,poses.length);
    instance.name=name;
    poses.forEach((pose,i)=>instance.setMatrixAt(i,pose));
    finishInstances(instance,true);
    group.add(instance);
  }
}

// A filtered plan of the light fittings (red) and piers (green) gives
// the polished marble a soft view-dependent reflection in one pass. The
// overlay follows only the two hall polygons, below the carpet surface.
// No scene capture, extra lights, or changes to the piazza shader.
function marbleSheen(outline,hole,posts,tiers,rings,hanging,along,across) {
  const vertices=[];
  const box=new THREE.Box2();
  const points=[...outline,...hole];
  for(const p of outline) box.expandByPoint(p);
  for(const tri of THREE.ShapeUtils.triangulateShape(outline.slice(),[hole.slice()])) {
    for(const i of tri.reverse()) vertices.push(points[i].x,.004,points[i].y);
  }
  const origin=box.getCenter(new V());
  const size=Math.ceil(max(...box.getSize(new V()).toArray()))+30;
  const atlas=canvas(2048,2048,(ctx,n)=>{
    ctx.fillStyle='black'; ctx.fillRect(0,0,n,n);
    ctx.translate(n/2,n/2);ctx.scale(n/size,n/size);ctx.translate(-origin.x,-origin.y);
    ctx.globalCompositeOperation='lighter';
    function spot(x,z,r,rgb) {
      const g=ctx.createRadialGradient(x,z,0,x,z,r);
      g.addColorStop(0,rgb);g.addColorStop(.34,rgb);g.addColorStop(1,'black');
      ctx.fillStyle=g;ctx.fillRect(x-r,z-r,2*r,2*r);
    }
    for(const pose of posts.matrices) spot(pose.elements[12],pose.elements[14],1.43,'#00f500');
    for(const lamp of [tiers,rings,hanging]) for(const pose of lamp.matrices) {
      const x=pose.elements[12],z=pose.elements[14];
      if(lamp===rings) { // lit rings
        for(const r of [5,3.16]) {
          ctx.beginPath();ctx.arc(x,z,r,0,turn);
          stroke(ctx,'#560000',1.05);stroke(ctx,'#ee0000',.48);
        }
      } else {
        spot(x,z,1.46,'red');
        if(lamp===tiers) for(let k=0;k<8;k++) {
          spot(x+2.06*sin(k*PI/4),z+2.06*cos(k*PI/4),.85,'#cb0000');
        }
      }
    }
  },true);
  atlas.wrapS=atlas.wrapT=THREE.ClampToEdgeWrapping;
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{atlas:{value:atlas},centre:{value:origin},span:{value:size},along:{value:along},across:{value:across}},
    vertexShader:`
      uniform vec2 centre, along, across;
      uniform float span;
      varying vec2 baseUV, slope, vAt, vSlab;
      varying vec3 eyeRay;
      void main() {
        vec4 world=modelMatrix*vec4(position,1.);
        eyeRay=world.xyz-cameraPosition;
        vAt=vec2(dot(position.xz,along),dot(position.xz,across));
        // The same metre grid as the slab below, so both joints coincide.
        vSlab=vec2(.8*position.x+.6*position.z,-.6*position.x+.8*position.z)+vec2(1.6,.23);
        vec2 scale=vec2(1.,-1.)/span;
        baseUV=.5+(position.xz-centre)*scale;
        slope=scale*eyeRay.xz/max(-eyeRay.y,.12);
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader:`
      uniform sampler2D atlas;
      varying vec2 baseUV, slope, vAt, vSlab;
      varying vec3 eyeRay;
      ${stonePattern}${footfall}
      void main() {
        // The worn middle of the nave returns a sharper, brighter image than
        // its margins, and dry joints interrupt it everywhere.
        float avenue=smoothstep(168.,186.,vAt.x)*(1.-smoothstep(357.,366.,vAt.x))*(1.-smoothstep(10.9,11.7,abs(vAt.y)));
        float path=avenue*walkedPath(vAt), margin=avenue*smoothstep(5.5,11.1,abs(vAt.y));
        float seams=joint(vSlab,vec2(.8,.95),.006);
        vec2 lampAt=baseUV+9.8*slope;
        float shine=texture2D(atlas,lampAt,1.35).r;
        // Honed stone never returns a sharp image, not even at the feet, so
        // the lookup along the nave has a floor on its blur.
        vec2 texel=fwidth(lampAt)*2048.;
        float blur=max(log2(max(max(texel.x,texel.y),1e-4))+1.35,2.7-.8*path);
        shine=mix(shine,textureLod(atlas,lampAt,blur).r,avenue);
        shine*=(1.+.45*path-.30*margin)*(1.-.72*seams);
        float shade=0.;
        for(int k=1;k<=4;k++)
          shade+=texture2D(atlas,baseUV+float(k)*.78*slope,1.25).g;
        float highlight=.37*shine;
        float opacity=(highlight+.061*shade)*(1.-smoothstep(18.,76.,length(eyeRay)));
        vec3 tint=mix(vec3(.048,.04,.033),vec3(1.,.78,.39),smoothstep(0.,.045,highlight));
        gl_FragColor=vec4(tint,opacity);
        #include <colorspace_fragment>
      }`
  });
  const film=new THREE.Mesh(geometry,material);
  film.name='Zone 1 • polished marble light reflections';
  film.renderOrder=1;
  return film;
}

export function buildExpansionHalls(api) {
  const {Assembly,plan,sitePoint,siteYaw,trace,boundary,frame,riwaq,architecture,
    colliders,base,edge}=api;
  const north=sitePoint(1,0),east=sitePoint(0,1);
  const m=hallMaterials(base);
  const group=new THREE.Group();
  group.name='Zone 1 • expansion prayer halls';
  group.layers.set(3);
  const grid=new Map(),columns=[],stations=[];
  const shelves=[],greenStands=[],burgundyStands=[],dispensers=[];
  const carpet=api.hallModels.carpet, {tile,lift,height}=carpet;
  const rows=carpetRows('Zone 1 • floral prayer rows',carpet);
  const rugs=new Assembly('Zone 1 • floral prayer rows');
  fitModel(carpet.model,rugs);
  const stats={columns:0,arches:0,courtBays:0,coffers:0,carpets:0,rings:0,chandeliers:0,pendants:0,
    sconces:0,carts:0,shelves:0,rahals:0,dispensers:0,wallBays:0,transoms:0,counters:0,cabinets:0,slim:0,lanterns:0,runners:0,circles:0,chairs:0,bookcases:0};
  group.userData.counts=stats;
  // One footprint: every bay under the outer roof between the perimeter
  // and the Riwaq. The Mas'a strip beyond 140 m east keeps its own module.
  const wingF=boundary(trace([[-190,-201],[-169,-222],[-38,-222],[-38,-108],
    [-109,-88],[-169,-71],[-190,-96]]));
  const wingA=boundary([...trace([[144,-109],[165,-109],[165,-146],[130,-177]]),
    ...plan.rim,...trace([[236,103],[236,72],[201,72],[201,48],[149,48],[149,78],[144,82]])]);
  const strip=[sitePoint(74,140),sitePoint(-102,140)];
  const near=q=>plan.outline.findIndex(p=>p.distanceTo(q)<.01);
  const [from,to]=strip.map(near);
  const footprint=[...plan.outline.slice(0,from+1),...plan.outline.slice(to)];
  const shell=boundary(footprint),court=boundary(riwaq.roofEdge),terrace=boundary(edge);
  const depthAt=p=>max(shell.distance(p.x,p.y),-court.distance(p.x,p.y));
  const contains=p=>depthAt(p)<.001;
  const inside=(p,margin)=>depthAt(p)<-margin;
  // Wing names the nave a point belongs to. The four connecting halls
  // around the court face it along the nearest survey axis.
  function wing(p) {
    if(wingA.distance(p.x,p.y)<.001) return 'abdullah';
    if(wingF.distance(p.x,p.y)<.001) return 'fahd';
    const u=p.dot(north),v=p.dot(east);
    return abs(u)>abs(v) ? (u>0?'north':'south') : (v>0?'east':'west');
  }
  function fits(center,yaw,w,d,margin=0) {
    const f=frame(center,yaw);
    for(const x of [-w/2,0,w/2]) for(const z of [-d/2,0,d/2]) {
      const p=f.at(x,z);
      if(!inside(p,margin)) return false;
    }
    return true;
  }

  // Emit the original detailed assemblies once. Camera movement never
  // changes their transforms, fixture counts or material assignments.
  const nave=buildNave(api,m,{canvas,archBand,ring,frameInlay,visibleFaces});
  const inNave=p=>nave.at(p.dot(north),p.dot(east));
  const post=pillar(Assembly,m,true),slim=aislePillar(Assembly,m,api.hallModels.column);
  const lanterns=aisleChandelier(Assembly,m,api.hallModels.lantern);
  const chairs=new Assembly('Zone 1 • sheikh chairs');
  fitModel(api.hallModels.chair,chairs);
  // Tall cases stand at the columns. The low ones under the wall screens
  // stay, so that they do not cover the lit mashrabiya.
  const bookcases=new Assembly('Zone 1 • oak Quran bookcases');
  bookcase(bookcases,api.hallModels.mushaf);
  const arches=arcade(api,m,true);
  const coffer=ceiling(Assembly,m,true);
  const hanging=pendant(Assembly,m,true);
  const tiers=chandelier(Assembly,m,true);
  const rings=emeraldRings(Assembly,m,true);
  const screens=wallBay(api,m,false,nave.railing),doorways=wallBay(api,m,true,nave.railing);
  const courtside=courtWall(api,m);
  const portals=gateLining(api,m);
  const lamps=sconce(Assembly,m,true),recessLamps=sconce(Assembly,m,false),washers=wallWasher(Assembly,m);
  const cabinets=new Assembly('Zone 1 • flush service cabinets');
  serviceCabinet(cabinets,m,.80,1.06,0,0,0);
  const counters=new Assembly('Zone 1 • Zamzam counters');
  zamzamCounter(counters,m);
  const plinths=columnInlay(Assembly,m,m.postShade),slimPlinths=columnInlay(Assembly,m,m.aisleShade),borders=aisleInlay(Assembly,m);
  const footing=new Assembly('Zone 1 • stepped column footings');
  footing.box(m.granite,1.52,2.9,1.52,0,-1.55,0);
  const corners=new Assembly('Zone 1 • projecting corner piers');
  corners.box(m.stone,2.62,17.2,2.62,0,8.6,0);
  corners.box(m.granite,2.80,.42,2.80,0,.21,0);
  for(const [w,h,y] of [[2.84,.17,.5],[2.80,.16,9.24],[2.80,.16,10],[2.84,.18,14.53],[2.86,.18,15.5],[2.92,.2,16.99]])
    corners.box(m.trim,w,h,w,0,y,0);
  corners.box(m.brass,2.88,.045,2.88,0,.605,0);
  for(let i=0;i<4;i++) {
    const a=i*PI/2;
    corners.panel(m.relief,.62,7.4,1.325*sin(a),4.9,1.325*cos(a),0,a);
    corners.panel(m.relief,.62,3.6,1.325*sin(a),12.25,1.325*cos(a),0,a);
  }
  const cornice=new Assembly('Zone 1 • court edge cornice');
  cornice.box(m.trim,1,.34,.40,0,16.98,0);
  cornice.box(m.brass,1,.06,.46,0,16.80,0);
  const dark=new Assembly('Zone 1 • contact shade');
  const discs=new Assembly('Zone 1 • marble medallions');
  const glow=new Assembly('Zone 1 • warm pools of light');
  const ceilingEdge=new Assembly('Zone 1 • perimeter soffits');
  const jamb=new Assembly('Zone 1 • portal linings');
  const head=new Assembly('Zone 1 • carved beam');
  horizontal(dark,m.shade,1,1,.025);
  horizontal(discs,m.inlay,1,1,.008);
  horizontal(glow,m.floorBounce,1,1,height+.005);
  const upper=new Assembly('Zone 1 • ceiling light halos');
  horizontal(upper,m.ceilingBounce,1,1,17.05,true);
  const pools=new Assembly('Zone 1 • sconce floor pools');
  horizontal(pools,m.floorBounce,3.6,2.6,.022,false,0,1.35);
  const stars=new Assembly('Zone 1 • gilded wall medallions');
  stars.add(m.brass,new THREE.CylinderGeometry(.43,.47,.05,32).rotateX(PI/2),0,0,.03);
  stars.add(m.bronze,new THREE.CylinderGeometry(.35,.35,.02,32).rotateX(PI/2),0,0,.055);
  for(const a of [0,PI/4]) stars.add(m.brass,new THREE.BoxGeometry(.40,.40,.03).rotateZ(a),0,0,.066);
  stars.add(m.brass,new THREE.SphereGeometry(.105,14,8).scale(1,1,.45),0,0,.085);
  const diffusers=new Assembly('Zone 1 • linear aisle diffusers');
  flat(diffusers,m.grille,2.8,.17,.009);
  for(const s of [-1,1]) flat(diffusers,m.gilt,2.9,.028,.009,0,s*.105);
  head.box(m.plaster,1,1.26,.93,0,16.574,0);
  head.box(m.trim,1,.18,1.25,0,15.878,0);
  for(const s of [-1,1]) head.panel(m.frieze,1,.62,0,16.42,.477*s,0,s<0?PI:0);
  jamb.box(m.trim,1.44,5.4,.22,0,2.7,.1);
  jamb.box(m.granite,1.53,.53,.32,0,.265,.154);
  jamb.panel(m.relief,.77,3.76,0,2.75,.242);
  for(const x of [-.54,.54]) jamb.box(m.brass,.044,4.78,.04,x,2.98,.231);

  // The same rosette plate closes every irregular edge bay up to the walls.
  // It sits just below the original slab, behind the deeper coffers.
  {
    const rings=[footprint,riwaq.roofEdge,api.naveHole],points=rings.flat();
    const vertices=[],uv=[],indices=[];
    for(const v of points) {
      vertices.push(v.x,17.191,v.y);
      uv.push(v.dot(north)/18,v.dot(east)/18);
    }
    for(const tri of THREE.ShapeUtils.triangulateShape(footprint.slice(),[riwaq.roofEdge.slice(),api.naveHole.slice()])) indices.push(...tri);
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geo.setIndex(indices);geo.computeVertexNormals();
    ceilingEdge.add(m.ceiling,geo);
  }
  ceilingEdge.place(new V());

  const clearRoutes=(p,margin)=>{
    const u=p.dot(north),v=p.dot(east);
    switch(wing(p)) {
      case 'abdullah': return abs(v)<margin || abs(u-207)<margin || abs(u-279)<margin || abs(u-351)<margin;
      case 'fahd': return abs(u+104)<margin || abs(v+122)<margin || abs(v+171)<margin;
      case 'north': case 'south': return abs(v)<margin;
      default: return abs(u)<margin;
    }
  };
  function support(p,i,j) {
    if(!contains(p)) return false;
    grid.set(i*512+j,p);
    const major=inNave(p);
    // Every second line parallel to the nave carries the slim pillar.
    // Columns on the court steps keep their long footings.
    const aisle=!major && (wing(p)==='fahd'?i:j)%2===0 && terrace.distance(p.x,p.y)>=5;
    columns.push({p,i,j,major,aisle});
    if(major) {
      nave.pier(p);
      dark.place(p,siteYaw,8.4,1,6.2);
      stats.columns++;
      colliders.add(p,siteYaw,4.7,3.2,0,17.2);
      return true;
    }
    if(aisle) {
      slim.place(p,siteYaw);slimPlinths.place(p,siteYaw);
      dark.place(p,siteYaw,4.9,1,4.9);
      stats.columns++;stats.slim++;
      colliders.add(p,siteYaw,2*FOOT-.1,2*FOOT-.1,0,1.2);
      colliders.add(p,siteYaw,2.05,2.05,7.4,ARCH_SPRING);
      return true;
    }
    post.place(p,siteYaw);
    dark.place(p,siteYaw,4.64,1,4.64);
    // Columns on the steps down to the court stand on longer footings.
    if(terrace.distance(p.x,p.y)<2) footing.place(p,siteYaw);
    else plinths.place(p,siteYaw);
    stats.columns++;
    // The original 1.52 m collision block at grade is retained by the
    // caller. The luminous capital widens above head height.
    colliders.add(p,siteYaw,2.15,2.15,7.65,9.68);
    return true;
  }

  // fitModel centres the chair on its footprint. It faces local +z.
  function chair(p,yaw) {
    chairs.place(p,yaw,1,1,1,height);
    colliders.add(p,yaw,.84,.96,height,height+1.6);
    stats.chairs++;
  }

  function structure() {
    for(const {p,i,j,major,aisle} of columns) {
      for(const step of [512,1]) {
        const key=i*512+j;
        const q=grid.get(key+step) || grid.get(key+2*step);
        if(!q) continue;
        const other=inNave(q);
        // The vault replaces the flat beams across the raised nave.
        if(major && other && step===1) continue;
        const center=p.clone().lerp(q,.5),full=p.distanceTo(q);
        // Arches start at the face of the wide nave piers, not at their axis.
        const trim=step===512?1.41:.51,a=major?trim:0,b=other?trim:0,span=full-a-b;
        center.addScaledVector(q.clone().sub(p).normalize(),(a-b)/2);
        const yaw=-Math.atan2(q.y-p.y,q.x-p.x);
        if(!fits(center,yaw,span,1.54,.5)) continue;
        // Paired 18 m arches frame normal bays. Over double-width axial
        // aisles the deep continuous beam leaves the approach uninterrupted.
        if(span>20) head.place(center,yaw,span);
        else {
          arches.place(center,yaw,span/18);
          stats.arches++;
        }
      }
      if(clearRoutes(p,6) || terrace.distance(p.x,p.y)<5) continue;
      const slot=(((i*3+j*5)%11)+11)%11;
      if(slot!==0) {
        // Keep the Zamzam carts at their original columns and furnish the
        // others. Each case backs onto the granite plinth.
        const water=slot===5;
        if(!water && slot%3!==1) continue;
        const facing=siteYaw+(i%2?0:PI)+(major?PI/2:0), size=water?DISPENSER:BOOKCASE;
        const spot=frame(p,facing).at(0,major?2.38+size.depth/2:(aisle?FOOT+.03:.84)+size.depth/2);
        if(water) dispensers.push(new THREE.Matrix4().makeRotationY(facing).setPosition(spot.x,0,spot.y));
        else bookcases.place(spot,facing);
        dark.place(spot,facing,size.width*1.34,1,size.depth*2.2);
        colliders.add(spot,facing,size.width,size.depth,0,size.height);
        stats[water?'dispensers':'bookcases']++;
        continue;
      }
      const yaw=siteYaw+(i%2?0:PI)+(major?PI/2:0);
      const center=frame(p,yaw).at(0,major?2.90:aisle?FOOT+.41:1.31);
      const pose=new THREE.Matrix4().makeRotationY(yaw).setPosition(center.x,0,center.y);
      stations.push(pose);
      dark.place(center,yaw,3.15,1,1.54);
      colliders.add(center,yaw,2.07,.76,0,1.46);
      stats.carts++;
    }
  }

  let bay=0;
  function wall(center,yaw,width) {
    if(!contains(center)) return;
    const f=frame(center,yaw);
    const p=f.at(0,-1.78),door=bay%3===1;
    (door?doorways:screens).place(p,yaw+PI,width/10);
    colliders.add(f.at(0,-2.16),yaw,width,1.20,0,17.22);
    dark.place(f.at(0,-2.9),yaw,width*1.45,1,3.4);
    lamps.place(f.at(.44*width,-2.63),yaw+PI,1,1,1,5.19);
    pools.place(f.at(.44*width,-2.63),yaw+PI);
    stars.place(f.at(.5*width,-2.63),yaw+PI,1,1,1,8.32);
    // A second bracket lights the deep arch itself, clear of the opening.
    recessLamps.place(f.at(0,-1.90),yaw+PI,.62,.62,.62,door?6.35:5.65);
    // The other pilaster holds a recessed washer, and a cabinet by each door.
    const pilaster=f.at(-.44*width,-2.63);
    washers.place(pilaster,yaw+PI,1,1,1,2.62);
    if(door) {cabinets.place(pilaster,yaw+PI,1,1,1,1.40);stats.cabinets++;}
    stats.wallBays++;stats.sconces+=2;
    // Furnish the screened bays. Doorways stay clear.
    if(!door && terrace.distance(center.x,center.y)>12 && bay%6!==3) {
      // One plumbed counter fills the arch, or a pair of bookcases.
      const water=bay%6===2,size=water?COUNTER:SHELF,depth=-2.84-size.depth/2;
      for(const x of water?[0]:[-1.05,1.05]) {
        const spot=f.at(x,depth);
        if(!inside(spot,.5)) continue;
        if(water) counters.place(spot,yaw+PI);
        else shelves.push(new THREE.Matrix4().makeRotationY(yaw+PI).setPosition(spot.x,0,spot.y));
        dark.place(spot,yaw,size.width*1.3,1,size.depth*2.2);
        colliders.add(spot,yaw,size.width,size.depth,0,size.height);
        stats[water?'counters':'shelves']++;
      }
    }
    bay++;
  }

  // Pedestrian mouths under the four skybridges. Transoms start above the
  // clear height and slim returns wrap the ends of the facade.
  function bridgeMouths() {
    for(const g of plan.bridges) {
      for(const x of [-4.5,4.5]) portals.place(g.at(x,-1.78),g.yaw+PI,.9);
      for(const side of [-1,1]) {
        corners.place(g.at(side*8.78,-.05),g.yaw,.26,1,1.98);
        colliders.add(g.at(side*8.78,-.05),g.yaw,.75,5.3,0,17.22);
        lamps.place(g.at(side*8.78,-2.68),g.yaw+PI,.8,.8,.8,4.4);
        stats.sconces++;
      }
      stats.transoms+=2;
    }
  }

  // Walls stop short at corners that project into the hall. Wrap the raw
  // facade ends there with the same courses as the adjoining bays.
  function wallCorners() {
    const n=footprint.length;
    for(let i=0;i<n;i++) {
      const p=footprint[i],a=footprint[(i+n-1)%n],b=footprint[(i+1)%n];
      const t0=p.clone().sub(a).normalize(),t1=b.clone().sub(p).normalize();
      if(p.distanceTo(strip[0])<1 || p.distanceTo(strip[1])<1 || t0.distanceTo(t1)<.05) continue;
      const probe=t0.clone().sub(t1).normalize();
      if(shell.distance(p.x+probe.x,p.y+probe.y)>0) continue;
      const right=abs(t0.dot(t1))<.02;
      for(const [t,s] of right?[[t0,1]]:[[t0,1],[t1,-1]]) {
        let normal=new V(-t.y,t.x);
        const back=p.clone().addScaledVector(t,-s*2).addScaledVector(normal,.5);
        if(shell.distance(back.x,back.y)>0) normal.negate();
        const spot=p.clone().addScaledVector(t,s*1.24).addScaledVector(normal,1.24);
        const yaw=Math.atan2(normal.x,normal.y);
        corners.place(spot,yaw);
        colliders.add(spot,yaw,2.7,2.7,0,17.22);
      }
    }
  }

  // Finish the hall side of the Riwaq without touching its own batches.
  function courtLining() {
    for(const {a,b,entrance} of riwaq.rearBays) {
      const center=a.clone().lerp(b,.5),delta=b.clone().sub(a);
      let yaw=Math.atan2(-delta.y,delta.x);
      if(sin(yaw)*center.x+cos(yaw)*center.y<0) yaw+=PI;
      const f=frame(center,yaw),width=delta.length();
      cornice.place(f.at(0,1.30),yaw,width*1.02);
      if(entrance) continue;
      courtside.place(f.at(0,.36),yaw,width/10);
      lamps.place(f.at(0,1.08),yaw,.9,.9,.9,8.36-2.3);
      stats.courtBays++;stats.sconces++;
    }
  }

  function gates() {
    for(const g of plan.gates) {
      if(g.name==='Al-Salam') continue; // Mas'a side
      for(const x of [-10.8,0,10.8]) {
        portals.place(g.at(x,-11.79),g.yaw+PI,1.08);
        stats.transoms++;
      }
      for(const x of [-15.39,-5.4,5.4,15.39]) {
        jamb.place(g.at(x,-11.65),g.yaw+PI);
        lamps.place(g.at(x,-11.89),g.yaw+PI,1,1,1,3.94);
        pools.place(g.at(x,-11.89),g.yaw+PI);
        stats.sconces++;
      }
      for(const side of [-1,1]) {
        // Narrow stone returns close the step between the two linings.
        corners.place(g.at(side*15.84,-12.82),g.yaw,.30,1,.82);
        // Cover the interior return of each minaret plinth as well as
        // the face opposite the hall. No lining spans a clear doorway.
        const x=side*21.6;
        screens.place(g.at(x,-13.09),g.yaw+PI,1.12);
        colliders.add(g.at(x,-13.52),g.yaw,11.3,1.05,0,17.22);
        recessLamps.place(g.at(x,-13.21),g.yaw+PI,.62,.62,.62,5.65);
        doorways.place(g.at(x+side*6.21,-7.36),g.yaw+side*PI/2,1.05);
        colliders.add(g.at(x+side*6.61,-7.36),g.yaw,1.15,10.5,0,17.22);
        stats.sconces++;stats.wallBays+=2;
      }
    }
  }

  function fixture(p,main,passage,aisle=false) {
    if(main) {
      rings.place(p,siteYaw);
      discs.place(p,siteYaw,14,1,14);
      stats.rings++;
    } else if(passage) {
      hanging.place(p,siteYaw);
      stats.pendants++;
    } else if(aisle) {
      lanterns.place(p,siteYaw);
      stats.lanterns++;
    } else {
      tiers.place(p,siteYaw);
      stats.chandeliers++;
    }
    const spread=main?21:passage?8.5:13;
    glow.place(p,siteYaw,spread,1,spread);
    upper.place(p,siteYaw,spread*.82,1,spread*.82);
  }
  function ceilingBay(u,v,width=18,depth=18) {
    const p=sitePoint(u,v);
    if(!fits(p,siteYaw,width-.01,depth-.01,.32)) return;
    coffer.place(p,siteYaw,width/18,1,depth/18);
    stats.coffers++;
  }

  // Prayer carpets lie joined, row against row. Blocks that stand side by side
  // in neighbouring bays are joined too, so one carpet runs on past several
  // columns. The marble stays bare along the column lines between the rows and
  // on every path. `room` and `reach` are the width and depth that a block may
  // take. Rows face the court. Stands sit on the front border of the carpet, in
  // pairs beside the columns, so the centre of each block stays open.
  const blocks=[];
  function prayerBlock(p,yaw,room,reach,stands,flanking=false) {
    const width=Math.floor(room/tile.x)*tile.x,count=Math.floor(reach/tile.z),depth=count*tile.z;
    if(!fits(p,yaw,width,depth,3)) return;
    if(terrace.distance(p.x,p.y)<max(width,depth)/2+1.5) return;
    blocks.push({p,yaw,width,depth,count,stands,flanking,wing:wing(p)});
  }
  function stand(spot,yaw,burgundy) {
    (burgundy?burgundyStands:greenStands).push(new THREE.Matrix4().makeRotationY(yaw).setPosition(spot.x,height,spot.y));
    colliders.add(spot,yaw,RAHAL.width,RAHAL.depth,height,height+RAHAL.height);
    stats.rahals++;
  }
  // A study circle: the only place where the carpets lie apart. The sheikh's
  // chair stands on a rug of its own at the front of the bay, with its back to
  // the court. The students face it, on short rows that widen with distance.
  const STRIP=.55,CIRCLE=[2,3,3,4,4];
  // Bay centres as [north, east], in full bays far apart.
  const STUDY=[[225,-28],[297,28],[243,45],[315,-63],[261,-135],[189,-189],[-153,-153],[-63,-189]];
  function studyCircle({p,yaw}) {
    const f=frame(p,yaw),seat=-5.75;
    const rug=(cols,z)=>{
      const w=cols*tile.x/2,d=tile.z/2;
      rows.block(f.at(-w,z-d),f.at(w,z-d),f.at(w,z+d),f.at(-w,z+d),cols,1);
      stats.runners++;
    };
    rug(1,seat);
    chair(f.at(0,seat),yaw);
    CIRCLE.forEach((cols,row)=>rug(cols,seat+3.1+row*(tile.z+STRIP)));
    // Open mushafs in front of the first two rows of students.
    [[-2.6,0],[-1.1,0],[1.1,0],[2.6,0],[-4.1,1],[4.1,1]].forEach(([x,row],k)=>
      stand(f.at(x,seat+3.1+row*(tile.z+STRIP)-.36),yaw,k%2));
    stats.carpets++;
  }
  function layCarpets() {
    const local=(a,b)=>{const d=b.p.clone().sub(a.p),f=frame(new THREE.Vector2(),a.yaw),x=f.at(1,0),z=f.at(0,1);return [d.dot(x),d.dot(z)];};
    const circles=blocks.filter(({p})=>STUDY.some(([u,v])=>abs(p.dot(north)-u)<2 && abs(p.dot(east)-v)<2));
    circles.forEach(studyCircle);
    stats.circles=circles.length;
    const open=new Set(blocks.filter(b=>!circles.includes(b)));
    while(open.size) {
      const [first]=open,run=[first];
      open.delete(first);
      for(const side of [-1,1]) for(let end=first,next;;end=next) {
        next=[...open].find(b=>{
          if(b.yaw!==end.yaw || b.count!==end.count || b.wing!==end.wing || b.flanking || end.flanking) return false;
          const [x,z]=local(end,b);
          return x*side>16 && x*side<20 && abs(z)<.05;
        });
        if(!next) break;
        open.delete(next);
        side<0?run.unshift(next):run.push(next);
      }
      layRun(run,local);
    }
  }
  function layRun(run,local) {
    const {yaw,depth,count,flanking}=run[0],f=frame(run[0].p,yaw);
    const start=-run[0].width/2,end=local(run[0],run.at(-1))[0]+run.at(-1).width/2;
    const cols=Math.round((end-start)/tile.x);
    rows.block(f.at(start,-depth/2),f.at(end,-depth/2),f.at(end,depth/2),f.at(start,depth/2),cols,count,0,flanking);
    if(flanking) for(let row=0;row<count;row++) for(let i=0;i<cols;i++)
      rugs.place(f.at((i+.5)*tile.x+start,(row+.5)*tile.z-depth/2),yaw,1,1,1,lift);
    for(const s of [-1,1]) {
      borders.place(f.at((start+end)/2,s*(depth/2+.34)),yaw,end-start+1.16);
      borders.place(f.at((s<0?start:end)+s*.34,0),yaw+PI/2,depth+.2);
    }
    stats.runners++;
    for(const b of run) {
      stats.carpets++;
      if(!b.stands) continue;
      const g=frame(b.p,yaw);
      for(const side of [-1,1]) [.55,1.45].forEach((gap,k)=>stand(g.at(side*(b.width/2-gap),-depth/2+.36),yaw,k));
    }
  }

  const facing={abdullah:PI/2,north:PI/2,fahd:PI,west:PI,south:-PI/2,east:0};
  function furnish() {
    // Structural centre lines run along the ground-floor entrance axes.
    // The quieter bays on either side receive parallel prayer rows.
    for(let i=-11;i<=21;i++) for(let j=-16;j<=7;j++) {
      const u=i*18+9,v=j*18+9,p=sitePoint(u,v);
      if(!inside(p,4)) continue;
      const zone=wing(p),yaw=siteYaw+facing[zone];
      const alongU=zone==='abdullah' || zone==='north' || zone==='south';
      const linking=zone!=='abdullah' && zone!=='fahd';
      const axial=zone==='fahd'?abs(u+104)<16:abs(alongU?v:u)<12;
      const passage=zone==='abdullah'?abs(u-279)<5 || abs(u-207)<5 : zone==='fahd' && abs(v+122)<7;
      // A full prayer row reaches another seven metres beyond its centre.
      // Leave room for that edge alongside the gate's minaret returns.
      const byGate=(margin=0)=>plan.gates.some(g=>{
        const d=p.clone().sub(g.center);
        return abs(d.x*cos(g.yaw)-d.y*sin(g.yaw))<29+margin &&
          abs(d.x*sin(g.yaw)+d.y*cos(g.yaw))<16+margin;
      });
      if(byGate()) continue;
      // Centre the suspended rings on rosettes, with smaller return
      // coffers filling the balance of each double-width aisle.
      if(zone==='abdullah' && axial && u>NAVE.from && u<NAVE.to) {
        // The raised vault covers these bays.
      } else if(zone!=='fahd' && axial) {
        if(alongU) {
          ceilingBay(u,Math.sign(v)*13.5,18,9);
          if(v>0) ceilingBay(u,0);
        } else {
          ceilingBay(Math.sign(u)*13.5,v,9,18);
          if(u>0) ceilingBay(0,v);
        }
      } else if(zone==='fahd' && axial && v===-171) {
        if(u===-99) {
          ceilingBay(-120,v,12,18);
          ceilingBay(-104,v,20,18);
          ceilingBay(-92,v,4,18);
        }
      } else ceilingBay(u,v);
      if(!axial && inside(p,6)) {
        if(passage) {
          for(const sign of [-1,1]) {
            const lamp=zone==='abdullah'?sitePoint(u,v+4.5*sign):sitePoint(u+4.5*sign,v);
            if(inside(lamp,5)) fixture(lamp,false,true);
          }
        } else {
          // Lanterns light the aisles beside the nave and every second one
          // after that. The tiered brass fittings hang between them.
          const aisle=zone==='abdullah'?(abs(v)-27)%36===0:zone==='fahd' && i%2===0;
          fixture(p,false,linking && zone!=='north' && (i+j)%2!==0,aisle);
        }
      }
      if(byGate(7.1)) continue;
      const stands=(i+j)%2===0;
      // Blocks next to the nave stand clear of the wide pier plinths.
      const beside=zone==='abdullah' && abs(v)===27 ? Math.sign(v)*.94 : 0;
      if(zone==='abdullah' && axial) {
        // Side rows line the nave, clear of the 14 m floor medallions.
        if(abs(u-207)>10 && abs(u-279)>10 && abs(u-351)>10)
          prayerBlock(sitePoint(u,Math.sign(v)*13.3),yaw,4.4,14.3,false,u>NAVE.from && u<NAVE.to);
      } else if(passage || zone==='abdullah' && abs(u-351)<10) {
        // Shallow rows leave a 7 m marble cross-aisle down the middle.
        for(const s of [-1,1]) {
          const q=zone==='abdullah'?sitePoint(u+s*6.1,v+beside):sitePoint(u,v+s*6.1);
          prayerBlock(q,yaw,15,2.6,false);
        }
      } else if(!axial && !clearRoutes(p,zone==='fahd'?10:9)) prayerBlock(sitePoint(u,v+beside),yaw,15,14.3,stands);
    }
    for(const u of [99,117,135,153,171,189,207,225,243,261,279,297,315,333,351,369]) {
      const p=sitePoint(u,0);
      if(!inside(p,4)) continue;
      const main=[207,279,351].includes(u);
      if(u>NAVE.from && u<NAVE.to) {
        // Five large fittings hang on the axis, one in every other bay.
        const hero=nave.lamps.includes(u),spread=hero?22:15;
        glow.place(p,siteYaw,spread,1,spread);
        // A second, tighter pool lies directly beneath each large fitting.
        if(hero) glow.place(p,siteYaw,12.5,1,12.5);
        if(main) discs.place(p,siteYaw,14,1,14);
      } else fixture(p,main,false);
      if(!main && u>=171 && (u-171)%36===0) discs.place(p,siteYaw,8,1,8);
    }
    // Continuous supply grilles line the nave and the three cross-aisles.
    for(let u=153;u<=369;u+=9) for(const s of [-1,1])
      if(inside(sitePoint(u,s*10),3)) diffusers.place(sitePoint(u,s*10),siteYaw);
    // Inlaid lines lead down the spine to the far arch and break at the medallions.
    for(const [a,b] of [[183,199.7],[214.3,238.7],[247.3,271.7],[286.3,310.7],[319.3,343.7]])
      for(const s of [-1,1]) borders.place(sitePoint((a+b)/2,s*2.2),siteYaw,b-a);
    for(const s of [-1,1]) borders.place(sitePoint(270,s*8.6),siteYaw,174);
    for(const u of [207,279,351]) for(let v=-234;v<=90;v+=9) for(const s of [-1,1]) {
      const q=sitePoint(u+s*3.45,v);
      if(abs(v)>17 && inside(q,6)) diffusers.place(q,siteYaw+PI/2);
    }
    for(const t of [99,117,135]) for(const q of [sitePoint(-t,0),sitePoint(0,t),sitePoint(0,-t)])
      if(inside(q,6) && plan.gates.every(g=>g.center.distanceTo(q)>14)) fixture(q,false,false);
    for(const v of [-195,-171,-147,-123]) {
      const p=sitePoint(-104,v);
      fixture(p,v===-171,false);
      if(v===-147 || v===-195) discs.place(p,siteYaw,8.5,1,8.5);
    }
  }

  const joined=(...list)=>({matrices:list.flatMap(part=>part.matrices)});
  function finish() {
    structure();gates();wallCorners();bridgeMouths();furnish();layCarpets();courtLining();
    for(const assembly of [post,slim,lanterns,chairs,bookcases,slimPlinths,arches,coffer,hanging,tiers,rings,rugs,screens,doorways,courtside,portals,lamps,
                           recessLamps,washers,cabinets,counters,plinths,borders,footing,cornice,corners,upper,pools,stars,diffusers,dark,discs,glow,ceilingEdge,head,jamb,...nave.parts]) assembly.emit(group);
    racks(riwaq,'Riwaq • Zamzam stations','Zone 1 • four-barrel Zamzam cart',stations,group);
    racks(riwaq,'Riwaq • Quran shelves','Zone 1 • Quran shelves',shelves,group);
    racks(riwaq,'Riwaq • green mushaf rahals','Zone 1 • green mushaf rahals',greenStands,group);
    racks(riwaq,'Riwaq • burgundy mushaf rahals','Zone 1 • burgundy mushaf rahals',burgundyStands,group);
    racks(riwaq,'Riwaq • Zamzam dispensers','Zone 1 • Zamzam dispensers',dispensers,group);
    architecture.add(group,marbleSheen(footprint,edge,joined(post,slim,nave.piers),tiers,joined(rings,nave.pendants),hanging,north,east));
    architecture.add(skylightAir({wells:nave.wells,radius:3.9,top:nave.rim,floor:.05}));
    return rows.finish(architecture);
  }
  return {support,wall,finish,contains};
}
