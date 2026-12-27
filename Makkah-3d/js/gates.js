import * as THREE from 'three';
import { configure, metal, sobelNormals } from './textures.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bounceFinishes, uplight, uplightFinishes, uplightWash, UPLIGHTS } from './fittings.js';
import { boardFace, boardFinishes, BOARD, directionBoard, exitRow, inscribe, MATAF_ROW, sheet } from './wayfinding.js';

// Craftsmanship for the five monumental gates. Everything is fixed to the
// existing portal bays, so the passages, towers and arches do not move.
// Local +Z is the public face and Y is measured from the piazza.
const {PI,sin,cos}=Math;
const TAU=2*PI, BAY=10.8, TOWER=21.6;
const NAMES={'Al-Fath':'باب الفتح','Al-Salam':'باب السلام','King Abdulaziz':'باب الملك عبد العزيز',
  Umrah:'باب العمرة','King Fahd':'باب الملك فهد'};
// The leaves stand open against the jambs and leave 5.4 m clear.
const LEAF=Object.freeze({width:3,hinge:4.30,free:5.12,depth:.12,open:72*PI/180});

function pixels(canvas) {
  const {width:w,height:h}=canvas,data=canvas.getContext('2d').getImageData(0,0,w,h).data;
  return Float32Array.from({length:w*h},(_,i)=>data[4*i]/255);
}
function raster(bytes,w,h) {
  const canvas=sheet(w,h,ctx=>ctx.putImageData(new ImageData(bytes,w,h),0,0));
  return configure(new THREE.CanvasTexture(canvas),false,false);
}
function star(ctx,x,y,r,inner=.42,n=8) {
  ctx.beginPath();
  for(let i=0;i<2*n;i++) {
    const a=i*PI/n,s=i%2?r*inner:r;
    ctx.lineTo(x+s*cos(a),y+s*sin(a));
  }
  ctx.closePath();
}

// One row per gate. A coverage plate drives the relief, gilding and polish.
function plaqueFinish(names) {
  const W=1920,H=384;
  const frame=(ctx,ink)=>{
    for(const [inset,width] of [[22,10],[58,5]]) {
      ctx.strokeStyle=ink;ctx.lineWidth=width;ctx.strokeRect(inset,inset,W-2*inset,H-2*inset);
    }
    for(const s of [-1,1]) for(const [r,k] of [[78,.62],[46,.42]]) {
      star(ctx,W/2+s*820,H/2,r,k);ctx.lineWidth=7;ctx.stroke();
    }
  };
  const map=configure(new THREE.CanvasTexture(sheet(W,H*names.length,ctx=>names.forEach((name,i)=>{
    ctx.save();ctx.translate(0,i*H);
    ctx.fillStyle='#e2d6ba';ctx.fillRect(0,0,W,H);
    ctx.fillStyle='#3a3029';ctx.fillRect(27,27,W-54,28);ctx.fillRect(27,H-55,W-54,28);
    ctx.fillRect(27,27,28,H-54);ctx.fillRect(W-55,27,28,H-54);
    // A fine carved ground behind the letters.
    ctx.strokeStyle='#c4b391';ctx.lineWidth=2.5;
    for(let x=96;x<W-80;x+=64) for(let y=96;y<H-70;y+=64) {star(ctx,x,y,31,.52);ctx.stroke();}
    frame(ctx,'#e0a63d');
    ctx.strokeStyle='#2f2215';inscribe(ctx,NAMES[name],W/2,H/2,1470,262,20);
    const gilt=ctx.createLinearGradient(0,70,0,310);
    gilt.addColorStop(0,'#f7c65c');gilt.addColorStop(.5,'#d9982c');gilt.addColorStop(1,'#a86a14');
    ctx.fillStyle=gilt;inscribe(ctx,NAMES[name],W/2,H/2,1470,262);
    ctx.restore();
  }))),true,false);
  const w=W/2,h=H*names.length/2;
  const plate=soft=>pixels(sheet(w,h,ctx=>{
    ctx.scale(.5,.5);ctx.fillStyle='#000';ctx.fillRect(0,0,W,H*names.length);
    names.forEach((name,i)=>{
      ctx.save();ctx.translate(0,i*H);
      if(soft) {ctx.strokeStyle='#6a6a6a';inscribe(ctx,NAMES[name],W/2,H/2,1470,262,10);}
      frame(ctx,'#fff');ctx.fillStyle='#fff';inscribe(ctx,NAMES[name],W/2,H/2,1470,262);
      ctx.restore();
    });
  }));
  const gold=plate(false),orm=new Uint8ClampedArray(w*h*4);
  for(let i=0;i<gold.length;i++) {
    orm[4*i]=255;orm[4*i+1]=255*(.58+(.26-.58)*gold[i]);orm[4*i+2]=255*.92*gold[i];orm[4*i+3]=255;
  }
  const packed=raster(orm,w,h);
  const normalMap=raster(sobelNormals(plate(true),w,h,2.6),w,h);
  return new THREE.MeshStandardMaterial({name:'Gilded gate inscription',map,normalMap,
    roughness:1,metalness:1,roughnessMap:packed,metalnessMap:packed});
}

function doorFinish() {
  const W=512,H=1024;
  function draw(ctx,height) {
    const ink=(c,v)=>height?`rgb(${v},${v},${v})`:c;
    ctx.fillStyle=ink('#8a6231',120);ctx.fillRect(0,0,W,H);
    for(const [y,h] of [[640,250],[352,264],[92,236]]) {
      ctx.fillStyle=ink('#5c3d1c',42);ctx.fillRect(46,y,W-92,h);
      ctx.strokeStyle=ink('#d6a24d',225);ctx.lineWidth=9;ctx.strokeRect(46,y,W-92,h);
      ctx.save();ctx.beginPath();ctx.rect(54,y+8,W-108,h-16);ctx.clip();
      for(let i=0;i<4;i++) for(let j=0;j<3;j++) {
        const x=76+i*120,yy=y+h/2+(j-1)*120;
        for(const [r,k,c,v,l] of [[70,.62,'#c08f43',205,8],[41,.45,'#e4b765',235,5]]) {
          star(ctx,x,yy,r,k);ctx.strokeStyle=ink(c,v);ctx.lineWidth=l;ctx.stroke();
        }
        // Paired leaves of the arabesque between the stars.
        for(let q=0;q<4;q++) {
          ctx.save();ctx.translate(x+60,yy+60);ctx.rotate(q*PI/2+PI/4);
          ctx.beginPath();ctx.moveTo(4,0);ctx.bezierCurveTo(16,-17,32,-9,44,0);ctx.bezierCurveTo(32,9,16,17,4,0);
          ctx.fillStyle=ink('#b98739',190);ctx.fill();ctx.restore();
        }
        ctx.beginPath();ctx.arc(x,yy,11,0,TAU);ctx.fillStyle=ink('#ffd88a',255);ctx.fill();
      }
      ctx.restore();
    }
    for(const x of [22,W-22]) for(let y=30;y<H;y+=48) {
      ctx.beginPath();ctx.arc(x,y,9,0,TAU);ctx.fillStyle=ink('#e2b363',250);ctx.fill();
    }
  }
  const map=configure(new THREE.CanvasTexture(sheet(W,H,ctx=>draw(ctx,false))));
  const relief=pixels(sheet(W,H,ctx=>draw(ctx,true)));
  const normalMap=raster(sobelNormals(relief,W,H,2.2),W,H);
  return new THREE.MeshStandardMaterial({name:'Panelled bronze gate door',color:0xffe6c4,map,normalMap,...metal(.36,.84)});
}

function doorLeaf(Assembly,m,door,dark) {
  const leaf=new Assembly('Gates • open bronze doors'),{width:w,hinge,free,depth:d}=LEAF;
  const shape=new THREE.Shape();
  shape.moveTo(0,.04);shape.lineTo(w,.04);shape.lineTo(w,free);
  shape.quadraticCurveTo(w*.42,free-.10,0,hinge);
  const g=new THREE.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false,curveSegments:10}).translate(0,0,-d/2);
  const p=g.attributes.position,uv=g.attributes.uv;
  for(let i=0;i<p.count;i++) uv.setXY(i,p.getX(i)/w,p.getY(i)/5.2);
  g.setIndex(Array.from({length:p.count},(_,i)=>i));
  leaf.add(door,g);
  for(const y of [.62,1.9,3.3]) leaf.add(m.gold,new THREE.CylinderGeometry(.07,.07,.30,12),0,y,0);
  for(const s of [-1,1]) {
    leaf.box(dark,w-.08,.46,.025,w/2,.30,s*(d/2+.012));
    leaf.box(m.gold,w-.08,.022,.035,w/2,.545,s*(d/2+.016));
    const z=s*(d/2+.05);
    leaf.add(m.gold,new THREE.CylinderGeometry(.105,.125,.05,16).rotateX(PI/2),w-.33,1.34,s*(d/2+.022));
    leaf.add(m.gold,new THREE.SphereGeometry(.05,10,8),w-.33,1.34,z);
    leaf.add(m.gold,new THREE.TorusGeometry(.135,.019,8,24),w-.33,1.21,z+s*.012);
  }
  return leaf;
}

function sidePanel(Assembly,m,h,name) {
  const p=new Assembly(name),w=8.5;
  p.box(m.black,w,h,.16,0,0,.05);
  p.box(m.trim,w-.44,h-.44,.22,0,0,.06);
  p.box(m.black,w-.92,h-.92,.25,0,0,.06);
  p.box(m.gold,w-1.12,h-1.12,.27,0,0,.06);
  p.box(m.stone,w-1.22,h-1.22,.29,0,0,.06);
  p.panel(m.carved,w-1.6,h-1.6,0,0,.212,2.6);
  const r=Math.min(1.05,(h-1.6)*.42);
  for(const [s,mat,z] of [[1.12,m.black,.225],[1,m.trim,.24],[.80,m.gold,.25],[.70,m.stone,.262]])
    for(const a of [0,PI/4]) p.add(mat,new THREE.BoxGeometry(r*s*1.4,r*s*1.4,.03).rotateZ(a),0,0,z);
  p.add(m.gold,new THREE.SphereGeometry(r*.24,16,10).scale(1,1,.4),0,0,.28);
  return p;
}

function gateSconce(Assembly,m) {
  const lamp=new Assembly('Gates • brass wall sconces');
  lamp.box(m.gold,.26,1.05,.07,0,0,.035);
  lamp.box(m.gold,.07,.07,.42,0,.42,.24);
  lamp.drum(m.glow,.15,.19,-.30,.24,8,0,.44);
  for(const [a,b,lo,hi] of [[.21,.15,-.40,-.30],[.24,.20,.24,.31],[.04,.21,.31,.55],[.05,.03,-.52,-.40]]) lamp.drum(m.gold,a,b,lo,hi,8,0,.44);
  for(let i=0;i<8;i++) {
    const a=i*PI/4;
    lamp.box(m.gold,.022,.56,.022,.182*sin(a),-.03,.44+.182*cos(a),a);
  }
  lamp.panel(bounceFinishes().wall,3.4,6.4,0,.5,.012);
  return lamp;
}

export function buildGateDetails({Assembly,plan,m,architecture,colliders}) {
  const names=plan.gates.map(g=>g.name);
  const inscription=plaqueFinish(names),door=doorFinish(),signs=boardFinishes();
  const dark=new THREE.MeshStandardMaterial({name:'Dark bronze kickplate',color:0x3d2b1c,...metal(.44,.82)});
  const leaf=doorLeaf(Assembly,m,door,dark),lamp=gateSconce(Assembly,m);
  const low=sidePanel(Assembly,m,3.05,'Gates • lower engraved panels'),high=sidePanel(Assembly,m,5.1,'Gates • upper engraved panels');
  const beam=new Assembly('Gates • spandrel '+UPLIGHTS);
  uplight(beam,14.5);
  // The upper tier grazes from the string course. The ledge hides its lamps.
  const crown=new Assembly('Gates • upper facade washes');
  crown.add(uplightFinishes().wash,uplightWash().scale(2.6,13,1));
  const plaques=[],boards=[],frame=new Assembly('Gates • plaque and sign frames');
  // Unit frame: scaled to each plaque.
  frame.box(dark,1,1,1,0,0,0);
  const row=(geometry,i)=>{
    const uv=geometry.attributes.uv;
    for(let k=0;k<4;k++) uv.setY(k,1-(i+1-uv.getY(k))/names.length);
    return geometry;
  };
  plan.gates.forEach((gate,index)=>{
    const {yaw}=gate,pose=new THREE.Matrix4().makeRotationY(yaw).setPosition(gate.center.x,0,gate.center.y);
    const fix=(list,geometry,x,y,z)=>list.push(geometry.translate(x,y,z).applyMatrix4(pose));
    const mount=(x,y,z,w,h,d)=>frame.place(gate.at(x,z),yaw,w,h,d,y);
    fix(plaques,row(new THREE.PlaneGeometry(13,2.6),index),0,32.17,.205);
    mount(0,32.17,.13,13.16,2.74,.13);
    for(const x of [-BAY,0,BAY]) {
      fix(plaques,row(new THREE.PlaneGeometry(6.5,1.3),index),x,6.86,.085);
      mount(x,6.86,0,6.64,1.42,.15);
      for(const side of [-1,1]) {
        const turn=side>0?PI-LEAF.open:LEAF.open;
        leaf.place(gate.at(x+side*3.66,-.86),yaw+turn);
        const reach=LEAF.width/2;
        colliders.add(gate.at(x+side*(3.66-reach*cos(LEAF.open)),-.86-reach*sin(LEAF.open)),yaw+turn,LEAF.width,.2,0,5.1);
      }
    }
    // Backlit exit board under the centre passage soffit.
    const z=-5.75,y=4.78;
    fix(boards,boardFace(MATAF_ROW),0,y,z);
    fix(boards,boardFace(exitRow(gate.name),PI),0,y,z);
    mount(0,y,z,BOARD.width+.12,BOARD.height+.12,.115);
    for(const s of [-1,1]) mount(s*1.7,5.19,z,.05,.30,.05);
    for(const x of [-16.2,-5.4,5.4,16.2]) {
      lamp.place(gate.at(x,.60),yaw,1.35,1.35,1.35,4.6);
      beam.place(gate.at(x,1.86),yaw,1.25,1,1.25);
    }
    for(const x of [-13.4,-8.2,-2.6,2.6,8.2,13.4]) crown.place(gate.at(x,.82),yaw,1,1,1,20.55);
    for(const side of [-1,1]) {
      low.place(gate.at(side*TOWER,.81),yaw,1,1,1,4.42);
      high.place(gate.at(side*TOWER,.81),yaw,1,1,1,9.86);
      for(const s of [-1,1]) lamp.place(gate.at(side*TOWER+s*5.13,1.25),yaw,1.35,1.35,1.35,9.4);
    }
  });
  for(const [name,parts,material] of [['Gates • gilded name plaques',plaques,inscription],['Gates • illuminated exit boards',boards,signs.board]]) {
    const mesh=new THREE.Mesh(mergeGeometries(parts),material);
    mesh.name=name;
    mesh.frustumCulled=false;
    architecture.add(mesh);
  }
  return [leaf,lamp,low,high,beam,crown,frame];
}
