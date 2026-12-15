import * as THREE from 'three';

const {sin,cos,PI,abs,hypot,max} = Math;
const turn=2*PI;
const V=THREE.Vector2;

function canvas(width,height,draw,data=false) {
  const surface=document.createElement('canvas');
  surface.width=width;
  surface.height=height;
  draw(surface.getContext('2d'),width,height);
  const map=new THREE.CanvasTexture(surface);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.anisotropy=4;
  if(!data) map.colorSpace=THREE.SRGBColorSpace;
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

function hallMaterials(base,riwaq) {
  const standard=(color,opts={})=>new THREE.MeshStandardMaterial({color,roughness:.57,...opts});
  const scroll=scrollMap(),words=friezeMap(),plate=ceilingPlate(false);
  const envMap=base.gold.envMap;
  const marble=base.stone.map;
  const trim=standard(0xf1e6d2,{map:marble,roughness:.36});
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
  const fabric=riwaq.root.getObjectByName('Emerald prayer rows').material;
  const m={
    glow,trim,halo,spill,carpet:fabric,shade:decal(shadow),inlay:decal(medallionMap()),
    stone:standard(0xf2eeea,{map:marble,bumpMap:marble,bumpScale:.048,roughness:.39}),
    granite:standard(0x777c82,{map:base.grey.map,envMap,envMapIntensity:.23,roughness:.33}),
    verde:standard(0x407461,{map:base.grey.map,bumpMap:base.grey.map,bumpScale:.08,
      envMap,envMapIntensity:.19,roughness:.22}),
    band:standard(0x766249), plaster:standard(0xeddfc7),
    relief:standard(0xfffbf0,{map:scroll,bumpMap:scroll,bumpScale:.41}),
    frieze:standard(0xffffff,{map:words,bumpMap:words,bumpScale:.18,emissiveMap:words,
      emissive:0xffd687,emissiveIntensity:.24}),
    ceiling:standard(0xffffff,{map:plate,bumpMap:ceilingPlate(true),bumpScale:.58,emissiveMap:plate,
      emissive:0xffe5cb,emissiveIntensity:.28}),
    brass:standard(0xd49847,{metalness:.89,roughness:.27,envMap,envMapIntensity:1.04}),
    bronze:standard(0x825024,{metalness:.69,roughness:.44,envMap,envMapIntensity:.75}),
    emerald:standard(0x137254,{emissive:0x11b666,emissiveIntensity:.9}),
    ribs:base.carved,screen:base.screen,ablaq:base.ablaq,roundel:base.roundel
  };
  return m;
}

// These batches share a visibility test across every finish of an assembly.
// THREE.LOD.update receives the current camera before render-list traversal.
// Culling and near/far selection use fixed typed buffers, including for
// transforms behind the viewer. Walking collision never depends on a LOD.
class HallInstances extends THREE.LOD {
  constructor(ceiling) {
    super();
    this.name='Zone 1 • expansion prayer halls';
    this.ceiling=ceiling;
    this.layers.set(3);
    this.frustum=new THREE.Frustum();
    this.projection=new THREE.Matrix4();
    this.eye=new THREE.Vector3();
    this.batches=[];
  }
  addBatch(poses,detailed,coarse=[],range=44) {
    if(!poses.length) return;
    const meshes=[...detailed,...coarse];
    const box=new THREE.Box3();
    for(const mesh of meshes) {
      mesh.geometry.computeBoundingBox();
      box.union(mesh.geometry.boundingBox);
      mesh.layers.set(3);
      mesh.frustumCulled=false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.add(mesh);
    }
    const sphere=box.getBoundingSphere(new THREE.Sphere());
    const bounds=poses.map(p=>sphere.clone().applyMatrix4(p));
    const lists=[detailed,coarse].map(group=>({
      group,ids:new Int32Array(poses.length).fill(-1),changed:false,size:0
    }));
    this.batches.push({poses,bounds,lists,limit:coarse.length?range*range:Infinity});
  }
  install(fine,coarse,range) {
    const build=template=>{
      if(!template) return [];
      const group=new THREE.Group();
      template.matrices=fine.matrices;
      template.emit(group);
      return [...group.children];
    };
    this.addBatch(fine.matrices,build(fine),build(coarse),range);
  }
  update(camera) {
    this.eye.setFromMatrixPosition(camera.matrixWorld);
    const below=this.eye.y<this.ceiling+.5;
    // Instance bounds are in the local space of the elevated terrace.
    this.worldToLocal(this.eye);
    this.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(this.matrixWorld);
    this.frustum.setFromProjectionMatrix(this.projection);
    for(const batch of this.batches) {
      const {poses,bounds,lists,limit}=batch;
      for(const list of lists) {list.size=0;list.changed=false;}
      if(below) for(let i=0;i<poses.length;i++) {
        const sphere=bounds[i];
        if(!this.frustum.intersectsSphere(sphere)) continue;
        const target=lists[ this.eye.distanceToSquared(sphere.center)<limit ? 0 : 1 ];
        const row=target.size++;
        if(target.ids[row]===i) continue;
        target.changed=true;
        target.ids[row]=i;
        for(const mesh of target.group) mesh.setMatrixAt(row,poses[i]);
      }
      for(const list of lists) for(const mesh of list.group) {
        mesh.visible=list.size>0;
        mesh.count=list.size;
        if(list.changed) mesh.instanceMatrix.needsUpdate=true;
      }
    }
  }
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
function pillar(Assembly,m,high) {
  const p=new Assembly('Zone 1 • marble columns and luminous capitals');
  const granite=high?[[.01,-.13],[.817,-.13],[.817,.15],[.757,.20],[.757,.34],
    [.792,.38],[.792,.48],[.752,.52],[.719,.87],[.751,.91],[.751,.98],[.663,1.08]]:
    [[.812,-.1],[.812,.38],[.737,.5],[.737,.95],[.65,1.08]];
  turnProfile(p,m.granite,granite,8);
  turnProfile(p,m.stone,[[.68,1.075],[.693,1.15],[.629,1.25],[.597,1.42],[.573,6.84],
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
    for(const y of [2.58,4.11,5.6]) p.drum(m.band,.602-(y-1.35)*.0045,.602-(y-1.35)*.0045,y,y+.011,24);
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

function arcade(api,m,high) {
  const {Assembly,archPoint,stoneBlock}=api;
  const p=new Assembly('Zone 1 • carved pointed arches');
  const arch=(t,offset=0)=>archPoint(t,8.21+offset,10.02,5.24+offset);
  const n=high?24:12;
  for(let i=0;i<n;i++) {
    const a=arch(i*2/n-1),b=arch((i+1)*2/n-1);
    p.add(m.plaster,stoneBlock([a,b,[b[0],16.21],[a[0],16.21]],-.41,.41));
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
  p.drum(m.brass,.038,.038,11.6,17.12);
  p.drum(m.brass,.12,.29,16.74,17.12);
  lantern(p,m,0,10.48,0,1.52,high);
  if(high) glowCross(p,m,10.48,4.31);
  return p;
}

function chandelier(Assembly,m,high) {
  const p=new Assembly('Zone 1 • tiered brass chandeliers');
  const y=10.23;
  p.drum(m.brass,.087,.087,y,17.1,8);
  p.drum(m.brass,.219,.65,16.57,17.13,12);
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
        [.64*r*sin(a),17.14,.64*r*cos(a)],.046);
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

// Broad green marble panels sit behind the alternating voussoirs. The
// higher variant spans each gate transom and leaves the full opening below.
function lining(api,m,gate,high) {
  const {Assembly,lancet,archPoint}=api;
  const part=new Assembly(gate?'Zone 1 • inner entrance arches':'Zone 1 • verde marble niches');
  const bottom=gate?5.45:0;
  const spring=gate?10.51:7.93;
  const rise=gate?3.53:4.39;
  const r=3.42;
  part.box(m.stone,10,17.22-bottom,.2,0,(17.22+bottom)/2,.099);
  part.box(m.granite,10,.568,.36,0,bottom+.284,.15);
  lancet(m.granite,0,bottom+.57,spring,r+.02,rise,.207,part,3);
  lancet(m.verde,0,bottom+.75,spring,r-.23,rise-.27,.238,part,4);
  for(const s of [-1,1]) {
    part.box(m.trim,.21,spring-bottom-.54,.24,s*3.231,(bottom+spring+.54)/2,.301);
    part.box(m.stone,.77,spring-bottom,.458,s*3.82,(bottom+spring)/2,.28);
    part.box(m.granite,.918,.94,.58,s*3.82,bottom+.47,.29);
    part.box(m.trim,1.063,.46,.59,s*3.82,spring-.23,.316);
    part.box(m.verde,.615,14.42-bottom,.16,s*4.61,(14.42+bottom)/2,.264);
    if(high) {
      part.panel(m.relief,.54,spring-bottom-1.72,s*3.82,(spring+bottom+.49)/2,.527);
      part.box(m.brass,.062,13.79-bottom,.08,s*4.28,(bottom+14.3)/2,.362);
    }
  }
  if(high) api.archivolt(part,m,r,spring,rise,.764,.208,.569,true);
  else archBand(part,m.trim,t=>archPoint(t,r,spring,rise),t=>archPoint(t,r+.764,spring,rise+.764),.532,0,16);
  if(high) {
    archBand(part,m.relief,t=>archPoint(t,r+.77,spring,rise+.77),t=>archPoint(t,r+1.056,spring,rise+1.056),.472,.65);
  }
  part.panel(m.roundel,1.54,1.54,0,spring+rise*.473,.288);
  part.box(m.ribs,10,1.54,.264,0,16.26,.245,0,2.26);
  part.panel(m.frieze,9.97,.846,0,15.021,.429);
  for(const y of [14.51,15.55,16.991]) part.box(m.trim,10,.171,.414,0,y,.294);
  return part;
}

function sconce(Assembly,m,high) {
  const lamp=new Assembly('Zone 1 • brass wall sconces');
  lamp.box(m.bronze,.31,.73,.17,0,0,.091);
  lamp.box(m.brass,.128,.125,.77,0,.185,.408);
  lantern(lamp,m,0,0,.726,.94,high);
  if(high) lamp.panel(m.halo,3.65,3.65,0,0,1.05);
  return lamp;
}

// Use the original four-barrel rack and carpet assets without moving,
// recolouring or reparenting a single instance in the inner Riwaq.
function racks(riwaq,poses,group) {
  const source=riwaq.root.getObjectByName('Zamzam station sector');
  const copy=level=>source.levels[level].object.children.map(o=>{
    const instance=new THREE.InstancedMesh(o.geometry,o.material,poses.length);
    instance.name='Zone 1 • four-barrel Zamzam cart';
    instance.computeBoundingSphere();
    return instance;
  });
  group.addBatch(poses,copy(0),copy(1),28);
}

// A filtered plan of the light fittings (red) and piers (green) gives
// the polished marble a soft view-dependent reflection in one pass. The
// overlay follows only the two hall polygons, below the carpet surface.
// No scene capture, extra lights, or changes to the piazza shader.
function marbleSheen(zones,posts,tiers,rings,hanging) {
  const vertices=[];
  const box=new THREE.Box2();
  for(const zone of zones) {
    for(const p of zone.points) box.expandByPoint(p);
    for(const tri of THREE.ShapeUtils.triangulateShape(zone.points.slice(),[])) {
      for(const i of tri.reverse()) {
        const p=zone.points[i];
        vertices.push(p.x,.004,p.y);
      }
    }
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
      if(lamp===rings) {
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
    uniforms:{atlas:{value:atlas},centre:{value:origin},span:{value:size}},
    vertexShader:`
      uniform vec2 centre;
      uniform float span;
      varying vec2 baseUV, slope;
      varying vec3 eyeRay;
      void main() {
        vec4 world=modelMatrix*vec4(position,1.);
        eyeRay=world.xyz-cameraPosition;
        vec2 scale=vec2(1.,-1.)/span;
        baseUV=.5+(position.xz-centre)*scale;
        slope=scale*eyeRay.xz/max(-eyeRay.y,.12);
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader:`
      uniform sampler2D atlas;
      varying vec2 baseUV, slope;
      varying vec3 eyeRay;
      void main() {
        float shine=texture2D(atlas,baseUV+9.8*slope,1.35).r;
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

// One indexed surface for all prayer rows keeps the existing floor
// raycaster independent of visual LOD and the number of individual motifs.
function prayerRows(material) {
  const vertices=[],indices=[],uv=[];
  function row(center,yaw,width,depth) {
    const across=new V(cos(yaw),-sin(yaw));
    const along=new V(sin(yaw),cos(yaw));
    const base=vertices.length/3;
    const cols=Math.round(width/.88),rows=Math.round(depth/1.3);
    for(const [u,v] of [[0,0],[0,1],[1,1],[1,0]]) {
      const p=center.clone().addScaledVector(across,(u-.5)*width).addScaledVector(along,(v-.5)*depth);
      vertices.push(p.x,.016,p.y);
      uv.push(u*cols,(1-v)*rows);
    }
    indices.push(base,base+1,base+2,base,base+2,base+3);
  }
  function finish(parent) {
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    g.setIndex(indices);g.computeVertexNormals();
    const mesh=new THREE.Mesh(g,material);
    mesh.name='Zone 1 • emerald prayer rows';
    parent.add(mesh);
    return mesh;
  }
  return {row,finish};
}

export function buildExpansionHalls(api) {
  const {Assembly,plan,sitePoint,siteYaw,trace,boundary,frame,riwaq,architecture,
    colliders,deckY,base,edge}=api;
  const north=sitePoint(1,0),east=sitePoint(0,1);
  const m=hallMaterials(base,riwaq);
  const group=new HallInstances(deckY);
  const grid=new Map(),columns=[],stations=[];
  const carpet=prayerRows(m.carpet);
  const stats={columns:0,arches:0,coffers:0,carpets:0,rings:0,chandeliers:0,pendants:0,
    sconces:0,carts:0,wallBays:0,transoms:0};
  group.userData.counts=stats;
  const fahd=boundary(trace([[-190,-201],[-169,-222],[-38,-222],[-38,-108],
    [-109,-88],[-169,-71],[-190,-96]]));
  const abdullah=boundary([...trace([[144,-109],[165,-109],[165,-146],[130,-177]]),
    ...plan.rim,...trace([[236,103],[236,72],[201,72],[201,48],[149,48],[149,78],[144,82]])]);
  const terrace=boundary(edge);
  const zones=[fahd,abdullah];
  const contains=p=>zones.some(zone=>zone.distance(p.x,p.y)<.001);
  const inside=(p,margin)=>zones.some(zone=>zone.distance(p.x,p.y)<-margin);
  function fits(center,yaw,w,d,margin=0) {
    const f=frame(center,yaw);
    for(const x of [-w/2,0,w/2]) for(const z of [-d/2,0,d/2]) {
      const p=f.at(x,z);
      if(!inside(p,margin)) return false;
    }
    return true;
  }

  const pairs=[];
  function pair(factory,distance) {
    const fine=factory(true),coarse=factory(false);
    pairs.push([fine,coarse,distance]);
    return fine;
  }
  const post=pair(high=>pillar(Assembly,m,high),39);
  const arches=pair(high=>arcade(api,m,high),45);
  const coffer=pair(high=>ceiling(Assembly,m,high),48);
  const hanging=pair(high=>pendant(Assembly,m,high),36);
  const tiers=pair(high=>chandelier(Assembly,m,high),45);
  const rings=pair(high=>emeraldRings(Assembly,m,high),64);
  const niches=pair(high=>lining(api,m,false,high),46);
  const portals=pair(high=>lining(api,m,true,high),48);
  const lamps=pair(high=>sconce(Assembly,m,high),32);
  const dark=new Assembly('Zone 1 • contact shade');
  const discs=new Assembly('Zone 1 • marble medallions');
  const glow=new Assembly('Zone 1 • warm pools of light');
  const ceilingEdge=new Assembly('Zone 1 • perimeter soffits');
  const jamb=new Assembly('Zone 1 • portal linings');
  const head=new Assembly('Zone 1 • carved beam');
  horizontal(dark,m.shade,1,1,.025);
  horizontal(discs,m.inlay,1,1,.008);
  horizontal(glow,m.spill,1,1,.021);
  head.box(m.plaster,1,1.26,.93,0,16.574,0);
  head.box(m.trim,1,.18,1.25,0,15.878,0);
  for(const s of [-1,1]) head.panel(m.frieze,1,.62,0,16.42,.477*s,0,s<0?PI:0);
  jamb.box(m.verde,1.44,5.4,.22,0,2.7,.1);
  jamb.box(m.granite,1.53,.53,.32,0,.265,.154);
  jamb.panel(m.relief,.77,3.76,0,2.75,.242);
  for(const x of [-.54,.54]) jamb.box(m.brass,.044,4.78,.04,x,2.98,.231);

  // Fill the irregular perimeter triangles with the same rosette plate.
  // The patterned soffit sits just below the original slab, behind the
  // deeper, individually moulded coffers in the full structural bays.
  for(const zone of zones) {
    const vertices=[],uv=[],indices=[];
    for(const v of zone.points) {
      vertices.push(v.x,17.191,v.y);
      uv.push(v.dot(north)/18,v.dot(east)/18);
    }
    for(const tri of THREE.ShapeUtils.triangulateShape(zone.points.slice(),[])) indices.push(...tri);
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geo.setIndex(indices);geo.computeVertexNormals();
    ceilingEdge.add(m.ceiling,geo);
  }
  ceilingEdge.place(new V());

  const clearRoutes=(u,v,margin)=>{
    if(u>0) return abs(v)<margin || abs(u-207)<margin || abs(u-279)<margin || abs(u-351)<margin;
    return abs(u+104)<margin || abs(v+122)<margin || abs(v+171)<margin;
  };
  function support(p,i,j) {
    if(!contains(p)) return false;
    post.place(p,siteYaw);
    grid.set(i*512+j,p);
    columns.push({p,i,j});
    dark.place(p,siteYaw,4.64,1,4.64);
    stats.columns++;
    // The original 1.52 m collision block at grade is retained by the
    // caller. The luminous capital widens above head height.
    colliders.add(p,siteYaw,2.15,2.15,7.65,9.68);
    return true;
  }

  function structure() {
    for(const {p,i,j} of columns) {
      for(const step of [512,1]) {
        const key=i*512+j;
        const q=grid.get(key+step) || grid.get(key+2*step);
        if(!q) continue;
        const center=p.clone().lerp(q,.5),span=p.distanceTo(q);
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
      if((i*3+j*5)%11!==0 || clearRoutes(i*18,j*18,6)) continue;
      if(terrace.distance(p.x,p.y)<5) continue;
      const yaw=siteYaw+(i%2?0:PI);
      const center=frame(p,yaw).at(0,1.31);
      const pose=new THREE.Matrix4().makeRotationY(yaw).setPosition(center.x,0,center.y);
      stations.push(pose);
      dark.place(center,yaw,3.15,1,1.54);
      colliders.add(center,yaw,2.07,.76,0,1.46);
      stats.carts++;
    }
  }

  function wall(center,yaw,width) {
    if(!contains(center)) return;
    const f=frame(center,yaw);
    const p=f.at(0,-1.78);
    niches.place(p,yaw+PI,width/10);
    colliders.add(f.at(0,-1.981),yaw,width,.81,0,17.22);
    dark.place(f.at(0,-2.4),yaw,width*1.45,1,3.76);
    lamps.place(f.at(.386*width,-2.29),yaw+PI,1,1,1,5.19);
    stats.wallBays++;stats.sconces++;
  }

  function gates() {
    for(const g of plan.gates) {
      if(g.name!=='King Fahd' && g.name!=='Al-Fath') continue;
      for(const x of [-10.8,0,10.8]) {
        portals.place(g.at(x,-11.79),g.yaw+PI,1.08);
        stats.transoms++;
      }
      for(const x of [-15.39,-5.4,5.4,15.39]) {
        jamb.place(g.at(x,-11.65),g.yaw+PI);
        lamps.place(g.at(x,-11.89),g.yaw+PI,1,1,1,3.94);
        stats.sconces++;
      }
      for(const side of [-1,1]) {
        // Cover the interior return of each minaret plinth as well as
        // the face opposite the hall. No lining spans a clear doorway.
        const x=side*21.6;
        niches.place(g.at(x,-13.09),g.yaw+PI,1.12);
        colliders.add(g.at(x,-13.37),g.yaw,11.3,.75,0,17.22);
        lamps.place(g.at(x,-13.51),g.yaw+PI,1,1,1,5.02);
        niches.place(g.at(x+side*6.21,-7.36),g.yaw+side*PI/2,1.05);
        colliders.add(g.at(x+side*6.46,-7.36),g.yaw,.88,10.5,0,17.22);
        stats.sconces++;stats.wallBays+=2;
      }
    }
  }

  function fixture(p,main,passage) {
    if(main) {
      rings.place(p,siteYaw);
      discs.place(p,siteYaw,14,1,14);
      stats.rings++;
    } else if(passage) {
      hanging.place(p,siteYaw);
      stats.pendants++;
    } else {
      tiers.place(p,siteYaw);
      stats.chandeliers++;
    }
    glow.place(p,siteYaw,main?19:11,1,main?19:11);
  }
  function ceilingBay(u,v,width=18,depth=18) {
    const p=sitePoint(u,v);
    if(!fits(p,siteYaw,width-.01,depth-.01,.32)) return;
    coffer.place(p,siteYaw,width/18,1,depth/18);
    stats.coffers++;
  }

  function furnish() {
    // Structural centre lines run along the ground-floor entrance axes.
    // The quieter bays on either side receive parallel prayer rows.
    for(let i=-11;i<=21;i++) for(let j=-16;j<=5;j++) {
      const u=i*18+9,v=j*18+9,p=sitePoint(u,v);
      if(!inside(p,4)) continue;
      const northHall=u>0;
      const axial=northHall?abs(v)<12:abs(u+104)<16;
      const passage=northHall?abs(u-279)<5 || abs(u-207)<5 : abs(v+122)<7;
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
      if(northHall && axial) {
        ceilingBay(u,Math.sign(v)*13.5,18,9);
        if(v>0) ceilingBay(u,0);
      } else if(!northHall && axial && v===-171) {
        if(u===-99) {
          ceilingBay(-120,v,12,18);
          ceilingBay(-104,v,20,18);
          ceilingBay(-92,v,4,18);
        }
      } else ceilingBay(u,v);
      if(!axial && inside(p,6)) {
        if(passage) {
          for(const sign of [-1,1]) {
            const lamp=northHall?sitePoint(u,v+4.5*sign):sitePoint(u+4.5*sign,v);
            if(inside(lamp,5)) fixture(lamp,false,true);
          }
        } else fixture(p,false,false);
      }
      if(axial || passage || clearRoutes(u,v,10) || byGate(7.1) || terrace.distance(p.x,p.y)<14) continue;
      // Align rows within one prayer zone towards the central court.
      const yaw=siteYaw+(northHall?PI/2:PI);
      if(!fits(p,yaw,14.1,13.1,3.3)) continue;
      carpet.row(p,yaw,14.08,13);
      stats.carpets++;
    }
    for(const u of [171,189,207,225,243,261,279,297,315,333,351,369]) {
      const p=sitePoint(u,0);
      const main=[207,279,351].includes(u);
      fixture(p,main,false);
      if(!main && (u-171)%36===0) discs.place(p,siteYaw,8,1,8);
    }
    for(const v of [-195,-171,-147,-123]) {
      const p=sitePoint(-104,v);
      fixture(p,v===-171,false);
      if(v===-147 || v===-195) discs.place(p,siteYaw,8.5,1,8.5);
    }
  }

  function finish() {
    structure();gates();furnish();
    for(const [fine,far,range] of pairs) group.install(fine,far,range);
    for(const assembly of [dark,discs,glow,ceilingEdge,head,jamb]) group.install(assembly);
    racks(riwaq,stations,group);
    architecture.add(group,marbleSheen(zones,post,tiers,rings,hanging));
    return carpet.finish(architecture);
  }
  return {support,wall,finish,contains};
}
