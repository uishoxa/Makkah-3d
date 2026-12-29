import { mirrorClock } from './reflections.js';
import * as THREE from 'three';
import { dials } from './dials.js';
import { groundStone } from './atmosphere.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { configure, metal, relief, unmixed, surface as finishSet } from './textures.js';
import { finishInstances } from './instances.js';
import { bounceFinishes } from './fittings.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PLAN } from './world.js';

// Local X follows survey north, Z is the offset from the pavilion centreline.
// Keep the same frame for the architecture, the raycast decks and collision.
const {PI, sin, cos, abs, hypot, floor, max, min} = Math;
const TAU = 2*PI, V = THREE.Vector3, P = THREE.Vector2;
const safa = -121, marwah = 256, axis = 165.5;
const start = -103.5, end = 238.5, upper = 12;
const stone = 0xe6dcd0, cream = 0xfff6e5, sand = 0xc2a789, clay = 0xaa6144;
const dark = 0x282629, brass = 0xf8bb55, steel = 0xd1dae2, green = 0x074236;
const white = 0xffffff;
const sides = [-1,1];

function texture(w,h,paint,data=false) {
  const canvas = document.createElement('canvas');
  canvas.width=w; canvas.height=h;
  paint(canvas.getContext('2d'),w,h);
  const map=new THREE.CanvasTexture(canvas);
  configure(map,!data);
  return map;
}

function star(c,x,y,r,n=8) {
  c.beginPath();
  for(let i=0;i<=2*n;i++) {
    const a=i*PI/n, d=i%2?r*.69:r;
    c.lineTo(x+cos(a)*d,y+sin(a)*d);
  }
  c.closePath(); c.stroke();
}

function rosette(c,x,y,r) {
  c.save(); c.translate(x,y);
  c.lineWidth=r*.037; c.strokeStyle='#8c6641';
  star(c,0,0,r); c.fillStyle='#bc9471'; c.fill();
  c.strokeStyle='#fff1cb'; star(c,0,0,r*.91);
  c.strokeStyle='#684c36'; star(c,0,0,r*.76);
  c.fillStyle='#788782'; c.fill();
  for(let i=0;i<8;i++) {
    c.rotate(PI/4); c.beginPath();
    c.ellipse(0,r*.41,r*.087,r*.224,0,0,TAU);
    c.strokeStyle='#ffebbf'; c.stroke();
  }
  star(c,0,0,r*.23); c.fillStyle='#ddb372'; c.fill();
  c.restore();
}

// The same geometric screen is sampled by the windows and the sunlight
// projected onto the marble. Its repeat closes across all four edges.
function lattice() {
  return texture(256,256,(c,n)=>{
    c.fillStyle='#effaff'; c.fillRect(0,0,n,n);
    c.strokeStyle='#3b3a37'; c.lineWidth=6;
    for(let i=0;i<=2;i++) for(let j=0;j<=2;j++) {
      const x=i*128,y=j*128;
      if((i+j)%2) {
        c.beginPath(); c.moveTo(x-37,y);c.lineTo(x+37,y);
        c.moveTo(x,y-37);c.lineTo(x,y+37);c.stroke();
      } else {
        c.save();c.translate(x,y);
        for(let k=0;k<2;k++) {
          c.strokeRect(-64,-64,128,128);c.rotate(PI/4);
        }
        star(c,0,0,61); star(c,0,0,33);
        c.restore();
      }
    }
  });
}

function plaster() {
  return texture(1024,1024,(c,n)=>{
    c.fillStyle='#f2e6d1'; c.fillRect(0,0,n,n);
    for(const [d,w,color] of [[6,12,'#aa8d6d'],[17,7,'#fff4db'],[30,12,'#c19d7c'],
      [41,3,'#866953'],[58,30,'#d2b498'],[78,6,'#9e7859'],[86,8,'#ffefd1'],[102,4,'#af8660']]) {
      c.strokeStyle=color;c.lineWidth=w;c.strokeRect(d,d,n-2*d,n-2*d);
    }
    for(let i=0;i<4;i++) {
      c.translate(n,0);c.rotate(PI/2);
      for(let j=0;j<30;j++) {
        c.strokeStyle='#f9eacc';c.lineWidth=2.8;
        star(c,77+30*j,58,17,4);
      }
      rosette(c,186,186,69);
      c.beginPath();c.moveTo(108,278);c.lineTo(278,108);c.stroke();
    }
    rosette(c,512,512,248);
  });
}

function inscription() {
  return texture(2048,256,(c,w,h)=>{
    c.fillStyle='#ebcfa0'; c.fillRect(0,0,w,h);
    for(const d of [5,16,23]) {
      c.strokeStyle=d===16?'#fff0c9':'#945c35';c.lineWidth=d===5?9:4;
      c.strokeRect(-5,d,w+10,h-2*d);
    }
    rosette(c,119,128,89);
    c.direction='rtl'; c.textAlign='center'; c.textBaseline='middle';
    c.font='132px "Noto Naskh Arabic", "Traditional Arabic", serif';
    c.fillStyle='#7d4925';
    c.fillText('إِنَّ الصَّفَا وَالْمَرْوَةَ مِن شَعَائِرِ اللَّهِ',1136,142,1690);
  });
}

function clockFace() {
  return texture(384,384,(c,n)=>{
    c.translate(n/2,n/2); c.fillStyle='#fff3d5';c.fillRect(-192,-192,n,n);
    c.fillStyle='#352923'; c.textAlign='center'; c.textBaseline='middle'; c.font='bold 38px Georgia';
    for(let i=0;i<60;i++) {
      c.fillRect(-2,-179,i%5?3:6,i%5?8:17);
      c.rotate(PI/30);
    }
    for(let i=1;i<=12;i++) c.fillText(i,sin(i*PI/6)*132,-cos(i*PI/6)*132);
    c.rotate(-PI/3); c.fillRect(-7,-102,14,121);
    c.rotate(PI*.67); c.fillRect(-5,-151,10,174);
    c.fillStyle='#aa4828'; c.beginPath();c.arc(0,0,11,0,TAU);c.fill();
  });
}

function finishes(scene,riwaq) {
  let envMap;
  scene.getObjectByName('Kaaba precinct').traverse(o=>{envMap ??= o.material?.envMap;});
  const marble=finishSet('marble');
  const pattern=plaster(), mesh=lattice();
  const trim=texture(512,128,(c,w,h)=>{
    c.fillStyle='#c8b299';c.fillRect(0,0,w,h);
    for(let i=0;i<=8;i++) {
      c.strokeStyle='#795a45';c.lineWidth=6;star(c,i*64,64,49);
      c.strokeStyle='#fff1da';c.lineWidth=3;star(c,i*64+2,61,49);
      c.strokeStyle='#85674b';star(c,i*64,64,23,4);
    }
  });
  const solid=opts=>new THREE.MeshStandardMaterial({vertexColors:true,roughness:.62,...opts});
  const lit=opts=>new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false,...opts});
  const halo=texture(128,128,c=>{
    const g=c.createRadialGradient(64,64,0,64,64,64);
    for(const [d,a] of [[0,1],[.23,.55],[.52,.14],[1,0]])g.addColorStop(d,'rgba(255,255,255,'+a+')');
    c.fillStyle=g;c.fillRect(0,0,128,128);
  });
  const diamonds=texture(128,128,c=>{
    c.fillStyle='#af9c83';c.fillRect(0,0,128,128);
    for(const s of sides) for(let i=-1;i<3;i++) {
      c.beginPath();c.moveTo(0,i*128);c.lineTo(128,(i+s)*128);
      c.strokeStyle='#705e4a';c.lineWidth=15;c.stroke();
      c.strokeStyle='#f8eedc';c.lineWidth=9;c.stroke();
    }
    for(let i=0;i<2;i++) for(let j=0;j<2;j++) {
      c.beginPath();c.arc(32+i*64,32+j*64,13,0,TAU);c.fillStyle='#eedcc4';c.fill();
    }
  });
  // Dark trim and marble share the same vertex-coloured batches. Select
  // the granite by the existing dark tint without splitting draw calls.
  const block=solid({...marble,emissive:0x27221f});
  const trimStone=finishSet('granite');
  block.onBeforeCompile=shader=>{
    shader.uniforms.trimBase={value:trimStone.map};
    shader.uniforms.trimNormal={value:trimStone.normalMap};
    shader.uniforms.trimORM={value:trimStone.roughnessMap};
    shader.fragmentShader='uniform sampler2D trimBase,trimNormal,trimORM;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        bool isTrim=max(vColor.r,max(vColor.g,vColor.b))<.045;
        vec2 dxUv=dFdx(vMapUv),dyUv=dFdy(vMapUv);
        // Shared with the other jointed stone, see varyLargeSurfaces.
        vec2 pick=blockHash(vMapUv,vBay), stoneUv=vMapUv+blockShift(pick);
        diffuseColor.rgb*=blockTone(pick);
        vec3 tileNormal;
        vec3 finish;
        if(isTrim){
          diffuseColor.rgb*=textureGrad(trimBase,stoneUv,dxUv,dyUv).rgb*2.25;
          tileNormal=textureGrad(trimNormal,stoneUv,dxUv,dyUv).xyz;
          finish=textureGrad(trimORM,stoneUv,dxUv,dyUv).rgb;
          totalEmissiveRadiance*=.26;
        }else{
          diffuseColor.rgb*=textureGrad(map,stoneUv,dxUv,dyUv).rgb;
          tileNormal=textureGrad(normalMap,stoneUv,dxUv,dyUv).xyz;
          finish=textureGrad(roughnessMap,stoneUv,dxUv,dyUv).rgb;
        }`)
      .replace('#include <normal_fragment_maps>','normal=normalize(tbn*(tileNormal*2.-1.));')
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=finish.g;')
      .replace('#include <aomap_fragment>','reflectedLight.indirectDiffuse*=finish.r;');
  };
  const bounce=bounceFinishes();
  // Clear face-on, a cool teal edge where the curve turns away.
  const guardGlass=solid({color:0xd8f1f2,envMap,roughness:.08,metalness:0,transparent:true,opacity:.05,
    side:THREE.DoubleSide,depthWrite:false,forceSinglePass:true});
  guardGlass.customProgramCacheKey=()=>'curved-guard-glass';
  guardGlass.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float guardEdge=pow(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),2.6);
      outgoingLight=mix(outgoingLight,outgoingLight*vec3(.22,.66,.64)+vec3(.004,.030,.029),min(1.,guardEdge*1.5));
      diffuseColor.a=mix(.030,.50,guardEdge);
      #include <opaque_fragment>`);
  };
  return {
    guardGlass,steel:solid({...metal(.22,.9,.92),color:0xb4b9bc}),
    vent:solid({...inlayOffset,roughness:.42,metalness:.55,envMap,map:texture(256,32,(c,w,h)=>{
      c.fillStyle='#c9c4b8';c.fillRect(0,0,w,h);c.fillStyle='#15130f';
      for(let i=0;i<32;i++) c.fillRect(i*8+2,5,4,h-10);
    })}),
    ventTrim:solid({...inlayOffset,...metal(.3,.9,1)}),
    floorBounce:bounce.floor,ceilingBounce:bounce.ceiling,wallBounce:bounce.wall,
    block, metal:solid(metal(.25,.93,1.06)),
    coffer:solid({map:pattern,...relief(pattern,1.5),emissiveMap:pattern,emissive:0x95836e}),
    pane:lit({map:mesh}), fret:solid({map:diamonds,...relief(diamonds,1.0)}),
    band:solid({map:inscription(),side:THREE.BackSide,emissive:0x412604}),
    dial:lit({map:clockFace()}), relief:solid({map:trim,...relief(trim,1.9)}),
    light:lit({}), tube:solid({emissive:0x00ff58,emissiveIntensity:2,toneMapped:false}),
    glow:lit({map:halo,transparent:true,opacity:.46,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,forceSinglePass:true}),
    glass:solid({color:0xc2ecf6,envMap,roughness:.12,metalness:0,transparent:true,opacity:.13,
      side:THREE.DoubleSide,depthWrite:false,forceSinglePass:true}),
  };
}

// One set of local mouldings can be placed at either gallery level.
class Kit {
  constructor(name,m) {
    this.name=name; this.m=m; this.parts=new Map(); this.poses=[];
  }
  add(mat,color,g,x=0,y=0,z=0,yaw=0) {
    if(yaw) g.rotateY(yaw);
    g.translate(x,y,z);
    const p=g.attributes.position, col=new THREE.Color(color);
    const rgb=new THREE.BufferAttribute(new Float32Array(p.count*3),3);
    for(let i=0;i<p.count;i++) rgb.setXYZ(i,col.r,col.g,col.b);
    g.setAttribute('color',rgb);
    if(!this.parts.has(mat)) this.parts.set(mat,[]);
    this.parts.get(mat).push(g);
  }
  box(color,w,h,d,x,y,z,mat=this.m.block,yaw=0) {
    const g=new THREE.BoxGeometry(w,h,d);
    if(mat===this.m.block) {
      const uv=g.attributes.uv;
      for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*(i<8?d:w)/4,uv.getY(i)*(i>=8&&i<16?d:h)/4);
    }
    this.add(mat,color,g,x,y,z,yaw);
  }
  drum(color,r0,r1,a,b,x=0,z=0,n=12,mat=this.m.metal) {
    this.add(mat,color,new THREE.CylinderGeometry(r1,r0,b-a,n,1,false,PI/n),x,(a+b)/2,z);
  }
  beam(color,a,b,w,h=w,mat=this.m.metal) {
    const dir=new V().subVectors(b,a), c=a.clone().lerp(b,.5);
    const g=new THREE.BoxGeometry(w,h,dir.length());
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V(0,0,1),dir.normalize()));
    this.add(mat,color,g,c.x,c.y,c.z);
  }
  plane(mat,w,h,x,y,z,rx=0,yaw=0,color=white) {
    this.add(mat,color,new THREE.PlaneGeometry(w,h).rotateX(rx),x,y,z,yaw);
  }
  place(x,y,z,yaw=0,sx=1,sy=1,sz=1) {
    this.poses.push(new THREE.Matrix4().makeRotationY(yaw).scale(new V(sx,sy,sz)).setPosition(x,y,z));
  }
  emit(root) {
    if(!this.poses.length) return;
    for(const [mat,geos] of this.parts) {
      const geo=mergeGeometries(geos);
      const batch=new THREE.InstancedMesh(geo,mat,this.poses.length);
      batch.name=this.name;
      this.poses.forEach((pose,i)=>batch.setMatrixAt(i,pose));
      finishInstances(batch,true);
      root.add(batch);
      for(const g of geos) g.dispose();
    }
    this.parts.clear();
  }
}

function surface(pos,uv,idx) {
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// A single polished surface pass. Intersect the reflected eye ray with
// the lamp and window planes. The screen's projected light stays fixed
// on the paving while its blurred reflection moves with the viewer.
// The gallery paving already stands 48 mm above the underlying piazza.
// Keep both lane dividers and the rings in that same fragment pass so they
// cannot compete for depth with the surface carrying them.
const inlayOffset = {polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1};
function paving(world,m) {
  const marble=world.walkableFloors[0].material;
  return new THREE.ShaderMaterial({
    ...inlayOffset,
    uniforms:{mirrorMap:{value:null},mirrorMatrix:{value:new THREE.Matrix4()},mirrorLevel:{value:-100},
      courtyardSky:{value:null},maxMip:{value:0},lightMode:{value:1},
      rockMap:{value:marble.map}, screenMap:{value:m.pane.map},
      finishMap:{value:marble.roughnessMap}, polishMap:{value:marble.normalMap}},
    vertexShader:`
      varying vec3 point, eye;
      varying vec4 mirrorUv;
      uniform mat4 mirrorMatrix;
      void main(){
        point=position;
        mirrorUv=mirrorMatrix*modelMatrix*vec4(position,1.);
        eye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform samplerCube courtyardSky;
      uniform float maxMip;
      uniform int lightMode;
      uniform mat4 modelMatrix;
      uniform sampler2D rockMap, screenMap, finishMap, polishMap;
      ${unmixed}
      uniform sampler2D mirrorMap;
      uniform float mirrorLevel;
      varying vec4 mirrorUv;
      varying vec3 point, eye;
      float stripe(float d,float r,float footprint) {
        float aa=max(.0001,footprint);
        return (1.-smoothstep(r-.5*aa,r+.5*aa,abs(d)))*min(1.,2.*r/aa);
      }
      float repeatAt(float x,float period){return mod(x+.5*period,period)-.5*period;}
      float sq(float x){return x*x;}
      float run(float x){return 1.-smoothstep(35.,42.,abs(x-67.5));}
      void main(){
        vec2 p=point.xz;
        float rim=min(length(p-vec2(-121.,0.)),length(p-vec2(256.,0.)));
        float aisle=step(-103.5,p.x)*step(p.x,238.5);
        vec2 cell=floor(p/vec2(1.5,1.1));
        float variation=fract(sin(dot(cell,vec2(17.2,75.83)))*275.12);
        float other=fract(sin(dot(cell,vec2(61.7,23.19)))*419.27);
        // Every slab takes its veins from another part of the quarry.
        vec2 laid=mat2(.8,.6,-.6,.8)*p*.134, uv=laid+vec2(variation,other)*unmixed(variation);
        vec3 plate=texture2D(rockMap,uv).rgb*(1.+(other-.5)*vec3(.055,.004,-.065));
        float scuff=texture2D(finishMap,laid.yx*7.3).g-.19;
        // Differentiate continuous metres, before mod() introduces tile seams.
        vec2 span=fwidth(p);
        float radial=fwidth(rim);
        float joint=max(stripe(repeatAt(p.x,1.5),.005,span.x),stripe(repeatAt(p.y,1.1),.005,span.y));
        float inlay=max(stripe(abs(p.y)-9.35,.115,span.y),stripe(abs(p.y)-9.07,.023,span.y));
        inlay=max(inlay,max(stripe(abs(p.y)-.23,.043,span.y),stripe(repeatAt(p.x-4.5,9.),.023,span.x)));
        inlay=max(inlay*aisle,max(stripe(rim-7.9,.12,radial),stripe(rim-8.22,.036,radial)));
        float edge=exp(-max(0.,11.-abs(p.y))*.8);
        vec2 pier=abs(vec2(repeatAt(p.x-4.5,9.),abs(p.y)-10.65));
        float clearance=length(max(pier-.71,0.));
        float ao=aisle*(.14*edge+.22*exp(-clearance*2.0)+.36*exp(-clearance*8.5));
        // The eight round pillars in each drum are offset by half a bay.
        // Fold to one octant without an atan or a per-fragment loop.
        vec2 v=abs(vec2(p.x-(p.x<67.5?-121.:256.),p.y));
        vec2 octant=vec2(max(v.x,v.y),min(v.x,v.y));
        vec2 center=vec2(.92387953,.38268343)*(point.y<6.?10.24:10.22);
        float toe=max(0.,length(octant-center)-(point.y<6.?.88:.64));
        ao+=.27*(1.-smoothstep(0.,1.25,toe));
        if(point.y<6.) ao+=.7*(1.-smoothstep(4.,7.,rim));
        vec3 stone=plate*vec3(.54,.53,.51)*(.96+.08*variation)*(1.-.46*joint)*(1.-ao);
        stone=mix(stone,plate*.044,inlay);
        vec3 ray=(point-eye)/max(.16,eye.y-point.y);
        // Reuse the filtered joint mask in the finish and the analytic
        // reflection lobe. The polish normal follows the rotated slab UVs.
        float rough=mix(texture2D(finishMap,uv).g+.030*(variation-.5)+.5*scuff,.78,max(joint,.85*inlay));
        vec2 offset=mod(p+vec2(.75,.55),vec2(1.5,1.1))-vec2(.75,.55);
        vec2 lip=smoothstep(.002,.006,abs(offset))*(1.-smoothstep(.006,.014,abs(offset)));
        vec2 tilt=mat2(.8,-.6,.6,.8)*(texture2D(polishMap,uv).rg*2.-1.);
        tilt-=.12*sign(offset)*lip*(1.-smoothstep(.005,.026,span));
        stone*=1.+dot(tilt,vec2(-.33,.48));
        ray.xz+=2.*tilt;
        float blur=clamp(.12*length(ray.xz)+1.6*(rough-.155),.08,1.);
        float dx=11.-p.y;
        float sx=p.x+.55*dx;
        float win=repeatAt(sx,3.);
        float lit=1.-smoothstep(.90,1.01,abs(win));
        lit*=smoothstep(.38,.55,dx)*(1.-smoothstep(4.2,4.4,dx+sq(win)*.64));
        lit*=step(13.5,abs(sx))*aisle;
        vec3 pattern=texture2D(screenMap,vec2(win*1.37,dx*2.13)).rgb;
        vec3 sun=lit*pattern*pattern*vec3(2.24,2.18,2.07);
        vec2 reflected=p+ray.xz*6.4;
        float windowRay=dx/max(.001,ray.z);
        float pane=repeatAt(p.x+windowRay*ray.x,3.);
        float sky=exp(-sq(pane)*.9)*smoothstep(.12,1.1,windowRay)*(1.-smoothstep(4.,7.,windowRay));
        sky*=step(13.5,abs(p.x+windowRay*ray.x))*aisle;
        float spot=length(vec2(repeatAt(reflected.x,9.),abs(reflected.y)-6.75));
        vec3 bounce=vec3(1.,.88,.65)*(.08*exp(-sq(spot/1.3))+.58*exp(-sq(spot/(.16+.37*blur))))*aisle;
        // Only the cutouts facing the exterior see open sky. The rear
        // of the hall retains its analytic chandelier and tube reflections.
        vec3 reflectedDir=normalize(mat3(modelMatrix)*vec3(ray.x,1.,ray.z));
        float mip=maxMip*rough*(2.-rough);
        vec3 daylight=textureLod(courtyardSky,reflectedDir,mip).rgb;
        bounce+=.92*sky*daylight*(.42+.48*blur);
        if(lightMode==2) {
          sun*=vec3(.66,.28,.12);
          stone*=vec3(.94,.81,.73);
        } else if(lightMode==3) {
          sun=vec3(0.);
          stone*=vec3(.60,.54,.45);
        }
        vec2 tube=p+ray.xz*5.4;
        float led=exp(-sq(repeatAt(tube.y,4.)/(.16+.5*blur)))*(1.-smoothstep(8.,10.,abs(tube.y)));
        bounce+=vec3(.006,.56,.28)*led*run(tube.x)*(1.-smoothstep(3.,10.,length(ray.xz)));
        bounce+=vec3(-.05,.115,.033)*run(p.x)*(1.-smoothstep(7.,12.,abs(p.y)));
        // On the visitor's own level the planar image replaces the analytic
        // lamp, tube and window lobes. Their diffuse spill is kept.
        float planar=1.-step(.12,abs(point.y-mirrorLevel));
        vec3 image=vec3(0.);
        float polish=0.;
        if(planar>.5) {
          float facing=normalize(eye-point).y;
          vec2 at=mirrorUv.xy/mirrorUv.w+tilt*vec2(.010,.020);
          float spread=.0010+rough*(.010+.034*facing*facing);
          image=texture2D(mirrorMap,at).rgb*.28;
          for(int i=1;i<=3;i++) {
            vec2 delta=vec2(.23,1.)*float(i)*spread;
            image+=.12*(texture2D(mirrorMap,at+delta).rgb+texture2D(mirrorMap,at-delta).rgb);
          }
          if(any(isnan(image))||any(isinf(image))) image=vec3(0.);
          float gloss=1.-smoothstep(.06,.46,rough);
          float calcite=smoothstep(.52,.90,plate.g);
          polish=(.030+.90*pow(1.-facing,4.3))*mix(.66,1.,calcite)*(.34+.66*gloss*gloss);
          polish*=(1.-.95*joint)*(1.-.85*inlay);
          image*=1.-.8*ao;
          bounce*=.12;
          bounce+=vec3(-.025,.085,.030)*run(p.x)*(1.-smoothstep(7.,12.,abs(p.y)));
        }
        float pool=min(length(reflected-vec2(-121.,0.)),length(reflected-vec2(256.,0.)));
        bounce+=vec3(.53,.33,.12)*exp(-sq((pool-2.)/1.2));
        vec3 shaded=stone+stone*sun+bounce*(1.15-rough)*(1.-.86*inlay);
        gl_FragColor=vec4(mix(shaded,image,polish),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
}

function rectangle(a,b,c,d) { return [new P(a,c),new P(b,c),new P(b,d),new P(a,d)]; }
function circle(x,r) {
  return Array.from({length:96},(_,i)=>new P(x+r*sin(TAU*i/96),r*cos(TAU*i/96)));
}
function deck(outline,holes,height,down=false) {
  const p=[],uv=[],idx=[];
  for(const v of [outline,...holes].flat()) {
    p.push(v.x,height,v.y);uv.push(v.x/4.5,v.y/4.5);
  }
  for(const [a,b,c] of THREE.ShapeUtils.triangulateShape(outline,holes))
    if(down) idx.push(a,b,c); else idx.push(c,b,a);
  return surface(p,uv,idx);
}

// Square collision returns use the same dimensions as the installed
// assembly. Circular guards are continuous even at the glass panel joints.
function barriers(root) {
  const bins=new Map(), rings=[], local=new V(), inv=new THREE.Matrix4();
  root.updateMatrixWorld(); inv.copy(root.matrixWorld).invert();
  function box(x,z,w,d,low,high) {
    const shape={x,z,w:w/2,d:d/2,low,high};
    for(let i=floor((x-w/2-1)/9);i<=floor((x+w/2+1)/9);i++) {
      if(!bins.has(i)) bins.set(i,[]);
      bins.get(i).push(shape);
    }
  }
  function round(x,z,r,low,high) {rings.push({x,z,r,low,high});}
  let moved=false;
  function repel(x,z,radius) {
    const len=hypot(x,z);
    if(len>=radius) return;
    const k=len?radius/len-1:0;
    local.x+=len?x*k:radius;local.z+=z*k;moved=true;
  }
  function constrain(pos,r,flying,eye) {
    const feet=pos.y-(flying?r:eye),head=pos.y+(flying?r:.15);
    if(feet>20.14 || head<2.88) return;
    local.copy(pos).applyMatrix4(inv);
    if(local.z < -25 || local.z>24 || local.x < -145 || local.x>280) return;
    const nearby=bins.get(floor(local.x/9));
    moved=false;
    for(let pass=0;pass<2;pass++) {
      for(const b of rings) {
        if(feet<b.high && head>b.low) repel(local.x-b.x,local.z-b.z,r+b.r);
      }
      if(nearby) for(const b of nearby) {
        if(feet>=b.high || head<=b.low) continue;
        const dx=local.x-b.x,dz=local.z-b.z;
        if(abs(dx)>b.w+r || abs(dz)>b.d+r) continue;
        const ex=dx-THREE.MathUtils.clamp(dx,-b.w,b.w),ez=dz-THREE.MathUtils.clamp(dz,-b.d,b.d);
        if(ex || ez) repel(ex,ez,r);
        else {
          if(b.w-abs(dx)<b.d-abs(dz)) local.x=b.x+(dx<0?-1:1)*(b.w+r);
          else local.z=b.z+(dz<0?-1:1)*(b.d+r);
          moved=true;
        }
      }
    }
    if(moved) pos.copy(local.applyMatrix4(root.matrixWorld));
  }
  return {box,round,constrain};
}

// Front of a bay faces +Z. The arch opening, inset stone reveal and
// glazing use identical spring points, including the crown of each light.
function windows(m) {
  const k=new Kit('Mas’a • recessed triple lights',m);
  k.box(dark,9,.54,.6,0,.27,0);
  k.box(cream,9,.14,.65,0,.61,0);
  k.box(stone,9,2.09,.48,0,6.955,-.04);
  k.box(clay,9,.41,.16,0,6.51,.28);
  for(const y of [6.01,6.24,6.78,7.77]) k.box(cream,9,.13,.72,0,y,0);
  for(const x of [-3,0,3]) {
    const spring=4.15;
    // Radii run from the recessed pane out through the archivolts.
    const profile=[[.95,-.19],[1.01,-.19],[1.01,.09],[1.08,.09],[1.08,.24],[1.16,.24],[1.16,.32],[1.22,.32]];
    const finishes=[dark,dark,sand,stone,cream,sand,cream];
    for(let j=1;j<=profile.length;j++) {
      const p=[],uv=[],idx=[];
      const spandrel=j===profile.length;
      for(let i=0;i<=16;i++) {
        const a=PI*(i/16-.5);
        const [r,z]=profile[j-1], [r2,z2]=profile[j]||[r,z];
        const u=r*sin(a),v=spring+r*cos(a);
        const u2=spandrel?u:r2*sin(a),v2=spandrel?5.94:spring+r2*cos(a);
        p.push(u,v,z,u2,v2,z2);uv.push(u/.68,v/.68,u2/.68,v2/.68);
        const t=i*2;
        if(i) idx.push(t-2,t,t-1,t,t+1,t-1);
      }
      k.add(spandrel?m.fret:m.block,spandrel?white:finishes[j-1],surface(p,uv,idx),x);
    }
    const p=[0,.66,-.22,.96,.66,-.22],uv=[0,.66/.74,.96/.74,.66/.74],idx=[];
    for(let i=0;i<=16;i++) {
      const a=PI*i/16,u=.96*cos(a),v=spring+.96*sin(a);
      p.push(u,v,-.22);uv.push(u/.74,v/.74);idx.push(0,i+1,i+2);
    }
    p.push(-.96,.66,-.22);uv.push(-.96/.74,.66/.74);idx.push(0,18,19);
    k.add(m.pane,white,surface(p,uv,idx),x);
    for(const s of sides) {
      k.box(stone,.49,3.55,.53,x+s*1.255,2.41,.02);
      k.box(cream,.56,.16,.71,x+s*1.245,4.1,.03);
      k.box(dark,.095,3.54,.34,x+s*.966,2.39,-.04);
      k.box(dark,.059,2.99,.12,x+s*.455,2.16,-.095);
      k.box(cream,.28,1.78,.59,x+s*1.36,5.05,.052);
    }
    for(const y of [2.72,3.62,4.16]) k.box(dark,2.02,.102,.26,x,y,-.064);
    k.box(dark,2.1,.088,.4,x,.71,0);
    for(let i=-2;i<=2;i++)
      k.add(m.block,dark,new THREE.CircleGeometry(.144,12),x+i*.48,6.51,.386);
  }
  return k;
}

function pier(m) {
  const k=new Kit('Mas’a • veined piers and wall lamps',m);
  for(const [c,w,a,b] of [[dark,1.42,0,1.43],[sand,1.45,1.43,1.51],[stone,1.24,1.51,6.61],
    [cream,1.38,6.61,6.84],[sand,1.52,6.84,7.24],[cream,1.75,7.24,8]]) {
    k.box(c,w,b-a,w,0,(a+b)/2,0);
  }
  for(const s of sides) {
    k.box(clay,.34,4.44,.07,0,4.02,s*.625);
    k.box(sand,.28,4.32,.07,0,4.02,s*.645);
    for(const a of [-1,1]) k.box(brass,.027,4.42,.05,a*.17,4.02,s*.684,m.metal);
    k.box(dark,.43,.87,.15,0,3.77,s*.74);
    k.box(0xfff8df,.33,.63,.19,0,3.79,s*.8,m.light);
    k.plane(m.glow,1.9,2.2,0,3.79,s*.92,0,0,0xffdf9f);
    // Wash on the shaft behind the lantern, and a pool at its foot.
    k.plane(m.wallBounce,1.2,4.6,0,3.9,s*.70,0,s>0?0:PI);
    k.plane(m.floorBounce,3.4,2.6,0,.028,s*1.95,-PI/2);
  }
  return k;
}

function bayCeiling(m) {
  const k=new Kit('Mas’a • gilded plaster coffers',m);
  for(const x of [-2.25,2.25]) for(let j=-2;j<=2;j++) {
    k.plane(m.coffer,4.5,4.4,x,7.98,4.4*j,PI/2);
    k.box(sand,4.5,.14,.16,x,7.9,j*4.4-2.2);
    k.box(cream,4.5,.09,.23,x,7.81,j*4.4-2.2);
  }
  for(const [w,h,y,c] of [[1.32,.14,7.91,sand],[1.16,.16,7.76,cream],[.88,.39,7.49,stone],
    [.97,.13,7.24,cream],[.84,.06,7.15,sand]]) k.box(c,w,h,22,-4.5,y,0);
  k.box(cream,.18,.2,22,0,7.89,0);
  return k;
}

function fixtures(m) {
  const k=new Kit('Mas’a • pendants and ceiling fans',m);
  for(const s of sides) {
    const z=s*6.75;
    k.drum(dark,.037,.037,6.52,7.96,0,z,7);
    k.drum(dark,.17,.118,6.34,6.71,0,z);
    k.drum(brass,.275,.146,6.25,6.39,0,z);
    k.drum(0xfff8ee,.242,.254,6.19,6.25,0,z,12,m.light);
    k.plane(m.glow,2.25,2.25,0,6.15,z,0,PI/2,0xffefd0);
    k.plane(m.glow,2.25,2.25,0,6.15,z,0,0,0xffefd0);
    k.plane(m.floorBounce,5.2,5.2,0,.030,z,-PI/2);
    k.plane(m.ceilingBounce,3.8,3.8,0,7.93,z,PI/2);
    const x=2.25*s;
    k.drum(sand,.039,.039,6.93,7.96,x,0,8);
    k.drum(cream,.207,.184,6.72,7.02,x,0,12,m.block);
    for(let i=0;i<3;i++) {
      const a=i*TAU/3;
      k.add(m.block,cream,new THREE.BoxGeometry(.21,.047,1.09).rotateZ(.16),x+.65*sin(a),6.82,.65*cos(a),a);
    }
  }
  return k;
}

function clock(m) {
  const k=new Kit('Mas’a • brass clocks',m);
  k.drum(brass,.04,.04,5.73,8);
  k.box(brass,.39,1.34,1.23,0,5.25,0,m.metal);
  for(const s of sides) {
    k.box(0x52341c,.09,1.2,1.09,.188*s,5.25,0);
    k.add(m.metal,brass,new THREE.CylinderGeometry(.526,.526,.13,32).rotateZ(PI/2),s*.25,5.27,0);
    k.add(m.dial,white,new THREE.CircleGeometry(.467,40),s*.336,5.27,0,s*PI/2);
  }
  return k;
}

function emerald(m) {
  const k=new Kit('Al-Milayn Al-Akhdarayn • emerald ribs',m);
  // Separate the diffuser and its additive halo from the housing. Only
  // the near side of the halo is drawn, even when looking along a rail.
  const sideGlow=m.glow.clone();
  sideGlow.side=THREE.FrontSide;
  for(let z=-8;z<=8;z+=4) {
    k.box(green,9,.35,.37,0,5.68,z);
    k.box(0x19ff6c,9,.094,.13,0,5.437,z,m.tube);
    k.plane(m.glow,9,1.36,0,5.316,z,-PI/2,0,0x00ff96);
    for(const s of sides)
      k.plane(sideGlow,9,1.25,0,5.437,z+s*.09,0,s>0?0:PI,0x00ffa8);
    for(const x of [-4.5,0]) {
      k.drum(brass,.049,.049,5.94,x?7.15:7.85,x,z,8);
      k.box(green,.52,.73,.56,x,5.82,z);
      k.box(brass,.44,.065,.64,x,5.99,z,m.metal);
      k.drum(0x35ffbc,.146,.146,5.34,5.43,x,z,10,m.tube);
    }
    if(z===8) continue;
    const arch=(i,h)=>new V(-4.5,5.67+h+.64*sin(i*PI/12),z+4*i/12);
    for(let i=0;i<12;i++) {
      k.beam(green,arch(i,0),arch(i+1,0),.31,.28,m.block);
      k.beam(0x26ff75,arch(i,-.219),arch(i+1,-.219),.065,.066,m.tube);
      k.beam(brass,arch(i,.135),arch(i+1,.135),.335,.034);
    }
  }
  return k;
}

// Seeded, continuous rock displacement. Flatten individual joint faces
// before adding successively finer fractures and a granular bump texture.
function granite() {
  let seed=13963;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const field=Float32Array.from({length:65536},()=>2*random()-1);
  function noise(x,y) {
    const a=floor(x),b=floor(y);
    let u=x-a,v=y-b;
    u*=u*(3-2*u);v*=v*(3-2*v);
    const i=a&255,j=(a+1)&255,k=(b&255)*256,l=((b+1)&255)*256;
    return (1-v)*(field[k+i]*(1-u)+field[k+j]*u)+v*(field[l+i]*(1-u)+field[l+j]*u);
  }
  // Four octaves over three crossed planes give a solid, seamless field, so
  // the colour runs on from one boulder to the next. Roughly -1 to 1.
  function solidNoise(x,y,z) {
    let sum=0,amp=.62;
    for(let k=1;k<9;k*=2.03) {
      sum+=amp*(noise(x*k+17,y*k+z*k*.31)+noise(y*k+91,z*k-x*k*.27)+noise(z*k+53,x*k+y*k*.23));
      amp*=.55;
    }
    return sum;
  }
  const strata=[[.70,.53,.39],[.54,.475,.415],[.80,.65,.49],[.45,.375,.315]];
  // The original grain pass consumed one sample per 512² texels before
  // construction. Preserve that exact boulder sequence independently of PBR.
  for(let i=0;i<512*512;i++) random();
  const finish=new THREE.MeshStandardMaterial({vertexColors:true,...finishSet('outcrop')});
  function outcrop(root,center,base) {
    const pieces=[];
    // The seeded sequence still places and proportions every boulder. The
    // finer mesh adds ridged octaves, bedding terraces and cut fissures.
    function boulder(x,y,z,w,h,d,detail,fine) {
      const g=new THREE.IcosahedronGeometry(1,fine);
      const pos=g.attributes.position,uv=g.attributes.uv;
      const a=random()*TAU,tilt=random()*.52-.26,offset=random()*70;
      const tint=new THREE.Color().lerpColors(new THREE.Color(0xd0c9c0),new THREE.Color(0xffffff),random());
      // One draw per vertex of the original mesh keeps later boulders in place.
      for(let i=60*(detail+1)**2;i>0;i--) random();
      const ids=new Uint32Array(pos.count),seen=new Map(),P=[],shades=[];
      const size=min(w,h,d),ca=cos(a),sa=sin(a);
      const ramp=(lo,hi,v)=>{const t=max(0,min(1,(v-lo)/(hi-lo)));return t*t*(3-2*t);};
      for(let i=0;i<pos.count;i++) {
        let u=pos.getX(i),v=pos.getY(i),t=pos.getZ(i);
        const key=(Math.round((u+1)*2e4)*40009+Math.round((v+1)*2e4))*40009+Math.round((t+1)*2e4);
        let id=seen.get(key);
        if(id!==undefined) {ids[i]=id;continue;}
        id=ids[i]=seen.size;seen.set(key,id);
        const du=u,dv=v,dt=t;
        const s=1/max(abs(u),abs(v)*1.08,abs(t),abs(.64*u+.56*v-.7*t),.77);
        const px=u*w+offset+t*d*.44,py=v*h-t*d*.65+offset;
        let disp=0;
        for(let k=1;k<=16;k*=2) disp+=noise(px*k,py*k)*.169/k;
        // Sharp crests where the noise crosses zero, weathered hollows between.
        let ridge=0,amp=.52;
        for(let k=2.3;k<30;k*=2.17) {
          const crest=1-abs(noise(px*k+11,py*k-t*k*.6));
          ridge+=crest*crest*amp;amp*=.5;
        }
        const cut=abs(noise(px*1.35+37+.3*noise(px*5,py*5),py*.95-t*1.7));
        const crack=1-ramp(.018,.125,cut);
        const scale=s*(.91+disp)+.17*(ridge-.52)-.15*crack*(.5+.5*ridge);
        u*=scale*w;v*=scale*h;t*=scale*d;
        v+=u*tilt+.108*noise(px*3,py*3);
        const split=floor((v+.36*u)*3.3);
        u+=.127*sin(split*4+offset);
        t+=.069*cos(split*7);
        v=.62*v+.38*(split/3.3-.36*u);
        // Thin bedding: treads weather back under each harder lip.
        const bed=(v+.22*u)*7.5+1.4*noise(px*.9,py*.9),step=bed-floor(bed);
        const lip=.045*size*(ramp(.12,.42,step)-.6);
        u+=du*lip;t+=dt*lip;
        const X=x+u*ca-t*sa,Z=z+u*sa+t*ca,Y=y+v+dv*lip*.3;
        P.push(X,Y,Z);
        // Charcoal dust in fissures and under lips, pale worn edges on top.
        const cleft=abs(noise(1.3*X+Z*.4,1.7*Y-Z));
        const hollow=max(crack,.75*(1-ramp(.03,.19,cleft)),.55*(1-ramp(.05,.26,step)),.6*(1-ramp(.30,.62,ridge)));
        const worn=ramp(.66,1.0,ridge)*(1-crack);
        const grain=.90+.20*noise(px*4,py*4)+.10*noise(px*31,py*31);
        const ground=.62+.38*ramp(0,.7,Y);
        const lit=grain*ground,dust=[.050,.047,.045],pale=[.90,.80,.66];
        const warm=ramp(-.42,.42,solidNoise(X*.42,Y*.50,Z*.42)),rust=.62*ramp(-.02,.58,solidNoise(X*.95+40,Y*1.1,Z*.95)),
          smoke=.55*ramp(.05,.62,solidNoise(X*.7-23,Y*.8+9,Z*.7));
        [tint.r,tint.g,tint.b].forEach((c,k)=>{
          let bed=strata[1][k]+(strata[0][k]-strata[1][k])*warm;
          bed+=(strata[2][k]-bed)*rust;bed+=(strata[3][k]-bed)*smoke;
          const stone=c*bed*(1-.55*worn)+pale[k]*.55*worn;
          shades.push(lit*(stone*(1-hollow*.92)+dust[k]*hollow*.92));
        });
      }
      const n=pos.count,xyz=new Float32Array(3*n),rgb=new Float32Array(3*n),normals=new Float32Array(3*n);
      const smooth=new Float32Array(P.length);
      for(let i=0;i<n;i++) for(let k=0;k<3;k++) {xyz[3*i+k]=P[3*ids[i]+k];rgb[3*i+k]=shades[3*ids[i]+k];}
      for(let i=0;i<n;i+=3) {
        const o=3*i,ax=xyz[o+3]-xyz[o],ay=xyz[o+4]-xyz[o+1],az=xyz[o+5]-xyz[o+2];
        const bx=xyz[o+6]-xyz[o],by=xyz[o+7]-xyz[o+1],bz=xyz[o+8]-xyz[o+2];
        const N=[ay*bz-az*by,az*bx-ax*bz,ax*by-ay*bx];
        for(let q=0;q<3;q++) for(let k=0;k<3;k++) {normals[o+3*q+k]=N[k];smooth[3*ids[i+q]+k]+=N[k];}
        // Project each triangle from its dominant axis so vertical fractures
        // and the flat top both retain the grain at the same scale.
        const nx=abs(N[0]),ny=abs(N[1]),nz=abs(N[2]);
        for(let q=0;q<3;q++) uv.setXY(i+q,(nx>max(ny,nz)?xyz[o+3*q+2]:xyz[o+3*q])/2.2,(ny>max(nx,nz)?xyz[o+3*q+2]:xyz[o+3*q+1])/2.2);
      }
      // Soft shading across weathered faces, with a trace of the hard facets.
      const unit=(v,o)=>1/(Math.hypot(v[o],v[o+1],v[o+2])||1);
      for(let i=0;i<n;i++) {
        const o=3*i,j=3*ids[i],f=.38*unit(normals,o),q=.62*unit(smooth,j);
        for(let k=0;k<3;k++) normals[o+k]=normals[o+k]*f+smooth[j+k]*q;
        const e=unit(normals,o);
        for(let k=0;k<3;k++) normals[o+k]*=e;
      }
      g.setAttribute('position',new THREE.BufferAttribute(xyz,3));
      g.setAttribute('normal',new THREE.BufferAttribute(normals,3));
      g.setAttribute('color',new THREE.BufferAttribute(rgb,3));
      pieces.push(g);
    }
    const tall=center===safa;
    boulder(0,.52,0,3.32,1.69,3.05,23,32);
    for(let i=0;i<8;i++) {
      const a=i*2.4, r=1.25+random()*.87;
      boulder(sin(a)*r,1.14+random()*(tall?1.09:.69),cos(a)*r,1.42,1.12+random()*.68,1.39,15,18);
    }
    for(let i=0;i<25;i++) {
      const a=i*2.4, r=3+random()*.81;
      boulder(sin(a)*r,.12+random()*.56,cos(a)*r,.71+random()*.39,.57+random()*.87,.91,8,10);
    }
    for(let i=0;i<40;i++) {
      const a=random()*TAU,r=4+random()*.94;
      boulder(r*sin(a),.04,r*cos(a),.18+random()*.34,.2+random()*.39,.42,4,5);
    }
    const hill=new THREE.Mesh(mergeGeometries(pieces),finish);
    hill.name=tall?'Mount Safa • granite':'Mount Marwah • granite';
    hill.position.set(center,base,0);root.add(hill);
    for(const g of pieces)g.dispose();
  }
  return outcrop;
}

function guard(m) {
  const k=new Kit('Mas’a • curved glass and stainless balusters',m);
  const r=5.97, angle=TAU/32;
  k.add(m.guardGlass,white,new THREE.CylinderGeometry(r,r,1.86,4,1,true,-angle/2,angle),0,1.09,0);
  for(const y of [.17,.65,2.06]) {
    const g=new THREE.TorusGeometry(r,y===2.06?.055:.034,10,8,angle);
    g.rotateX(PI/2).rotateY(angle/2-PI/2);
    k.add(m.steel,steel,g,0,y);
  }
  for(let i=0;i<5;i++) {
    const a=angle*(i/5-.5),x=r*sin(a),z=r*cos(a);
    if(!i) {
      k.drum(steel,.057,.057,0,2.06,x,z,16,m.steel);
      k.drum(steel,.116,.116,0,.086,x,z,16,m.steel);
      for(const y of [.71,1.92]) k.box(steel,.183,.08,.15,x,y,z,m.steel,a);
    } else k.drum(steel,.019,.019,.17,.65,x,z,8,m.steel);
  }
  return k;
}

// Daylight under the Safa oculus: one soft open cone and one batch of drifting
// dust. Both follow a preset dial, vanish at night and add no light objects.
function sunShaft(root,base) {
  const shared={amount:dials.shaft,time:dials.time,tint:{value:new THREE.Color(1,.80,.50)}};
  // Keep the bloom weight stored in the target alpha.
  const blend={transparent:true,depthWrite:false,blending:THREE.CustomBlending,blendSrc:THREE.SrcAlphaFactor,
    blendDst:THREE.OneFactor,blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor};
  const low=base+.05,high=18.9;
  const cone=new THREE.CylinderGeometry(3.1,4.9,high-low,48,1,true).translate(0,(high+low)/2,0);
  const shaft=new THREE.Mesh(cone,new THREE.ShaderMaterial({...blend,name:'Oculus sunbeam',side:THREE.DoubleSide,forceSinglePass:true,
    uniforms:shared,
    vertexShader:/* glsl */`varying vec3 vN,vEye;varying float vHigh;
      void main() {
        vHigh=uv.y;vN=normalize(normalMatrix*normal);
        vec4 view=modelViewMatrix*vec4(position,1.);vEye=-view.xyz;
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:/* glsl */`uniform float amount;uniform vec3 tint;varying vec3 vN,vEye;varying float vHigh;
      void main() {
        float body=pow(abs(dot(normalize(vN),normalize(vEye))),2.2);
        float a=.34*amount*body*(.10+.90*vHigh*vHigh)*smoothstep(0.,.10,vHigh)*smoothstep(1.,.96,vHigh);
        gl_FragColor=vec4(tint,a);
      }`}));
  shaft.name='Mount Safa • oculus sunbeam';
  const n=420,where=new Float32Array(3*n),seed=new Float32Array(3*n);
  let s=7717;
  const random=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<n;i++) {
    const h=random(),a=TAU*random(),r=(4.7-1.7*h)*Math.sqrt(random());
    where.set([r*cos(a),low+.6+h*(high-low-1.2),r*sin(a)],3*i);
    seed.set([random(),random(),random()],3*i);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(where,3));
  g.setAttribute('seed',new THREE.BufferAttribute(seed,3));
  const motes=new THREE.Points(g,new THREE.ShaderMaterial({...blend,name:'Golden dust',uniforms:shared,
    vertexShader:/* glsl */`attribute vec3 seed;uniform float time;varying float vGlint;
      void main() {
        float t=time*(.10+.12*seed.y)+seed.x*6.283;
        vec3 p=position+vec3(.42*sin(t),.35*sin(t*.63+seed.z*6.),.42*cos(t*.81));
        vec4 view=modelViewMatrix*vec4(p,1.);
        vGlint=.45+.55*sin(t*2.3+seed.z*9.);
        gl_Position=projectionMatrix*view;
        gl_PointSize=clamp((26.+30.*seed.z)/max(.5,-view.z),2.2,8.);
      }`,
    fragmentShader:/* glsl */`uniform float amount;uniform vec3 tint;varying float vGlint;
      void main() {
        float r=length(gl_PointCoord-.5)*2.;
        gl_FragColor=vec4(tint*1.5,amount*1.1*vGlint*max(0.,1.-r));
      }`}));
  motes.name='Mount Safa • golden dust';
  for(const o of [shaft,motes]) {
    o.position.x=safa;o.frustumCulled=false;o.renderOrder=4;o.userData.sunlit=true;
    root.add(o);
  }
}

// The drum is open through the mezzanine. Its inner faces use reversed
// azimuthal UVs so the Arabic reads right-to-left from inside the well.
function rotunda(m) {
  const k=new Kit('Mas’a • calligraphy drum and oculus',m);
  function wall(mat,color,r,lo,hi,repeat=1,rt=r) {
    const g=new THREE.CylinderGeometry(rt,r,hi-lo,96,1,true);
    const uv=g.attributes.uv;
    if(mat===m.band) {
      for(let i=0;i<uv.count;i++)uv.setX(i,-repeat*uv.getX(i));
    } else {
      const normal=g.attributes.normal;
      for(let i=0;i<normal.array.length;i++) normal.array[i]*=-1;
      const idx=g.index.array;
      for(let i=0;i<idx.length;i+=3) [idx[i],idx[i+2]]=[idx[i+2],idx[i]];
      if(mat===m.fret) for(let i=0;i<uv.count;i++) uv.setX(i,uv.getX(i)*repeat);
    }
    k.add(mat,color,g,0,(lo+hi)/2);
  }
  function ledge(c,r,y,w=.36,h=.11) {
    wall(m.block,c,r,y,y+h);
    k.add(m.block,c,new THREE.RingGeometry(r,r+w,96).rotateX(PI/2),0,y);
    k.add(m.block,c,new THREE.RingGeometry(r,r+w,96).rotateX(-PI/2),0,y+h);
  }
  for(const [y,r] of [[9.47,9.15],[15.83,7.32]]) {
    wall(m.block,sand,r,y,y+2.53);
    ledge(cream,r-.19,y,1.16,.16);
    ledge(stone,r-.08,y+.18);
    wall(m.band,white,r-.028,y+.35,y+1.26,8);
    ledge(cream,r-.16,y+1.27,.21,.16);
    wall(m.block,clay,r-.02,y+1.51,y+1.95);
    ledge(sand,r-.07,y+1.96);
    wall(m.fret,white,r-.018,y+2.1,y+2.43,86);
    ledge(cream,r-.18,y+2.43,.54,.1);
  }
  k.add(m.block,stone,new THREE.CylinderGeometry(10.12,10.12,2.1,96,1,true),0,10.52);
  // Stepped pendentives terminate at the existing 20.14 m roof soffit.
  wall(m.block,stone,7.32,18.36,18.88,1,6.85);
  ledge(sand,6.72,18.86,1.04);
  wall(m.light,0xe9f6ff,6.75,18.95,20.01,1,.53);
  k.drum(brass,.59,.59,19.86,20.09,0,0,24);
  for(let i=0;i<24;i++) {
    const a=TAU*i/24;
    k.beam(sand,new V(sin(a)*.41,19.96,cos(a)*.41),new V(sin(a)*6.79,18.91,cos(a)*6.79),.085,.1,m.block);
  }
  // A recessed upper frieze faces the floor above the balcony.
  k.add(m.coffer,white,new THREE.RingGeometry(7.32,11.4,96).rotateX(PI/2),0,15.86);
  wall(m.block,stone,11.4,15.83,17.56);
  k.add(m.block,stone,new THREE.CylinderGeometry(11.4,11.4,1.73,96,1,true),0,16.695);
  k.add(m.block,cream,new THREE.RingGeometry(7.32,11.4,96).rotateX(-PI/2),0,17.56);
  for(const [r,y] of [[9.15,9.47],[7.32,15.83]]) {
    for(let i=0;i<96;i++) {
      const a=i*TAU/96;
      k.box(cream,.11,.17,.135,(r-.02)*sin(a),y+.241,(r-.02)*cos(a),m.block,a);
      k.box(sand,.075,.435,.06,(r-.038)*sin(a),y+1.73,(r-.038)*cos(a),m.block,a);
    }
  }
  return k;
}

function balcony(m) {
  const k=new Kit('Mas’a • carved balcony panels',m);
  for(const [w,h,y,c] of [[1.26,.18,.09,cream],[1.23,.68,.52,stone],[1.29,.15,.93,cream],[1.29,.055,1.033,sand]]) {
    k.box(c,w,h,.33,0,y,0);
  }
  for(const s of sides) {
    k.plane(m.relief,.96,.43,0,.53,s*.187,0,s===1?0:PI);
  }
  k.box(cream,.115,1.17,.42,.586,.585,0);
  k.box(sand,.16,.07,.46,.586,1.18,0);
  k.add(m.block,cream,new THREE.SphereGeometry(.089,8,6),.586,1.29,0);
  return k;
}

function chandelier(m) {
  const k=new Kit('Mas’a • octagonal tiered chandelier',m);
  k.drum(brass,.041,.041,10,20);
  for(let i=0;i<7;i++) k.add(m.metal,brass,new THREE.SphereGeometry(.105,12,6),0,10.58+i*1.41);
  function lamp(x,y,z,s) {
    for(const [a,b,r,R] of [[0,.17,.045,.39],[.17,.25,.39,.42],[.25,.38,.36,.25],
      [.38,.48,.41,.41],[1.52,1.63,.42,.42],[1.63,1.89,.39,.085],[1.89,2,.08,.04]]) {
      k.drum(brass,r*s,R*s,y+a*s,y+b*s,x,z,8);
    }
    k.drum(0xfff1c3,.353*s,.353*s,y+.46*s,y+1.54*s,x,z,8,m.light);
    k.drum(0xffecac,.12*s,.34*s,y+.04*s,y+.23*s,x,z,8,m.light);
    for(let j=0;j<8;j++) {
      const a=PI/8+j*PI/4;
      k.box(brass,.041*s,1.1*s,.052*s,x+.35*s*sin(a),y+s,z+.35*s*cos(a),m.metal,a);
    }
    for(const a of [0,PI/2]) k.plane(m.glow,2.64*s,3.4*s,x,y+s,z,0,a,0xffbf58);
  }
  lamp(0,6.62,0,1.99);
  for(const [r,y,s] of [[2.1,6.33,.81],[1.24,7.52,.68]]) {
    for(let i=0;i<8;i++) {
      const a=TAU*i/8,x=r*sin(a),z=r*cos(a);
      lamp(x,y-.43*s,z,s);
      k.beam(brass,new V(0,y+.15,0),new V(x,y,z),.18,.167);
      k.beam(brass,new V(0,y+1.31,0),new V(x,y,z),.061);
      for(const [dy,w,h] of [[0,.18,.28],[-.19,.22,.068],[.18,.22,.068]]) {
        k.beam(brass,new V(x,y+dy,z),new V(r*sin(a+PI/4),y+dy,r*cos(a+PI/4)),w,h);
      }
      k.drum(0xfff2c4,.085,.1,y-.28,y-.18,r*.914*sin(a+PI/8),r*.914*cos(a+PI/8),10,m.light);
    }
  }
  for(const [r,b,t] of [[.72,6.13,6.22],[.62,6.23,6.47],[.73,6.47,6.67],[.61,6.67,7.17]])k.drum(brass,r,r,b,t);
  k.drum(0xffefca,.2,.61,5.72,6.13,0,0,8,m.light);
  k.drum(brass,.07,.24,5.53,5.79);
  return k;
}

function staircases(m,base,root,solid,register) {
  const steps=new Kit('Mas’a • marble flights',m);
  const rail=new Kit('Mas’a • stair rails',m);
  const risers=54, rise=(upper-base)/risers;
  // Leave the top face to the registered tread. The nosing is instanced
  // separately so its clearance does not scale with the height of the step.
  const block=new THREE.BoxGeometry(.5,1,4);
  const faces=Array.from(block.index.array);
  const topFace=block.groups.find(g=>g.materialIndex===2);
  faces.splice(topFace.start,topFace.count);
  block.setIndex(faces);
  block.clearGroups();
  steps.add(m.block,stone,block,0,-.5,0);
  const nosing=new Kit('Mas’a • tread inlays',m);
  const trim=Object.assign(m.block.clone(),inlayOffset);
  nosing.plane(trim,.047,4,-.213,.018,0,-PI/2,0,dark);
  const glints=new Kit('Mas’a • recessed step lights',m);
  glints.box(0xffd79a,.012,.042,.19,-.006,0,0,m.light);
  glints.box(brass,.008,.064,.225,-.003,0,0,m.metal);
  for(const x of [-84,96]) {
    const z=-16.5, top=x+27;
    const p=[],uv=[],idx=[];
    // The horizontal tread mesh alone is raycast. The solid riser blocks
    // and sloped handrails cannot intercept a downward support ray.
    for(let i=0;i<risers;i++) {
      const a=x+i*.5,h=base+(i+1)*rise,j=p.length/3;
      p.push(a,h,z-2,a,h,z+2,a+.5,h,z+2,a+.5,h,z-2);
      uv.push(0,0,0,1,1,1,1,0);
      idx.push(j,j+1,j+2,j,j+2,j+3);
      steps.place(a+.25,h,z,0,1,h-base,1);
      nosing.place(a+.25,h,z);
      if(i%3===1) for(const s of sides) glints.place(a,h-rise*.52,z+s*1.62);
      for(const s of sides) {
        const edge=z+s*1.96;
        solid.box(a+.25,edge,.5,.1,base-.1,h+1.03);
        if(i%3===0) rail.drum(steel,.035,.035,h,h+1.08,a,edge,8);
      }
    }
    register('Mas’a • stairs',surface(p,uv,idx),m.tread);
    register('Mas’a • upper landing',deck(rectangle(top,top+6,z-2,-11),[],upper),m.tread);
    rail.box(stone,6,upper-base-.02,7.5,top+3,base+(upper-base-.02)/2,-14.75);
    solid.box(top+3,-14.75,6,7.5,base-.1,upper-.01);
    for(const s of sides) {
      const edge=z+s*1.96;
      for(const y of [.39,1.04]) rail.beam(steel,new V(x,base+y+rise,edge),new V(top,upper+y,edge),.081);
    }
    for(const [a,b,w,d] of [[top+3,z-2,6,.2],[top+6,-14.75,.2,7.5],[top,-12.75,.2,3.5]]) {
      rail.box(stone,w,1.17,d,a,upper+.585,b);
      solid.box(a,b,w,d,upper-.01,upper+1.17);
    }
  }
  steps.emit(root);nosing.emit(root);glints.emit(root);rail.place(0,0,0);rail.emit(root);
}

// Low divider between the outbound and return lanes, 6 m long with 3 m gaps.
function laneDivider(m) {
  const k=new Kit('Mas’a • brushed lane dividers',m);
  k.box(steel,6,.055,.055,0,.40,0,m.metal);
  k.box(brass,6,.018,.075,0,.437,0,m.metal);
  k.box(steel,6,.030,.030,0,.20,0,m.metal);
  for(const x of [-2.94,-1,1,2.94]) {
    k.drum(steel,.024,.024,.02,.42,x,0,10);
    k.drum(brass,.075,.062,0,.028,x,0,16);
  }
  for(const s of sides) k.add(m.metal,brass,new THREE.SphereGeometry(.040,12,8),s*3,.405,0);
  return k;
}
// Two-line handrail in front of each window bay, and a supply grille.
function bayRail(m) {
  const k=new Kit('Mas’a • window bay handrails',m);
  k.add(m.metal,steel,new THREE.CylinderGeometry(.027,.027,7.2,10).rotateZ(PI/2),0,.92,0);
  k.add(m.metal,brass,new THREE.CylinderGeometry(.018,.018,7.2,8).rotateZ(PI/2),0,.52,0);
  for(const x of [-3.5,-1.2,1.2,3.5]) {
    k.drum(steel,.021,.021,.02,.92,x,0,8);
    k.drum(steel,.062,.052,0,.026,x,0,14);
  }
  return k;
}
function bayVent(m) {
  const k=new Kit('Mas’a • linear floor vents',m);
  k.plane(m.vent,5.4,.20,0,.018,0,-PI/2);
  for(const s of sides) k.plane(m.ventTrim,5.46,.022,0,.019,s*.108,-PI/2,0,brass);
  return k;
}

function corridor(m,base,root,solid) {
  const divider=laneDivider(m),rails=bayRail(m),vents=bayVent(m);
  const lights=windows(m),post=pier(m),coffers=bayCeiling(m),pendants=fixtures(m),time=clock(m),ribs=emerald(m);
  const lintel=new Kit('Mas’a • open portal soffits',m);
  lintel.box(stone,9,1.57,.82,0,7.19,0);
  lintel.box(sand,9,.39,.91,0,6.77,0);
  lintel.box(cream,9,.132,1.04,0,6.42,0);
  lintel.box(brass,9,.054,1.09,0,6.56,0,m.metal);
  const edge=new Kit('Mas’a • west aisle and returns',m);
  const mount=granite(),drum=rotunda(m),panels=balcony(m),glass=guard(m),lamp=chandelier(m);
  const column=new Kit('Mas’a • round rotunda columns',m);
  for(const [r,R,y,Y,c] of [[.88,.88,0,.52,dark],[.86,.77,.52,.71,sand],[.73,.62,.71,5.8,cream],
    [.63,.89,5.8,6.13,stone],[.94,.94,6.13,6.32,clay],[.98,1.09,6.32,6.58,cream]]) {
    column.drum(c,r,R,y,Y,0,0,20,m.block);
  }
  const floorLevels=[[base,upper-.46],[upper,20.14]];
  for(const [y,ceiling] of floorLevels) {
    const scale=(ceiling-y)/8, high=y===upper;
    function windowAt(x,z,yaw,pitch=9) {
      lights.place(x,y,z,yaw,pitch/9,scale);
      const along=abs(cos(yaw))>.5;
      solid.box(x,z,along?pitch:.59,along?.59:pitch,y-.05,ceiling);
    }
    for(let i=-11;i<=26;i++) {
      const x=i*9;
      coffers.place(x,y,0,0,1,scale);
      pendants.place(x,y,0,0,1,scale);
      if(i%4===1 || i%4===-3) time.place(x-2.25,y,8.14,0,1,scale);
      if(i>=4 && i<=11) ribs.place(x,y,0,0,1,scale);
      if(!high && abs(i)<=1) lintel.place(x,y,11,0,1,scale);
      else {
        windowAt(x,11,PI);
        rails.place(x,y,10.46);
        solid.box(x,10.46,7.2,.10,y-.05,y+.95);
      }
      vents.place(x,y,9.74);vents.place(x,y,-9.74);
      if(i>=-9 && i<=24) {
        divider.place(x,y,0);
        solid.box(x,0,6.05,.12,y-.05,y+.45);
      }
      const landing=x===-54 || x===126;
      if(high && !landing) {
        windowAt(x,-11,0);
        rails.place(x,y,-10.46);
        solid.box(x,-10.46,7.2,.10,y-.05,y+.95);
      }
      else lintel.place(x,y,-11,0,1,scale);
      if(!high && x>=81) windowAt(x,-22,0);
    }
    for(let i=-12;i<=26;i++) for(const s of sides) {
      const x=i*9+4.5;
      post.place(x,y,s*10.65,0,1,scale);
      solid.box(x,s*10.65,1.42,1.42,y-.05,ceiling);
    }
    for(const [u,sign] of [[safa,-1],[marwah,1]]) {
      const door=u-17.5*sign,back=u+21*sign;
      const length=abs(back-door);
      for(let i=0;i<4;i++) for(const s of sides) {
        const x=door+sign*(i+.5)*length/4;
        windowAt(x,22*s,s<0?0:PI,length/4);
      }
      for(let i=-2;i<=2;i++) windowAt(back,8.8*i,-sign*PI/2,8.8);
      windowAt(door,16.5,sign*PI/2,11);
      if(high) windowAt(door,-16.5,sign*PI/2,11);
      for(let i=0;i<8;i++) {
        const a=TAU*(i+.5)/8,r=high?10.22:10.24,x=u+sin(a)*r,z=cos(a)*r;
        column.place(x,y,z,a,high?.72:1,((high?15.83:9.47)-y)/6.58,high?.72:1);
        solid.round(x,z,high?.64:.88,y-.04,high?15.83:9.47);
      }
    }
  }
  const rotundas=new Kit('Mas’a • rotunda light pools',m);
  rotundas.plane(m.floorBounce,20,20,0,base+.030,0,-PI/2);
  rotundas.plane(m.ceilingBounce,17,17,0,upper-.50,0,PI/2);
  for(const u of [safa,marwah]) {
    rotundas.place(u,0,0);
    mount(root,u,base);drum.place(u,0,0);lamp.place(u,.84,0,0,1,.958,1);
    for(let j=0;j<32;j++) glass.place(u,base,0,TAU*j/32);
    solid.round(u,0,6.035,base-.1,base+2.12);
    for(let j=0;j<48;j++) {
      const a=TAU*j/48;
      panels.place(u+sin(a)*9.24,upper,cos(a)*9.24,a);
    }
    solid.round(u,0,9.44,upper-.44,upper+1.25);
  }
  // West aisle remains open to the existing Riwaq and expansion routes.
  // At Al-Salam the three ground openings line up with the gate vestibule.
  edge.box(stone,end-start,.43,22,(start+end)/2,upper-.235,0);
  edge.box(stone,end-start,7.98,.28,(start+end)/2,16.03,-22.14);
  edge.box(stone,end-start,.28,11,(start+end)/2,19.94,-16.5);
  const soffit=new Kit('Mas’a • west aisle soffits',m);
  for(const x of [-2.25,2.25]) for(const z of [-2.75,2.75])
    soffit.plane(m.coffer,4.5,5.5,x,19.77,z,PI/2);
  soffit.box(cream,.38,.27,11,4.5,19.65,0);
  for(let i=-11;i<=26;i++) soffit.place(i*9,0,-16.5);
  soffit.emit(root);
  for(const x of [-54,126]) {
    for(const s of sides) {
      const a=x+3.75*s;
      edge.box(stone,1.5,1.16,.48,a,upper+.58,-11);
      solid.box(a,-11,1.5,.48,upper-.01,upper+1.16);
    }
  }
  edge.place(0,0,0);
  // Keep a single immutable set of poses across both floors and all views.
  for(const kit of [lights,pendants,time,panels,glass,edge,rotundas,lintel,post,coffers,ribs,drum,lamp,column,divider,rails,vents])
    kit.emit(root);
}

// One 512-line mirror follows the visitor between the two gallery levels. It
// draws only the Mas'a layer, only while the camera is inside, and reuses the
// image while nothing in view has changed.
function galleryMirror(root,floors,material,levels) {
  const mirror=new Reflector(new THREE.PlaneGeometry(1,1),{textureWidth:910,textureHeight:512,multisample:0,clipBias:.0001});
  mirror.name='Mas’a • mirror plane';
  mirror.rotation.x=-PI/2;
  const {mirrorMap,mirrorMatrix,mirrorLevel}=material.uniforms;
  const projection=mirror.material.uniforms.textureMatrix.value;
  mirrorMap.value=mirror.getRenderTarget().texture;
  const local=new V(), inverse=new THREE.Matrix4(), clock=mirrorClock();
  let lines=512;
  function update(renderer,scene,camera,version,seconds) {
    local.setFromMatrixPosition(camera.matrixWorld);
    root.worldToLocal(local);
    const within=local.x>-146 && local.x<281 && abs(local.z)<24 && local.y>levels[0]+.2 && local.y<20;
    if(!within) { mirrorLevel.value=-100; clock.expire(); return; }
    const level=local.y>levels[1]+.2?levels[1]:levels[0];
    if(mirrorLevel.value!==level) clock.expire();
    if(!clock.due(camera,seconds,version)) return;
    const eye=clock.aim(camera,seconds,version);
    mirrorLevel.value=level;
    mirror.position.y=level;
    mirror.updateMatrixWorld();
    const lens=mirror.getReflectionCamera(eye);
    lens.matrixAutoUpdate=lens.matrixWorldAutoUpdate=true;
    lens.layers.set(5);
    for(let i=0;i<floors.length;i++) floors[i].visible=false;
    mirror.onBeforeRender(renderer,scene,eye);
    for(let i=0;i<floors.length;i++) floors[i].visible=true;
    // The helper maps its own local space. The floors supply world space.
    mirrorMatrix.value.copy(projection).multiply(inverse.copy(mirror.matrixWorld).invert());
  }
  function resize(width,height) {
    const factor=Math.min(.5*lines/512,lines/height);
    mirror.getRenderTarget().setSize(Math.ceil(width*factor),Math.ceil(height*factor));
    clock.expire();
  }
  return {update,resize,clock,get lines() { return lines; },set lines(value) { lines=value; }};
}

export function buildMasa(scene,world,riwaq,exterior) {
  const root=new THREE.Group();
  root.name='Zone 2 • Mas’a';
  root.rotation.y=PI/2-PLAN.north;
  root.position.set(axis*cos(PLAN.north),0,axis*sin(PLAN.north));
  scene.add(root);
  const base=exterior.elevation+.048;
  const solid=barriers(root),m=finishes(scene,riwaq);
  const marble=paving(world,m);
  m.tread=new THREE.MeshStandardMaterial({color:stone,...finishSet('marble')});
  const walkableFloors=[];
  function register(name,geometry,material=marble) {
    const mesh=new THREE.Mesh(geometry,material);
    mesh.name=name;root.add(mesh);walkableFloors.push(mesh);
  }
  register('Mas’a • ground gallery',deck(rectangle(-142,277,-22,11),[],base));
  register('Mas’a • upper gallery',deck(rectangle(start,end,-11,11),[],upper));
  for(const [x,a,b] of [[safa,-142,start],[marwah,end,277]]) {
    const border=rectangle(a,b,-22,22);
    register('Mas’a • rotunda paving',deck(rectangle(a,b,11,22),[],base));
    register('Mas’a • circular balcony',deck(border,[circle(x,9.15)],upper));
    for(const [y,r] of [[upper-.46,9.15],[20.08,7.32]]) {
      const geo=deck(border,[circle(x,r)],y,true);
      const ceiling=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({map:m.coffer.map,emissive:0x52463a}));
      ceiling.name='Mas’a • rotunda soffit';root.add(ceiling);
    }
  }
  corridor(m,base,root,solid);
  staircases(m,base,root,solid,register);
  groundStone(root,new Set(['Mas’a • round rotunda columns','Mas’a • veined piers and wall lamps',
    'Mas’a • open portal soffits','Mas’a • west aisle and returns','Mas’a • recessed triple lights']),
    [base,upper],[9.47,upper-.46,15.83,20.14]);
  sunShaft(root,base);
  const mirror=galleryMirror(root,walkableFloors.filter(mesh=>mesh.material===marble),marble,[base,upper]);
  // Omit the gallery from the courtyard mirror only.
  root.traverse(o=>o.layers.set(o.userData.sunlit?3:5));
  const stops={
    safa:[-104.7,base,1,-121,8.6,0],
    masa:[-85,base,3,-40,8,0],
    green:[34,base,1.5,83,9,0],
    marwah:[239.7,base,-1,256,8.6,0],
    upper:[-111.2,upper,0,-121,8.6,0],
    dome:[-114,base,1,-121,17,0]
  };
  function visit(camera,name,eye) {
    const [x,y,z,a,b,c]=stops[name];
    camera.position.copy(root.localToWorld(new V(x,y+eye,z)));
    camera.lookAt(root.localToWorld(new V(a,b,c)));
    return y;
  }
  return {root,walkableFloors,mirror,constrain:solid.constrain,visit,stops:Object.keys(stops)};
}
