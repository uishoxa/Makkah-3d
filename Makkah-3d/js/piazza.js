import * as THREE from 'three';
import { configure, metal, sobelNormals, surface } from './textures.js';
import { bounceFinishes, floorPool } from './fittings.js';
import { dials } from './dials.js';
import { inscribe, sheet } from './wayfinding.js';

// Forecourt between King Abdulaziz Gate and the Clock Tower podium, in the
// podium's frame: +Z runs towards the gate and X = 0 is the shared axis.
const {PI,abs,sin,cos,hypot,min,max}=Math;
const TAU=2*PI;
const LEVEL=.007;

// Which points are open pavement, clear of the mosque and the plaza edge.
export function openPavement(abraj,exterior) {
  const c=cos(abraj.rotation.y),s=sin(abraj.rotation.y),{x:ox,z:oz}=abraj.position;
  const walls=exterior.footprint;
  function outside(px,pz,clearance) {
    let inside=false;
    for(let i=0,j=walls.length-1;i<walls.length;j=i++) {
      const a=walls[j],b=walls[i],dx=b.x-a.x,dz=b.y-a.y;
      if((a.y>pz)!==(b.y>pz) && px<a.x+(pz-a.y)*dx/dz) inside=!inside;
      const t=max(0,min(1,((px-a.x)*dx+(pz-a.y)*dz)/(dx*dx+dz*dz)));
      if(hypot(px-a.x-t*dx,pz-a.y-t*dz)<clearance) return false;
    }
    return !inside;
  }
  return (x,z,clearance=2.4)=>{
    const px=ox+c*x+s*z,pz=oz-s*x+c*z;
    return exterior.piazza.distance(px,pz)<-clearance && outside(px,pz,clearance);
  };
}

function medallionMap() {
  return configure(new THREE.CanvasTexture(sheet(256,256,ctx=>{
    ctx.fillStyle='#cbb68e';ctx.fillRect(0,0,256,256);
    ctx.translate(128,128);
    for(const [r,c] of [[116,'#39434a'],[98,'#efe6d3'],[62,'#39434a'],[48,'#c9a868']]) {
      ctx.fillStyle=c;
      for(let k=0;k<2;k++) {const q=r*.72;ctx.fillRect(-q,-q,2*q,2*q);ctx.rotate(PI/4);}
    }
  })),true,false);
}
function grilleFinish() {
  const n=128,height=new Float32Array(n*n);
  const canvas=sheet(n,n,ctx=>{
    ctx.fillStyle='#8f938f';ctx.fillRect(0,0,n,n);
    ctx.fillStyle='#17191a';
    for(let i=0;i<4;i++) ctx.fillRect(i*32+9,14,14,n-28);
    const d=ctx.getImageData(0,0,n,n).data;
    for(let i=0;i<height.length;i++) height[i]=d[4*i]/255;
  });
  const normal=sheet(n,n,ctx=>ctx.putImageData(new ImageData(sobelNormals(height,n,n,3),n,n),0,0));
  return new THREE.MeshStandardMaterial({name:'Linear drainage grille',map:configure(new THREE.CanvasTexture(canvas)),
    normalMap:configure(new THREE.CanvasTexture(normal),false),...metal(.38,.7)});
}

// Bands are cut into one non-overlapping sheet, so no two inlays ever share
// a plane. Each cell takes its stone from the two bands that cross it.
function paving(root,open,gateLine) {
  const core=.75,edge=.97;
  const across=[-62,-44,-26,-9.4,9.4,26,44,62],along=[112,128,144,160,176].filter(z=>z<gateLine-4);
  const tactile=[gateLine-1.2,gateLine-31];
  const cuts=(centres,from,to,extra=[])=>[...new Set([from,to,...extra,...centres.flatMap(c=>[c-edge,c-core,c+core,c+edge])])]
    .filter(v=>v>=from && v<=to).sort((a,b)=>a-b);
  const xs=cuts(across,-70,70,[-12.2,12.2]),zs=cuts(along,108.6,gateLine-.5,tactile.flatMap(z=>[z-.34,z+.34]));
  const kind=(centres,v)=>{
    const d=min(...centres.map(c=>abs(v-c)));
    return d<core?2:d<edge?1:0;
  };
  const stones={
    granite:new THREE.MeshStandardMaterial({color:0x6c7478,...surface('granite')}),
    beige:new THREE.MeshStandardMaterial({color:0xd8c096,...surface('limestone')}),
    thassos:new THREE.MeshStandardMaterial({color:0xfff4e2,...surface('marble')}),
    medallion:new THREE.MeshStandardMaterial({map:medallionMap(),roughness:.36}),
    drain:grilleFinish()
  };
  const parts=Object.fromEntries(Object.keys(stones).map(k=>[k,{p:[],uv:[],i:[]}]));
  function quad(name,x0,x1,z0,z1,unit) {
    const g=parts[name],k=g.p.length/3;
    for(const [x,z,u,v] of [[x0,z0,0,1],[x0,z1,0,0],[x1,z1,1,0],[x1,z0,1,1]]) {
      g.p.push(x,LEVEL,z);
      g.uv.push(...unit===0?[u,v]:[x/unit,-z/unit]);
    }
    g.i.push(k,k+1,k+2,k,k+2,k+3);
  }
  const split=(a,b)=>{const n=Math.ceil((b-a)/3);return Array.from({length:n},(_,i)=>[a+(b-a)*i/n,a+(b-a)*(i+1)/n]);};
  for(let i=1;i<xs.length;i++) for(let j=1;j<zs.length;j++) {
    const x=(xs[i]+xs[i-1])/2,z=(zs[j]+zs[j-1])/2,a=kind(across,x),b=kind(along,z);
    if(abs(x)<12.2 && tactile.some(t=>abs(z-t)<.34)) continue;
    const name=a===2&&b===2?'medallion':a===1||b===1?'beige':a||b?'granite':abs(x)<8.6?'thassos':null;
    if(!name) continue;
    for(const [x0,x1] of split(xs[i-1],xs[i])) for(const [z0,z1] of split(zs[j-1],zs[j]))
      if([[x0,z0],[x0,z1],[x1,z0],[x1,z1]].every(([u,v])=>open(u,v,.9))) quad(name,x0,x1,z0,z1,name==='medallion'?0:name==='thassos'?4:2);
  }
  // Linear drains beside the podium steps and at the foot of the gate towers.
  for(const s of [-1,1]) for(let x=13;x<46;x+=1.2) quad('drain',min(s*x,s*(x+1.2)),max(s*x,s*(x+1.2)),107.5,107.78,.28);
  for(const s of [-1,1]) for(let x=14;x<26;x+=1.2) quad('drain',min(s*x,s*(x+1.2)),max(s*x,s*(x+1.2)),gateLine-.35,gateLine-.07,.28);
  const group=new THREE.Group();
  group.name='Piazza • crafted paving';
  for(const [name,{p,uv,i}] of Object.entries(parts)) {
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    g.setIndex(i);g.computeVertexNormals();
    Object.assign(stones[name],{polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
    const mesh=new THREE.Mesh(g,stones[name]);
    mesh.name='Piazza • '+name+' paving';
    mesh.receiveShadow=true;
    group.add(mesh);
  }
  root.add(group);
}

// Site map drawn from the model's own plan, turned so that a visitor facing the
// mosque from the podium sees it ahead, with the gate nearest.
function siteMap(exterior,abraj) {
  const canvas=sheet(1024,704,ctx=>{
    ctx.fillStyle='#efe6d0';ctx.fillRect(0,0,1024,704);
    ctx.fillStyle='#075a41';ctx.fillRect(0,0,1024,122);
    ctx.fillStyle='#d9b25f';ctx.fillRect(0,122,1024,6);
    ctx.fillStyle='#fff8e2';inscribe(ctx,'المسجد الحرام',760,60,420,82);
    ctx.font='600 44px "Segoe UI",Arial,sans-serif';ctx.fillText('Masjid al-Haram',40,76);
    ctx.save();
    ctx.beginPath();ctx.rect(0,128,1024,500);ctx.clip();
    ctx.translate(512,400);
    const a=abraj.rotation.y,k=.66;
    // Podium +Z leads into the mosque, which is up on the board.
    const at=(x,z)=>[-(cos(a)*x-sin(a)*z)*k,-(sin(a)*x+cos(a)*z)*k];
    const trace=(points,scale=1)=>{ctx.beginPath();for(const p of points) ctx.lineTo(...at(p.x*scale,(p.y??p.z)*scale));ctx.closePath();};
    trace(exterior.piazza.points);ctx.fillStyle='#ddcfae';ctx.fill();
    trace(exterior.footprint);ctx.fillStyle='#8fb3a0';ctx.fill();
    ctx.strokeStyle='#075a41';ctx.lineWidth=4;ctx.stroke();
    ctx.beginPath();ctx.arc(0,0,54,0,TAU);ctx.fillStyle='#fffdf5';ctx.fill();ctx.stroke();
    ctx.fillStyle='#17171a';ctx.fillRect(-8,-7,16,14);
    for(const gate of exterior.gates) {
      const [x,y]=at(gate.center.x,gate.center.y);
      ctx.beginPath();ctx.arc(x,y,9,0,TAU);ctx.fillStyle='#d49a2c';ctx.fill();
    }
    const here=exterior.gates.find(g=>g.name==='King Abdulaziz').at(0,34),[x,y]=at(here.x,here.y);
    ctx.beginPath();ctx.arc(x,y,11,0,TAU);ctx.fillStyle='#c22a22';ctx.fill();
    ctx.restore();
    ctx.fillStyle='#c22a22';ctx.beginPath();ctx.arc(52,664,11,0,TAU);ctx.fill();
    ctx.fillStyle='#2b2a26';ctx.font='500 32px "Segoe UI",Arial,sans-serif';ctx.fillText('You are here',76,675);
    ctx.fillStyle='#d49a2c';ctx.beginPath();ctx.arc(840,664,10,0,TAU);ctx.fill();
    ctx.fillStyle='#2b2a26';ctx.fillText('Gates',862,675);
  });
  return new THREE.MeshStandardMaterial({name:'Site map board',map:configure(new THREE.CanvasTexture(canvas),true,false),roughness:.38});
}

function furniture(kit,m,open,poles,gateLine,map) {
  const free=(x,z)=>open(x,z,1.2) && poles.every(([a,b,r=.72])=>hypot(a-x,b-z)>r+1.1);
  const brushed=new THREE.MeshStandardMaterial({color:0xc59a52,...metal(.36,.9)});
  function bollard(x,z) {
    if(!free(x,z)) return;
    poles.push([x,z,.30]);
    kit.origin(x,0,z);
    kit.drum(m.granite,0,0,0,.09,.31,.31,8);
    kit.drum(m.pale,0,0,.09,.20,.28,.24,8);
    kit.drum(m.pale,0,0,.20,.80,.205,.175,8);
    // Raised flutes, so the shaft reads as carved.
    for(let i=0;i<8;i++) {const a=i*PI/4;kit.box(m.light,.195*sin(a),.49,.195*cos(a),.055,.50,.03,a);}
    kit.drum(m.bronze,0,0,.80,.85,.215,.215,8);
    kit.drum(m.pale,0,0,.85,.95,.25,.20,8);
    kit.ball(m.pale,0,1.03,0,.155);
  }
  function rail(x,z,yaw) {
    const c=cos(yaw),s=sin(yaw),spots=[-1,-.33,.33,1].map(t=>[x+t*1.05*c,z-t*1.05*s]);
    if(!spots.every(([a,b])=>free(a,b))) return;
    kit.origin(x,0,z,yaw);
    for(const u of [-1.05,1.05]) {
      kit.drum(brushed,u,0,0,.03,.15,.14,12);
      kit.drum(brushed,u,0,.03,1.0,.026,.026,10);
      kit.ball(brushed,u,1.03,0,.045);
    }
    for(const [y,t] of [[.98,.052],[.62,.028],[.26,.028]]) kit.box(brushed,0,y,0,2.1,t,t);
    return spots;
  }
  const blocks=[];
  for(const side of [-1,1]) {
    for(let i=0;i<10;i++) if(i%3!==2) blocks.push(rail(side*13.1,gateLine-9-i*2.6,PI/2));
    for(let z=112;z<gateLine-2;z+=5) {
      bollard(side*52,z);
      if(((z-112)/5)%2===0) blocks.push(rail(side*52,z+2.5,PI/2));
    }
    // A bollard line guards the vehicle side of the podium apron.
    for(let x=17;x<48;x+=5) bollard(side*x,109.4);
    for(const [z,yaw] of [[115,PI],[gateLine-14.5,0]]) {
      const x=side*20;
      if(!free(x,z)) continue;
      poles.push([x,z,.52]);
      kit.origin(x,0,z,yaw);
      kit.box(m.granite,0,.05,0,1.24,.10,.74);
      kit.box(m.pale,0,.46,0,1.0,.72,.46);
      kit.box(m.bronze,0,.80,-.04,1.08,.05,.46);
      kit.box(m.bronze,0,1.16,.02,1.24,.86,.05,0,0,-.62);
      const n=[sin(.62),cos(.62)];
      kit.add('panel',()=>new THREE.PlaneGeometry(),map,0,1.16+n[0]*.028,.02+n[1]*.028,1.16,.797,1,0,0,-.62);
      for(const s of [-1,1]) kit.ball(m.gold,s*.56,1.56,-.27,.034);
    }
  }
  for(const spots of blocks) if(spots) for(const [x,z] of spots) poles.push([x,z,.22]);
}

// Fine water vapour over the planters. One draw, moved in the vertex shader.
function coolingMist(root,sources) {
  const each=34,n=sources.length*each,seed=new Float32Array(n*4),position=new Float32Array(n*3);
  let k=7717;
  const random=()=>((k=Math.imul(k,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<n;i++) {
    const [x,z]=sources[Math.floor(i/each)];
    position.set([x,.9,z],i*3);
    seed.set([random(),random(),random(),random()],i*4);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(position,3));
  g.setAttribute('seed',new THREE.BufferAttribute(seed,4));
  const material=new THREE.ShaderMaterial({
    name:'Cooling mist',transparent:true,depthWrite:false,
    uniforms:{time:dials.time,amount:dials.mist},
    vertexShader:/* glsl */`
      attribute vec4 seed;uniform float time;varying float vLife;
      void main() {
        vLife=fract(seed.x+time*(.055+.03*seed.y));
        float a=6.2832*seed.z,r=(.35+1.9*vLife)*seed.w;
        vec3 p=position+vec3(cos(a)*r+.35*sin(time*.4+a)*vLife+.7*vLife*vLife,vLife*(2.6+1.9*seed.y),sin(a)*r);
        vec4 view=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*view;
        // A metre-scale puff, capped so a near one cannot flood the screen.
        gl_PointSize=min(190.,(620.+900.*vLife)/max(1.,-view.z));
      }`,
    fragmentShader:/* glsl */`
      uniform float amount;varying float vLife;
      void main() {
        float r=length(gl_PointCoord-.5)*2.;
        float a=amount*pow(max(0.,1.-r),1.6)*smoothstep(0.,.18,vLife)*(1.-smoothstep(.45,1.,vLife));
        if(a<.002) discard;
        gl_FragColor=vec4(.93,.96,1.,a);
      }`
  });
  const points=new THREE.Points(g,material);
  points.name='Piazza • cooling mist';
  points.frustumCulled=false;
  points.layers.set(3);
  root.add(points);
  return ()=>{points.visible=dials.mist.value>.001;};
}

export function buildForecourt({root,Kit,m,open,poles,gateLine,exterior}) {
  paving(root,open,gateLine);
  const lanterns=poles.filter(([, ,size])=>!size);
  const planters=poles.filter(([, ,size])=>size===1.62).map(([x,z])=>[x,z]);
  const kit=new Kit('Piazza • carved bollards, rails and maps');
  furniture(kit,m,open,poles,gateLine,siteMap(exterior,root));
  kit.emit(root);
  const pools=new Kit('Piazza • lantern light pools');
  for(const [x,z] of lanterns) {
    pools.origin(x,0,z);
    pools.add('pool',()=>floorPool(1),bounceFinishes().floor,0,.021,0,19,1,19);
  }
  pools.emit(root).traverse(node=>node.layers.set(3));
  return coolingMist(root,planters);
}
